import {
  AppSettings,
  PersistedPlaybackState,
  Playlist,
  StorageStats,
  Track,
} from '../types/music';

const DB_NAME = 'greenroom-db';
const DB_VERSION = 1;

export interface AudioBlobRecord {
  id: string;
  blob: Blob;
  mimeType: string;
  sizeBytes: number;
  source: 'local' | 'audius-download';
  savedAt: number;
}

export interface LikeRecord {
  trackId: string;
  likedAt: number;
}

export interface RecentRecord {
  trackId: string;
  playedAt: number;
}

export const DEFAULT_SETTINGS: AppSettings = {
  audiusBaseUrl: 'https://api.audius.co/v1',
  audiusApiKey: '',
  spotifyClientId: '',
};

let dbPromise: Promise<IDBDatabase> | null = null;

function openDB(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);

    req.onupgradeneeded = () => {
      const database = req.result;
      if (!database.objectStoreNames.contains('tracks')) {
        database.createObjectStore('tracks', {keyPath: 'id'});
      }
      if (!database.objectStoreNames.contains('audioBlobs')) {
        database.createObjectStore('audioBlobs', {keyPath: 'id'});
      }
      if (!database.objectStoreNames.contains('playlists')) {
        database.createObjectStore('playlists', {keyPath: 'id'});
      }
      if (!database.objectStoreNames.contains('likes')) {
        database.createObjectStore('likes', {keyPath: 'trackId'});
      }
      if (!database.objectStoreNames.contains('recentlyPlayed')) {
        database.createObjectStore('recentlyPlayed', {keyPath: 'trackId'});
      }
      if (!database.objectStoreNames.contains('kv')) {
        database.createObjectStore('kv', {keyPath: 'key'});
      }
    };

    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });

  return dbPromise;
}

async function txGetAll<T>(storeName: string): Promise<T[]> {
  const database = await openDB();
  return new Promise((resolve, reject) => {
    const tx = database.transaction(storeName, 'readonly');
    const req = tx.objectStore(storeName).getAll();
    req.onsuccess = () => resolve((req.result as T[]) || []);
    req.onerror = () => reject(req.error);
  });
}

async function txGet<T>(storeName: string, key: string): Promise<T | undefined> {
  const database = await openDB();
  return new Promise((resolve, reject) => {
    const tx = database.transaction(storeName, 'readonly');
    const req = tx.objectStore(storeName).get(key);
    req.onsuccess = () => resolve(req.result as T | undefined);
    req.onerror = () => reject(req.error);
  });
}

async function txPut<T>(storeName: string, value: T): Promise<void> {
  const database = await openDB();
  return new Promise((resolve, reject) => {
    const tx = database.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).put(value);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function txDelete(storeName: string, key: string): Promise<void> {
  const database = await openDB();
  return new Promise((resolve, reject) => {
    const tx = database.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function txClear(storeName: string): Promise<void> {
  const database = await openDB();
  return new Promise((resolve, reject) => {
    const tx = database.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export const db = {
  getAllTracks: () => txGetAll<Track>('tracks'),
  getTrack: (id: string) => txGet<Track>('tracks', id),
  putTrack: (track: Track) => txPut('tracks', track),
  deleteTrack: (id: string) => txDelete('tracks', id),

  getAudioBlob: (id: string) => txGet<AudioBlobRecord>('audioBlobs', id),
  getAllAudioBlobs: () => txGetAll<AudioBlobRecord>('audioBlobs'),
  putAudioBlob: (record: AudioBlobRecord) => txPut('audioBlobs', record),
  deleteAudioBlob: (id: string) => txDelete('audioBlobs', id),

  getAllPlaylists: () => txGetAll<Playlist>('playlists'),
  putPlaylist: (playlist: Playlist) => txPut('playlists', playlist),
  deletePlaylist: (id: string) => txDelete('playlists', id),

  getAllLikes: () => txGetAll<LikeRecord>('likes'),
  putLike: (record: LikeRecord) => txPut('likes', record),
  deleteLike: (trackId: string) => txDelete('likes', trackId),

  getAllRecent: () => txGetAll<RecentRecord>('recentlyPlayed'),
  putRecent: (record: RecentRecord) => txPut('recentlyPlayed', record),
  clearRecent: () => txClear('recentlyPlayed'),

  async getSettings(): Promise<AppSettings> {
    const rec = await txGet<{key: string; value: AppSettings}>('kv', 'settings');
    return {...DEFAULT_SETTINGS, ...(rec?.value || {})};
  },
  async saveSettings(settings: AppSettings): Promise<void> {
    await txPut('kv', {key: 'settings', value: settings});
  },

  async getPlaybackState(): Promise<PersistedPlaybackState | null> {
    const rec = await txGet<{key: string; value: PersistedPlaybackState}>(
      'kv',
      'playback'
    );
    return rec?.value || null;
  },
  async savePlaybackState(state: PersistedPlaybackState): Promise<void> {
    await txPut('kv', {key: 'playback', value: state});
  },

  async getStorageStats(): Promise<StorageStats> {
    const [tracks, blobs] = await Promise.all([
      txGetAll<Track>('tracks'),
      txGetAll<AudioBlobRecord>('audioBlobs'),
    ]);

    let usedBytes = 0;
    let quotaBytes = 0;
    if (navigator.storage && typeof navigator.storage.estimate === 'function') {
      try {
        const est = await navigator.storage.estimate();
        usedBytes = est.usage ?? 0;
        quotaBytes = est.quota ?? 0;
      } catch {
        // Safari fallback when estimate() is restricted
      }
    }

    const offlineAudioBytes = blobs.reduce((acc, b) => acc + (b.sizeBytes || 0), 0);
    const localTrackCount = tracks.filter((t) => t.source === 'local').length;

    return {
      usedBytes,
      quotaBytes,
      offlineAudioBytes,
      offlineTrackCount: blobs.length,
      localTrackCount,
      cachedMetadataCount: tracks.length,
    };
  },

  /**
   * Clears cached Audius metadata and/or downloaded Audius blobs.
   * Preserves user-imported local files unless includeLocalFiles = true.
   */
  async clearMusicCache(includeLocalFiles = false): Promise<void> {
    const [tracks, blobs, playlists, likes] = await Promise.all([
      txGetAll<Track>('tracks'),
      txGetAll<AudioBlobRecord>('audioBlobs'),
      txGetAll<Playlist>('playlists'),
      txGetAll<LikeRecord>('likes'),
    ]);

    const referencedIds = new Set<string>();
    playlists.forEach((p) => p.trackIds.forEach((id) => referencedIds.add(id)));
    likes.forEach((l) => referencedIds.add(l.trackId));

    for (const blob of blobs) {
      if (includeLocalFiles || blob.source === 'audius-download') {
        await txDelete('audioBlobs', blob.id);
      }
    }

    for (const track of tracks) {
      if (track.source === 'local') {
        if (includeLocalFiles) {
          await txDelete('tracks', track.id);
        }
        continue;
      }

      if (!referencedIds.has(track.id)) {
        await txDelete('tracks', track.id);
      } else if (track.offlineReady) {
        await txPut('tracks', {...track, offlineReady: false});
      }
    }

    await txClear('recentlyPlayed');
  },

  async exportLibraryJson(): Promise<string> {
    const [tracks, playlists, likes] = await Promise.all([
      txGetAll<Track>('tracks'),
      txGetAll<Playlist>('playlists'),
      txGetAll<LikeRecord>('likes'),
    ]);

    return JSON.stringify(
      {
        app: 'Greenroom',
        version: 1,
        exportedAt: new Date().toISOString(),
        playlists,
        likes,
        tracks: tracks.map((t) => ({
          ...t,
          offlineReady: t.source === 'local' ? t.offlineReady : false,
        })),
      },
      null,
      2
    );
  },

  async importLibraryJson(
    raw: string
  ): Promise<{playlistsAdded: number; tracksAdded: number}> {
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.playlists) || !Array.isArray(parsed.tracks)) {
      throw new Error('Invalid Greenroom backup file.');
    }

    let tracksAdded = 0;
    let playlistsAdded = 0;

    for (const t of parsed.tracks as Track[]) {
      if (!t?.id || !t?.title) continue;
      const normalized: Track =
        t.source === 'local'
          ? {
              ...t,
              offlineReady: false,
              streamable: false,
              unavailableReason:
                'Local file from another device (re-import audio file to play)',
            }
          : {...t, offlineReady: false};
      await txPut('tracks', normalized);
      tracksAdded++;
    }

    for (const p of parsed.playlists as Playlist[]) {
      if (!p?.id || !p?.name || !Array.isArray(p.trackIds)) continue;
      await txPut('playlists', p);
      playlistsAdded++;
    }

    if (Array.isArray(parsed.likes)) {
      for (const l of parsed.likes as LikeRecord[]) {
        if (l?.trackId) await txPut('likes', l);
      }
    }

    return {playlistsAdded, tracksAdded};
  },
};

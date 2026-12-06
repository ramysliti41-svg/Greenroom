import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';
import {audiusApi} from '../services/audius';
import {db, DEFAULT_SETTINGS} from '../services/db';
import {importLocalAudioFiles} from '../services/localAudio';
import {AppSettings, Playlist, StorageStats, Track} from '../types/music';

interface LibraryContextValue {
  tracksById: Record<string, Track>;
  playlists: Playlist[];
  likedIds: Set<string>;
  recentTrackIds: string[];
  settings: AppSettings;
  storageStats: StorageStats | null;
  isReady: boolean;

  upsertTracks: (tracks: Track[]) => Promise<void>;
  toggleLike: (track: Track) => Promise<void>;
  recordPlay: (track: Track) => Promise<void>;

  createPlaylist: (
    name: string,
    initialTracks?: Track[],
    importedFrom?: Playlist['importedFrom']
  ) => Promise<Playlist>;
  renamePlaylist: (playlistId: string, name: string) => Promise<void>;
  deletePlaylist: (playlistId: string) => Promise<void>;
  addTracksToPlaylist: (playlistId: string, tracks: Track[]) => Promise<void>;
  removeTrackFromPlaylist: (
    playlistId: string,
    trackId: string
  ) => Promise<void>;

  importLocalFiles: (files: FileList | File[]) => Promise<Track[]>;
  saveAudiusTrackOffline: (track: Track) => Promise<void>;
  removeOfflineAudio: (trackId: string) => Promise<void>;

  updateSettings: (next: Partial<AppSettings>) => Promise<void>;
  refreshStorageStats: () => Promise<void>;
  clearCache: (includeLocalFiles?: boolean) => Promise<void>;
  exportLibrary: () => Promise<string>;
  importLibrary: (
    json: string
  ) => Promise<{playlistsAdded: number; tracksAdded: number}>;
}

const LibraryContext = createContext<LibraryContextValue | null>(null);

export const LibraryProvider: React.FC<{children: React.ReactNode}> = ({
  children,
}) => {
  const [tracksById, setTracksById] = useState<Record<string, Track>>({});
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [likedIds, setLikedIds] = useState<Set<string>>(new Set());
  const [recentTrackIds, setRecentTrackIds] = useState<string[]>([]);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [storageStats, setStorageStats] = useState<StorageStats | null>(null);
  const [isReady, setIsReady] = useState(false);

  const refreshStorageStats = useCallback(async () => {
    const stats = await db.getStorageStats();
    setStorageStats(stats);
  }, []);

  const hydrate = useCallback(async () => {
    const [
      allTracks,
      allPlaylists,
      allLikes,
      allRecent,
      loadedSettings,
      blobs,
    ] = await Promise.all([
      db.getAllTracks(),
      db.getAllPlaylists(),
      db.getAllLikes(),
      db.getAllRecent(),
      db.getSettings(),
      db.getAllAudioBlobs(),
    ]);

    const blobSet = new Set(blobs.map((b) => b.id));
    const map: Record<string, Track> = {};
    for (const t of allTracks) {
      map[t.id] = {
        ...t,
        offlineReady: blobSet.has(t.id),
      };
    }

    setTracksById(map);
    setPlaylists(allPlaylists.sort((a, b) => b.updatedAt - a.updatedAt));
    setLikedIds(
      new Set(allLikes.sort((a, b) => b.likedAt - a.likedAt).map((l) => l.trackId))
    );
    setRecentTrackIds(
      allRecent
        .sort((a, b) => b.playedAt - a.playedAt)
        .map((r) => r.trackId)
        .slice(0, 40)
    );
    setSettings(loadedSettings);
    setIsReady(true);
    await refreshStorageStats();
  }, [refreshStorageStats]);

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  const upsertTracks = useCallback(async (tracks: Track[]) => {
    if (tracks.length === 0) return;
    setTracksById((prev) => {
      const next = {...prev};
      for (const t of tracks) {
        const existing = prev[t.id];
        const merged: Track = {
          ...t,
          offlineReady: existing?.offlineReady ?? t.offlineReady,
          fileSizeBytes: existing?.fileSizeBytes ?? t.fileSizeBytes,
        };
        next[t.id] = merged;
        void db.putTrack(merged);
      }
      return next;
    });
  }, []);

  const toggleLike = useCallback(
    async (track: Track) => {
      await upsertTracks([track]);
      setLikedIds((prev) => {
        const next = new Set(prev);
        if (next.has(track.id)) {
          next.delete(track.id);
          void db.deleteLike(track.id);
        } else {
          next.add(track.id);
          void db.putLike({trackId: track.id, likedAt: Date.now()});
        }
        return next;
      });
    },
    [upsertTracks]
  );

  const recordPlay = useCallback(
    async (track: Track) => {
      await upsertTracks([track]);
      await db.putRecent({trackId: track.id, playedAt: Date.now()});
      setRecentTrackIds((prev) =>
        [track.id, ...prev.filter((id) => id !== track.id)].slice(0, 40)
      );
    },
    [upsertTracks]
  );

  const createPlaylist = useCallback(
    async (
      name: string,
      initialTracks: Track[] = [],
      importedFrom?: Playlist['importedFrom']
    ): Promise<Playlist> => {
      await upsertTracks(initialTracks);
      const uniqueIds = Array.from(new Set(initialTracks.map((t) => t.id)));
      const now = Date.now();
      const playlist: Playlist = {
        id: `pl:${crypto.randomUUID()}`,
        name: name.trim() || 'Untitled Playlist',
        trackIds: uniqueIds,
        createdAt: now,
        updatedAt: now,
        importedFrom,
      };
      await db.putPlaylist(playlist);
      setPlaylists((prev) => [playlist, ...prev]);
      return playlist;
    },
    [upsertTracks]
  );

  const renamePlaylist = useCallback(
    async (playlistId: string, name: string) => {
      const clean = name.trim();
      if (!clean) return;
      setPlaylists((prev) =>
        prev.map((p) => {
          if (p.id !== playlistId) return p;
          const updated = {...p, name: clean, updatedAt: Date.now()};
          void db.putPlaylist(updated);
          return updated;
        })
      );
    },
    []
  );

  const deletePlaylist = useCallback(async (playlistId: string) => {
    await db.deletePlaylist(playlistId);
    setPlaylists((prev) => prev.filter((p) => p.id !== playlistId));
  }, []);

  const addTracksToPlaylist = useCallback(
    async (playlistId: string, tracks: Track[]) => {
      await upsertTracks(tracks);
      const incomingIds = tracks.map((t) => t.id);
      setPlaylists((prev) =>
        prev.map((p) => {
          if (p.id !== playlistId) return p;
          const merged = Array.from(new Set([...p.trackIds, ...incomingIds]));
          const updated = {...p, trackIds: merged, updatedAt: Date.now()};
          void db.putPlaylist(updated);
          return updated;
        })
      );
    },
    [upsertTracks]
  );

  const removeTrackFromPlaylist = useCallback(
    async (playlistId: string, trackId: string) => {
      setPlaylists((prev) =>
        prev.map((p) => {
          if (p.id !== playlistId) return p;
          const updated = {
            ...p,
            trackIds: p.trackIds.filter((id) => id !== trackId),
            updatedAt: Date.now(),
          };
          void db.putPlaylist(updated);
          return updated;
        })
      );
    },
    []
  );

  const importLocalFiles = useCallback(
    async (files: FileList | File[]): Promise<Track[]> => {
      const imported = await importLocalAudioFiles(files);
      if (imported.length > 0) {
        setTracksById((prev) => {
          const next = {...prev};
          imported.forEach((t) => {
            next[t.id] = t;
          });
          return next;
        });
        await refreshStorageStats();
      }
      return imported;
    },
    [refreshStorageStats]
  );

  const saveAudiusTrackOffline = useCallback(
    async (track: Track) => {
      const blob = await audiusApi.downloadOfficialTrack(track, {
        baseUrl: settings.audiusBaseUrl,
        apiKey: settings.audiusApiKey,
      });

      try {
        await db.putAudioBlob({
          id: track.id,
          blob,
          mimeType: blob.type || 'audio/mpeg',
          sizeBytes: blob.size,
          source: 'audius-download',
          savedAt: Date.now(),
        });
      } catch (err) {
        if (
          err instanceof DOMException &&
          err.name === 'QuotaExceededError'
        ) {
          throw new Error(
            'Browser storage quota exceeded. Clear cached audio in Settings first.'
          );
        }
        throw err;
      }

      const updated: Track = {
        ...track,
        offlineReady: true,
        fileSizeBytes: blob.size,
      };
      await db.putTrack(updated);
      setTracksById((prev) => ({...prev, [track.id]: updated}));
      await refreshStorageStats();
    },
    [refreshStorageStats, settings.audiusApiKey, settings.audiusBaseUrl]
  );

  const removeOfflineAudio = useCallback(
    async (trackId: string) => {
      await db.deleteAudioBlob(trackId);
      const existing = tracksById[trackId];
      if (!existing) return;

      if (existing.source === 'local') {
        await db.deleteTrack(trackId);
        setTracksById((prev) => {
          const next = {...prev};
          delete next[trackId];
          return next;
        });
      } else {
        const updated: Track = {...existing, offlineReady: false};
        await db.putTrack(updated);
        setTracksById((prev) => ({...prev, [trackId]: updated}));
      }
      await refreshStorageStats();
    },
    [refreshStorageStats, tracksById]
  );

  const updateSettings = useCallback(async (next: Partial<AppSettings>) => {
    setSettings((prev) => {
      const merged = {...prev, ...next};
      void db.saveSettings(merged);
      return merged;
    });
  }, []);

  const clearCache = useCallback(
    async (includeLocalFiles = false) => {
      await db.clearMusicCache(includeLocalFiles);
      await hydrate();
    },
    [hydrate]
  );

  const exportLibrary = useCallback(() => db.exportLibraryJson(), []);

  const importLibrary = useCallback(
    async (json: string) => {
      const result = await db.importLibraryJson(json);
      await hydrate();
      return result;
    },
    [hydrate]
  );

  return (
    <LibraryContext.Provider
      value={{
        tracksById,
        playlists,
        likedIds,
        recentTrackIds,
        settings,
        storageStats,
        isReady,
        upsertTracks,
        toggleLike,
        recordPlay,
        createPlaylist,
        renamePlaylist,
        deletePlaylist,
        addTracksToPlaylist,
        removeTrackFromPlaylist,
        importLocalFiles,
        saveAudiusTrackOffline,
        removeOfflineAudio,
        updateSettings,
        refreshStorageStats,
        clearCache,
        exportLibrary,
        importLibrary,
      }}
    >
      {children}
    </LibraryContext.Provider>
  );
};

export function useLibrary() {
  const ctx = useContext(LibraryContext);
  if (!ctx) throw new Error('useLibrary must be used inside LibraryProvider');
  return ctx;
}

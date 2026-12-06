export type TrackSource = 'audius' | 'local';

export interface Track {
  /** Prefixed ID: "audius:<id>" or "local:<uuid>" */
  id: string;
  source: TrackSource;
  audiusId?: string;
  title: string;
  artist: string;
  artistId?: string;
  artistHandle?: string;
  album?: string;
  duration: number; // seconds
  artworkUrl?: string;
  genre?: string;
  /** True only when track can be played without stream-gating restrictions */
  streamable: boolean;
  /** True only when Audius explicitly allows official downloading */
  downloadable: boolean;
  /** True when audio bytes are stored locally in IndexedDB */
  offlineReady: boolean;
  unavailableReason?: string;
  mimeType?: string;
  fileSizeBytes?: number;
  addedAt: number;
}

export interface ArtistResult {
  id: string;
  name: string;
  handle: string;
  avatarUrl?: string;
  followerCount: number;
  trackCount: number;
  bio?: string;
  verified?: boolean;
}

export interface AudiusPlaylistResult {
  id: string;
  name: string;
  isAlbum: boolean;
  creatorName: string;
  artworkUrl?: string;
  trackCount: number;
}

export interface Playlist {
  id: string;
  name: string;
  description?: string;
  trackIds: string[];
  createdAt: number;
  updatedAt: number;
  importedFrom?: 'spotify' | 'json';
}

export type RepeatMode = 'off' | 'all' | 'one';

export interface PersistedPlaybackState {
  queueIds: string[];
  currentIndex: number;
  positionSeconds: number;
  shuffle: boolean;
  repeat: RepeatMode;
  updatedAt: number;
}

export interface AppSettings {
  audiusBaseUrl: string;
  audiusApiKey: string;
  spotifyClientId: string;
}

export interface StorageStats {
  usedBytes: number;
  quotaBytes: number;
  offlineAudioBytes: number;
  offlineTrackCount: number;
  localTrackCount: number;
  cachedMetadataCount: number;
}

export interface SpotifySourceTrack {
  title: string;
  artist: string;
  album?: string;
  durationMs?: number;
}

export type MatchStatus = 'found' | 'multiple' | 'not_found';

export interface SpotifyMatchItem {
  source: SpotifySourceTrack;
  status: MatchStatus;
  candidates: Track[];
  selectedTrackId: string | null;
}

export type NavTab = 'home' | 'search' | 'library' | 'settings';

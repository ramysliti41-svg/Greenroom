import {ArtistResult, AudiusPlaylistResult, Track} from '../types/music';

const DEFAULT_BASE = 'https://api.audius.co/v1';
const APP_NAME = 'GREENROOM';

interface AudiusArtwork {
  '150x150'?: string;
  '480x480'?: string;
  '1000x1000'?: string;
}

interface AudiusUserRaw {
  id: string;
  name: string;
  handle: string;
  bio?: string;
  follower_count?: number;
  track_count?: number;
  is_verified?: boolean;
  profile_picture?: AudiusArtwork;
}

interface AudiusTrackRaw {
  id: string;
  title: string;
  duration?: number;
  genre?: string;
  artwork?: AudiusArtwork;
  user?: AudiusUserRaw;
  is_stream_gated?: boolean;
  is_downloadable?: boolean;
  is_download_gated?: boolean;
  is_available?: boolean;
  album_backlink?: {playlist_name?: string};
}

interface AudiusPlaylistRaw {
  id: string;
  playlist_name: string;
  is_album?: boolean;
  artwork?: AudiusArtwork;
  user?: AudiusUserRaw;
  track_count?: number;
  playlist_contents?: Array<{track_id: string}>;
}

export class AudiusApiError extends Error {
  status?: number;
  isRateLimit: boolean;
  constructor(message: string, status?: number) {
    super(message);
    this.name = 'AudiusApiError';
    this.status = status;
    this.isRateLimit = status === 429;
  }
}

function normalizeBase(baseUrl?: string): string {
  const clean = (baseUrl || DEFAULT_BASE).trim().replace(/\/+$/, '');
  return clean.endsWith('/v1') ? clean : `${clean}/v1`;
}

function pickArtwork(art?: AudiusArtwork): string | undefined {
  if (!art) return undefined;
  return art['480x480'] || art['1000x1000'] || art['150x150'];
}

export function mapAudiusTrack(raw: AudiusTrackRaw): Track {
  const gated = Boolean(raw.is_stream_gated);
  const available = raw.is_available !== false;
  const streamable = !gated && available;
  const downloadable =
    Boolean(raw.is_downloadable) && !raw.is_download_gated && streamable;

  let unavailableReason: string | undefined;
  if (!available) unavailableReason = 'Track unavailable on Audius';
  else if (gated) unavailableReason = 'Stream-gated track on Audius';

  return {
    id: `audius:${raw.id}`,
    source: 'audius',
    audiusId: raw.id,
    title: raw.title || 'Untitled Track',
    artist: raw.user?.name || raw.user?.handle || 'Unknown Artist',
    artistId: raw.user?.id,
    artistHandle: raw.user?.handle,
    album: raw.album_backlink?.playlist_name,
    duration: typeof raw.duration === 'number' ? raw.duration : 0,
    artworkUrl: pickArtwork(raw.artwork) || pickArtwork(raw.user?.profile_picture),
    genre: raw.genre,
    streamable,
    downloadable,
    offlineReady: false,
    unavailableReason,
    addedAt: Date.now(),
  };
}

async function audiusFetch<T>(
  path: string,
  params: Record<string, string | number | undefined>,
  config?: {baseUrl?: string; apiKey?: string; signal?: AbortSignal}
): Promise<T> {
  const base = normalizeBase(config?.baseUrl);
  const url = new URL(`${base}${path}`);
  url.searchParams.set('app_name', APP_NAME);

  for (const [key, val] of Object.entries(params)) {
    if (val !== undefined && val !== '') {
      url.searchParams.set(key, String(val));
    }
  }

  const headers: Record<string, string> = {Accept: 'application/json'};
  if (config?.apiKey?.trim()) {
    url.searchParams.set('api_key', config.apiKey.trim());
  }

  let res: Response;
  try {
    res = await fetch(url.toString(), {headers, signal: config?.signal});
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') throw err;
    throw new AudiusApiError(
      'Unable to reach Audius right now. Check your internet connection.'
    );
  }

  if (res.status === 429) {
    throw new AudiusApiError(
      'Audius rate limit reached. Please wait a few seconds and try again.',
      429
    );
  }

  if (!res.ok) {
    throw new AudiusApiError(`Audius returned HTTP ${res.status}.`, res.status);
  }

  const json = await res.json();
  return json.data as T;
}

export const audiusApi = {
  async discoverHealthyHosts(): Promise<string[]> {
    const res = await fetch('https://api.audius.co');
    if (!res.ok) throw new AudiusApiError('Host discovery failed', res.status);
    const json = await res.json();
    return Array.isArray(json.data) ? json.data : [];
  },

  async getTrendingTracks(
    opts: {
      genre?: string;
      time?: 'week' | 'month' | 'year' | 'allTime';
      limit?: number;
    } = {},
    config?: {baseUrl?: string; apiKey?: string; signal?: AbortSignal}
  ): Promise<Track[]> {
    const data = await audiusFetch<AudiusTrackRaw[]>(
      '/tracks/trending',
      {
        genre: opts.genre && opts.genre !== 'All' ? opts.genre : undefined,
        time: opts.time || 'week',
        limit: opts.limit ?? 25,
      },
      config
    );
    return (data || []).map(mapAudiusTrack);
  },

  async getTrendingPlaylists(
    limit = 10,
    config?: {baseUrl?: string; apiKey?: string; signal?: AbortSignal}
  ): Promise<AudiusPlaylistResult[]> {
    const data = await audiusFetch<AudiusPlaylistRaw[]>(
      '/playlists/trending',
      {time: 'week', limit},
      config
    );
    return (data || []).map((p) => ({
      id: p.id,
      name: p.playlist_name || 'Untitled Playlist',
      isAlbum: Boolean(p.is_album),
      creatorName: p.user?.name || 'Audius Creator',
      artworkUrl: pickArtwork(p.artwork),
      trackCount: p.track_count ?? p.playlist_contents?.length ?? 0,
    }));
  },

  async searchTracks(
    query: string,
    limit = 25,
    config?: {baseUrl?: string; apiKey?: string; signal?: AbortSignal}
  ): Promise<Track[]> {
    if (!query.trim()) return [];
    const data = await audiusFetch<AudiusTrackRaw[]>(
      '/tracks/search',
      {query: query.trim(), limit},
      config
    );
    return (data || []).map(mapAudiusTrack);
  },

  async searchArtists(
    query: string,
    limit = 12,
    config?: {baseUrl?: string; apiKey?: string; signal?: AbortSignal}
  ): Promise<ArtistResult[]> {
    if (!query.trim()) return [];
    const data = await audiusFetch<AudiusUserRaw[]>(
      '/users/search',
      {query: query.trim(), limit},
      config
    );
    return (data || []).map((u) => ({
      id: u.id,
      name: u.name || u.handle,
      handle: u.handle,
      avatarUrl: pickArtwork(u.profile_picture),
      followerCount: u.follower_count ?? 0,
      trackCount: u.track_count ?? 0,
      bio: u.bio,
      verified: Boolean(u.is_verified),
    }));
  },

  async searchPlaylists(
    query: string,
    limit = 12,
    config?: {baseUrl?: string; apiKey?: string; signal?: AbortSignal}
  ): Promise<AudiusPlaylistResult[]> {
    if (!query.trim()) return [];
    const data = await audiusFetch<AudiusPlaylistRaw[]>(
      '/playlists/search',
      {query: query.trim(), limit},
      config
    );
    return (data || []).map((p) => ({
      id: p.id,
      name: p.playlist_name || 'Untitled',
      isAlbum: Boolean(p.is_album),
      creatorName: p.user?.name || 'Audius Creator',
      artworkUrl: pickArtwork(p.artwork),
      trackCount: p.track_count ?? p.playlist_contents?.length ?? 0,
    }));
  },

  async getArtistTracks(
    userId: string,
    limit = 30,
    config?: {baseUrl?: string; apiKey?: string}
  ): Promise<Track[]> {
    const data = await audiusFetch<AudiusTrackRaw[]>(
      `/users/${encodeURIComponent(userId)}/tracks`,
      {limit},
      config
    );
    return (data || []).map(mapAudiusTrack);
  },

  async getPlaylistTracks(
    playlistId: string,
    config?: {baseUrl?: string; apiKey?: string}
  ): Promise<Track[]> {
    const data = await audiusFetch<AudiusTrackRaw[]>(
      `/playlists/${encodeURIComponent(playlistId)}/tracks`,
      {},
      config
    );
    return (data || []).map(mapAudiusTrack);
  },

  getStreamUrl(
    audiusId: string,
    config?: {baseUrl?: string; apiKey?: string}
  ): string {
    const base = normalizeBase(config?.baseUrl);
    const url = new URL(`${base}/tracks/${encodeURIComponent(audiusId)}/stream`);
    url.searchParams.set('app_name', APP_NAME);
    if (config?.apiKey?.trim()) {
      url.searchParams.set('api_key', config.apiKey.trim());
    }
    return url.toString();
  },

  /**
   * Official download endpoint — only invoked when `track.downloadable === true`
   * (artist explicitly enabled downloads without gating).
   */
  async downloadOfficialTrack(
    track: Track,
    config?: {baseUrl?: string; apiKey?: string}
  ): Promise<Blob> {
    if (track.source !== 'audius' || !track.audiusId || !track.downloadable) {
      throw new Error(
        'This track is not marked downloadable by the artist on Audius.'
      );
    }
    const base = normalizeBase(config?.baseUrl);
    const url = new URL(
      `${base}/tracks/${encodeURIComponent(track.audiusId)}/download`
    );
    url.searchParams.set('app_name', APP_NAME);
    if (config?.apiKey?.trim()) {
      url.searchParams.set('api_key', config.apiKey.trim());
    }

    const res = await fetch(url.toString());
    if (!res.ok) {
      throw new AudiusApiError(
        res.status === 403
          ? 'Download is not permitted for this track.'
          : `Download failed (HTTP ${res.status}).`,
        res.status
      );
    }
    return res.blob();
  },
};

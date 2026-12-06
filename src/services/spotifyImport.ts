import {SpotifyMatchItem, SpotifySourceTrack, Track} from '../types/music';
import {audiusApi, AudiusApiError} from './audius';

const PKCE_STORAGE_KEY = 'greenroom_spotify_pkce';
const TOKEN_STORAGE_KEY = 'greenroom_spotify_token';

interface SpotifyTokenBundle {
  accessToken: string;
  expiresAt: number;
}

export function extractSpotifyPlaylistId(input: string): string | null {
  const trimmed = input.trim();
  const uriMatch = trimmed.match(/^spotify:playlist:([a-zA-Z0-9]+)$/);
  if (uriMatch) return uriMatch[1];

  try {
    const url = new URL(trimmed);
    if (!url.hostname.includes('spotify.com')) return null;
    const match = url.pathname.match(/\/playlist\/([a-zA-Z0-9]+)/);
    return match ? match[1] : null;
  } catch {
    return null;
  }
}

function base64UrlEncode(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

export function getSpotifyRedirectUri(): string {
  return `${window.location.origin}/spotify-callback.html`;
}

/**
 * Starts read-only Spotify OAuth 2.0 PKCE flow.
 * Opens Spotify directly in a popup when supported (works cleanly inside iframes),
 * with a fallback redirect when popups are unavailable in standalone iOS PWAs.
 */
export async function startSpotifyPkceLogin(
  clientId: string,
  returnPlaylistUrl?: string
): Promise<'popup' | 'redirect'> {
  if (!clientId.trim()) {
    throw new Error(
      'Add your Spotify Public Client ID in Settings first, or use CSV / Tracklist import below.'
    );
  }

  const random = new Uint8Array(32);
  crypto.getRandomValues(random);
  const verifier = base64UrlEncode(random);
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(verifier)
  );
  const challenge = base64UrlEncode(new Uint8Array(digest));
  const state = base64UrlEncode(crypto.getRandomValues(new Uint8Array(12)));

  localStorage.setItem(
    PKCE_STORAGE_KEY,
    JSON.stringify({
      verifier,
      state,
      clientId: clientId.trim(),
      returnPlaylistUrl: returnPlaylistUrl || '',
      createdAt: Date.now(),
    })
  );

  const redirectUri = getSpotifyRedirectUri();
  const authUrl = new URL('https://accounts.spotify.com/authorize');
  authUrl.searchParams.set('client_id', clientId.trim());
  authUrl.searchParams.set('response_type', 'code');
  authUrl.searchParams.set('redirect_uri', redirectUri);
  authUrl.searchParams.set(
    'scope',
    'playlist-read-private playlist-read-collaborative'
  );
  authUrl.searchParams.set('code_challenge_method', 'S256');
  authUrl.searchParams.set('code_challenge', challenge);
  authUrl.searchParams.set('state', state);

  const popup = window.open(
    authUrl.toString(),
    'greenroom_spotify_oauth',
    'width=520,height=680'
  );

  if (popup) {
    return 'popup';
  }

  // Fallback for iOS standalone mode if popup was blocked
  window.location.assign(authUrl.toString());
  return 'redirect';
}

export async function exchangeSpotifyAuthCode(
  code: string | null,
  state: string | null,
  oauthError: string | null
): Promise<{
  connected: boolean;
  returnPlaylistUrl?: string;
  error?: string;
}> {
  if (!code && !oauthError) return {connected: false};

  if (oauthError) {
    localStorage.removeItem(PKCE_STORAGE_KEY);
    return {
      connected: false,
      error: `Spotify authorization declined (${oauthError}).`,
    };
  }

  const rawSession = localStorage.getItem(PKCE_STORAGE_KEY);
  localStorage.removeItem(PKCE_STORAGE_KEY);
  if (!rawSession) {
    return {
      connected: false,
      error: 'Spotify session expired. Please try connecting again.',
    };
  }

  const session = JSON.parse(rawSession);
  if (state !== session.state) {
    return {connected: false, error: 'Spotify state mismatch.'};
  }

  const body = new URLSearchParams({
    client_id: session.clientId,
    grant_type: 'authorization_code',
    code: code!,
    redirect_uri: getSpotifyRedirectUri(),
    code_verifier: session.verifier,
  });

  const res = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: {'Content-Type': 'application/x-www-form-urlencoded'},
    body,
  });

  if (!res.ok) {
    return {
      connected: false,
      error:
        'Could not exchange Spotify authorization code. Check that your Redirect URI is registered in the Spotify Developer Dashboard.',
    };
  }

  const data = await res.json();
  const bundle: SpotifyTokenBundle = {
    accessToken: data.access_token,
    expiresAt: Date.now() + (data.expires_in || 3600) * 1000 - 30_000,
  };
  sessionStorage.setItem(TOKEN_STORAGE_KEY, JSON.stringify(bundle));

  return {connected: true, returnPlaylistUrl: session.returnPlaylistUrl};
}

export async function handleSpotifyRedirectOnLoad(): Promise<{
  connected: boolean;
  returnPlaylistUrl?: string;
  error?: string;
}> {
  const params = new URLSearchParams(window.location.search);
  const code = params.get('spotify_code');
  const state = params.get('spotify_state');
  const oauthError = params.get('spotify_error');

  if (!code && !oauthError) return {connected: false};

  params.delete('spotify_code');
  params.delete('spotify_state');
  params.delete('spotify_error');
  const cleanSearch = params.toString();
  window.history.replaceState(
    {},
    document.title,
    `${window.location.pathname}${cleanSearch ? `?${cleanSearch}` : ''}`
  );

  return exchangeSpotifyAuthCode(code, state, oauthError);
}

export function getSpotifyAccessToken(): string | null {
  const raw = sessionStorage.getItem(TOKEN_STORAGE_KEY);
  if (!raw) return null;
  try {
    const bundle = JSON.parse(raw) as SpotifyTokenBundle;
    if (Date.now() >= bundle.expiresAt) {
      sessionStorage.removeItem(TOKEN_STORAGE_KEY);
      return null;
    }
    return bundle.accessToken;
  } catch {
    return null;
  }
}

export function disconnectSpotify(): void {
  sessionStorage.removeItem(TOKEN_STORAGE_KEY);
}

/**
 * Reads a playlist via the official Spotify Web API (`/items` with `/tracks` fallback)
 * and never modifies the original Spotify playlist.
 */
export async function fetchSpotifyPlaylistTracks(
  playlistId: string,
  accessToken: string
): Promise<{playlistName: string; tracks: SpotifySourceTrack[]}> {
  const headers = {Authorization: `Bearer ${accessToken}`};

  const metaRes = await fetch(
    `https://api.spotify.com/v1/playlists/${encodeURIComponent(playlistId)}?fields=name`,
    {headers}
  );

  if (metaRes.status === 401) {
    disconnectSpotify();
    throw new Error(
      'Spotify session expired. Please reconnect or use CSV import.'
    );
  }
  if (metaRes.status === 403) {
    throw new Error(
      'Spotify restricted API access to this playlist. Please export it to CSV and import the CSV below.'
    );
  }
  if (!metaRes.ok) {
    throw new Error(
      `Spotify returned HTTP ${metaRes.status}. Use CSV import as a fallback.`
    );
  }

  const meta = await metaRes.json();
  const playlistName: string = meta.name || 'Imported Spotify Playlist';

  const tracks: SpotifySourceTrack[] = [];
  let nextUrl: string | null = `https://api.spotify.com/v1/playlists/${encodeURIComponent(
    playlistId
  )}/items?limit=100`;

  while (nextUrl) {
    const currentUrl: string = nextUrl;
    let res: Response = await fetch(currentUrl, {headers});
    if (res.status === 404 && currentUrl.includes('/items')) {
      res = await fetch(currentUrl.replace('/items', '/tracks'), {headers});
    }

    if (res.status === 403) {
      throw new Error(
        'Spotify blocked reading items for this playlist. Export the playlist to CSV (e.g. via Exportify) and import the CSV here.'
      );
    }
    if (!res.ok) {
      throw new Error(`Failed reading Spotify playlist items (HTTP ${res.status}).`);
    }

    const page = (await res.json()) as {
      items?: Array<{
        item?: {
          name?: string;
          artists?: Array<{name?: string}>;
          album?: {name?: string};
          duration_ms?: number;
        };
        track?: {
          name?: string;
          artists?: Array<{name?: string}>;
          album?: {name?: string};
          duration_ms?: number;
        };
      }>;
      next?: string | null;
    };
    const items = Array.isArray(page.items) ? page.items : [];
    for (const entry of items) {
      const obj = entry.item || entry.track;
      if (!obj || !obj.name) continue;
      const artists = Array.isArray(obj.artists)
        ? obj.artists
            .map((a: {name?: string}) => a.name)
            .filter(Boolean)
            .join(', ')
        : 'Unknown Artist';
      tracks.push({
        title: obj.name,
        artist: artists,
        album: obj.album?.name,
        durationMs: obj.duration_ms,
      });
    }
    nextUrl = page.next || null;
  }

  return {playlistName, tracks};
}

function parseCsvLines(text: string): string[][] {
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        currentField += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        currentField += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        currentRow.push(currentField.trim());
        currentField = '';
      } else if (ch === '\n' || ch === '\r') {
        if (ch === '\r' && next === '\n') i++;
        currentRow.push(currentField.trim());
        if (currentRow.some((cell) => cell.length > 0)) {
          rows.push(currentRow);
        }
        currentRow = [];
        currentField = '';
      } else {
        currentField += ch;
      }
    }
  }

  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField.trim());
    if (currentRow.some((cell) => cell.length > 0)) {
      rows.push(currentRow);
    }
  }

  return rows;
}

export function parseSpotifyCsv(csvText: string): SpotifySourceTrack[] {
  const rows = parseCsvLines(csvText.replace(/^\uFEFF/, ''));
  if (rows.length < 2) {
    throw new Error('CSV must include a header row and at least one track.');
  }

  const headers = rows[0].map((h) => h.toLowerCase());
  const titleIdx = headers.findIndex(
    (h) =>
      h === 'track name' ||
      h === 'title' ||
      h === 'track' ||
      h === 'name' ||
      h === 'song'
  );
  const artistIdx = headers.findIndex(
    (h) =>
      h === 'artist name(s)' ||
      h === 'artist name' ||
      h === 'artists' ||
      h === 'artist'
  );
  const albumIdx = headers.findIndex(
    (h) => h === 'album name' || h === 'album'
  );
  const durationIdx = headers.findIndex((h) => h.includes('duration'));

  if (titleIdx === -1 || artistIdx === -1) {
    throw new Error(
      'Could not find Track Name and Artist Name columns in CSV. Export from Exportify or use headers: Track Name, Artist Name(s).'
    );
  }

  const tracks: SpotifySourceTrack[] = [];
  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    const title = row[titleIdx]?.trim();
    const artist = row[artistIdx]?.trim();
    if (!title) continue;
    tracks.push({
      title,
      artist: artist || 'Unknown Artist',
      album: albumIdx >= 0 ? row[albumIdx]?.trim() : undefined,
      durationMs:
        durationIdx >= 0 ? Number(row[durationIdx]) || undefined : undefined,
    });
  }

  if (tracks.length === 0) {
    throw new Error('No tracks were found in that CSV file.');
  }
  return tracks;
}

export function parseTrackListText(raw: string): SpotifySourceTrack[] {
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  return lines.map((line) => {
    const parts = line.split(/\s+[-–—]\s+/);
    if (parts.length >= 2) {
      return {
        title: parts[0].trim(),
        artist: parts.slice(1).join(' - ').trim(),
      };
    }
    return {title: line, artist: ''};
  });
}

function normalizeForMatch(s: string): string {
  return s
    .toLowerCase()
    .replace(/\((feat\.|ft\.|with|remaster|deluxe|radio edit).*?\)/gi, '')
    .replace(/\[.*?\]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenOverlapScore(a: string, b: string): number {
  const na = normalizeForMatch(a);
  const nb = normalizeForMatch(b);
  if (!na || !nb) return 0;
  if (na === nb) return 1;
  if (nb.includes(na) || na.includes(nb)) return 0.85;

  const setA = new Set(na.split(' '));
  const setB = new Set(nb.split(' '));
  let hits = 0;
  setA.forEach((tok) => {
    if (setB.has(tok)) hits++;
  });
  return hits / Math.max(setA.size, setB.size);
}

function scoreCandidate(source: SpotifySourceTrack, candidate: Track): number {
  const titleScore = tokenOverlapScore(source.title, candidate.title);
  const primaryArtist = source.artist.split(',')[0] || source.artist;
  const artistScore = primaryArtist
    ? Math.max(
        tokenOverlapScore(primaryArtist, candidate.artist),
        tokenOverlapScore(primaryArtist, candidate.title) * 0.7
      )
    : 0.5;

  const bonus = candidate.streamable ? 0.05 : -0.5;
  return titleScore * 0.65 + artistScore * 0.35 + bonus;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function matchSpotifyTracksOnAudius(
  sources: SpotifySourceTrack[],
  config: {baseUrl?: string; apiKey?: string},
  onProgress?: (done: number, total: number) => void
): Promise<SpotifyMatchItem[]> {
  const results: SpotifyMatchItem[] = [];

  for (let i = 0; i < sources.length; i++) {
    const src = sources[i];
    const primaryArtist = src.artist.split(',')[0]?.trim() || '';
    const query = primaryArtist ? `${src.title} ${primaryArtist}` : src.title;

    let candidates: Track[] = [];
    try {
      let rawResults: Track[];
      try {
        rawResults = await audiusApi.searchTracks(query, 8, config);
      } catch (err) {
        if (err instanceof AudiusApiError && err.isRateLimit) {
          await sleep(1600);
          rawResults = await audiusApi.searchTracks(query, 8, config);
        } else {
          throw err;
        }
      }

      const scored = rawResults
        .filter((t) => t.streamable)
        .map((t) => ({track: t, score: scoreCandidate(src, t)}))
        .filter((item) => item.score >= 0.45)
        .sort((a, b) => b.score - a.score);

      candidates = scored.slice(0, 5).map((s) => s.track);

      if (candidates.length === 0 && primaryArtist) {
        const fallbackResults = await audiusApi.searchTracks(
          src.title,
          6,
          config
        );
        candidates = fallbackResults
          .filter(
            (t) =>
              t.streamable && tokenOverlapScore(src.title, t.title) >= 0.6
          )
          .slice(0, 5);
      }
    } catch {
      candidates = [];
    }

    let status: SpotifyMatchItem['status'] = 'not_found';
    let selectedTrackId: string | null = null;

    if (candidates.length === 1) {
      status = 'found';
      selectedTrackId = candidates[0].id;
    } else if (candidates.length > 1) {
      const topScore = scoreCandidate(src, candidates[0]);
      const secondScore = scoreCandidate(src, candidates[1]);
      if (topScore >= 0.88 && topScore - secondScore >= 0.15) {
        status = 'found';
        selectedTrackId = candidates[0].id;
      } else {
        status = 'multiple';
        selectedTrackId = candidates[0].id;
      }
    }

    results.push({
      source: src,
      status,
      candidates,
      selectedTrackId,
    });

    onProgress?.(i + 1, sources.length);
    if (i < sources.length - 1) {
      await sleep(120);
    }
  }

  return results;
}

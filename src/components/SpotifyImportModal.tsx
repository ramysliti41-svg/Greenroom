import React, {useEffect, useRef, useState} from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FileSpreadsheet,
  Link2,
  Loader2,
  Play,
  X,
} from 'lucide-react';
import {useLibrary} from '../context/LibraryContext';
import {usePlayer} from '../context/PlayerContext';
import {
  disconnectSpotify,
  exchangeSpotifyAuthCode,
  extractSpotifyPlaylistId,
  fetchSpotifyPlaylistTracks,
  getSpotifyAccessToken,
  matchSpotifyTracksOnAudius,
  parseSpotifyCsv,
  parseTrackListText,
  startSpotifyPkceLogin,
} from '../services/spotifyImport';
import {SpotifyMatchItem, SpotifySourceTrack, Track} from '../types/music';
import {Artwork} from './Artwork';

interface SpotifyImportModalProps {
  initialPlaylistUrl?: string;
  onClose: () => void;
  onImported: (playlistId: string) => void;
}

export const SpotifyImportModal: React.FC<SpotifyImportModalProps> = ({
  initialPlaylistUrl = '',
  onClose,
  onImported,
}) => {
  const {settings, createPlaylist} = useLibrary();
  const {playTrack} = usePlayer();
  const csvInputRef = useRef<HTMLInputElement | null>(null);

  const [tab, setTab] = useState<'url' | 'csv'>('url');
  const [playlistUrl, setPlaylistUrl] = useState(initialPlaylistUrl);
  const [playlistName, setPlaylistName] = useState('Imported from Spotify');
  const [pastedText, setPastedText] = useState('');
  const [spotifyConnected, setSpotifyConnected] = useState(() =>
    Boolean(getSpotifyAccessToken())
  );

  const [step, setStep] = useState<'input' | 'matching' | 'review'>('input');
  const [progress, setProgress] = useState({done: 0, total: 0});
  const [matches, setMatches] = useState<SpotifyMatchItem[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setSpotifyConnected(Boolean(getSpotifyAccessToken()));

    const onMessage = async (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      if (event.data?.type !== 'GREENROOM_SPOTIFY_AUTH') return;

      const res = await exchangeSpotifyAuthCode(
        event.data.code || null,
        event.data.state || null,
        event.data.error || null
      );

      if (res.error) {
        setError(res.error);
        return;
      }

      if (res.connected) {
        setSpotifyConnected(true);
        if (res.returnPlaylistUrl) {
          setPlaylistUrl(res.returnPlaylistUrl);
        }
      }
    };

    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  const runAudiusMatching = async (
    sources: SpotifySourceTrack[],
    suggestedName?: string
  ) => {
    if (suggestedName) setPlaylistName(suggestedName);
    setError(null);
    setStep('matching');
    setProgress({done: 0, total: sources.length});

    const matched = await matchSpotifyTracksOnAudius(
      sources,
      {baseUrl: settings.audiusBaseUrl, apiKey: settings.audiusApiKey},
      (done, total) => setProgress({done, total})
    );
    setMatches(matched);
    setStep('review');
  };

  const handleSpotifyUrlImport = async () => {
    setError(null);
    const id = extractSpotifyPlaylistId(playlistUrl);
    if (!id) {
      setError(
        'Paste a valid Spotify playlist link (e.g. https://open.spotify.com/playlist/...).'
      );
      return;
    }

    const token = getSpotifyAccessToken();
    if (!token) {
      try {
        await startSpotifyPkceLogin(settings.spotifyClientId, playlistUrl);
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : 'Spotify login requires a Public Client ID in Settings, or use CSV import.'
        );
      }
      return;
    }

    try {
      const result = await fetchSpotifyPlaylistTracks(id, token);
      if (result.tracks.length === 0) {
        setError('This Spotify playlist contains no readable tracks.');
        return;
      }
      await runAudiusMatching(result.tracks, result.playlistName);
    } catch (err) {
      setSpotifyConnected(Boolean(getSpotifyAccessToken()));
      setError(
        err instanceof Error
          ? err.message
          : 'Could not read Spotify playlist. Switch to CSV Import as a fallback.'
      );
    }
  };

  const handleCsvFile = async (file: File) => {
    setError(null);
    try {
      const text = await file.text();
      const tracks = parseSpotifyCsv(text);
      const cleanName = file.name.replace(/\.csv$/i, '').replace(/_/g, ' ');
      await runAudiusMatching(tracks, cleanName || 'Imported Spotify CSV');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to parse CSV file.'
      );
    }
  };

  const handlePastedList = async () => {
    setError(null);
    const tracks = parseTrackListText(pastedText);
    if (tracks.length === 0) {
      setError(
        'Paste at least one line formatted as "Track Title - Artist".'
      );
      return;
    }
    await runAudiusMatching(tracks, 'Imported Tracklist');
  };

  const updateSelection = (index: number, trackId: string | null) => {
    setMatches((prev) =>
      prev.map((m, idx) =>
        idx === index ? {...m, selectedTrackId: trackId} : m
      )
    );
  };

  const selectedTracks: Track[] = matches
    .map((m) => m.candidates.find((c) => c.id === m.selectedTrackId))
    .filter((t): t is Track => Boolean(t));

  const foundCount = matches.filter((m) => m.status === 'found').length;
  const multipleCount = matches.filter((m) => m.status === 'multiple').length;
  const notFoundCount = matches.filter((m) => m.status === 'not_found').length;

  const handleFinalizeImport = async () => {
    if (selectedTracks.length === 0) {
      setError('No matched Audius tracks are selected to import.');
      return;
    }
    const created = await createPlaylist(
      playlistName,
      selectedTracks,
      'spotify'
    );
    onImported(created.id);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-end md:items-center justify-center"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl max-h-[90dvh] rounded-t-3xl md:rounded-3xl bg-[#101512] border border-white/[0.08] p-5 pb-safe overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1 bg-white/15 rounded-full mx-auto mb-3 md:hidden" />

        <div className="flex items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="font-display text-lg font-bold text-[#F3F7F4]">
              Import from Spotify
            </h2>
            <p className="text-xs text-[#98A69E]">
              Matches tracks on Audius and preserves your original Spotify
              playlist
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center text-[#98A69E] hover:text-white"
          >
            <X size={20} />
          </button>
        </div>

        {error && (
          <div className="mb-3 px-3.5 py-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-200 text-xs flex items-start gap-2.5">
            <AlertCircle size={16} className="shrink-0 mt-0.5 text-red-400" />
            <span>{error}</span>
          </div>
        )}

        {step === 'input' && (
          <>
            <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#0A0D0B] border border-white/[0.06] mb-4">
              <button
                type="button"
                onClick={() => setTab('url')}
                className={`min-h-[40px] px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                  tab === 'url'
                    ? 'bg-[#18211C] text-emerald-300'
                    : 'text-[#89978F] hover:text-white'
                }`}
              >
                <Link2 size={14} />
                <span>Playlist URL</span>
              </button>
              <button
                type="button"
                onClick={() => setTab('csv')}
                className={`min-h-[40px] px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                  tab === 'csv'
                    ? 'bg-[#18211C] text-emerald-300'
                    : 'text-[#89978F] hover:text-white'
                }`}
              >
                <FileSpreadsheet size={14} />
                <span>CSV / Tracklist</span>
              </button>
            </div>

            {tab === 'url' ? (
              <div className="space-y-3">
                <p className="text-xs text-[#98A69E] leading-relaxed">
                  Uses read-only Spotify OAuth PKCE. If you haven&apos;t added a
                  Spotify Client ID in Settings, or if Spotify restricts API
                  access to a third-party playlist, switch to{' '}
                  <button
                    type="button"
                    onClick={() => setTab('csv')}
                    className="text-emerald-400 underline font-medium"
                  >
                    CSV / Tracklist
                  </button>
                  .
                </p>

                <input
                  className="w-full min-h-[44px] rounded-xl bg-[#0A0D0B] border border-white/[0.08] px-3.5 text-sm outline-none focus:border-emerald-500"
                  placeholder="https://open.spotify.com/playlist/..."
                  value={playlistUrl}
                  onChange={(e) => setPlaylistUrl(e.target.value)}
                />

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => void handleSpotifyUrlImport()}
                    className="flex-1 min-h-[46px] px-4 rounded-xl bg-emerald-400 text-[#04140D] font-semibold text-sm hover:bg-emerald-300 transition-colors"
                  >
                    {spotifyConnected
                      ? 'Fetch & Match Tracks'
                      : 'Connect Spotify & Match'}
                  </button>
                  {spotifyConnected && (
                    <button
                      type="button"
                      onClick={() => {
                        disconnectSpotify();
                        setSpotifyConnected(false);
                      }}
                      className="min-h-[46px] px-4 rounded-xl bg-[#161B18] border border-white/[0.08] text-xs font-medium text-[#B8C4BD]"
                    >
                      Disconnect
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="p-4 rounded-2xl bg-[#151B18] border border-white/[0.06]">
                  <div className="text-sm font-semibold text-[#F3F7F4] mb-1">
                    Import Spotify CSV
                  </div>
                  <p className="text-xs text-[#98A69E] mb-3 leading-relaxed">
                    Supports Exportify CSV headers (<code>Track Name</code>,{' '}
                    <code>Artist Name(s)</code>) or standard{' '}
                    <code>title,artist</code> CSV files.
                  </p>
                  <input
                    ref={csvInputRef}
                    type="file"
                    accept=".csv,text/csv"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) void handleCsvFile(file);
                      e.target.value = '';
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => csvInputRef.current?.click()}
                    className="w-full min-h-[44px] rounded-xl bg-emerald-400 text-[#04140D] font-semibold text-sm flex items-center justify-center gap-2 hover:bg-emerald-300 transition-colors"
                  >
                    <FileSpreadsheet size={17} />
                    <span>Choose CSV File</span>
                  </button>
                </div>

                <div className="p-4 rounded-2xl bg-[#151B18] border border-white/[0.06]">
                  <div className="text-sm font-semibold text-[#F3F7F4] mb-1">
                    Or Paste Tracklist
                  </div>
                  <p className="text-xs text-[#98A69E] mb-2">
                    One song per line formatted as <code>Title - Artist</code>.
                  </p>
                  <textarea
                    rows={4}
                    placeholder={'Starlight - Jai Wolf\nTouch - Daft Punk'}
                    value={pastedText}
                    onChange={(e) => setPastedText(e.target.value)}
                    className="w-full rounded-xl bg-[#0A0D0B] border border-white/[0.08] p-3 text-sm outline-none focus:border-emerald-500 mb-3 resize-y"
                  />
                  <button
                    type="button"
                    onClick={() => void handlePastedList()}
                    className="w-full min-h-[44px] rounded-xl bg-[#1D2520] border border-white/[0.08] text-sm font-medium text-[#F3F7F4] hover:bg-[#232D27] transition-colors"
                  >
                    Match Pasted Tracks on Audius
                  </button>
                </div>
              </div>
            )}
          </>
        )}

        {step === 'matching' && (
          <div className="py-12 text-center">
            <Loader2
              size={30}
              className="mx-auto mb-3 text-emerald-400 animate-spin"
            />
            <div className="font-semibold text-base text-[#F3F7F4]">
              Matching against Audius catalogue…
            </div>
            <div className="font-mono-num text-xs text-[#98A69E] mt-1.5">
              Checked {progress.done} of {progress.total} tracks
            </div>
          </div>
        )}

        {step === 'review' && (
          <div className="space-y-3">
            <input
              className="w-full min-h-[44px] rounded-xl bg-[#0A0D0B] border border-white/[0.08] px-3.5 text-sm font-medium outline-none focus:border-emerald-500"
              value={playlistName}
              onChange={(e) => setPlaylistName(e.target.value)}
              placeholder="Greenroom playlist name"
            />

            <div className="flex flex-wrap items-center gap-3 text-xs font-mono-num">
              <span className="text-emerald-400 font-semibold">
                Found: {foundCount}
              </span>
              <span aria-hidden="true" className="text-[#5C6961]">
                ·
              </span>
              <span className="text-amber-300 font-semibold">
                Multiple Matches: {multipleCount}
              </span>
              <span aria-hidden="true" className="text-[#5C6961]">
                ·
              </span>
              <span className="text-red-400 font-semibold">
                Not Found: {notFoundCount}
              </span>
            </div>

            <div className="max-h-[44dvh] overflow-y-auto divide-y divide-white/[0.06] border-y border-white/[0.06]">
              {matches.map((item, idx) => {
                const chosen =
                  item.candidates.find((c) => c.id === item.selectedTrackId) ||
                  null;

                const statusText =
                  item.status === 'found'
                    ? 'Found'
                    : item.status === 'multiple'
                      ? 'Multiple Matches'
                      : 'Not Found';
                const statusClass =
                  item.status === 'found'
                    ? 'text-emerald-400'
                    : item.status === 'multiple'
                      ? 'text-amber-300'
                      : 'text-red-400';

                return (
                  <div
                    key={`${item.source.title}-${idx}`}
                    className="py-3 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-[#F3F7F4] truncate">
                          {item.source.title}
                        </div>
                        <div className="text-xs text-[#98A69E] truncate">
                          {item.source.artist || 'Unknown Artist'}
                        </div>
                      </div>
                      <span
                        className={`text-xs font-semibold shrink-0 ${statusClass}`}
                      >
                        {statusText}
                      </span>
                    </div>

                    {item.candidates.length === 0 ? (
                      <div className="text-xs text-[#6E7C74]">
                        No streamable match on Audius. This track will be
                        skipped.
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {chosen && (
                          <div className="flex items-center gap-2.5 p-2 rounded-xl bg-emerald-500/[0.07]">
                            <Artwork
                              src={chosen.artworkUrl}
                              alt={chosen.title}
                              sizeClass="w-9 h-9"
                              radiusClass="rounded-lg"
                            />
                            <div className="flex-1 min-w-0">
                              <div className="text-xs font-semibold text-[#F3F7F4] truncate">
                                {chosen.title}
                              </div>
                              <div className="text-[11px] text-[#98A69E] truncate">
                                {chosen.artist} · Streamable
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => void playTrack(chosen)}
                              aria-label="Preview matched track"
                              className="min-w-[40px] min-h-[40px] rounded-full flex items-center justify-center text-emerald-300 hover:bg-emerald-500/15"
                            >
                              <Play size={15} fill="currentColor" />
                            </button>
                          </div>
                        )}

                        <select
                          value={item.selectedTrackId || ''}
                          onChange={(e) =>
                            updateSelection(idx, e.target.value || null)
                          }
                          className="w-full min-h-[40px] rounded-xl bg-[#0A0D0B] border border-white/[0.08] px-3 text-xs outline-none focus:border-emerald-500"
                        >
                          <option value="">Skip this track</option>
                          {item.candidates.map((cand) => (
                            <option key={cand.id} value={cand.id}>
                              {cand.title} — {cand.artist}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => setStep('input')}
                className="min-h-[46px] px-4 rounded-xl bg-[#161B18] border border-white/[0.08] text-sm font-medium text-[#B8C4BD]"
              >
                Back
              </button>
              <button
                type="button"
                disabled={selectedTracks.length === 0}
                onClick={() => void handleFinalizeImport()}
                className="flex-1 min-h-[46px] px-4 rounded-xl bg-emerald-400 text-[#04140D] font-semibold text-sm flex items-center justify-center gap-2 disabled:opacity-45"
              >
                <CheckCircle2 size={17} />
                <span>
                  Import {selectedTracks.length}{' '}
                  {selectedTracks.length === 1 ? 'Track' : 'Tracks'}
                </span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

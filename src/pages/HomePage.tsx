import React, {useCallback, useEffect, useState} from 'react';
import {AlertTriangle, RefreshCw, Sparkles, WifiOff} from 'lucide-react';
import {Artwork} from '../components/Artwork';
import {PWAInstallButton} from '../components/PWAInstallButton';
import {TrackRow} from '../components/TrackRow';
import {useLibrary} from '../context/LibraryContext';
import {usePlayer} from '../context/PlayerContext';
import {useOnlineStatus} from '../hooks/usePWA';
import {audiusApi} from '../services/audius';
import {AudiusPlaylistResult, Track} from '../types/music';

const GENRES = [
  'All',
  'Electronic',
  'Hip-Hop/Rap',
  'Pop',
  'R&B/Soul',
  'Rock',
  'Ambient',
];

interface HomePageProps {
  onAddToPlaylist: (track: Track) => void;
  onOpenSpotifyImport: () => void;
}

export const HomePage: React.FC<HomePageProps> = ({
  onAddToPlaylist,
  onOpenSpotifyImport,
}) => {
  const {
    settings,
    tracksById,
    recentTrackIds,
    likedIds,
    toggleLike,
    upsertTracks,
    saveAudiusTrackOffline,
  } = useLibrary();
  const {currentTrack, playTrack, addToQueue} = usePlayer();
  const isOnline = useOnlineStatus();

  const [genre, setGenre] = useState('All');
  const [trending, setTrending] = useState<Track[]>([]);
  const [featuredPlaylists, setFeaturedPlaylists] = useState<
    AudiusPlaylistResult[]
  >([]);
  const [selectedPlaylist, setSelectedPlaylist] = useState<{
    meta: AudiusPlaylistResult;
    tracks: Track[];
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const loadFeed = useCallback(async () => {
    if (!navigator.onLine) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const cfg = {
        baseUrl: settings.audiusBaseUrl,
        apiKey: settings.audiusApiKey,
      };
      const [tracks, pls] = await Promise.all([
        audiusApi.getTrendingTracks({genre, time: 'week', limit: 24}, cfg),
        audiusApi.getTrendingPlaylists(10, cfg),
      ]);
      setTrending(tracks);
      setFeaturedPlaylists(pls);
      await upsertTracks(tracks);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not load Audius trending tracks.'
      );
    } finally {
      setLoading(false);
    }
  }, [genre, settings.audiusApiKey, settings.audiusBaseUrl, upsertTracks]);

  useEffect(() => {
    void loadFeed();
  }, [loadFeed]);

  const openAudiusPlaylist = async (pl: AudiusPlaylistResult) => {
    setError(null);
    try {
      const tracks = await audiusApi.getPlaylistTracks(pl.id, {
        baseUrl: settings.audiusBaseUrl,
        apiKey: settings.audiusApiKey,
      });
      await upsertTracks(tracks);
      setSelectedPlaylist({meta: pl, tracks});
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load playlist.'
      );
    }
  };

  const recentTracks = recentTrackIds
    .map((id) => tracksById[id])
    .filter((t): t is Track => Boolean(t))
    .slice(0, 8);

  return (
    <div className="px-4 md:px-8 pt-safe pt-4 pb-36 md:pb-28 max-w-6xl mx-auto w-full">
      {/* Header */}
      <header className="flex items-center justify-between gap-4 mb-6">
        <div className="flex items-center gap-2.5">
          <svg
            viewBox="0 0 32 32"
            className="w-7 h-7 md:hidden shrink-0"
            aria-hidden="true"
          >
            <rect width="32" height="32" rx="8" fill="#121A15" />
            <circle
              cx="16"
              cy="16"
              r="9.5"
              fill="none"
              stroke="#34D399"
              strokeWidth="2.5"
            />
            <path
              d="M16 11a5 5 0 1 0 4.6 6.8H16.5v-2.2h6.8v.8A7.3 7.3 0 1 1 16 8.7c2 0 3.8.8 5.1 2l-1.7 1.7A4.9 4.9 0 0 0 16 11z"
              fill="#34D399"
            />
          </svg>
          <h1 className="font-display text-2xl md:text-3xl font-bold tracking-tight text-[#F3F7F4] whitespace-nowrap">
            Greenroom
          </h1>
        </div>

        <div className="flex items-center gap-2">
          <div className="md:hidden">
            <PWAInstallButton variant="compact" />
          </div>
          <button
            type="button"
            onClick={onOpenSpotifyImport}
            className="min-h-[44px] px-3.5 rounded-xl bg-[#161B18] border border-white/[0.08] text-xs font-semibold text-emerald-300 flex items-center gap-1.5 hover:bg-[#1D2420] transition-colors whitespace-nowrap shrink-0"
          >
            <Sparkles size={14} />
            <span>Import Spotify</span>
          </button>
        </div>
      </header>

      {!isOnline && (
        <div className="mb-5 px-4 py-3 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-200 text-xs flex items-start gap-2.5">
          <WifiOff size={16} className="shrink-0 mt-0.5 text-amber-300" />
          <span>
            Offline mode active. Open the <strong>Library</strong> tab to play
            saved offline tracks and local iPhone audio files.
          </span>
        </div>
      )}

      {/* Recently Played */}
      {recentTracks.length > 0 && (
        <section className="mb-7">
          <h2 className="font-display text-lg font-semibold tracking-tight text-[#F3F7F4] mb-3">
            Recently Played
          </h2>
          <div className="flex md:grid md:grid-cols-4 lg:grid-cols-5 gap-3.5 overflow-x-auto no-scrollbar pb-1">
            {recentTracks.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => void playTrack(t, recentTracks)}
                className="w-[138px] md:w-auto shrink-0 text-left group"
              >
                <Artwork
                  src={t.artworkUrl}
                  alt={t.title}
                  sizeClass="w-[138px] h-[138px] md:w-full md:aspect-square md:h-auto"
                  radiusClass="rounded-2xl"
                  iconSize={36}
                  isLocal={t.source === 'local'}
                />
                <div className="mt-2 text-sm font-semibold text-[#F3F7F4] truncate group-hover:text-emerald-300 transition-colors">
                  {t.title}
                </div>
                <div className="text-xs text-[#98A69E] truncate">{t.artist}</div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Recommended Playlists */}
      {featuredPlaylists.length > 0 && (
        <section className="mb-7">
          <h2 className="font-display text-lg font-semibold tracking-tight text-[#F3F7F4] mb-3">
            Recommended Playlists
          </h2>
          <div className="flex md:grid md:grid-cols-4 lg:grid-cols-5 gap-3.5 overflow-x-auto no-scrollbar pb-1">
            {featuredPlaylists.map((pl) => (
              <button
                key={pl.id}
                type="button"
                onClick={() => void openAudiusPlaylist(pl)}
                className="w-[144px] md:w-auto shrink-0 text-left group"
              >
                <Artwork
                  src={pl.artworkUrl}
                  alt={pl.name}
                  sizeClass="w-[144px] h-[144px] md:w-full md:aspect-square md:h-auto"
                  radiusClass="rounded-2xl"
                  iconSize={38}
                />
                <div className="mt-2 text-sm font-semibold text-[#F3F7F4] truncate group-hover:text-emerald-300 transition-colors">
                  {pl.name}
                </div>
                <div className="text-xs text-[#98A69E] truncate">
                  {pl.creatorName} · {pl.trackCount} tracks
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {selectedPlaylist && (
        <section className="mb-7 p-4 rounded-2xl bg-[#111613] border border-white/[0.07]">
          <div className="flex items-center justify-between gap-3 mb-3">
            <div className="min-w-0">
              <h3 className="font-display text-base font-bold text-[#F3F7F4] truncate">
                {selectedPlaylist.meta.name}
              </h3>
              <p className="text-xs text-[#98A69E]">
                By {selectedPlaylist.meta.creatorName}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSelectedPlaylist(null)}
              className="min-h-[40px] px-3.5 rounded-xl bg-[#18201B] text-xs font-medium text-[#B8C4BD]"
            >
              Close
            </button>
          </div>
          {selectedPlaylist.tracks.map((track) => (
            <TrackRow
              key={track.id}
              track={track}
              isActive={currentTrack?.id === track.id}
              isLiked={likedIds.has(track.id)}
              onPlay={() => void playTrack(track, selectedPlaylist.tracks)}
              onToggleLike={() => void toggleLike(track)}
              onAddToPlaylist={() => onAddToPlaylist(track)}
              onAddToQueue={() => addToQueue(track)}
            />
          ))}
        </section>
      )}

      {/* Trending on Audius */}
      <section>
        <div className="flex items-center justify-between gap-3 mb-3">
          <h2 className="font-display text-lg font-semibold tracking-tight text-[#F3F7F4]">
            Trending on Audius
          </h2>
          <button
            type="button"
            onClick={() => void loadFeed()}
            aria-label="Refresh trending tracks"
            className="min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center text-[#98A69E] hover:text-white transition-colors"
          >
            <RefreshCw size={17} />
          </button>
        </div>

        {/* Interactive Genre Filter Controls */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-3 mb-2">
          {GENRES.map((g) => {
            const active = genre === g;
            return (
              <button
                key={g}
                type="button"
                onClick={() => setGenre(g)}
                className={`min-h-[40px] px-3.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/35'
                    : 'bg-[#141916] text-[#98A69E] border border-white/[0.06] hover:text-white'
                }`}
              >
                {g}
              </button>
            );
          })}
        </div>

        {error && (
          <div className="mb-4 px-4 py-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-200 text-xs flex items-center gap-3">
            <AlertTriangle size={16} className="shrink-0 text-red-400" />
            <span className="flex-1">{error}</span>
            <button
              type="button"
              onClick={() => void loadFeed()}
              className="font-semibold text-red-300 shrink-0"
            >
              Retry
            </button>
          </div>
        )}

        {loading ? (
          <div className="py-12 text-center text-sm text-[#89978F]">
            Loading Audius catalogue…
          </div>
        ) : trending.length === 0 ? (
          <div className="py-12 text-center text-sm text-[#89978F]">
            {isOnline
              ? `No trending tracks found for ${genre}.`
              : 'Connect to the internet to browse Audius trending tracks.'}
          </div>
        ) : (
          <div className="md:grid md:grid-cols-2 md:gap-x-6">
            {trending.map((rawTrack) => {
              const track = tracksById[rawTrack.id] || rawTrack;
              return (
                <TrackRow
                  key={track.id}
                  track={track}
                  isActive={currentTrack?.id === track.id}
                  isLiked={likedIds.has(track.id)}
                  isDownloading={downloadingId === track.id}
                  onPlay={() => void playTrack(track, trending)}
                  onToggleLike={() => void toggleLike(track)}
                  onAddToPlaylist={() => onAddToPlaylist(track)}
                  onAddToQueue={() => addToQueue(track)}
                  onSaveOffline={async () => {
                    setDownloadingId(track.id);
                    try {
                      await saveAudiusTrackOffline(track);
                    } catch (err) {
                      setError(
                        err instanceof Error ? err.message : 'Download failed.'
                      );
                    } finally {
                      setDownloadingId(null);
                    }
                  }}
                />
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};

import React, {useEffect, useState} from 'react';
import {
  AlertCircle,
  ChevronLeft,
  Loader2,
  Search as SearchIcon,
  X,
} from 'lucide-react';
import {Artwork} from '../components/Artwork';
import {TrackRow} from '../components/TrackRow';
import {useLibrary} from '../context/LibraryContext';
import {usePlayer} from '../context/PlayerContext';
import {audiusApi} from '../services/audius';
import {ArtistResult, AudiusPlaylistResult, Track} from '../types/music';

interface SearchPageProps {
  onAddToPlaylist: (track: Track) => void;
}

export const SearchPage: React.FC<SearchPageProps> = ({onAddToPlaylist}) => {
  const {
    settings,
    tracksById,
    likedIds,
    toggleLike,
    upsertTracks,
    saveAudiusTrackOffline,
  } = useLibrary();
  const {currentTrack, playTrack, addToQueue} = usePlayer();

  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'songs' | 'artists' | 'playlists'>(
    'songs'
  );
  const [tracks, setTracks] = useState<Track[]>([]);
  const [artists, setArtists] = useState<ArtistResult[]>([]);
  const [playlists, setPlaylists] = useState<AudiusPlaylistResult[]>([]);

  const [drillTitle, setDrillTitle] = useState<string | null>(null);
  const [drillTracks, setDrillTracks] = useState<Track[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setTracks([]);
      setArtists([]);
      setPlaylists([]);
      setError(null);
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    setLoading(true);
    setError(null);
    setDrillTitle(null);

    const timer = window.setTimeout(async () => {
      try {
        const cfg = {
          baseUrl: settings.audiusBaseUrl,
          apiKey: settings.audiusApiKey,
          signal: controller.signal,
        };
        const [foundTracks, foundArtists, foundPlaylists] = await Promise.all([
          audiusApi.searchTracks(trimmed, 25, cfg),
          audiusApi.searchArtists(trimmed, 12, cfg),
          audiusApi.searchPlaylists(trimmed, 10, cfg),
        ]);
        if (controller.signal.aborted) return;
        setTracks(foundTracks);
        setArtists(foundArtists);
        setPlaylists(foundPlaylists);
        await upsertTracks(foundTracks);
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setError(err instanceof Error ? err.message : 'Search failed.');
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, 350);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, settings.audiusApiKey, settings.audiusBaseUrl, upsertTracks]);

  const openArtist = async (artist: ArtistResult) => {
    setLoading(true);
    setError(null);
    try {
      const list = await audiusApi.getArtistTracks(artist.id, 30, {
        baseUrl: settings.audiusBaseUrl,
        apiKey: settings.audiusApiKey,
      });
      await upsertTracks(list);
      setDrillTitle(artist.name);
      setDrillTracks(list);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load artist tracks.'
      );
    } finally {
      setLoading(false);
    }
  };

  const openPlaylist = async (pl: AudiusPlaylistResult) => {
    setLoading(true);
    setError(null);
    try {
      const list = await audiusApi.getPlaylistTracks(pl.id, {
        baseUrl: settings.audiusBaseUrl,
        apiKey: settings.audiusApiKey,
      });
      await upsertTracks(list);
      setDrillTitle(pl.name);
      setDrillTracks(list);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to load album or playlist tracks.'
      );
    } finally {
      setLoading(false);
    }
  };

  const renderTrackList = (list: Track[]) => (
    <div className="md:grid md:grid-cols-2 md:gap-x-6">
      {list.map((rawTrack) => {
        const track = tracksById[rawTrack.id] || rawTrack;
        return (
          <TrackRow
            key={track.id}
            track={track}
            isActive={currentTrack?.id === track.id}
            isLiked={likedIds.has(track.id)}
            isDownloading={downloadingId === track.id}
            onPlay={() => void playTrack(track, list)}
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
  );

  return (
    <div className="px-4 md:px-8 pt-safe pt-4 pb-36 md:pb-28 max-w-6xl mx-auto w-full">
      <header className="mb-4">
        <h1 className="font-display text-2xl md:text-3xl font-bold tracking-tight text-[#F3F7F4]">
          Search
        </h1>
      </header>

      {/* Search Bar */}
      <div className="relative mb-4 max-w-2xl">
        <SearchIcon
          size={18}
          className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#738078] pointer-events-none"
        />
        <input
          className="w-full min-h-[46px] rounded-xl bg-[#111613] border border-white/[0.08] pl-10 pr-11 text-[15px] outline-none focus:border-emerald-500 transition-colors"
          placeholder="Search Audius songs, artists, albums..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          autoCapitalize="none"
          autoCorrect="off"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery('')}
            aria-label="Clear search"
            className="absolute right-1 top-1/2 -translate-y-1/2 min-w-[40px] min-h-[40px] flex items-center justify-center text-[#98A69E] hover:text-white"
          >
            <X size={17} />
          </button>
        )}
      </div>

      {drillTitle ? (
        <>
          <button
            type="button"
            onClick={() => setDrillTitle(null)}
            className="min-h-[40px] px-3.5 rounded-xl bg-[#161B18] border border-white/[0.07] text-xs font-semibold text-[#D1DBD5] inline-flex items-center gap-1.5 mb-4"
          >
            <ChevronLeft size={16} />
            <span>Back to results</span>
          </button>
          <h2 className="font-display text-lg font-bold text-[#F3F7F4] mb-3">
            {drillTitle}
          </h2>
          {drillTracks.length === 0 ? (
            <div className="py-12 text-center text-sm text-[#89978F]">
              No tracks available in this collection.
            </div>
          ) : (
            renderTrackList(drillTracks)
          )}
        </>
      ) : (
        <>
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar mb-4">
            <button
              type="button"
              onClick={() => setFilter('songs')}
              className={`min-h-[40px] px-3.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                filter === 'songs'
                  ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/35'
                  : 'bg-[#141916] text-[#98A69E] border border-white/[0.06]'
              }`}
            >
              Songs ({tracks.length})
            </button>
            <button
              type="button"
              onClick={() => setFilter('artists')}
              className={`min-h-[40px] px-3.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                filter === 'artists'
                  ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/35'
                  : 'bg-[#141916] text-[#98A69E] border border-white/[0.06]'
              }`}
            >
              Artists ({artists.length})
            </button>
            <button
              type="button"
              onClick={() => setFilter('playlists')}
              className={`min-h-[40px] px-3.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                filter === 'playlists'
                  ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/35'
                  : 'bg-[#141916] text-[#98A69E] border border-white/[0.06]'
              }`}
            >
              Albums & Playlists ({playlists.length})
            </button>
          </div>

          {error && (
            <div className="mb-4 px-4 py-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-200 text-xs flex items-center gap-2.5">
              <AlertCircle size={16} className="shrink-0 text-red-400" />
              <span>{error}</span>
            </div>
          )}

          {!query.trim() ? (
            <div className="py-12 text-center text-sm text-[#89978F] max-w-md mx-auto leading-relaxed">
              Search independent songs, artists, albums, and playlists on
              Audius. Play any track immediately or save it to your Greenroom
              playlists.
            </div>
          ) : loading ? (
            <div className="py-12 text-center text-sm text-[#89978F]">
              <Loader2
                size={24}
                className="mx-auto mb-2 text-emerald-400 animate-spin"
              />
              <div>Searching Audius…</div>
            </div>
          ) : filter === 'songs' ? (
            tracks.length === 0 ? (
              <div className="py-12 text-center text-sm text-[#89978F]">
                No songs matched &ldquo;{query}&rdquo; on Audius.
              </div>
            ) : (
              renderTrackList(tracks)
            )
          ) : filter === 'artists' ? (
            artists.length === 0 ? (
              <div className="py-12 text-center text-sm text-[#89978F]">
                No artists matched &ldquo;{query}&rdquo;.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {artists.map((artist) => (
                  <button
                    key={artist.id}
                    type="button"
                    onClick={() => void openArtist(artist)}
                    className="p-3 rounded-2xl bg-[#121714] border border-white/[0.06] flex items-center gap-3 text-left hover:bg-[#171E1A] transition-colors min-h-[68px]"
                  >
                    <Artwork
                      src={artist.avatarUrl}
                      alt={artist.name}
                      sizeClass="w-12 h-12"
                      radiusClass="rounded-full"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="font-semibold text-sm text-[#F3F7F4] truncate">
                        {artist.name}
                      </div>
                      <div className="text-xs text-[#98A69E] truncate">
                        @{artist.handle} · {artist.trackCount} tracks
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            )
          ) : playlists.length === 0 ? (
            <div className="py-12 text-center text-sm text-[#89978F]">
              No albums or playlists matched &ldquo;{query}&rdquo;.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {playlists.map((pl) => (
                <button
                  key={pl.id}
                  type="button"
                  onClick={() => void openPlaylist(pl)}
                  className="p-3 rounded-2xl bg-[#121714] border border-white/[0.06] flex items-center gap-3 text-left hover:bg-[#171E1A] transition-colors min-h-[68px]"
                >
                  <Artwork
                    src={pl.artworkUrl}
                    alt={pl.name}
                    sizeClass="w-12 h-12"
                    radiusClass="rounded-xl"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="font-semibold text-sm text-[#F3F7F4] truncate">
                      {pl.name}
                    </div>
                    <div className="text-xs text-[#98A69E] truncate">
                      {pl.isAlbum ? 'Album' : 'Playlist'} · {pl.creatorName} ·{' '}
                      {pl.trackCount} tracks
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
};

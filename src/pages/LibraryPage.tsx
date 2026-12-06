import React, {useMemo, useRef, useState} from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Edit3,
  FolderUp,
  Heart,
  History,
  ListMusic,
  Play,
  Plus,
  Search,
  Sparkles,
  Trash2,
  WifiOff,
} from 'lucide-react';
import {TrackRow} from '../components/TrackRow';
import {useLibrary} from '../context/LibraryContext';
import {usePlayer} from '../context/PlayerContext';
import {Track} from '../types/music';

interface LibraryPageProps {
  selectedPlaylistId: string | null;
  onSelectPlaylist: (id: string | null) => void;
  onAddToPlaylist: (track: Track) => void;
  onOpenSpotifyImport: () => void;
}

type LibraryView = 'playlists' | 'offline' | 'liked' | 'recent';

export const LibraryPage: React.FC<LibraryPageProps> = ({
  selectedPlaylistId,
  onSelectPlaylist,
  onAddToPlaylist,
  onOpenSpotifyImport,
}) => {
  const {
    tracksById,
    playlists,
    likedIds,
    recentTrackIds,
    createPlaylist,
    renamePlaylist,
    deletePlaylist,
    removeTrackFromPlaylist,
    toggleLike,
    importLocalFiles,
    removeOfflineAudio,
  } = useLibrary();

  const {currentTrack, playTrack, addToQueue} = usePlayer();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [view, setView] = useState<LibraryView>('playlists');
  const [libraryFilter, setLibraryFilter] = useState('');
  const [newPlaylistName, setNewPlaylistName] = useState('');
  const [showNewForm, setShowNewForm] = useState(false);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameText, setRenameText] = useState('');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const allLibraryTracks = useMemo(() => Object.values(tracksById), [tracksById]);

  const likedTracks = useMemo(
    () =>
      Array.from(likedIds)
        .map((id) => tracksById[id])
        .filter((t): t is Track => Boolean(t)),
    [likedIds, tracksById]
  );

  const offlineTracks = useMemo(
    () => allLibraryTracks.filter((t) => t.offlineReady || t.source === 'local'),
    [allLibraryTracks]
  );

  const recentTracks = useMemo(
    () =>
      recentTrackIds
        .map((id) => tracksById[id])
        .filter((t): t is Track => Boolean(t)),
    [recentTrackIds, tracksById]
  );

  const filterTracks = (list: Track[]) => {
    const q = libraryFilter.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.artist.toLowerCase().includes(q) ||
        (t.album && t.album.toLowerCase().includes(q))
    );
  };

  const handleLocalImport = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    try {
      const imported = await importLocalFiles(files);
      if (imported.length === 0) {
        setStatusMsg('No supported audio files were selected.');
      } else {
        setStatusMsg(
          `Imported ${imported.length} local ${
            imported.length === 1 ? 'file' : 'files'
          } for offline playback.`
        );
        setView('offline');
        onSelectPlaylist(null);
      }
    } catch (err) {
      setStatusMsg(
        err instanceof Error ? err.message : 'Failed to import local audio.'
      );
    }
  };

  const handleCreatePlaylist = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPlaylistName.trim()) return;
    const pl = await createPlaylist(newPlaylistName);
    setNewPlaylistName('');
    setShowNewForm(false);
    onSelectPlaylist(pl.id);
  };

  const activePlaylist =
    playlists.find((p) => p.id === selectedPlaylistId) || null;

  if (activePlaylist) {
    const plTracks = filterTracks(
      activePlaylist.trackIds
        .map((id) => tracksById[id])
        .filter((t): t is Track => Boolean(t))
    );

    return (
      <div className="px-4 md:px-8 pt-safe pt-4 pb-36 md:pb-28 max-w-6xl mx-auto w-full">
        <div className="flex items-center justify-between gap-2 mb-4">
          <button
            type="button"
            onClick={() => onSelectPlaylist(null)}
            className="min-h-[44px] px-3.5 rounded-xl bg-[#161B18] border border-white/[0.07] text-xs font-semibold text-[#D1DBD5] inline-flex items-center gap-1.5"
          >
            <ChevronLeft size={16} />
            <span>Library</span>
          </button>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => {
                setRenamingId(activePlaylist.id);
                setRenameText(activePlaylist.name);
              }}
              aria-label="Rename playlist"
              className="min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center text-[#98A69E] hover:text-white"
            >
              <Edit3 size={18} />
            </button>

            <button
              type="button"
              onClick={() => {
                void deletePlaylist(activePlaylist.id);
                onSelectPlaylist(null);
              }}
              aria-label="Delete playlist"
              className="min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center text-red-400 hover:bg-red-500/10"
            >
              <Trash2 size={18} />
            </button>
          </div>
        </div>

        {renamingId === activePlaylist.id ? (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await renamePlaylist(activePlaylist.id, renameText);
              setRenamingId(null);
            }}
            className="flex gap-2 mb-5 max-w-md"
          >
            <input
              className="flex-1 min-h-[44px] rounded-xl bg-[#111613] border border-white/[0.08] px-3.5 text-sm outline-none focus:border-emerald-500"
              value={renameText}
              onChange={(e) => setRenameText(e.target.value)}
              autoFocus
            />
            <button
              type="submit"
              className="min-h-[44px] px-4 rounded-xl bg-emerald-400 text-[#04140D] font-semibold text-sm"
            >
              Save
            </button>
          </form>
        ) : (
          <div className="mb-5">
            <h1 className="font-display text-2xl md:text-3xl font-bold tracking-tight text-[#F3F7F4]">
              {activePlaylist.name}
            </h1>
            <p className="text-xs text-[#98A69E] mt-1 font-mono-num">
              {activePlaylist.trackIds.length}{' '}
              {activePlaylist.trackIds.length === 1 ? 'track' : 'tracks'}
              {activePlaylist.importedFrom === 'spotify'
                ? ' · Imported from Spotify'
                : ''}
            </p>
          </div>
        )}

        <div className="flex items-center gap-2.5 mb-4 max-w-xl">
          <button
            type="button"
            disabled={plTracks.length === 0}
            onClick={() => void playTrack(plTracks[0], plTracks)}
            className="min-h-[44px] px-5 rounded-xl bg-emerald-400 text-[#04140D] font-semibold text-sm flex items-center gap-2 disabled:opacity-45 shrink-0"
          >
            <Play size={16} fill="currentColor" />
            <span>Play All</span>
          </button>

          <input
            className="flex-1 min-h-[44px] rounded-xl bg-[#111613] border border-white/[0.08] px-3.5 text-sm outline-none focus:border-emerald-500"
            placeholder="Filter playlist..."
            value={libraryFilter}
            onChange={(e) => setLibraryFilter(e.target.value)}
          />
        </div>

        {plTracks.length === 0 ? (
          <div className="py-12 text-center text-sm text-[#89978F]">
            This playlist has no tracks yet. Search Audius or import local audio
            files and add them here.
          </div>
        ) : (
          <div className="md:grid md:grid-cols-2 md:gap-x-6">
            {plTracks.map((track) => (
              <TrackRow
                key={track.id}
                track={track}
                isActive={currentTrack?.id === track.id}
                isLiked={likedIds.has(track.id)}
                onPlay={() => void playTrack(track, plTracks)}
                onToggleLike={() => void toggleLike(track)}
                onAddToQueue={() => addToQueue(track)}
                onRemove={() =>
                  void removeTrackFromPlaylist(activePlaylist.id, track.id)
                }
                removeLabel="Remove from playlist"
              />
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="px-4 md:px-8 pt-safe pt-4 pb-36 md:pb-28 max-w-6xl mx-auto w-full">
      <header className="flex items-center justify-between gap-3 mb-4">
        <h1 className="font-display text-2xl md:text-3xl font-bold tracking-tight text-[#F3F7F4]">
          Library
        </h1>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowNewForm((s) => !s)}
            aria-label="New playlist"
            title="New playlist"
            className="min-w-[44px] min-h-[44px] rounded-xl bg-[#161B18] border border-white/[0.08] flex items-center justify-center text-[#F3F7F4] hover:bg-[#1D2420]"
          >
            <Plus size={19} />
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="min-h-[44px] px-3.5 rounded-xl bg-[#161B18] border border-white/[0.08] text-xs font-semibold text-emerald-300 flex items-center gap-2 hover:bg-[#1D2420] whitespace-nowrap shrink-0"
          >
            <FolderUp size={16} />
            <span>Import Audio</span>
          </button>
        </div>
      </header>

      <input
        ref={fileInputRef}
        type="file"
        accept="audio/*,.mp3,.m4a,.wav,.flac,.aac,.ogg,.opus,.caf"
        multiple
        className="hidden"
        onChange={(e) => {
          void handleLocalImport(e.target.files);
          e.target.value = '';
        }}
      />

      {statusMsg && (
        <div className="mb-4 px-4 py-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-200 text-xs flex items-center justify-between gap-3">
          <span>{statusMsg}</span>
          <button
            type="button"
            onClick={() => setStatusMsg(null)}
            className="font-semibold text-emerald-300 shrink-0"
          >
            OK
          </button>
        </div>
      )}

      {showNewForm && (
        <form
          onSubmit={handleCreatePlaylist}
          className="flex gap-2 mb-4 max-w-md"
        >
          <input
            className="flex-1 min-h-[44px] rounded-xl bg-[#111613] border border-white/[0.08] px-3.5 text-sm outline-none focus:border-emerald-500"
            placeholder="Playlist name..."
            value={newPlaylistName}
            onChange={(e) => setNewPlaylistName(e.target.value)}
            autoFocus
          />
          <button
            type="submit"
            disabled={!newPlaylistName.trim()}
            className="min-h-[44px] px-4 rounded-xl bg-emerald-400 text-[#04140D] font-semibold text-sm disabled:opacity-45"
          >
            Create
          </button>
        </form>
      )}

      {/* Personal Library Search */}
      <div className="relative mb-4 max-w-2xl">
        <Search
          size={16}
          className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#738078] pointer-events-none"
        />
        <input
          className="w-full min-h-[44px] rounded-xl bg-[#111613] border border-white/[0.08] pl-10 pr-4 text-sm outline-none focus:border-emerald-500"
          placeholder="Search your playlists, liked & offline tracks..."
          value={libraryFilter}
          onChange={(e) => setLibraryFilter(e.target.value)}
        />
      </div>

      {/* Filter Segmented Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar mb-5">
        {(
          [
            {
              id: 'playlists',
              label: `Playlists (${playlists.length})`,
              Icon: ListMusic,
            },
            {
              id: 'offline',
              label: `Offline (${offlineTracks.length})`,
              Icon: WifiOff,
            },
            {id: 'liked', label: `Liked (${likedTracks.length})`, Icon: Heart},
            {
              id: 'recent',
              label: `Recent (${recentTracks.length})`,
              Icon: History,
            },
          ] as const
        ).map(({id, label, Icon}) => {
          const active = view === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setView(id)}
              className={`min-h-[40px] px-3.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                active
                  ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/35'
                  : 'bg-[#141916] text-[#98A69E] border border-white/[0.06] hover:text-white'
              }`}
            >
              <Icon size={13} />
              <span>{label}</span>
            </button>
          );
        })}
      </div>

      {view === 'playlists' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          <button
            type="button"
            onClick={onOpenSpotifyImport}
            className="p-4 rounded-2xl bg-emerald-500/[0.07] border border-emerald-500/30 flex items-center gap-3 text-left hover:bg-emerald-500/[0.11] transition-colors min-h-[76px]"
          >
            <div className="w-11 h-11 rounded-xl bg-emerald-500/15 text-emerald-300 flex items-center justify-center shrink-0">
              <Sparkles size={20} />
            </div>
            <div className="min-w-0">
              <div className="font-semibold text-sm text-[#F3F7F4]">
                Import from Spotify
              </div>
              <div className="text-xs text-[#98A69E]">
                Paste playlist link or upload CSV to match on Audius
              </div>
            </div>
          </button>

          {playlists
            .filter((p) =>
              p.name.toLowerCase().includes(libraryFilter.trim().toLowerCase())
            )
            .map((pl) => (
              <button
                key={pl.id}
                type="button"
                onClick={() => onSelectPlaylist(pl.id)}
                className="p-4 rounded-2xl bg-[#121714] border border-white/[0.06] flex items-center justify-between gap-3 text-left hover:bg-[#171E1A] transition-colors min-h-[76px]"
              >
                <div className="min-w-0">
                  <div className="font-semibold text-sm text-[#F3F7F4] truncate">
                    {pl.name}
                  </div>
                  <div className="text-xs text-[#98A69E] mt-0.5 font-mono-num">
                    {pl.trackIds.length}{' '}
                    {pl.trackIds.length === 1 ? 'track' : 'tracks'}
                    {pl.importedFrom === 'spotify' ? ' · Spotify Import' : ''}
                  </div>
                </div>
                <ChevronRight size={18} className="text-[#6E7C74] shrink-0" />
              </button>
            ))}
        </div>
      )}

      {view === 'offline' && (
        <>
          {filterTracks(offlineTracks).length === 0 ? (
            <div className="py-12 text-center text-sm text-[#89978F] max-w-md mx-auto">
              No offline audio yet. Tap <strong>Import Audio</strong> above to
              pick MP3, M4A, WAV, or FLAC files from your iPhone Files app.
            </div>
          ) : (
            <div className="md:grid md:grid-cols-2 md:gap-x-6">
              {filterTracks(offlineTracks).map((track) => (
                <TrackRow
                  key={track.id}
                  track={track}
                  isActive={currentTrack?.id === track.id}
                  isLiked={likedIds.has(track.id)}
                  onPlay={() =>
                    void playTrack(track, filterTracks(offlineTracks))
                  }
                  onToggleLike={() => void toggleLike(track)}
                  onAddToPlaylist={() => onAddToPlaylist(track)}
                  onAddToQueue={() => addToQueue(track)}
                  onRemove={() => void removeOfflineAudio(track.id)}
                  removeLabel="Delete offline audio"
                />
              ))}
            </div>
          )}
        </>
      )}

      {view === 'liked' && (
        <>
          {filterTracks(likedTracks).length === 0 ? (
            <div className="py-12 text-center text-sm text-[#89978F]">
              Tap the heart icon on any track to save it here.
            </div>
          ) : (
            <div className="md:grid md:grid-cols-2 md:gap-x-6">
              {filterTracks(likedTracks).map((track) => (
                <TrackRow
                  key={track.id}
                  track={track}
                  isActive={currentTrack?.id === track.id}
                  isLiked
                  onPlay={() => void playTrack(track, filterTracks(likedTracks))}
                  onToggleLike={() => void toggleLike(track)}
                  onAddToPlaylist={() => onAddToPlaylist(track)}
                  onAddToQueue={() => addToQueue(track)}
                />
              ))}
            </div>
          )}
        </>
      )}

      {view === 'recent' && (
        <>
          {filterTracks(recentTracks).length === 0 ? (
            <div className="py-12 text-center text-sm text-[#89978F]">
              Tracks you play will appear here.
            </div>
          ) : (
            <div className="md:grid md:grid-cols-2 md:gap-x-6">
              {filterTracks(recentTracks).map((track) => (
                <TrackRow
                  key={track.id}
                  track={track}
                  isActive={currentTrack?.id === track.id}
                  isLiked={likedIds.has(track.id)}
                  onPlay={() =>
                    void playTrack(track, filterTracks(recentTracks))
                  }
                  onToggleLike={() => void toggleLike(track)}
                  onAddToPlaylist={() => onAddToPlaylist(track)}
                  onAddToQueue={() => addToQueue(track)}
                />
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
};

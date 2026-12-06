import React, {useState} from 'react';
import {Check, Plus, X} from 'lucide-react';
import {useLibrary} from '../context/LibraryContext';
import {Track} from '../types/music';

interface PlaylistPickerModalProps {
  track: Track;
  onClose: () => void;
}

export const PlaylistPickerModal: React.FC<PlaylistPickerModalProps> = ({
  track,
  onClose,
}) => {
  const {playlists, createPlaylist, addTracksToPlaylist} = useLibrary();
  const [newName, setNewName] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);

  const handleCreateAndAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    const pl = await createPlaylist(newName, [track]);
    setNewName('');
    setFeedback(`Added to "${pl.name}"`);
    setTimeout(onClose, 550);
  };

  const handlePick = async (playlistId: string, name: string) => {
    await addTracksToPlaylist(playlistId, [track]);
    setFeedback(`Added to "${name}"`);
    setTimeout(onClose, 500);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-end md:items-center justify-center"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg max-h-[85dvh] rounded-t-3xl md:rounded-3xl bg-[#101512] border border-white/[0.08] p-5 pb-safe overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1 bg-white/15 rounded-full mx-auto mb-3 md:hidden" />

        <div className="flex items-center justify-between gap-3 mb-4">
          <div className="min-w-0">
            <h3 className="text-base font-bold text-[#F3F7F4]">
              Add to Playlist
            </h3>
            <p className="text-xs text-[#98A69E] truncate">
              {track.title} · {track.artist}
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

        {feedback && (
          <div className="mb-3 px-3.5 py-2.5 rounded-xl bg-emerald-500/12 border border-emerald-500/30 text-emerald-200 text-xs flex items-center gap-2">
            <Check size={15} />
            <span>{feedback}</span>
          </div>
        )}

        <form onSubmit={handleCreateAndAdd} className="flex gap-2 mb-4">
          <input
            className="flex-1 min-h-[44px] rounded-xl bg-[#0A0D0B] border border-white/[0.08] px-3.5 text-sm outline-none focus:border-emerald-500"
            placeholder="New playlist name..."
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
          />
          <button
            type="submit"
            disabled={!newName.trim()}
            className="min-h-[44px] px-4 rounded-xl bg-emerald-400 text-[#04140D] font-semibold text-sm flex items-center gap-1.5 disabled:opacity-45 whitespace-nowrap shrink-0"
          >
            <Plus size={16} />
            <span>Create</span>
          </button>
        </form>

        {playlists.length === 0 ? (
          <div className="py-8 text-center text-sm text-[#7F8C84]">
            No playlists yet. Create your first playlist above.
          </div>
        ) : (
          <div className="divide-y divide-white/[0.06]">
            {playlists.map((pl) => {
              const alreadyIn = pl.trackIds.includes(track.id);
              return (
                <button
                  key={pl.id}
                  type="button"
                  onClick={() => void handlePick(pl.id, pl.name)}
                  className="w-full min-h-[52px] py-2.5 px-2 flex items-center justify-between text-left hover:bg-white/[0.03] rounded-xl transition-colors"
                >
                  <div>
                    <div className="text-sm font-semibold text-[#F3F7F4]">
                      {pl.name}
                    </div>
                    <div className="text-xs text-[#98A69E]">
                      {pl.trackIds.length}{' '}
                      {pl.trackIds.length === 1 ? 'track' : 'tracks'}
                    </div>
                  </div>
                  {alreadyIn && (
                    <span className="text-xs font-semibold text-emerald-400">
                      Added
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

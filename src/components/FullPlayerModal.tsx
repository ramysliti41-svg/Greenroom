import React, {useState} from 'react';
import {
  ChevronDown,
  ChevronUp,
  Download,
  Heart,
  ListMusic,
  ListPlus,
  Loader2,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Trash2,
} from 'lucide-react';
import {useLibrary} from '../context/LibraryContext';
import {usePlayer} from '../context/PlayerContext';
import {Track} from '../types/music';
import {Artwork} from './Artwork';
import {formatDuration} from './TrackRow';

interface FullPlayerModalProps {
  onClose: () => void;
  onAddToPlaylist: (track: Track) => void;
}

export const FullPlayerModal: React.FC<FullPlayerModalProps> = ({
  onClose,
  onAddToPlaylist,
}) => {
  const {
    queue,
    currentIndex,
    currentTrack,
    isPlaying,
    isBuffering,
    currentTime,
    duration,
    shuffle,
    repeat,
    error,
    togglePlayPause,
    nextTrack,
    prevTrack,
    seekTo,
    toggleShuffle,
    cycleRepeat,
    playQueueAt,
    removeFromQueue,
    moveQueueItem,
    clearError,
  } = usePlayer();

  const {likedIds, toggleLike, saveAudiusTrackOffline} = useLibrary();
  const [showQueue, setShowQueue] = useState(false);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [downloadMsg, setDownloadMsg] = useState<string | null>(null);

  if (!currentTrack) return null;

  const isLiked = likedIds.has(currentTrack.id);
  const remaining = Math.max(0, (duration || 0) - currentTime);

  const handleSaveOffline = async () => {
    setDownloadMsg(null);
    setDownloadingId(currentTrack.id);
    try {
      await saveAudiusTrackOffline(currentTrack);
      setDownloadMsg('Saved to device for offline listening.');
    } catch (err) {
      setDownloadMsg(
        err instanceof Error ? err.message : 'Unable to save track offline.'
      );
    } finally {
      setDownloadingId(null);
    }
  };

  return (
    <div
      role="dialog"
      aria-label="Now playing"
      className="fixed inset-0 z-50 bg-[radial-gradient(circle_at_50%_15%,rgba(16,185,129,0.2),transparent_55%),#080A09] flex flex-col pt-safe pb-safe overflow-y-auto"
    >
      <div className="w-full max-w-lg mx-auto flex-1 flex flex-col px-5 py-3">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 mb-4">
          <button
            type="button"
            onClick={onClose}
            aria-label="Minimize player"
            className="min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center text-[#B8C4BD] hover:text-white"
          >
            <ChevronDown size={24} />
          </button>

          <div className="text-center min-w-0">
            <div className="text-xs text-[#7D8C83] font-medium truncate">
              {currentTrack.source === 'local'
                ? 'Offline Device Audio'
                : 'Audius Catalogue'}
            </div>
            <div className="text-sm font-semibold text-[#F3F7F4]">
              {showQueue ? 'Up Next Queue' : 'Now Playing'}
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowQueue((s) => !s)}
            aria-label="Toggle queue"
            className={`min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center transition-colors ${
              showQueue ? 'text-emerald-400' : 'text-[#B8C4BD] hover:text-white'
            }`}
          >
            <ListMusic size={21} />
          </button>
        </div>

        {error && (
          <div className="mb-3 px-4 py-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-200 text-xs flex items-center justify-between gap-3">
            <span>{error}</span>
            <button
              type="button"
              onClick={clearError}
              className="font-semibold text-red-300 shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}

        {downloadMsg && (
          <div className="mb-3 px-4 py-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-200 text-xs">
            {downloadMsg}
          </div>
        )}

        {!showQueue ? (
          <div className="flex-1 flex flex-col justify-between gap-6 py-2">
            {/* Artwork */}
            <div className="flex justify-center">
              <div className="w-[min(74vw,300px)] aspect-square rounded-3xl overflow-hidden shadow-[0_24px_55px_rgba(0,0,0,0.65)]">
                <Artwork
                  src={currentTrack.artworkUrl}
                  alt={currentTrack.title}
                  sizeClass="w-full h-full"
                  radiusClass="rounded-3xl"
                  iconSize={68}
                  isLocal={currentTrack.source === 'local'}
                />
              </div>
            </div>

            {/* Metadata + Actions */}
            <div className="flex items-center gap-2">
              <div className="flex-1 min-w-0">
                <h2 className="font-display text-xl font-bold tracking-tight text-[#F3F7F4] truncate">
                  {currentTrack.title}
                </h2>
                <div className="text-sm text-[#98A69E] mt-0.5 flex items-center gap-1.5 truncate">
                  <span className="truncate">{currentTrack.artist}</span>
                  <span aria-hidden="true">·</span>
                  <span
                    className={
                      currentTrack.offlineReady
                        ? 'text-emerald-400 font-medium shrink-0'
                        : 'text-[#7A8880] shrink-0'
                    }
                  >
                    {currentTrack.offlineReady ? 'Offline Ready' : 'Streaming'}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => void toggleLike(currentTrack)}
                aria-label={isLiked ? 'Unlike track' : 'Like track'}
                className={`min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center ${
                  isLiked
                    ? 'text-emerald-400'
                    : 'text-[#98A69E] hover:text-white'
                }`}
              >
                <Heart size={22} fill={isLiked ? 'currentColor' : 'none'} />
              </button>

              <button
                type="button"
                onClick={() => onAddToPlaylist(currentTrack)}
                aria-label="Add to playlist"
                className="min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center text-[#98A69E] hover:text-white"
              >
                <ListPlus size={22} />
              </button>

              {currentTrack.source === 'audius' &&
                currentTrack.downloadable &&
                !currentTrack.offlineReady && (
                  <button
                    type="button"
                    onClick={() => void handleSaveOffline()}
                    disabled={downloadingId === currentTrack.id}
                    aria-label="Save official download offline"
                    className="min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center text-[#98A69E] hover:text-emerald-300"
                  >
                    {downloadingId === currentTrack.id ? (
                      <Loader2 size={21} className="animate-spin" />
                    ) : (
                      <Download size={21} />
                    )}
                  </button>
                )}
            </div>

            {/* Scrubber */}
            <div>
              <input
                type="range"
                className="greenroom-slider"
                min={0}
                max={duration > 0 ? duration : 1}
                step={1}
                value={Math.min(currentTime, duration || 1)}
                onChange={(e) => seekTo(Number(e.target.value))}
                aria-label="Seek track position"
              />
              <div className="font-mono-num flex justify-between text-xs text-[#98A69E] mt-2">
                <span>{formatDuration(currentTime)}</span>
                <span>-{formatDuration(remaining)}</span>
              </div>
            </div>

            {/* Transport Controls */}
            <div className="flex items-center justify-between px-1 pb-3">
              <button
                type="button"
                onClick={toggleShuffle}
                aria-label="Toggle shuffle"
                className={`min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center ${
                  shuffle ? 'text-emerald-400' : 'text-[#98A69E] hover:text-white'
                }`}
              >
                <Shuffle size={20} />
              </button>

              <button
                type="button"
                onClick={() => void prevTrack()}
                aria-label="Previous track"
                className="min-w-[48px] min-h-[48px] rounded-full flex items-center justify-center text-[#F3F7F4] hover:text-emerald-300"
              >
                <SkipBack size={28} fill="currentColor" />
              </button>

              <button
                type="button"
                onClick={() => void togglePlayPause()}
                aria-label={isPlaying ? 'Pause' : 'Play'}
                className="w-[68px] h-[68px] rounded-full bg-gradient-to-br from-emerald-300 to-emerald-600 text-[#04140D] flex items-center justify-center shadow-[0_12px_30px_rgba(16,185,129,0.35)] active:scale-95 transition-transform"
              >
                {isBuffering ? (
                  <Loader2 size={28} className="animate-spin" />
                ) : isPlaying ? (
                  <Pause size={30} fill="currentColor" />
                ) : (
                  <Play size={30} fill="currentColor" className="ml-0.5" />
                )}
              </button>

              <button
                type="button"
                onClick={() => void nextTrack()}
                aria-label="Next track"
                className="min-w-[48px] min-h-[48px] rounded-full flex items-center justify-center text-[#F3F7F4] hover:text-emerald-300"
              >
                <SkipForward size={28} fill="currentColor" />
              </button>

              <button
                type="button"
                onClick={cycleRepeat}
                aria-label={`Repeat mode: ${repeat}`}
                className={`min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center ${
                  repeat !== 'off'
                    ? 'text-emerald-400'
                    : 'text-[#98A69E] hover:text-white'
                }`}
              >
                {repeat === 'one' ? (
                  <Repeat1 size={21} />
                ) : (
                  <Repeat size={21} />
                )}
              </button>
            </div>
          </div>
        ) : (
          /* Queue Manager */
          <div className="flex-1 overflow-y-auto">
            <div className="text-xs text-[#98A69E] mb-3">
              {queue.length} {queue.length === 1 ? 'track' : 'tracks'} in queue
            </div>
            <div className="divide-y divide-white/[0.05]">
              {queue.map((track, idx) => {
                const active = idx === currentIndex;
                return (
                  <div
                    key={`${track.id}-${idx}`}
                    className={`flex items-center gap-2 py-2 px-2 rounded-xl ${
                      active ? 'bg-emerald-500/10' : ''
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => void playQueueAt(idx)}
                      className="flex items-center gap-3 flex-1 min-w-0 min-h-[44px] text-left"
                    >
                      <Artwork
                        src={track.artworkUrl}
                        alt={track.title}
                        sizeClass="w-10 h-10"
                        radiusClass="rounded-lg"
                        isLocal={track.source === 'local'}
                      />
                      <div className="flex-1 min-w-0">
                        <div
                          className={`text-sm font-semibold truncate ${
                            active ? 'text-emerald-300' : 'text-[#F3F7F4]'
                          }`}
                        >
                          {track.title}
                        </div>
                        <div className="text-xs text-[#98A69E] truncate">
                          {track.artist}
                        </div>
                      </div>
                    </button>

                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => moveQueueItem(idx, idx - 1)}
                      aria-label="Move up"
                      className="min-w-[40px] min-h-[44px] flex items-center justify-center text-[#98A69E] disabled:opacity-30"
                    >
                      <ChevronUp size={17} />
                    </button>
                    <button
                      type="button"
                      disabled={idx === queue.length - 1}
                      onClick={() => moveQueueItem(idx, idx + 1)}
                      aria-label="Move down"
                      className="min-w-[40px] min-h-[44px] flex items-center justify-center text-[#98A69E] disabled:opacity-30"
                    >
                      <ChevronDown size={17} />
                    </button>
                    {!active && (
                      <button
                        type="button"
                        onClick={() => removeFromQueue(idx)}
                        aria-label="Remove from queue"
                        className="min-w-[40px] min-h-[44px] flex items-center justify-center text-[#7A8880] hover:text-red-400"
                      >
                        <Trash2 size={16} />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

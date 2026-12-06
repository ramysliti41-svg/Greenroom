import React from 'react';
import {
  Loader2,
  Maximize2,
  Pause,
  Play,
  SkipBack,
  SkipForward,
} from 'lucide-react';
import {usePlayer} from '../context/PlayerContext';
import {Artwork} from './Artwork';
import {formatDuration} from './TrackRow';

interface MiniPlayerProps {
  onExpand: () => void;
}

export const MiniPlayer: React.FC<MiniPlayerProps> = ({onExpand}) => {
  const {
    currentTrack,
    isPlaying,
    isBuffering,
    currentTime,
    duration,
    togglePlayPause,
    nextTrack,
    prevTrack,
  } = usePlayer();

  if (!currentTrack) return null;

  const progress =
    duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <div
      role="region"
      aria-label="Mini player"
      className="mx-2.5 mb-2 md:mx-0 md:mb-0 rounded-2xl md:rounded-none bg-[#141B17]/95 backdrop-blur-xl border border-emerald-500/20 md:border-x-0 md:border-b-0 md:border-t md:border-white/[0.08] overflow-hidden shadow-2xl"
    >
      <div className="flex items-center justify-between gap-2 px-2.5 md:px-5 h-[56px] md:h-[72px]">
        <button
          type="button"
          onClick={onExpand}
          className="flex items-center gap-3 flex-1 min-w-0 min-h-[44px] text-left"
        >
          <Artwork
            src={currentTrack.artworkUrl}
            alt={currentTrack.title}
            sizeClass="w-10 h-10 md:w-12 md:h-12"
            radiusClass="rounded-lg"
            isLocal={currentTrack.source === 'local'}
          />
          <div className="flex-1 min-w-0">
            <div className="text-[13.5px] md:text-sm font-semibold text-[#F3F7F4] truncate">
              {currentTrack.title}
            </div>
            <div className="text-xs text-[#98A69E] truncate flex items-center gap-1.5">
              <span className="truncate">{currentTrack.artist}</span>
              {currentTrack.offlineReady && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-emerald-400 font-medium shrink-0">
                    Offline
                  </span>
                </>
              )}
            </div>
          </div>
        </button>

        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={() => void prevTrack()}
            aria-label="Previous track"
            className="hidden md:flex min-w-[44px] min-h-[44px] rounded-full items-center justify-center text-[#B8C4BD] hover:text-white transition-colors"
          >
            <SkipBack size={19} />
          </button>

          <button
            type="button"
            onClick={() => void togglePlayPause()}
            aria-label={isPlaying ? 'Pause' : 'Play'}
            className="min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center text-[#F3F7F4] hover:text-emerald-300 transition-colors"
          >
            {isBuffering ? (
              <Loader2 size={20} className="animate-spin" />
            ) : isPlaying ? (
              <Pause size={21} fill="currentColor" />
            ) : (
              <Play size={21} fill="currentColor" />
            )}
          </button>

          <button
            type="button"
            onClick={() => void nextTrack()}
            aria-label="Next track"
            className="min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center text-[#B8C4BD] hover:text-white transition-colors"
          >
            <SkipForward size={19} />
          </button>

          <span className="hidden md:inline font-mono-num text-xs text-[#7E8C84] ml-2 mr-1">
            {formatDuration(currentTime)} / {formatDuration(duration)}
          </span>

          <button
            type="button"
            onClick={onExpand}
            aria-label="Expand player"
            className="hidden md:flex min-w-[44px] min-h-[44px] rounded-full items-center justify-center text-[#89978F] hover:text-white transition-colors"
          >
            <Maximize2 size={16} />
          </button>
        </div>
      </div>

      <div className="h-[2.5px] w-full bg-white/[0.08]">
        <div
          className="h-full bg-emerald-400 transition-[width] duration-200 ease-linear"
          style={{width: `${progress}%`}}
        />
      </div>
    </div>
  );
};

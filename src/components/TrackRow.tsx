import React from 'react';
import {
  CheckCircle2,
  Download,
  Heart,
  ListPlus,
  Loader2,
  MoreHorizontal,
  Play,
  Trash2,
} from 'lucide-react';
import {Track} from '../types/music';
import {Artwork} from './Artwork';

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '0:00';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

interface TrackRowProps {
  track: Track;
  isActive?: boolean;
  isLiked?: boolean;
  isDownloading?: boolean;
  onPlay: () => void;
  onToggleLike?: () => void;
  onAddToPlaylist?: () => void;
  onAddToQueue?: () => void;
  onSaveOffline?: () => void;
  onRemove?: () => void;
  removeLabel?: string;
}

export const TrackRow: React.FC<TrackRowProps> = ({
  track,
  isActive = false,
  isLiked = false,
  isDownloading = false,
  onPlay,
  onToggleLike,
  onAddToPlaylist,
  onAddToQueue,
  onSaveOffline,
  onRemove,
  removeLabel = 'Remove',
}) => {
  const playable = track.streamable || track.offlineReady;

  const statusLabel =
    track.source === 'local'
      ? 'Local File'
      : track.offlineReady
        ? 'Offline Ready'
        : !playable
          ? 'Unavailable'
          : null;

  return (
    <div
      className={`group flex items-center gap-2.5 px-2.5 py-2 rounded-xl border-b border-white/[0.04] transition-colors ${
        isActive ? 'bg-emerald-500/10' : 'hover:bg-white/[0.03]'
      } ${!playable ? 'opacity-55' : ''}`}
    >
      <button
        type="button"
        onClick={onPlay}
        disabled={!playable}
        className="flex items-center gap-3 flex-1 min-w-0 min-h-[44px] text-left"
      >
        <Artwork
          src={track.artworkUrl}
          alt={track.title}
          sizeClass="w-12 h-12"
          radiusClass="rounded-xl"
          isLocal={track.source === 'local'}
        />
        <div className="flex-1 min-w-0">
          <div
            className={`text-[14.5px] font-semibold truncate ${
              isActive ? 'text-emerald-300' : 'text-[#F3F7F4]'
            }`}
          >
            {track.title}
          </div>
          <div className="text-xs text-[#98A69E] flex items-center gap-1.5 mt-0.5 truncate">
            <span className="truncate">{track.artist}</span>
            {statusLabel && (
              <>
                <span aria-hidden="true">·</span>
                <span
                  className={
                    !playable
                      ? 'text-red-400 font-medium shrink-0'
                      : 'text-emerald-400 font-medium shrink-0'
                  }
                >
                  {statusLabel}
                </span>
              </>
            )}
          </div>
        </div>
      </button>

      <span className="font-mono-num text-xs text-[#6E7C74] shrink-0 hidden sm:inline">
        {formatDuration(track.duration)}
      </span>

      <div className="flex items-center shrink-0">
        {onToggleLike && (
          <button
            type="button"
            onClick={onToggleLike}
            aria-label={isLiked ? 'Unlike track' : 'Like track'}
            className={`min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center transition-colors ${
              isLiked
                ? 'text-emerald-400'
                : 'text-[#89978F] hover:text-[#F3F7F4]'
            }`}
          >
            <Heart size={18} fill={isLiked ? 'currentColor' : 'none'} />
          </button>
        )}

        {track.source === 'audius' &&
          track.downloadable &&
          !track.offlineReady &&
          onSaveOffline && (
            <button
              type="button"
              onClick={onSaveOffline}
              disabled={isDownloading}
              aria-label="Save official download offline"
              title="Save offline (artist allows download)"
              className="min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center text-[#89978F] hover:text-emerald-300 transition-colors"
            >
              {isDownloading ? (
                <Loader2 size={17} className="animate-spin" />
              ) : (
                <Download size={17} />
              )}
            </button>
          )}

        {track.source === 'audius' && track.offlineReady && (
          <span
            title="Saved offline"
            className="w-8 h-11 flex items-center justify-center text-emerald-400"
          >
            <CheckCircle2 size={16} />
          </span>
        )}

        {onAddToQueue && playable && (
          <button
            type="button"
            onClick={onAddToQueue}
            aria-label="Add to queue"
            title="Add to queue"
            className="min-w-[44px] min-h-[44px] rounded-full hidden sm:flex items-center justify-center text-[#89978F] hover:text-[#F3F7F4] transition-colors"
          >
            <MoreHorizontal size={18} />
          </button>
        )}

        {onAddToPlaylist && (
          <button
            type="button"
            onClick={onAddToPlaylist}
            aria-label="Add to playlist"
            title="Add to playlist"
            className="min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center text-[#89978F] hover:text-[#F3F7F4] transition-colors"
          >
            <ListPlus size={18} />
          </button>
        )}

        {onRemove && (
          <button
            type="button"
            onClick={onRemove}
            aria-label={removeLabel}
            title={removeLabel}
            className="min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center text-[#75827A] hover:text-red-400 transition-colors"
          >
            <Trash2 size={17} />
          </button>
        )}

        {!onToggleLike && !onAddToPlaylist && !onRemove && playable && (
          <button
            type="button"
            onClick={onPlay}
            aria-label="Play track"
            className="min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center text-[#98A69E] hover:text-emerald-300"
          >
            <Play size={17} />
          </button>
        )}
      </div>
    </div>
  );
};

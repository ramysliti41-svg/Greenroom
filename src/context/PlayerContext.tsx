import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import {audiusApi} from '../services/audius';
import {db} from '../services/db';
import {RepeatMode, Track} from '../types/music';
import {useLibrary} from './LibraryContext';

interface PlayerContextValue {
  queue: Track[];
  currentIndex: number;
  currentTrack: Track | null;
  isPlaying: boolean;
  isBuffering: boolean;
  currentTime: number;
  duration: number;
  shuffle: boolean;
  repeat: RepeatMode;
  error: string | null;

  playTrack: (track: Track, newQueue?: Track[]) => Promise<void>;
  playQueueAt: (index: number) => Promise<void>;
  addToQueue: (track: Track) => void;
  removeFromQueue: (index: number) => void;
  moveQueueItem: (from: number, to: number) => void;
  togglePlayPause: () => Promise<void>;
  nextTrack: () => Promise<void>;
  prevTrack: () => Promise<void>;
  seekTo: (seconds: number) => void;
  toggleShuffle: () => void;
  cycleRepeat: () => void;
  clearError: () => void;
}

const PlayerContext = createContext<PlayerContextValue | null>(null);

function shuffleArray<T>(items: T[], keepFirst?: T): T[] {
  const arr = items.filter((item) => item !== keepFirst);
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return keepFirst ? [keepFirst, ...arr] : arr;
}

export const PlayerProvider: React.FC<{children: React.ReactNode}> = ({
  children,
}) => {
  const {isReady, tracksById, settings, recordPlay, upsertTracks} =
    useLibrary();

  // Single persistent <audio> element preserves iOS Safari background playback
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const objectUrlRef = useRef<string | null>(null);
  const originalQueueRef = useRef<Track[]>([]);
  const restoredRef = useRef(false);

  const [queue, setQueue] = useState<Track[]>([]);
  const [currentIndex, setCurrentIndex] = useState(-1);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [shuffle, setShuffle] = useState(false);
  const [repeat, setRepeat] = useState<RepeatMode>('off');
  const [error, setError] = useState<string | null>(null);

  const currentTrack =
    currentIndex >= 0 && currentIndex < queue.length
      ? queue[currentIndex]
      : null;

  const stateRef = useRef({
    queue,
    currentIndex,
    shuffle,
    repeat,
    currentTrack,
    currentTime,
  });
  stateRef.current = {
    queue,
    currentIndex,
    shuffle,
    repeat,
    currentTrack,
    currentTime,
  };

  if (!audioRef.current && typeof document !== 'undefined') {
    const el = document.createElement('audio');
    el.preload = 'metadata';
    el.setAttribute('playsinline', 'true');
    audioRef.current = el;
  }

  const revokeCurrentBlobUrl = useCallback(() => {
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
  }, []);

  const persistState = useCallback(
    (q: Track[], idx: number, pos: number, shuf: boolean, rep: RepeatMode) => {
      void db.savePlaybackState({
        queueIds: q.map((t) => t.id),
        currentIndex: idx,
        positionSeconds: pos,
        shuffle: shuf,
        repeat: rep,
        updatedAt: Date.now(),
      });
    },
    []
  );

  const loadTrackSource = useCallback(
    async (track: Track, startSeconds = 0, autoPlay = true) => {
      const audio = audioRef.current;
      if (!audio) return;

      setError(null);
      setIsBuffering(true);
      revokeCurrentBlobUrl();

      if (!track.streamable && !track.offlineReady) {
        setIsBuffering(false);
        setIsPlaying(false);
        setError(track.unavailableReason || 'This track cannot be played.');
        return;
      }

      try {
        const offlineBlob = await db.getAudioBlob(track.id);
        if (offlineBlob) {
          const url = URL.createObjectURL(offlineBlob.blob);
          objectUrlRef.current = url;
          audio.src = url;
        } else if (track.source === 'audius' && track.audiusId) {
          if (!navigator.onLine) {
            throw new Error(
              'You are offline and this track has not been saved for offline playback.'
            );
          }
          audio.src = audiusApi.getStreamUrl(track.audiusId, {
            baseUrl: settings.audiusBaseUrl,
            apiKey: settings.audiusApiKey,
          });
        } else {
          throw new Error('Local audio file is missing from device storage.');
        }

        if (startSeconds > 0) {
          const applySeek = () => {
            try {
              audio.currentTime = startSeconds;
            } catch {
              // Ignore seek errors before metadata finishes
            }
          };
          audio.addEventListener('loadedmetadata', applySeek, {once: true});
        }

        setCurrentTime(startSeconds);
        setDuration(track.duration || 0);

        if (autoPlay) {
          await audio.play();
          setIsPlaying(true);
          void recordPlay(track);
        } else {
          setIsPlaying(false);
        }
      } catch (err) {
        setIsPlaying(false);
        setError(
          err instanceof Error
            ? err.message
            : 'Playback failed for this track.'
        );
      } finally {
        setIsBuffering(false);
      }
    },
    [
      recordPlay,
      revokeCurrentBlobUrl,
      settings.audiusApiKey,
      settings.audiusBaseUrl,
    ]
  );

  const playTrack = useCallback(
    async (track: Track, newQueue?: Track[]) => {
      const list = newQueue && newQueue.length > 0 ? newQueue : [track];
      await upsertTracks(list);

      originalQueueRef.current = list;
      const finalQueue = shuffle ? shuffleArray(list, track) : list;
      const idx = Math.max(
        0,
        finalQueue.findIndex((t) => t.id === track.id)
      );

      setQueue(finalQueue);
      setCurrentIndex(idx);
      persistState(finalQueue, idx, 0, shuffle, repeat);
      await loadTrackSource(finalQueue[idx], 0, true);
    },
    [loadTrackSource, persistState, repeat, shuffle, upsertTracks]
  );

  const playQueueAt = useCallback(
    async (index: number) => {
      const q = stateRef.current.queue;
      if (index < 0 || index >= q.length) return;
      setCurrentIndex(index);
      persistState(
        q,
        index,
        0,
        stateRef.current.shuffle,
        stateRef.current.repeat
      );
      await loadTrackSource(q[index], 0, true);
    },
    [loadTrackSource, persistState]
  );

  const nextTrack = useCallback(async () => {
    const {
      queue: q,
      currentIndex: idx,
      repeat: rep,
      currentTrack: ct,
      shuffle: shuf,
    } = stateRef.current;
    if (q.length === 0) return;
    const audio = audioRef.current;

    if (rep === 'one' && audio && ct) {
      audio.currentTime = 0;
      await audio.play().catch(() => undefined);
      setIsPlaying(true);
      return;
    }

    const nextIdx = idx + 1;
    if (nextIdx < q.length) {
      setCurrentIndex(nextIdx);
      persistState(q, nextIdx, 0, shuf, rep);
      await loadTrackSource(q[nextIdx], 0, true);
    } else if (rep === 'all') {
      setCurrentIndex(0);
      persistState(q, 0, 0, shuf, rep);
      await loadTrackSource(q[0], 0, true);
    } else {
      setIsPlaying(false);
    }
  }, [loadTrackSource, persistState]);

  const prevTrack = useCallback(async () => {
    const audio = audioRef.current;
    if (audio && audio.currentTime > 3) {
      audio.currentTime = 0;
      setCurrentTime(0);
      return;
    }
    const {
      queue: q,
      currentIndex: idx,
      repeat: rep,
      shuffle: shuf,
    } = stateRef.current;
    if (q.length === 0) return;
    const prevIdx = idx - 1;
    if (prevIdx >= 0) {
      setCurrentIndex(prevIdx);
      persistState(q, prevIdx, 0, shuf, rep);
      await loadTrackSource(q[prevIdx], 0, true);
    } else if (rep === 'all') {
      const last = q.length - 1;
      setCurrentIndex(last);
      persistState(q, last, 0, shuf, rep);
      await loadTrackSource(q[last], 0, true);
    } else if (audio) {
      audio.currentTime = 0;
      setCurrentTime(0);
    }
  }, [loadTrackSource, persistState]);

  const togglePlayPause = useCallback(async () => {
    const audio = audioRef.current;
    const {
      currentTrack: ct,
      queue: q,
      currentIndex: idx,
      shuffle: shuf,
      repeat: rep,
      currentTime: pos,
    } = stateRef.current;
    if (!audio || !ct) return;

    if (!audio.src) {
      await loadTrackSource(ct, pos, true);
      return;
    }

    if (audio.paused) {
      try {
        await audio.play();
        setIsPlaying(true);
      } catch (err) {
        setError(
          err instanceof Error ? err.message : 'Unable to resume playback.'
        );
      }
    } else {
      audio.pause();
      setIsPlaying(false);
      persistState(q, idx, audio.currentTime, shuf, rep);
    }
  }, [loadTrackSource, persistState]);

  const seekTo = useCallback((seconds: number) => {
    const audio = audioRef.current;
    if (!audio) return;
    const clamped = Math.max(0, seconds);
    audio.currentTime = clamped;
    setCurrentTime(clamped);
  }, []);

  const addToQueue = useCallback(
    (track: Track) => {
      void upsertTracks([track]);
      setQueue((prev) => {
        if (prev.length === 0) {
          originalQueueRef.current = [track];
          setCurrentIndex(0);
          void loadTrackSource(track, 0, true);
          return [track];
        }
        const next = [...prev, track];
        originalQueueRef.current = [...originalQueueRef.current, track];
        persistState(
          next,
          stateRef.current.currentIndex,
          audioRef.current?.currentTime || 0,
          stateRef.current.shuffle,
          stateRef.current.repeat
        );
        return next;
      });
    },
    [loadTrackSource, persistState, upsertTracks]
  );

  const removeFromQueue = useCallback(
    (index: number) => {
      setQueue((prev) => {
        if (index < 0 || index >= prev.length || index === currentIndex)
          return prev;
        const next = prev.filter((_, i) => i !== index);
        const nextIdx = index < currentIndex ? currentIndex - 1 : currentIndex;
        if (index < currentIndex) {
          setCurrentIndex(nextIdx);
        }
        persistState(next, nextIdx, currentTime, shuffle, repeat);
        return next;
      });
    },
    [currentIndex, currentTime, persistState, repeat, shuffle]
  );

  const moveQueueItem = useCallback(
    (from: number, to: number) => {
      if (from === to || from < 0 || to < 0) return;
      setQueue((prev) => {
        if (from >= prev.length || to >= prev.length) return prev;
        const next = [...prev];
        const [moved] = next.splice(from, 1);
        next.splice(to, 0, moved);

        let nextIdx = currentIndex;
        if (currentIndex === from) nextIdx = to;
        else if (from < currentIndex && to >= currentIndex)
          nextIdx = currentIndex - 1;
        else if (from > currentIndex && to <= currentIndex)
          nextIdx = currentIndex + 1;

        setCurrentIndex(nextIdx);
        persistState(next, nextIdx, currentTime, shuffle, repeat);
        return next;
      });
    },
    [currentIndex, currentTime, persistState, repeat, shuffle]
  );

  const toggleShuffle = useCallback(() => {
    setShuffle((prev) => {
      const nextShuffle = !prev;
      let nextQueue = queue;
      let nextIdx = currentIndex;

      if (queue.length > 1 && currentTrack) {
        if (nextShuffle) {
          originalQueueRef.current = queue;
          nextQueue = shuffleArray(queue, currentTrack);
          nextIdx = 0;
          setQueue(nextQueue);
          setCurrentIndex(0);
        } else if (originalQueueRef.current.length > 0) {
          nextQueue = originalQueueRef.current;
          nextIdx = Math.max(
            0,
            nextQueue.findIndex((t) => t.id === currentTrack.id)
          );
          setQueue(nextQueue);
          setCurrentIndex(nextIdx);
        }
      }
      persistState(nextQueue, nextIdx, currentTime, nextShuffle, repeat);
      return nextShuffle;
    });
  }, [currentIndex, currentTime, currentTrack, persistState, queue, repeat]);

  const cycleRepeat = useCallback(() => {
    setRepeat((prev) => {
      const next = prev === 'off' ? 'all' : prev === 'all' ? 'one' : 'off';
      persistState(queue, currentIndex, currentTime, shuffle, next);
      return next;
    });
  }, [currentIndex, currentTime, persistState, queue, shuffle]);

  // Restore last queue & playback position after library hydrates
  useEffect(() => {
    if (!isReady || restoredRef.current) return;
    restoredRef.current = true;

    void (async () => {
      const saved = await db.getPlaybackState();
      if (!saved || saved.queueIds.length === 0) return;

      const restoredQueue = saved.queueIds
        .map((id) => tracksById[id])
        .filter((t): t is Track => Boolean(t));

      if (restoredQueue.length === 0) return;
      const idx = Math.min(
        Math.max(0, saved.currentIndex),
        restoredQueue.length - 1
      );

      originalQueueRef.current = restoredQueue;
      setQueue(restoredQueue);
      setCurrentIndex(idx);
      setShuffle(saved.shuffle);
      setRepeat(saved.repeat);
      setCurrentTime(saved.positionSeconds || 0);
      setDuration(restoredQueue[idx].duration || 0);

      await loadTrackSource(
        restoredQueue[idx],
        saved.positionSeconds || 0,
        false
      );
    })();
  }, [isReady, loadTrackSource, tracksById]);

  // Wire <audio> DOM events and visibility persistence
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    let lastSavedAt = 0;

    const onTimeUpdate = () => {
      const t = audio.currentTime || 0;
      setCurrentTime(t);
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        setDuration(audio.duration);
      }

      const now = Date.now();
      if (now - lastSavedAt > 4000) {
        lastSavedAt = now;
        const {
          queue: q,
          currentIndex: idx,
          shuffle: shuf,
          repeat: rep,
        } = stateRef.current;
        if (q.length > 0 && idx >= 0) {
          persistState(q, idx, t, shuf, rep);
        }
      }
    };

    const onLoadedMetadata = () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        setDuration(audio.duration);
      }
    };

    const onPlaying = () => {
      setIsPlaying(true);
      setIsBuffering(false);
    };

    const onPause = () => {
      setIsPlaying(false);
    };

    const onWaiting = () => {
      setIsBuffering(true);
    };

    const onEnded = () => {
      void nextTrack();
    };

    const onError = () => {
      setIsPlaying(false);
      setIsBuffering(false);
      setError('Audio stream unavailable or interrupted. Try another track.');
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        const {
          queue: q,
          currentIndex: idx,
          shuffle: shuf,
          repeat: rep,
        } = stateRef.current;
        if (q.length > 0 && idx >= 0) {
          persistState(q, idx, audio.currentTime || 0, shuf, rep);
        }
      }
    };

    audio.addEventListener('timeupdate', onTimeUpdate);
    audio.addEventListener('loadedmetadata', onLoadedMetadata);
    audio.addEventListener('playing', onPlaying);
    audio.addEventListener('pause', onPause);
    audio.addEventListener('waiting', onWaiting);
    audio.addEventListener('ended', onEnded);
    audio.addEventListener('error', onError);
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      audio.removeEventListener('timeupdate', onTimeUpdate);
      audio.removeEventListener('loadedmetadata', onLoadedMetadata);
      audio.removeEventListener('playing', onPlaying);
      audio.removeEventListener('pause', onPause);
      audio.removeEventListener('waiting', onWaiting);
      audio.removeEventListener('ended', onEnded);
      audio.removeEventListener('error', onError);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [nextTrack, persistState]);

  useEffect(() => {
    return () => {
      revokeCurrentBlobUrl();
    };
  }, [revokeCurrentBlobUrl]);

  // Media Session API for iPhone Lock Screen & Control Center
  useEffect(() => {
    if (!('mediaSession' in navigator) || !currentTrack) return;

    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: currentTrack.title,
        artist: currentTrack.artist,
        album:
          currentTrack.album ||
          (currentTrack.source === 'local' ? 'Local Files' : 'Audius'),
        artwork: currentTrack.artworkUrl
          ? [{src: currentTrack.artworkUrl, sizes: '512x512', type: 'image/jpeg'}]
          : [{src: '/pwa-512x512.png', sizes: '512x512', type: 'image/png'}],
      });

      navigator.mediaSession.playbackState = isPlaying ? 'playing' : 'paused';

      navigator.mediaSession.setActionHandler(
        'play',
        () => void togglePlayPause()
      );
      navigator.mediaSession.setActionHandler(
        'pause',
        () => void togglePlayPause()
      );
      navigator.mediaSession.setActionHandler(
        'nexttrack',
        () => void nextTrack()
      );
      navigator.mediaSession.setActionHandler(
        'previoustrack',
        () => void prevTrack()
      );
      navigator.mediaSession.setActionHandler('seekto', (details) => {
        if (typeof details.seekTime === 'number') seekTo(details.seekTime);
      });
      navigator.mediaSession.setActionHandler('seekbackward', (details) => {
        const offset = details.seekOffset || 15;
        seekTo(Math.max(0, (audioRef.current?.currentTime || 0) - offset));
      });
      navigator.mediaSession.setActionHandler('seekforward', (details) => {
        const offset = details.seekOffset || 15;
        seekTo((audioRef.current?.currentTime || 0) + offset);
      });
    } catch {
      // Ignore partial Media Session implementations
    }
  }, [currentTrack, isPlaying, nextTrack, prevTrack, seekTo, togglePlayPause]);

  useEffect(() => {
    if (!('mediaSession' in navigator) || !currentTrack) return;
    if (typeof navigator.mediaSession.setPositionState !== 'function') return;
    if (!Number.isFinite(duration) || duration <= 0) return;

    try {
      navigator.mediaSession.setPositionState({
        duration,
        playbackRate: 1,
        position: Math.min(currentTime, duration),
      });
    } catch {
      // Ignore transient invalid position errors
    }
  }, [currentTime, currentTrack, duration]);

  return (
    <PlayerContext.Provider
      value={{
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
        playTrack,
        playQueueAt,
        addToQueue,
        removeFromQueue,
        moveQueueItem,
        togglePlayPause,
        nextTrack,
        prevTrack,
        seekTo,
        toggleShuffle,
        cycleRepeat,
        clearError: () => setError(null),
      }}
    >
      {children}
    </PlayerContext.Provider>
  );
};

export function usePlayer() {
  const ctx = useContext(PlayerContext);
  if (!ctx) throw new Error('usePlayer must be used inside PlayerProvider');
  return ctx;
}

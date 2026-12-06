import {Track} from '../types/music';
import {db} from './db';

function parseFilenameToMeta(filename: string): {title: string; artist: string} {
  const withoutExt = filename
    .replace(/\.[^/.]+$/, '')
    .replace(/_/g, ' ')
    .trim();
  const dashSplit = withoutExt.split(/\s+[-–—]\s+/);
  if (dashSplit.length >= 2) {
    return {
      artist: dashSplit[0].trim(),
      title: dashSplit.slice(1).join(' - ').trim(),
    };
  }
  return {
    title: withoutExt || 'Imported Audio',
    artist: 'Local File',
  };
}

function readAudioDuration(file: File): Promise<number> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const audio = document.createElement('audio');
    audio.preload = 'metadata';

    const finish = (dur: number) => {
      URL.revokeObjectURL(url);
      resolve(Number.isFinite(dur) && dur > 0 ? Math.round(dur) : 0);
    };

    audio.onloadedmetadata = () => finish(audio.duration);
    audio.onerror = () => finish(0);
    audio.src = url;
  });
}

export async function importLocalAudioFiles(
  files: FileList | File[]
): Promise<Track[]> {
  const list = Array.from(files);
  const imported: Track[] = [];

  for (const file of list) {
    const isAudio =
      file.type.startsWith('audio/') ||
      /\.(mp3|m4a|aac|wav|flac|ogg|opus|aiff|caf)$/i.test(file.name);

    if (!isAudio) continue;

    const id = `local:${crypto.randomUUID()}`;
    const duration = await readAudioDuration(file);
    const {title, artist} = parseFilenameToMeta(file.name);
    const mimeType = file.type || 'audio/mpeg';

    try {
      await db.putAudioBlob({
        id,
        blob: file,
        mimeType,
        sizeBytes: file.size,
        source: 'local',
        savedAt: Date.now(),
      });
    } catch (err) {
      if (
        err instanceof DOMException &&
        err.name === 'QuotaExceededError'
      ) {
        throw new Error(
          'Device storage quota exceeded. Free up space in Settings before importing more audio.'
        );
      }
      throw err;
    }

    const track: Track = {
      id,
      source: 'local',
      title,
      artist,
      duration,
      streamable: true,
      downloadable: false,
      offlineReady: true,
      mimeType,
      fileSizeBytes: file.size,
      addedAt: Date.now(),
    };

    await db.putTrack(track);
    imported.push(track);
  }

  return imported;
}

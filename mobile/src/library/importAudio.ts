import { errorCodes, isErrorWithCode, keepLocalCopy, pick, types } from '@react-native-documents/picker';
import { moveFile } from '@dr.pogodin/react-native-fs';
import AudioMetadata from '../../specs/NativeAudioMetadata';
import { fileExtension } from '../downloads/downloadManager';
import { ARTWORK_FOLDER } from '../downloads/downloadManager';
import { nativeFiles } from '../downloads/files';
import { createId } from '../lib/id';
import { absolutePath } from '../lib/paths';
import type { AudioTrack } from '../types/media';
import { describeFileName } from './fileName';

const IMPORT_FOLDER = 'imports';

export interface ImportResult {
  tracks: AudioTrack[];
  /** One message per file that was skipped. */
  problems: string[];
}

/** Lets the user choose audio files and copies them into the app. Null when they cancel. */
export async function importAudio(isDuplicate: (track: AudioTrack) => boolean): Promise<ImportResult | null> {
  let files;
  try {
    files = await pick({ type: [types.audio], allowMultiSelection: true, mode: 'import' });
  } catch (error) {
    if (isErrorWithCode(error) && error.code === errorCodes.OPERATION_CANCELED) return null;
    throw error;
  }

  const needed = files.reduce((sum, f) => sum + (f.size ?? 0), 0);
  if ((await nativeFiles.freeSpace()) < needed + 50_000_000) {
    return { tracks: [], problems: ['There is not enough free storage to copy these files.'] };
  }
  await nativeFiles.ensureFolder(IMPORT_FOLDER);
  await nativeFiles.ensureFolder(ARTWORK_FOLDER);

  const result: ImportResult = { tracks: [], problems: [] };
  for (const file of files) {
    const name = file.name ?? 'audio';
    const id = createId('import');
    const localPath = `${IMPORT_FOLDER}/${id}.${fileExtension(name, file.type)}`;
    const artworkPath = `${ARTWORK_FOLDER}/${id}.img`;
    try {
      const [copy] = await keepLocalCopy({
        files: [{ uri: file.uri, fileName: `${id}.tmp` }],
        destination: 'cachesDirectory',
      });
      if (copy.status !== 'success') throw new Error(copy.copyError);
      await moveFile(decodeURIComponent(copy.localUri.replace('file://', '')), absolutePath(localPath));

      const tags = await AudioMetadata.read(absolutePath(localPath), absolutePath(artworkPath));
      const guess = describeFileName(name);
      const track: AudioTrack = {
        kind: 'audio',
        id,
        source: 'import',
        title: tags.title?.trim() || guess.title,
        artist: tags.artist?.trim() || guess.artist,
        album: tags.album?.trim() || 'Imported',
        durationSeconds: tags.durationSeconds,
        streamUrl: null,
        localPath,
        mimeType: file.type,
        sizeBytes: (await nativeFiles.size(localPath)) ?? 0,
        artworkUrl: null,
        artworkPath: tags.hasArtwork ? artworkPath : null,
        licenseName: null,
        licenseUrl: null,
        attribution: null,
        sourcePage: null,
        offlinePermission: 'owned',
        addedAt: Date.now(),
      };
      if (isDuplicate(track) || result.tracks.some(t => sameRecording(t, track))) {
        await nativeFiles.remove(localPath);
        await nativeFiles.remove(artworkPath);
        result.problems.push(`"${track.title}" is already in your library.`);
      } else {
        result.tracks.push(track);
      }
    } catch {
      await nativeFiles.remove(localPath).catch(() => {});
      await nativeFiles.remove(artworkPath).catch(() => {});
      result.problems.push(`"${name}" could not be read as audio.`);
    }
  }
  return result;
}

export const sameRecording = (a: AudioTrack, b: AudioTrack): boolean =>
  a.source === 'import' &&
  b.source === 'import' &&
  a.sizeBytes === b.sizeBytes &&
  a.title === b.title &&
  a.artist === b.artist;

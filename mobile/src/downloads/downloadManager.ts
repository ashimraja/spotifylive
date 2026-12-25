import type { ApiClient } from '../api/client';
import { ApiClientError } from '../api/client';
import type { DownloadRepository } from '../db/downloadRepository';
import { formatBytes } from '../lib/format';
import type { AudioTrack, DownloadRecord } from '../types/media';
import type { FileStore } from './files';
import { canSaveOffline } from './permission';

export const DOWNLOAD_FOLDER = 'downloads';
export const ARTWORK_FOLDER = 'artwork';
const MAX_PARALLEL = 2;
/** Left free so a download never fills the device completely. */
const SPACE_MARGIN = 50_000_000;
const INTERRUPTED = 'Interrupted when the app closed. Try again.';

/** An error whose message is written for the user. */
class DownloadError extends Error {}

interface Dependencies {
  repository: DownloadRepository;
  files: FileStore;
  api: Pick<ApiClient, 'downloadTicket'>;
  getTrack(id: string): AudioTrack | undefined;
  resolveArtwork(track: AudioTrack): string | null;
  /** Null means the record is gone. */
  onChange(trackId: string, record: DownloadRecord | null): void;
  onArtworkSaved(trackId: string, path: string | null): Promise<void>;
  now?(): number;
}

const EXTENSIONS: Record<string, string> = {
  'audio/mpeg': 'mp3',
  'audio/mp3': 'mp3',
  'audio/mp4': 'm4a',
  'audio/x-m4a': 'm4a',
  'audio/aac': 'aac',
  'audio/flac': 'flac',
  'audio/x-flac': 'flac',
  'audio/ogg': 'ogg',
  'audio/opus': 'opus',
  'audio/wav': 'wav',
  'audio/x-wav': 'wav',
};

export function fileExtension(url: string, mimeType: string | null): string {
  const mime = mimeType?.split(';')[0]?.trim().toLowerCase() ?? '';
  const fromUrl = /\.(mp3|m4a|aac|flac|ogg|opus|wav)$/i.exec(url.split(/[?#]/)[0] ?? '')?.[1]?.toLowerCase();
  return EXTENSIONS[mime] ?? fromUrl ?? 'mp3';
}

export function createDownloadManager(deps: Dependencies) {
  const now = deps.now ?? Date.now;
  const records = new Map<string, DownloadRecord>();
  const running = new Map<string, { cancel(): void }>();
  const cancelled = new Set<string>();
  const waiting: string[] = [];

  async function put(trackId: string, change: Partial<DownloadRecord>, store = true): Promise<void> {
    const base: DownloadRecord = records.get(trackId) ?? {
      trackId,
      status: 'queued',
      bytesWritten: 0,
      bytesTotal: 0,
      path: null,
      error: null,
      updatedAt: now(),
    };
    const record = { ...base, ...change, updatedAt: now() };
    records.set(trackId, record);
    if (store) await deps.repository.save(record);
    deps.onChange(trackId, record);
  }

  async function drop(trackId: string): Promise<void> {
    records.delete(trackId);
    await deps.repository.remove(trackId);
    deps.onChange(trackId, null);
  }

  const partPath = (trackId: string) => `${DOWNLOAD_FOLDER}/${trackId}.part`;

  /** Asks the source itself whether, and from where, this track may be downloaded. */
  async function authorize(track: AudioTrack): Promise<{ url: string; mimeType: string | null; sizeBytes: number }> {
    if (!canSaveOffline(track)) throw new DownloadError('This track can only be streamed.');
    if (track.source === 'catalog') {
      const ticket = await deps.api.downloadTicket(track.id);
      return { url: ticket.url, mimeType: ticket.mimeType, sizeBytes: ticket.sizeBytes };
    }
    return { url: track.streamUrl!, mimeType: track.mimeType, sizeBytes: track.sizeBytes };
  }

  async function requireSpace(bytes: number): Promise<void> {
    const free = await deps.files.freeSpace();
    if (free < bytes + SPACE_MARGIN) {
      throw new DownloadError(
        `Not enough storage. This needs ${formatBytes(bytes + SPACE_MARGIN)} and ${formatBytes(free)} is free.`,
      );
    }
  }

  async function saveArtwork(track: AudioTrack): Promise<void> {
    const url = deps.resolveArtwork(track);
    if (!url?.startsWith('http')) return;
    const path = `${ARTWORK_FOLDER}/${track.id}.img`;
    try {
      await deps.files.ensureFolder(ARTWORK_FOLDER);
      const result = await deps.files.download(url, path, () => {}).done;
      if (result.statusCode === 200) await deps.onArtworkSaved(track.id, path);
      else await deps.files.remove(path);
    } catch {
      // The song matters more than its cover; the app draws one instead.
    }
  }

  async function transfer(trackId: string): Promise<void> {
    const part = partPath(trackId);
    const check = () => {
      if (cancelled.has(trackId)) throw new Error('cancelled');
    };
    try {
      const track = deps.getTrack(trackId);
      if (!track) throw new DownloadError('This track is no longer in your library.');
      await put(trackId, { status: 'downloading', bytesWritten: 0, error: null });
      const source = await authorize(track);
      check();
      await requireSpace(source.sizeBytes);
      await deps.files.ensureFolder(DOWNLOAD_FOLDER);
      check();

      let expected = 0;
      let spaceProblem: DownloadError | null = null;
      const job = deps.files.download(source.url, part, (written, total) => {
        if (total > 0 && expected === 0) {
          expected = total;
          // The server's real size can be larger than the catalog said.
          requireSpace(total - written).catch(error => {
            spaceProblem = error;
            job.cancel();
          });
        }
        if (!cancelled.has(trackId) && records.get(trackId)?.status === 'downloading') {
          put(trackId, { bytesWritten: written, bytesTotal: total > 0 ? total : source.sizeBytes }, false);
        }
      });
      running.set(trackId, job);
      let result;
      try {
        result = await job.done;
      } catch (error) {
        throw spaceProblem ?? error;
      }
      if (spaceProblem) throw spaceProblem;
      check();

      if (result.statusCode !== 200) {
        throw new DownloadError(`The audio provider refused the download (${result.statusCode}).`);
      }
      if (/^(text|application\/json)/i.test(result.contentType ?? '')) {
        throw new DownloadError('The address returned a web page instead of audio.');
      }
      const size = await deps.files.size(part);
      if (!size || (expected > 0 && size !== expected)) {
        throw new DownloadError('The download stopped before it finished.');
      }

      const path = `${DOWNLOAD_FOLDER}/${trackId}.${fileExtension(source.url, result.contentType ?? source.mimeType)}`;
      await deps.files.remove(path);
      await deps.files.move(part, path);
      await saveArtwork(track);
      check();
      await put(trackId, { status: 'completed', path, bytesWritten: size, bytesTotal: size, error: null });
    } catch (error) {
      await deps.files.remove(part).catch(() => {});
      if (cancelled.has(trackId)) {
        await removeFiles(trackId);
        await drop(trackId);
        return;
      }
      const written = error instanceof DownloadError || error instanceof ApiClientError;
      const full = !written && /ENOSPC|no space/i.test(String(error));
      await put(trackId, {
        status: 'failed',
        path: null,
        error: written
          ? (error as Error).message
          : full
          ? 'The device ran out of storage.'
          : 'The connection was lost. Try again.',
      });
    }
  }

  async function removeFiles(trackId: string): Promise<void> {
    for (const path of await deps.files.list(DOWNLOAD_FOLDER)) {
      if (path.startsWith(`${DOWNLOAD_FOLDER}/${trackId}.`)) await deps.files.remove(path);
    }
    await deps.files.remove(`${ARTWORK_FOLDER}/${trackId}.img`);
    await deps.onArtworkSaved(trackId, null);
  }

  function pump(): void {
    while (running.size < MAX_PARALLEL && waiting.length > 0) {
      const trackId = waiting.shift()!;
      running.set(trackId, { cancel: () => {} });
      transfer(trackId)
        .catch(() => {})
        .finally(() => {
          running.delete(trackId);
          cancelled.delete(trackId);
          pump();
        });
    }
  }

  return {
    /** Repairs what a killed app left behind: half-finished rows, missing and stray files. */
    async restore(): Promise<void> {
      const onDisk = new Set(await deps.files.list(DOWNLOAD_FOLDER));
      for (const record of await deps.repository.all()) {
        records.set(record.trackId, record);
        if (record.status === 'completed' && record.path && onDisk.has(record.path)) {
          onDisk.delete(record.path);
          deps.onChange(record.trackId, record);
        } else if (record.status === 'completed') {
          await put(record.trackId, { status: 'failed', path: null, error: 'The file is missing. Download it again.' });
        } else if (record.status === 'failed') {
          deps.onChange(record.trackId, record);
        } else {
          await put(record.trackId, { status: 'failed', path: null, error: INTERRUPTED });
        }
      }
      for (const stray of onDisk) await deps.files.remove(stray);
    },

    /** Also retries a failed download. Does nothing when one is active or done. */
    async start(track: AudioTrack): Promise<void> {
      if (!canSaveOffline(track)) return;
      const status = records.get(track.id)?.status;
      if ((status && status !== 'failed') || running.has(track.id)) return;
      await put(track.id, { status: 'queued', bytesWritten: 0, bytesTotal: track.sizeBytes, path: null, error: null });
      waiting.push(track.id);
      pump();
    },

    /** Cancels an active download or deletes a finished one. */
    async remove(trackId: string): Promise<void> {
      const job = running.get(trackId);
      if (job) {
        cancelled.add(trackId);
        job.cancel();
        return;
      }
      const at = waiting.indexOf(trackId);
      if (at >= 0) waiting.splice(at, 1);
      await removeFiles(trackId);
      await drop(trackId);
    },
  };
}

export type DownloadManager = ReturnType<typeof createDownloadManager>;

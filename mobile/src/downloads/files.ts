import {
  downloadFile,
  exists,
  getFSInfo,
  mkdir,
  moveFile,
  readDir,
  stat,
  stopDownload,
  unlink,
} from '@dr.pogodin/react-native-fs';
import { absolutePath } from '../lib/paths';

export interface TransferResult {
  statusCode: number;
  contentType: string | null;
}

/** File operations on paths relative to the document folder. */
export interface FileStore {
  freeSpace(): Promise<number>;
  ensureFolder(path: string): Promise<void>;
  size(path: string): Promise<number | null>;
  list(folder: string): Promise<string[]>;
  move(from: string, to: string): Promise<void>;
  remove(path: string): Promise<void>;
  download(
    url: string,
    to: string,
    onProgress: (written: number, total: number) => void,
  ): { done: Promise<TransferResult>; cancel(): void };
}

export const nativeFiles: FileStore = {
  async freeSpace() {
    return (await getFSInfo()).freeSpace;
  },
  async ensureFolder(path) {
    // Files that can be fetched again do not belong in an iCloud backup.
    if (!(await exists(absolutePath(path)))) await mkdir(absolutePath(path), { NSURLIsExcludedFromBackupKey: true });
  },
  async size(path) {
    if (!(await exists(absolutePath(path)))) return null;
    return Number((await stat(absolutePath(path))).size);
  },
  async list(folder) {
    if (!(await exists(absolutePath(folder)))) return [];
    return (await readDir(absolutePath(folder))).filter(f => f.isFile()).map(f => `${folder}/${f.name}`);
  },
  move: (from, to) => moveFile(absolutePath(from), absolutePath(to)),
  async remove(path) {
    if (await exists(absolutePath(path))) await unlink(absolutePath(path));
  },
  download(url, to, onProgress) {
    const job = downloadFile({
      fromUrl: url,
      toFile: absolutePath(to),
      connectionTimeout: 15_000,
      readTimeout: 30_000,
      progressInterval: 400,
      begin: () => {},
      progress: p => onProgress(Number(p.bytesWritten), Number(p.contentLength)),
    });
    return {
      done: job.promise.then(r => {
        const header = Object.entries(r.headers ?? {}).find(([k]) => k.toLowerCase() === 'content-type');
        return { statusCode: r.statusCode, contentType: header?.[1] ?? null };
      }),
      cancel: () => stopDownload(job.jobId),
    };
  },
};

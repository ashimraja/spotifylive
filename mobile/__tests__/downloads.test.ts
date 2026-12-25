import { ApiClientError } from '../src/api/client';
import { createDownloadManager, fileExtension } from '../src/downloads/downloadManager';
import type { FileStore, TransferResult } from '../src/downloads/files';
import { canSaveOffline } from '../src/downloads/permission';
import type { DownloadRepository } from '../src/db/downloadRepository';
import type { AudioTrack, DownloadRecord } from '../src/types/media';
import { track } from './helpers/fixtures';

interface Job {
  url: string;
  progress(written: number, total: number): void;
  finish(size: number, result?: Partial<TransferResult>): void;
  fail(message: string): void;
}

function setup(
  tracks: AudioTrack[],
  options: { free?: number; ticketError?: Error; stored?: DownloadRecord[]; disk?: Record<string, number> } = {},
) {
  const disk = new Map(Object.entries(options.disk ?? {}));
  const jobs: Job[] = [];
  const stored = new Map((options.stored ?? []).map(r => [r.trackId, r]));
  const files: FileStore = {
    freeSpace: async () => options.free ?? 10e9,
    ensureFolder: async () => {},
    size: async path => disk.get(path) ?? null,
    list: async folder => [...disk.keys()].filter(p => p.startsWith(`${folder}/`)),
    move: async (from, to) => {
      disk.set(to, disk.get(from)!);
      disk.delete(from);
    },
    remove: async path => {
      disk.delete(path);
    },
    download(url, to, onProgress) {
      let resolve!: (r: TransferResult) => void;
      let reject!: (e: Error) => void;
      const done = new Promise<TransferResult>((a, b) => {
        resolve = a;
        reject = b;
      });
      disk.set(to, 0);
      jobs.push({
        url,
        progress: onProgress,
        finish(size, result) {
          disk.set(to, size);
          resolve({ statusCode: 200, contentType: 'audio/mpeg', ...result });
        },
        fail: message => reject(new Error(message)),
      });
      return { done, cancel: () => reject(new Error('aborted')) };
    },
  };
  const repository: DownloadRepository = {
    all: async () => [...stored.values()],
    save: async r => {
      stored.set(r.trackId, r);
    },
    remove: async id => {
      stored.delete(id);
    },
  };
  const live = new Map<string, DownloadRecord>();
  const manager = createDownloadManager({
    repository,
    files,
    api: {
      downloadTicket: async id => {
        if (options.ticketError) throw options.ticketError;
        return {
          trackId: id,
          url: `https://provider.example/${id}.mp3`,
          mimeType: 'audio/mpeg',
          sizeBytes: 100,
          license: { name: '', url: '' },
        };
      },
    },
    getTrack: id => tracks.find(t => t.id === id),
    resolveArtwork: () => null,
    onArtworkSaved: async () => {},
    onChange: (id, record) => (record ? live.set(id, record) : live.delete(id)),
  });
  const settle = () => new Promise(resolve => setTimeout(resolve, 5));
  return { manager, disk, jobs, stored, live, settle };
}

describe('download permission', () => {
  test('only streams whose source allows it can be saved', () => {
    expect(canSaveOffline(track('a'))).toBe(true);
    expect(canSaveOffline(track('a', { offlinePermission: 'denied' }))).toBe(false);
    expect(canSaveOffline(track('a', { source: 'import', offlinePermission: 'owned', streamUrl: null }))).toBe(false);
  });

  test('a streaming-only track never starts a transfer', async () => {
    const t = setup([]);
    await t.manager.start(track('a', { offlinePermission: 'denied' }));
    await t.settle();
    expect(t.jobs).toHaveLength(0);
    expect(t.live.size).toBe(0);
  });

  test("the server's refusal is final", async () => {
    const song = track('a');
    const t = setup([song], { ticketError: new ApiClientError('download_not_permitted', 'Not allowed offline.') });
    await t.manager.start(song);
    await t.settle();
    expect(t.jobs).toHaveLength(0);
    expect(t.live.get('a')).toMatchObject({ status: 'failed', error: 'Not allowed offline.' });
  });
});

describe('downloads', () => {
  test('saves the file, reports progress and stores the path', async () => {
    const song = track('a');
    const t = setup([song]);
    await t.manager.start(song);
    await t.settle();
    expect(t.jobs[0]!.url).toBe('https://provider.example/a.mp3');
    t.jobs[0]!.progress(50, 100);
    expect(t.live.get('a')).toMatchObject({ status: 'downloading', bytesWritten: 50, bytesTotal: 100 });
    t.jobs[0]!.finish(100);
    await t.settle();
    expect(t.stored.get('a')).toMatchObject({ status: 'completed', path: 'downloads/a.mp3', bytesTotal: 100 });
    expect([...t.disk.keys()]).toEqual(['downloads/a.mp3']);
  });

  test('refuses when storage is too small', async () => {
    const song = track('a');
    const t = setup([song], { free: 1000 });
    await t.manager.start(song);
    await t.settle();
    expect(t.jobs).toHaveLength(0);
    expect(t.live.get('a')?.error).toMatch(/Not enough storage/);
  });

  test('stops when the real size turns out not to fit', async () => {
    const song = track('a');
    const t = setup([song], { free: 60_000_000 });
    await t.manager.start(song);
    await t.settle();
    t.jobs[0]!.progress(10, 900_000_000);
    await t.settle();
    expect(t.live.get('a')?.error).toMatch(/Not enough storage/);
    expect(t.disk.size).toBe(0);
  });

  test.each([
    [
      'a truncated file',
      (j: Job) => {
        j.progress(10, 100);
        j.finish(40);
      },
      /stopped before/,
    ],
    ['a server error', (j: Job) => j.finish(20, { statusCode: 503 }), /503/],
    ['a web page', (j: Job) => j.finish(20, { contentType: 'text/html; charset=utf-8' }), /web page/],
    ['a lost connection', (j: Job) => j.fail('socket closed'), /connection was lost/],
    ['a full disk', (j: Job) => j.fail('write failed: ENOSPC'), /ran out of storage/],
  ])('%s fails cleanly and can be retried', async (_, act, message) => {
    const song = track('a');
    const t = setup([song]);
    await t.manager.start(song);
    await t.settle();
    act(t.jobs[0]!);
    await t.settle();
    expect(t.live.get('a')).toMatchObject({ status: 'failed', path: null });
    expect(t.live.get('a')?.error).toMatch(message);
    expect(t.disk.size).toBe(0);
    await t.manager.start(song);
    await t.settle();
    t.jobs[1]!.finish(100);
    await t.settle();
    expect(t.live.get('a')?.status).toBe('completed');
  });

  test('runs two at a time', async () => {
    const songs = ['a', 'b', 'c'].map(id => track(id));
    const t = setup(songs);
    for (const song of songs) await t.manager.start(song);
    await t.settle();
    expect(t.jobs).toHaveLength(2);
    expect(t.live.get('c')?.status).toBe('queued');
    t.jobs[0]!.finish(100);
    await t.settle();
    expect(t.jobs).toHaveLength(3);
  });

  test('cancelling removes the partial file and the record', async () => {
    const song = track('a');
    const t = setup([song]);
    await t.manager.start(song);
    await t.settle();
    await t.manager.remove('a');
    await t.settle();
    expect(t.live.size + t.stored.size + t.disk.size).toBe(0);
    await t.manager.start(song);
    await t.settle();
    expect(t.jobs).toHaveLength(2);
  });

  test('cancelling a waiting download never starts it', async () => {
    const songs = ['a', 'b', 'c'].map(id => track(id));
    const t = setup(songs);
    for (const song of songs) await t.manager.start(song);
    await t.manager.remove('c');
    await t.settle();
    t.jobs[0]!.finish(100);
    await t.settle();
    expect(t.jobs).toHaveLength(2);
  });

  test('repairs what a killed app left behind', async () => {
    const record = (trackId: string, status: DownloadRecord['status'], path: string | null): DownloadRecord => ({
      trackId,
      status,
      path,
      bytesWritten: 0,
      bytesTotal: 100,
      error: null,
      updatedAt: 1,
    });
    const t = setup([], {
      stored: [
        record('ok', 'completed', 'downloads/ok.mp3'),
        record('lost', 'completed', 'downloads/lost.mp3'),
        record('half', 'downloading', null),
      ],
      disk: { 'downloads/ok.mp3': 100, 'downloads/half.part': 30, 'downloads/stray.mp3': 9 },
    });
    await t.manager.restore();
    expect(t.live.get('ok')?.status).toBe('completed');
    expect(t.live.get('lost')).toMatchObject({ status: 'failed', path: null });
    expect(t.live.get('half')?.error).toMatch(/Interrupted/);
    expect([...t.disk.keys()]).toEqual(['downloads/ok.mp3']);
  });
});

test('file extensions come from the type, then the address', () => {
  expect(fileExtension('https://x.example/a', 'audio/flac')).toBe('flac');
  expect(fileExtension('https://x.example/a.ogg?x=1', null)).toBe('ogg');
  expect(fileExtension('https://x.example/a', 'application/octet-stream')).toBe('mp3');
});

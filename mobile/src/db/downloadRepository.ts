import type { DownloadRecord, DownloadStatus } from '../types/media';
import type { Database } from './database';

interface Row {
  track_id: string;
  status: DownloadStatus;
  bytes_written: number;
  bytes_total: number;
  path: string | null;
  error: string | null;
  updated_at: number;
}

export function createDownloadRepository(db: Database) {
  return {
    async all(): Promise<DownloadRecord[]> {
      const rows = await db.query<Row>('SELECT * FROM downloads ORDER BY updated_at DESC, rowid DESC');
      return rows.map(r => ({
        trackId: r.track_id,
        status: r.status,
        bytesWritten: r.bytes_written,
        bytesTotal: r.bytes_total,
        path: r.path,
        error: r.error,
        updatedAt: r.updated_at,
      }));
    },
    async save(d: DownloadRecord): Promise<void> {
      await db.query(
        `INSERT INTO downloads (track_id, status, bytes_written, bytes_total, path, error, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT (track_id) DO UPDATE SET status = excluded.status, bytes_written = excluded.bytes_written,
           bytes_total = excluded.bytes_total, path = excluded.path, error = excluded.error,
           updated_at = excluded.updated_at`,
        [d.trackId, d.status, d.bytesWritten, d.bytesTotal, d.path, d.error, d.updatedAt],
      );
    },
    async remove(trackId: string): Promise<void> {
      await db.query('DELETE FROM downloads WHERE track_id = ?', [trackId]);
    },
  };
}

export type DownloadRepository = ReturnType<typeof createDownloadRepository>;

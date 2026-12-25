import type { Database } from './database';

/**
 * Append only. Never edit a migration that has shipped: add another one.
 * `PRAGMA user_version` records how many have run.
 */
export const migrations: string[][] = [
  [
    `CREATE TABLE tracks (
      id TEXT PRIMARY KEY NOT NULL,
      source TEXT NOT NULL CHECK (source IN ('import', 'catalog', 'stream')),
      title TEXT NOT NULL,
      artist TEXT NOT NULL,
      album TEXT NOT NULL,
      duration_seconds REAL NOT NULL DEFAULT 0,
      stream_url TEXT,
      local_path TEXT,
      mime_type TEXT,
      size_bytes INTEGER NOT NULL DEFAULT 0,
      artwork_url TEXT,
      artwork_path TEXT,
      license_name TEXT,
      license_url TEXT,
      attribution TEXT,
      source_page TEXT,
      offline_permission TEXT NOT NULL CHECK (offline_permission IN ('owned', 'allowed', 'denied')),
      added_at INTEGER NOT NULL,
      CHECK (stream_url IS NOT NULL OR local_path IS NOT NULL)
    )`,
    `CREATE TABLE youtube_videos (
      id TEXT PRIMARY KEY NOT NULL,
      title TEXT,
      channel_title TEXT,
      thumbnail_url TEXT,
      duration_seconds REAL,
      fetched_at INTEGER NOT NULL
    )`,
    `CREATE TABLE favorites (
      item_key TEXT PRIMARY KEY NOT NULL,
      created_at INTEGER NOT NULL
    )`,
    `CREATE TABLE playlists (
      id TEXT PRIMARY KEY NOT NULL,
      name TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    )`,
    `CREATE TABLE playlist_items (
      playlist_id TEXT NOT NULL REFERENCES playlists(id) ON DELETE CASCADE,
      item_key TEXT NOT NULL,
      position INTEGER NOT NULL,
      PRIMARY KEY (playlist_id, item_key)
    )`,
    `CREATE TABLE recent_plays (
      item_key TEXT PRIMARY KEY NOT NULL,
      played_at INTEGER NOT NULL
    )`,
    'CREATE INDEX recent_plays_by_time ON recent_plays (played_at DESC)',
    `CREATE TABLE downloads (
      track_id TEXT PRIMARY KEY NOT NULL REFERENCES tracks(id) ON DELETE CASCADE,
      status TEXT NOT NULL CHECK (status IN ('queued', 'downloading', 'completed', 'failed')),
      bytes_written INTEGER NOT NULL DEFAULT 0,
      bytes_total INTEGER NOT NULL DEFAULT 0,
      path TEXT,
      error TEXT,
      updated_at INTEGER NOT NULL
    )`,
    `CREATE TABLE preferences (
      key TEXT PRIMARY KEY NOT NULL,
      value TEXT NOT NULL
    )`,
  ],
  [
    // Repeating a recent search costs none of the 100 free YouTube searches a day.
    `CREATE TABLE youtube_search_cache (
      query TEXT NOT NULL,
      page_token TEXT NOT NULL,
      response TEXT NOT NULL,
      fetched_at INTEGER NOT NULL,
      PRIMARY KEY (query, page_token)
    )`,
  ],
];

export async function migrate(db: Database): Promise<void> {
  const rows = await db.query<{ user_version: number }>('PRAGMA user_version');
  const from = rows[0]?.user_version ?? 0;
  for (let version = from; version < migrations.length; version++) {
    await db.transaction(async tx => {
      for (const statement of migrations[version]!) await tx.query(statement);
      await tx.query(`PRAGMA user_version = ${version + 1}`);
    });
  }
}

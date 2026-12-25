import type { AudioTrack, MediaKey, Playlist, YouTubeVideoRef } from '../types/media';
import type { Database, SqlExecutor } from './database';

interface TrackRow {
  id: string;
  source: AudioTrack['source'];
  title: string;
  artist: string;
  album: string;
  duration_seconds: number;
  stream_url: string | null;
  local_path: string | null;
  mime_type: string | null;
  size_bytes: number;
  artwork_url: string | null;
  artwork_path: string | null;
  license_name: string | null;
  license_url: string | null;
  attribution: string | null;
  source_page: string | null;
  offline_permission: AudioTrack['offlinePermission'];
  added_at: number;
}
interface VideoRow {
  id: string;
  title: string | null;
  channel_title: string | null;
  thumbnail_url: string | null;
  duration_seconds: number | null;
  fetched_at: number;
}

const toTrack = (r: TrackRow): AudioTrack => ({
  kind: 'audio',
  id: r.id,
  source: r.source,
  title: r.title,
  artist: r.artist,
  album: r.album,
  durationSeconds: r.duration_seconds,
  streamUrl: r.stream_url,
  localPath: r.local_path,
  mimeType: r.mime_type,
  sizeBytes: r.size_bytes,
  artworkUrl: r.artwork_url,
  artworkPath: r.artwork_path,
  licenseName: r.license_name,
  licenseUrl: r.license_url,
  attribution: r.attribution,
  sourcePage: r.source_page,
  offlinePermission: r.offline_permission,
  addedAt: r.added_at,
});

const toVideo = (r: VideoRow): YouTubeVideoRef => ({
  kind: 'youtube',
  id: r.id,
  title: r.title,
  channelTitle: r.channel_title,
  thumbnailUrl: r.thumbnail_url,
  durationSeconds: r.duration_seconds,
  fetchedAt: r.fetched_at,
});

const HISTORY_LIMIT = 200;

/** Every item a user chose to keep a reference to. */
const REFERENCED = `
  SELECT item_key FROM favorites
  UNION SELECT item_key FROM playlist_items
  UNION SELECT item_key FROM recent_plays`;

async function upsertTrack(db: SqlExecutor, t: AudioTrack): Promise<void> {
  // A refresh from the server keeps what only this device knows: when the track
  // was added and where its offline artwork is.
  await db.query(
    `INSERT INTO tracks (id, source, title, artist, album, duration_seconds, stream_url, local_path, mime_type,
       size_bytes, artwork_url, artwork_path, license_name, license_url, attribution, source_page,
       offline_permission, added_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (id) DO UPDATE SET
       title = excluded.title, artist = excluded.artist, album = excluded.album,
       duration_seconds = excluded.duration_seconds, stream_url = excluded.stream_url,
       local_path = excluded.local_path, mime_type = excluded.mime_type, size_bytes = excluded.size_bytes,
       artwork_url = excluded.artwork_url, artwork_path = COALESCE(excluded.artwork_path, artwork_path),
       license_name = excluded.license_name, license_url = excluded.license_url,
       attribution = excluded.attribution, source_page = excluded.source_page,
       offline_permission = excluded.offline_permission`,
    [
      t.id,
      t.source,
      t.title,
      t.artist,
      t.album,
      t.durationSeconds,
      t.streamUrl,
      t.localPath,
      t.mimeType,
      t.sizeBytes,
      t.artworkUrl,
      t.artworkPath,
      t.licenseName,
      t.licenseUrl,
      t.attribution,
      t.sourcePage,
      t.offlinePermission,
      t.addedAt,
    ],
  );
}

async function upsertVideo(db: SqlExecutor, v: YouTubeVideoRef): Promise<void> {
  await db.query(
    `INSERT INTO youtube_videos (id, title, channel_title, thumbnail_url, duration_seconds, fetched_at)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT (id) DO UPDATE SET title = excluded.title, channel_title = excluded.channel_title,
       thumbnail_url = excluded.thumbnail_url, duration_seconds = excluded.duration_seconds,
       fetched_at = excluded.fetched_at`,
    [v.id, v.title, v.channelTitle, v.thumbnailUrl, v.durationSeconds, v.fetchedAt],
  );
}

export function createLibraryRepository(db: Database) {
  return {
    // Tracks
    async tracks(): Promise<AudioTrack[]> {
      return (await db.query<TrackRow>('SELECT * FROM tracks ORDER BY added_at DESC, rowid')).map(toTrack);
    },
    saveTrack: (track: AudioTrack) => upsertTrack(db, track),
    async setTrackArtworkPath(id: string, path: string | null): Promise<void> {
      await db.query('UPDATE tracks SET artwork_path = ? WHERE id = ?', [path, id]);
    },
    /** Stores the server's catalog and drops entries it no longer lists, unless the user kept them. */
    async replaceCatalog(tracks: AudioTrack[]): Promise<void> {
      await db.transaction(async tx => {
        for (const track of tracks) await upsertTrack(tx, track);
        await tx.query(
          `DELETE FROM tracks WHERE source = 'catalog'
             AND id NOT IN (SELECT value FROM json_each(?))
             AND id NOT IN (SELECT track_id FROM downloads)
             AND 'audio:' || id NOT IN (${REFERENCED})`,
          [JSON.stringify(tracks.map(t => t.id))],
        );
      });
    },
    async deleteTrack(id: string): Promise<void> {
      await db.transaction(async tx => {
        const key = `audio:${id}`;
        await tx.query('DELETE FROM favorites WHERE item_key = ?', [key]);
        await tx.query('DELETE FROM playlist_items WHERE item_key = ?', [key]);
        await tx.query('DELETE FROM recent_plays WHERE item_key = ?', [key]);
        await tx.query('DELETE FROM tracks WHERE id = ?', [id]);
      });
    },

    // YouTube references
    async videos(): Promise<YouTubeVideoRef[]> {
      return (await db.query<VideoRow>('SELECT * FROM youtube_videos')).map(toVideo);
    },
    saveVideo: (video: YouTubeVideoRef) => upsertVideo(db, video),
    async deleteUnreferencedVideos(): Promise<void> {
      await db.query(`DELETE FROM youtube_videos WHERE 'youtube:' || id NOT IN (${REFERENCED})`);
    },
    /** YouTube allows stored metadata for 30 days. The id itself may stay. */
    async expireVideoMetadata(before: number): Promise<void> {
      await db.query(
        `UPDATE youtube_videos SET title = NULL, channel_title = NULL, thumbnail_url = NULL, duration_seconds = NULL
         WHERE fetched_at < ?`,
        [before],
      );
    },

    // Favorites
    async favorites(): Promise<MediaKey[]> {
      const rows = await db.query<{ item_key: MediaKey }>(
        'SELECT item_key FROM favorites ORDER BY created_at DESC, rowid DESC',
      );
      return rows.map(r => r.item_key);
    },
    async setFavorite(key: MediaKey, liked: boolean, now = Date.now()): Promise<void> {
      if (liked) await db.query('INSERT OR IGNORE INTO favorites (item_key, created_at) VALUES (?, ?)', [key, now]);
      else await db.query('DELETE FROM favorites WHERE item_key = ?', [key]);
    },

    // Playlists
    async playlists(): Promise<Playlist[]> {
      const rows = await db.query<{ id: string; name: string; created_at: number; updated_at: number }>(
        'SELECT * FROM playlists ORDER BY updated_at DESC, rowid DESC',
      );
      const items = await db.query<{ playlist_id: string; item_key: MediaKey }>(
        'SELECT playlist_id, item_key FROM playlist_items ORDER BY position',
      );
      return rows.map(r => ({
        id: r.id,
        name: r.name,
        createdAt: r.created_at,
        updatedAt: r.updated_at,
        items: items.filter(i => i.playlist_id === r.id).map(i => i.item_key),
      }));
    },
    /** Inserts or replaces a playlist together with its items. */
    async savePlaylist(p: Playlist): Promise<void> {
      await db.transaction(async tx => {
        await tx.query(
          `INSERT INTO playlists (id, name, created_at, updated_at) VALUES (?, ?, ?, ?)
           ON CONFLICT (id) DO UPDATE SET name = excluded.name, updated_at = excluded.updated_at`,
          [p.id, p.name, p.createdAt, p.updatedAt],
        );
        await tx.query('DELETE FROM playlist_items WHERE playlist_id = ?', [p.id]);
        for (const [position, key] of p.items.entries()) {
          await tx.query('INSERT INTO playlist_items (playlist_id, item_key, position) VALUES (?, ?, ?)', [
            p.id,
            key,
            position,
          ]);
        }
      });
    },
    async deletePlaylist(id: string): Promise<void> {
      await db.query('DELETE FROM playlists WHERE id = ?', [id]);
    },

    // History
    async history(): Promise<Array<{ key: MediaKey; playedAt: number }>> {
      const rows = await db.query<{ item_key: MediaKey; played_at: number }>(
        'SELECT * FROM recent_plays ORDER BY played_at DESC LIMIT ?',
        [HISTORY_LIMIT],
      );
      return rows.map(r => ({ key: r.item_key, playedAt: r.played_at }));
    },
    async recordPlay(key: MediaKey, playedAt: number): Promise<void> {
      await db.query('INSERT OR REPLACE INTO recent_plays (item_key, played_at) VALUES (?, ?)', [key, playedAt]);
      await db.query(
        'DELETE FROM recent_plays WHERE item_key NOT IN (SELECT item_key FROM recent_plays ORDER BY played_at DESC LIMIT ?)',
        [HISTORY_LIMIT],
      );
    },
    async clearHistory(): Promise<void> {
      await db.query('DELETE FROM recent_plays');
    },
  };
}

export type LibraryRepository = ReturnType<typeof createLibraryRepository>;

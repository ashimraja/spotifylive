import type { YouTubeSearchResponse } from '@shared/api';
import type { Database } from './database';

export function createPreferenceRepository(db: Database) {
  return {
    async get<T>(key: string): Promise<T | null> {
      const [row] = await db.query<{ value: string }>('SELECT value FROM preferences WHERE key = ?', [key]);
      if (!row) return null;
      try {
        return JSON.parse(row.value) as T;
      } catch {
        return null;
      }
    },
    async set(key: string, value: unknown): Promise<void> {
      await db.query('INSERT OR REPLACE INTO preferences (key, value) VALUES (?, ?)', [key, JSON.stringify(value)]);
    },

    async cachedSearch(query: string, pageToken: string, newerThan: number): Promise<YouTubeSearchResponse | null> {
      const [row] = await db.query<{ response: string }>(
        'SELECT response FROM youtube_search_cache WHERE query = ? AND page_token = ? AND fetched_at > ?',
        [query, pageToken, newerThan],
      );
      return row ? (JSON.parse(row.response) as YouTubeSearchResponse) : null;
    },
    async cacheSearch(query: string, pageToken: string, response: YouTubeSearchResponse, now: number): Promise<void> {
      await db.query(
        'INSERT OR REPLACE INTO youtube_search_cache (query, page_token, response, fetched_at) VALUES (?, ?, ?, ?)',
        [query, pageToken, JSON.stringify(response), now],
      );
    },
    async pruneSearches(olderThan: number): Promise<void> {
      await db.query('DELETE FROM youtube_search_cache WHERE fetched_at <= ?', [olderThan]);
    },
  };
}

export type PreferenceRepository = ReturnType<typeof createPreferenceRepository>;

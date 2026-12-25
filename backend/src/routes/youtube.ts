import { Router } from 'express';
import type { YouTubeSearchResponse, YouTubeVideo, YouTubeVideosResponse } from '../../shared/api.js';
import { TtlCache } from '../lib/cache.js';
import { ApiError } from '../lib/errors.js';
import { rateLimit } from '../lib/rateLimit.js';
import type { YouTubeClient } from '../lib/youtube.js';

const VIDEO_ID = /^[\w-]{11}$/;
const SIX_HOURS = 6 * 3600;

/** Browsers and the app may keep a copy briefly; Vercel's CDN keeps it for six hours. */
const CACHEABLE = `public, max-age=300, s-maxage=${SIX_HOURS}, stale-while-revalidate=${SIX_HOURS}`;

const single = (value: unknown) => (typeof value === 'string' ? value : undefined);

export function youtubeRoutes(youtube: YouTubeClient): Router {
  const router = Router();
  const searches = new TtlCache<YouTubeSearchResponse>(SIX_HOURS * 1000);
  const details = new TtlCache<YouTubeVideo[]>(SIX_HOURS * 1000);
  router.use(rateLimit(30, 60_000));

  router.get('/search', async (req, res) => {
    const q = (single(req.query.q) ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
    if (q.length < 2 || q.length > 100) {
      throw new ApiError(400, 'bad_request', 'Search needs between 2 and 100 characters.');
    }
    const pageToken = single(req.query.pageToken);
    if (req.query.pageToken !== undefined && !/^[\w-]{1,200}$/.test(pageToken ?? '')) {
      throw new ApiError(400, 'bad_request', 'The page token is not valid.');
    }
    const result = await searches.getOrLoad(`${q}\n${pageToken ?? ''}`, () => youtube.search(q, pageToken));
    res.set('Cache-Control', CACHEABLE).json(result);
  });

  /** Used to refresh saved videos in bulk: 50 ids cost the same as one. */
  router.get('/videos', async (req, res) => {
    const ids = [...new Set((single(req.query.ids) ?? '').split(',').filter(Boolean))];
    if (ids.length === 0 || ids.length > 50 || !ids.every(id => VIDEO_ID.test(id))) {
      throw new ApiError(400, 'bad_request', 'Pass between 1 and 50 YouTube video ids.');
    }
    const items = await youtube.videos(ids);
    const body: YouTubeVideosResponse = { items, fetchedAt: new Date().toISOString() };
    res.set('Cache-Control', 'no-store').json(body);
  });

  router.get('/videos/:id', async (req, res) => {
    const { id } = req.params;
    if (!VIDEO_ID.test(id)) throw new ApiError(400, 'bad_request', 'That is not a YouTube video id.');
    const [video] = await details.getOrLoad(id, () => youtube.videos([id]));
    if (!video) throw new ApiError(404, 'not_found', 'This video is unavailable or cannot be embedded.');
    res.set('Cache-Control', CACHEABLE).json(video);
  });

  return router;
}

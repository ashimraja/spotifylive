import type { YouTubeSearchResponse, YouTubeVideo } from '../../shared/api.js';
import { ApiError } from './errors.js';
import { nextPacificMidnight } from './pacificMidnight.js';

const API = 'https://www.googleapis.com/youtube/v3';
const PAGE_SIZE = 20;

export interface YouTubeOptions {
  apiKey: string | undefined;
  region?: string | undefined;
  fetch?: typeof fetch;
}

interface GoogleError {
  error?: { message?: string; errors?: Array<{ reason?: string }>; details?: Array<{ reason?: string }> };
}

interface VideoItem {
  id: string;
  snippet: {
    title: string;
    channelTitle: string;
    thumbnails?: Record<string, { url: string } | undefined>;
  };
  contentDetails?: { duration?: string };
  status?: { embeddable?: boolean };
}

/** "PT1H2M3S" to seconds. YouTube reports P0D for a live stream, which has no duration. */
export function parseDuration(iso: string | undefined): number | null {
  const m = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(iso ?? '');
  if (!m) return null;
  const [d, h, min, s] = m.slice(1).map(v => Number(v ?? 0)) as [number, number, number, number];
  return d * 86400 + h * 3600 + min * 60 + s || null;
}

function toVideo(item: VideoItem): YouTubeVideo {
  const t = item.snippet.thumbnails ?? {};
  return {
    videoId: item.id,
    title: item.snippet.title,
    channelTitle: item.snippet.channelTitle,
    thumbnailUrl:
      (t.medium ?? t.high ?? t.default)?.url ?? `https://i.ytimg.com/vi/${item.id}/mqdefault.jpg`,
    durationSeconds: parseDuration(item.contentDetails?.duration),
  };
}

export function createYouTubeClient(options: YouTubeOptions) {
  const request = options.fetch ?? fetch;

  async function call<T>(path: string, params: Record<string, string>): Promise<T> {
    if (!options.apiKey) {
      throw new ApiError(503, 'youtube_not_configured', 'Add a YouTube API key to your server to search here.');
    }
    const url = `${API}/${path}?${new URLSearchParams(params)}`;
    let response: Response;
    try {
      response = await request(url, {
        // In a header rather than the query string, so the key stays out of logged URLs.
        headers: { 'X-Goog-Api-Key': options.apiKey },
        signal: AbortSignal.timeout(8000),
      });
    } catch {
      throw new ApiError(502, 'upstream_error', 'YouTube did not respond. Try again.');
    }
    if (response.ok) return (await response.json()) as T;

    const body = (await response.json().catch(() => ({}))) as GoogleError;
    const reasons = [...(body.error?.errors ?? []), ...(body.error?.details ?? [])].map(e => e.reason ?? '');
    const has = (...names: string[]) => reasons.some(r => names.includes(r));
    if (has('quotaExceeded', 'dailyLimitExceeded')) {
      throw new ApiError(
        429,
        'quota_exceeded',
        "Today's free YouTube searches are used up.",
        nextPacificMidnight(new Date()),
      );
    }
    if (response.status === 429 || has('rateLimitExceeded', 'userRateLimitExceeded', 'RATE_LIMIT_EXCEEDED')) {
      // Google also reports an exhausted per-day search limit this way.
      const daily = /per day/i.test(body.error?.message ?? '');
      throw daily
        ? new ApiError(429, 'quota_exceeded', "Today's free YouTube searches are used up.", nextPacificMidnight(new Date()))
        : new ApiError(429, 'rate_limited', 'YouTube is busy. Try again in a minute.', new Date(Date.now() + 60_000));
    }
    if (has('keyInvalid', 'API_KEY_INVALID', 'accessNotConfigured', 'SERVICE_DISABLED', 'forbidden') || response.status === 403) {
      console.error('YouTube rejected the API key:', body.error?.message);
      throw new ApiError(503, 'youtube_not_configured', "This server's YouTube key was rejected. Check its setup.");
    }
    if (has('invalidPageToken')) throw new ApiError(400, 'bad_request', 'That results page is no longer available.');
    throw new ApiError(502, 'upstream_error', 'YouTube could not answer that request.');
  }

  /** One unit for up to 50 ids. Leaves out videos that are gone or may not be embedded. */
  async function videos(ids: string[]): Promise<YouTubeVideo[]> {
    if (ids.length === 0) return [];
    const body = await call<{ items?: VideoItem[] }>('videos', {
      part: 'snippet,contentDetails,status',
      id: ids.join(','),
      maxResults: '50',
    });
    const byId = new Map((body.items ?? []).map(item => [item.id, item]));
    return ids.flatMap(id => {
      const item = byId.get(id);
      return item && item.status?.embeddable !== false ? [toVideo(item)] : [];
    });
  }

  /** One of the 100 free daily searches, plus one unit for durations. */
  async function search(q: string, pageToken?: string): Promise<YouTubeSearchResponse> {
    const found = await call<{ items?: Array<{ id: { videoId?: string } }>; nextPageToken?: string }>('search', {
      part: 'id',
      type: 'video',
      videoEmbeddable: 'true',
      videoSyndicated: 'true',
      safeSearch: 'moderate',
      maxResults: String(PAGE_SIZE),
      q,
      ...(options.region ? { regionCode: options.region } : {}),
      ...(pageToken ? { pageToken } : {}),
    });
    const ids = (found.items ?? []).flatMap(item => (item.id.videoId ? [item.id.videoId] : []));
    return {
      items: await videos([...new Set(ids)]),
      nextPageToken: found.nextPageToken ?? null,
      fetchedAt: new Date().toISOString(),
    };
  }

  return { search, videos, configured: Boolean(options.apiKey) };
}

export type YouTubeClient = ReturnType<typeof createYouTubeClient>;

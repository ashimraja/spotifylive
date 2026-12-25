import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/createApp.js';
import { catalog } from '../src/data/catalog.js';
import { createYouTubeClient } from '../src/lib/youtube.js';

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const googleError = (reason: string, status = 403, message = '') =>
  json({ error: { message, errors: [{ reason }] } }, status);

const video = (id: string, over: object = {}) => ({
  id,
  snippet: { title: `Title & ${id}`, channelTitle: 'Channel', thumbnails: { medium: { url: `https://i/${id}` } } },
  contentDetails: { duration: 'PT3M5S' },
  status: { embeddable: true },
  ...over,
});

const upstream = vi.fn<typeof fetch>();
const calledUrl = (n: number) => new URL(String(upstream.mock.calls[n]![0]));
const build = (apiKey: string | undefined = 'test-key', tracks = catalog) =>
  createApp({ catalog: tracks, youtube: createYouTubeClient({ apiKey, fetch: upstream }) });

beforeEach(() => {
  upstream.mockReset();
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('health', () => {
  it('reports whether YouTube is configured without exposing the key', async () => {
    const on = await request(build()).get('/health');
    expect(on.body).toEqual({ status: 'ok', youtubeConfigured: true, catalogSize: catalog.length });
    expect(on.text).not.toContain('test-key');
    const off = createApp({ catalog, youtube: createYouTubeClient({ apiKey: undefined }) });
    expect((await request(off).get('/health')).body.youtubeConfigured).toBe(false);
  });
});

describe('tracks', () => {
  it('lists the catalog and lets the CDN cache it', async () => {
    const res = await request(build()).get('/tracks');
    expect(res.body.total).toBe(catalog.length);
    expect(res.headers['cache-control']).toContain('s-maxage');
  });

  it('returns one track, and 404 for an unknown id', async () => {
    expect((await request(build()).get('/tracks/chopin-op9-2')).body.artist).toBe('Frédéric Chopin');
    const missing = await request(build()).get('/tracks/nope');
    expect(missing.status).toBe(404);
    expect(missing.body.error.code).toBe('not_found');
    expect(missing.headers['cache-control']).toBe('no-store');
  });

  it('hands out the provider URL for a permitted download', async () => {
    const res = await request(build()).get('/tracks/chopin-op9-2/download');
    expect(res.status).toBe(200);
    expect(res.body.url).toMatch(/^https:\/\/archive\.org\/download\//);
    expect(res.headers['cache-control']).toBe('no-store');
  });

  it('refuses a download the licence does not allow, without leaking the URL', async () => {
    const locked = [{ ...catalog[0]!, offlinePermission: 'denied' as const }];
    const res = await request(build('k', locked)).get(`/tracks/${locked[0]!.id}/download`);
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('download_not_permitted');
    expect(res.text).not.toContain('archive.org');
  });

  it('has only complete, https, public-domain entries with unique ids', () => {
    expect(new Set(catalog.map(t => t.id)).size).toBe(catalog.length);
    for (const t of catalog) {
      expect(t.streamUrl).toMatch(/^https:/);
      expect(t.license.url).toMatch(/^https:\/\/creativecommons\.org\/(publicdomain|licenses\/publicdomain)/);
      expect(t.durationSeconds).toBeGreaterThan(30);
      expect(t.sizeBytes).toBeGreaterThan(100_000);
    }
  });
});

describe('YouTube search', () => {
  const answer = () =>
    upstream
      .mockResolvedValueOnce(json({ items: [{ id: { videoId: 'aaaaaaaaaaa' } }, { id: { videoId: 'bbbbbbbbbbb' } }], nextPageToken: 'NEXT' }))
      .mockResolvedValueOnce(json({ items: [video('bbbbbbbbbbb'), video('aaaaaaaaaaa')] }));

  it('merges durations and keeps the search order', async () => {
    answer();
    const res = await request(build()).get('/youtube/search').query({ q: 'Clair de Lune' });
    expect(res.body.items.map((v: { videoId: string }) => v.videoId)).toEqual(['aaaaaaaaaaa', 'bbbbbbbbbbb']);
    expect(res.body.items[0]).toMatchObject({ title: 'Title & aaaaaaaaaaa', durationSeconds: 185 });
    expect(res.body.nextPageToken).toBe('NEXT');
  });

  it('asks only for embeddable videos and keeps the key out of the URL', async () => {
    answer();
    await request(build()).get('/youtube/search').query({ q: 'bach' });
    expect(calledUrl(0).searchParams.get('videoEmbeddable')).toBe('true');
    expect(calledUrl(0).href).not.toContain('test-key');
  });

  it('spends one search on repeats that differ only in case and spacing', async () => {
    answer();
    const app = build();
    await request(app).get('/youtube/search').query({ q: 'Bach  Aria' });
    await request(app).get('/youtube/search').query({ q: ' bach aria ' });
    expect(upstream).toHaveBeenCalledTimes(2);
  });

  it.each([undefined, 'a', 'x'.repeat(101)])('rejects query %s before calling YouTube', async q => {
    const res = await request(build()).get('/youtube/search').query(q === undefined ? {} : { q });
    expect(res.status).toBe(400);
    expect(upstream).not.toHaveBeenCalled();
  });

  it('says when the quota returns, and does not let the CDN store it', async () => {
    upstream.mockResolvedValueOnce(googleError('quotaExceeded'));
    const res = await request(build()).get('/youtube/search').query({ q: 'bach' });
    expect(res.status).toBe(429);
    expect(res.body.error.code).toBe('quota_exceeded');
    expect(new Date(res.body.error.retryAt).getTime()).toBeGreaterThan(Date.now());
    expect(res.headers['cache-control']).toBe('no-store');
  });

  it('recognises the per-day search limit reported as a rate limit', async () => {
    upstream.mockResolvedValueOnce(googleError('rateLimitExceeded', 429, "Quota exceeded for 'Search Queries per day'"));
    const res = await request(build()).get('/youtube/search').query({ q: 'bach' });
    expect(res.body.error.code).toBe('quota_exceeded');
  });

  it('separates a missing key, a rejected key and a network failure', async () => {
    const none = createApp({ catalog, youtube: createYouTubeClient({ apiKey: undefined }) });
    expect((await request(none).get('/youtube/search?q=bach')).body.error.code).toBe('youtube_not_configured');
    upstream.mockResolvedValueOnce(googleError('keyInvalid', 400));
    expect((await request(build()).get('/youtube/search?q=bach')).status).toBe(503);
    upstream.mockRejectedValueOnce(new Error('offline'));
    expect((await request(build()).get('/youtube/search?q=bach')).status).toBe(502);
  });

  it('retries after a failure instead of caching it', async () => {
    const app = build();
    upstream.mockRejectedValueOnce(new Error('offline'));
    await request(app).get('/youtube/search?q=bach');
    answer();
    expect((await request(app).get('/youtube/search?q=bach')).status).toBe(200);
  });

  it('limits a runaway client', async () => {
    const app = build();
    upstream.mockImplementation(async () => json({ items: [] }));
    const codes: number[] = [];
    for (let i = 0; i < 31; i++) codes.push((await request(app).get(`/youtube/search?q=query${i}`)).status);
    expect(codes.slice(0, 30).every(c => c === 200)).toBe(true);
    expect(codes[30]).toBe(429);
  });
});

describe('YouTube videos', () => {
  it('returns one video, and 404 when it cannot be embedded', async () => {
    upstream.mockResolvedValueOnce(json({ items: [video('aaaaaaaaaaa')] }));
    expect((await request(build()).get('/youtube/videos/aaaaaaaaaaa')).body.videoId).toBe('aaaaaaaaaaa');
    upstream.mockResolvedValueOnce(json({ items: [video('bbbbbbbbbbb', { status: { embeddable: false } })] }));
    expect((await request(build()).get('/youtube/videos/bbbbbbbbbbb')).status).toBe(404);
  });

  it('refreshes many videos in one call and validates every id', async () => {
    upstream.mockResolvedValueOnce(json({ items: [video('aaaaaaaaaaa')] }));
    const res = await request(build()).get('/youtube/videos?ids=aaaaaaaaaaa,bbbbbbbbbbb');
    expect(res.body.items).toHaveLength(1);
    expect(upstream).toHaveBeenCalledTimes(1);
    expect((await request(build()).get('/youtube/videos?ids=aaaaaaaaaaa,../evil')).status).toBe(400);
    expect((await request(build()).get('/youtube/videos/short')).status).toBe(400);
  });
});

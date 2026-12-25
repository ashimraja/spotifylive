import { ApiClientError, createApiClient } from '../src/api/client';
import { describeFileName } from '../src/library/fileName';
import { groupBy, searchTracks } from '../src/library/search';
import { checkStream, createStreamTrack, streamUrlProblem } from '../src/library/streams';
import { formatBytes, formatRelative, formatTime } from '../src/lib/format';
import { moonName, moonPath, moonPhase } from '../src/lib/moon';
import { normalizeApiUrl } from '../src/state/settingsStore';
import { playerHtml } from '../src/youtube/playerHtml';
import { track } from './helpers/fixtures';

const response = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  ({
    ok: status < 400,
    status,
    json: async () => body,
    headers: { get: (name: string) => headers[name.toLowerCase()] ?? null },
  } as unknown as Response);

describe('streams', () => {
  test.each([
    'https://www.youtube.com/watch?v=abc',
    'https://youtu.be/abc',
    'https://rr1.googlevideo.com/x',
    'https://m.youtube.com:443/x',
    'https://www.youtube-nocookie.com/embed/x',
  ])('YouTube cannot be added as audio: %s', url => {
    expect(streamUrlProblem(url)).toMatch(/own player/);
  });
  test('needs a complete secure address', () => {
    expect(streamUrlProblem('http://a.example/x.mp3')).toMatch(/https/);
    expect(streamUrlProblem('https://user@www.youtube.com/x')).toMatch(/https/);
    expect(streamUrlProblem('https://notyoutube.com/x.mp3')).toBeNull();
    expect(streamUrlProblem(' https://a.example/x.mp3?t=1 ')).toBeNull();
  });
  test('rejects web pages and accepts servers without HEAD', async () => {
    await expect(
      checkStream('https://a.example', async () => response(null, 200, { 'content-type': 'text/html' })),
    ).rejects.toThrow(/web page/);
    await expect(checkStream('https://a.example', async () => response(null, 404))).rejects.toThrow('404');
    expect(await checkStream('https://a.example', async () => response(null, 405))).toEqual({
      mimeType: null,
      sizeBytes: 0,
    });
  });
  test('offline copies need the user to say so, and a single file', () => {
    const input = { title: 'T', artist: '', url: 'https://a.example/x.mp3', mayDownload: true };
    const info = { mimeType: 'audio/mpeg', sizeBytes: 1 };
    expect(createStreamTrack(input, info).offlinePermission).toBe('allowed');
    expect(createStreamTrack({ ...input, mayDownload: false }, info).offlinePermission).toBe('denied');
    expect(createStreamTrack({ ...input, url: 'https://a.example/live.m3u8' }, info).offlinePermission).toBe('denied');
  });
});

describe('API client', () => {
  test('passes on the server error, code and retry time', async () => {
    const body = { error: { code: 'quota_exceeded', message: 'Used up', retryAt: '2026-01-02T08:00:00.000Z' } };
    const api = createApiClient(
      () => 'https://api.example',
      async () => response(body, 429),
    );
    const error = await api.searchYouTube('x', null).catch(e => e);
    expect(error).toBeInstanceOf(ApiClientError);
    expect(error).toMatchObject({ code: 'quota_exceeded', message: 'Used up' });
    expect(error.retryAt.toISOString()).toBe('2026-01-02T08:00:00.000Z');
  });
  test('encodes the query and names an unreachable or missing server', async () => {
    const request = jest.fn(async (_: string) => {
      throw new TypeError('Network request failed');
    });
    const api = createApiClient(() => 'https://api.example', request as unknown as typeof fetch);
    await expect(api.searchYouTube('a&b', 'tok')).rejects.toMatchObject({ code: 'offline' });
    expect(request.mock.calls[0]![0]).toBe('https://api.example/youtube/search?q=a%26b&pageToken=tok');
    await expect(createApiClient(() => '').tracks()).rejects.toMatchObject({ code: 'no_server' });
  });
});

test('library search ignores accents and puts title matches first', () => {
  const tracks = [track('1', { title: 'Aria', artist: 'Prélude Trio' }), track('2', { title: 'Prélude in C' })];
  expect(searchTracks(tracks, 'prelude').map(t => t.id)).toEqual(['2', '1']);
  expect(searchTracks(tracks, 'aria trio').map(t => t.id)).toEqual(['1']);
  expect(searchTracks(tracks, '  ')).toEqual([]);
  expect(groupBy(tracks, 'album')).toHaveLength(1);
});

test('file names give a title and artist', () => {
  expect(describeFileName('03 - Artist - My_Song.mp3')).toEqual({ artist: 'Artist', title: 'My Song' });
  expect(describeFileName('Song.flac')).toEqual({ artist: 'Unknown artist', title: 'Song' });
  expect(describeFileName('.mp3').title).toBe('Untitled');
});

test('formats', () => {
  expect([formatTime(65), formatTime(3725), formatTime(NaN)]).toEqual(['1:05', '1:02:05', '0:00']);
  expect([formatBytes(4_200_000), formatBytes(1_500_000_000)]).toEqual(['4.2 MB', '1.5 GB']);
  expect(formatRelative(0, 3 * 86_400_000)).toBe('3 days ago');
});

test('server addresses', () => {
  expect(normalizeApiUrl(' https://a.vercel.app/ ')).toBe('https://a.vercel.app');
  expect(normalizeApiUrl('')).toBe('');
  expect(normalizeApiUrl('a.vercel.app')).toBeNull();
  expect(normalizeApiUrl('https://a.vercel.app/path')).toBeNull();
});

test('moon phases', () => {
  // Known full moon: 21 January 2000, 04:40 UTC. Known new moon: 8 April 2024, 18:21 UTC.
  expect(moonPhase(new Date('2000-01-21T04:40:00Z'))).toBeCloseTo(0.5, 1);
  expect(
    Math.min(moonPhase(new Date('2024-04-08T18:21:00Z')), 1 - moonPhase(new Date('2024-04-08T18:21:00Z'))),
  ).toBeLessThan(0.04);
  expect([moonName(0.5), moonName(0.99)]).toEqual(['Full moon', 'New moon']);
  expect(moonPath(0.5, 10)).toContain('A 10.000 10');
});

test('the YouTube page only accepts a real video id', () => {
  expect(playerHtml('dQw4w9WgXcQ')).toContain("videoId:'dQw4w9WgXcQ'");
  expect(() => playerHtml("x';alert(1)//")).toThrow();
});

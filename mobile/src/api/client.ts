import type {
  ApiErrorBody,
  ApiErrorCode,
  DownloadTicket,
  HealthResponse,
  TracksResponse,
  YouTubeSearchResponse,
  YouTubeVideosResponse,
} from '@shared/api';

export type ClientErrorCode = ApiErrorCode | 'offline' | 'no_server';

export class ApiClientError extends Error {
  constructor(readonly code: ClientErrorCode, message: string, readonly retryAt: Date | null = null) {
    super(message);
  }
}

const TIMEOUT_MS = 12_000;

export function createApiClient(baseUrl: () => string, request: typeof fetch = (url, init) => fetch(url, init)) {
  async function get<T>(path: string, signal?: AbortSignal): Promise<T> {
    const base = baseUrl();
    if (!base) throw new ApiClientError('no_server', 'Add your server address in Settings to load this.');

    const controller = new AbortController();
    const abort = () => controller.abort();
    const timer = setTimeout(abort, TIMEOUT_MS);
    signal?.addEventListener('abort', abort);
    try {
      const response = await request(base + path, { signal: controller.signal });
      const body = (await response.json().catch(() => null)) as unknown;
      if (response.ok && body !== null) return body as T;
      const error = (body as ApiErrorBody | null)?.error;
      throw new ApiClientError(
        error?.code ?? 'upstream_error',
        error?.message ?? 'The server sent an unexpected answer.',
        error?.retryAt ? new Date(error.retryAt) : null,
      );
    } catch (error) {
      if (error instanceof ApiClientError || signal?.aborted) throw error;
      throw new ApiClientError('offline', "Can't reach the server. Check your connection and the server address.");
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener('abort', abort);
    }
  }

  return {
    health: () => get<HealthResponse>('/health'),
    tracks: () => get<TracksResponse>('/tracks'),
    downloadTicket: (trackId: string) => get<DownloadTicket>(`/tracks/${encodeURIComponent(trackId)}/download`),
    searchYouTube: (query: string, pageToken: string | null, signal?: AbortSignal) =>
      get<YouTubeSearchResponse>(
        `/youtube/search?q=${encodeURIComponent(query)}${
          pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : ''
        }`,
        signal,
      ),
    videos: (ids: string[]) => get<YouTubeVideosResponse>(`/youtube/videos?ids=${ids.join(',')}`),
  };
}

export type ApiClient = ReturnType<typeof createApiClient>;

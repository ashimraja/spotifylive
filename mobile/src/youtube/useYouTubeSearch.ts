import { useCallback, useEffect, useRef, useState } from 'react';
import type { YouTubeSearchResponse, YouTubeVideo } from '@shared/api';
import { ApiClientError } from '../api/client';
import { api, preferences } from '../services';
import type { YouTubeVideoRef } from '../types/media';

/** YouTube allows only 100 searches a day, so a pause in typing has to be a real one. */
const DEBOUNCE_MS = 700;
const MIN_LENGTH = 3;
const CACHE_MS = 24 * 3_600_000;

type State =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'error'; error: ApiClientError }
  | {
      status: 'ready';
      videos: YouTubeVideoRef[];
      nextPageToken: string | null;
      loadingMore: boolean;
      moreError: string | null;
    };

const toRef = (v: YouTubeVideo, fetchedAt: number): YouTubeVideoRef => ({
  kind: 'youtube',
  id: v.videoId,
  title: v.title,
  channelTitle: v.channelTitle,
  thumbnailUrl: v.thumbnailUrl,
  durationSeconds: v.durationSeconds,
  fetchedAt,
});

async function search(query: string, pageToken: string | null, signal: AbortSignal): Promise<YouTubeSearchResponse> {
  const key = pageToken ?? '';
  const cached = await preferences.cachedSearch(query, key, Date.now() - CACHE_MS);
  if (cached) return cached;
  const response = await api.searchYouTube(query, pageToken, signal);
  await preferences.cacheSearch(query, key, response, Date.now());
  return response;
}

const refs = (r: YouTubeSearchResponse) => r.items.map(v => toRef(v, Date.parse(r.fetchedAt) || Date.now()));
const asClientError = (error: unknown) =>
  error instanceof ApiClientError ? error : new ApiClientError('internal_error', 'Search failed. Try again.');

export function useYouTubeSearch(text: string, enabled: boolean) {
  const query = text.trim().replace(/\s+/g, ' ').toLowerCase();
  const active = enabled && query.length >= MIN_LENGTH;
  const [state, setState] = useState<State>({ status: 'idle' });
  const [attemptNo, setAttemptNo] = useState(0);
  const request = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!active) {
      setState({ status: 'idle' });
      return;
    }
    const controller = new AbortController();
    request.current = controller;
    setState({ status: 'loading' });
    const timer = setTimeout(async () => {
      try {
        const page = await search(query, null, controller.signal);
        if (!controller.signal.aborted) {
          setState({
            status: 'ready',
            videos: refs(page),
            nextPageToken: page.nextPageToken,
            loadingMore: false,
            moreError: null,
          });
        }
      } catch (error) {
        if (!controller.signal.aborted) setState({ status: 'error', error: asClientError(error) });
      }
    }, DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, active, attemptNo]);

  /** Costs another search from the daily quota, so it only ever runs from a button. */
  const loadMore = useCallback(async () => {
    const controller = request.current;
    if (state.status !== 'ready' || !state.nextPageToken || state.loadingMore || !controller) return;
    setState({ ...state, loadingMore: true, moreError: null });
    try {
      const page = await search(query, state.nextPageToken, controller.signal);
      if (controller.signal.aborted) return;
      const known = new Set(state.videos.map(v => v.id));
      setState({
        status: 'ready',
        videos: [...state.videos, ...refs(page).filter(v => !known.has(v.id))],
        nextPageToken: page.nextPageToken,
        loadingMore: false,
        moreError: null,
      });
    } catch (error) {
      if (!controller.signal.aborted)
        setState({ ...state, loadingMore: false, moreError: asClientError(error).message });
    }
  }, [state, query]);

  return { state, loadMore, retry: () => setAttemptNo(n => n + 1) };
}

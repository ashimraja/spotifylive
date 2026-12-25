/**
 * The HTTP contract between the Express backend and the mobile app.
 * Types only: the app imports this file with `import type`, so nothing here
 * reaches the JavaScript bundle.
 */

/** Whether the rights holder lets listeners keep an offline copy. */
export type OfflinePermission = 'allowed' | 'denied';

/** A track from the server catalog. Every entry is independently licensed audio. */
export interface CatalogTrack {
  id: string;
  title: string;
  artist: string;
  album: string;
  durationSeconds: number;
  /** Direct URL at the original audio provider. Audio never passes through this API. */
  streamUrl: string;
  mimeType: string;
  sizeBytes: number;
  /** Path on this API's own origin, for example `/artwork/chopin-op9-2.png`. */
  artworkPath: string;
  license: { name: string; url: string };
  attribution: string;
  sourcePage: string;
  offlinePermission: OfflinePermission;
}

export interface TracksResponse {
  tracks: CatalogTrack[];
  total: number;
}

/** Permission to download one track, plus where to get it. */
export interface DownloadTicket {
  trackId: string;
  url: string;
  mimeType: string;
  sizeBytes: number;
  license: { name: string; url: string };
}

/** YouTube metadata. Deliberately has no audio or stream URL. */
export interface YouTubeVideo {
  videoId: string;
  title: string;
  channelTitle: string;
  thumbnailUrl: string;
  /** Null when YouTube reports none, for example for a live stream. */
  durationSeconds: number | null;
}

export interface YouTubeSearchResponse {
  items: YouTubeVideo[];
  nextPageToken: string | null;
  fetchedAt: string;
}

export interface YouTubeVideosResponse {
  items: YouTubeVideo[];
  fetchedAt: string;
}

export interface HealthResponse {
  status: 'ok';
  youtubeConfigured: boolean;
  catalogSize: number;
}

export type ApiErrorCode =
  | 'bad_request'
  | 'not_found'
  | 'download_not_permitted'
  | 'rate_limited'
  | 'quota_exceeded'
  | 'youtube_not_configured'
  | 'upstream_error'
  | 'internal_error';

export interface ApiErrorBody {
  error: { code: ApiErrorCode; message: string; retryAt?: string };
}

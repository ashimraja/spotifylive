/**
 * Native audio and YouTube videos are separate types on purpose. Only an
 * AudioTrack can reach the audio engine or the download manager; a
 * YouTubeVideoRef carries no stream address at all.
 */

export type AudioSource =
  /** Copied from the device by the user. */
  | 'import'
  /** From the server's catalog of independently licensed audio. */
  | 'catalog'
  /** A direct audio address the user added. */
  | 'stream';

export type OfflinePermission =
  /** The user's own file; it already lives on the device. */
  | 'owned'
  /** The licence, or the user for a stream they added, allows an offline copy. */
  | 'allowed'
  /** Streaming only. */
  | 'denied';

export interface AudioTrack {
  kind: 'audio';
  id: string;
  source: AudioSource;
  title: string;
  artist: string;
  album: string;
  durationSeconds: number;
  streamUrl: string | null;
  /** Relative to the app's document folder, because iOS moves that folder on updates. */
  localPath: string | null;
  mimeType: string | null;
  sizeBytes: number;
  /** An https address, or a path on the API's origin. */
  artworkUrl: string | null;
  /** Relative to the document folder. */
  artworkPath: string | null;
  licenseName: string | null;
  licenseUrl: string | null;
  attribution: string | null;
  sourcePage: string | null;
  offlinePermission: OfflinePermission;
  addedAt: number;
}

export interface YouTubeVideoRef {
  kind: 'youtube';
  id: string;
  /** Null once YouTube's 30-day storage limit passed without a refresh. */
  title: string | null;
  channelTitle: string | null;
  thumbnailUrl: string | null;
  durationSeconds: number | null;
  fetchedAt: number;
}

export type MediaItem = AudioTrack | YouTubeVideoRef;
export type MediaKind = MediaItem['kind'];

/** Identifies either type in favorites, playlists and history. */
export type MediaKey = `${MediaKind}:${string}`;

export const mediaKey = (item: { kind: MediaKind; id: string }): MediaKey => `${item.kind}:${item.id}`;

export function parseMediaKey(key: MediaKey): { kind: MediaKind; id: string } {
  const split = key.indexOf(':');
  return { kind: key.slice(0, split) as MediaKind, id: key.slice(split + 1) };
}

export interface Playlist {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  items: MediaKey[];
}

export type DownloadStatus = 'queued' | 'downloading' | 'completed' | 'failed';

export interface DownloadRecord {
  trackId: string;
  status: DownloadStatus;
  bytesWritten: number;
  bytesTotal: number;
  path: string | null;
  error: string | null;
  updatedAt: number;
}

import { createId } from '../lib/id';
import type { AudioTrack } from '../types/media';

export interface StreamInput {
  title: string;
  artist: string;
  url: string;
  /** The user states that the rights holder allows an offline copy. */
  mayDownload: boolean;
}

const BLOCKED_HOSTS = /(^|\.)(youtube\.com|youtube-nocookie\.com|youtu\.be|googlevideo\.com|ytimg\.com)$/i;

export const isPlaylistStream = (url: string): boolean => /\.(m3u8|mpd|m3u|pls)$/i.test(url.split(/[?#]/)[0] ?? '');

/** Returns the reason an address cannot be added, or null when it can. */
export function streamUrlProblem(input: string): string | null {
  const match = /^https:\/\/([^/?#\s:@]+)(:\d+)?(\/[^\s]*)?$/i.exec(input.trim());
  if (!match) return 'Enter a full address that starts with https://';
  if (BLOCKED_HOSTS.test(match[1]!)) {
    return 'YouTube only plays in its own player. Find the video under Search instead.';
  }
  return null;
}

/** Catches the common mistake of pasting a web page instead of the audio file. */
export async function checkStream(
  url: string,
  request: typeof fetch = fetch,
): Promise<{ mimeType: string | null; sizeBytes: number }> {
  let response: Response;
  try {
    response = await request(url, { method: 'HEAD' });
  } catch {
    throw new Error("Can't reach that address.");
  }
  // Some audio servers do not answer HEAD at all; the player will find out.
  if ([400, 403, 405, 501].includes(response.status)) return { mimeType: null, sizeBytes: 0 };
  if (!response.ok) throw new Error(`That address answered with an error (${response.status}).`);
  const mimeType = response.headers.get('content-type');
  if (/^text\/html/i.test(mimeType ?? '')) throw new Error('That is a web page, not an audio file.');
  return { mimeType, sizeBytes: Number(response.headers.get('content-length')) || 0 };
}

export function createStreamTrack(
  input: StreamInput,
  info: { mimeType: string | null; sizeBytes: number },
): AudioTrack {
  const url = input.url.trim();
  return {
    kind: 'audio',
    id: createId('stream'),
    source: 'stream',
    title: input.title.trim(),
    artist: input.artist.trim() || 'Unknown artist',
    album: 'Streams',
    durationSeconds: 0,
    streamUrl: url,
    localPath: null,
    mimeType: info.mimeType,
    sizeBytes: info.sizeBytes,
    artworkUrl: null,
    artworkPath: null,
    licenseName: null,
    licenseUrl: null,
    attribution: null,
    sourcePage: null,
    // A stream manifest is only a list of segments, so saving it would save no audio.
    offlinePermission: input.mayDownload && !isPlaylistStream(url) ? 'allowed' : 'denied',
    addedAt: Date.now(),
  };
}

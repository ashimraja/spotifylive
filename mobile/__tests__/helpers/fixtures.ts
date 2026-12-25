import type { AudioTrack, YouTubeVideoRef } from '../../src/types/media';

export const track = (id: string, change: Partial<AudioTrack> = {}): AudioTrack => ({
  kind: 'audio',
  id,
  source: 'catalog',
  title: `Song ${id}`,
  artist: 'Kimiko Ishizaka',
  album: 'Variations',
  durationSeconds: 180,
  streamUrl: `https://audio.example/${id}.mp3`,
  localPath: null,
  mimeType: 'audio/mpeg',
  sizeBytes: 4_000_000,
  artworkUrl: null,
  artworkPath: null,
  licenseName: 'CC0 1.0',
  licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
  attribution: null,
  sourcePage: null,
  offlinePermission: 'allowed',
  addedAt: 1000,
  ...change,
});

export const video = (id: string, change: Partial<YouTubeVideoRef> = {}): YouTubeVideoRef => ({
  kind: 'youtube',
  id,
  title: `Video ${id}`,
  channelTitle: 'Channel',
  thumbnailUrl: 'https://i.ytimg.com/vi/x/mqdefault.jpg',
  durationSeconds: 60,
  fetchedAt: 1000,
  ...change,
});

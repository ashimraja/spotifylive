import type { AudioTrack } from '../types/media';

/**
 * Whether the app may save an offline copy. The parameter is an AudioTrack, so
 * a YouTube reference cannot be passed here at all.
 */
export function canSaveOffline(track: AudioTrack): boolean {
  return track.source !== 'import' && track.offlinePermission === 'allowed' && track.streamUrl !== null;
}

export function offlineLabel(track: AudioTrack): string {
  if (track.source === 'import') return 'Your file, already on this device';
  return track.offlinePermission === 'allowed' ? 'Can be saved offline' : 'Streaming only';
}

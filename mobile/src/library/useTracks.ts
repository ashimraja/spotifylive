import { useMemo } from 'react';
import { library } from '../services';
import { parseMediaKey, type AudioTrack, type MediaItem, type MediaKey } from '../types/media';

export function useTracks(): AudioTrack[] {
  const tracks = library.useStore(l => l.tracks);
  const ids = library.useStore(l => l.trackIds);
  return useMemo(() => ids.flatMap(id => tracks[id] ?? []), [tracks, ids]);
}

/** Looks up saved keys, leaving out anything that no longer exists. */
export function useItems(keys: MediaKey[]): MediaItem[] {
  const tracks = library.useStore(l => l.tracks);
  const videos = library.useStore(l => l.videos);
  return useMemo(
    () =>
      keys.flatMap((key): MediaItem[] => {
        const { kind, id } = parseMediaKey(key);
        const item = kind === 'audio' ? tracks[id] : videos[id];
        return item ? [item] : [];
      }),
    [keys, tracks, videos],
  );
}

export const onlyAudio = (items: MediaItem[]): AudioTrack[] => items.filter(i => i.kind === 'audio');

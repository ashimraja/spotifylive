import type { AudioTrack } from '../types/media';

const fold = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

/** Every word must appear in the title, artist or album; title matches come first. */
export function searchTracks(tracks: AudioTrack[], query: string): AudioTrack[] {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const title: AudioTrack[] = [];
  const other: AudioTrack[] = [];
  for (const track of tracks) {
    const inTitle = fold(track.title);
    const everywhere = `${inTitle} ${fold(track.artist)} ${fold(track.album)}`;
    if (words.every(w => inTitle.includes(w))) title.push(track);
    else if (words.every(w => everywhere.includes(w))) other.push(track);
  }
  return [...title, ...other];
}

export interface Group {
  name: string;
  tracks: AudioTrack[];
}

export function groupBy(tracks: AudioTrack[], field: 'album' | 'artist'): Group[] {
  const groups = new Map<string, AudioTrack[]>();
  for (const track of tracks) {
    const list = groups.get(track[field]);
    if (list) list.push(track);
    else groups.set(track[field], [track]);
  }
  return [...groups].map(([name, list]) => ({ name, tracks: list })).sort((a, b) => a.name.localeCompare(b.name));
}

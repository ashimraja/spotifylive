import { StyleSheet, View } from 'react-native';
import { useItems } from '../library/useTracks';
import type { MediaKey } from '../types/media';
import { Artwork, GeneratedCover } from './Artwork';

/** Four covers from the playlist, one when it has fewer, a drawn one when it is empty. */
export function PlaylistCover({
  id,
  items,
  size,
  radius = 14,
}: {
  id: string;
  items: MediaKey[];
  size: number;
  radius?: number;
}) {
  const audio = useItems(items).filter(i => i.kind === 'audio');
  const tiles = audio.length >= 4 ? audio.slice(0, 4) : audio.slice(0, 1);
  return (
    <View style={[s.frame, { width: size, height: size, borderRadius: radius }]}>
      {tiles.length === 0 ? (
        <GeneratedCover seed={id} size={size} />
      ) : (
        tiles.map(t => <Artwork key={t.id} track={t} size={tiles.length === 4 ? size / 2 : size} radius={0} />)
      )}
    </View>
  );
}

const s = StyleSheet.create({ frame: { flexDirection: 'row', flexWrap: 'wrap', overflow: 'hidden' } });

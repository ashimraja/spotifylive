import { memo, useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { artworkUri, library } from '../services';
import { moonPath } from '../lib/moon';
import type { AudioTrack } from '../types/media';

const INKS = [
  ['#2B3A67', '#F3D489'],
  ['#5B2A3C', '#F4B6A6'],
  ['#1F4A4A', '#BFE3D0'],
  ['#4A2F63', '#D9C2F0'],
  ['#6B3F1D', '#F6D2A2'],
  ['#24405E', '#B9D6F2'],
] as const;

/* eslint-disable no-bitwise -- FNV-1a hash */
function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}
/* eslint-enable no-bitwise */

/** A cover for music that has none: a moon over record grooves, always the same for the same seed. */
export const GeneratedCover = memo(function Cover({ seed, size }: { seed: string; size: number }) {
  const h = hash(seed);
  const [ground, ink] = INKS[h % INKS.length]!;
  const phase = 0.12 + (Math.floor(h / 256) % 76) / 100;
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100">
      <Rect width={100} height={100} fill={ground} />
      {[86, 72, 58, 44].map(r => (
        <Circle key={r} cx={50} cy={50} r={r / 1.6} stroke={ink} strokeOpacity={0.22} strokeWidth={0.8} fill="none" />
      ))}
      <Circle cx={50} cy={50} r={20} fill={ink} fillOpacity={0.16} />
      <Path d={moonPath(phase, 20)} fill={ink} transform="translate(30 30)" />
    </Svg>
  );
});

export function Artwork({ track, size, radius = 10 }: { track: AudioTrack; size: number; radius?: number }) {
  const uri = artworkUri(track);
  const attempt = `${library.useStore(s => s.catalogLoads)} ${uri}`;
  const [failed, setFailed] = useState<string | null>(null);
  return (
    <View style={[s.frame, { width: size, height: size, borderRadius: radius }]}>
      {uri && failed !== attempt ? (
        <Image
          source={{ uri }}
          onError={() => setFailed(attempt)}
          style={{ width: size, height: size }}
          accessibilityIgnoresInvertColors
        />
      ) : (
        <GeneratedCover
          seed={track.album === 'Imported' || track.album === 'Streams' ? track.id : track.album}
          size={size}
        />
      )}
    </View>
  );
}

const s = StyleSheet.create({ frame: { overflow: 'hidden' } });

import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { openNowPlaying } from '../navigation/navigation';
import { library, player } from '../services';
import { useTheme } from '../theme/theme';
import { Artwork } from './Artwork';
import { Pause, Play, SkipForward } from './icons';
import { IconButton, Text } from './ui';

function ProgressLine() {
  const theme = useTheme();
  const fraction = player.useProgress(p => (p.duration > 0 ? Math.min(1, p.position / p.duration) : 0));
  return (
    <View style={[s.line, { backgroundColor: theme.line }]}>
      <View style={[s.lineFill, { width: `${fraction * 100}%`, backgroundColor: theme.accent }]} />
    </View>
  );
}

export function MiniPlayer() {
  const theme = useTheme();
  const currentId = player.useStore(p => p.queue.currentId);
  const status = player.useStore(p => p.status);
  const track = library.useStore(l => (currentId ? l.tracks[currentId] : undefined));
  if (!track) return null;
  return (
    <View style={[s.wrap, { backgroundColor: theme.raised }]}>
      <View style={s.row}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Now playing: ${track.title} by ${track.artist}. Open player`}
          onPress={openNowPlaying}
          style={s.main}
        >
          <Artwork track={track} size={44} radius={8} />
          <View style={s.text}>
            <Text variant="label" numberOfLines={1}>
              {track.title}
            </Text>
            <Text variant="caption" tone="muted" numberOfLines={1}>
              {track.artist}
            </Text>
          </View>
        </Pressable>
        {status === 'loading' ? (
          <View style={s.spinner}>
            <ActivityIndicator color={theme.text} />
          </View>
        ) : (
          <IconButton
            icon={status === 'playing' ? Pause : Play}
            filled
            label={status === 'playing' ? 'Pause' : 'Play'}
            onPress={player.toggle}
          />
        )}
        <IconButton icon={SkipForward} filled label="Next song" onPress={player.next} />
      </View>
      <ProgressLine />
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { marginHorizontal: 8, marginBottom: 6, borderRadius: 14, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', paddingRight: 4 },
  main: { flex: 1, flexDirection: 'row', alignItems: 'center', padding: 8 },
  text: { flex: 1, marginLeft: 12 },
  spinner: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  line: { height: 2 },
  lineFill: { height: 2 },
});

import { useMemo, useRef, useState } from 'react';
import { PanResponder, StyleSheet, View } from 'react-native';
import { formatTime } from '../lib/format';
import { player } from '../services';
import { useTheme } from '../theme/theme';
import { Moon } from './Moon';
import { Text } from './ui';

const THUMB = 22;

/** The thumb is a moon that waxes from new to full as the song plays. */
export function SeekBar() {
  const theme = useTheme();
  const { position, duration } = player.useProgress();
  const [dragged, setDragged] = useState<number | null>(null);
  const [width, setWidth] = useState(0);
  // The responder is created once, so it reads the latest numbers from here.
  const live = useRef({ width: 0, duration: 0, startX: 0 });
  live.current.width = width;
  live.current.duration = duration;

  const responder = useMemo(() => {
    const at = (x: number) => Math.min(1, Math.max(0, (x - THUMB / 2) / Math.max(1, live.current.width - THUMB)));
    return PanResponder.create({
      onStartShouldSetPanResponder: () => live.current.duration > 0,
      onMoveShouldSetPanResponder: () => live.current.duration > 0,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: e => {
        live.current.startX = e.nativeEvent.locationX;
        setDragged(at(live.current.startX));
      },
      onPanResponderMove: (_, g) => setDragged(at(live.current.startX + g.dx)),
      onPanResponderRelease: (_, g) => {
        player.seek(at(live.current.startX + g.dx) * live.current.duration);
        setDragged(null);
      },
      onPanResponderTerminate: () => setDragged(null),
    });
  }, []);

  const fraction = dragged ?? (duration > 0 ? Math.min(1, position / duration) : 0);
  const shown = dragged === null ? position : dragged * duration;
  const x = fraction * Math.max(0, width - THUMB);

  return (
    <View>
      <View
        {...responder.panHandlers}
        testID="seek-bar"
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel="Position in song"
        accessibilityValue={{ text: `${formatTime(shown)} of ${formatTime(duration)}` }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={e => {
          const step = e.nativeEvent.actionName === 'increment' ? 10 : -10;
          player.seek(Math.min(duration, Math.max(0, position + step)));
        }}
        onLayout={e => setWidth(e.nativeEvent.layout.width)}
        style={s.touch}
      >
        {/* Children ignore touches so that locationX is always measured from the bar itself. */}
        <View pointerEvents="none" style={[s.track, { backgroundColor: theme.line }]}>
          <View style={[s.fill, { width: x + THUMB / 2, backgroundColor: theme.accent }]} />
        </View>
        <View pointerEvents="none" style={[s.thumb, { left: x }]}>
          <Moon phase={fraction / 2} size={THUMB} lit={theme.accent} shade={theme.raised} outlined />
        </View>
      </View>
      <View style={s.times}>
        <Text variant="caption" tone="muted" style={s.digits}>
          {formatTime(shown)}
        </Text>
        <Text variant="caption" tone="muted" style={s.digits}>
          {duration > 0 ? formatTime(duration) : '--:--'}
        </Text>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  touch: { height: 44, justifyContent: 'center' },
  track: { height: 4, borderRadius: 2, overflow: 'hidden' },
  fill: { height: 4 },
  thumb: { position: 'absolute', width: THUMB, height: THUMB },
  times: { flexDirection: 'row', justifyContent: 'space-between', marginTop: -4 },
  digits: { fontVariant: ['tabular-nums'] },
});

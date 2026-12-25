import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { FlatList, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowDown, ArrowUp, ListMusic, X } from '../components/icons';
import { TrackRow } from '../components/MediaRow';
import { ScreenHeader } from '../components/ScreenHeader';
import { Button, IconButton, Notice, Text } from '../components/ui';
import type { RootParams } from '../navigation/navigation';
import { library, player } from '../services';
import { GUTTER, useTheme } from '../theme/theme';

export function QueueScreen(_: NativeStackScreenProps<RootParams, 'Queue'>) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const queue = player.useStore(p => p.queue);
  const tracks = library.useStore(l => l.tracks);
  const at = queue.currentId ? queue.order.indexOf(queue.currentId) : -1;
  const current = queue.currentId ? tracks[queue.currentId] : undefined;
  const upcoming = queue.order.slice(at + 1).flatMap(id => tracks[id] ?? []);

  return (
    <View style={[s.screen, { backgroundColor: theme.bg }]}>
      <ScreenHeader title="Queue">
        {upcoming.length > 0 && (
          <Button kind="secondary" label="Clear" onPress={player.clearUpcoming} style={s.clear} />
        )}
      </ScreenHeader>
      <FlatList
        data={upcoming}
        keyExtractor={t => t.id}
        contentContainerStyle={{ paddingBottom: insets.bottom + 16 }}
        ListHeaderComponent={
          current && (
            <View>
              <Text variant="heading" style={s.heading}>
                Now playing
              </Text>
              <TrackRow track={current} onPress={() => player.toggle()} trailing={<View />} />
              {upcoming.length > 0 && (
                <Text variant="heading" style={s.heading}>
                  Up next
                </Text>
              )}
            </View>
          )
        }
        ListEmptyComponent={
          <Notice
            icon={ListMusic}
            title="Nothing up next"
            message="Use Add to queue in a song's menu to line up more."
          />
        }
        renderItem={({ item, index }) => (
          <TrackRow
            track={item}
            onPress={() => player.jumpTo(item.id)}
            trailing={
              <View style={s.actions}>
                <IconButton
                  icon={ArrowUp}
                  size={18}
                  tone="muted"
                  disabled={index === 0}
                  label={`Move ${item.title} up`}
                  onPress={() => player.moveInQueue(item.id, -1)}
                />
                <IconButton
                  icon={ArrowDown}
                  size={18}
                  tone="muted"
                  disabled={index === upcoming.length - 1}
                  label={`Move ${item.title} down`}
                  onPress={() => player.moveInQueue(item.id, 1)}
                />
                <IconButton
                  icon={X}
                  size={18}
                  tone="muted"
                  label={`Remove ${item.title} from queue`}
                  onPress={() => player.removeFromQueue(item.id)}
                />
              </View>
            }
          />
        )}
      />
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1 },
  heading: { paddingHorizontal: GUTTER, paddingTop: 14, paddingBottom: 6 },
  actions: { flexDirection: 'row' },
  clear: { minHeight: 40, marginRight: 8 },
});

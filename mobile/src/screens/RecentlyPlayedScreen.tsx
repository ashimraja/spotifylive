import { useMemo } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import { attempt, playFrom } from '../actions';
import { History, Trash } from '../components/icons';
import { MediaRow } from '../components/MediaRow';
import { ScreenHeader } from '../components/ScreenHeader';
import { IconButton, Notice } from '../components/ui';
import { formatRelative } from '../lib/format';
import { onlyAudio, useItems } from '../library/useTracks';
import { library } from '../services';
import { openSheet, showToast } from '../state/uiStore';
import { useTheme } from '../theme/theme';
import { mediaKey } from '../types/media';

export function confirmClearHistory(): void {
  openSheet({
    type: 'confirm',
    title: 'Clear your history?',
    action: 'Clear history',
    message: 'This empties Recently played. Your songs, favorites and playlists stay.',
    onConfirm: () =>
      attempt(async () => {
        await library.clearHistory();
        showToast('History cleared');
      }),
  });
}

export function RecentlyPlayedScreen() {
  const theme = useTheme();
  const history = library.useStore(l => l.history);
  const keys = useMemo(() => history.map(h => h.key), [history]);
  const times = useMemo(() => new Map(history.map(h => [h.key, h.playedAt])), [history]);
  const items = useItems(keys);
  return (
    <View style={[s.screen, { backgroundColor: theme.bg }]}>
      <ScreenHeader title="Recently played">
        {items.length > 0 && <IconButton icon={Trash} size={20} label="Clear history" onPress={confirmClearHistory} />}
      </ScreenHeader>
      <FlatList
        data={items}
        keyExtractor={mediaKey}
        ListEmptyComponent={
          <Notice icon={History} title="No history yet" message="Songs and videos you play show up here." />
        }
        renderItem={({ item }) => {
          const when = formatRelative(times.get(mediaKey(item)) ?? 0);
          const who = item.kind === 'audio' ? item.artist : item.channelTitle;
          return (
            <MediaRow
              item={item}
              detail={who ? `${who} · ${when}` : when}
              onPlay={t => playFrom(onlyAudio(items), t)}
            />
          );
        }}
      />
    </View>
  );
}

const s = StyleSheet.create({ screen: { flex: 1 } });

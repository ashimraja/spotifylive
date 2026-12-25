import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';
import { playFrom } from '../actions';
import { Artwork } from '../components/Artwork';
import { ChevronRight, CircleAlert, ListMusic, Plus } from '../components/icons';
import { TrackRow } from '../components/MediaRow';
import { ScreenHeader } from '../components/ScreenHeader';
import { IconButton, Notice, Segments, SkeletonRows, Text } from '../components/ui';
import { plural } from '../lib/format';
import { groupBy } from '../library/search';
import { useTracks } from '../library/useTracks';
import type { TabStackParams } from '../navigation/navigation';
import { library } from '../services';
import { openSheet } from '../state/uiStore';
import { GUTTER, useTheme } from '../theme/theme';

const VIEWS = [
  { value: 'songs', label: 'Songs' },
  { value: 'album', label: 'Albums' },
  { value: 'artist', label: 'Artists' },
  { value: 'mine', label: 'Added' },
] as const;

export function LibraryScreen({ navigation }: NativeStackScreenProps<TabStackParams, 'Library'>) {
  const theme = useTheme();
  const [view, setView] = useState<(typeof VIEWS)[number]['value']>('songs');
  const all = useTracks();
  const catalog = library.useStore(l => l.catalog);
  const songs = useMemo(() => (view === 'mine' ? all.filter(t => t.source !== 'catalog') : all), [all, view]);
  const groups = useMemo(() => (view === 'album' || view === 'artist' ? groupBy(all, view) : []), [all, view]);
  const add = () => openSheet({ type: 'addMusic' });

  const empty =
    view === 'mine' ? (
      <Notice
        icon={ListMusic}
        title="Add your own music"
        action={{ label: 'Add music', onPress: add }}
        message="Import audio files from this device, or add a direct link to audio you may play."
      />
    ) : catalog.status === 'error' ? (
      <Notice
        icon={CircleAlert}
        title="Couldn't load the catalog"
        message={catalog.error ?? ''}
        action={{ label: 'Try again', onPress: library.refreshCatalog }}
      />
    ) : (
      <SkeletonRows />
    );

  return (
    <View style={[s.screen, { backgroundColor: theme.bg }]}>
      <ScreenHeader root title="Library">
        <IconButton icon={Plus} size={26} label="Add music" onPress={add} />
      </ScreenHeader>
      <View style={s.segments}>
        <Segments options={VIEWS} value={view} onChange={setView} />
      </View>
      {view === 'album' || view === 'artist' ? (
        <FlatList
          key={view}
          data={groups}
          keyExtractor={g => g.name}
          ListEmptyComponent={empty}
          renderItem={({ item }) => (
            <Pressable
              accessibilityRole="button"
              onPress={() => navigation.navigate('Collection', { type: view, name: item.name })}
              style={({ pressed }) => [s.group, pressed && { backgroundColor: theme.surface }]}
            >
              <Artwork track={item.tracks[0]!} size={60} radius={view === 'artist' ? 30 : 12} />
              <View style={s.flex}>
                <Text variant="item" numberOfLines={1}>
                  {item.name}
                </Text>
                <Text variant="caption" tone="muted" numberOfLines={1}>
                  {view === 'album' ? `${item.tracks[0]!.artist} · ` : ''}
                  {plural(item.tracks.length, 'song')}
                </Text>
              </View>
              <ChevronRight size={20} color={theme.muted} />
            </Pressable>
          )}
        />
      ) : (
        <FlatList
          key="songs"
          data={songs}
          keyExtractor={t => t.id}
          ListEmptyComponent={empty}
          initialNumToRender={14}
          refreshing={catalog.status === 'loading' && all.length > 0}
          onRefresh={library.refreshCatalog}
          renderItem={({ item }) => (
            <TrackRow track={item} detail={`${item.artist} · ${item.album}`} onPress={() => playFrom(songs, item)} />
          )}
        />
      )}
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1 },
  flex: { flex: 1 },
  segments: { paddingHorizontal: GUTTER, paddingBottom: 8 },
  group: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: GUTTER, paddingVertical: 9 },
});

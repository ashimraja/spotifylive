import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useMemo } from 'react';
import { FlatList, Image, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { playFrom } from '../actions';
import { Artwork } from '../components/Artwork';
import { CircleAlert, Clapperboard, Download, Heart, History, Settings, type LucideIcon } from '../components/icons';
import { TrackRow } from '../components/MediaRow';
import { Moon } from '../components/Moon';
import { Button, IconButton, Notice, SkeletonRows, Text } from '../components/ui';
import { plural } from '../lib/format';
import { moonName, moonPhase } from '../lib/moon';
import { groupBy } from '../library/search';
import { useItems, useTracks } from '../library/useTracks';
import { openVideo, type TabStackParams } from '../navigation/navigation';
import { library, player, useDownloads } from '../services';
import { GUTTER, useTheme } from '../theme/theme';

const greeting = (hour: number) =>
  hour < 5 ? 'Still up' : hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';

const Section = ({ title }: { title: string }) => (
  <Text variant="title" accessibilityRole="header" style={s.section}>
    {title}
  </Text>
);

export function HomeScreen({ navigation }: NativeStackScreenProps<TabStackParams, 'Home'>) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const tracks = useTracks();
  const catalog = library.useStore(l => l.catalog);
  const history = library.useStore(l => l.history);
  const favorites = library.useStore(l => l.favorites.length);
  const saved = useDownloads(d => Object.values(d.records).filter(r => r.status === 'completed').length);
  const recentKeys = useMemo(() => history.slice(0, 10).map(h => h.key), [history]);
  const recent = useItems(recentKeys);
  const albums = useMemo(() => groupBy(tracks, 'album'), [tracks]);
  const newest = tracks.slice(0, 6);
  const now = new Date();
  const phase = moonPhase(now);

  const tile = (icon: LucideIcon, label: string, detail: string, onPress: () => void) => {
    const Icon = icon;
    return (
      <Pressable
        accessibilityRole="button"
        onPress={onPress}
        style={({ pressed }) => [s.tile, { backgroundColor: pressed ? theme.raised : theme.surface }]}
      >
        <Icon size={20} color={theme.accent} />
        <View>
          <Text variant="label" numberOfLines={1}>
            {label}
          </Text>
          <Text variant="caption" tone="muted" numberOfLines={1}>
            {detail}
          </Text>
        </View>
      </Pressable>
    );
  };

  return (
    <ScrollView
      style={{ backgroundColor: theme.bg }}
      contentContainerStyle={[s.content, { paddingTop: insets.top + 10 }]}
      refreshControl={
        <RefreshControl
          refreshing={catalog.status === 'loading' && tracks.length > 0}
          onRefresh={library.refreshCatalog}
          tintColor={theme.accent}
          colors={[theme.accent]}
          progressBackgroundColor={theme.raised}
          progressViewOffset={insets.top}
        />
      }
    >
      <View style={s.top}>
        <View style={s.flex}>
          <Text variant="display" accessibilityRole="header">
            {greeting(now.getHours())}
          </Text>
          <Text tone="muted">{moonName(phase)} tonight</Text>
        </View>
        <Moon
          phase={phase}
          size={46}
          lit={theme.dark ? theme.accent : '#FFFFFF'}
          shade={theme.dark ? theme.raised : theme.accent}
        />
        <IconButton icon={Settings} label="Settings" onPress={() => navigation.navigate('Settings')} />
      </View>

      <View style={s.tiles}>
        {tile(Heart, 'Favorites', plural(favorites, 'item'), () =>
          navigation.navigate('Collection', { type: 'favorites' }),
        )}
        {tile(Download, 'Downloads', plural(saved, 'song'), () => navigation.navigate('Downloads'))}
        {tile(History, 'Recent', 'Your history', () => navigation.navigate('RecentlyPlayed'))}
      </View>

      {tracks.length > 0 && (
        <Button
          label="Play everything, shuffled"
          style={s.shuffle}
          onPress={() =>
            player.playTracks(
              tracks.map(t => t.id),
              undefined,
              { shuffle: true },
            )
          }
        />
      )}

      {recent.length > 0 && (
        <>
          <Section title="Back to it" />
          <FlatList
            horizontal
            data={recent}
            keyExtractor={i => i.kind + i.id}
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={s.shelf}
            renderItem={({ item }) => (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={
                  item.kind === 'audio'
                    ? `Play ${item.title} by ${item.artist}`
                    : `Watch ${item.title ?? 'YouTube video'}`
                }
                onPress={() => (item.kind === 'audio' ? player.playTracks([item.id]) : openVideo(item))}
                style={({ pressed }) => [s.recent, pressed && s.pressed]}
              >
                {item.kind === 'audio' ? (
                  <Artwork track={item} size={104} radius={14} />
                ) : (
                  <View style={[s.videoCard, { backgroundColor: theme.surface }]}>
                    {item.thumbnailUrl ? (
                      <Image source={{ uri: item.thumbnailUrl }} style={s.videoThumbnail} resizeMode="contain" />
                    ) : (
                      <Clapperboard size={30} color={theme.muted} />
                    )}
                  </View>
                )}
                <Text variant="label" numberOfLines={2} style={s.cardTitle}>
                  {item.title ?? 'YouTube video'}
                </Text>
                {item.kind !== 'audio' && <Text variant="caption">YouTube</Text>}
              </Pressable>
            )}
          />
        </>
      )}

      {albums.length > 0 && (
        <>
          <Section title="Albums" />
          <FlatList
            horizontal
            data={albums}
            keyExtractor={a => a.name}
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={s.shelf}
            renderItem={({ item }) => (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Open album ${item.name}`}
                onPress={() => navigation.navigate('Collection', { type: 'album', name: item.name })}
                style={({ pressed }) => [s.album, pressed && s.pressed]}
              >
                <Artwork track={item.tracks[0]!} size={164} radius={18} />
                <Text variant="item" numberOfLines={1} style={s.cardTitle}>
                  {item.name}
                </Text>
                <Text variant="caption" tone="muted" numberOfLines={1}>
                  {item.tracks[0]!.artist}
                </Text>
              </Pressable>
            )}
          />
          <Section title="New in your library" />
          {newest.map(t => (
            <TrackRow key={t.id} track={t} onPress={() => playFrom(tracks, t)} />
          ))}
        </>
      )}

      {tracks.length === 0 &&
        (catalog.status === 'error' ? (
          <Notice
            icon={CircleAlert}
            title="No music yet"
            message={catalog.error ?? ''}
            action={{ label: 'Try again', onPress: library.refreshCatalog }}
          >
            <Button
              kind="secondary"
              label="Import your own files"
              onPress={() => navigation.getParent()?.navigate('LibraryTab')}
            />
          </Notice>
        ) : (
          <SkeletonRows />
        ))}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  flex: { flex: 1 },
  content: { paddingBottom: 24 },
  top: { flexDirection: 'row', alignItems: 'center', paddingLeft: GUTTER, paddingRight: 8, gap: 6 },
  tiles: { flexDirection: 'row', gap: 10, paddingHorizontal: GUTTER, marginTop: 20 },
  tile: { flex: 1, borderRadius: 16, padding: 14, gap: 14 },
  shuffle: { marginHorizontal: GUTTER, marginTop: 14 },
  section: { paddingHorizontal: GUTTER, marginTop: 30, marginBottom: 12 },
  shelf: { paddingHorizontal: GUTTER, gap: 14 },
  recent: { width: 104 },
  album: { width: 164 },
  videoCard: {
    width: 104,
    height: 104,
    borderRadius: 14,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  videoThumbnail: { width: 104, height: 104 },
  cardTitle: { marginTop: 8 },
  pressed: { opacity: 0.7 },
});

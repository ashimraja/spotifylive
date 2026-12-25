import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useMemo, type ReactNode } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import { confirmDeletePlaylist, playFrom, promptRenamePlaylist, saveOffline } from '../actions';
import { Artwork, GeneratedCover } from '../components/Artwork';
import { Download, Heart, ListMusic, Pencil, Play, Shuffle, Trash } from '../components/icons';
import { MediaRow } from '../components/MediaRow';
import { PlaylistCover } from '../components/PlaylistCover';
import { ScreenHeader } from '../components/ScreenHeader';
import { Button, IconButton, Notice, Text } from '../components/ui';
import { canSaveOffline } from '../downloads/permission';
import { plural } from '../lib/format';
import { onlyAudio, useItems, useTracks } from '../library/useTracks';
import type { TabStackParams } from '../navigation/navigation';
import { library, player, useDownloads } from '../services';
import { showToast } from '../state/uiStore';
import { GUTTER, useTheme } from '../theme/theme';
import type { MediaItem } from '../types/media';

function ItemList(props: {
  title: string;
  subtitle: string;
  cover: ReactNode;
  items: MediaItem[];
  empty: { title: string; message: string };
  playlistId?: string;
  headerActions?: ReactNode;
}) {
  const theme = useTheme();
  const songs = useMemo(() => onlyAudio(props.items), [props.items]);
  const records = useDownloads(d => d.records);
  const unsaved = songs.filter(t => canSaveOffline(t) && (!records[t.id] || records[t.id]!.status === 'failed'));
  const videos = props.items.length - songs.length;
  return (
    <View style={[s.screen, { backgroundColor: theme.bg }]}>
      <ScreenHeader title="">{props.headerActions}</ScreenHeader>
      <FlatList
        data={props.items}
        keyExtractor={i => i.kind + i.id}
        renderItem={({ item }) => (
          <MediaRow item={item} playlistId={props.playlistId} onPlay={t => playFrom(songs, t)} />
        )}
        ListHeaderComponent={
          <View style={s.head}>
            {props.cover}
            <Text variant="display" accessibilityRole="header" style={s.center} numberOfLines={3}>
              {props.title}
            </Text>
            <Text tone="muted" style={s.center}>
              {props.subtitle}
            </Text>
            {songs.length > 0 && (
              <View style={s.buttons}>
                <Button
                  icon={Play}
                  label="Play"
                  style={s.flex}
                  onPress={() =>
                    player.playTracks(
                      songs.map(t => t.id),
                      songs[0]!.id,
                      { shuffle: false },
                    )
                  }
                />
                <Button
                  kind="secondary"
                  icon={Shuffle}
                  label="Shuffle"
                  style={s.flex}
                  onPress={() =>
                    player.playTracks(
                      songs.map(t => t.id),
                      undefined,
                      { shuffle: true },
                    )
                  }
                />
                {unsaved.length > 0 && (
                  <IconButton
                    icon={Download}
                    label={`Save ${plural(unsaved.length, 'song')} offline`}
                    onPress={() => {
                      unsaved.forEach(saveOffline);
                      showToast(`Saving ${plural(unsaved.length, 'song')} offline`);
                    }}
                  />
                )}
              </View>
            )}
            {videos > 0 && songs.length > 0 && (
              <Text variant="caption" tone="muted" style={s.center}>
                Play covers the songs. Open a video to watch it.
              </Text>
            )}
          </View>
        }
        ListEmptyComponent={<Notice icon={ListMusic} {...props.empty} />}
      />
    </View>
  );
}

const COVER = 196;

export function PlaylistScreen({ route, navigation }: NativeStackScreenProps<TabStackParams, 'Playlist'>) {
  const playlist = library.useStore(l => l.playlists.find(p => p.id === route.params.id));
  const items = useItems(playlist?.items ?? NONE);
  if (!playlist) {
    return (
      <ItemList
        title="Playlist"
        subtitle=""
        cover={null}
        items={[]}
        empty={{ title: 'Playlist not found', message: 'It may have been deleted.' }}
      />
    );
  }
  return (
    <ItemList
      title={playlist.name}
      subtitle={plural(items.length, 'item')}
      items={items}
      playlistId={playlist.id}
      cover={<PlaylistCover id={playlist.id} items={playlist.items} size={COVER} radius={22} />}
      empty={{
        title: 'Nothing here yet',
        message: 'Open the menu beside any song or video and choose Add to playlist.',
      }}
      headerActions={
        <>
          <IconButton icon={Pencil} size={20} label="Rename playlist" onPress={() => promptRenamePlaylist(playlist)} />
          <IconButton
            icon={Trash}
            size={20}
            label="Delete playlist"
            onPress={() => confirmDeletePlaylist(playlist, navigation.goBack)}
          />
        </>
      }
    />
  );
}
const NONE: [] = [];

export function CollectionScreen({ route }: NativeStackScreenProps<TabStackParams, 'Collection'>) {
  const theme = useTheme();
  const collection = route.params;
  const tracks = useTracks();
  const favoriteKeys = library.useStore(l => l.favorites);
  const favorites = useItems(favoriteKeys);
  const matching = useMemo(
    // Catalog rows are stored newest first, which already is album order.
    () => (collection.type === 'favorites' ? [] : tracks.filter(t => t[collection.type] === collection.name)),
    [tracks, collection],
  );

  if (collection.type === 'favorites') {
    return (
      <ItemList
        title="Favorites"
        subtitle={plural(favorites.length, 'item')}
        items={favorites}
        cover={
          <View style={[s.heart, { backgroundColor: theme.accent }]}>
            <Heart size={72} color={theme.onAccent} fill={theme.onAccent} />
          </View>
        }
        empty={{ title: 'No favorites yet', message: 'Tap the heart on a song or video to keep it here.' }}
      />
    );
  }
  const first = matching[0];
  return (
    <ItemList
      title={collection.name}
      items={matching}
      subtitle={`${collection.type === 'album' && first ? `${first.artist} · ` : ''}${plural(matching.length, 'song')}`}
      cover={
        first ? (
          <Artwork track={first} size={COVER} radius={collection.type === 'artist' ? COVER / 2 : 22} />
        ) : (
          <GeneratedCover seed={collection.name} size={COVER} />
        )
      }
      empty={{ title: 'Nothing here', message: 'These songs are no longer in your library.' }}
    />
  );
}

const s = StyleSheet.create({
  screen: { flex: 1 },
  flex: { flex: 1 },
  head: { alignItems: 'center', paddingHorizontal: GUTTER, paddingBottom: 14, gap: 6 },
  center: { textAlign: 'center' },
  buttons: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 14, alignSelf: 'stretch' },
  heart: { width: COVER, height: COVER, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
});

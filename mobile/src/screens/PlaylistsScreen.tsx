import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';
import { confirmDeletePlaylist, promptNewPlaylist, promptRenamePlaylist } from '../actions';
import { Heart, ListMusic, Pencil, Plus, Trash } from '../components/icons';
import { PlaylistCover } from '../components/PlaylistCover';
import { ScreenHeader } from '../components/ScreenHeader';
import { IconButton, Notice, Text } from '../components/ui';
import { plural } from '../lib/format';
import type { TabStackParams } from '../navigation/navigation';
import { library } from '../services';
import { GUTTER, useTheme } from '../theme/theme';

export function PlaylistsScreen({ navigation }: NativeStackScreenProps<TabStackParams, 'Playlists'>) {
  const theme = useTheme();
  const playlists = library.useStore(l => l.playlists);
  const favorites = library.useStore(l => l.favorites.length);
  const main = ({ pressed }: { pressed: boolean }) => [s.main, pressed && s.pressed];
  return (
    <View style={[s.screen, { backgroundColor: theme.bg }]}>
      <ScreenHeader root title="Playlists">
        <IconButton icon={Plus} size={26} label="New playlist" onPress={() => promptNewPlaylist()} />
      </ScreenHeader>
      <FlatList
        data={playlists}
        keyExtractor={p => p.id}
        ListHeaderComponent={
          <Pressable
            accessibilityRole="button"
            style={main}
            onPress={() => navigation.navigate('Collection', { type: 'favorites' })}
          >
            <View style={[s.favorites, { backgroundColor: theme.accent }]}>
              <Heart size={26} color={theme.onAccent} fill={theme.onAccent} />
            </View>
            <View style={s.flex}>
              <Text variant="item">Favorites</Text>
              <Text variant="caption" tone="muted">
                {plural(favorites, 'item')}
              </Text>
            </View>
          </Pressable>
        }
        ListEmptyComponent={
          <Notice
            icon={ListMusic}
            title="No playlists yet"
            message="Make one, then add songs and videos from their menus."
            action={{ label: 'New playlist', onPress: () => promptNewPlaylist() }}
          />
        }
        renderItem={({ item }) => (
          <View style={s.row}>
            <Pressable
              accessibilityRole="button"
              style={main}
              onPress={() => navigation.navigate('Playlist', { id: item.id })}
            >
              <PlaylistCover id={item.id} items={item.items} size={64} />
              <View style={s.flex}>
                <Text variant="item" numberOfLines={1}>
                  {item.name}
                </Text>
                <Text variant="caption" tone="muted">
                  {plural(item.items.length, 'item')}
                </Text>
              </View>
            </Pressable>
            <IconButton
              icon={Pencil}
              size={18}
              tone="muted"
              label={`Rename ${item.name}`}
              onPress={() => promptRenamePlaylist(item)}
            />
            <IconButton
              icon={Trash}
              size={18}
              tone="muted"
              label={`Delete ${item.name}`}
              onPress={() => confirmDeletePlaylist(item, () => {})}
            />
          </View>
        )}
      />
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1 },
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', paddingRight: 8 },
  main: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 14, paddingLeft: GUTTER, paddingVertical: 9 },
  pressed: { opacity: 0.6 },
  favorites: { width: 64, height: 64, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
});

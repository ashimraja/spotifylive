import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { ActivityIndicator, Image, Pressable, StatusBar, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { attempt, saveOffline, toggleFavorite } from '../actions';
import { Artwork } from '../components/Artwork';
import {
  ChevronDown,
  CircleCheck,
  Download,
  Heart,
  ListMusic,
  ListPlus,
  More,
  Pause,
  Play,
  Repeat,
  RepeatOne,
  Shuffle,
  SkipBack,
  SkipForward,
} from '../components/icons';
import { SeekBar } from '../components/SeekBar';
import { IconButton, Notice, Text } from '../components/ui';
import { canSaveOffline } from '../downloads/permission';
import type { RootParams } from '../navigation/navigation';
import { artworkUri, downloads, library, player, useDownloads } from '../services';
import { openSheet, showToast } from '../state/uiStore';
import { darkTheme, ThemeProvider, useTheme } from '../theme/theme';
import type { AudioTrack } from '../types/media';

type Props = NativeStackScreenProps<RootParams, 'NowPlaying'>;

/** Always dark: it sits on the blurred artwork whichever theme is chosen. */
export function NowPlayingScreen(props: Props) {
  return (
    <ThemeProvider theme={darkTheme}>
      <StatusBar barStyle="light-content" />
      <NowPlaying {...props} />
    </ThemeProvider>
  );
}

function OfflineButton({ track }: { track: AudioTrack }) {
  const theme = useTheme();
  const record = useDownloads(d => d.records[track.id]);
  if (track.source === 'import' || record?.status === 'completed') {
    return (
      <IconButton
        icon={CircleCheck}
        tone="accent"
        label="Available offline"
        onPress={() => showToast(track.source === 'import' ? 'This is your own file on this device' : 'Saved offline')}
      />
    );
  }
  if (record?.status === 'downloading' || record?.status === 'queued') {
    const percent = record.bytesTotal > 0 ? Math.round((record.bytesWritten / record.bytesTotal) * 100) : 0;
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Downloading, ${percent} percent. Cancel download`}
        onPress={() => attempt(() => downloads.remove(track.id))}
        style={s.percent}
      >
        <Text variant="caption" style={{ color: theme.accent }}>
          {percent}%
        </Text>
      </Pressable>
    );
  }
  return (
    <IconButton
      icon={Download}
      label="Save offline"
      disabled={!canSaveOffline(track)}
      onPress={() => saveOffline(track)}
    />
  );
}

function NowPlaying({ navigation }: Props) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const { queue, status, repeat } = player.useStore();
  const track = library.useStore(l => (queue.currentId ? l.tracks[queue.currentId] : undefined));
  const liked = library.useStore(l => (queue.currentId ? l.favoriteSet.has(`audio:${queue.currentId}`) : false));

  if (!track) {
    return (
      <View style={[s.screen, { backgroundColor: theme.bg, paddingTop: insets.top }]}>
        <IconButton icon={ChevronDown} size={28} label="Close player" onPress={navigation.goBack} />
        <Notice icon={ListMusic} title="Nothing is playing" message="Choose a song to start." />
      </View>
    );
  }

  const cover = Math.min(window.width - 56, window.height * 0.42, 460);
  const art = artworkUri(track);
  const repeatLabel =
    repeat === 'off' ? 'Repeat is off' : repeat === 'all' ? 'Repeating the queue' : 'Repeating this song';
  return (
    <View style={[s.screen, { backgroundColor: theme.bg }]}>
      {art && (
        <Image source={{ uri: art }} blurRadius={40} style={[StyleSheet.absoluteFill, s.backdrop]} accessible={false} />
      )}
      <View style={[StyleSheet.absoluteFill, s.shade]} />
      <View style={[s.content, { paddingTop: insets.top + 4, paddingBottom: insets.bottom + 12 }]}>
        <View style={s.bar}>
          <IconButton icon={ChevronDown} size={28} label="Close player" onPress={navigation.goBack} />
          <Text variant="label" numberOfLines={1} style={s.album}>
            {track.album}
          </Text>
          <IconButton icon={More} label="More options" onPress={() => openSheet({ type: 'item', item: track })} />
        </View>

        <View style={s.stage}>
          <Artwork track={track} size={cover} radius={24} />
        </View>

        <View style={s.titles}>
          <View style={s.flex}>
            <Text variant="title" numberOfLines={2}>
              {track.title}
            </Text>
            <Text tone="muted" numberOfLines={1}>
              {track.artist}
            </Text>
          </View>
          <IconButton
            icon={Heart}
            size={26}
            filled={liked}
            tone={liked ? 'accent' : 'text'}
            selected={liked}
            label={liked ? 'Remove from Favorites' : 'Add to Favorites'}
            onPress={() => toggleFavorite(track)}
          />
        </View>

        <SeekBar />

        <View style={s.controls}>
          <IconButton
            icon={Shuffle}
            tone={queue.shuffled ? 'accent' : 'muted'}
            selected={queue.shuffled}
            label={queue.shuffled ? 'Shuffle is on' : 'Shuffle is off'}
            onPress={player.toggleShuffle}
          />
          <IconButton icon={SkipBack} size={32} filled label="Previous song" onPress={player.previous} style={s.skip} />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={status === 'paused' ? 'Play' : 'Pause'}
            onPress={player.toggle}
            style={({ pressed }) => [
              s.play,
              { backgroundColor: theme.accent, transform: [{ scale: pressed ? 0.94 : 1 }] },
            ]}
          >
            {status === 'loading' ? (
              <ActivityIndicator color={theme.onAccent} />
            ) : status === 'playing' ? (
              <Pause size={32} color={theme.onAccent} fill={theme.onAccent} />
            ) : (
              <Play size={32} color={theme.onAccent} fill={theme.onAccent} style={s.playIcon} />
            )}
          </Pressable>
          <IconButton icon={SkipForward} size={32} filled label="Next song" onPress={player.next} style={s.skip} />
          <IconButton
            icon={repeat === 'one' ? RepeatOne : Repeat}
            tone={repeat === 'off' ? 'muted' : 'accent'}
            selected={repeat !== 'off'}
            label={repeatLabel}
            onPress={player.cycleRepeat}
          />
        </View>

        <View style={s.extras}>
          <OfflineButton track={track} />
          <IconButton
            icon={ListPlus}
            label="Add to playlist"
            onPress={() => openSheet({ type: 'addToPlaylist', item: track })}
          />
          <IconButton icon={ListMusic} label="Queue" onPress={() => navigation.navigate('Queue')} />
        </View>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1 },
  flex: { flex: 1 },
  backdrop: { transform: [{ scale: 1.2 }] },
  shade: { backgroundColor: 'rgba(9,11,20,0.72)' },
  content: { flex: 1, paddingHorizontal: 24 },
  bar: { flexDirection: 'row', alignItems: 'center', marginHorizontal: -14 },
  album: { flex: 1, textAlign: 'center' },
  stage: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  titles: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8, marginRight: -10 },
  controls: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 10,
    marginHorizontal: -10,
  },
  skip: { width: 56, height: 56 },
  play: { width: 74, height: 74, borderRadius: 37, alignItems: 'center', justifyContent: 'center' },
  playIcon: { marginLeft: 4 },
  extras: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 14, marginHorizontal: -10 },
  percent: { minWidth: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
});

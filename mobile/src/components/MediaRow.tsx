import { memo, type ReactNode } from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';
import { formatTime } from '../lib/format';
import { openVideo } from '../navigation/navigation';
import { player, useDownloads } from '../services';
import { openSheet } from '../state/uiStore';
import { GUTTER, useTheme } from '../theme/theme';
import type { AudioTrack, MediaItem, YouTubeVideoRef } from '../types/media';
import { Artwork } from './Artwork';
import { CircleCheck, Clapperboard, More } from './icons';
import { IconButton, Text } from './ui';

interface RowProps {
  detail?: string;
  detailLines?: number;
  /** Set inside a playlist, so the menu can offer removal from it. */
  playlistId?: string;
  trailing?: ReactNode;
}

export const TrackRow = memo(function Track({
  track,
  onPress,
  detail,
  detailLines = 1,
  playlistId,
  trailing,
}: RowProps & { track: AudioTrack; onPress(): void }) {
  const theme = useTheme();
  const isCurrent = player.useStore(s => s.queue.currentId === track.id);
  const saved = useDownloads(s => s.records[track.id]?.status === 'completed');
  return (
    <View style={s.row}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Play ${track.title} by ${track.artist}`}
        onPress={onPress}
        onLongPress={() => openSheet({ type: 'item', item: track, playlistId })}
        style={({ pressed }) => [s.main, pressed && s.pressed]}
      >
        <Artwork track={track} size={52} />
        <View style={s.text}>
          <Text variant="item" tone={isCurrent ? 'accent' : 'text'} numberOfLines={1}>
            {track.title}
          </Text>
          <View style={s.meta}>
            {saved && <CircleCheck size={14} color={theme.accent} accessibilityLabel="Saved offline" />}
            <Text variant="caption" tone="muted" numberOfLines={detailLines} style={s.shrink}>
              {detail ?? track.artist}
            </Text>
          </View>
        </View>
      </Pressable>
      {trailing ?? (
        <IconButton
          icon={More}
          size={20}
          tone="muted"
          label={`More options for ${track.title}`}
          onPress={() => openSheet({ type: 'item', item: track, playlistId })}
        />
      )}
    </View>
  );
});

/** YouTube results keep the thumbnail as supplied and name YouTube as the source. */
export const VideoRow = memo(function Video({
  video,
  detail,
  playlistId,
  trailing,
}: RowProps & { video: YouTubeVideoRef }) {
  const theme = useTheme();
  const title = video.title ?? 'YouTube video';
  const about = [detail ?? video.channelTitle, video.durationSeconds ? formatTime(video.durationSeconds) : null]
    .filter(Boolean)
    .join(' · ');
  return (
    <View style={s.row}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Watch ${title} on YouTube`}
        onPress={() => openVideo(video)}
        onLongPress={() => openSheet({ type: 'item', item: video, playlistId })}
        style={({ pressed }) => [s.main, pressed && s.pressed]}
      >
        <View style={[s.thumbnail, { backgroundColor: theme.surface }]}>
          {video.thumbnailUrl ? (
            <Image source={{ uri: video.thumbnailUrl }} style={s.thumbnail} resizeMode="contain" />
          ) : (
            <Clapperboard size={24} color={theme.muted} />
          )}
        </View>
        <View style={s.text}>
          <Text variant="item" numberOfLines={2}>
            {title}
          </Text>
          {about !== '' && (
            <Text variant="caption" tone="muted" numberOfLines={1}>
              {about}
            </Text>
          )}
          <Text variant="caption" tone="muted">
            YouTube
          </Text>
        </View>
      </Pressable>
      {trailing ?? (
        <IconButton
          icon={More}
          size={20}
          tone="muted"
          label={`More options for ${title}`}
          onPress={() => openSheet({ type: 'item', item: video, playlistId })}
        />
      )}
    </View>
  );
});

export function MediaRow({ item, onPlay, ...rest }: RowProps & { item: MediaItem; onPlay(track: AudioTrack): void }) {
  return item.kind === 'audio' ? (
    <TrackRow track={item} onPress={() => onPlay(item)} {...rest} />
  ) : (
    <VideoRow video={item} {...rest} />
  );
}

const s = StyleSheet.create({
  // The menu button sits beside the pressable part, because iOS hides nested controls from VoiceOver.
  row: { flexDirection: 'row', alignItems: 'center', paddingRight: 8 },
  main: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 14, paddingLeft: GUTTER, paddingVertical: 8 },
  pressed: { opacity: 0.6 },
  text: { flex: 1, gap: 1 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  shrink: { flexShrink: 1 },
  thumbnail: { width: 124, height: 70, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
});

import { useMemo, useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { attempt, openLink, playFrom } from '../actions';
import { CircleAlert, Search, User, X } from '../components/icons';
import { TrackRow, VideoRow } from '../components/MediaRow';
import { ScreenHeader } from '../components/ScreenHeader';
import { Button, IconButton, Notice, Segments, SkeletonRows, Text } from '../components/ui';
import { groupBy, searchTracks } from '../library/search';
import { useTracks } from '../library/useTracks';
import { openCollection } from '../navigation/navigation';
import { settings } from '../services';
import { fonts, GUTTER, useTheme } from '../theme/theme';
import { useYouTubeSearch } from '../youtube/useYouTubeSearch';
import { YOUTUBE_LINKS } from '../youtube/links';

const SOURCES = [
  { value: 'music', label: 'Your music' },
  { value: 'youtube', label: 'YouTube' },
] as const;

export function SearchScreen() {
  const theme = useTheme();
  const [text, setText] = useState('');
  const [source, setSource] = useState<'music' | 'youtube'>('music');
  const accepted = settings.useStore(p => p.youtubeAccepted);
  return (
    <View style={[s.screen, { backgroundColor: theme.bg }]}>
      <ScreenHeader root title="Search" />
      <View style={s.controls}>
        <View style={[s.box, { backgroundColor: theme.surface }]}>
          <Search size={20} color={theme.muted} />
          <TextInput
            value={text}
            onChangeText={setText}
            accessibilityLabel="Search"
            placeholder={source === 'music' ? 'Songs, artists or albums' : 'Videos on YouTube'}
            placeholderTextColor={theme.muted}
            selectionColor={theme.accent}
            autoCorrect={false}
            returnKeyType="search"
            maxLength={100}
            style={[s.input, { color: theme.text }]}
          />
          {text !== '' && (
            <IconButton icon={X} size={18} tone="muted" label="Clear search" onPress={() => setText('')} />
          )}
        </View>
        <Segments options={SOURCES} value={source} onChange={setSource} />
      </View>
      {source === 'music' ? (
        <MusicResults text={text} />
      ) : accepted ? (
        <YouTubeResults text={text} />
      ) : (
        <YouTubeNotice />
      )}
    </View>
  );
}

function MusicResults({ text }: { text: string }) {
  const theme = useTheme();
  const tracks = useTracks();
  const results = useMemo(() => searchTracks(tracks, text), [tracks, text]);
  const artists = useMemo(() => groupBy(tracks, 'artist'), [tracks]);
  const searching = text.trim() !== '';
  const shownArtists = searching
    ? artists.filter(a => searchTracks([{ ...a.tracks[0]!, title: '', album: '' }], text).length > 0)
    : artists;

  return (
    <FlatList
      data={results}
      keyExtractor={t => t.id}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      renderItem={({ item }) => <TrackRow track={item} onPress={() => playFrom(results, item)} />}
      ListHeaderComponent={
        shownArtists.length > 0 ? (
          <View>
            <Text variant="heading" style={s.heading}>
              Artists
            </Text>
            {shownArtists.map(a => (
              <Pressable
                key={a.name}
                accessibilityRole="button"
                onPress={() => openCollection({ type: 'artist', name: a.name })}
                style={({ pressed }) => [s.artist, pressed && { backgroundColor: theme.surface }]}
              >
                <View style={[s.avatar, { backgroundColor: theme.raised }]}>
                  <User size={20} color={theme.accent} />
                </View>
                <Text variant="item" numberOfLines={1} style={s.flex}>
                  {a.name}
                </Text>
              </Pressable>
            ))}
            {results.length > 0 && (
              <Text variant="heading" style={s.heading}>
                Songs
              </Text>
            )}
          </View>
        ) : undefined
      }
      ListEmptyComponent={
        searching && shownArtists.length === 0 ? (
          <Notice icon={Search} title="No matches" message={`Nothing in your library matches "${text.trim()}".`} />
        ) : !searching && tracks.length === 0 ? (
          <Notice
            icon={Search}
            title="Your library is empty"
            message="Songs you import or stream can be searched here."
          />
        ) : undefined
      }
    />
  );
}

/** YouTube requires agreement to its terms and a privacy notice before its service is used. */
function YouTubeNotice() {
  return (
    <ScrollView contentContainerStyle={s.consent}>
      <Text variant="title">Search YouTube</Text>
      <Text>
        Your search words go to your Nocturne server, which asks YouTube for results. Videos load directly from YouTube.
      </Text>
      <Text>
        This device keeps results for a day. Details of videos you save are refreshed or deleted within 30 days. The app
        has no ads or tracking of its own.
      </Text>
      <Text>
        By continuing you agree to the YouTube Terms of Service. Google's Privacy Policy covers what YouTube collects.
      </Text>
      <View style={s.links}>
        {YOUTUBE_LINKS.map(l => (
          <Pressable key={l.url} accessibilityRole="link" onPress={() => openLink(l.url)} style={s.link}>
            <Text variant="label" tone="accent">
              {l.label}
            </Text>
          </Pressable>
        ))}
      </View>
      <Button label="Agree and continue" onPress={() => attempt(() => settings.update({ youtubeAccepted: true }))} />
    </ScrollView>
  );
}

function YouTubeResults({ text }: { text: string }) {
  const { state, loadMore, retry } = useYouTubeSearch(text, true);
  if (state.status === 'loading') return <SkeletonRows wide />;
  if (state.status === 'error') {
    const { code, message, retryAt } = state.error;
    const later = retryAt
      ? ` Searches return ${retryAt.toLocaleString(undefined, {
          weekday: 'short',
          hour: 'numeric',
          minute: '2-digit',
        })}.`
      : '';
    const final = code === 'quota_exceeded' || code === 'youtube_not_configured';
    return (
      <Notice
        icon={CircleAlert}
        title={
          code === 'quota_exceeded'
            ? "Today's searches are used up"
            : code === 'youtube_not_configured'
            ? 'YouTube is not set up'
            : "Search didn't work"
        }
        message={message + later}
        action={final ? undefined : { label: 'Try again', onPress: retry }}
      />
    );
  }
  if (state.status === 'idle') {
    return (
      <Notice
        icon={Search}
        title="Find a video"
        message="Type at least three letters. Videos play in YouTube's own player, on screen."
      />
    );
  }
  return (
    <FlatList
      data={state.videos}
      keyExtractor={v => v.id}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      renderItem={({ item }) => <VideoRow video={item} />}
      ListEmptyComponent={
        <Notice icon={Search} title="No matches" message="YouTube found no videos that can play in the app." />
      }
      ListFooterComponent={
        state.nextPageToken ? (
          <View style={s.more}>
            {state.moreError && (
              <Text variant="caption" tone="danger">
                {state.moreError}
              </Text>
            )}
            <Button kind="secondary" label="Show more" busy={state.loadingMore} onPress={loadMore} />
          </View>
        ) : undefined
      }
    />
  );
}

const s = StyleSheet.create({
  screen: { flex: 1 },
  flex: { flex: 1 },
  controls: { paddingHorizontal: GUTTER, gap: 10, paddingBottom: 8 },
  box: { flexDirection: 'row', alignItems: 'center', minHeight: 50, borderRadius: 14, paddingLeft: 14 },
  input: { flex: 1, minHeight: 50, paddingHorizontal: 12, fontFamily: fonts.medium, fontSize: 16 },
  heading: { paddingHorizontal: GUTTER, paddingTop: 16, paddingBottom: 6 },
  artist: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: GUTTER, paddingVertical: 8 },
  avatar: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  consent: { padding: GUTTER, gap: 12 },
  links: { marginBottom: 6 },
  link: { minHeight: 44, justifyContent: 'center' },
  more: { padding: GUTTER, gap: 10, alignItems: 'center' },
});

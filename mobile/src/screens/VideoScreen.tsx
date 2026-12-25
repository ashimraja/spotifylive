import { useIsFocused } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, AppState, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';
import { attempt, openLink, toggleFavorite } from '../actions';
import { CircleAlert, ExternalLink, Heart, ListPlus } from '../components/icons';
import { ScreenHeader } from '../components/ScreenHeader';
import { Button, Notice, Text } from '../components/ui';
import type { RootParams } from '../navigation/navigation';
import { library, player } from '../services';
import { openSheet } from '../state/uiStore';
import { GUTTER, useTheme } from '../theme/theme';
import { PLAYER_ORIGIN, playerErrorMessage, playerHtml, type PlayerMessage } from '../youtube/playerHtml';

const PLAYING = 1;

/**
 * YouTube plays only here, in YouTube's own visible player. Leaving the screen
 * removes the player; leaving the app pauses it.
 */
export function VideoScreen({ route }: NativeStackScreenProps<RootParams, 'Video'>) {
  const { video } = route.params;
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const focused = useIsFocused();
  const webView = useRef<WebView>(null);
  const recorded = useRef(false);
  const [error, setError] = useState<number | null>(null);
  const [ready, setReady] = useState(false);
  const [instance, setInstance] = useState(0);
  const liked = library.useStore(l => l.favoriteSet.has(`youtube:${video.id}`));
  const source = useMemo(() => ({ html: playerHtml(video.id), baseUrl: PLAYER_ORIGIN }), [video.id]);
  const height = Math.max(200, Math.min((window.width * 9) / 16, window.height * 0.6));

  useEffect(() => {
    const pause = () => webView.current?.injectJavaScript('pauseVideo();true;');
    if (!focused) pause();
    const appState = AppState.addEventListener('change', state => state !== 'active' && pause());
    // Music started from the lock screen or a headset takes over from the video.
    const music = player.useStore.subscribe((now, before) => {
      if (now.status === 'playing' && before.status !== 'playing') pause();
    });
    return () => {
      appState.remove();
      music();
    };
  }, [focused]);

  function onMessage(data: string) {
    const message = JSON.parse(data) as PlayerMessage;
    if (message.type === 'ready') setReady(true);
    if (message.type === 'error') setError(message.code);
    if (message.type === 'state' && message.state === PLAYING) {
      player.pause();
      if (!recorded.current) {
        recorded.current = true;
        attempt(() => library.recordPlay(video));
      }
    }
  }

  return (
    <View style={[s.screen, { backgroundColor: theme.bg }]}>
      <ScreenHeader title="YouTube" />
      <View style={[s.player, { height }]}>
        {error === null ? (
          <WebView
            key={instance}
            ref={webView}
            source={source}
            originWhitelist={['*']}
            onMessage={e => onMessage(e.nativeEvent.data)}
            onError={() => setError(0)}
            // Links inside the player (title, logo, channel) belong in the browser or the YouTube app.
            onShouldStartLoadWithRequest={request => {
              const inside =
                !request.isTopFrame ||
                request.url.startsWith('about:') ||
                request.url.startsWith(PLAYER_ORIGIN) ||
                request.url.startsWith('https://www.youtube.com/embed/');
              if (!inside) openLink(request.url);
              return inside;
            }}
            allowsInlineMediaPlayback
            allowsFullscreenVideo
            mediaPlaybackRequiresUserAction={false}
            setSupportMultipleWindows={false}
            scrollEnabled={false}
            style={s.web}
          />
        ) : null}
        {!ready && error === null && (
          <ActivityIndicator style={StyleSheet.absoluteFill} color="#FFFFFF" pointerEvents="none" />
        )}
      </View>
      <ScrollView contentContainerStyle={[s.body, { paddingBottom: insets.bottom + 24 }]}>
        {error !== null && (
          <Notice
            icon={CircleAlert}
            title="Can't play this video"
            message={playerErrorMessage(error)}
            action={{
              label: 'Try again',
              onPress: () => {
                setError(null);
                setReady(false);
                setInstance(n => n + 1);
              },
            }}
          />
        )}
        <Text variant="title">{video.title ?? 'YouTube video'}</Text>
        {video.channelTitle && <Text tone="muted">{video.channelTitle}</Text>}
        <View style={s.actions}>
          <Button
            kind="secondary"
            icon={Heart}
            label={liked ? 'In Favorites' : 'Favorite'}
            onPress={() => toggleFavorite(video)}
          />
          <Button
            kind="secondary"
            icon={ListPlus}
            label="Playlist"
            onPress={() => openSheet({ type: 'addToPlaylist', item: video })}
          />
          <Button
            kind="secondary"
            icon={ExternalLink}
            label="Open on YouTube"
            onPress={() => openLink(`https://www.youtube.com/watch?v=${video.id}`)}
          />
        </View>
        <Text variant="caption" tone="muted">
          Videos play while this screen is open. For music with the screen off, use your own files or the songs in
          Library.
        </Text>
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1 },
  player: { backgroundColor: '#000', justifyContent: 'center' },
  web: { flex: 1, backgroundColor: '#000' },
  body: { padding: GUTTER, gap: 10 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginVertical: 8 },
});

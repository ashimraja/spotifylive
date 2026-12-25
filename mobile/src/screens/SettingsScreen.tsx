import { useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { attempt, openLink } from '../actions';
import { ChevronRight } from '../components/icons';
import { ScreenHeader } from '../components/ScreenHeader';
import { Segments, Text } from '../components/ui';
import { DEFAULT_API_URL } from '../config/env';
import { formatBytes, plural } from '../lib/format';
import { api, library, settings, useDownloads } from '../services';
import { normalizeApiUrl } from '../state/settingsStore';
import { openSheet, showToast } from '../state/uiStore';
import { GUTTER, useTheme } from '../theme/theme';
import { YOUTUBE_LINKS } from '../youtube/links';
import { confirmRemoveAllDownloads } from './DownloadsScreen';
import { confirmClearHistory } from './RecentlyPlayedScreen';

const THEMES = [
  { value: 'dark', label: 'Dark' },
  { value: 'light', label: 'Light' },
  { value: 'system', label: 'System' },
] as const;

function Group({ title, children }: { title: string; children: ReactNode }) {
  const theme = useTheme();
  return (
    <View style={s.group}>
      <Text variant="heading" accessibilityRole="header" style={s.groupTitle}>
        {title}
      </Text>
      <View style={[s.card, { backgroundColor: theme.surface }]}>{children}</View>
    </View>
  );
}

function Row({
  label,
  detail,
  onPress,
  busy,
  disabled,
}: {
  label: string;
  detail?: string;
  onPress(): void;
  busy?: boolean;
  disabled?: boolean;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled || busy}
      onPress={onPress}
      style={({ pressed }) => [s.row, { opacity: disabled ? 0.5 : pressed ? 0.6 : 1 }]}
    >
      <View style={s.flex}>
        <Text variant="item">{label}</Text>
        {detail && (
          <Text variant="caption" tone="muted">
            {detail}
          </Text>
        )}
      </View>
      {busy ? <ActivityIndicator color={theme.muted} /> : <ChevronRight size={18} color={theme.muted} />}
    </Pressable>
  );
}

export function SettingsScreen() {
  const theme = useTheme();
  const choice = settings.useStore();
  const history = library.useStore(l => l.history.length);
  const records = useDownloads(d => d.records);
  const [testing, setTesting] = useState(false);
  const saved = Object.values(records).filter(r => r.status === 'completed');
  const used = saved.reduce((sum, r) => sum + r.bytesTotal, 0);

  const editServer = () =>
    openSheet({
      type: 'text',
      title: 'Server address',
      label: 'Address of your Nocturne server',
      action: 'Save address',
      initial: choice.apiUrl || DEFAULT_API_URL || 'https://',
      onSubmit: text => {
        const apiUrl = normalizeApiUrl(text);
        if (apiUrl === null) {
          showToast('That is not a server address. It looks like https://name.vercel.app');
          return;
        }
        attempt(async () => {
          await settings.update({ apiUrl: apiUrl === DEFAULT_API_URL ? '' : apiUrl });
          await library.refreshCatalog();
          showToast(library.useStore.getState().catalog.error ?? 'Connected');
        });
      },
    });

  async function testServer() {
    setTesting(true);
    try {
      const health = await api.health();
      showToast(
        `Connected: ${plural(health.catalogSize, 'song')}, YouTube search ${
          health.youtubeConfigured ? 'ready' : 'not set up'
        }`,
      );
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'No answer from the server.');
    } finally {
      setTesting(false);
    }
  }

  return (
    <View style={[s.screen, { backgroundColor: theme.bg }]}>
      <ScreenHeader title="Settings" />
      <ScrollView contentContainerStyle={s.content}>
        <View style={s.group}>
          <Text variant="heading" accessibilityRole="header" style={s.groupTitle}>
            Appearance
          </Text>
          <Segments
            options={THEMES}
            value={choice.theme}
            onChange={value => attempt(() => settings.update({ theme: value }))}
          />
        </View>
        <Group title="Server">
          <Row label="Address" detail={choice.apiUrl || DEFAULT_API_URL || 'Not set'} onPress={editServer} />
          <Row label="Test connection" busy={testing} onPress={testServer} />
        </Group>
        <Group title="Storage and history">
          <Row
            label="Remove all downloads"
            disabled={saved.length === 0}
            detail={saved.length > 0 ? `${plural(saved.length, 'song')}, ${formatBytes(used)}` : 'Nothing saved'}
            onPress={() => confirmRemoveAllDownloads(saved.map(r => r.trackId))}
          />
          <Row
            label="Clear listening history"
            detail={plural(history, 'item')}
            disabled={history === 0}
            onPress={confirmClearHistory}
          />
        </Group>
        <Group title="YouTube">
          {YOUTUBE_LINKS.map(l => (
            <Row key={l.url} label={l.label} onPress={() => openLink(l.url)} />
          ))}
          {choice.youtubeAccepted && (
            <Row
              label="Turn off YouTube search"
              detail="Withdraws your agreement on this device"
              onPress={() =>
                attempt(async () => {
                  await settings.update({ youtubeAccepted: false });
                  showToast('YouTube search is off');
                })
              }
            />
          )}
        </Group>
        <Text variant="caption" tone="muted" style={s.about}>
          Nocturne 1.0.0. Your library, playlists and history stay on this device. Nocturne is not affiliated with
          YouTube or Spotify.
        </Text>
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1 },
  flex: { flex: 1 },
  content: { paddingHorizontal: GUTTER, paddingBottom: 32 },
  group: { marginTop: 20 },
  groupTitle: { marginBottom: 10 },
  card: { borderRadius: 16, paddingVertical: 4 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 56,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  about: { marginTop: 28 },
});

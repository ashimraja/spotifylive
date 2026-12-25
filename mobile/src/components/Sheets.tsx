import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  Animated,
  KeyboardAvoidingView,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  TextInput,
  View,
  type TextInputProps,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  addStream,
  confirmDeleteTrack,
  importFromDevice,
  openLink,
  promptNewPlaylist,
  saveOffline,
  toggleFavorite,
  attempt,
} from '../actions';
import { canSaveOffline, offlineLabel } from '../downloads/permission';
import { formatBytes, plural } from '../lib/format';
import { streamUrlProblem } from '../library/streams';
import { openCollection, openVideo } from '../navigation/navigation';
import { downloads, library, player, useDownloads } from '../services';
import { closeSheet, openSheet, sheetDismissed, showToast, useUi, type SheetContent } from '../state/uiStore';
import { fonts, GUTTER, useTheme } from '../theme/theme';
import { mediaKey, type AudioTrack, type MediaItem } from '../types/media';
import { Artwork } from './Artwork';
import {
  Check,
  Clapperboard,
  Disc,
  Download,
  ExternalLink,
  FolderPlus,
  Heart,
  Link,
  ListEnd,
  ListPlus,
  ListStart,
  Plus,
  Trash,
  User,
  X,
  type LucideIcon,
} from './icons';
import { Button, divider, Text } from './ui';

function Action(props: {
  icon: LucideIcon;
  label: string;
  detail?: string;
  danger?: boolean;
  filled?: boolean;
  onPress(): void;
}) {
  const theme = useTheme();
  const color = props.danger ? theme.danger : theme.text;
  const Icon = props.icon;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={props.onPress}
      style={({ pressed }) => [s.action, pressed && { backgroundColor: theme.raised }]}
    >
      <Icon size={21} color={color} fill={props.filled ? color : 'none'} />
      <View style={s.flex}>
        <Text variant="item" tone={props.danger ? 'danger' : 'text'}>
          {props.label}
        </Text>
        {props.detail && (
          <Text variant="caption" tone="muted" numberOfLines={2}>
            {props.detail}
          </Text>
        )}
      </View>
    </Pressable>
  );
}

/** Closes the sheet first, so an action may open another one. */
const then = (work: () => void) => () => {
  closeSheet();
  work();
};

function OfflineAction({ track }: { track: AudioTrack }) {
  const record = useDownloads(d => d.records[track.id]);
  if (record?.status === 'completed') {
    return (
      <Action
        icon={Trash}
        label="Remove download"
        detail={`Frees ${formatBytes(record.bytesTotal)}`}
        onPress={then(() => attempt(() => downloads.remove(track.id)))}
      />
    );
  }
  if (record?.status === 'downloading' || record?.status === 'queued') {
    return <Action icon={X} label="Cancel download" onPress={then(() => attempt(() => downloads.remove(track.id)))} />;
  }
  if (!canSaveOffline(track)) return null;
  return (
    <Action
      icon={Download}
      label={record ? 'Retry download' : 'Save offline'}
      detail={track.sizeBytes > 0 ? formatBytes(track.sizeBytes) : undefined}
      onPress={then(() => {
        saveOffline(track);
        showToast('Saving for offline listening');
      })}
    />
  );
}

function ItemSheet({ item, playlistId }: { item: MediaItem; playlistId?: string }) {
  const theme = useTheme();
  const key = mediaKey(item);
  const liked = library.useStore(l => l.favoriteSet.has(key));
  const audio = item.kind === 'audio' ? item : null;
  return (
    <ScrollView bounces={false}>
      <View style={s.header}>
        {audio && <Artwork track={audio} size={52} />}
        <View style={s.flex}>
          <Text variant="heading" numberOfLines={2}>
            {item.title ?? 'YouTube video'}
          </Text>
          <Text variant="caption" tone="muted" numberOfLines={1}>
            {audio
              ? `${audio.artist} · ${offlineLabel(audio)}`
              : [item.kind === 'youtube' && item.channelTitle, 'YouTube'].filter(Boolean).join(' · ')}
          </Text>
        </View>
      </View>
      <View style={divider(theme)} />
      {audio && (
        <>
          <Action
            icon={ListStart}
            label="Play next"
            onPress={then(() => {
              player.playNext([audio.id]);
              showToast('Plays next');
            })}
          />
          <Action
            icon={ListEnd}
            label="Add to queue"
            onPress={then(() => {
              player.addToQueue([audio.id]);
              showToast('Added to queue');
            })}
          />
        </>
      )}
      {item.kind === 'youtube' && <Action icon={Clapperboard} label="Watch" onPress={then(() => openVideo(item))} />}
      <Action
        icon={Heart}
        filled={liked}
        label={liked ? 'Remove from Favorites' : 'Add to Favorites'}
        onPress={then(() => toggleFavorite(item))}
      />
      <Action icon={ListPlus} label="Add to playlist" onPress={() => openSheet({ type: 'addToPlaylist', item })} />
      {playlistId && (
        <Action
          icon={X}
          label="Remove from this playlist"
          onPress={then(() => attempt(() => library.removeFromPlaylist(playlistId, key)))}
        />
      )}
      {audio && <OfflineAction track={audio} />}
      {audio && (
        <Action
          icon={Disc}
          label="Go to album"
          detail={audio.album}
          onPress={then(() => openCollection({ type: 'album', name: audio.album }))}
        />
      )}
      {audio && (
        <Action
          icon={User}
          label="Go to artist"
          detail={audio.artist}
          onPress={then(() => openCollection({ type: 'artist', name: audio.artist }))}
        />
      )}
      {audio?.sourcePage && (
        <Action
          icon={ExternalLink}
          label={`Licence: ${audio.licenseName ?? 'see source'}`}
          detail={audio.attribution ?? undefined}
          onPress={then(() => openLink(audio.sourcePage!))}
        />
      )}
      {item.kind === 'youtube' && (
        <Action
          icon={ExternalLink}
          label="Open on YouTube"
          onPress={then(() => openLink(`https://www.youtube.com/watch?v=${item.id}`))}
        />
      )}
      {audio && audio.source !== 'catalog' && (
        <Action icon={Trash} danger label="Delete from library" onPress={() => confirmDeleteTrack(audio)} />
      )}
    </ScrollView>
  );
}

function AddToPlaylistSheet({ item }: { item: MediaItem }) {
  const playlists = library.useStore(l => l.playlists);
  const key = mediaKey(item);
  return (
    <ScrollView bounces={false}>
      <Title>Add to playlist</Title>
      <Action icon={Plus} label="New playlist" onPress={() => promptNewPlaylist(item)} />
      {playlists.map(p => {
        const has = p.items.includes(key);
        return (
          <Action
            key={p.id}
            icon={has ? Check : ListPlus}
            label={p.name}
            detail={has ? 'Already in this playlist' : plural(p.items.length, 'item')}
            onPress={then(() =>
              attempt(async () => {
                const added = await library.addToPlaylist(p.id, item);
                showToast(added ? `Added to ${p.name}` : `Already in ${p.name}`);
              }),
            )}
          />
        );
      })}
    </ScrollView>
  );
}

const Title = ({ children }: { children: string }) => (
  <Text variant="title" style={s.title}>
    {children}
  </Text>
);

function Field({ label, ...input }: TextInputProps & { label: string }) {
  const theme = useTheme();
  return (
    <View style={s.field}>
      <Text variant="label" tone="muted">
        {label}
      </Text>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={theme.muted}
        selectionColor={theme.accent}
        {...input}
        style={[s.input, { color: theme.text, backgroundColor: theme.raised, borderColor: theme.line }]}
      />
    </View>
  );
}

function TextSheet({ content }: { content: Extract<SheetContent, { type: 'text' }> }) {
  const [text, setText] = useState(content.initial);
  const value = text.trim();
  const submit = then(() => content.onSubmit(value));
  return (
    <View style={s.form}>
      <Title>{content.title}</Title>
      <Field
        label={content.label}
        value={text}
        onChangeText={setText}
        autoFocus
        maxLength={200}
        returnKeyType="done"
        onSubmitEditing={() => value && submit()}
      />
      <Button label={content.action} disabled={!value} onPress={submit} style={s.formButton} />
    </View>
  );
}

function StreamSheet() {
  const theme = useTheme();
  const [form, setForm] = useState({ title: '', artist: '', url: '', mayDownload: false });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    const problem = streamUrlProblem(form.url) ?? (form.title.trim() ? null : 'Give the stream a title.');
    setError(problem);
    if (problem) return;
    setBusy(true);
    try {
      await addStream(form);
      closeSheet();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not add this address.');
      setBusy(false);
    }
  }

  return (
    <ScrollView bounces={false} keyboardShouldPersistTaps="handled" contentContainerStyle={s.form}>
      <Title>Add a stream</Title>
      <Text tone="muted" style={s.formText}>
        Use a direct link to audio that you have the right to play.
      </Text>
      <Field
        label="Audio address"
        value={form.url}
        onChangeText={url => {
          setForm({ ...form, url });
          setError(null);
        }}
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="url"
        placeholder="https://example.org/song.mp3"
      />
      <Field label="Title" value={form.title} onChangeText={title => setForm({ ...form, title })} maxLength={200} />
      <Field
        label="Artist (optional)"
        value={form.artist}
        onChangeText={artist => setForm({ ...form, artist })}
        maxLength={200}
      />
      <View style={s.switchRow}>
        <View style={s.flex}>
          <Text variant="item">Allow offline copies</Text>
          <Text variant="caption" tone="muted">
            Turn on only if the rights holder permits downloads.
          </Text>
        </View>
        <Switch
          accessibilityLabel="Allow offline copies"
          value={form.mayDownload}
          onValueChange={mayDownload => setForm({ ...form, mayDownload })}
          trackColor={{ true: theme.accent, false: theme.line }}
          thumbColor={theme.dark ? theme.text : '#FFFFFF'}
        />
      </View>
      {error && (
        <Text variant="label" tone="danger" accessibilityLiveRegion="polite" style={s.error}>
          {error}
        </Text>
      )}
      <Button label="Add stream" busy={busy} onPress={submit} style={s.formButton} />
    </ScrollView>
  );
}

function Content({ content }: { content: SheetContent }) {
  switch (content.type) {
    case 'item':
      return <ItemSheet item={content.item} playlistId={content.playlistId} />;
    case 'addToPlaylist':
      return <AddToPlaylistSheet item={content.item} />;
    case 'text':
      return <TextSheet content={content} />;
    case 'addStream':
      return <StreamSheet />;
    case 'addMusic':
      return (
        <View>
          <Title>Add music</Title>
          <Action
            icon={FolderPlus}
            label="Import from this device"
            detail="MP3, M4A, FLAC, WAV and other audio files you own"
            onPress={then(importFromDevice)}
          />
          <Action
            icon={Link}
            label="Add a stream"
            detail="A direct link to licensed audio"
            onPress={() => openSheet({ type: 'addStream' })}
          />
        </View>
      );
    case 'confirm':
      return (
        <View style={s.form}>
          <Title>{content.title}</Title>
          <Text tone="muted" style={s.formText}>
            {content.message}
          </Text>
          <Button kind="danger" label={content.action} onPress={then(content.onConfirm)} style={s.formButton} />
          <Button kind="secondary" label="Cancel" onPress={closeSheet} style={s.cancel} />
        </View>
      );
  }
}

function Panel({ children }: { children: ReactNode }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const enter = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(enter, { toValue: 1, duration: 220, useNativeDriver: true }).start();
  }, [enter]);
  return (
    <KeyboardAvoidingView behavior="padding" style={s.fill}>
      <Animated.View style={[StyleSheet.absoluteFill, s.scrim, { opacity: enter }]}>
        <Pressable accessibilityLabel="Close" accessibilityRole="button" style={s.fill} onPress={closeSheet} />
      </Animated.View>
      <Animated.View
        style={[
          s.panel,
          { backgroundColor: theme.surface, paddingBottom: insets.bottom + 12 },
          { transform: [{ translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [320, 0] }) }] },
        ]}
      >
        <View style={[s.handle, { backgroundColor: theme.line }]} />
        {children}
      </Animated.View>
    </KeyboardAvoidingView>
  );
}

export function SheetHost() {
  const sheet = useUi(u => u.sheet);
  return (
    <Modal
      visible={sheet !== null}
      transparent
      statusBarTranslucent
      navigationBarTranslucent
      animationType="none"
      onRequestClose={closeSheet}
      onDismiss={sheetDismissed}
    >
      {sheet && (
        <Panel>
          <Content key={sheet.type} content={sheet} />
        </Panel>
      )}
    </Modal>
  );
}

const s = StyleSheet.create({
  fill: { flex: 1 },
  flex: { flex: 1 },
  scrim: { backgroundColor: 'rgba(4,6,14,0.66)' },
  panel: { marginTop: 'auto', maxHeight: '86%', borderTopLeftRadius: 26, borderTopRightRadius: 26, paddingTop: 10 },
  handle: { alignSelf: 'center', width: 36, height: 4, borderRadius: 2, marginBottom: 10 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: GUTTER,
    paddingTop: 6,
    paddingBottom: 16,
  },
  action: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 18,
    minHeight: 52,
    paddingHorizontal: GUTTER + 2,
    paddingVertical: 8,
  },
  title: { paddingHorizontal: GUTTER, paddingTop: 6, paddingBottom: 10 },
  form: { paddingBottom: 6 },
  formText: { paddingHorizontal: GUTTER, marginBottom: 12 },
  error: { paddingHorizontal: GUTTER },
  formButton: { marginHorizontal: GUTTER, marginTop: 10, marginBottom: 10 },
  cancel: { marginHorizontal: GUTTER },
  field: { paddingHorizontal: GUTTER, marginBottom: 14, gap: 6 },
  input: {
    minHeight: 50,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 16,
    fontFamily: fonts.medium,
    fontSize: 16,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    paddingHorizontal: GUTTER,
    paddingVertical: 6,
    marginBottom: 8,
  },
});

import { useEffect, useMemo, useState } from 'react';
import { SectionList, StyleSheet, View } from 'react-native';
import { attempt, playFrom, saveOffline } from '../actions';
import { Download, Retry, Trash, X } from '../components/icons';
import { TrackRow } from '../components/MediaRow';
import { ScreenHeader } from '../components/ScreenHeader';
import { IconButton, Notice, Text } from '../components/ui';
import { nativeFiles } from '../downloads/files';
import { formatBytes, plural } from '../lib/format';
import { downloads, library, useDownloads } from '../services';
import { openSheet, showToast } from '../state/uiStore';
import { GUTTER, useTheme } from '../theme/theme';
import type { AudioTrack, DownloadRecord } from '../types/media';

interface Row {
  track: AudioTrack;
  record: DownloadRecord;
}

export function confirmRemoveAllDownloads(ids: string[]): void {
  openSheet({
    type: 'confirm',
    title: 'Remove all downloads?',
    action: 'Remove downloads',
    message: `${plural(ids.length, 'song')} will need a connection to play again. Files you imported stay.`,
    onConfirm: () =>
      attempt(async () => {
        for (const id of ids) await downloads.remove(id);
        showToast('Downloads removed');
      }),
  });
}

export function DownloadsScreen() {
  const theme = useTheme();
  const records = useDownloads(d => d.records);
  const tracks = library.useStore(l => l.tracks);
  const [free, setFree] = useState<number | null>(null);

  const { active, failed, done, used } = useMemo(() => {
    const rows = Object.values(records)
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .flatMap((record): Row[] => (tracks[record.trackId] ? [{ record, track: tracks[record.trackId]! }] : []));
    const saved = rows.filter(r => r.record.status === 'completed');
    return {
      // Progress changes updatedAt, so active rows are ordered by title to keep them still.
      active: rows
        .filter(r => r.record.status === 'downloading' || r.record.status === 'queued')
        .sort((a, b) => a.track.title.localeCompare(b.track.title)),
      failed: rows.filter(r => r.record.status === 'failed'),
      done: saved,
      used: saved.reduce((sum, r) => sum + r.record.bytesTotal, 0),
    };
  }, [records, tracks]);

  useEffect(() => {
    nativeFiles.freeSpace().then(setFree, () => setFree(null));
  }, [done.length]);

  const sections = [
    { title: 'In progress', data: active },
    { title: "Didn't finish", data: failed },
    { title: 'On this device', data: done },
  ].filter(section => section.data.length > 0);
  const doneTracks = done.map(r => r.track);

  return (
    <View style={[s.screen, { backgroundColor: theme.bg }]}>
      <ScreenHeader title="Downloads">
        {done.length > 0 && (
          <IconButton
            icon={Trash}
            size={20}
            label="Remove all downloads"
            onPress={() => confirmRemoveAllDownloads(done.map(r => r.track.id))}
          />
        )}
      </ScreenHeader>
      <SectionList
        sections={sections}
        keyExtractor={r => r.track.id}
        stickySectionHeadersEnabled={false}
        ListHeaderComponent={
          <Text tone="muted" style={s.summary}>
            {`${formatBytes(used)} used${free === null ? '' : `, ${formatBytes(free)} free on this device`}`}
          </Text>
        }
        ListEmptyComponent={
          <Notice
            icon={Download}
            title="Nothing saved yet"
            message="Choose Save offline in a song's menu to play it without a connection."
          />
        }
        renderSectionHeader={({ section }) => (
          <Text variant="heading" style={s.heading}>
            {section.title}
          </Text>
        )}
        renderItem={({ item: { track, record } }) => {
          if (record.status === 'completed') {
            return (
              <TrackRow
                track={track}
                detail={`${track.artist} · ${formatBytes(record.bytesTotal)}`}
                onPress={() => playFrom(doneTracks, track)}
              />
            );
          }
          const progress = record.bytesTotal > 0 ? Math.min(1, record.bytesWritten / record.bytesTotal) : 0;
          const detail =
            record.status === 'failed'
              ? record.error ?? 'Download failed'
              : record.status === 'queued'
              ? 'Waiting'
              : `${formatBytes(record.bytesWritten)} of ${formatBytes(record.bytesTotal)}`;
          return (
            <View>
              <TrackRow
                track={track}
                detail={detail}
                detailLines={2}
                onPress={() => playFrom([track], track)}
                trailing={
                  <View style={s.actions}>
                    {record.status === 'failed' && (
                      <IconButton
                        icon={Retry}
                        size={20}
                        label={`Retry ${track.title}`}
                        onPress={() => saveOffline(track)}
                      />
                    )}
                    <IconButton
                      icon={X}
                      size={20}
                      tone="muted"
                      label={record.status === 'failed' ? `Dismiss ${track.title}` : `Cancel ${track.title}`}
                      onPress={() => attempt(() => downloads.remove(track.id))}
                    />
                  </View>
                }
              />
              {record.status === 'downloading' && (
                <View style={[s.track, { backgroundColor: theme.line }]}>
                  <View style={[s.fill, { width: `${progress * 100}%`, backgroundColor: theme.accent }]} />
                </View>
              )}
            </View>
          );
        }}
      />
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1 },
  summary: { paddingHorizontal: GUTTER, paddingBottom: 4 },
  heading: { paddingHorizontal: GUTTER, paddingTop: 16, paddingBottom: 6 },
  actions: { flexDirection: 'row' },
  track: { height: 3, borderRadius: 2, marginHorizontal: GUTTER, overflow: 'hidden' },
  fill: { height: 3 },
});

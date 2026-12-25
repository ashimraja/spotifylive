import { Linking } from 'react-native';
import { nativeFiles } from './downloads/files';
import { importAudio, sameRecording } from './library/importAudio';
import { checkStream, createStreamTrack, type StreamInput } from './library/streams';
import { plural } from './lib/format';
import { downloads, library, player } from './services';
import { openSheet, showToast, whenSheetGone } from './state/uiStore';
import type { AudioTrack, MediaItem, Playlist } from './types/media';

/** What buttons do, where that touches more than one part of the app. */

/** Runs work started by a tap and reports a failure instead of losing it. */
export function attempt(work: () => Promise<unknown>, failure = 'Something went wrong. Try again.'): void {
  work().catch(error => {
    console.warn(error);
    showToast(failure);
  });
}

export const openLink = (url: string): void => attempt(() => Linking.openURL(url), "Can't open that link.");

export function toggleFavorite(item: MediaItem): void {
  attempt(async () => {
    showToast((await library.toggleFavorite(item)) ? 'Added to Favorites' : 'Removed from Favorites');
  });
}

export function promptNewPlaylist(firstItem?: MediaItem): void {
  openSheet({
    type: 'text',
    title: 'New playlist',
    label: 'Name',
    initial: '',
    action: 'Create playlist',
    onSubmit: name =>
      attempt(async () => {
        await library.createPlaylist(name, firstItem);
        showToast(firstItem ? `Added to ${name}` : `Created ${name}`);
      }),
  });
}

export function promptRenamePlaylist(playlist: Playlist): void {
  openSheet({
    type: 'text',
    title: 'Rename playlist',
    label: 'Name',
    initial: playlist.name,
    action: 'Save name',
    onSubmit: name => attempt(() => library.renamePlaylist(playlist.id, name)),
  });
}

export function confirmDeletePlaylist(playlist: Playlist, afterwards: () => void): void {
  openSheet({
    type: 'confirm',
    title: `Delete ${playlist.name}?`,
    message: 'The songs stay in your library.',
    action: 'Delete playlist',
    onConfirm: () =>
      attempt(async () => {
        afterwards();
        await library.deletePlaylist(playlist.id);
        showToast('Playlist deleted');
      }),
  });
}

export function saveOffline(track: AudioTrack): void {
  attempt(() => downloads.start(track));
}

/** Only for the user's own additions; catalog tracks belong to the server. */
export function confirmDeleteTrack(track: AudioTrack): void {
  openSheet({
    type: 'confirm',
    title: `Delete ${track.title}?`,
    message:
      track.source === 'import'
        ? "This deletes Nocturne's copy. The file you imported it from is not touched."
        : 'This removes the stream and any offline copy.',
    action: 'Delete',
    onConfirm: () =>
      attempt(async () => {
        await player.forget(track.id);
        await downloads.remove(track.id);
        await library.deleteTrack(track.id);
        if (track.localPath) await nativeFiles.remove(track.localPath);
        if (track.artworkPath) await nativeFiles.remove(track.artworkPath);
        showToast('Deleted');
      }),
  });
}

export function importFromDevice(): void {
  attempt(async () => {
    const isDuplicate = (track: AudioTrack) =>
      Object.values(library.useStore.getState().tracks).some(t => sameRecording(t, track));
    await whenSheetGone();
    const result = await importAudio(isDuplicate);
    if (!result) return;
    await library.addTracks(result.tracks);
    const added = result.tracks.length > 0 ? [`Imported ${plural(result.tracks.length, 'song')}`] : [];
    showToast([...added, ...result.problems].join('. '));
  }, 'Import failed. Try again.');
}

/** Rejects with a message for the form when the address cannot be used. */
export async function addStream(input: StreamInput): Promise<void> {
  const track = createStreamTrack(input, await checkStream(input.url.trim()));
  await library.addTracks([track]);
  showToast(`Added ${track.title}`);
}

export function playFrom(tracks: AudioTrack[], start: AudioTrack): void {
  player.playTracks(
    tracks.map(t => t.id),
    start.id,
  );
}

import { create } from 'zustand';
import { createApiClient } from './api/client';
import type { EngineTrack } from './audio/engine';
import { createNitroEngine } from './audio/nitroEngine';
import { createPlayer, type SavedPosition, type SavedQueue } from './audio/player';
import { createDownloadRepository } from './db/downloadRepository';
import { createLibraryRepository } from './db/libraryRepository';
import { migrate } from './db/migrations';
import { openDatabase } from './db/opSqlite';
import { createPreferenceRepository } from './db/preferenceRepository';
import { createDownloadManager } from './downloads/downloadManager';
import { nativeFiles } from './downloads/files';
import { fileUri } from './lib/paths';
import { createLibrary } from './state/libraryStore';
import { createSettings } from './state/settingsStore';
import { showToast } from './state/uiStore';
import type { AudioTrack, DownloadRecord } from './types/media';

/** Builds the app's long-lived objects once and connects them. */

const database = openDatabase();
export const preferences = createPreferenceRepository(database);
export const settings = createSettings(preferences);
export const api = createApiClient(settings.apiUrl);
export const library = createLibrary(createLibraryRepository(database), api);

export const useDownloads = create<{ records: Record<string, DownloadRecord> }>(() => ({ records: {} }));

export function artworkUri(track: AudioTrack): string | null {
  if (track.artworkPath) return fileUri(track.artworkPath);
  if (!track.artworkUrl) return null;
  if (/^https?:/.test(track.artworkUrl)) return track.artworkUrl;
  const base = settings.apiUrl();
  return base ? base + track.artworkUrl : null;
}

/** Prefers the imported or downloaded file over the network. */
export function playableUrl(track: AudioTrack): string | null {
  const download = useDownloads.getState().records[track.id];
  const path = track.localPath ?? (download?.status === 'completed' ? download.path : null);
  return path ? fileUri(path) : track.streamUrl;
}

function toEngineTrack(track: AudioTrack): EngineTrack | null {
  const url = playableUrl(track);
  if (!url) return null;
  const { id, title, artist, album, durationSeconds } = track;
  return { id, title, artist, album, durationSeconds, url, artworkUrl: artworkUri(track) };
}

const getTrack = (id: string) => library.useStore.getState().tracks[id];

export const player = createPlayer({
  engine: createNitroEngine(),
  getTrack,
  toEngineTrack,
  async loadSaved() {
    const [queue, position] = await Promise.all([
      preferences.get<SavedQueue>('queue'),
      preferences.get<SavedPosition>('position'),
    ]);
    return { queue, position };
  },
  saveQueue: queue => preferences.set('queue', queue),
  savePosition: position => preferences.set('position', position),
  onPlayed(id) {
    const track = getTrack(id);
    if (track) library.recordPlay(track);
  },
  onError: showToast,
});

export const downloads = createDownloadManager({
  repository: createDownloadRepository(database),
  files: nativeFiles,
  api,
  getTrack,
  resolveArtwork: artworkUri,
  onArtworkSaved: library.setArtworkPath,
  onChange(trackId, record) {
    const before = useDownloads.getState().records[trackId]?.status;
    useDownloads.setState(s => {
      const records = { ...s.records };
      if (record) records[trackId] = record;
      else delete records[trackId];
      return { records };
    });
    if (before !== record?.status && (record?.status === 'completed' || before === 'completed')) {
      player.refreshTrack(trackId);
    }
  },
});

let startup: Promise<void> | null = null;

/** Safe to call on every mount: Android can recreate the screen while this code keeps running. */
export function startServices(): Promise<void> {
  startup ??= (async () => {
    await migrate(database);
    await Promise.all([settings.load(), library.load()]);
    await downloads.restore();
    await player.start();
    // Network work must not hold up the first screen.
    library.refreshCatalog();
    library.refreshStaleVideos();
    preferences.pruneSearches(Date.now() - 86_400_000);
  })().catch(error => {
    startup = null;
    throw error;
  });
  return startup;
}

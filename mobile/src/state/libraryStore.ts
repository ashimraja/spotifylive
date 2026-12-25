import { create } from 'zustand';
import type { CatalogTrack } from '@shared/api';
import type { ApiClient } from '../api/client';
import type { LibraryRepository } from '../db/libraryRepository';
import { createId } from '../lib/id';
import {
  mediaKey,
  type AudioTrack,
  type MediaItem,
  type MediaKey,
  type Playlist,
  type YouTubeVideoRef,
} from '../types/media';

const DAY = 86_400_000;
/** YouTube's policy: stored metadata must be refreshed or deleted within 30 days. */
export const VIDEO_REFRESH_AFTER = 25 * DAY;
export const VIDEO_EXPIRES_AFTER = 30 * DAY;

export interface LibraryState {
  tracks: Record<string, AudioTrack>;
  /** Newest first. */
  trackIds: string[];
  videos: Record<string, YouTubeVideoRef>;
  favorites: MediaKey[];
  favoriteSet: ReadonlySet<MediaKey>;
  playlists: Playlist[];
  history: Array<{ key: MediaKey; playedAt: number }>;
  catalog: { status: 'idle' | 'loading' | 'ready' | 'error'; error: string | null };
  /** Goes up with each successful catalog load, so covers that failed offline try again. */
  catalogLoads: number;
}

export const fromCatalog = (t: CatalogTrack, addedAt: number): AudioTrack => ({
  kind: 'audio',
  id: t.id,
  source: 'catalog',
  title: t.title,
  artist: t.artist,
  album: t.album,
  durationSeconds: t.durationSeconds,
  streamUrl: t.streamUrl,
  localPath: null,
  mimeType: t.mimeType,
  sizeBytes: t.sizeBytes,
  artworkUrl: t.artworkPath,
  artworkPath: null,
  licenseName: t.license.name,
  licenseUrl: t.license.url,
  attribution: t.attribution,
  sourcePage: t.sourcePage,
  offlinePermission: t.offlinePermission,
  addedAt,
});

export function createLibrary(
  repository: LibraryRepository,
  api: Pick<ApiClient, 'tracks' | 'videos'>,
  now = Date.now,
) {
  const useStore = create<LibraryState>(() => ({
    tracks: {},
    trackIds: [],
    videos: {},
    favorites: [],
    favoriteSet: new Set(),
    playlists: [],
    history: [],
    catalog: { status: 'idle', error: null },
    catalogLoads: 0,
  }));
  const { getState: get, setState: set } = useStore;

  async function reloadTracks(): Promise<void> {
    const list = await repository.tracks();
    set({ tracks: Object.fromEntries(list.map(t => [t.id, t])), trackIds: list.map(t => t.id) });
  }
  async function reloadVideos(): Promise<void> {
    set({ videos: Object.fromEntries((await repository.videos()).map(v => [v.id, v])) });
  }
  const setFavorites = (favorites: MediaKey[]) => set({ favorites, favoriteSet: new Set(favorites) });

  /** A saved video needs its row before anything can point at it. */
  async function keepVideo(item: MediaItem): Promise<void> {
    if (item.kind !== 'youtube') return;
    await repository.saveVideo(item);
    set(s => ({ videos: { ...s.videos, [item.id]: item } }));
  }
  async function dropUnusedVideos(): Promise<void> {
    await repository.deleteUnreferencedVideos();
    await reloadVideos();
  }

  async function changePlaylist(id: string, change: (p: Playlist) => Partial<Playlist>): Promise<void> {
    const playlist = get().playlists.find(p => p.id === id);
    if (!playlist) return;
    const updated = { ...playlist, ...change(playlist), updatedAt: now() };
    await repository.savePlaylist(updated);
    set(s => ({ playlists: [updated, ...s.playlists.filter(p => p.id !== id)] }));
  }

  return {
    useStore,

    async load(): Promise<void> {
      await repository.expireVideoMetadata(now() - VIDEO_EXPIRES_AFTER);
      await Promise.all([reloadTracks(), reloadVideos()]);
      setFavorites(await repository.favorites());
      set({ playlists: await repository.playlists(), history: await repository.history() });
    },

    /** The last catalog stays available offline when this fails. */
    async refreshCatalog(): Promise<void> {
      if (get().catalog.status === 'loading') return;
      set({ catalog: { status: 'loading', error: null } });
      try {
        const { tracks } = await api.tracks();
        const time = now();
        await repository.replaceCatalog(tracks.map((t, i) => fromCatalog(t, time - i)));
        await reloadTracks();
        set({ catalog: { status: 'ready', error: null }, catalogLoads: get().catalogLoads + 1 });
      } catch (error) {
        set({ catalog: { status: 'error', error: error instanceof Error ? error.message : 'Could not load music.' } });
      }
    },

    async refreshStaleVideos(): Promise<void> {
      const stale = Object.values(get().videos).filter(
        v => v.title === null || v.fetchedAt < now() - VIDEO_REFRESH_AFTER,
      );
      try {
        for (let i = 0; i < stale.length; i += 50) {
          const { items } = await api.videos(stale.slice(i, i + 50).map(v => v.id));
          for (const v of items) {
            await repository.saveVideo({
              kind: 'youtube',
              id: v.videoId,
              title: v.title,
              channelTitle: v.channelTitle,
              thumbnailUrl: v.thumbnailUrl,
              durationSeconds: v.durationSeconds,
              fetchedAt: now(),
            });
          }
        }
        if (stale.length) await reloadVideos();
      } catch {
        // Tried again at the next start; expired details stay blank until then.
      }
    },

    resolve(key: MediaKey): MediaItem | undefined {
      const id = key.slice(key.indexOf(':') + 1);
      return key.startsWith('audio:') ? get().tracks[id] : get().videos[id];
    },

    async addTracks(tracks: AudioTrack[]): Promise<void> {
      for (const track of tracks) await repository.saveTrack(track);
      await reloadTracks();
    },
    async deleteTrack(id: string): Promise<void> {
      await repository.deleteTrack(id);
      const key: MediaKey = `audio:${id}`;
      await reloadTracks();
      setFavorites(get().favorites.filter(k => k !== key));
      set(s => ({
        history: s.history.filter(h => h.key !== key),
        playlists: s.playlists.map(p => (p.items.includes(key) ? { ...p, items: p.items.filter(k => k !== key) } : p)),
      }));
    },
    async setArtworkPath(id: string, path: string | null): Promise<void> {
      await repository.setTrackArtworkPath(id, path);
      set(s => (s.tracks[id] ? { tracks: { ...s.tracks, [id]: { ...s.tracks[id]!, artworkPath: path } } } : s));
    },

    async toggleFavorite(item: MediaItem): Promise<boolean> {
      const key = mediaKey(item);
      const liked = !get().favoriteSet.has(key);
      setFavorites(liked ? [key, ...get().favorites] : get().favorites.filter(k => k !== key));
      if (liked) await keepVideo(item);
      await repository.setFavorite(key, liked, now());
      if (!liked && item.kind === 'youtube') await dropUnusedVideos();
      return liked;
    },

    async createPlaylist(name: string, firstItem?: MediaItem): Promise<Playlist> {
      if (firstItem) await keepVideo(firstItem);
      const time = now();
      const playlist: Playlist = {
        id: createId('playlist'),
        name: name.trim(),
        createdAt: time,
        updatedAt: time,
        items: firstItem ? [mediaKey(firstItem)] : [],
      };
      await repository.savePlaylist(playlist);
      set(s => ({ playlists: [playlist, ...s.playlists] }));
      return playlist;
    },
    renamePlaylist: (id: string, name: string) => changePlaylist(id, () => ({ name: name.trim() })),
    async deletePlaylist(id: string): Promise<void> {
      await repository.deletePlaylist(id);
      set(s => ({ playlists: s.playlists.filter(p => p.id !== id) }));
      await dropUnusedVideos();
    },
    /** False when the playlist already has the item. */
    async addToPlaylist(id: string, item: MediaItem): Promise<boolean> {
      const key = mediaKey(item);
      if (
        get()
          .playlists.find(p => p.id === id)
          ?.items.includes(key)
      )
        return false;
      await keepVideo(item);
      await changePlaylist(id, p => ({ items: [...p.items, key] }));
      return true;
    },
    async removeFromPlaylist(id: string, key: MediaKey): Promise<void> {
      await changePlaylist(id, p => ({ items: p.items.filter(k => k !== key) }));
      if (key.startsWith('youtube:')) await dropUnusedVideos();
    },

    async recordPlay(item: MediaItem): Promise<void> {
      const key = mediaKey(item);
      const playedAt = now();
      await keepVideo(item);
      await repository.recordPlay(key, playedAt);
      set(s => ({ history: [{ key, playedAt }, ...s.history.filter(h => h.key !== key)].slice(0, 200) }));
    },
    async clearHistory(): Promise<void> {
      await repository.clearHistory();
      set({ history: [] });
      await dropUnusedVideos();
    },
  };
}

export type Library = ReturnType<typeof createLibrary>;

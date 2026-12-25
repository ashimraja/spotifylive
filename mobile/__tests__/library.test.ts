import { openDatabase } from '../src/db/opSqlite';
import { createDownloadRepository } from '../src/db/downloadRepository';
import { createLibraryRepository } from '../src/db/libraryRepository';
import { migrate, migrations } from '../src/db/migrations';
import { createPreferenceRepository } from '../src/db/preferenceRepository';
import { createLibrary, VIDEO_EXPIRES_AFTER } from '../src/state/libraryStore';
import { mediaKey } from '../src/types/media';
import { track, video } from './helpers/fixtures';

async function setup(now = () => 5000) {
  const db = openDatabase();
  await migrate(db);
  const repository = createLibraryRepository(db);
  const api = {
    tracks: jest.fn(async () => ({
      tracks: ['one', 'two'].map(id => ({
        id,
        title: id,
        artist: 'A',
        album: 'B',
        durationSeconds: 1,
        streamUrl: `https://x.example/${id}.mp3`,
        mimeType: 'audio/mpeg',
        sizeBytes: 1,
        artworkPath: `/artwork/${id}.png`,
        license: { name: 'CC0', url: 'https://cc.example' },
        attribution: 'A',
        sourcePage: 'https://x.example',
        offlinePermission: 'allowed' as const,
      })),
      total: 2,
    })),
    videos: jest.fn(async (ids: string[]) => ({
      items: ids.map(videoId => ({
        videoId,
        title: 'Fresh',
        channelTitle: 'C',
        thumbnailUrl: 'https://i.ytimg.com/x.jpg',
        durationSeconds: 5,
      })),
      fetchedAt: new Date(0).toISOString(),
    })),
  };
  const open = () => createLibrary(repository, api, now);
  return { db, repository, api, open, library: open() };
}

describe('migrations', () => {
  test('run once and record the version', async () => {
    const { db } = await setup();
    await migrate(db);
    expect(await db.query('PRAGMA user_version')).toEqual([{ user_version: migrations.length }]);
  });
});

describe('library', () => {
  test('everything the user saves survives a restart', async () => {
    const t = await setup();
    const song = track('a');
    const clip = video('v1');
    await t.library.addTracks([song]);
    await t.library.toggleFavorite(song);
    const list = await t.library.createPlaylist('  Night drive ', song);
    await t.library.addToPlaylist(list.id, clip);
    await t.library.renamePlaylist(list.id, 'Late drive');
    await t.library.recordPlay(clip);

    const again = t.open();
    await again.load();
    const state = again.useStore.getState();
    expect(state.tracks.a).toEqual(song);
    expect(state.favorites).toEqual(['audio:a']);
    expect(state.playlists).toMatchObject([{ name: 'Late drive', items: ['audio:a', 'youtube:v1'] }]);
    expect(state.history).toEqual([{ key: 'youtube:v1', playedAt: 5000 }]);
    expect(state.videos.v1).toEqual(clip);
  });

  test('a playlist holds an item once', async () => {
    const { library } = await setup();
    const list = await library.createPlaylist('Mix', video('v1'));
    expect(await library.addToPlaylist(list.id, video('v1'))).toBe(false);
    expect(library.useStore.getState().playlists[0]!.items).toHaveLength(1);
  });

  test('deleting a song removes it from playlists, favorites and history', async () => {
    const t = await setup();
    const song = track('a', { source: 'stream' });
    await t.library.addTracks([song]);
    await t.library.toggleFavorite(song);
    await t.library.createPlaylist('Mix', song);
    await t.library.recordPlay(song);
    await t.library.deleteTrack('a');
    const again = t.open();
    await again.load();
    for (const state of [t.library.useStore.getState(), again.useStore.getState()]) {
      expect(state).toMatchObject({ tracks: {}, favorites: [], history: [], playlists: [{ items: [] }] });
    }
  });

  test('refreshing the catalog keeps imports and offline artwork', async () => {
    const t = await setup();
    await t.library.addTracks([
      track('mine', { source: 'import', localPath: 'imports/mine.mp3', streamUrl: null, offlinePermission: 'owned' }),
    ]);
    await t.library.refreshCatalog();
    await t.library.setArtworkPath('one', 'artwork/one.img');
    await t.library.refreshCatalog();
    const { tracks, trackIds, catalog } = t.library.useStore.getState();
    expect(Object.keys(tracks).sort()).toEqual(['mine', 'one', 'two']);
    expect(trackIds.indexOf('one')).toBeLessThan(trackIds.indexOf('two'));
    expect(tracks.one!.artworkPath).toBe('artwork/one.img');
    expect(catalog.status).toBe('ready');
  });

  test('a failed refresh keeps the last catalog', async () => {
    const t = await setup();
    await t.library.refreshCatalog();
    t.api.tracks.mockRejectedValueOnce(new Error('No connection'));
    await t.library.refreshCatalog();
    expect(t.library.useStore.getState()).toMatchObject({
      trackIds: ['one', 'two'],
      catalog: { status: 'error', error: 'No connection' },
    });
  });

  test('YouTube details older than 30 days are erased, then fetched again', async () => {
    const t = await setup(() => VIDEO_EXPIRES_AFTER + 2000);
    const clip = video('v1', { fetchedAt: 1000 });
    await t.library.toggleFavorite(clip);
    const again = t.open();
    await again.load();
    expect(again.useStore.getState().videos.v1).toMatchObject({ title: null, thumbnailUrl: null });
    await again.refreshStaleVideos();
    expect(again.useStore.getState().videos.v1!.title).toBe('Fresh');
  });

  test('YouTube details are deleted once nothing refers to them', async () => {
    const { library, repository } = await setup();
    await library.toggleFavorite(video('v1'));
    await library.toggleFavorite(video('v1'));
    expect(await repository.videos()).toEqual([]);
    expect(library.useStore.getState().videos).toEqual({});
  });
});

test('downloads and preferences round-trip', async () => {
  const { db, library } = await setup();
  await library.addTracks([track('a')]);
  const downloads = createDownloadRepository(db);
  const record = {
    trackId: 'a',
    status: 'completed' as const,
    bytesWritten: 9,
    bytesTotal: 9,
    path: 'downloads/a.mp3',
    error: null,
    updatedAt: 3,
  };
  await downloads.save({ ...record, status: 'downloading', path: null });
  await downloads.save(record);
  expect(await downloads.all()).toEqual([record]);

  const preferences = createPreferenceRepository(db);
  await preferences.set('queue', { order: ['a'] });
  expect(await preferences.get('queue')).toEqual({ order: ['a'] });
  const response = { items: [], nextPageToken: null, fetchedAt: '' };
  await preferences.cacheSearch('moon', '', response, 100);
  expect(await preferences.cachedSearch('moon', '', 99)).toEqual(response);
  expect(await preferences.cachedSearch('moon', '', 100)).toBeNull();
  await preferences.pruneSearches(100);
  expect(await preferences.cachedSearch('moon', '', 0)).toBeNull();
});

test('media keys tell the two types apart', () => {
  expect([mediaKey(track('x')), mediaKey(video('x'))]).toEqual(['audio:x', 'youtube:x']);
});

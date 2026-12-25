import type { AudioEngine, EngineListener, EngineSnapshot, EngineTrack } from '../src/audio/engine';
import { createPlayer, type SavedPosition, type SavedQueue } from '../src/audio/player';
import { track } from './helpers/fixtures';

const ids = ['a', 'b', 'c'];

function setup(
  options: { queue?: SavedQueue; position?: SavedPosition; native?: EngineSnapshot; missing?: string[] } = {},
) {
  let listener!: EngineListener;
  const calls: string[] = [];
  const log =
    (name: string) =>
    async (...args: unknown[]) => {
      calls.push([name, ...args].join(' '));
    };
  const engine: AudioEngine = {
    configure: async l => {
      listener = l;
    },
    snapshot: async () => options.native ?? null,
    load: async (tracks: EngineTrack[], index: number) => log('load')(tracks.map(t => t.id).join(), index),
    rearrange: async (tracks, currentId) => log('rearrange')(tracks.map(t => t.id).join(), currentId),
    update: async tracks => log('update')(tracks.map(t => t.url).join()),
    play: log('play'),
    pause: log('pause'),
    next: log('next'),
    previous: log('previous'),
    jumpTo: log('jumpTo'),
    seek: log('seek'),
    setRepeat: log('repeat'),
  };
  const saved = { queue: options.queue ?? null, position: options.position ?? null };
  const played: string[] = [];
  const errors: string[] = [];
  const player = createPlayer({
    engine,
    getTrack: id => (options.missing?.includes(id) ? undefined : track(id)),
    toEngineTrack: t => ({
      id: t.id,
      title: t.title,
      artist: t.artist,
      album: t.album,
      durationSeconds: 180,
      url: t.streamUrl!,
      artworkUrl: null,
    }),
    loadSaved: async () => ({ ...saved }),
    saveQueue: async q => {
      saved.queue = q;
    },
    savePosition: async p => {
      saved.position = p;
    },
    onPlayed: id => played.push(id),
    onError: m => errors.push(m),
  });
  const settle = () => new Promise(resolve => setImmediate(resolve));
  return { player, calls, saved, played, errors, settle, native: () => listener };
}

describe('player', () => {
  test('plays a list from the chosen song', async () => {
    const t = setup();
    await t.player.start();
    t.player.playTracks(ids, 'b');
    await t.settle();
    expect(t.calls).toEqual(['repeat off', 'load a,b,c 1', 'play']);
    expect(t.player.useStore.getState().status).toBe('loading');
    t.native().onStatus('playing');
    expect(t.player.useStore.getState().status).toBe('playing');
  });

  test('follows the native player to the next song and saves it', async () => {
    const t = setup();
    await t.player.start();
    t.player.playTracks(ids, 'a');
    t.native().onStatus('playing');
    t.native().onTrack('b');
    expect(t.player.useStore.getState().queue.currentId).toBe('b');
    expect(t.saved.queue?.currentId).toBe('b');
    expect(t.saved.position).toEqual({ trackId: 'b', seconds: 0 });
  });

  test('records a play once, after three seconds of listening', async () => {
    const t = setup();
    await t.player.start();
    t.player.playTracks(ids, 'a');
    t.native().onStatus('playing');
    t.native().onProgress(2, 180);
    expect(t.played).toEqual([]);
    t.native().onProgress(3, 180);
    t.native().onProgress(4, 180);
    expect(t.played).toEqual(['a']);
  });

  test('restores the queue, position and modes after a restart, paused', async () => {
    const t = setup({
      queue: { order: ['c', 'gone', 'a'], original: ['a', 'gone', 'c'], currentId: 'a', shuffled: true, repeat: 'all' },
      position: { trackId: 'a', seconds: 42 },
      missing: ['gone'],
    });
    await t.player.start();
    expect(t.calls).toEqual(['repeat all', 'load c,a 1', 'seek 42']);
    expect(t.player.useStore.getState()).toMatchObject({
      status: 'paused',
      repeat: 'all',
      queue: { order: ['c', 'a'], currentId: 'a', shuffled: true },
    });
    expect(t.player.useProgress.getState().position).toBe(42);
  });

  test('adopts a native player that kept running instead of restarting the song', async () => {
    const t = setup({
      queue: { order: ids, original: ids, currentId: 'a', shuffled: false, repeat: 'off' },
      native: { trackId: 'b', status: 'playing', positionSeconds: 12, durationSeconds: 180 },
    });
    await t.player.start();
    expect(t.calls).toEqual(['repeat off']);
    expect(t.player.useStore.getState()).toMatchObject({ status: 'playing', queue: { currentId: 'b' } });
  });

  test('play after the queue has ended starts again from the first song', async () => {
    const t = setup();
    await t.player.start();
    t.player.playTracks(ids, 'c');
    await t.settle();
    t.native().onStatus('playing');
    t.native().onStatus('ended');
    t.calls.length = 0;
    t.player.toggle();
    await t.settle();
    expect(t.calls).toEqual(['load a,b,c 0', 'play']);
  });

  test('queue edits leave the current song alone', async () => {
    const t = setup();
    await t.player.start();
    t.player.playTracks(ids, 'a');
    await t.settle();
    t.calls.length = 0;
    t.player.playNext(['c']);
    t.player.removeFromQueue('b');
    await t.settle();
    expect(t.calls.at(-1)).toBe('rearrange a,c a');
    expect(t.calls.some(c => c.startsWith('load'))).toBe(false);
  });

  test('forgetting the current song moves on to the next one', async () => {
    const t = setup();
    await t.player.start();
    t.player.playTracks(ids, 'b');
    await t.settle();
    t.native().onStatus('playing');
    t.calls.length = 0;
    await t.player.forget('b');
    expect(t.calls).toEqual(['pause', 'load a,c 1', 'play']);
    expect(t.player.useStore.getState().queue.currentId).toBe('c');
  });

  test('forgetting the only song empties the player', async () => {
    const t = setup();
    await t.player.start();
    t.player.playTracks(['a']);
    await t.player.forget('a');
    expect(t.player.useStore.getState()).toMatchObject({ status: 'idle', queue: { currentId: null, order: [] } });
  });

  test('explains a playback error', async () => {
    const t = setup();
    await t.player.start();
    t.player.playTracks(ids, 'a');
    t.native().onStatus('error');
    expect(t.errors[0]).toContain('Song a');
  });

  test('cycles repeat off, all, one', async () => {
    const t = setup();
    await t.player.start();
    const seen = [0, 1, 2].map(() => {
      t.player.cycleRepeat();
      return t.player.useStore.getState().repeat;
    });
    expect(seen).toEqual(['all', 'one', 'off']);
  });
});

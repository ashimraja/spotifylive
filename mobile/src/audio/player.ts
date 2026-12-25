import { create } from 'zustand';
import type { AudioTrack } from '../types/media';
import type { AudioEngine, EngineStatus, EngineTrack, RepeatMode } from './engine';
import * as Queue from './queue';

export type PlayerStatus = 'idle' | 'loading' | 'playing' | 'paused';

export interface PlayerState {
  queue: Queue.QueueState;
  status: PlayerStatus;
  repeat: RepeatMode;
}

export interface SavedQueue {
  order: string[];
  original: string[];
  currentId: string | null;
  shuffled: boolean;
  repeat: RepeatMode;
}

export interface SavedPosition {
  trackId: string;
  seconds: number;
}

interface Dependencies {
  engine: AudioEngine;
  getTrack(id: string): AudioTrack | undefined;
  toEngineTrack(track: AudioTrack): EngineTrack | null;
  loadSaved(): Promise<{ queue: SavedQueue | null; position: SavedPosition | null }>;
  saveQueue(queue: SavedQueue): Promise<void>;
  savePosition(position: SavedPosition): Promise<void>;
  onPlayed(trackId: string): void;
  onError(message: string): void;
}

/** A track counts as played after this long, so skipping through a list leaves no history. */
const PLAYED_AFTER_SECONDS = 3;
const SAVE_EVERY_SECONDS = 5;

export function createPlayer(deps: Dependencies) {
  const { engine } = deps;
  const useStore = create<PlayerState>(() => ({ queue: Queue.emptyQueue, status: 'idle', repeat: 'off' }));
  // Separate, because this changes every second and most components do not care.
  const useProgress = create(() => ({ position: 0, duration: 0 }));

  let ended = false;
  let countedAsPlayed: string | null = null;
  let lastSavedPosition = -1;
  let commands: Promise<unknown> = Promise.resolve();

  /** Runs engine commands one at a time, so quick taps cannot overlap. */
  function run(command: () => Promise<unknown>): Promise<void> {
    const next = commands.then(command).then(
      () => {},
      error => {
        console.warn('Audio engine:', error);
        deps.onError('Playback ran into a problem. Try again.');
      },
    );
    commands = next;
    return next;
  }

  const current = () => useStore.getState().queue.currentId;
  const engineTracks = (ids: string[]) =>
    ids.flatMap(id => {
      const track = deps.getTrack(id);
      const mapped = track && deps.toEngineTrack(track);
      return mapped ? [mapped] : [];
    });

  function saveQueue(): void {
    const { queue, repeat } = useStore.getState();
    deps.saveQueue({ ...queue, repeat }).catch(() => {});
  }

  function savePosition(): void {
    const trackId = current();
    if (!trackId) return;
    const { position } = useProgress.getState();
    lastSavedPosition = position;
    deps.savePosition({ trackId, seconds: position }).catch(() => {});
  }

  function setCurrent(trackId: string): void {
    const { queue } = useStore.getState();
    if (queue.currentId === trackId || !queue.order.includes(trackId)) return;
    useStore.setState({ queue: { ...queue, currentId: trackId } });
    useProgress.setState({ position: 0, duration: deps.getTrack(trackId)?.durationSeconds ?? 0 });
    countedAsPlayed = null;
    ended = false;
    saveQueue();
    savePosition();
  }

  function onStatus(status: EngineStatus): void {
    if (current() === null) return;
    if (status === 'error') {
      const title = deps.getTrack(current()!)?.title;
      deps.onError(`Can't play "${title}". Check your connection or the file.`);
    }
    ended = status === 'ended';
    const next: PlayerStatus = status === 'playing' ? 'playing' : status === 'buffering' ? 'loading' : 'paused';
    if (next !== useStore.getState().status) useStore.setState({ status: next });
    if (next === 'paused') savePosition();
  }

  function onProgress(position: number, duration: number): void {
    const id = current();
    if (!id) return;
    useProgress.setState(p => ({ position, duration: duration > 0 ? duration : p.duration }));
    if (useStore.getState().status === 'playing' && position >= PLAYED_AFTER_SECONDS && countedAsPlayed !== id) {
      countedAsPlayed = id;
      deps.onPlayed(id);
    }
    if (Math.abs(position - lastSavedPosition) >= SAVE_EVERY_SECONDS) savePosition();
  }

  /** Applies a queue edit to the store and then to the native queue around the current track. */
  function edit(change: (q: Queue.QueueState) => Queue.QueueState): void {
    const before = useStore.getState().queue;
    const after = change(before);
    if (after === before) return;
    useStore.setState({ queue: after });
    saveQueue();
    run(async () => {
      const { queue } = useStore.getState();
      if (queue.currentId) await engine.rearrange(engineTracks(queue.order), queue.currentId);
    });
  }

  function playTracks(ids: string[], startId?: string, options: { shuffle?: boolean } = {}): void {
    const playable = engineTracks(ids).map(t => t.id);
    if (playable.length === 0) {
      deps.onError('Nothing here can be played.');
      return;
    }
    const shuffled = options.shuffle ?? useStore.getState().queue.shuffled;
    const start = startId && playable.includes(startId) ? startId : undefined;
    const queue = Queue.startQueue(playable, start, shuffled);
    useStore.setState({ queue, status: 'loading' });
    useProgress.setState({ position: 0, duration: deps.getTrack(queue.currentId!)?.durationSeconds ?? 0 });
    countedAsPlayed = null;
    ended = false;
    saveQueue();
    savePosition();
    run(async () => {
      await engine.load(engineTracks(queue.order), queue.order.indexOf(queue.currentId!));
      await engine.play();
    });
  }

  return {
    useStore,
    useProgress,

    async start(): Promise<void> {
      await engine.configure({ onTrack: setCurrent, onStatus, onProgress });
      const saved = await deps.loadSaved();
      const repeat = saved.queue?.repeat ?? 'off';
      useStore.setState({ repeat });
      await engine.setRepeat(repeat);
      if (!saved.queue) return;

      const exists = (id: string) => {
        const track = deps.getTrack(id);
        return track !== undefined && deps.toEngineTrack(track) !== null;
      };
      const order = saved.queue.order.filter(exists);
      const original = saved.queue.original.filter(exists);
      const native = await engine.snapshot();

      // The Android service may have kept playing while the interface was gone.
      if (native && order.includes(native.trackId)) {
        useStore.setState({ queue: { order, original, currentId: native.trackId, shuffled: saved.queue.shuffled } });
        useProgress.setState({ position: native.positionSeconds, duration: native.durationSeconds });
        onStatus(native.status);
        return;
      }

      const currentId =
        saved.queue.currentId && order.includes(saved.queue.currentId) ? saved.queue.currentId : order[0];
      if (!currentId) {
        useStore.setState({ queue: { ...Queue.emptyQueue, shuffled: saved.queue.shuffled } });
        return;
      }
      const position = saved.position?.trackId === currentId ? saved.position.seconds : 0;
      useStore.setState({ queue: { order, original, currentId, shuffled: saved.queue.shuffled }, status: 'paused' });
      useProgress.setState({ position, duration: deps.getTrack(currentId)!.durationSeconds });
      await run(async () => {
        await engine.load(engineTracks(order), order.indexOf(currentId));
        if (position > 0) await engine.seek(position);
      });
    },

    playTracks,

    toggle(): void {
      const { status, queue } = useStore.getState();
      if (!queue.currentId) return;
      if (status === 'playing' || status === 'loading') run(() => engine.pause());
      else if (ended) playTracks(queue.original, queue.shuffled ? undefined : queue.original[0]);
      else run(() => engine.play());
    },
    pause(): void {
      const { status } = useStore.getState();
      if (status === 'playing' || status === 'loading') run(() => engine.pause());
    },
    next: () => run(() => engine.next()),
    previous: () => run(() => engine.previous()),
    jumpTo(trackId: string): void {
      if (trackId === current()) return;
      run(async () => {
        await engine.jumpTo(trackId);
        await engine.play();
      });
    },
    seek(seconds: number): void {
      useProgress.setState({ position: seconds });
      run(() => engine.seek(seconds));
    },
    toggleShuffle: () => edit(q => Queue.setShuffled(q, !q.shuffled)),
    cycleRepeat(): void {
      const order: RepeatMode[] = ['off', 'all', 'one'];
      const repeat = order[(order.indexOf(useStore.getState().repeat) + 1) % order.length]!;
      useStore.setState({ repeat });
      saveQueue();
      run(() => engine.setRepeat(repeat));
    },

    playNext(ids: string[]): void {
      if (current() === null) playTracks(ids);
      else
        edit(q =>
          Queue.playNext(
            q,
            engineTracks(ids).map(t => t.id),
          ),
        );
    },
    addToQueue(ids: string[]): void {
      if (current() === null) playTracks(ids);
      else
        edit(q =>
          Queue.addToEnd(
            q,
            engineTracks(ids).map(t => t.id),
          ),
        );
    },
    removeFromQueue: (id: string) => edit(q => Queue.removeFromQueue(q, id)),
    moveInQueue: (id: string, offset: -1 | 1) => edit(q => Queue.moveInQueue(q, id, offset)),
    clearUpcoming: () => edit(Queue.clearUpcoming),

    /** Points the native queue at a track's new address, for example its downloaded file. */
    refreshTrack(id: string): void {
      if (!useStore.getState().queue.order.includes(id)) return;
      run(async () => {
        const tracks = engineTracks([id]);
        if (tracks.length) await engine.update(tracks);
      });
    },
    /** Call before a track is deleted, so nothing keeps playing a missing file. */
    async forget(id: string): Promise<void> {
      const { queue } = useStore.getState();
      if (!queue.order.includes(id)) return;
      if (id !== queue.currentId) {
        edit(q => Queue.removeFromQueue(q, id));
        return;
      }
      const at = queue.order.indexOf(id);
      const rest = queue.order.filter(x => x !== id);
      const nextId = rest[at] ?? rest[0] ?? null;
      const wasPlaying = useStore.getState().status === 'playing';
      useStore.setState({
        queue: { ...queue, order: rest, original: queue.original.filter(x => x !== id), currentId: nextId },
        status: nextId ? 'paused' : 'idle',
      });
      useProgress.setState({ position: 0, duration: nextId ? deps.getTrack(nextId)?.durationSeconds ?? 0 : 0 });
      saveQueue();
      await run(async () => {
        await engine.pause();
        if (!nextId) return;
        await engine.load(engineTracks(rest), rest.indexOf(nextId));
        if (wasPlaying) await engine.play();
      });
    },
    savePosition,
  };
}

export type Player = ReturnType<typeof createPlayer>;

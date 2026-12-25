/**
 * What the app needs from a native audio player. Everything outside
 * nitroEngine.ts depends on this interface, so the library can be replaced.
 */
export interface EngineTrack {
  id: string;
  title: string;
  artist: string;
  album: string;
  durationSeconds: number;
  /** https or file address. */
  url: string;
  artworkUrl: string | null;
}

export type EngineStatus = 'playing' | 'paused' | 'buffering' | 'ended' | 'error' | 'stopped';
export type RepeatMode = 'off' | 'all' | 'one';

export interface EngineSnapshot {
  trackId: string;
  status: EngineStatus;
  positionSeconds: number;
  durationSeconds: number;
}

export interface EngineListener {
  onTrack(trackId: string): void;
  onStatus(status: EngineStatus): void;
  onProgress(positionSeconds: number, durationSeconds: number): void;
}

export interface AudioEngine {
  configure(listener: EngineListener): Promise<void>;
  /** What the native player is doing now; it can outlive the JavaScript side. */
  snapshot(): Promise<EngineSnapshot | null>;
  /** Replaces the queue and makes `index` current, without starting playback. */
  load(tracks: EngineTrack[], index: number): Promise<void>;
  /** Changes what surrounds the current track without interrupting it. */
  rearrange(tracks: EngineTrack[], currentId: string): Promise<void>;
  /** Refreshes addresses and artwork, for example once a track is downloaded. */
  update(tracks: EngineTrack[]): Promise<void>;
  play(): Promise<void>;
  pause(): Promise<void>;
  next(): Promise<void>;
  previous(): Promise<void>;
  jumpTo(trackId: string): Promise<void>;
  seek(seconds: number): Promise<void>;
  setRepeat(mode: RepeatMode): Promise<void>;
}

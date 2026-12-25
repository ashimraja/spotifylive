import { PlayerQueue, TrackPlayer, type TrackItem, type TrackPlayerState } from 'react-native-nitro-player';
import type { AudioEngine, EngineStatus, EngineTrack } from './engine';

const QUEUE_NAME = 'Queue';

const toItem = (t: EngineTrack): TrackItem => ({
  id: t.id,
  title: t.title,
  artist: t.artist,
  album: t.album,
  duration: t.durationSeconds,
  url: t.url,
  artwork: t.artworkUrl,
});

/** Media3 on Android and AVPlayer on iOS, through react-native-nitro-player (MIT). */
export function createNitroEngine(): AudioEngine {
  let playlistId: string | null = PlayerQueue.getCurrentPlaylistId();

  const statusOf = (state: TrackPlayerState): EngineStatus => state;

  return {
    async configure(listener) {
      await TrackPlayer.configure({
        showInNotification: true,
        androidAutoEnabled: false,
        carPlayEnabled: false,
        androidAudioFocus: 'pause',
        androidShowRemoteSkipButtons: false,
        androidNotificationIcon: 'ic_notification',
      });
      TrackPlayer.onChangeTrack(track => listener.onTrack(track.id));
      TrackPlayer.onPlaybackStateChange((state, reason) => {
        if (state === 'stopped' && reason === 'end') listener.onStatus('ended');
        else if (state === 'stopped' && reason === 'error') listener.onStatus('error');
        else listener.onStatus(statusOf(state));
      });
      TrackPlayer.onPlaybackProgressChange((position, duration) => listener.onProgress(position, duration));
      TrackPlayer.onSeek((position, duration) => listener.onProgress(position, duration));
    },

    async snapshot() {
      const state = await TrackPlayer.getState();
      if (!state.currentTrack) return null;
      playlistId = state.currentPlaylistId;
      return {
        trackId: state.currentTrack.id,
        status: statusOf(state.currentState),
        positionSeconds: state.currentPosition,
        durationSeconds: state.totalDuration,
      };
    },

    async load(tracks, index) {
      const old = PlayerQueue.getAllPlaylists().map(p => p.id);
      const id = await PlayerQueue.createPlaylist(QUEUE_NAME);
      await PlayerQueue.addTracksToPlaylist(id, tracks.map(toItem));
      await PlayerQueue.loadPlaylist(id, index);
      playlistId = id;
      // The library keeps playlists on disk, so earlier queues have to be removed.
      await Promise.all(old.map(oldId => PlayerQueue.deletePlaylist(oldId).catch(() => {})));
    },

    async rearrange(tracks, currentId) {
      if (!playlistId) return;
      const id = playlistId;
      const others =
        PlayerQueue.getPlaylist(id)
          ?.tracks.map(t => t.id)
          .filter(t => t !== currentId) ?? [];
      const at = tracks.findIndex(t => t.id === currentId);
      if (others.length) await PlayerQueue.removeTracksFromPlaylist(id, others);
      if (at > 0) await PlayerQueue.addTracksToPlaylist(id, tracks.slice(0, at).map(toItem), 0);
      if (at < tracks.length - 1) await PlayerQueue.addTracksToPlaylist(id, tracks.slice(at + 1).map(toItem));
    },

    update: tracks => TrackPlayer.updateTracks(tracks.map(toItem)),
    play: () => TrackPlayer.play(),
    pause: () => TrackPlayer.pause(),
    next: () => TrackPlayer.skipToNext(),
    previous: () => TrackPlayer.skipToPrevious(),
    jumpTo: trackId => TrackPlayer.playSong(trackId, playlistId ?? undefined),
    seek: seconds => TrackPlayer.seek(seconds),
    setRepeat: mode => TrackPlayer.setRepeatMode(mode === 'one' ? 'track' : mode === 'all' ? 'Playlist' : 'off'),
  };
}

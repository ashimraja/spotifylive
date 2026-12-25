import { createNavigationContainerRef, type NavigatorScreenParams } from '@react-navigation/native';
import type { YouTubeVideoRef } from '../types/media';

export type Collection = { type: 'album' | 'artist'; name: string } | { type: 'favorites' };

/** Every tab has its own stack with these screens, so the tab bar and mini-player stay visible. */
export type TabStackParams = {
  Home: undefined;
  Search: undefined;
  Library: undefined;
  Playlists: undefined;
  Playlist: { id: string };
  Collection: Collection;
  Downloads: undefined;
  RecentlyPlayed: undefined;
  Settings: undefined;
};

export type TabParams = {
  HomeTab: NavigatorScreenParams<TabStackParams> | undefined;
  SearchTab: NavigatorScreenParams<TabStackParams> | undefined;
  LibraryTab: NavigatorScreenParams<TabStackParams> | undefined;
  PlaylistsTab: NavigatorScreenParams<TabStackParams> | undefined;
};

export type RootParams = {
  Tabs: NavigatorScreenParams<TabParams> | undefined;
  NowPlaying: undefined;
  Queue: undefined;
  Video: { video: YouTubeVideoRef };
};

export const navigationRef = createNavigationContainerRef<RootParams>();

export const openVideo = (video: YouTubeVideoRef): void => {
  if (navigationRef.isReady()) navigationRef.navigate('Video', { video });
};
export const openNowPlaying = (): void => {
  if (navigationRef.isReady()) navigationRef.navigate('NowPlaying');
};
export const openCollection = (collection: Collection): void => {
  if (navigationRef.isReady()) {
    navigationRef.navigate('Tabs', {
      screen: 'LibraryTab',
      params: { screen: 'Collection', params: collection, initial: false },
    });
  }
};

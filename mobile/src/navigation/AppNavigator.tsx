import { BottomTabBar, createBottomTabNavigator, type BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { DarkTheme, DefaultTheme, NavigationContainer, type NavigatorScreenParams } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useMemo } from 'react';
import { View } from 'react-native';
import { House, Library, ListMusic, Search, type LucideIcon } from '../components/icons';
import { MiniPlayer } from '../components/MiniPlayer';
import { DownloadsScreen } from '../screens/DownloadsScreen';
import { HomeScreen } from '../screens/HomeScreen';
import { CollectionScreen, PlaylistScreen } from '../screens/ItemListScreen';
import { LibraryScreen } from '../screens/LibraryScreen';
import { NowPlayingScreen } from '../screens/NowPlayingScreen';
import { PlaylistsScreen } from '../screens/PlaylistsScreen';
import { QueueScreen } from '../screens/QueueScreen';
import { RecentlyPlayedScreen } from '../screens/RecentlyPlayedScreen';
import { SearchScreen } from '../screens/SearchScreen';
import { SettingsScreen } from '../screens/SettingsScreen';
import { VideoScreen } from '../screens/VideoScreen';
import { fonts, useTheme } from '../theme/theme';
import { navigationRef, type RootParams, type TabParams, type TabStackParams } from './navigation';

const Root = createNativeStackNavigator<RootParams>();
const Tabs = createBottomTabNavigator<TabParams>();
const Stack = createNativeStackNavigator<TabStackParams>();

type FirstScreen = 'Home' | 'Search' | 'Library' | 'Playlists';

function createTab(first: FirstScreen) {
  return function TabStack() {
    return (
      <Stack.Navigator initialRouteName={first} screenOptions={{ headerShown: false }}>
        <Stack.Screen name="Home" component={HomeScreen} />
        <Stack.Screen name="Search" component={SearchScreen} />
        <Stack.Screen name="Library" component={LibraryScreen} />
        <Stack.Screen name="Playlists" component={PlaylistsScreen} />
        <Stack.Screen name="Playlist" component={PlaylistScreen} />
        <Stack.Screen name="Collection" component={CollectionScreen} />
        <Stack.Screen name="Downloads" component={DownloadsScreen} />
        <Stack.Screen name="RecentlyPlayed" component={RecentlyPlayedScreen} />
        <Stack.Screen name="Settings" component={SettingsScreen} />
      </Stack.Navigator>
    );
  };
}

const HomeTab = createTab('Home');
const SearchTab = createTab('Search');
const LibraryTab = createTab('Library');
const PlaylistsTab = createTab('Playlists');

const tab = (label: string, Icon: LucideIcon) => ({
  tabBarLabel: label,
  tabBarIcon: ({ color }: { color: string }) => <Icon size={22} color={color} />,
});

function PlayerTabBar(props: BottomTabBarProps) {
  const theme = useTheme();
  return (
    <View style={{ backgroundColor: theme.bg }}>
      <MiniPlayer />
      <BottomTabBar {...props} />
    </View>
  );
}

const renderTabBar = (props: BottomTabBarProps) => <PlayerTabBar {...props} />;

function TabNavigator(_: { route: { params?: NavigatorScreenParams<TabParams> } }) {
  const theme = useTheme();
  return (
    <Tabs.Navigator
      tabBar={renderTabBar}
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: theme.accent,
        tabBarInactiveTintColor: theme.muted,
        tabBarLabelStyle: { fontFamily: fonts.semibold, fontSize: 11 },
        tabBarStyle: { backgroundColor: theme.bg, borderTopWidth: 0, elevation: 0 },
        tabBarHideOnKeyboard: true,
      }}
    >
      <Tabs.Screen name="HomeTab" component={HomeTab} options={tab('Home', House)} />
      <Tabs.Screen name="SearchTab" component={SearchTab} options={tab('Search', Search)} />
      <Tabs.Screen name="LibraryTab" component={LibraryTab} options={tab('Library', Library)} />
      <Tabs.Screen name="PlaylistsTab" component={PlaylistsTab} options={tab('Playlists', ListMusic)} />
    </Tabs.Navigator>
  );
}

export function AppNavigator() {
  const theme = useTheme();
  const navigationTheme = useMemo(() => {
    const base = theme.dark ? DarkTheme : DefaultTheme;
    return {
      ...base,
      colors: { ...base.colors, background: theme.bg, card: theme.bg, primary: theme.accent, text: theme.text },
    };
  }, [theme]);
  return (
    <NavigationContainer ref={navigationRef} theme={navigationTheme}>
      <Root.Navigator screenOptions={{ headerShown: false }}>
        <Root.Screen name="Tabs" component={TabNavigator} />
        <Root.Screen
          name="NowPlaying"
          component={NowPlayingScreen}
          options={{ animation: 'slide_from_bottom', gestureDirection: 'vertical' }}
        />
        <Root.Screen name="Queue" component={QueueScreen} />
        <Root.Screen name="Video" component={VideoScreen} />
      </Root.Navigator>
    </NavigationContainer>
  );
}

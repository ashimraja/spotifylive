import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, AppState, StatusBar, StyleSheet, View } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { CircleAlert } from './src/components/icons';
import { SheetHost } from './src/components/Sheets';
import { ToastHost } from './src/components/Toast';
import { Notice } from './src/components/ui';
import { AppNavigator } from './src/navigation/AppNavigator';
import { library, player, startServices } from './src/services';
import { ThemeProvider, useTheme } from './src/theme/theme';

function Shell() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const [state, setState] = useState<'starting' | 'ready' | 'failed'>('starting');

  const start = useCallback(() => {
    setState('starting');
    startServices().then(
      () => setState('ready'),
      error => {
        console.error('Startup failed:', error);
        setState('failed');
      },
    );
  }, []);
  useEffect(start, [start]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', next => {
      if (next !== 'active') player.savePosition();
      else if (library.useStore.getState().catalog.status === 'error') library.refreshCatalog();
    });
    return () => subscription.remove();
  }, []);

  return (
    <View style={[s.fill, { backgroundColor: theme.bg }]}>
      <StatusBar barStyle={theme.dark ? 'light-content' : 'dark-content'} />
      {state === 'ready' && <AppNavigator />}
      {state === 'starting' && (
        <View style={s.center}>
          <ActivityIndicator size="large" color={theme.accent} />
        </View>
      )}
      {state === 'failed' && (
        <View style={s.center}>
          <Notice
            icon={CircleAlert}
            title="Your library didn't open"
            action={{ label: 'Try again', onPress: start }}
            message="Free some storage or restart the app. Nothing has been deleted."
          />
        </View>
      )}
      <SheetHost />
      <ToastHost bottom={insets.bottom + 150} />
    </View>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <Shell />
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

const s = StyleSheet.create({
  fill: { flex: 1 },
  center: { flex: 1, justifyContent: 'center' },
});

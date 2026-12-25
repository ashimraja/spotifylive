import { useEffect, useRef } from 'react';
import { AccessibilityInfo, Animated, StyleSheet } from 'react-native';
import { hideToast, useUi } from '../state/uiStore';
import { useTheme } from '../theme/theme';
import { Text } from './ui';

export function ToastHost({ bottom }: { bottom: number }) {
  const theme = useTheme();
  const toast = useUi(u => u.toast);
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!toast) return;
    AccessibilityInfo.announceForAccessibility(toast.message);
    // Long messages stay long enough to be read.
    const visibleFor = Math.min(7000, 1800 + toast.message.length * 45);
    const animation = Animated.sequence([
      Animated.timing(opacity, { toValue: 1, duration: 160, useNativeDriver: true }),
      Animated.delay(visibleFor),
      Animated.timing(opacity, { toValue: 0, duration: 220, useNativeDriver: true }),
    ]);
    animation.start(({ finished }) => finished && hideToast(toast.id));
    return () => animation.stop();
  }, [toast, opacity]);

  if (!toast) return null;
  return (
    <Animated.View pointerEvents="none" style={[s.toast, { bottom, opacity, backgroundColor: theme.text }]}>
      <Text variant="label" style={{ color: theme.bg }}>
        {toast.message}
      </Text>
    </Animated.View>
  );
}

const s = StyleSheet.create({
  toast: {
    position: 'absolute',
    alignSelf: 'center',
    maxWidth: '88%',
    borderRadius: 14,
    paddingHorizontal: 18,
    paddingVertical: 12,
  },
});

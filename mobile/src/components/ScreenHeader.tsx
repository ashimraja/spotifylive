import { useNavigation } from '@react-navigation/native';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { GUTTER } from '../theme/theme';
import { ChevronLeft } from './icons';
import { IconButton, Text } from './ui';

/** Large title for a tab's first screen; back button and smaller title below it. */
export function ScreenHeader({
  title,
  root = false,
  children,
}: {
  title: string;
  root?: boolean;
  children?: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  return (
    <View style={[s.header, root ? s.root : s.nested, { paddingTop: insets.top + (root ? 10 : 4) }]}>
      {!root && <IconButton icon={ChevronLeft} size={26} label="Back" onPress={navigation.goBack} />}
      <Text variant={root ? 'display' : 'title'} accessibilityRole="header" numberOfLines={1} style={s.title}>
        {title}
      </Text>
      {children}
    </View>
  );
}

const s = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center' },
  root: { paddingLeft: GUTTER, paddingRight: 8, paddingBottom: 10 },
  nested: { paddingLeft: 6, paddingRight: 8, paddingBottom: 6 },
  title: { flex: 1 },
});

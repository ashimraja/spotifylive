import type { ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text as RNText,
  View,
  type StyleProp,
  type TextProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { fonts, GUTTER, useTheme, type Theme } from '../theme/theme';
import type { LucideIcon } from './icons';

const variants = StyleSheet.create({
  display: { fontFamily: fonts.display, fontSize: 32, lineHeight: 38, letterSpacing: -0.6 },
  title: { fontFamily: fonts.display, fontSize: 22, lineHeight: 28, letterSpacing: -0.3 },
  heading: { fontFamily: fonts.bold, fontSize: 17, lineHeight: 23 },
  item: { fontFamily: fonts.semibold, fontSize: 15.5, lineHeight: 21 },
  body: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 22 },
  label: { fontFamily: fonts.semibold, fontSize: 14, lineHeight: 19 },
  caption: { fontFamily: fonts.medium, fontSize: 13, lineHeight: 18 },
});

type Tone = 'text' | 'muted' | 'accent' | 'onAccent' | 'danger';

interface Props extends TextProps {
  variant?: keyof typeof variants;
  tone?: Tone;
  style?: StyleProp<TextStyle>;
}

export function Text({ variant = 'body', tone = 'text', style, ...rest }: Props) {
  const theme = useTheme();
  return <RNText maxFontSizeMultiplier={1.6} {...rest} style={[variants[variant], { color: theme[tone] }, style]} />;
}

export function IconButton(props: {
  icon: LucideIcon;
  label: string;
  onPress(): void;
  size?: number;
  tone?: Tone;
  filled?: boolean;
  disabled?: boolean;
  selected?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const theme = useTheme();
  const color = theme[props.tone ?? 'text'];
  const Icon = props.icon;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={props.label}
      accessibilityState={{ disabled: props.disabled, selected: props.selected }}
      disabled={props.disabled}
      onPress={props.onPress}
      style={({ pressed }) => [s.iconButton, { opacity: props.disabled ? 0.35 : pressed ? 0.55 : 1 }, props.style]}
    >
      <Icon size={props.size ?? 22} color={color} fill={props.filled ? color : 'none'} strokeWidth={2} />
    </Pressable>
  );
}

export function Button(props: {
  label: string;
  onPress(): void;
  icon?: LucideIcon;
  kind?: 'primary' | 'secondary' | 'danger';
  disabled?: boolean;
  busy?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const theme = useTheme();
  const kind = props.kind ?? 'primary';
  const background = kind === 'primary' ? theme.accent : theme.raised;
  const tone: Tone = kind === 'primary' ? 'onAccent' : kind === 'danger' ? 'danger' : 'text';
  const Icon = props.icon;
  const off = props.disabled || props.busy;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: off, busy: props.busy }}
      disabled={off}
      onPress={props.onPress}
      style={({ pressed }) => [
        s.button,
        { backgroundColor: background, opacity: off ? 0.5 : pressed ? 0.75 : 1 },
        props.style,
      ]}
    >
      {props.busy ? (
        <ActivityIndicator size="small" color={theme[tone]} />
      ) : (
        Icon && <Icon size={18} color={theme[tone]} fill={props.label.startsWith('Play') ? theme[tone] : 'none'} />
      )}
      <Text variant="label" tone={tone} numberOfLines={1}>
        {props.label}
      </Text>
    </Pressable>
  );
}

export function Segments<T extends string>(props: {
  options: ReadonlyArray<{ value: T; label: string }>;
  value: T;
  onChange(value: NoInfer<T>): void;
}) {
  const theme = useTheme();
  return (
    <View accessibilityRole="tablist" style={[s.segments, { backgroundColor: theme.surface }]}>
      {props.options.map(o => {
        const on = o.value === props.value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            onPress={() => props.onChange(o.value)}
            style={[s.segment, on && { backgroundColor: theme.raised }]}
          >
            <Text variant="label" tone={on ? 'text' : 'muted'} numberOfLines={1}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Used for both "nothing here yet" and "this failed"; an action belongs with either. */
export function Notice(props: {
  icon: LucideIcon;
  title: string;
  message: string;
  action?: { label: string; onPress(): void };
  children?: ReactNode;
}) {
  const theme = useTheme();
  const Icon = props.icon;
  return (
    <View style={s.notice}>
      <Icon size={30} color={theme.muted} strokeWidth={1.75} />
      <Text variant="heading" style={s.center}>
        {props.title}
      </Text>
      <Text tone="muted" style={s.center}>
        {props.message}
      </Text>
      {props.action && <Button kind="secondary" {...props.action} style={s.noticeAction} />}
      {props.children}
    </View>
  );
}

export function SkeletonRows({ count = 6, wide = false }: { count?: number; wide?: boolean }) {
  const theme = useTheme();
  const block = { backgroundColor: theme.surface };
  return (
    <View accessible accessibilityLabel="Loading" accessibilityRole="progressbar">
      {Array.from({ length: count }, (_, i) => (
        <View key={i} style={[s.skeleton, { opacity: 1 - i * 0.13 }]}>
          <View style={[wide ? s.skeletonWide : s.skeletonSquare, block]} />
          <View style={s.skeletonText}>
            <View style={[s.skeletonLine, block, s.w70]} />
            <View style={[s.skeletonLine, block, s.w40]} />
          </View>
        </View>
      ))}
    </View>
  );
}

export const divider = (theme: Theme): ViewStyle => ({ height: StyleSheet.hairlineWidth, backgroundColor: theme.line });

const s = StyleSheet.create({
  iconButton: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  button: {
    minHeight: 46,
    borderRadius: 23,
    paddingHorizontal: 20,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  segments: { flexDirection: 'row', borderRadius: 14, padding: 4 },
  segment: {
    flex: 1,
    minHeight: 40,
    paddingHorizontal: 6,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  notice: { alignItems: 'center', paddingHorizontal: 32, paddingVertical: 44, gap: 8 },
  noticeAction: { marginTop: 12 },
  center: { textAlign: 'center' },
  skeleton: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: GUTTER, paddingVertical: 8 },
  skeletonSquare: { width: 52, height: 52, borderRadius: 10 },
  skeletonWide: { width: 124, height: 70, borderRadius: 8 },
  skeletonText: { flex: 1, gap: 9 },
  skeletonLine: { height: 11, borderRadius: 6 },
  w70: { width: '70%' },
  w40: { width: '40%' },
});

import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';
import { settings } from '../services';

export interface Theme {
  dark: boolean;
  bg: string;
  surface: string;
  raised: string;
  line: string;
  text: string;
  muted: string;
  accent: string;
  onAccent: string;
  danger: string;
}

export const darkTheme: Theme = {
  dark: true,
  bg: '#0C0F1A',
  surface: '#151A29',
  raised: '#1E2436',
  line: '#2A3146',
  text: '#F2EFE6',
  muted: '#9AA3BA',
  accent: '#F3D489',
  onAccent: '#1A1505',
  danger: '#FF8A7A',
};

export const lightTheme: Theme = {
  dark: false,
  bg: '#EEF1F7',
  surface: '#FFFFFF',
  raised: '#E3E8F2',
  line: '#CFD6E4',
  text: '#141A2B',
  muted: '#5A6480',
  accent: '#25325E',
  onAccent: '#FFF5D6',
  danger: '#B3261E',
};

export const fonts = {
  display: 'BricolageGrotesque-Bold',
  regular: 'Figtree-Regular',
  medium: 'Figtree-Medium',
  semibold: 'Figtree-SemiBold',
  bold: 'Figtree-Bold',
};

/** Screen side padding. */
export const GUTTER = 20;

const ThemeContext = createContext<Theme>(darkTheme);
export const useTheme = (): Theme => useContext(ThemeContext);

export function ThemeProvider({ theme, children }: { theme?: Theme; children: ReactNode }) {
  const choice = settings.useStore(s => s.theme);
  const system = useColorScheme();
  const chosen = useMemo(() => {
    if (theme) return theme;
    return (choice === 'system' ? system : choice) === 'light' ? lightTheme : darkTheme;
  }, [theme, choice, system]);
  return <ThemeContext.Provider value={chosen}>{children}</ThemeContext.Provider>;
}

import { create } from 'zustand';
import type { PreferenceRepository } from '../db/preferenceRepository';
import { DEFAULT_API_URL } from '../config/env';

export type ThemeChoice = 'dark' | 'light' | 'system';

interface Settings {
  theme: ThemeChoice;
  /** Empty means the address built into the app. */
  apiUrl: string;
  /** Set once the user has agreed to the YouTube terms and the privacy notice. */
  youtubeAccepted: boolean;
}

const defaults: Settings = { theme: 'dark', apiUrl: '', youtubeAccepted: false };

/** Returns a clean origin, or null when the text is not a usable server address. */
export function normalizeApiUrl(input: string): string | null {
  const text = input.trim().replace(/\/+$/, '');
  if (text === '') return '';
  return /^https?:\/\/[^\s/?#]+$/i.test(text) ? text : null;
}

export function createSettings(preferences: PreferenceRepository) {
  const useStore = create<Settings>(() => defaults);
  return {
    useStore,
    async load(): Promise<void> {
      useStore.setState({ ...defaults, ...(await preferences.get<Partial<Settings>>('settings')) });
    },
    async update(change: Partial<Settings>): Promise<void> {
      useStore.setState(change);
      await preferences.set('settings', useStore.getState());
    },
    apiUrl: () => useStore.getState().apiUrl || DEFAULT_API_URL,
  };
}

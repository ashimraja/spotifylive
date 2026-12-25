import { Platform } from 'react-native';
import { create } from 'zustand';
import type { MediaItem } from '../types/media';

export type SheetContent =
  | { type: 'item'; item: MediaItem; playlistId?: string }
  | { type: 'addToPlaylist'; item: MediaItem }
  | { type: 'text'; title: string; label: string; initial: string; action: string; onSubmit(text: string): void }
  | { type: 'confirm'; title: string; message: string; action: string; onConfirm(): void }
  | { type: 'addMusic' }
  | { type: 'addStream' };

interface UiState {
  sheet: SheetContent | null;
  toast: { id: number; message: string } | null;
}

export const useUi = create<UiState>(() => ({ sheet: null, toast: null }));

/**
 * iOS drops a system screen, such as the file picker, that opens while a sheet is
 * still leaving. This settles once the sheet is really gone.
 */
let sheetGone: Promise<void> | null = null;
let markSheetGone = () => {};
export const whenSheetGone = (): Promise<void> => sheetGone ?? Promise.resolve();
export function sheetDismissed(): void {
  sheetGone = null;
  markSheetGone();
}

export function openSheet(sheet: SheetContent): void {
  if (Platform.OS === 'ios') {
    sheetGone ??= new Promise(resolve => {
      markSheetGone = resolve;
    });
  }
  useUi.setState({ sheet });
}
export const closeSheet = (): void => useUi.setState({ sheet: null });

let toastId = 0;
export const showToast = (message: string): void => useUi.setState({ toast: { id: ++toastId, message } });
export const hideToast = (id: number): void => useUi.setState(s => (s.toast?.id === id ? { toast: null } : s));

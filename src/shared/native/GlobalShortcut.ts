import {NativeEventEmitter, NativeModules} from 'react-native';
import {GlobalShortcutId} from '../toolIds';

const {GlobalShortcutModule} = NativeModules;
const emitter = GlobalShortcutModule ? new NativeEventEmitter(GlobalShortcutModule) : null;

export interface ShortcutInfo {
  /** AppKit key code of the shortcut's key. */
  keyCode: number;
  /** NSEvent.ModifierFlags raw value. */
  modifiers: number;
  /** As macOS shows it, e.g. `⌃⌥V`. */
  description: string;
}

export interface GlobalShortcutInfo {
  id: GlobalShortcutId;
  displayName: string;
  defaultShortcutLabel: string;
}

export interface ShortcutChange {
  assignedShortcutId: GlobalShortcutId;
  /** Shortcuts that had the same keys and lost them. */
  clearedShortcutIds: GlobalShortcutId[];
}

export const GlobalShortcut = {
  /** Every global shortcut, in the order Settings shows them. */
  all: (GlobalShortcutModule?.shortcuts ?? []) as GlobalShortcutInfo[],

  /** Resolves with `null` when the shortcut is not set. */
  getShortcut: (shortcutId: GlobalShortcutId): Promise<ShortcutInfo | null> => GlobalShortcutModule.getShortcut(shortcutId),

  resetShortcut: (shortcutId: GlobalShortcutId): void => GlobalShortcutModule.resetShortcut(shortcutId),

  /** Calls `listener` after the user records or clears a shortcut. Returns the unsubscribe function. */
  onShortcutChange: (listener: (change: ShortcutChange) => void): (() => void) => {
    const subscription = emitter?.addListener('onShortcutChange', listener);
    return () => subscription?.remove();
  },
};

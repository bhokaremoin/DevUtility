/** A single row in the shortcuts reference table. */
export interface ShortcutRow {
  /** Human-readable description of the action triggered by this shortcut. */
  action: string;
  /** Ordered list of key labels, e.g. `['⌘', '1']` or `['↑ / ↓']`. */
  keys: string[];
}

/** A named group of related shortcuts rendered as a section in the modal. */
export interface ShortcutSection {
  /** Section heading, e.g. `'Navigation'`. */
  title: string;
  /** Rows belonging to this section. */
  rows: ShortcutRow[];
}

/** What can follow the DevUtility key; the native list is `DevUtilityKeyChoice.all`. */
export const DEVUTILITY_KEY_SECTION: ShortcutSection = {
  title: 'DevUtility key, then one more, from any app',
  rows: [
    {action: 'Clipboard', keys: ['⌘', "'", '1']},
    {action: 'Snippets', keys: ['⌘', "'", '2']},
    {action: 'Todo', keys: ['⌘', "'", '3']},
    {action: 'New snippet', keys: ['⌘', "'", 'N']},
    {action: 'Settings', keys: ['⌘', "'", ',']},
    {action: 'Shortcuts', keys: ['⌘', "'", '/']},
  ],
};

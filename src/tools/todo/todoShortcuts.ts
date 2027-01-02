import {DEVUTILITY_KEY_SECTION, ShortcutSection} from '../../shared/shortcuts';

export const TODO_SHORTCUT_SECTIONS: ShortcutSection[] = [
  {
    title: 'From any app',
    rows: [{action: 'Open / close Todo', keys: ['⌃', '⌥', 'T']}],
  },
  {
    title: 'In Todo',
    rows: [
      {action: 'Add the typed task', keys: ['↵']},
      {action: 'Clear the add field / stop typing', keys: ['Esc']},
      {action: 'Open Settings', keys: ['⌘', ',']},
      {action: 'Close window', keys: ['⌘', 'W']},
    ],
  },
  DEVUTILITY_KEY_SECTION,
];

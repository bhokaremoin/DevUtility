# The DevUtility key

**Why:** `⌃⌥V` and `⌃⌥S` are hard to remember and every new tool needs another combination.

**What:** one global shortcut, `⌘'` by default, followed by one more key within 2 seconds.

| Then press | Does |
|---|---|
| `1`, `2`, … | Opens or closes the tool with that number (registry order, up to 9) |
| `N` | Opens Snippets with the add dialog |
| `,` | Opens Settings |
| `/` | Opens the shortcuts sheet of the tool in front, or of Clipboard |
| `Esc`, the DevUtility key again, or nothing | Cancels |

## Decisions

- **`⌘'`:** no `⌘` + letter is free. The first choice, `⌘Y`, is New Cloud Workspace in cmux, History in
  Chrome and Quick Look in Finder. `⌘'` is not a default shortcut in cmux or Ghostty; the known cost is
  Xcode's Jump to Next Issue. It can be changed or cleared in Settings.
- **Temporary hotkeys, not a key window:** the follow-up keys are registered as global hotkeys, with
  and without the DevUtility key's modifiers, and released after the choice or the timeout. The app in
  front keeps the keyboard, and no Accessibility permission is needed. The cost: a key that is not a
  choice goes to the app in front and does not cancel.
- **The hint** ignores the mouse and can never become key, so Clipboard's outside-click rule and the
  panels' focus rules are untouched.
- **Existing installs:** the tools' own shortcuts keep working. Settings opens once after the update,
  because the key takes `⌘'` from other apps. If a tool already had `⌘'`, the tool keeps it.

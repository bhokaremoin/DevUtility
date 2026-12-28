# The DevUtility key

**Why:** `⌃⌥V` and `⌃⌥S` are hard to remember and every new tool needs another combination.

**What:** one global shortcut, `⌘Y` by default, followed by one more key within 2 seconds.

| Then press | Does |
|---|---|
| `1`, `2`, … | Opens or closes the tool with that number (registry order, up to 9) |
| `N` | Opens Snippets with the add dialog |
| `,` | Opens Settings |
| `/` | Opens the shortcuts sheet of the tool in front, or of Clipboard |
| `Esc`, the DevUtility key again, or nothing | Cancels |

## Decisions

- **`⌘Y`:** no `⌘` + letter is free. This one costs Chrome's History, Finder's Quick Look (also on
  Space) and Xcode's breakpoint toggle. It can be changed or cleared in Settings.
- **Temporary hotkeys, not a key window:** the follow-up keys are registered as global hotkeys, with
  and without the DevUtility key's modifiers, and released after the choice or the timeout. The app in
  front keeps the keyboard, and no Accessibility permission is needed. The cost: a key that is not a
  choice goes to the app in front and does not cancel.
- **The hint** ignores the mouse and can never become key, so Clipboard's outside-click rule and the
  panels' focus rules are untouched.
- **Existing installs:** the tools' own shortcuts keep working. Settings opens once after the update,
  because the key takes `⌘Y` from other apps. If a tool already had `⌘Y`, the tool keeps it.

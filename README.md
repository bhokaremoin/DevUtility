# DevUtility

A lightweight macOS utility app that lives in your menu bar. Two separate tools, each one shortcut away: your clipboard history and your code snippets — without leaving your keyboard.

## Tools

| Tool | Menu-bar icon | Shortcut | Opens | Closes |
|---|---|---|---|---|
| **Clipboard** — browse and re-copy your last 15 copies | 📋 | `⌃⌥V` | at the mouse pointer | on any click outside it, `Esc`, its icon or shortcut |
| **Snippets** — save, search and copy reusable snippets | `</>` | `⌃⌥S` | centered, search ready to type into | its `✕`, its icon or shortcut (stays open while you work elsewhere) |

Both can be open at once; keys go to the one in front. Clipboard records copies from the moment DevUtility starts. Shortcuts can be changed per tool in Settings (`⌘,`, or right-click a menu-bar icon); giving one tool another tool's shortcut moves it.

## Install

Requires [Homebrew](https://brew.sh).

```bash
brew install --cask bhokaremoin/tap/devutility
```

Update to the latest release:

```bash
brew upgrade --cask bhokaremoin/tap/devutility
```

Homebrew quits DevUtility before replacing it. If it isn't running afterwards, open it again. Your
snippets and clipboard history are kept: they live in
`~/Library/Application Support/org.reactjs.native.DevUtility`, which upgrading and uninstalling
leave alone. To keep a copy anyway, back that folder up first:

```bash
cp -R ~/Library/Application\ Support/org.reactjs.native.DevUtility ~/Desktop/DevUtility-backup
```

**Upgrading from 1.0.x** (installed before December 2026), once:

1. Run `brew trust bhokaremoin/tap`. Newer Homebrew refuses taps it hasn't been told to trust, and
   until then `brew upgrade` silently skips DevUtility.
2. Quit DevUtility before upgrading. 1.0.x was installed without the quit step, so this one upgrade
   can't quit it for you.
3. The single `⌃⌥D` shortcut is replaced by `⌃⌥V` (Clipboard) and `⌃⌥S` (Snippets); change them in
   Settings.

## Keyboard Shortcuts

Everything starts with one key, the **DevUtility key** (`⌘Y`). Press it in any app, then one more key
within 2 seconds. You can keep `⌘` held or let go of it. A small hint lists the choices.

| Shortcut | Action |
|---|---|
| `⌘Y` then `1` / `2` | Open or close Clipboard / Snippets |
| `⌘Y` then `N` | New snippet |
| `⌘Y` then `,` | Open Settings |
| `⌘Y` then `/` | Show the shortcuts of the tool in front |
| `⌘Y` then `Esc` | Cancel |

While it is set, `⌘Y` no longer reaches other apps (in Chrome it opens History, in Finder Quick Look).
Change or clear it in Settings.

The tools' own shortcuts, and the keys inside a panel:

| Shortcut | Action |
|---|---|
| `⌃⌥V` / `⌃⌥S` | Open or close Clipboard / Snippets (from any app) |
| `↑` / `↓` | Move the selection |
| `↵` | Copy the selected item (outside a text field) |
| `⌘↵` | Copy the selected item's stored text |
| `⌘F` | Focus search (Snippets) |
| `Esc` | Clipboard: stop editing, then close. Snippets: clear the search, then stop editing (never closes) |
| `⌘,` | Open Settings |

Each tool's `?` button lists its own shortcuts.

## Requirements

- macOS 13 or later
- Apple Silicon or Intel Mac

## Build from Source

```bash
git clone https://github.com/bhokaremoin/DevUtility.git
cd DevUtility
npm install
cd macos && pod install && cd ..
VERSION=1.0.1 ./scripts/build-release.sh
```

## Development

See `CLAUDE.project.md` for setup and commands. Run the full test suite with:

```bash
npm run test:all
```

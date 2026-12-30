# Slate and indigo: colours, window buttons and button placement

## Why

The title was drawn on top of the window's buttons, the red button did not work, near-black greys
blended into one slab, and five highlight colours competed (two cyans, macOS blue, solid green, red).
The list-and-detail layout, the keyboard flow and the panel rules are fine and stay as they are.

## Approaches

| Approach | Trade-off |
|---|---|
| **Slate and indigo, plus tidied buttons (chosen)** | Sits beside a dark terminal and does not clash with the blue native controls keep |
| Graphite and amber, plus tidied buttons | Warmer, but amber reads as "warning" and sits close to the red of Delete |
| Full redesign | Not needed: the layout works |

Following the system accent colour was rejected: the user can pick yellow or graphite, and then the
contrast of buttons and selected rows is no longer ours to guarantee.

## Design

**Colours** live in `src/shared/theme.ts`; `__tests__/themeContrast.test.ts` keeps text at 4.5:1 or
more and control edges at 3:1 or more. One indigo family covers the selected row, the focus outline,
links and the main button. The accent has separate fill and text values, because no single colour is
readable as both on a dark surface.

**Window buttons.** Red closes every window, and so does ⌘W. Both go through
the window's own `hide()`, in `ToolPanelController` and `SettingsWindowController` (`windowShouldClose`
returns `false`), so a panel's click monitors stop and the keyboard goes back where it was; letting
AppKit close the window would skip both. Yellow and green are
hidden: the app has no Dock icon to minimise into, and the panels reopen at their own size. Snippets'
own ✕ is gone.

**Header.** 36 pt high. Its content is centred 16 pt from the top, where macOS centres the window
buttons, and the title starts to their right.

**Buttons.** One filled button per screen: Copy, always bottom right. Save sits to its left only while
there are edits. Delete is plain red text at the far left of the footer, and still asks first. Clear
All stays in the header in a quiet colour; its confirmation carries the red.

**Settings.** Always dark, one compact row per shortcut, in a window short enough to show everything.

## Not included

A light theme. The windows are forced to dark until every screen has light colours.

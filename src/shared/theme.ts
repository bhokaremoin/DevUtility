// ---------------------------------------------------------------------------
// Colors: "slate and indigo"
// ---------------------------------------------------------------------------
// Blue-grey surfaces with one indigo accent for selection, focus and the main
// button. The accent has separate fill and text values because no single color
// is readable as both on a dark surface. __tests__/themeContrast.test.ts holds
// every pair to WCAG contrast. bg.header is repeated in WindowStyle.swift.
// ---------------------------------------------------------------------------
export const colors = {
  bg: {
    window:  '#1E2128',   // detail pane, Settings page
    sidebar: '#252932',   // master list
    header:  '#252932',
    raised:  '#2C313B',   // dialogs, secondary buttons
    field:   '#181B21',   // search, editors
    muted:   '#343A46',   // key caps, disabled buttons
  },

  border: {
    default: '#3A404C',   // dividers
    strong:  '#727C90',   // field and button edges
  },

  text: {
    primary:   '#F0F2F5',
    secondary: '#CDD2DB',
    tertiary:  '#ABB3C0',   // previews, placeholders, counts
  },

  accent: {
    fill:      '#4C63D2',   // main button, selection bar
    onFill:    '#FFFFFF',
    text:      '#A3B4FF',   // text buttons, tags
    selection: '#35406B',   // selected row, tag and selected-text background
    focus:     '#8398FF',   // focused field outline, text cursor
  },

  semantic: {
    success:   '#6CCB9A',
    successBg: '#24392F',
    danger:    '#FF9592',
    dangerBg:  '#43292D',
    important: '#F4CF65',   // the star of an important task
  },

  overlay: 'rgba(10, 12, 16, 0.6)',
} as const;

// ---------------------------------------------------------------------------
// Spacing — 8-pt grid with named steps
// ---------------------------------------------------------------------------
export const spacing = {
  xxs: 2,
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
  huge: 48,
} as const;

// ---------------------------------------------------------------------------
// Typography — predefined text styles
// ---------------------------------------------------------------------------
export const typography = {
  title:   {fontSize: 22, fontWeight: '700' as const, letterSpacing: 0.2},
  heading: {fontSize: 17, fontWeight: '600' as const, letterSpacing: -0.1},
  body:    {fontSize: 14, fontWeight: '400' as const, lineHeight: 21},
  bodyBold: {fontSize: 14, fontWeight: '600' as const},
  button:  {fontSize: 13, fontWeight: '600' as const},
  caption: {fontSize: 12, fontWeight: '500' as const, letterSpacing: 0.1},
  code:    {fontSize: 12, fontFamily: 'Menlo', lineHeight: 19},
  small:   {fontSize: 11, fontWeight: '600' as const, letterSpacing: 0.2},
  label: {
    fontSize: 11,
    fontWeight: '700' as const,
    letterSpacing: 0.8,
    textTransform: 'uppercase' as const,
  },
} as const;

// ---------------------------------------------------------------------------
// Border radii
// ---------------------------------------------------------------------------
export const radii = {
  sm:   6,
  md:   10,
  lg:   16,
  pill: 999,
} as const;

/** Where macOS centres the window's close button, from the window's top edge. */
export const CLOSE_BUTTON_CENTER_Y = 16;

/** Where header content can start without covering the window's close button. */
export const CLOSE_BUTTON_CLEARANCE = 36;

export const HEADER_HEIGHT = 36;

/** Height of a regular macOS push button. */
export const BUTTON_HEIGHT = 28;

import {describe, expect, it} from '@jest/globals';
import {colors} from '../src/shared/theme';

/** WCAG 2.1 relative luminance of a `#RRGGBB` colour. */
function luminance(hex: string): number {
  const [red, green, blue] = [1, 3, 5].map(start => {
    const channel = parseInt(hex.slice(start, start + 2), 16) / 255;
    return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

function contrast(foreground: string, background: string): number {
  const [lighter, darker] = [luminance(foreground), luminance(background)].sort((a, b) => b - a);
  return (lighter + 0.05) / (darker + 0.05);
}

const READABLE_TEXT = 4.5;
const VISIBLE_EDGE = 3;

const {bg, border, text, accent, semantic} = colors;
const surfaces = {...bg, selection: accent.selection};

describe('theme contrast', () => {
  for (const [level, color] of Object.entries(text)) {
    for (const [surface, background] of Object.entries(surfaces)) {
      it(`text.${level} is readable on ${surface}`, () => {
        expect(contrast(color, background)).toBeGreaterThanOrEqual(READABLE_TEXT);
      });
    }
  }

  it.each([
    ['button text on the accent fill', accent.onFill, accent.fill],
    ['accent text on the header', accent.text, bg.header],
    ['accent text on a tag', accent.text, accent.selection],
    ['success on its own tint', semantic.success, semantic.successBg],
    ['danger on its own tint', semantic.danger, semantic.dangerBg],
    ['danger on the window', semantic.danger, bg.window],
    ['danger on the sidebar', semantic.danger, bg.sidebar],
    ['the star on the sidebar', semantic.important, bg.sidebar],
  ])('%s is readable', (_pair, foreground, background) => {
    expect(contrast(foreground, background)).toBeGreaterThanOrEqual(READABLE_TEXT);
  });

  it.each([
    ['the focus outline on a field', accent.focus, bg.field],
    ['the focus outline on the window', accent.focus, bg.window],
    ['a field edge on the window', border.strong, bg.window],
    ['a field edge in a dialog', border.strong, bg.raised],
    ['the main button on the window', accent.fill, bg.window],
    ['the Work circle on the sidebar', '#8CC4EE', bg.sidebar],
    ['the Personal circle on the sidebar', '#F0B58A', bg.sidebar],
    ['the tick on the Work circle', bg.window, '#8CC4EE'],
    ['the tick on the Personal circle', bg.window, '#F0B58A'],
  ])('%s is visible', (_pair, foreground, background) => {
    expect(contrast(foreground, background)).toBeGreaterThanOrEqual(VISIBLE_EDGE);
  });
});

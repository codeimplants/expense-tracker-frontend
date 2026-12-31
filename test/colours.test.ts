import { describe, expect, it } from 'vitest';
import { palettes, THEMES, TINTS } from '../src/ui/tokens';

const light = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => { const [x, y] = [light(a), light(b)].sort((m, n) => n - m) as [number, number]; return (x + 0.05) / (y + 0.05); };

describe.each(THEMES.flatMap((name) => (['light', 'dark'] as const).map((mode) => [name, mode] as const)))('%s, %s', (name, mode) => {
  const c = palettes[name][mode];
  const low = (pairs: [string, string, string][], least: number) => pairs.filter(([, ink, on]) => contrast(ink, on) < least).map(([what, ink, on]) => `${what}: ${contrast(ink, on).toFixed(2)}`);
  it('has text that can be read everywhere it is used', () => {
    const grounds = { bg: c.bg, surface: c.surface, subtle: c.subtle, soft: c.accentSoft, track: c.track, ...Object.fromEntries(c.fade.map((f, i) => [`fade ${i}`, f])) };
    const inks = { text: c.text, textMuted: c.textMuted, accent: c.accent, positive: c.positive, negative: c.negative };
    const pairs = Object.entries(grounds).flatMap(([on, ground]) => Object.entries(inks).map(([ink, colour]) => [`${ink} on ${on}`, colour, ground] as [string, string, string]));
    pairs.push(['button', c.onBrand, c.brand], ['positive', c.positive, c.positiveSoft], ['negative', c.negative, c.negativeSoft], ['warning', c.warning, c.warningSoft], ['text on warning', c.text, c.warningSoft]);
    expect(low(pairs, 4.5)).toEqual([]);
  });
  it('has controls that can be seen', () => expect(low([['outline', c.outline, c.surface], ['outline on page', c.outline, c.bg], ['button on page', c.brand, c.bg], ['round button', c.glow[0], c.bg]], mode === 'light' ? 3 : 2)).toEqual([]));
  it('has a plus that can be seen on its round button', () => expect(low(c.glow.map((g, i) => [`end ${i}`, c.onBrand, g]), 3)).toEqual([]));
  it('ends its fade in the page', () => expect(c.fade[3]).toBe(c.bg));
});
it('keeps money the same in every colour', () => {
  for (const mode of ['light', 'dark'] as const) expect(new Set(THEMES.map((n) => palettes[n][mode].positive + palettes[n][mode].negative)).size).toBe(1);
});
it('has readable people and category patches', () => expect(Object.values(TINTS).filter(([bg, ink]) => contrast(bg, ink) < 4.5)).toEqual([]));

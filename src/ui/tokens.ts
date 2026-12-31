/** Design tokens: every colour, size and corner of the app comes from here. */
export interface Colors {
  /** Links and icons. Lighter than `brand` in the dark, so it can be read as text. */
  accent: string;
  /** The fill of main buttons, with `onBrand` on top. */
  brand: string;
  onBrand: string;
  /** The round button in the tab bar, from its top left to its bottom right, with `onBrand` on top. */
  glow: readonly [string, string];
  bg: string;
  /** Cards, inputs and the tab bar. */
  surface: string;
  border: string;
  text: string;
  textMuted: string;
  positive: string;
  positiveSoft: string;
  negative: string;
  negativeSoft: string;
  warning: string;
  warningSoft: string;
  /** Second buttons, icon tiles and the chosen row. */
  accentSoft: string;
  /** A control's outline, dark enough to see. */
  outline: string;
  scrim: string;
  /** Quiet areas inside a card, such as an amount box. */
  subtle: string;
  /** The track behind a set of tabs. */
  track: string;
  /** Grey shapes while a page loads. */
  skeleton: string;
  /** The thin line around every card and field. */
  edge: string;
  /** Bars that compare amounts. */
  barUp: string;
  barDown: string;
  /** Parts of one whole in a chart, always handed out in this order: neighbours stay apart for colour-blind eyes too. */
  series: readonly string[];
  /** The soft colour behind the top of a page, from the top edge down to `bg`. */
  fade: readonly [string, string, string, string];
}
/** The colours somebody can choose in the app settings. Money, warnings and the layout stay the same in all of them. */
export const THEMES = ['sunset', 'ocean', 'violet', 'midnight', 'graphite'] as const;
export type ThemeName = (typeof THEMES)[number];
type Mode = 'light' | 'dark';
type Own = 'accent' | 'brand' | 'bg' | 'surface' | 'border' | 'text' | 'textMuted' | 'accentSoft' | 'outline' | 'subtle' | 'track' | 'skeleton' | 'fade' | 'glow';

const same: Record<Mode, Omit<Colors, Own | 'edge'>> = {
  light: {
    onBrand: '#FFFFFF', positive: '#07594D', positiveSoft: '#DDF3EE', negative: '#962E15', negativeSoft: '#FDEBE1', warning: '#744B00', warningSoft: '#FFF1D0',
    scrim: 'rgba(24,14,34,0.5)', barUp: '#1FA97A', barDown: '#F28C5E',
    series: ['#257DE0', '#F47230', '#00B894', '#F2A600', '#EE7FAC', '#008A17'],
  },
  dark: {
    onBrand: '#FFFFFF', positive: '#5BD6A8', positiveSoft: '#15382F', negative: '#FF9F75', negativeSoft: '#43241A', warning: '#F3CB6B', warningSoft: '#3B3016',
    scrim: 'rgba(6,4,12,0.7)', barUp: '#2FBF8C', barDown: '#F28C5E',
    series: ['#338CED', '#E76624', '#00A888', '#D28E05', '#E24D8B', '#0AAC23'],
  },
};
const own: Record<ThemeName, Record<Mode, Pick<Colors, Own>>> = {
  sunset: {
    light: {
      accent: '#7A2E77', brand: '#7A2E77', bg: '#F6F1FA', surface: '#FFFFFF', border: '#F0E8F3', text: '#2E1F3D', textMuted: '#5C4D67', accentSoft: '#F6E4F4', outline: '#8A7896',
      subtle: '#F8F1F9', track: '#F3E3F3', skeleton: '#EBDFEE', fade: ['#FFD3B5', '#FFC7CF', '#EBD9F6', '#F6F1FA'], glow: ['#DB5A38', '#8E3390'],
    },
    dark: {
      accent: '#F0A8E6', brand: '#9A3F95', bg: '#1B1522', surface: '#2A2233', border: '#3E3349', text: '#F6F0FA', textMuted: '#C2B5CC', accentSoft: '#4A2C4C', outline: '#9D8CA8',
      subtle: '#352B40', track: '#352B40', skeleton: '#3A2F45', fade: ['#5A2F35', '#4D2A45', '#33233F', '#1B1522'], glow: ['#DB5A38', '#8E3390'],
    },
  },
  ocean: {
    light: {
      accent: '#0E5C7A', brand: '#0E5C7A', bg: '#F2F6FA', surface: '#FFFFFF', border: '#E3EBF1', text: '#152B3A', textMuted: '#475B69', accentSoft: '#DCEFF6', outline: '#6F8798',
      subtle: '#F0F5F9', track: '#DCE7F0', skeleton: '#DAE5ED', fade: ['#B5E6EA', '#BFDDF6', '#DFE4F8', '#F2F6FA'], glow: ['#1887AC', '#0E5C9A'],
    },
    dark: {
      accent: '#7FCBEA', brand: '#13708F', bg: '#0F1A22', surface: '#1B2A35', border: '#2C3F4D', text: '#EDF5FA', textMuted: '#AEC1CE', accentSoft: '#1C4254', outline: '#7F97A6',
      subtle: '#243643', track: '#243643', skeleton: '#283C4A', fade: ['#13454E', '#163D55', '#152C3B', '#0F1A22'], glow: ['#1887AC', '#0E5C9A'],
    },
  },
  violet: {
    light: {
      accent: '#4B32A8', brand: '#4B32A8', bg: '#F6F3FB', surface: '#FFFFFF', border: '#EAE5F3', text: '#231A3F', textMuted: '#574E70', accentSoft: '#E9E3FB', outline: '#80759F',
      subtle: '#F4F1FB', track: '#E8E1F5', skeleton: '#E1DCF0', fade: ['#CFC2FF', '#E3C8FA', '#F6DDEE', '#F6F3FB'], glow: ['#8A66EE', '#4B32A8'],
    },
    dark: {
      accent: '#BDABFF', brand: '#6647D1', bg: '#17142A', surface: '#241F3D', border: '#38315A', text: '#F2EFFC', textMuted: '#BCB4DA', accentSoft: '#3A2F6B', outline: '#9188B8',
      subtle: '#2E284C', track: '#2E284C', skeleton: '#332C54', fade: ['#3F2F86', '#42296F', '#2B2147', '#17142A'], glow: ['#8A66EE', '#4B32A8'],
    },
  },
  midnight: {
    light: {
      accent: '#1E2B5E', brand: '#1E2B5E', bg: '#F1F3F9', surface: '#FFFFFF', border: '#E2E6F1', text: '#151C38', textMuted: '#4A5273', accentSoft: '#DFE4F5', outline: '#737C9E',
      subtle: '#EFF2F9', track: '#DCE1F0', skeleton: '#D8DEED', fade: ['#C0CBF0', '#C9CFF1', '#E0E2F5', '#F1F3F9'], glow: ['#4A78E6', '#1E2B7E'],
    },
    dark: {
      accent: '#A9BBFF', brand: '#3D55B8', bg: '#0B1020', surface: '#161D33', border: '#283253', text: '#EDF0FC', textMuted: '#AAB4D3', accentSoft: '#25325F', outline: '#7F8AB0',
      subtle: '#1F2844', track: '#1F2844', skeleton: '#242E4E', fade: ['#1B2A66', '#1A2552', '#131A36', '#0B1020'], glow: ['#4A78E6', '#1E2B7E'],
    },
  },
  graphite: {
    light: {
      accent: '#2F3136', brand: '#2F3136', bg: '#F4F4F5', surface: '#FFFFFF', border: '#E6E6E9', text: '#1D1E22', textMuted: '#52545C', accentSoft: '#E4E5E9', outline: '#7B7E88',
      subtle: '#F3F3F5', track: '#E0E1E5', skeleton: '#DCDDE2', fade: ['#CDD0D8', '#D8D6DC', '#E8E6EA', '#F4F4F5'], glow: ['#787D89', '#2F3136'],
    },
    dark: {
      accent: '#D3D7E0', brand: '#565B68', bg: '#111214', surface: '#1D1F23', border: '#303339', text: '#F3F4F6', textMuted: '#B3B7C0', accentSoft: '#363A43', outline: '#868B97',
      subtle: '#272A2F', track: '#272A2F', skeleton: '#2D3036', fade: ['#3A3E48', '#2F323A', '#202227', '#111214'], glow: ['#787D89', '#2F3136'],
    },
  },
};
const both = (name: ThemeName): Record<Mode, Colors> => ({ light: { ...same.light, ...own[name].light, edge: own[name].light.skeleton }, dark: { ...same.dark, ...own[name].dark, edge: own[name].dark.skeleton } });
export const palettes: Record<ThemeName, Record<Mode, Colors>> = { sunset: both('sunset'), ocean: both('ocean'), violet: both('violet'), midnight: both('midnight'), graphite: both('graphite') };
/** Light patches for people, groups and categories: a fill and the ink on it. The same in both themes. */
export const TINTS = { sky: ['#DCEBFF', '#1D4E9E'], peach: ['#FFE4D6', '#93370F'], mint: ['#D6F3E6', '#0B6347'], lilac: ['#EAE2FF', '#5B35B0'], sun: ['#FFEFC2', '#734D00'], rose: ['#FFDFE8', '#9C2350'] } as const;
export type Tint = keyof typeof TINTS;

const nearest: [limit: number, tint: Tint][] = [[12, 'rose'], [23, 'peach'], [70, 'sun'], [172, 'mint'], [232, 'sky'], [285, 'lilac'], [361, 'rose']];
const seen = new Map<string, Tint>();
/** The patch closest to a stored colour, so groups and categories keep their own colour in this palette. */
export function tintOf(color: string | undefined): Tint {
  if (!color) return 'sky';
  let t = seen.get(color);
  if (t) return t;
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16)) as [number, number, number];
  const [max, min] = [Math.max(r, g, b), Math.min(r, g, b)];
  const turn = max === min ? 220 : max === r ? ((g - b) / (max - min)) * 60 : max === g ? 120 + ((b - r) / (max - min)) * 60 : 240 + ((r - g) / (max - min)) * 60;
  t = nearest.find(([limit]) => (turn + 360) % 360 < limit)?.[1] ?? 'sky';
  seen.set(color, t);
  return t;
}
export const space = { xs: 4, s: 8, m: 12, l: 16, xl: 24, xxl: 32 } as const;
/** `s` for icon tiles and small buttons, `m` for buttons and inputs, `l` for cards, `xl` for sheets. */
export const radii = { s: 14, m: 18, l: 20, xl: 30, pill: 999 } as const;
export const TOUCH = 44;
export const fonts = { regular: 'Figtree_400Regular', medium: 'Figtree_500Medium', semibold: 'Figtree_600SemiBold', bold: 'Figtree_700Bold' } as const;
export const type = {
  huge: { fontFamily: fonts.bold, fontSize: 41.3, lineHeight: 48.5, letterSpacing: -1.2 },
  amount: { fontFamily: fonts.bold, fontSize: 30.6, lineHeight: 36.9, letterSpacing: -0.8 },
  display: { fontFamily: fonts.bold, fontSize: 26.9, lineHeight: 32.3, letterSpacing: -0.6 },
  title: { fontFamily: fonts.bold, fontSize: 18, lineHeight: 23.3 },
  heading: { fontFamily: fonts.bold, fontSize: 14.4, lineHeight: 19.7 },
  button: { fontFamily: fonts.semibold, fontSize: 15.2, lineHeight: 19.7 },
  body: { fontFamily: fonts.regular, fontSize: 14.4, lineHeight: 19.7 },
  strong: { fontFamily: fonts.semibold, fontSize: 14.4, lineHeight: 19.7 },
  label: { fontFamily: fonts.medium, fontSize: 13.4, lineHeight: 18 },
  small: { fontFamily: fonts.regular, fontSize: 12.6, lineHeight: 17 },
  tab: { fontFamily: fonts.semibold, fontSize: 10.8, lineHeight: 14.4 },
} as const;
export const WIDE = 1000;
/** The tab bar's round button: its size, the width of the gap around it, and how much of the page they cover. */
export const PLUS = { size: 56, gap: 9, room: 72 } as const;

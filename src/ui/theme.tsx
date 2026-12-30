import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { useColorScheme, useWindowDimensions } from 'react-native';
import { palettes, WIDE, type Colors, type ThemeName } from './tokens';

export type ThemeChoice = 'system' | 'light' | 'dark';
const Theme = createContext<{ colors: Colors; dark: boolean }>({ colors: palettes.sunset.light, dark: false });

export function ThemeProvider({ choice, color, children }: { choice: ThemeChoice; color: ThemeName; children: ReactNode }) {
  const system = useColorScheme();
  const dark = choice === 'system' ? system === 'dark' : choice === 'dark';
  // A colour saved by a newer version of the app may not exist in this one.
  const value = useMemo(() => ({ colors: (palettes[color] ?? palettes.sunset)[dark ? 'dark' : 'light'], dark }), [dark, color]);
  return <Theme.Provider value={value}>{children}</Theme.Provider>;
}
const OnCard = createContext(false);
export const InCard = ({ children }: { children: ReactNode }) => <OnCard.Provider value>{children}</OnCard.Provider>;
/** The quiet fill of second buttons and icon tiles. On the page itself the soft colour is too close to the background, so there it is the colour of a card. */
export function useSoft(): string {
  const c = useColors();
  return useContext(OnCard) ? c.accentSoft : c.surface;
}
export const useTheme = () => useContext(Theme);
export const useColors = () => useContext(Theme).colors;
/** True on screens wide enough for the sidebar layout. */
export const useWide = () => useWindowDimensions().width >= WIDE;

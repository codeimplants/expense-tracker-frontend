import { DataProvider, useDeviceSetting, useSession } from '@app/data';
import { Services, CrashGuard } from '@app/sdk';
import { OverlayProvider, ThemeProvider, useTheme, type ThemeChoice, type ThemeName } from '@app/ui';
import { useEffect, useState } from 'react';
import { StatusBar } from 'react-native';
import { initialWindowMetrics, SafeAreaProvider } from 'react-native-safe-area-context';
import { AppLock } from '@/components/app-lock';
import { isWeb } from '@/components/device';
import { language, LANGUAGE, loadLanguage, type Language } from '@/i18n';
import { apiUrl } from './api-url';
import { Pages } from './pages';
import { paintBrowser, usePainted } from './painted';

export default function Root() {
  return (
    <SafeAreaProvider initialMetrics={initialWindowMetrics}>
      <CrashGuard>
        <DataProvider apiUrl={apiUrl}><Themed /></DataProvider>
      </CrashGuard>
    </SafeAreaProvider>
  );
}
function Themed() {
  const theme = useDeviceSetting<ThemeChoice>('theme', 'system');
  const color = useDeviceSetting<ThemeName>('color', 'sunset');
  const { status } = useSession();
  const spoken = useLanguage();
  const ready = theme.ready && color.ready && spoken !== null && status !== 'loading';
  usePainted(ready);
  if (!ready) return null;
  return (
    <ThemeProvider choice={theme.value} color={color.value}>
      <OverlayProvider>
        <Bars />
        <Services><AppLock><Pages /></AppLock></Services>
      </OverlayProvider>
    </ThemeProvider>
  );
}
/** The language whose words are loaded, or null while they are still loading. */
function useLanguage(): Language | null {
  const chosen = useDeviceSetting<Language>(LANGUAGE, 'en');
  const [loaded, setLoaded] = useState<Language | null>(null);
  useEffect(() => {
    if (!chosen.ready) return;
    let here = true;
    const done = () => { if (here) { setLoaded(language()); if (isWeb) document.documentElement.lang = language(); } };
    // A language that cannot be loaded, such as offline in a browser, leaves the words as they are.
    loadLanguage(chosen.value).then(done, done);
    return () => { here = false; };
  }, [chosen.ready, chosen.value]);
  return loaded;
}
/** Also covers the locked screen, where no page is shown. */
function Bars() {
  const { dark, colors } = useTheme();
  useEffect(() => { if (isWeb) paintBrowser(dark, colors.bg, colors.fade[0]); }, [dark, colors]);
  return <StatusBar barStyle={dark ? 'light-content' : 'dark-content'} translucent backgroundColor="transparent" />;
}

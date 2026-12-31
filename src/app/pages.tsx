import { useSession } from '@app/data';
import { linking, navigation, routes, syncPlace, useScreenName, matcher, currentPlace } from '@app/nav';
import { useTheme } from '@app/ui';
import { DarkTheme, DefaultTheme, NavigationContainer, type Theme } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useEffect, useMemo, useState } from 'react';
import { APP_NAME } from '@app/contract';
import { isWeb } from '@/components/device';
import { PushNews } from '@/components/push-news';
import { TABS } from '@/nav/match';
import { Frame } from './frame';
import { guard, inWords } from './wrap';
import { preloadScreens, screens } from './screens';
import { MainTabs } from './tabs';

const Stack = createNativeStackNavigator();
const pages = routes.filter((r) => !r.tab).map((r) => {
  const { Page } = screens[r.name]!;
  return { name: r.name, component: r.open ? inWords(Page) : guard(inWords(Page)) };
});

/** Signed out on a page that needs an account: go to sign-in, and remember where the person wanted to be. */
function useAuthGate(ready: boolean) {
  const { status } = useSession();
  const name = useScreenName();
  useEffect(() => {
    if (!ready || status !== 'signedOut' || matcher.byName.get(name)?.open) return;
    const at = currentPlace();
    const next = matcher.href(at.name, at.params);
    navigation.reset({ index: 0, routes: [{ name: 'SignIn', params: next === '/' ? {} : { next } }] });
  }, [ready, status, name]);
}
export function Pages() {
  const { colors: c, dark } = useTheme();
  const [ready, setReady] = useState(false);
  const signedIn = useSession().status === 'signedIn';
  useAuthGate(ready);
  useEffect(() => preloadScreens(signedIn ? ['Groups', 'Group', 'ExpenseNew', 'Khata', 'Friends', 'Activity', 'KhataPage', 'Expense', 'Friend', 'Account'] : ['SignIn']), [signedIn]);
  const theme = useMemo((): Theme => {
    const base = dark ? DarkTheme : DefaultTheme;
    return { ...base, colors: { ...base.colors, primary: c.accent, background: c.bg, card: c.surface, text: c.text, border: c.border } };
  }, [c, dark]);
  return (
    <NavigationContainer ref={navigation} linking={linking} theme={theme} documentTitle={{ formatter: () => APP_NAME }} onReady={() => { syncPlace(); setReady(true); }} onStateChange={syncPlace}>
      {ready ? <PushNews /> : null}
      <Frame>
        <Stack.Navigator screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg }, freezeOnBlur: !isWeb, animation: isWeb ? 'none' : 'default' }}>
          <Stack.Screen name={TABS} component={MainTabs} />
          {pages.map((p) => <Stack.Screen key={p.name} name={p.name} component={p.component} />)}
        </Stack.Navigator>
      </Frame>
    </NavigationContainer>
  );
}

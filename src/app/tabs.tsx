import { useSession } from '@app/data';
import { useColors } from '@app/ui';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { isWeb } from '@/components/device';
import Home from '@/screens/home';
import { screens } from './screens';
import { inWords } from './wrap';

const Tabs = createBottomTabNavigator();
const pages = { Home: inWords(Home), Groups: inWords(screens.Groups!.Page), Friends: inWords(screens.Friends!.Page), Activity: inWords(screens.Activity!.Page) };
/** The bar itself is drawn by the frame, because a group and a friend keep it too. */
export function MainTabs() {
  const c = useColors();
  if (useSession().status !== 'signedIn') return null;
  return (
    <Tabs.Navigator tabBar={() => null} screenOptions={{ headerShown: false, animation: 'none', freezeOnBlur: !isWeb, sceneStyle: { backgroundColor: c.bg } }}>
      <Tabs.Screen name="Home" component={pages.Home} />
      <Tabs.Screen name="Groups" component={pages.Groups} />
      <Tabs.Screen name="Friends" component={pages.Friends} />
      <Tabs.Screen name="Activity" component={pages.Activity} />
    </Tabs.Navigator>
  );
}

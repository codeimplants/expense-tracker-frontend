import { getApps } from '@react-native-firebase/app';
import { AuthorizationStatus, deleteToken, getInitialNotification, getMessaging, getToken, hasPermission, onMessage, onNotificationOpenedApp, onTokenRefresh, requestPermission, setBackgroundMessageHandler, type FirebaseMessagingTypes } from '@react-native-firebase/messaging';
import { PermissionsAndroid, Platform } from 'react-native';

export interface PushNews {
  title: string;
  /** Which notification it is, and what it is about. */
  data: Record<string, string>;
}
/** `blocked`: only the phone's own settings can allow it now. */
export type PushAnswer = 'yes' | 'no' | 'blocked';

/** A build without its own Firebase app, such as a test build, has no notifications. Asking for them there would throw. */
const ready = (() => { try { return getApps().length > 0; } catch { return false; } })();
const news = (m: FirebaseMessagingTypes.RemoteMessage): PushNews => ({ title: m.notification?.title ?? '', data: Object.fromEntries(Object.entries(m.data ?? {}).filter((x): x is [string, string] => typeof x[1] === 'string')) });
// The phone shows them by itself while the app is closed, so there is nothing to do. Without this line it logs a warning each time.
if (ready) setBackgroundMessageHandler(getMessaging(), async () => {});
let opened = false;

export const push = {
  supported: ready,
  allowed: async (): Promise<boolean> => {
    if (!ready) return false;
    const now = await hasPermission(getMessaging());
    return now === AuthorizationStatus.AUTHORIZED || now === AuthorizationStatus.PROVISIONAL;
  },
  async ask(): Promise<PushAnswer> {
    if (Platform.OS === 'android' && Number(Platform.Version) >= 33) {
      const r = await PermissionsAndroid.request('android.permission.POST_NOTIFICATIONS');
      return r === 'granted' ? 'yes' : r === 'never_ask_again' ? 'blocked' : 'no';
    }
    if (Platform.OS === 'ios') await requestPermission(getMessaging());
    // Older Android phones have no question. It is on unless somebody turned it off in the settings.
    return (await push.allowed()) ? 'yes' : 'blocked';
  },
  token: (): Promise<string> => getToken(getMessaging()),
  forget: (): Promise<void> => deleteToken(getMessaging()),
  onToken: (f: (token: string) => void): (() => void) => onTokenRefresh(getMessaging(), f),
  /** One arrived while the app is open. The phone does not show it then. */
  onNews: (f: (n: PushNews) => void): (() => void) => onMessage(getMessaging(), (m) => { f(news(m)); }),
  /** Somebody tapped one. The one that started the app is given once. */
  onOpen(f: (n: PushNews) => void): () => void {
    if (!opened) {
      opened = true;
      void getInitialNotification(getMessaging()).then((m) => { if (m) f(news(m)); }).catch(() => {});
    }
    return onNotificationOpenedApp(getMessaging(), (m) => f(news(m)));
  },
};

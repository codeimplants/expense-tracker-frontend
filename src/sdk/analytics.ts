import { Analytics, type AnalyticsEventName } from '@codeimplants/analytics';
import { APP_NAME } from '@app/contract';
import { APP_ENV } from '@/config';
import { appInfo, describeDevice } from './app-info';

let on = false;
/** Google Analytics gets events only when the app was built with a Firebase file, and Nexus only when the server names it. */
export function startAnalytics(nexus: { url: string; key: string } | null): void {
  if (on) return;
  on = true;
  Analytics.init({
    appName: APP_NAME, appVersion: appInfo.version, enableAnalytics: true,
    environment: APP_ENV,
    ...(nexus ? { platform: { backendUrl: nexus.url, apiKey: nexus.key, getDevice: describeDevice } } : {}),
  });
  track('app_open');
}
const quietly = (work: () => Promise<void>) => { if (on) void Promise.resolve().then(work).catch(() => {}); };
/** Only names of events and pages are sent: no names, amounts or descriptions. */
export const track = (name: AnalyticsEventName, payload?: Record<string, string | number | boolean | null>) => quietly(() => Analytics.track(name, payload));
export const screen = (name: string) => { quietly(() => Analytics.screen(name)); track('screen_view', { screen_name: name }); };
export const identify = (userId: string | null, authMethod?: string) => quietly(() => (userId ? Analytics.setUser(userId, authMethod ? { authMethod } : {}) : Analytics.clearUser()));
export const flush = () => quietly(() => Analytics.flush());

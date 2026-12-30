import { platform } from '@app/data';

/** Read from the Android project by webpack.config.js, so there is one version number. */
declare const __APP_VERSION__: string;
declare const __APP_BUILD__: string;

export const appInfo = { version: __APP_VERSION__, build: __APP_BUILD__, platform: 'web' as 'android' | 'ios' | 'web' };
/** A browser has no device id, so a random one is kept in this browser. */
export async function describeDevice() {
  const saved = await platform.store.get('device-id');
  const deviceId = saved ?? Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
  if (!saved) await platform.store.set('device-id', deviceId);
  return { deviceId, platform: 'web', osVersion: platform.device ?? '', appVersion: appInfo.version, buildNumber: appInfo.build, make: 'browser', model: platform.device ?? 'browser', manufacturer: 'browser' };
}

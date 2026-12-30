import DeviceInfo from 'react-native-device-info';
import { Platform } from 'react-native';

export const appInfo = { version: DeviceInfo.getVersion(), build: DeviceInfo.getBuildNumber(), platform: Platform.OS as 'android' | 'ios' | 'web' };
/** What Nexus lists under Devices. Holds nothing about the person. */
export async function describeDevice() {
  return {
    deviceId: await DeviceInfo.getUniqueId(), platform: appInfo.platform, osVersion: DeviceInfo.getSystemVersion(), appVersion: appInfo.version, buildNumber: appInfo.build,
    make: DeviceInfo.getBrand(), model: DeviceInfo.getModel(), manufacturer: await DeviceInfo.getManufacturer(),
  };
}

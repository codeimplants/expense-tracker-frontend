import 'react-native-get-random-values';
import NetInfo from '@react-native-community/netinfo';
import { AppState, Linking, Platform as RN } from 'react-native';
import DeviceInfo from 'react-native-device-info';
import * as Keychain from 'react-native-keychain';
import { MMKV } from 'react-native-mmkv';
import type { Platform } from './platform.types';

const kv = new MMKV({ id: 'app' });
const service = (key: string) => `app.${key}`;
export const platform: Platform = {
  isWeb: false,
  store: {
    get: async (key) => kv.getString(key) ?? null,
    set: async (key, value) => kv.set(key, value),
    remove: async (key) => kv.delete(key),
    keys: async (prefix) => kv.getAllKeys().filter((k) => k.startsWith(prefix)),
  },
  secrets: {
    get: async (key) => {
      const saved = await Keychain.getGenericPassword({ service: service(key) }).catch(() => false as const);
      return saved ? saved.password : null;
    },
    set: async (key, value) => {
      await Keychain.setGenericPassword('app', value, { service: service(key), accessible: Keychain.ACCESSIBLE.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY, storage: Keychain.STORAGE_TYPE.AES_GCM_NO_AUTH });
    },
    remove: async (key) => { await Keychain.resetGenericPassword({ service: service(key) }); },
  },
  device: `${DeviceInfo.getModel()}, ${RN.OS === 'ios' ? 'iOS' : 'Android'} ${DeviceInfo.getSystemVersion()}`,
  randomFill: (bytes) => crypto.getRandomValues(bytes as Uint8Array<ArrayBuffer>),
  onConnection: (callback) => {
    let was = true;
    const net = NetInfo.addEventListener((s) => {
      const now = s.isConnected !== false;
      if (now !== was) callback();
      was = now;
    });
    const app = AppState.addEventListener('change', (s) => { if (s === 'active') callback(); });
    return () => {
      net();
      app.remove();
    };
  },
  alone: (_name, work) => work(),
  addFile: async (form, image) => form.append('file', { uri: image.uri, type: image.mime, name: 'receipt' } as unknown as Blob),
  saveFile: async (file) => {
    // Loaded only when somebody exports.
    const [{ default: fs }, { default: Share }] = await Promise.all([import('react-native-fs'), import('react-native-share')]);
    const path = `${fs.CachesDirectoryPath}/${file.name}`;
    await fs.writeFile(path, file.data, file.encoding);
    await Share.open({ url: `file://${path}`, type: file.mime, filename: file.name, failOnCancel: false });
  },
  openSignIn: async (url) => { await Linking.openURL(url); },
};

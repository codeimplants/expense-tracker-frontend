import 'react-native-get-random-values';
import NetInfo from '@react-native-community/netinfo';
import { AppState, Linking, Platform as RN } from 'react-native';
import DeviceInfo from 'react-native-device-info';
import * as Keychain from 'react-native-keychain';
import { MMKV } from 'react-native-mmkv';
import type { Platform } from './platform.types';

const kv = new MMKV({ id: 'app' });
/** The folder is looked up each time, because iOS moves it when the app is updated. */
const photos = async () => {
  const { default: fs } = await import('react-native-fs');
  return { fs, folder: `${fs.DocumentDirectoryPath}/waiting-photos` };
};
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
      if (now !== was) callback(true);
      was = now;
    });
    const app = AppState.addEventListener('change', (s) => { if (s === 'active') callback(false); });
    return () => {
      net();
      app.remove();
    };
  },
  alone: (_name, work) => work(),
  files: {
    keep: async (id, image) => {
      const { fs, folder } = await photos();
      await fs.mkdir(folder);
      await fs.copyFile(image.uri, `${folder}/${id}`);
    },
    get: async (id, mime) => {
      const { fs, folder } = await photos();
      return (await fs.exists(`${folder}/${id}`)) ? { uri: `file://${folder}/${id}`, mime } : null;
    },
    remove: async (id) => {
      const { fs, folder } = await photos();
      if (await fs.exists(`${folder}/${id}`)) await fs.unlink(`${folder}/${id}`);
    },
    list: async () => {
      const { fs, folder } = await photos();
      return (await fs.exists(folder)) ? (await fs.readDir(folder)).map((f) => f.name) : [];
    },
  },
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

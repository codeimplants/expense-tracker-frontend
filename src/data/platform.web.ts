import type { KeyValue, Platform } from './platform.types';

let opening: Promise<IDBDatabase> | null = null;
function open(): Promise<IDBDatabase> {
  opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open('expense-manager', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('kv');
    req.onsuccess = () => {
      // The browser can close an idle connection. The next read opens it again.
      req.result.onclose = () => { opening = null; };
      resolve(req.result);
    };
    req.onerror = () => { opening = null; reject(req.error); };
  });
  return opening;
}
async function run<T>(mode: IDBTransactionMode, work: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('kv', mode);
    const req = work(tx.objectStore('kv'));
    tx.oncomplete = () => resolve(req.result);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}
const store: KeyValue = {
  get: async (key) => ((await run('readonly', (s) => s.get(key))) as string | undefined) ?? null,
  set: async (key, value) => { await run('readwrite', (s) => s.put(value, key)); },
  remove: async (key) => { await run('readwrite', (s) => s.delete(key)); },
  keys: async (prefix) => (await run('readonly', (s) => s.getAllKeys(IDBKeyRange.bound(prefix, `${prefix}\uffff`)))).map(String),
};

const PHOTO = 'photo:';
/** One address for each kept photo, however often it is shown. */
const addresses = new Map<string, string>();

export const platform: Platform = {
  isWeb: true,
  store,
  secrets: null,
  device: null,
  randomFill: (bytes) => crypto.getRandomValues(bytes as Uint8Array<ArrayBuffer>),
  onConnection: (callback) => {
    const visible = () => { if (document.visibilityState === 'visible') callback(false); };
    const network = () => callback(true);
    window.addEventListener('online', network);
    window.addEventListener('offline', network);
    document.addEventListener('visibilitychange', visible);
    return () => {
      window.removeEventListener('online', network);
      window.removeEventListener('offline', network);
      document.removeEventListener('visibilitychange', visible);
    };
  },
  alone: (name, work) => ('locks' in navigator ? (navigator.locks.request(name, work) as ReturnType<typeof work>) : work()),
  files: {
    // The browser keeps the photo itself, so it is still there after a restart.
    keep: async (id, image) => {
      const photo = await (await fetch(image.uri)).blob();
      await run('readwrite', (s) => s.put(photo, PHOTO + id));
    },
    get: async (id, mime) => {
      let uri = addresses.get(id);
      if (!uri) {
        const photo = (await run('readonly', (s) => s.get(PHOTO + id))) as Blob | undefined;
        if (!photo) return null;
        addresses.set(id, (uri = URL.createObjectURL(photo)));
      }
      return { uri, mime };
    },
    // The address stays until the page closes, because the photo may be on screen.
    remove: (id) => store.remove(PHOTO + id),
    list: async () => (await store.keys(PHOTO)).map((k) => k.slice(PHOTO.length)),
  },
  addFile: async (form, image) => form.append('file', await (await fetch(image.uri)).blob(), 'receipt'),
  saveFile: async (file) => {
    const bytes = file.encoding === 'base64' ? Uint8Array.from(atob(file.data), (ch) => ch.charCodeAt(0)) : file.data;
    const url = URL.createObjectURL(new Blob([bytes], { type: file.encoding === 'utf8' ? `${file.mime};charset=utf-8` : file.mime }));
    const a = document.createElement('a');
    a.href = url;
    a.download = file.name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  },
  openSignIn: async (url) => { window.location.assign(url); },
};

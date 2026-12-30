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

export const platform: Platform = {
  isWeb: true,
  store,
  secrets: null,
  device: null,
  randomFill: (bytes) => crypto.getRandomValues(bytes as Uint8Array<ArrayBuffer>),
  onConnection: (callback) => {
    const visible = () => { if (document.visibilityState === 'visible') callback(); };
    window.addEventListener('online', callback);
    window.addEventListener('offline', callback);
    document.addEventListener('visibilitychange', visible);
    return () => {
      window.removeEventListener('online', callback);
      window.removeEventListener('offline', callback);
      document.removeEventListener('visibilitychange', visible);
    };
  },
  alone: (name, work) => ('locks' in navigator ? (navigator.locks.request(name, work) as ReturnType<typeof work>) : work()),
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

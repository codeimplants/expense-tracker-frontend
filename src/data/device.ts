import { useCallback, useEffect, useState } from 'react';
import { platform } from './platform';
import { Store, useStore } from './store';

const values = new Map<string, Store<unknown>>();
/** A setting kept on this device only, such as the theme or the app lock. */
export function useDeviceSetting<T>(key: string, initial: T): { value: T; ready: boolean; set: (v: T) => Promise<void> } {
  let store = values.get(key) as Store<T | undefined> | undefined;
  if (!store) values.set(key, (store = new Store<T | undefined>(undefined)) as Store<unknown>);
  const s = store;
  const value = useStore(s);
  const [ready, setReady] = useState(value !== undefined);
  useEffect(() => {
    if (s.get() !== undefined) { setReady(true); return; }
    platform.store.get(`setting:${key}`).then((text) => {
      if (s.get() === undefined) s.set(text === null ? initial : (JSON.parse(text) as T));
    }).catch(() => s.set(initial)).finally(() => setReady(true));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const set = useCallback(async (v: T) => {
    s.set(v);
    await platform.store.set(`setting:${key}`, JSON.stringify(v));
  }, [key, s]);
  return { value: value === undefined ? initial : value, ready, set };
}

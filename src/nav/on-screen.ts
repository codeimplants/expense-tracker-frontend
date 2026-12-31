import { NavigationContext } from '@react-navigation/native';
import { useCallback, useContext, useSyncExternalStore } from 'react';

/** False for a page that lies under another one or in another tab. Parts outside any page are always on screen. */
export function useOnScreen(): boolean {
  const page = useContext(NavigationContext);
  const subscribe = useCallback((tell: () => void) => {
    const off = [page?.addListener('focus', tell), page?.addListener('blur', tell)];
    return () => off.forEach((f) => f?.());
  }, [page]);
  const now = () => page?.isFocused() ?? true;
  return useSyncExternalStore(subscribe, now, now);
}

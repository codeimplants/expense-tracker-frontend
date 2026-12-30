import { useEffect } from 'react';

/** Takes away the loading picture of index.html once there is something to see. */
export function usePainted(ready: boolean): void {
  useEffect(() => { if (ready) document.getElementById('boot')?.remove(); }, [ready]);
}
/** Scroll bars, form controls and the browser's own bar follow the theme chosen in the app. */
export function paintBrowser(dark: boolean, page: string, bar: string): void {
  document.documentElement.style.colorScheme = dark ? 'dark' : 'light';
  document.body.style.background = page;
  for (const m of document.querySelectorAll('meta[name=theme-color]')) m.setAttribute('content', bar);
}

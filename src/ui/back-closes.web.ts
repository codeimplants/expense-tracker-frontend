import { useEffect, useRef } from 'react';

/**
 * In a browser the back button only knows about pages, so it used to change the page behind an open window. Every open
 * window now adds one step to the browser's history. Going back removes that step and closes the window instead.
 * The step keeps the state of the page below, because the navigation library finds its page by the id in there.
 */
const windows: { close: () => void }[] = [];
let steps = 0;
/** Set while the browser takes extra steps away. Called when it has. */
let landed: (() => void) | null = null;
let pageId: unknown;
const real = { push: window.history.pushState.bind(window.history), go: window.history.go.bind(window.history) };
const idOf = (state: unknown) => (state as { id?: unknown } | null)?.id;

/** Makes the number of extra steps match the windows that are open. */
function settle() {
  if (landed) return;
  if (steps < windows.length) {
    pageId = idOf(window.history.state);
    while (steps < windows.length) { real.push(window.history.state, ''); steps++; }
  } else if (steps > windows.length) {
    const url = window.location.href;
    const extra = steps - windows.length;
    steps = windows.length;
    const done = () => {
      clearTimeout(timer);
      landed = null;
      // The address may have changed while the window was open.
      if (idOf(window.history.state) === pageId && window.location.href !== url) window.history.replaceState(window.history.state, '', url);
      settle();
    };
    const timer = setTimeout(done, 1000);
    landed = done;
    real.go(-extra);
  }
}
window.addEventListener('popstate', (e) => {
  if (landed) {
    e.stopImmediatePropagation();
    return landed();
  }
  if (!steps) return;
  if (idOf(e.state) !== pageId) { steps = 0; return; } // went further back than the window's own step
  e.stopImmediatePropagation();
  steps--;
  // Pressed just after a window closed, before its step was taken away: the person means the page.
  if (!windows.length) { const left = steps; steps = 0; real.go(-1 - left); return; }
  windows.at(-1)?.close();
  // A window that asks something before it closes stays open, and needs its step again.
  setTimeout(settle, 100);
}, true);
// A page opened from a window takes the place of the window's step, so going back from it skips the closed window.
window.history.pushState = (state, title, url) => {
  if (!steps) return real.push(state, title, url);
  steps--;
  window.history.replaceState(state, title, url);
};
window.history.go = (delta = 0) => {
  const extra = delta < 0 ? steps : 0;
  if (extra) steps = 0;
  real.go(delta - extra);
};

/** `page` is for a form that asks before it closes. Windows opened from it always close first. */
export function useBackCloses(open: boolean, close: () => void, page = false): void {
  const latest = useRef(close);
  useEffect(() => { latest.current = close; });
  useEffect(() => {
    if (!open) return;
    const me = { close: () => latest.current() };
    if (page) windows.unshift(me);
    else windows.push(me);
    settle();
    return () => {
      windows.splice(windows.indexOf(me), 1);
      // Whatever closed it may open a page or another window next, which then takes over the step. Browsers skip steps that
      // are added without a new tap, so taking it away and adding it again would not do.
      setTimeout(settle, 450);
    };
  }, [open, page]);
}

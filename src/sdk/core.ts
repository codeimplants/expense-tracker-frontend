import { AppCore } from '@codeimplants/app-core';
import { appInfo } from './app-info';

/** Keeps the app's health in one place: whether it is online, in front, and what has crashed. */
export const appCore = new AppCore({ errorConfig: { maxRetries: 3, supportThreshold: 2, recoveryThreshold: 5 }, featureFlags: {} });

export function reportCrash(error: unknown, where: string, componentStack?: string): void {
  const e = error instanceof Error ? error : new Error(String(error));
  if (__DEV__) console.error(`[${where}]`, e);
  try {
    appCore.reportCrash({ error: e, componentStack, timestamp: Date.now(), appVersion: appInfo.version, metadata: { where } } as unknown as Parameters<AppCore['reportCrash']>[0]);
  } catch { /* reporting a problem must never cause another */ }
}
let watching = false;
/** Errors that no screen caught. */
export function watchCrashes(): void {
  if (watching) return;
  watching = true;
  const native = (globalThis as { ErrorUtils?: { getGlobalHandler(): (e: unknown, fatal?: boolean) => void; setGlobalHandler(h: (e: unknown, fatal?: boolean) => void): void } }).ErrorUtils;
  if (native?.setGlobalHandler) {
    const before = native.getGlobalHandler();
    native.setGlobalHandler((e, fatal) => { reportCrash(e, fatal ? 'fatal' : 'uncaught'); before?.(e, fatal); });
    return;
  }
  if (typeof window === 'undefined' || !window.addEventListener) return;
  window.addEventListener('error', (e) => { if (e.error) reportCrash(e.error, 'uncaught'); });
  window.addEventListener('unhandledrejection', (e) => reportCrash(e.reason, 'promise'));
}

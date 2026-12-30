import { VersionSDK, type VCDecision } from '@codeimplants/version-control';
import { connectivityService } from '@codeimplants/app-network';
import { initializeUIKit, UpdateModal } from '@codeimplants/ui-kit';
import { APP_NAME, APP_PACKAGE, APP_SLUG } from '@app/contract';
import { useServerConfig, useSession } from '@app/data';
import { useScreenName } from '@app/nav';
import { useTheme } from '@app/ui';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Linking } from 'react-native';
import { APP_STORE_URL, NEXUS_API_KEY, NEXUS_API_URL, PLAY_STORE_URL } from '@/config';
import { t } from '@/i18n';
import { identify, flush, screen, startAnalytics, track } from './analytics';
import { appInfo } from './app-info';
import { appCore } from './core';
import { setStoreUrl } from './review';
import { StoppedPage, UpdatePage } from './stop-pages';
import { useHelp } from './support';
import { versions } from './versions';

const OWN_STORE = appInfo.platform === 'ios' ? APP_STORE_URL : PLAY_STORE_URL;
const RECHECK = 30 * 60_000;
const STOPS = new Set(['MAINTENANCE', 'KILL_SWITCH', 'BLOCKED']);

/** Everything that watches the app from the side. It is loaded after the first page is on screen. */
export default function Watchers() {
  const { data, isPending } = useServerConfig();
  // The address and the key belong together, so they come from the same place.
  const { nexusUrl, nexusKey } = NEXUS_API_URL && NEXUS_API_KEY ? { nexusUrl: NEXUS_API_URL, nexusKey: NEXUS_API_KEY } : data?.platform ?? {};
  const known = !isPending;
  useEffect(() => { if (known) startAnalytics(nexusUrl && nexusKey ? { url: nexusUrl, key: nexusKey } : null); }, [known, nexusUrl, nexusKey]);
  return (
    <>
      <Health />
      <Usage ready={known} />
      {nexusUrl && nexusKey ? <Versions url={nexusUrl} apiKey={nexusKey} /> : null}
    </>
  );
}

/** Tells the services whether the app is online and in front. What people see about the connection is in `SyncNotice`. */
function Health() {
  useEffect(() => {
    let was: boolean | null = null;
    const net = connectivityService.subscribe(({ isOnline }: { isOnline: boolean }) => {
      appCore.updateConnectivity(isOnline);
      if (was && !isOnline) track('offline_detected');
      was = isOnline;
    });
    appCore.onInit();
    const app = AppState.addEventListener('change', (s) => {
      if (s === 'active') appCore.onResume();
      else if (s === 'background') { appCore.onPause(); track('app_background'); flush(); }
    });
    return () => {
      net();
      app.remove();
    };
  }, []);
  return null;
}
function Usage({ ready }: { ready: boolean }) {
  const { status, profile } = useSession();
  const name = useScreenName();
  const id = profile?.userId ?? null;
  const method = profile?.email ? 'email' : 'phone';
  const was = useRef<string | null | undefined>(undefined);
  useEffect(() => {
    if (!ready || status === 'loading' || (status === 'signedIn' && !id)) return;
    if (id) {
      identify(id, method);
      if (was.current === null) track('login_success', { method });
    } else if (was.current) {
      track('logout');
      identify(null);
    }
    was.current = id;
  }, [ready, status, id, method]);
  useEffect(() => { if (ready && name) screen(name); }, [ready, name]);
  return null;
}
/** Nexus can ask for an update, or stop the app for maintenance. A failed check never stops anyone. */
function Versions({ url, apiKey }: { url: string; apiKey: string }) {
  const { colors: c } = useTheme();
  const help = useHelp(null);
  const [decision, setDecision] = useState<VCDecision | null>(null);
  const [later, setLater] = useState(false);
  const last = useRef(0);
  const check = useCallback(async (): Promise<boolean> => {
    last.current = Date.now();
    const d = await VersionSDK.init({ backendUrl: url, apiKey, appId: appInfo.platform === 'web' ? APP_SLUG : APP_PACKAGE, platform: appInfo.platform, version: appInfo.version, timeout: 8000 }).checkVersion().catch(() => null);
    if (!d) return false;
    const flags = (d.raw as { featureFlags?: Record<string, boolean> } | undefined)?.featureFlags;
    if (flags) appCore.updateConfig({ featureFlags: flags });
    setStoreUrl(OWN_STORE || d.storeUrl);
    setDecision(d);
    if (d.action === 'SOFT_UPDATE' || d.action === 'FORCE_UPDATE') track('app_update_prompt_shown', { action: d.action });
    return d.action === 'SOFT_UPDATE' || d.action === 'FORCE_UPDATE';
  }, [url, apiKey]);
  useEffect(() => {
    initializeUIKit({ appVersion: appInfo.version });
    void check();
    versions.check = () => { setLater(false); return check(); };
    const app = AppState.addEventListener('change', (s) => { if (s === 'active' && Date.now() - last.current > RECHECK) void check(); });
    return () => { versions.check = null; app.remove(); };
  }, [check]);
  const action = decision?.action ?? 'NONE';
  if (STOPS.has(action)) return <StoppedPage title={action === 'MAINTENANCE' ? t('Back in a few minutes') : t('{app} is not available', { app: APP_NAME })} message={decision?.message ?? null} help={help} onRetry={check} />;
  // A web page is always the newest version.
  if (appInfo.platform === 'web' || (action !== 'SOFT_UPDATE' && action !== 'FORCE_UPDATE')) return null;
  const store = OWN_STORE || decision?.storeUrl || `https://play.google.com/store/apps/details?id=${APP_PACKAGE}`;
  const update = () => void Linking.openURL(store).catch(() => {});
  if (action === 'FORCE_UPDATE') return <UpdatePage message={decision?.message || null} onUpdate={update} help={help} />;
  return <UpdateModal visible={!later} title={t('A new version is ready')} description={decision?.message || t('Update to get the latest improvements.')} updateButtonText={t('Update')} skipButtonText={t('Later')} primaryColor={c.brand} onUpdate={update} onSkip={() => setLater(true)} />;
}

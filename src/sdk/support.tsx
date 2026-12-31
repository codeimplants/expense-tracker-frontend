import { SupportProvider, useSupport, type ErrorContext, type SupportConfig } from '@codeimplants/support';
import { useServerConfig } from '@app/data';
import { useMemo, type ReactNode } from 'react';
import { SUPPORT_EMAIL, SUPPORT_PHONE, SUPPORT_WHATSAPP } from '@/config';
import { t } from '@/i18n';
import { appInfo } from './app-info';

type Contact = { whatsapp: string | null; email: string | null; phone: string | null };
const NOBODY: Contact = { whatsapp: null, email: null, phone: null };
/** From src/config, or else from the server's settings, where changing them needs no new app. */
export function useSupportContact(): Contact {
  const theirs = useServerConfig().data?.platform.support ?? NOBODY;
  return { whatsapp: SUPPORT_WHATSAPP || theirs.whatsapp, email: SUPPORT_EMAIL || theirs.email, phone: SUPPORT_PHONE || theirs.phone };
}
/** The form the CodeImplants screens expect. */
export const contactFor = (s: Contact) => ({ ...(s.whatsapp ? { whatsapp: { number: s.whatsapp } } : {}), ...(s.email ? { email: { address: s.email } } : {}), ...(s.phone ? { phone: { number: s.phone } } : {}) });

export function Support({ children }: { children: ReactNode }) {
  const s = useSupportContact();
  const config = useMemo((): SupportConfig => ({
    ...(s.whatsapp ? { whatsapp: { number: s.whatsapp } } : {}), ...(s.email ? { email: { address: s.email } } : {}), ...(s.phone ? { phone: { number: s.phone } } : {}),
  }), [s.whatsapp, s.email, s.phone]);
  return <SupportProvider config={config}>{children}</SupportProvider>;
}
/** For the Help section of the account page. Empty when the server names no contact. */
export function useHelp(userId: string | null) {
  const context = useMemo((): ErrorContext => ({
    errorMessage: t('I have a question'), timestamp: new Date().toISOString(), appVersion: appInfo.version, platform: appInfo.platform, os: appInfo.platform, ...(userId ? { userId } : {}),
  }), [userId]);
  const s = useSupport(context);
  return ([['whatsapp', 'WhatsApp', s.openWhatsApp], ['email', 'Email', s.sendEmail], ['phone', 'Call', s.makeCall]] as const)
    .filter(([method]) => s.isMethodAvailable(method)).map(([method, label, open]) => ({ method, label, open: () => void open() }));
}

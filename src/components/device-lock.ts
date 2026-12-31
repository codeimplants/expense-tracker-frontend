import { t } from '@/i18n';
import ReactNativeBiometrics from 'react-native-biometrics';

const sensor = new ReactNativeBiometrics({ allowDeviceCredentials: true });
/** Asks for a fingerprint, face or the phone's own PIN. The app never sees or stores any of them. */
export async function unlock(reason: string): Promise<boolean> {
  const r = await sensor.simplePrompt({ promptMessage: reason, cancelButtonText: t('Cancel') }).catch(() => ({ success: false }));
  return r.success;
}
export const phoneHasLock = async (): Promise<boolean> => (await sensor.isSensorAvailable().catch(() => ({ available: false }))).available;
export const lockAllowed = (): boolean => true;
/** Turning the lock on asks once, so it is known to work. */
export const enroll = unlock;

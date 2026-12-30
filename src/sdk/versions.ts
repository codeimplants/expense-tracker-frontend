
import { t } from '@/i18n';/** Filled in while the version check is running, so the settings can ask again. */
export const versions: { check: (() => Promise<boolean>) | null } = { check: null };
/** True when Nexus knows a newer version. */
export async function checkForUpdate(): Promise<boolean> {
  if (!versions.check) throw new Error(t('Updates can’t be checked right now.'));
  return versions.check();
}

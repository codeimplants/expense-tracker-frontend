import { AppReview } from '@codeimplants/app-review';
import { APP_PACKAGE } from '@app/contract';
import { platform } from '@app/data';

let ready = false;
function start() {
  if (ready) return;
  ready = true;
  AppReview.init({ android: { packageName: APP_PACKAGE }, storage: { getItem: (k) => platform.store.get(k), setItem: (k, v) => platform.store.set(k, v) } });
}
/** The version check knows the store's address. */
export function setStoreUrl(storeUrl: string | undefined): void {
  start();
  if (storeUrl) AppReview.configure({ storeUrl });
}
/** After something went well, such as settling up. The package decides whether it is time to ask for a rating. */
export function wentWell(): void {
  start();
  void AppReview.recordMilestone().then(() => AppReview.requestIfEligible()).catch(() => {});
}

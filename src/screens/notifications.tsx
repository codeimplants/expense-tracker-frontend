import { Redirect } from '@app/nav';

/** Kept for links people already have. */
export default function Notifications() {
  return <Redirect href="/activity?tab=you" />;
}

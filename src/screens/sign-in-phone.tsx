import { Redirect } from '@app/nav';
import { useNext } from '@/components/auth-frame';

/** Kept for links people already have, from when signing up, email and passwords had pages of their own. */
export default function PhoneSignIn() {
  return <Redirect href={`/sign-in?next=${encodeURIComponent(useNext())}`} />;
}

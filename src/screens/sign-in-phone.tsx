import { Redirect } from '@app/nav';
import { useNext } from '@/components/auth-frame';

/** Kept for links people already have. */
export default function PhoneSignIn() {
  return <Redirect href={`/sign-in?with=phone&next=${encodeURIComponent(useNext())}`} />;
}

import { useSession } from '@app/data';
import type { ComponentType } from 'react';
import { useSpoken } from '@/i18n';

/** Never draws a page of the app for someone who is not signed in. */
export const guard = (Page: ComponentType) => function Guarded() {
  return useSession().status === 'signedIn' ? <Page /> : null;
};
/**
 * Draws the page again in the new words when the language changes. Only what is inside the page is replaced: taking the
 * navigation itself down and up again would close every page on a phone at once.
 */
export const inWords = (Page: ComponentType) => function InWords() {
  return <Page key={useSpoken()} />;
};

import { toDecimalString } from '@app/money';

/** A standard UPI payment link. The app that opens it asks the user to confirm. */
export function upiLink(p: { upiId: string; name: string; amountMinor: bigint; note: string }): string {
  const q = [
    ['pa', p.upiId], ['pn', p.name], ['am', toDecimalString(p.amountMinor, 'INR')], ['cu', 'INR'], ['tn', p.note.slice(0, 60)],
  ].map(([k, v]) => `${k}=${encodeURIComponent(v!).replace(/%40/g, '@')}`);
  return `upi://pay?${q.join('&')}`;
}

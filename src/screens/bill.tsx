import { APP_NAME } from '@app/contract';
import { claimItem, isOffline, joinBill, loadBill, savedGuest, type Guest, type PublicBill, messageOf } from '@app/data';
import { allocate, formatMoney } from '@app/money';
import { Banner, Button, Card, Empty, Field, List, ListRow, Loading, Row, Screen, Stack, tabular, Text, Tick, useOverlays } from '@app/ui';
import { useLocalSearchParams } from '@app/nav';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Logo } from '@/components/logo';
import { useAction } from '@/components/page';
import { cap } from '@/components/words';
import { t } from '@/i18n';

/** What the guest's items come to, with their part of tax, tip and discount if every item gets chosen. */
function mySum(b: PublicBill, me: string) {
  let [mine, all, extra] = [0n, 0n, 0n];
  for (const i of b.items) {
    if (i.kind !== 'item') { extra += i.kind === 'discount' ? -i.amountMinor : i.amountMinor; continue; }
    all += i.amountMinor;
    if (i.guestIds.includes(me)) mine += allocate(i.amountMinor, i.guestIds.map((id) => ({ id, weight: 1n })), i.id).get(me) ?? 0n;
  }
  const size = extra < 0n ? -extra : extra;
  const part = all > 0n && size > 0n ? allocate(size, [{ id: 'me', weight: mine }, { id: 'rest', weight: all - mine }], b.id).get('me') ?? 0n : 0n;
  return { items: mine, total: mine + (extra < 0n ? -part : part), extra: size > 0n };
}
export default GuestBill;
function GuestBill() {
  const { token } = useLocalSearchParams<{ token: string }>();
  const [bill, setBill] = useState<PublicBill | null>(null);
  const [error, setError] = useState<{ text: string; offline: boolean } | null>(null);
  const [guest, setGuest] = useState<Guest | null | undefined>(undefined);
  const [name, setName] = useState('');
  const [busy, run] = useAction();
  const { toast } = useOverlays();
  // Taps show at once and are saved one after another, so tapping quickly never loses one.
  const [taps, setTaps] = useState<Record<string, boolean>>({});
  const saving = useRef<Promise<void>>(Promise.resolve());
  const saves = useRef(0);
  const load = useCallback(async () => {
    const before = saves.current;
    try {
      const fresh = await loadBill(token);
      if (before === saves.current) setBill(fresh); // otherwise it is older than the last tap
      setError(null);
    } catch (e) {
      setError({ text: messageOf(e), offline: isOffline(e) });
    }
  }, [token]);
  useEffect(() => {
    void savedGuest(token).then(setGuest);
    void load();
    const t = setInterval(() => void load(), 5000);
    return () => clearInterval(t);
  }, [token, load]);
  const me = guest && bill?.guests.some((g) => g.id === guest.guestId) ? guest : null;
  const join = () => { if (name.trim()) void run(async () => { const r = await joinBill(token, name.trim()); setGuest({ guestId: r.guestId, guestToken: r.guestToken }); setBill(r.bill); }); };
  const toggle = (id: string, mine: boolean) => {
    const guestToken = me!.guestToken;
    setTaps((t) => ({ ...t, [id]: mine }));
    saving.current = saving.current.then(async () => {
      try {
        setBill(await claimItem(token, id, guestToken, mine));
      } catch (e) {
        toast({ text: messageOf(e), icon: 'alert' });
      }
      saves.current += 1;
      setTaps((t) => (t[id] === mine ? Object.fromEntries(Object.entries(t).filter(([k]) => k !== id)) : t));
    });
  };
  const shown = bill && me ? { ...bill, items: bill.items.map((i) => { const mine = taps[i.id]; return mine === undefined ? i : { ...i, guestIds: [...i.guestIds.filter((x) => x !== me.guestId), ...(mine ? [me.guestId] : [])] }; }) } : bill;
  let body;
  if (error && (!bill || !error.offline)) body = <Empty icon={error.offline ? 'offline' : 'clock'} title={error.offline ? t('You’re offline') : t('This bill isn’t open')} body={error.text}>{error.offline ? <Button kind="secondary" label={t('Try again')} onPress={() => void load()} /> : null}</Empty>;
  else if (!bill || guest === undefined) body = <Loading />;
  else {
    const sum = me ? mySum(shown!, me.guestId) : null;
    body = (
      <Stack>
        <Stack gap={4}><Text variant="display">{bill.title}</Text><Text tone="textMuted">{me ? t('Tap everything you had. If you shared something, everyone who shared it should tap it.') : t('Enter your name, then tap what you had.')}</Text></Stack>
        {error?.offline ? <Banner icon="offline" tone="warning">{t('You’re offline. Choices can’t be saved right now.')}</Banner> : null}
        {me ? null : <Card><Stack><Field label={t('Your name')} value={name} onChangeText={setName} autoCapitalize="words" autoComplete="name" maxLength={40} onSubmitEditing={join} /><Button label={t('Join the bill')} busy={busy} disabled={!name.trim()} onPress={join} /></Stack></Card>}
        <List>{shown!.items.filter((i) => i.kind === 'item').map((i) => {
          const mine = !!me && i.guestIds.includes(me.guestId);
          const others = i.guestIds.filter((x) => x !== me?.guestId).map((x) => bill.guests.find((g) => g.id === x)?.name ?? t('Guest'));
          const who = [mine ? t('You') : '', ...others].filter(Boolean).join(', ');
          return <ListRow key={i.id} testID="guest-item" selected={mine} label={`${mine ? t('Yours') : t('Not yours')}: ${i.name}, ${formatMoney(i.amountMinor, bill.currency)}`} left={me ? <Tick checked={mine} /> : undefined} title={i.name || t('Item')} subtitle={who || t('Nobody yet')} right={<Text variant="strong" style={tabular}>{formatMoney(i.amountMinor, bill.currency)}</Text>} {...(me ? { onPress: () => toggle(i.id, !mine) } : {})} />;
        })}</List>
        {bill.items.some((i) => i.kind !== 'item') ? <Stack gap={4}>{bill.items.filter((i) => i.kind !== 'item').map((i) => <Row key={i.id} style={{ justifyContent: 'space-between' }}><Text tone="textMuted">{cap(i.kind)}</Text><Text tone="textMuted" style={tabular}>{formatMoney(i.kind === 'discount' ? -i.amountMinor : i.amountMinor, bill.currency)}</Text></Row>)}</Stack> : null}
        {sum ? <Card><Row style={{ justifyContent: 'space-between' }}><Stack gap={2} style={{ flex: 1 }}><Text variant="heading">{t('Your part')}</Text>{sum.extra ? <Text variant="small" tone="textMuted">{t('Items {amount}, plus your part of tax, tip and discount. It’s final once everything is chosen.', { amount: formatMoney(sum.items, bill.currency) })}</Text> : null}</Stack><Text variant="display" style={tabular} testID="guest-total">{formatMoney(sum.total, bill.currency)}</Text></Row></Card> : null}
        <Text variant="small" tone="textMuted" center>{t('Shared with {APP_NAME}. The person who paid checks everything before saving. You can’t pay here.', { APP_NAME })}</Text>
      </Stack>
    );
  }
  return <Screen alone width={560}><Logo size={26} />{body}</Screen>;
}

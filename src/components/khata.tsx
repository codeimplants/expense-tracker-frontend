import { uuidv7, type Khata, type KhataEntry, type KhataEntryKind, type KhataKind } from '@app/contract';
import { addUp, deleteKhataEntry, readAmount, saveKhataEntry } from '@app/data';
import { formatMoney, getCurrency } from '@app/money';
import { Button, DateField, ErrorText, Field, IconTile, Input, Row, Segments, Sheet, Stack, tabular, Text, today, useColors, useOverlays, type IconName, type Tone } from '@app/ui';
import { useState } from 'react';
import { t } from '@/i18n';
import { useStale } from './conflict';
import { useAction, useSaveCheck } from './page';
import { abs, amountText, orKept } from './words';

export const KINDS: Record<KhataKind, { icon: IconName; color: string; name: string }> = {
  maid: { icon: 'spray-can', color: '#D6336C', name: 'Maid' }, landlord: { icon: 'key', color: '#0369A1', name: 'Landlord' }, milk: { icon: 'droplets', color: '#12805C', name: 'Milk' },
  shop: { icon: 'shopping-basket', color: '#B45309', name: 'Shop' }, gym: { icon: 'dumbbell', color: '#7048E8', name: 'Gym' }, office: { icon: 'briefcase', color: '#4F46E5', name: 'Office' }, other: { icon: 'khata', color: '#0F766E', name: 'Other' },
};
export const KhataIcon = ({ kind, size = 48 }: { kind: KhataKind; size?: number }) => <IconTile icon={KINDS[kind].icon} color={KINDS[kind].color} size={size} />;

/** What a khata says at a glance: what is owed, or what was paid this month when no balance is kept. */
export function standing(k: Khata): { words: string; minor: bigint; tone: Tone } {
  if (!k.keepsBalance) return { words: t('Paid this month'), minor: k.monthMinor, tone: 'text' };
  if (k.balanceMinor > 0n) return { words: t('You owe'), minor: k.balanceMinor, tone: 'negative' };
  if (k.balanceMinor < 0n) return { words: k.kind === 'office' ? t('You get back') : t('Paid in advance'), minor: -k.balanceMinor, tone: 'positive' };
  return { words: t('Nothing due'), minor: 0n, tone: 'textMuted' };
}
export const sumOf = (list: readonly Khata[], of: (k: Khata) => bigint) => addUp(list.map((k) => ({ currency: k.currency, amountMinor: of(k) }))).filter((x) => x.amountMinor !== 0n);

export const ENTRY: Record<KhataEntryKind, { name: string; tone: Tone }> = { paid: { name: 'You paid', tone: 'positive' }, due: { name: 'Amount due', tone: 'negative' }, received: { name: 'You received', tone: 'text' } };
const TABS: Record<KhataEntryKind, string> = { paid: 'Paid', due: 'Due', received: 'Received' };

export type Editing = { entry: KhataEntry } | { kind: KhataEntryKind };
interface Draft { id: string; kind: KhataEntryKind; amount: string; date: string; note: string; entry: KhataEntry | null }
/** Notes one payment or one amount that is due. */
export function EntrySheet({ khata: k, editing, onClose }: { khata: Khata; editing: Editing | null; onClose: () => void }) {
  const c = useColors();
  const { confirm, toast } = useOverlays();
  const saveOver = useStale();
  const sure = useSaveCheck();
  const [busy, run] = useAction();
  const [seen, setSeen] = useState<Editing | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [start, setStart] = useState<Draft | null>(null);
  const [tried, setTried] = useState(false);
  // Usually everything that is due is paid at once.
  const usual = (kind: KhataEntryKind) => (kind === 'paid' && k.keepsBalance && k.balanceMinor > 0n ? amountText(k.balanceMinor, k.currency) : kind === 'due' && k.monthlyMinor ? amountText(k.monthlyMinor, k.currency) : '');
  if (editing !== seen) {
    setSeen(editing);
    if (editing) {
      const entry = 'entry' in editing ? editing.entry : null;
      const next: Draft = entry ? { id: entry.id, kind: entry.kind, amount: amountText(entry.amountMinor, k.currency), date: entry.occurredOn, note: entry.note ?? '', entry }
        : { id: uuidv7(), kind: (editing as { kind: KhataEntryKind }).kind, amount: usual((editing as { kind: KhataEntryKind }).kind), date: today(), note: '', entry: null };
      setDraft(next);
      setStart(next);
      setTried(false);
    }
  }
  const d = draft ?? { id: '', kind: 'paid' as const, amount: '', date: today(), note: '', entry: null };
  const set = (patch: Partial<Draft>) => setDraft({ ...d, ...patch });
  const amount = readAmount(d.amount, k.currency) ?? 0n;
  const dirty = JSON.stringify([d.kind, d.amount, d.date, d.note]) !== JSON.stringify([start?.kind, start?.amount, start?.date, start?.note]);
  const close = async () => { if (!dirty || (await confirm({ title: t('Close without saving?'), body: t('What you typed here will be lost.'), confirm: t('Close'), cancel: t('Keep editing'), danger: true }))) onClose(); };
  const save = async () => {
    setTried(true);
    if (amount <= 0n) return;
    if (d.entry && !(await sure())) return;
    void run(async () => {
      await saveOver('this entry', d.entry?.version ?? null, (baseVersion) => saveKhataEntry(k, d.id, { kind: d.kind, amountMinor: amount, occurredOn: d.date, note: d.note.trim() || null, baseVersion }, d.entry));
      onClose();
      toast(orKept(t('Saved.')));
    });
  };
  const remove = async () => {
    const e = d.entry!;
    if (!(await confirm({ title: t('Delete this entry?'), body: `${t(ENTRY[e.kind].name)} · ${formatMoney(e.amountMinor, k.currency)}`, confirm: t('Delete'), danger: true }))) return;
    void run(async () => { await deleteKhataEntry(k, e); onClose(); toast(orKept(t('Entry deleted.'))); });
  };
  const kinds = (k.keepsBalance || d.entry?.kind === 'due' ? ['paid', 'due', 'received'] : ['paid', 'received']) as KhataEntryKind[];
  return (
    <Sheet open={!!editing} onClose={() => void close()} title={d.entry ? t('Edit entry') : t('Add an entry')} picture={<KhataIcon kind={k.kind} size={42} />}
      footer={<Stack gap={8}><Button label={t('Save')} busy={busy} onPress={save} />{d.entry ? <Button kind="plain" small label={t('Delete entry')} onPress={() => void remove()} /> : null}</Stack>}>
      <Segments label={t('What happened?')} value={d.kind} onChange={(kind) => set({ kind, ...(!d.entry && d.amount === usual(d.kind) ? { amount: usual(kind) } : {}) })} options={kinds.map((key) => ({ key, label: t(TABS[key]) }))} />
      <Text variant="small" tone="textMuted">{d.kind === 'paid' ? t('Money you gave to {name}.', { name: k.name }) : d.kind === 'due' ? t('Money you have to give to {name}.', { name: k.name }) : t('Money {name} gave you.', { name: k.name })}</Text>
      <Row gap={6} style={{ backgroundColor: c.subtle, borderRadius: 22, paddingHorizontal: 18, borderWidth: 1, borderColor: tried && amount <= 0n ? c.negative : c.edge }}>
        <Text variant="title" role="none" tone="textMuted" style={{ fontSize: 23.3, lineHeight: 30.6 }}>{getCurrency(k.currency).symbol}</Text>
        <Input bare aria-label={t('Amount')} value={d.amount} onChangeText={(a) => set({ amount: a })} placeholder="0" inputMode="decimal" number="sum" invalid={tried && amount <= 0n} style={[{ flex: 1, fontSize: 32, fontFamily: 'Figtree_700Bold', height: 68, paddingVertical: 0 }, tabular]} />
      </Row>
      {tried && amount <= 0n ? <ErrorText>{t('Enter an amount above zero.')}</ErrorText> : null}
      <Row><DateField label={t('Date')} value={d.date} onChange={(date) => set({ date })} /></Row>
      <Field label={t('Note (optional)')} value={d.note} onChangeText={(note) => set({ note })} maxLength={200} />
    </Sheet>
  );
}
export const moneyOf = (k: Pick<Khata, 'currency'>, minor: bigint) => formatMoney(abs(minor), k.currency);

import { categoryById, FREQUENCIES, SPLIT_NAMES, uuidv7, type Expense, type Frequency, type Group, type Member } from '@app/contract';
import { wentWell } from '@app/sdk';
import {
  blankItem, changeGroup, discardChange, evaluate, finishLiveSplit, groupInput, isOffline, keepPhoto, linkReceipts, lookUpRate, openDirectGroup, rememberCategory, saveExpense, saveGroup, saveRecurring, sendKeptPhoto, startLiveSplit, toDefaultSplit, uploadReceipt,
  readAmount, TYPED_RATE, useDeviceSetting, useGroups, useOnline, useSession, withAmount, withGuess, type ExpenseForm, type PickedImage, type Repeat,
} from '@app/data';
import { formatMoney, getCurrency, hasOperator, toDecimalString } from '@app/money';
import { Banner, Button, Card, Chip, Chips, DateField, dateText, DateSheet, ErrorText, Field, Icon, IconButton, IconTile, Input, List, radii, Row, Segments, Sheet, Stack, tabular, Text, useColors, useOverlays, useWide, type IconName, type InputRef } from '@app/ui';
import { useRouter } from '@app/nav';
import { useMemo, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import { t } from '@/i18n';
import { fromServer } from '@/i18n/server';
import { useConflict } from './conflict';
import { Page, useAction, useBack, useSaveCheck, useUnsavedGuard } from './page';
import { CategorySheet, CurrencySheet } from './pickers';
import { PaymentEditor } from './payment-editor';
import { Receipts, usePhoto } from './receipts';
import { SplitSheet, PayerSheet } from './split-sheet';
import { settingRow } from './settings-sheet';
import { groupIcon } from './sidebar';
import { TargetSheet, type Target } from './target-sheet';
import { abs, activeMembers, canWrite, defaultRepeat, groupTitle, keptWords, myEffect, nameIn, orKept, plural, rateSource, repeatText } from './words';
import { Face } from '@/components/face';

const UNIT_NAMES: Record<Frequency, string> = { daily: 'Days', weekly: 'Weeks', monthly: 'Months', yearly: 'Years' };
export type EditorMode = { kind: 'new' } | { kind: 'edit'; expense: Expense } | { kind: 'rule'; rule: { id: string; version: number; active: boolean; timezone: string } } | { kind: 'live'; liveId: string };
export const LAST_GROUP = 'last-group';

function Word({ text, label, onPress }: { text: string; label: string; onPress: () => void }) {
  const c = useColors();
  return (
    <Pressable role="button" aria-label={label} onPress={onPress} style={({ pressed }) => ({ minHeight: 44, paddingLeft: 14, paddingRight: 10, borderRadius: radii.s, backgroundColor: c.surface, opacity: pressed ? 0.7 : 1, flexDirection: 'row', alignItems: 'center', gap: 4, maxWidth: '100%' })}>
      <Text variant="strong" tone="accent" numberOfLines={1} style={{ flexShrink: 1 }}>{text}</Text><Icon name="down" size={17} color={c.accent} />
    </Pressable>
  );
}

/** One form for new, edited, repeating and live-split expenses. The usual case needs a description and an amount. */
export function ExpenseEditor({ initial, group: first, mode, back }: { initial: ExpenseForm; group: Group; mode: EditorMode; back: string }) {
  const c = useColors();
  const router = useRouter();
  const goBack = useBack(back);
  const sure = useSaveCheck();
  const { toast } = useOverlays();
  const settle = useConflict();
  const online = useOnline();
  const { profile } = useSession();
  const last = useDeviceSetting<string | null>(LAST_GROUP, null);
  const groups = useGroups({ hidden: true }).data;
  const photo = usePhoto();
  const [form, setForm] = useState(initial);
  const [photos, setPhotos] = useState<string[]>([]);
  /** Photos that are only on this device, with their type. They are sent after the expense. */
  const kept = useRef(new Map<string, string>());
  const [uploading, setUploading] = useState(false);
  const [tried, setTried] = useState(false);
  const wide = useWide();
  const amountInput = useRef<InputRef>(null);
  const [showNote, setShowNote] = useState(!!initial.notes);
  const [showPhotos, setShowPhotos] = useState(false);
  const [sheet, setSheet] = useState<'payer' | 'split' | 'date' | 'category' | 'currency' | 'repeat' | 'with' | 'more' | null>(null);
  const [busy, run] = useAction();
  const start = useRef(JSON.stringify(initial));
  const group = groups?.find((g) => g.id === form.groupId) ?? first;
  const memory = profile?.categoryMemory ?? {};
  const set = (patch: Partial<ExpenseForm>) => setForm((f) => ({ ...f, ...patch }));
  const result = useMemo(() => evaluate(form, group), [form, group]);
  const isNew = mode.kind === 'new' || mode.kind === 'live';
  const dirty = JSON.stringify(form) !== start.current || photos.length > 0 || mode.kind === 'live';
  /** The group as it was when the Transfer tab was opened, so an update from someone else does not change the amount being typed. */
  const [transfer, setTransfer] = useState<Group | null>(null);
  const [switched, setSwitched] = useState(false);
  const leave = useUnsavedGuard(dirty && !transfer);
  const category = categoryById(form.categoryId);
  const foreign = form.currency !== group.currency;
  const field = tried ? result.problem?.field : undefined;
  const income = form.kind === 'income';

  const payers = Object.keys(form.payers).filter((id) => !form.severalPayers || form.payers[id]?.trim());
  const payerWords = form.severalPayers && payers.length > 1 ? plural(payers.length, 'person', 'people') : nameIn(group, payers[0] ?? '');
  const some = form.split === 'equal' && form.included.length < activeMembers(group).length;
  const mineNow = result.shares && result.expense ? myEffect({ ...result.expense, rate: result.expense.rate } as unknown as Expense, group) : null;

  const pickTarget = (to: Target) => void run(async () => {
    const id = to.groupId ?? (await openDirectGroup(to.memberId!));
    const next = groups?.find((g) => g.id === id);
    if (next) { setForm((f) => changeGroup(f, next)); setPhotos([]); setTransfer((old) => (old ? next : null)); } else if (to.groupId === null) router.replace(`/expense/new?group=${id}`);
  });
  const addPhoto = async (image: PickedImage) => {
    setShowPhotos(true);
    setUploading(true);
    try {
      const keep = async () => { const own = await keepPhoto(image); kept.current.set(own, image.mime); return own; };
      const id = online ? await uploadReceipt(form.groupId, image).catch((e: unknown) => { if (!isOffline(e)) throw e; return keep(); }) : await keep();
      setPhotos((p) => [...p, id]);
      return id;
    } finally {
      setUploading(false);
    }
  };
  const live = () => void run(async () => {
    const items = form.items.flatMap((i) => { const amountMinor = readAmount(i.amount, form.currency); return amountMinor && amountMinor > 0n ? [{ id: uuidv7(), name: i.name.trim() || t('Item'), kind: i.kind, amountMinor }] : []; });
    if (!items.some((i) => i.kind === 'item')) throw new Error(t('Add at least one item with an amount first.'));
    const bill = await startLiveSplit({ groupId: form.groupId, title: form.description.trim() || t('Shared bill'), currency: form.currency, items });
    setSheet(null);
    leave(() => router.replace(`/live/${bill.id}`));
  });
  const useRate = () => void run(async () => {
    const r = await lookUpRate(form.currency, group.currency).catch((e: unknown) => { if (!isOffline(e)) throw e; return null; });
    set({ rate: r ?? { rate: '', date: form.occurredOn, source: TYPED_RATE } });
    if (!r) toast({ text: t('No rate was found. Type the one you want to use.'), icon: 'alert' });
  });

  const done = (text: string, id: string | null) => {
    toast({ text, ...(id ? { action: { label: t('View'), onPress: () => router.push(`/expense/${id}`) } } : {}) });
    leave(goBack);
  };
  const save = async () => {
    setTried(true);
    const e = result.expense;
    if (!e) {
      if (result.problem?.field === 'split' && result.total !== null) setSheet('split');
      if (result.problem?.field === 'payers') setSheet('payer');
      return;
    }
    if (mode.kind === 'edit' && !(await sure(t('Everyone in the group sees the change, and balances are worked out again.')))) return;
    if (mode.kind === 'rule' && !(await sure(t('New ones are added this way from now on. Earlier expenses stay as they are.')))) return;
    void run(async () => {
      if (mode.kind === 'rule' || form.repeat) {
        const { id: _i, groupId, baseVersion: _b, occurredOn, batchId: _c, importKey: _k, ...template } = e;
        const zone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
        const repeat = form.repeat ?? defaultRepeat;
        await saveRecurring(mode.kind === 'rule' ? mode.rule.id : uuidv7(), {
          groupId, ...repeat, startOn: occurredOn, timezone: mode.kind === 'rule' ? mode.rule.timezone : zone, active: mode.kind === 'rule' ? mode.rule.active : true, template, baseVersion: mode.kind === 'rule' ? mode.rule.version : null,
        });
        done(orKept(mode.kind === 'rule' ? t('Repeating expense changed. Earlier expenses stay as they are.') : t('Set up. It repeats {how}.', { how: repeatText(repeat).toLowerCase() })), null);
        return;
      }
      const r = await saveExpense(e);
      let state = r.state;
      if (r.state === 'failed') {
        if (r.current) {
          const pick = await settle(r.changeId, r.current, e as unknown as Expense, group);
          if (pick === 'theirs') return leave(goBack);
          if (pick === null) { toast({ text: t('Kept under “Changes waiting to sync” until you decide.'), icon: 'clock' }); return leave(goBack); }
          state = 'synced';
        } else {
          await discardChange(r.changeId);
          throw new Error(r.message ? fromServer(r.message) : t('That could not be saved.'));
        }
      }
      let photoNote = '';
      if (photos.length) {
        const sent = photos.filter((id) => !kept.current.has(id));
        const attach = async () => {
          if (sent.length) await linkReceipts(e.id, sent);
          for (const id of photos) if (kept.current.has(id)) await sendKeptPhoto(id, group.id, e.id, kept.current.get(id)!);
        };
        await attach().catch(() => { photoNote = ` ${t('The receipt could not be attached. Add it again from the expense.')}`; });
      }
      if (mode.kind === 'live') await finishLiveSplit(mode.liveId, group.id, e.id).catch(() => {});
      if (form.categoryChosen && form.categoryId && withGuess({ ...form, categoryChosen: false }, memory).categoryId !== form.categoryId) void rememberCategory(e.description, form.categoryId).catch(() => {});
      if (isNew) void last.set(group.id);
      const mine = myEffect(e as unknown as Expense, group);
      const effect = mine.amountMinor === 0n ? '' : ` ${income ? (mine.amountMinor > 0n ? t('You get') : t('You owe')) : mine.amountMinor > 0n ? t('You get back') : t('You owe')} ${formatMoney(abs(mine.amountMinor), mine.currency)}.`;
      if (isNew && state === 'synced') wentWell();
      done(state === 'waiting' ? `${keptWords()}${photoNote}` : `${isNew ? t('Added.') : t('Saved.')}${effect}${photoNote}`, isNew ? e.id : null);
    });
  };
  const saveDefault = (on: boolean) => void sure(t('It’s for everyone who adds an expense here.'), on ? t('Start new expenses with this split?') : t('Go back to an equal split?'), t('Yes, change it')).then((yes) => { if (yes) void run(async () => {
    await saveGroup(group.id, groupInput(group, { defaultSplit: on ? toDefaultSplit(form) : null }));
    toast(orKept(on ? t('New expenses here will start with this split.') : t('New expenses here will start with an equal split.')));
  }); });

  const title = income && mode.kind !== 'rule' ? (mode.kind === 'edit' ? t('Edit income') : t('New income')) : mode.kind === 'edit' ? t('Edit expense') : mode.kind === 'rule' ? t('Edit repeating expense') : mode.kind === 'live' ? t('Review and save') : t('New expense');
  const symbol = getCurrency(form.currency).symbol;
  const others = activeMembers(group).filter((m: Member) => m.id !== group.myMemberId);
  const setAmount = (amount: string) => setForm((f) => withAmount(f, group, amount));
  const setRepeat = (patch: Partial<Repeat>) => setForm((f) => ({ ...f, repeat: { ...(f.repeat ?? defaultRepeat), ...patch } }));
  const { repeat } = form;
  const bill = () => run(async () => { const p = await photo(); if (p) await addPhoto(p); });
  const switchTo = (kind: 'expense' | 'income' | 'transfer') => {
    setSwitched(true);
    setTransfer(kind === 'transfer' ? group : null);
    if (kind !== 'transfer') set({ kind });
  };
  const canBill = mode.kind !== 'rule' && !form.repeat;
  const tool = (icon: IconName, label: string, onPress: () => void, on = false, off = false) => <Chip key={icon} tight={!wide} role="radio" icon={icon} label={label} selected={on} disabled={off} onPress={onPress} />;
  const tools = (
    <Row wrap gap={wide ? 8 : 6} style={{ justifyContent: wide ? 'flex-start' : 'center' }}>
      {tool('calendar', mode.kind === 'rule' ? t('Started {date}', { date: dateText(form.occurredOn) }) : dateText(form.occurredOn), () => setSheet('date'))}
      {canBill ? tool('camera', t('Bill'), () => void bill(), photos.length > 0, uploading || busy) : null}
      {mode.kind === 'new' || mode.kind === 'rule' ? tool('repeat', form.repeat ? repeatText(form.repeat) : t('Repeat'), () => setSheet('repeat'), !!form.repeat) : null}
      {tool('dots', t('More'), () => setSheet('more'))}
    </Row>
  );
  const withWhom = (
    <>
        <Pressable role="button" aria-label={`${t('With {name}', { name: groupTitle(group) })}${mode.kind === 'new' ? `. ${t('Change')}` : ''}`} disabled={mode.kind !== 'new'} onPress={() => setSheet('with')} style={({ pressed }) => ({ height: 44, maxWidth: 190, paddingLeft: 10, paddingRight: 12, borderRadius: 22, flexDirection: 'row', alignItems: 'center', gap: 7, backgroundColor: pressed ? c.accentSoft : c.surface })}>
          {group.hidden ? <Face g={group} id={group.members.find((m) => m.id !== group.myMemberId)?.id ?? ''} size={26} /> : <IconTile icon={groupIcon[group.type]} color={group.color} size={26} />}
          <Text variant="label" numberOfLines={1} style={{ flexShrink: 1, fontFamily: 'Figtree_600SemiBold' }}>{groupTitle(group)}</Text>
          {mode.kind === 'new' ? <Icon name="down" size={17} /> : null}
        </Pressable>
      {mode.kind === 'new' ? <TargetSheet open={sheet === 'with'} value={form.groupId} onClose={() => setSheet(null)} onPick={pickTarget} /> : null}
    </>
  );
  const tabs = mode.kind === 'live' ? null : <Segments<'expense' | 'income' | 'transfer'> label={t('Type')} value={transfer ? 'transfer' : income ? 'income' : 'expense'} onChange={switchTo} options={[{ key: 'expense', label: t('Expense') }, { key: 'income', label: t('Income') }, ...(mode.kind === 'new' ? [{ key: 'transfer' as const, label: t('Transfer') }] : [])]} />;
  // The expense stays as it was typed, for when someone goes back to its tab.
  if (transfer) return <PaymentEditor key={transfer.id} group={transfer} currency={form.currency} amount={result.total !== null ? toDecimalString(result.total, form.currency) : ''} back={back} inside={{ tabs, actions: withWhom, dirty }} />;
  const saveLabel = form.repeat && mode.kind !== 'rule' ? t('Save and repeat') : t('Save');
  return (
    <Page back={back} closes still={switched} title={title} actions={withWhom} footer={wide ? null : 
      <Stack gap={10}>
        {tried && result.problem ? <ErrorText>{t(result.problem.message)}</ErrorText> : null}
        <Button label={saveLabel} busy={busy} disabled={uploading} onPress={save} />
      </Stack>}
    >
      {tabs}
      {!others.length ? <Banner icon="people" tone="warning" action={{ label: t('Add people'), onPress: () => router.push(`/group/${group.id}/members`) }}>{t('You’re the only person here, so there’s nobody to split with.')}</Banner> : null}
      <View style={{ backgroundColor: c.surface, borderRadius: radii.l, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 8, borderWidth: 1, borderColor: field === 'description' || field === 'amount' ? c.negative : c.edge }}>
        <Row gap={14} style={{ paddingBottom: 10, borderBottomWidth: 1, borderBottomColor: c.border }}>
          <Pressable role="button" aria-label={t('Category: {name}', { name: t(category.name) })} onPress={() => setSheet('category')}><IconTile icon={category.icon} color={category.color} size={50} /></Pressable>
          <Input bare aria-label={t('Description')} value={form.description} onChangeText={(description) => setForm((f) => withGuess({ ...f, description }, memory))} placeholder={income ? t('Refund, deposit back…') : t('What was it for?')} invalid={field === 'description'} returnKeyType="next" submitBehavior="submit" onSubmitEditing={() => amountInput.current?.focus()} maxLength={200} style={{ flex: 1, fontSize: 16.2, fontFamily: 'Figtree_500Medium' }} />
        </Row>
        <Row gap={4}>
          <Pressable role="button" aria-label={t('Currency: {name}', { name: form.currency })} onPress={() => setSheet('currency')} hitSlop={10} style={({ pressed }) => ({ minWidth: 28, minHeight: 60, justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}><Text variant="title" role="none" tone="textMuted" numberOfLines={1} style={{ fontSize: 23.3, lineHeight: 30.6 }}>{symbol}</Text></Pressable>
          <Input
            ref={amountInput} bare aria-label={t('Amount')} value={form.amount} onChangeText={setAmount} inputMode="decimal" number="sum"
            placeholder={(form.split === 'itemized' || form.split === 'exact') && result.total !== null ? toDecimalString(result.total, form.currency) : '0'} maxLength={18} style={[{ flex: 1, fontSize: form.amount.length > 11 ? 25.1 : 37.7, fontFamily: 'Figtree_700Bold', height: 66, paddingVertical: 0 }, tabular]}
          />
        </Row>
        {hasOperator(form.amount) && result.total !== null ? <Text tone="textMuted" style={[tabular, { paddingBottom: 8 }]} aria-live="polite">{`= ${formatMoney(result.total, form.currency)}`}</Text> : null}
      </View>
      <Stack gap={8}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: wide ? 'flex-start' : 'center', gap: 9 }}>
          <Text>{income ? t('Received by') : t('Paid by')}</Text>
          <Word text={payerWords} label={`${income ? t('Received by') : t('Paid by')} ${payerWords}`} onPress={() => setSheet('payer')} />
          <Text>{income ? t('shared') : t('split')}</Text>
          <Word text={some ? t('equally by {n}', { n: form.included.length }) : t(SPLIT_NAMES[form.split])} label={`${t('Split')} ${t(SPLIT_NAMES[form.split])}`} onPress={() => setSheet('split')} />
        </View>
        {mineNow && result.shares ? (
          <Text variant="small" center={!wide} tone="textMuted" testID="split-summary" style={tabular}>{t('{x} Your share is {amount}.', { x: mineNow.amountMinor === 0n ? t('This doesn’t change your balance.') : `${income ? (mineNow.amountMinor > 0n ? t('You get') : t('You owe')) : mineNow.amountMinor > 0n ? t('You get back') : t('You owe')} ${formatMoney(abs(mineNow.amountMinor), mineNow.currency)}.`, amount: formatMoney(result.shares.get(group.myMemberId) ?? 0n, form.currency) })}</Text>
        ) : result.total !== null && result.problem?.field === 'split' ? <Text center={!wide} tone="negative">{t(result.problem.message)}</Text> : null}
      </Stack>
      {tools}
      {foreign ? (
        <Card>
          <Stack gap={12}>
            {form.rate ? (
              <>
                <Row style={{ alignItems: 'flex-end' }}>
                  <View style={{ flex: 1 }}><Field label={t('{currency} for 1 {currency2}', { currency: group.currency, currency2: form.currency })} value={form.rate.rate} onChangeText={(rate) => set({ rate: { rate: rate.replace(',', '.'), date: form.occurredOn, source: TYPED_RATE } })} inputMode="decimal" error={result.problem?.field === 'rate' ? t(result.problem.message) : null} /></View>
                  <IconButton name="close" label={t('Remove the rate')} onPress={() => set({ rate: null })} />
                </Row>
                <Text variant="small" tone="textMuted">{`${result.convertedText ? `${t('Counts as {convertedText} in this group.', { convertedText: result.convertedText })} ` : ''}${rateSource(form.rate.source)}, ${form.rate.date}.`}</Text>
              </>
            ) : (
              <>
                <Text>{t('This group uses {currency}. This expense will be kept separately in {currency2}, unless you add a rate.', { currency: group.currency, currency2: form.currency })}</Text>
                <Button kind="secondary" small icon="transfer" label={t('Convert to {currency}', { currency: group.currency })} busy={busy} onPress={useRate} />
              </>
            )}
          </Stack>
        </Card>
      ) : null}
      {showNote ? <Field label={t('Note')} value={form.notes} onChangeText={(notes) => set({ notes })} multiline maxLength={2000} style={{ minHeight: 84, textAlignVertical: 'top' }} /> : null}
      {showPhotos && (photos.length || uploading) ? <Receipts ids={photos} groupId={form.groupId} write adding={uploading} onRemoved={(id) => setPhotos((p) => p.filter((x) => x !== id))} /> : null}

      {wide ? (
        <Stack gap={10} style={{ marginTop: 8 }}>
          {tried && result.problem ? <ErrorText>{t(result.problem.message)}</ErrorText> : null}
          <Row gap={10} style={{ justifyContent: 'flex-end' }}><Button kind="plain" label={t('Cancel')} onPress={goBack} /><Button label={saveLabel} busy={busy} disabled={uploading} onPress={save} style={{ minWidth: 180 }} /></Row>
        </Stack>
      ) : null}

      <PayerSheet open={sheet === 'payer'} onClose={() => setSheet(null)} form={form} set={set} group={group} result={result} />
      <SplitSheet open={sheet === 'split'} onClose={() => setSheet(null)} form={form} set={set} group={group} result={result} saveDefault={mode.kind === 'edit' ? null : saveDefault} tools={<Row wrap gap={8}>
          {mode.kind === 'new' ? <Button kind="secondary" small icon="qr" label={t('Let people pick their items')} disabled={!online} busy={busy} onPress={live} /> : null}
        </Row>} />
      <DateSheet open={sheet === 'date'} value={form.occurredOn} title={form.repeat ? t('First date') : t('Date')} onPick={(occurredOn) => set({ occurredOn })} onClose={() => setSheet(null)} />
      <Sheet open={sheet === 'more'} onClose={() => setSheet(null)} title={t('More details')}>
        <List>
          {showNote ? null : settingRow('note', t('Note'), t('Add a line about it'), () => { setSheet(null); setShowNote(true); })}
          {settingRow('coins', t('Currency'), `${symbol} ${form.currency}`, () => setSheet('currency'))}
          {settingRow('divide', t('Tip and tax'), t('Shared on top of the split'), () => setSheet('split'))}
          {settingRow('receipt', t('Split by item'), t('Choose who had what'), () => { if (form.split !== 'itemized') set({ split: 'itemized', items: form.items.length ? form.items : [blankItem('item', activeMembers(group).map((m) => m.id))] }); setSheet('split'); })}
        </List>
      </Sheet>
      <CategorySheet own={group.categories} footer={canWrite(group) && !group.hidden ? <Button kind="plain" small icon="tag" label={t('Edit your own categories')} onPress={() => { setSheet(null); router.push(`/group/${group.id}/categories`); }} /> : null} open={sheet === 'category'} value={form.categoryId} onPick={(categoryId) => set({ categoryId, categoryChosen: true })} onClose={() => setSheet(null)} />
      <CurrencySheet open={sheet === 'currency'} value={form.currency} first={[group.currency, profile?.defaultCurrency ?? '']} onPick={(currency) => set({ currency, rate: null })} onClose={() => setSheet(null)} />
      <Sheet open={sheet === 'repeat'} onClose={() => setSheet(null)} title={t('Repeat')} footer={<Button label={t('Done')} onPress={() => setSheet(null)} />}>
        {mode.kind === 'rule' ? null : <Chips<'never' | 'on'> label={t('Repeat')} value={repeat ? 'on' : 'never'} onChange={(v) => set({ repeat: v === 'never' ? null : form.repeat ?? defaultRepeat })} options={[{ key: 'never', label: t('Never') }, { key: 'on', label: t('Repeat') }]} />}
        {repeat ? (
          <Stack gap={14}>
            <Text variant="label">{t('Every')}</Text>
            <Row gap={10}>
              <IconButton name="back" label={t('Less often')} disabled={repeat.interval <= 1} onPress={() => setRepeat({ interval: Math.max(1, repeat.interval - 1) })} />
              <Text variant="title" style={[{ minWidth: 32, textAlign: 'center' }, tabular]} aria-live="polite">{repeat.interval}</Text>
              <IconButton name="next" label={t('More time between')} disabled={repeat.interval >= 99} onPress={() => setRepeat({ interval: Math.min(99, repeat.interval + 1) })} />
            </Row>
            <Chips<Frequency> label={t('Unit')} value={repeat.frequency} onChange={(frequency) => setRepeat({ frequency })} options={FREQUENCIES.map((f) => ({ key: f, label: t(repeat.interval === 1 ? UNIT_NAMES[f].slice(0, -1) : UNIT_NAMES[f]) }))} />
            <Text variant="label">{t('Ends')}</Text>
            <Chips<'never' | 'date' | 'count'> label={t('Ends')} value={repeat.untilOn ? 'date' : repeat.maxCount ? 'count' : 'never'} onChange={(v) => setRepeat({ untilOn: v === 'date' ? repeat.untilOn ?? `${Number(form.occurredOn.slice(0, 4)) + 1}${form.occurredOn.slice(4, 8)}${form.occurredOn.slice(8) > '28' ? '28' : form.occurredOn.slice(8)}` : null, maxCount: v === 'count' ? repeat.maxCount ?? 12 : null })} options={[{ key: 'never', label: t('Never') }, { key: 'date', label: t('On a date') }, { key: 'count', label: t('After some times') }]} />
            {repeat.untilOn ? <Row><DateField label={t('Last date')} value={repeat.untilOn} onChange={(untilOn) => setRepeat({ untilOn: untilOn < form.occurredOn ? form.occurredOn : untilOn })} /></Row> : null}
            {repeat.maxCount ? <Field label={t('How many times')} value={String(repeat.maxCount)} onChangeText={(v) => { const n = Number(v.replace(/\D/g, '').slice(0, 3)); setRepeat({ maxCount: Math.max(1, n) }); }} inputMode="numeric" selectTextOnFocus /> : null}
          </Stack>
        ) : null}
        <Text variant="small" tone="textMuted">{form.repeat ? t('The first one is dated {x}. After that they’re added for you, even when nobody opens the app.{x2}', { x: dateText(form.occurredOn).toLowerCase(), x2: Number(form.occurredOn.slice(8)) > 28 && (form.repeat.frequency === 'monthly' || form.repeat.frequency === 'yearly') ? ` ${t('In shorter months it falls on the last day.')}` : '' }) : t('Good for rent, subscriptions and other regular costs.')}</Text>
      </Sheet>
    </Page>
  );
}

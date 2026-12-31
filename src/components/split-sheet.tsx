import type { Group } from '@app/contract';
import { blankItem, fillRest, readAmount, toDefaultSplit, type ExpenseForm, type ExtraDraft, type FormResult, type ItemDraft } from '@app/data';
import { formatFixed, formatMoney, parseFixed, type ItemKind, type SplitType } from '@app/money';
import { Banner, Button, Card, Chip, IconButton, Input, List, Row, Segments, Sheet, Stack, Switch, tabular, Text, Tick, useColors, type Choice, Panel } from '@app/ui';
import type { ReactNode } from 'react';
import { Platform, Pressable, ScrollView, View } from 'react-native';
import { activeMembers, cap, nameIn, plural } from './words';
import { Face } from '@/components/face';
import { t } from '@/i18n';

type Patch = (patch: Partial<ExpenseForm>) => void;
const METHODS: Choice<SplitType>[] = [{ key: 'equal', label: 'Equally' }, { key: 'exact', label: 'Amounts' }, { key: 'percent', label: 'Percent' }, { key: 'shares', label: 'Shares' }, { key: 'adjustment', label: 'Add extra' }, { key: 'itemized', label: 'By item' }];
const HELP: Record<SplitType, string> = {
  equal: 'Everyone ticked pays the same.', exact: 'Type what each person owes. Leave the total empty to add these up.', percent: 'Must add up to 100%.', shares: 'Two shares means paying twice as much as one share.',
  adjustment: 'Split equally, then someone pays more or less.', itemized: 'Choose who had what. Tax, tip and discount follow each person’s items.',
};
const decimal = Platform.OS === 'ios' ? 'numbers-and-punctuation' : 'numeric';

/** A short line per person, so several people stay on screen above the keyboard. */
function Person({ g, id, name, onPress, checked, right, children }: { g: Group; id: string; name: string; onPress?: () => void; checked?: boolean; right?: string; children?: ReactNode }) {
  const label = (
    <>
      <Face g={g} id={id} size={40} />
      <View style={{ flex: 1, minWidth: 0 }}><Text variant="strong" numberOfLines={1}>{name}</Text>{right ? <Text variant="small" tone="textMuted" style={tabular}>{right}</Text> : null}</View>
    </>
  );
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 64, paddingHorizontal: 14, gap: 10 }}>
      {onPress ? <Pressable role="checkbox" aria-checked={!!checked} aria-label={name} onPress={onPress} style={{ flex: 1, minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 12 }}>{label}{children && checked ? null : <Tick checked={!!checked} />}</Pressable> : <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 }}>{label}</View>}
      {children}
    </View>
  );
}
const small = { minHeight: 44, paddingVertical: 6, paddingHorizontal: 10, textAlign: 'right', borderRadius: 14 } as const;
/** Says below the list whether everything adds up. */
function Sum({ tone, children }: { tone: 'positive' | 'negative' | 'textMuted'; children: string }) {
  const c = useColors();
  return <View aria-live="polite" style={{ minHeight: 48, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: tone === 'positive' ? c.positiveSoft : tone === 'negative' ? c.negativeSoft : c.track }}><Text variant="strong" center tone={tone === 'textMuted' ? 'text' : tone} style={tabular} {...(tone === 'negative' ? { testID: 'left' } : {})}>{children}</Text></View>;
}

export function SplitSheet({ open, onClose, form, set, group, result, saveDefault, tools }: {
  open: boolean; onClose: () => void; form: ExpenseForm; set: Patch; group: Group; result: FormResult; saveDefault: ((on: boolean) => void) | null; tools: ReactNode;
}) {
  const c = useColors();
  const { split } = form;
  const used = new Set<string>([...form.included, ...Object.keys(split === 'equal' || split === 'itemized' ? {} : form.text[split])]);
  const people = [...activeMembers(group), ...group.members.filter((m) => !m.active && used.has(m.id))];
  const amount = (id: string) => { const v = result.shares?.get(id); return v === undefined ? '' : formatMoney(v, form.currency); };
  const type = (id: string, v: string) => {
    if (split === 'equal' || split === 'itemized') return;
    const next = { ...form, text: { ...form.text, [split]: { ...form.text[split], [id]: v } }, filled: form.filled.filter((x) => x !== id) };
    // Once the rest has been shared out, it follows what is typed.
    set(split === 'exact' && next.filled.length ? fillRest(next, group) : next);
  };
  const toggle = (id: string) => set({ included: form.included.includes(id) ? form.included.filter((x) => x !== id) : [...form.included, id] });
  const all = people.filter((m) => m.active).every((m) => form.included.includes(m.id));
  const each = split === 'equal' && result.shares?.size ? [...result.shares.values()].reduce((a, b) => (a < b ? a : b)) : null;
  const preset = toDefaultSplit(form);
  const same = JSON.stringify(preset, big) === JSON.stringify(group.defaultSplit, big);

  const summary = result.left ? <Sum tone="negative">{result.left.text}</Sum>
    : result.problem?.field === 'split' ? <Sum tone="negative">{t(result.problem.message)}</Sum>
      : result.total === null || !result.shares ? <Sum tone="textMuted">{t('Enter the total to see each share.')}</Sum>
        : <Sum tone="positive">{each !== null ? t('About {amount} each for {count}', { amount: formatMoney(each, form.currency), count: plural(form.included.length, 'person', 'people') }) : t('All {amount} is shared', { amount: formatMoney(result.total, form.currency) })}</Sum>;

  return (
    <Sheet open={open} onClose={onClose} title={result.total === null ? t('Split') : t('Split {amount}', { amount: formatMoney(result.total, form.currency) })} scroll={false} footer={<Stack gap={10}>{summary}<Button label={t('Done')} onPress={onClose} /></Stack>}>
      <View role="radiogroup" aria-label={t('Split method')} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 16, paddingBottom: 4 }}>
        {METHODS.map((m) => {
          const on = m.key === split;
          return (
            <Pressable key={m.key} role="radio" aria-checked={on} aria-label={t(m.label)} onPress={() => set(m.key === 'itemized' && !form.items.length ? { split: m.key, items: [blankItem('item', activeMembers(group).map((x) => x.id))] } : { split: m.key })} style={({ pressed }) => ({ flexBasis: '30%', flexGrow: 1, minHeight: 46, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? c.brand : c.surface, opacity: pressed ? 0.7 : 1 })}>
              <Text variant="label" style={{ fontFamily: 'Figtree_600SemiBold', color: on ? c.onBrand : c.text }}>{t(m.label)}</Text>
            </Pressable>
          );
        })}
      </View>
      <ScrollView keyboardShouldPersistTaps="handled" style={{ flexShrink: 1 }} contentContainerStyle={{ paddingBottom: 12 }}>
        <Row style={{ paddingHorizontal: 16, minHeight: 44 }}>
          <Text variant="small" tone="textMuted" style={{ flex: 1 }}>{t(HELP[split])}</Text>
          {split === 'equal' ? <Button kind="plain" small label={all ? t('Clear all') : t('Everyone')} onPress={() => set({ included: all ? [] : people.filter((m) => m.active).map((m) => m.id) })} /> : null}
          {split === 'exact' || split === 'percent' ? <Button kind="plain" small label={t('Share the rest')} hint={t('Splits what is left equally between people with no amount')} onPress={() => set(fillRest(form, group))} /> : null}
        </Row>
        {result.offerEqual ? <View style={{ paddingHorizontal: 16, paddingBottom: 6 }}><Banner icon="people" action={{ label: t('Split equally'), onPress: () => set({ split: 'equal', included: Object.keys(form.text.percent).filter((id) => form.text.percent[id]?.trim()) }) }}>{t('These don’t quite reach 100%.')}</Banner></View> : null}
        {split === 'itemized' ? <Items form={form} set={set} group={group} result={result} tools={tools} /> : <View style={{ paddingHorizontal: 16 }}><List>{people.map((m) => {
          const name = m.id === group.myMemberId ? t('You') : m.name;
          const on = form.included.includes(m.id);
          if (split === 'equal') return <Person key={m.id} g={group} id={m.id} name={name} checked={on} onPress={() => toggle(m.id)} right={on ? amount(m.id) : ''} />;
          const value = form.text[split][m.id] ?? '';
          const input = <Input aria-label={`${name}: ${split === 'percent' ? t('percent') : split === 'shares' ? t('shares') : split === 'adjustment' ? t('adjustment') : t('amount')}`} value={value} onChangeText={(v) => type(m.id, v)} keyboardType={split === 'adjustment' ? decimal : 'decimal-pad'} number={split === 'adjustment' ? 'signed' : split === 'exact' ? 'sum' : 'decimal'} placeholder={split === 'adjustment' ? '+0' : '0'} style={[small, { width: split === 'shares' ? 72 : 108 }]} selectTextOnFocus />;
          if (split === 'adjustment') return <Person key={m.id} g={group} id={m.id} name={name} checked={on} onPress={() => toggle(m.id)} right={on ? amount(m.id) : t('Not included')}>{on ? input : <View />}</Person>;
          if (split === 'exact') return <Person key={m.id} g={group} id={m.id} name={name} right={form.filled.includes(m.id) ? t('Shares the rest') : form.extras.some((x) => x.amount.trim()) ? amount(m.id) : ''}>{input}</Person>;
          if (split === 'percent') return <Person key={m.id} g={group} id={m.id} name={name} right={amount(m.id)}><Row gap={6}>{input}<Text tone="textMuted">%</Text></Row></Person>;
          const now = parseFixed(value || '0', 3) ?? 0n;
          const step = (n: bigint) => type(m.id, now + n > 0n ? formatFixed(now + n, 3) : '');
          return <Person key={m.id} g={group} id={m.id} name={name} right={amount(m.id)}><Row gap={0}><Step label={t('One share less for {name}', { name })} text="−" onPress={() => step(-1000n)} />{input}<Step label={t('One share more for {name}', { name })} text="+" onPress={() => step(1000n)} /></Row></Person>;
        })}</List></View>}
        {split === 'itemized' ? null : <Extras form={form} set={set} />}
        {saveDefault && (group.defaultSplit || (preset && !same)) ? (
          <Card style={{ marginHorizontal: 16, marginTop: 14 }}><Switch label={t('Start new expenses with this split')} help={preset ? (group.hidden ? t('Saved for the two of you.') : t('Saved for everyone in this group.')) : t('Only equal, percent and share splits can be saved.')} value={!!group.defaultSplit && same} disabled={!preset && !group.defaultSplit} onChange={saveDefault} /></Card>
        ) : null}
      </ScrollView>
    </Sheet>
  );
}
/** Tip and tax on a split that is not by item. They are part of the total. */
function Extras({ form, set }: { form: ExpenseForm; set: Patch }) {
  const c = useColors();
  const edit = (kind: ExtraDraft['kind'], patch: Partial<ExtraDraft>) => set({ extras: form.extras.map((x) => (x.kind === kind ? { ...x, ...patch } : x)) });
  const names = { tip: t('Tip'), tax: t('Tax') };
  const base = readAmount(form.amount, form.currency);
  return (
    <Panel style={{ marginHorizontal: 16, marginTop: 14, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 22, backgroundColor: c.surface, gap: 10, borderWidth: 1, borderColor: c.edge }}>
      {form.extras.map((x) => (
        <View key={x.kind} style={{ gap: 6 }}>
          <Row gap={6}>
            <Text variant="strong" style={{ flex: 1 }}>{names[x.kind]}</Text>
            <Input aria-label={t('{x} amount', { x: names[x.kind] })} value={x.amount} onChangeText={(amount) => edit(x.kind, { amount })} keyboardType="decimal-pad" number="sum" placeholder="0" style={[small, { width: 108 }]} />
            <IconButton name="close" label={t('Remove {kind}', { kind: t(x.kind) })} onPress={() => set({ extras: form.extras.filter((y) => y.kind !== x.kind) })} />
          </Row>
          <Row gap={8} wrap>
            <View style={{ flex: 1 }}><Segments label={t('How to share the {kind}', { kind: t(x.kind) })} value={x.mode} onChange={(mode) => edit(x.kind, { mode })} options={[{ key: 'proportional', label: t('By what each spent') }, { key: 'even', label: t('Equally') }]} /></View>
          </Row>
        </View>
      ))}
      <Row gap={4} wrap style={{ marginLeft: -12 }}>
        {(['tip', 'tax'] as const).filter((k) => !form.extras.some((x) => x.kind === k)).map((kind) => <Button key={kind} kind="plain" small icon="plus" label={names[kind]} onPress={() => set({ extras: [...form.extras, { kind, amount: '', mode: 'proportional' }] })} />)}
      </Row>
      {form.extras.length ? <Text variant="small" tone="textMuted">{base === null && form.split === 'exact' ? t('Added on top of what each person had.') : t('Included in the total. The rest is split as chosen above.')}</Text> : null}
    </Panel>
  );
}
const big = (_k: string, v: unknown) => (typeof v === 'bigint' ? v.toString() : v);
function Step({ label, text, onPress }: { label: string; text: string; onPress: () => void }) {
  return <Pressable role="button" aria-label={label} onPress={onPress} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}><Text variant="title" tone="accent">{text}</Text></Pressable>;
}

function Items({ form, set, group, result, tools }: { form: ExpenseForm; set: Patch; group: Group; result: FormResult; tools: ReactNode }) {
  const c = useColors();
  const people = activeMembers(group);
  const everyone = people.map((m) => m.id);
  const edit = (id: string, patch: Partial<ItemDraft>) => set({ items: form.items.map((i) => (i.id === id ? { ...i, ...patch } : i)) });
  const add = (kind: ItemKind) => set({ items: [...form.items, blankItem(kind, kind === 'item' ? everyone : [])] });
  const extras = (['tax', 'tip', 'discount'] as const).filter((k) => !form.items.some((i) => i.kind === k));
  const mismatch = form.amount.trim() !== '' && result.total !== null && result.itemsTotal > 0n && result.itemsTotal !== result.total;
  return (
    <Stack gap={12} style={{ paddingHorizontal: 16 }}>
      {tools}
      {form.items.map((i, n) => {
        const label = i.name || (i.kind === 'item' ? t('item {n}', { n: n + 1 }) : t(i.kind));
        return (
          <Panel key={i.id} testID="item" style={{ borderRadius: 20, padding: 12, gap: 10, backgroundColor: c.surface, borderWidth: 1, borderColor: c.edge }}>
            <Row gap={6}>
              {i.kind === 'item' ? <Input aria-label={t('Name of {label}', { label })} value={i.name} onChangeText={(name) => edit(i.id, { name })} placeholder={t('What was it?')} style={[small, { flex: 1, textAlign: 'left' }]} /> : <Text variant="strong" style={{ flex: 1 }}>{cap(i.kind)}</Text>}
              <Input aria-label={t('Amount of {label}', { label })} value={i.amount} onChangeText={(amount) => edit(i.id, { amount })} keyboardType="decimal-pad" number="sum" placeholder="0" style={[small, { width: 96 }]} />
              <IconButton name="close" label={t('Remove {label}', { label })} onPress={() => set({ items: form.items.filter((x) => x.id !== i.id) })} />
            </Row>
            {i.kind === 'item' ? (
              <Row gap={6} wrap>
                {[...people, ...group.members.filter((m) => !m.active && i.people[m.id])].map((m) => {
                  const on = i.people[m.id] !== undefined;
                  const next = { ...i.people };
                  if (on) delete next[m.id]; else next[m.id] = '1';
                  return <Chip key={m.id} inCard label={cap(nameIn(group, m.id)).split(' ')[0]!} selected={on} onPress={() => edit(i.id, { people: next })} />;
                })}
              </Row>
            ) : <Text variant="small" tone="textMuted">{t('Shared in line with each person’s items.')}</Text>}
          </Panel>
        );
      })}
      <Row wrap gap={4}>
        <Button kind="secondary" small icon="plus" label={t('Add item')} onPress={() => add('item')} />
        {extras.map((k) => <Button key={k} kind="plain" small label={t('Add {k}', { k: t(k) })} onPress={() => add(k)} />)}
      </Row>
      {mismatch ? <Banner icon="alert" tone="warning" action={{ label: t('Use this'), onPress: () => set({ amount: '' }) }}>{t('The items add up to {amount}.', { amount: formatMoney(result.itemsTotal, form.currency) })}</Banner> : null}
      {result.shares ? <Card style={{ gap: 6 }}><Text variant="heading">{t('Each person pays')}</Text>{[...result.shares].map(([id, v]) => <Row key={id} style={{ justifyContent: 'space-between', minHeight: 28 }}><Text>{cap(nameIn(group, id))}</Text><Text variant="strong" style={tabular}>{formatMoney(v, form.currency)}</Text></Row>)}</Card> : null}
    </Stack>
  );
}

export function PayerSheet({ open, onClose, form, set, group, result }: { open: boolean; onClose: () => void; form: ExpenseForm; set: Patch; group: Group; result: FormResult }) {
  const c = useColors();
  const several = form.severalPayers;
  const chosen = Object.keys(form.payers)[0];
  const people = [...activeMembers(group), ...group.members.filter((m) => !m.active && form.payers[m.id] !== undefined)];
  const state = result.total === null ? t('Enter the total first.') : result.payersLeft?.text ?? (result.problem?.field === 'payers' ? t(result.problem.message) : t('Adds up to {amount}', { amount: formatMoney(result.total, form.currency) }));
  const income = form.kind === 'income';
  const setSeveral = (on: boolean) => set({ severalPayers: on, payers: on ? { [chosen ?? group.myMemberId]: form.amount.trim() } : { [chosen ?? group.myMemberId]: '' } });
  return (
    <Sheet open={open} onClose={onClose} title={form.kind === 'income' ? t('Who received it?') : t('Who paid?')} footer={several ? <Stack gap={10}><Sum tone={result.total === null ? 'textMuted' : result.payersLeft || result.problem?.field === 'payers' ? 'negative' : 'positive'}>{state}</Sum><Button label={t('Done')} onPress={onClose} /></Stack> : null}>
      <Segments label={income ? t('How many people received it') : t('How many people paid')} value={several ? 'several' : 'one'} onChange={(v) => setSeveral(v === 'several')} options={[{ key: 'one', label: t('One person') }, { key: 'several', label: t('Several people') }]} />
      <List>
        {people.map((m) => {
          const name = m.id === group.myMemberId ? t('You') : m.name;
          if (several) return <Person key={m.id} g={group} id={m.id} name={name}><Input aria-label={t(income ? '{name} received' : '{name} paid', { name })} value={form.payers[m.id] ?? ''} onChangeText={(v) => set({ payers: { ...form.payers, [m.id]: v } })} keyboardType="decimal-pad" number="sum" placeholder="0" style={[small, { width: 116 }]} /></Person>;
          return (
            <Pressable key={m.id} role="radio" aria-checked={chosen === m.id} aria-label={name} onPress={() => { set({ payers: { [m.id]: '' } }); onClose(); }} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64, paddingHorizontal: 14, backgroundColor: pressed ? c.accentSoft : 'transparent' })}>
              <Face g={group} id={m.id} size={40} /><Text variant="strong" style={{ flex: 1 }} numberOfLines={1}>{name}</Text>{chosen === m.id ? <Tick checked /> : null}
            </Pressable>
          );
        })}
      </List>
    </Sheet>
  );
}

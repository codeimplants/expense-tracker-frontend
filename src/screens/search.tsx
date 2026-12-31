import { categoryById, type SearchFilter } from '@app/contract';
import { useFriends, useGroups, useSearch } from '@app/data';
import { Banner, Button, Chip, Chips, DateField, Empty, Field, IconTile, Input, List, PickSheet, Row, SelectButton, Sheet, Stack, Text, Avatar, dateText } from '@app/ui';
import { useLocalSearchParams, useRouter } from '@app/nav';
import { formatMoney } from '@app/money';
import { useCallback, useDeferredValue, useEffect, useMemo, useState } from 'react';
import { Gate, Page } from '@/components/page';
import { CategorySheet } from '@/components/pickers';
import { ExpenseRow } from '@/components/rows';
import { groupIcon } from '@/components/sidebar';
import { groupTitle, plural } from '@/components/words';
import { t } from '@/i18n';

const KINDS = { expense: 'Expenses', income: 'Money received', transfer: 'Payments' } as const;
interface Filters { kind: keyof typeof KINDS | null; group: string | null; person: string | null; category: string | null; from: string | null; to: string | null; min: string; max: string }
const NONE: Filters = { kind: null, group: null, person: null, category: null, from: null, to: null, min: '', max: '' };
const AMOUNT = /^\d{1,12}(\.\d{1,3})?$/;
export default function SearchPage() {
  const p = useLocalSearchParams<{ group?: string }>();
  const router = useRouter();
  const all = useGroups({ hidden: true }).data;
  const groups = useMemo(() => all ?? [], [all]);
  const people = useFriends().data ?? [];
  const [query, setQuery] = useState('');
  const [f, setF] = useState<Filters>({ ...NONE, group: p.group ?? null });
  const [sheet, setSheet] = useState<'filters' | 'group' | 'person' | 'category' | null>(null);
  const [settled, setSettled] = useState('');
  useEffect(() => { const t = setTimeout(() => setSettled(query), 250); return () => clearTimeout(t); }, [query]);
  const person = people.find((x) => x.key === f.person);
  const group = groups.find((g) => g.id === f.group);
  const filter: SearchFilter = {
    ...(f.kind ? { kind: f.kind } : {}), ...(f.group ? { groupId: f.group } : {}), ...(person ? { memberIds: person.places.map((x) => x.member.id).join(',') || '00000000-0000-7000-8000-000000000000' } : {}), ...(f.category ? { categoryId: f.category } : {}),
    ...(f.from ? { from: f.from } : {}), ...(f.to ? { to: f.to } : {}), ...(AMOUNT.test(f.min) ? { min: f.min } : {}), ...(AMOUNT.test(f.max) ? { max: f.max } : {}),
  };
  const deferred = useDeferredValue(filter);
  const asked = settled.trim() !== '' || Object.keys(filter).length > 0;
  const results = useSearch(settled, deferred);
  const chips: [string, Partial<Filters>][] = [
    ...(f.kind ? [[t(KINDS[f.kind]), { kind: null }] as [string, Partial<Filters>]] : []),
    ...(group ? [[groupTitle(group), { group: null }] as [string, Partial<Filters>]] : []), ...(person ? [[person.name, { person: null }] as [string, Partial<Filters>]] : []), ...(f.category ? [[t(categoryById(f.category).name), { category: null }] as [string, Partial<Filters>]] : []),
    ...(f.from || f.to ? [[t('{from} to {to}', { from: f.from ? dateText(f.from) : t('Any date'), to: f.to ? dateText(f.to) : t('Today') }), { from: null, to: null }] as [string, Partial<Filters>]] : []), ...(f.min || f.max ? [[f.min && f.max ? t('{from} to {to}', { from: f.min, to: f.max }) : f.min ? t('{x} or more', { x: f.min }) : t('Up to {x}', { x: f.max }), { min: '', max: '' }] as [string, Partial<Filters>]] : []),
  ];
  const open = useCallback((id: string) => router.push(`/expense/${id}`), [router]);
  const own = useMemo(() => groups.filter((g) => !f.group || g.id === f.group).flatMap((g) => g.categories), [groups, f.group]);
  const byId = useMemo(() => new Map(groups.map((g) => [g.id, g])), [groups]);
  const [draftMin, setMin] = useState('');
  const [draftMax, setMax] = useState('');
  return (
    <Page back="/" title={t('Search')}>
      <Row gap={8}><Input value={query} onChangeText={setQuery} placeholder={t('Find an expense')} aria-label={t('Search')} returnKeyType="search" autoCorrect={false} style={{ flex: 1 }} /><Button kind="secondary" icon="filter" label={t('Filters')} onPress={() => { setMin(f.min); setMax(f.max); setSheet('filters'); }} style={{ paddingHorizontal: 14 }} /></Row>
      {chips.length ? <Row wrap gap={8}>{chips.map(([label, clear]) => <Chip key={label} label={`${label}  ×`} selected onPress={() => setF({ ...f, ...clear })} />)}</Row> : null}
      {!asked ? <Empty icon="search" title={t('Find any expense')} body={t('Search by words, or use filters for a person, group, category, date or amount.')} /> : (
        <Gate of={results}>
          {(r) => (
            <Stack>
              {r.offline ? <Banner icon="offline" tone="warning">{t('You’re offline, so this only searches what this device has saved.')}</Banner> : null}
              {r.expenses.length ? <><Text variant="small" tone="textMuted" aria-live="polite" testID="result-count">{r.totals.length ? t('{count} found, {x} in all', { count: plural(r.totals.reduce((n, t) => n + t.count, 0), 'expense'), x: r.totals.map((t) => formatMoney(t.amountMinor, t.currency)).join(' + ') }) : plural(r.expenses.length, 'result')}</Text>
                <List>{r.expenses.map((e) => { const g = byId.get(e.groupId); return g ? <ExpenseRow key={e.id} expense={e} group={g} showGroup={g.hidden ? undefined : g.name} onPress={open} /> : null; })}</List>
                {results.loadMore || results.loadingMore ? <Button kind="secondary" label={t('Show more')} busy={results.loadingMore} onPress={() => results.loadMore?.()} /> : null}</>
                : <Empty icon="search" title={t('Nothing found')} body={t('Try fewer words or remove a filter.')} />}
            </Stack>
          )}
        </Gate>
      )}
      <Sheet open={sheet === 'filters'} onClose={() => setSheet(null)} title={t('Filters')} footer={<Row><Button style={{ flex: 1 }} kind="secondary" label={t('Clear all')} onPress={() => { setF(NONE); setSheet(null); }} /><Button style={{ flex: 1 }} label={t('Show results')} onPress={() => { setF({ ...f, min: draftMin.trim(), max: draftMax.trim() }); setSheet(null); }} /></Row>}>
        <Chips<keyof typeof KINDS | 'any'> label={t('Kind')} value={f.kind ?? 'any'} onChange={(k) => setF({ ...f, kind: k === 'any' ? null : k })} options={[{ key: 'any', label: t('Everything') }, ...(Object.keys(KINDS) as (keyof typeof KINDS)[]).map((key) => ({ key, label: t(KINDS[key]) }))]} />
        <SelectButton label={t('Group')} value={group ? groupTitle(group) : t('Any group')} onPress={() => setSheet('group')} />
        <SelectButton label={t('Person')} value={person?.name ?? t('Anyone')} onPress={() => setSheet('person')} />
        <SelectButton label={t('Category')} value={f.category ? t(categoryById(f.category).name) : t('Any category')} onPress={() => setSheet('category')} />
        <Row style={{ alignItems: 'flex-start' }}><DateField label={t('From')} value={f.from} onChange={(from) => setF({ ...f, from })} onClear={() => setF({ ...f, from: null })} /><DateField label={t('To')} value={f.to} onChange={(to) => setF({ ...f, to })} onClear={() => setF({ ...f, to: null })} /></Row>
        <Row style={{ alignItems: 'flex-start' }}><Stack style={{ flex: 1 }}><Field label={t('At least')} value={draftMin} onChangeText={setMin} inputMode="decimal" placeholder="0" error={draftMin.trim() && !AMOUNT.test(draftMin.trim()) ? t('Enter a number.') : null} /></Stack><Stack style={{ flex: 1 }}><Field label={t('At most')} value={draftMax} onChangeText={setMax} inputMode="decimal" placeholder={t('Any')} error={draftMax.trim() && !AMOUNT.test(draftMax.trim()) ? t('Enter a number.') : null} /></Stack></Row>
        <Text variant="small" tone="textMuted">{t('Amounts are compared in each expense’s own currency.')}</Text>
      </Sheet>
      <PickSheet open={sheet === 'group'} onClose={() => setSheet('filters')} title={t('Group')} value={f.group ?? ''} onPick={(v) => setF({ ...f, group: v || null })} options={[{ key: '', label: t('Any group') }, ...groups.filter((g) => !g.hidden).map((g) => ({ key: g.id, label: g.name, left: <IconTile icon={groupIcon[g.type]} color={g.color} size={36} /> }))]} />
      <PickSheet open={sheet === 'person'} onClose={() => setSheet('filters')} title={t('Person')} value={f.person ?? ''} onPick={(v) => setF({ ...f, person: v || null })} options={[{ key: '', label: t('Anyone') }, ...people.map((x) => ({ key: x.key, label: x.name, left: <Avatar name={x.name} id={x.key} size={36} /> }))]} />
      <CategorySheet own={own} open={sheet === 'category'} onClose={() => setSheet('filters')} value={f.category} onPick={(category) => setF({ ...f, category })} />
    </Page>
  );
}

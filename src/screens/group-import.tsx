import { expenseFromImport, parseSplitwise, uuidv7, type Group, type ParsedImport } from '@app/contract';
import { importExpenses, lookUpRate, messageOf, saveMember, TYPED_RATE, undoBatch, useGroup } from '@app/data';
import { formatMoney, isRate } from '@app/money';
import { Banner, Button, Card, Field, List, ListRow, PickSheet, SelectButton, Stack, tabular, Text, today, useOverlays } from '@app/ui';
import { useLocalSearchParams } from '@app/nav';
import { useState } from 'react';
import { pickTextFile } from '@/components/device';
import { Gate, Page, useAction, useBack, useUnsavedGuard } from '@/components/page';
import { Section } from '@/components/rows-people';
import { activeMembers, canWrite, plural, rateSource } from '@/components/words';
import { t } from '@/i18n';

type Rate = { rate: string; date: string; source: string };
const PREVIEW = 8;
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

export default function Import() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const group = useGroup(id);
  return <Page back={`/group/${id}/settings`} kicker={group.data?.name} title={t('Import from Splitwise')}><Gate of={group}>{(g) => (canWrite(g) ? <Choose g={g} /> : <Text tone="textMuted">{t('You can only view this group.')}</Text>)}</Gate></Page>;
}
function Choose({ g }: { g: Group }) {
  const [busy, run] = useAction();
  const [file, setFile] = useState<{ name: string; data: ParsedImport } | null>(null);
  const open = () => void run(async () => {
    const f = await pickTextFile();
    if (f) setFile({ name: f.name, data: parseSplitwise(f.text) });
  });
  if (file) return <Review key={file.name} g={g} file={file.name} data={file.data} again={open} />;
  return (
    <Stack>
      <Card><Stack gap={8}>
        <Text>{t('1. On the Splitwise website, open the group and choose “Export as spreadsheet”.')}</Text>
        <Text>{t('2. Choose that file here. It ends in .csv.')}</Text>
        <Text>{t('3. Check who is who, then import. You can undo it afterwards.')}</Text>
      </Stack></Card>
      <Text variant="small" tone="textMuted">{t('The file only says how each person’s balance changed, so who paid is worked out from that. Balances come out exactly the same. Receipts and comments are not in the file.')}</Text>
      <Button icon="upload" label={t('Choose a file')} busy={busy} onPress={open} />
    </Stack>
  );
}
function Review({ g, file, data, again }: { g: Group; file: string; data: ParsedImport; again: () => void }) {
  const goBack = useBack(`/group/${g.id}`);
  const { toast } = useOverlays();
  const [busy, run] = useAction();
  const members = activeMembers(g);
  // Null means a new person with the name in the file.
  const [who, setWho] = useState<(string | null)[]>(() => {
    const free = [...members];
    return data.people.map((p) => { const i = free.findIndex((m) => same(m.name, p)); return i < 0 ? null : free.splice(i, 1)[0]!.id; });
  });
  const [asking, setAsking] = useState<number | null>(null);
  const [all, setAll] = useState(false);
  const foreign = data.currencies.filter((c) => c !== g.currency);
  const [rates, setRates] = useState<Record<string, Rate>>({});
  const [ids] = useState(() => data.people.map(() => uuidv7()));
  const leave = useUnsavedGuard(!busy);
  const badRate = foreign.some((c) => rates[c]?.rate && !isRate(rates[c].rate));
  const save = () => void run(async () => {
    const created = who.map((w, i) => ({ i, id: w ?? ids[i]!, name: data.people[i]!, fresh: w === null }));
    for (const c of created) if (c.fresh && !g.members.some((m) => m.id === c.id)) await saveMember(g.id, c.id, { name: c.name.slice(0, 80), email: null, phone: null, upiId: null, defaultWeight: 1000, active: true, friendId: null, sourceMemberId: null, baseVersion: null });
    const batchId = uuidv7();
    const memberIds = created.map((c) => c.id);
    const r = await importExpenses(g.id, batchId, data.rows.map((row) => { const rate = rates[row.currency]; return expenseFromImport(row, g.id, batchId, memberIds, row.currency !== g.currency && rate?.rate ? rate : null); }));
    toast({
      text: t('{count} imported.{x}', { count: plural(r.added, 'expense'), x: r.skipped ? ` ${t('{skipped} {x} already here.', { skipped: r.skipped, x: r.skipped === 1 ? t('was') : t('were') })}` : '' }),
      ...(r.added ? { action: { label: t('Undo'), onPress: () => void undoBatch(batchId).then(() => toast(t('The import was undone.')), (e: unknown) => toast({ text: messageOf(e), icon: 'alert' })) } } : {}),
    });
    leave(goBack);
  });
  const rows = all ? data.rows.slice(0, 300) : data.rows.slice(0, PREVIEW);
  return (
    <Stack>
      <Text tone="textMuted">{file}</Text>
      <Section title={t('Who is who?')} />
      {data.people.map((p, i) => <SelectButton key={p + i} label={p} value={who[i] ? members.find((m) => m.id === who[i])?.name ?? p : t('Add {name} as a new person', { name: p })} icon={who[i] ? 'person' : 'add-person'} onPress={() => setAsking(i)} />)}
      {foreign.length ? (
        <>
          <Section title={t('Rates')} />
          <Text variant="small" tone="textMuted">{t('Leave a rate empty to keep that currency separate from {currency}.', { currency: g.currency })}</Text>
          {foreign.map((c) => (
            <Card key={c}><Stack gap={8}>
              <Field label={t('{currency} for 1 {c}', { currency: g.currency, c })} value={rates[c]?.rate ?? ''} onChangeText={(t) => setRates({ ...rates, [c]: { rate: t.replace(',', '.').trim(), date: today(), source: TYPED_RATE } })} inputMode="decimal" error={rates[c]?.rate && !isRate(rates[c].rate) ? t('Enter a rate above zero, such as 83.125.') : null} {...(rates[c]?.rate ? { help: `${rateSource(rates[c].source)}, ${rates[c].date}` } : {})} />
              <Button kind="plain" small icon="refresh" label={t('Look up today’s rate')} disabled={busy} onPress={() => void run(async () => { const r = await lookUpRate(c, g.currency); if (!r) throw new Error(t('No rate was found. Type the one you want to use.')); setRates({ ...rates, [c]: r }); })} />
            </Stack></Card>
          ))}
        </>
      ) : null}
      {data.rejected.length ? (
        <>
          <Banner icon="alert" tone="warning">{t('{count} can’t be read and will be left out.', { count: plural(data.rejected.length, 'row') })}</Banner>
          <List>{data.rejected.slice(0, 50).map((r) => <ListRow key={r.line} title={t('Line {line}: {reason}', { line: r.line, reason: r.reason })} subtitle={r.text} />)}</List>
        </>
      ) : null}
      <Section title={plural(data.rows.length, 'expense')} />
      <List>{rows.map((r) => <ListRow key={r.key} title={r.description || t('Imported')} subtitle={[r.date, r.category].filter(Boolean).join(' · ')} right={<Text variant="strong" style={tabular}>{formatMoney(r.costMinor, r.currency)}</Text>} />)}</List>
      {data.rows.length > PREVIEW && !all ? <Button kind="plain" small label={t('Show more')} onPress={() => setAll(true)} /> : null}
      <Button icon="check" label={t('Import {count}', { count: plural(data.rows.length, 'expense') })} busy={busy} disabled={!data.rows.length || badRate} onPress={save} />
      <Button kind="secondary" label={t('Choose another file')} disabled={busy} onPress={again} />
      <PickSheet
        open={asking !== null} onClose={() => setAsking(null)} title={asking === null ? '' : t('Who is {x}?', { x: data.people[asking] })} value={asking === null ? '' : who[asking] ?? ''}
        options={[{ key: '', label: t('Someone new') }, ...members.map((m) => ({ key: m.id, label: m.id === g.myMemberId ? t('{name} (you)', { name: m.name }) : m.name }))]}
        // Two people in the file are never the same person here, so the other one is asked about again.
        onPick={(v) => setWho(who.map((w, i) => (i === asking ? v || null : v && w === v ? null : w)))}
      />
    </Stack>
  );
}

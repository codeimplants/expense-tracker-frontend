import { expenseFromImport, openImport, readImport, RuleError, uuidv7, type DateOrder, type Group, type ImportGuess, type ImportPlan, type ParsedImport } from '@app/contract';
import { importExpenses, lookUpRate, messageOf, saveMember, TYPED_RATE, undoBatch, useGroup } from '@app/data';
import { readTables } from '@app/data/table-file';
import { formatMoney, isRate } from '@app/money';
import { Banner, Button, Card, Chips, dateText, Field, List, ListRow, PickSheet, SelectButton, Stack, tabular, Text, today, useOverlays } from '@app/ui';
import { useLocalSearchParams } from '@app/nav';
import { useMemo, useState } from 'react';
import { pickTableFile } from '@/components/device';
import { Gate, Page, useAction, useBack, useUnsavedGuard } from '@/components/page';
import { Section } from '@/components/rows-people';
import { activeMembers, canWrite, plural, rateSource } from '@/components/words';
import { t } from '@/i18n';
import { looksLike } from '@/components/same-name';
import { fromServer } from '@/i18n/server';

type Rate = { rate: string; date: string; source: string };
const PREVIEW = 8;
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

export default function Import() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const group = useGroup(id);
  return <Page back={`/group/${id}`} kicker={group.data?.name} title={t('Import old expenses')}><Gate of={group}>{(g) => (canWrite(g) ? <Choose g={g} /> : <Text tone="textMuted">{t('You can only view this group.')}</Text>)}</Gate></Page>;
}
type Opened = { /** A new one for every file, so nothing chosen for the last file is kept. */ id: string; name: string } & ({ data: ParsedImport } | { guess: ImportGuess });
function Choose({ g }: { g: Group }) {
  const [busy, run] = useAction();
  const [file, setFile] = useState<Opened | null>(null);
  const [plan, setPlan] = useState<ImportPlan | null>(null);
  const [data, setData] = useState<ParsedImport | null>(null);
  const open = () => void run(async () => {
    const f = await pickTableFile();
    if (!f) return;
    const found = openImport(readTables(f.bytes), g.currency);
    setData(null);
    setPlan('guess' in found ? found.guess.plan : null);
    setFile({ id: uuidv7(), name: f.name, ...('guess' in found ? { guess: found.guess } : { data: found.splitwise }) });
  });
  if (file && 'data' in file) return <Review key={file.id} g={g} file={file.name} data={file.data} again={open} />;
  if (file && data) return <Review key={file.id} g={g} file={file.name} data={data} again={open} back={() => setData(null)} />;
  if (file && plan) return <Columns g={g} file={file.name} guess={file.guess} plan={plan} onPlan={setPlan} onDone={setData} again={open} busy={busy} />;
  return (
    <Stack>
      <Card><Stack gap={8}>
        <Text>{t('1. In the other app, look for “Export” in the group or in the settings. Choose CSV or Excel.')}</Text>
        <Text>{t('2. Choose that file here. It ends in .csv or .xlsx.')}</Text>
        <Text>{t('3. Check the columns and who is who, then import. You can undo it afterwards.')}</Text>
      </Stack></Card>
      <Text variant="small" tone="textMuted">{t('Works with Splitwise, and with any app or spreadsheet that has a row for each expense with its date and amount. Receipts and comments are not in such files.')}</Text>
      <Button icon="upload" label={t('Choose a file')} busy={busy} onPress={open} />
    </Stack>
  );
}
type Part = 'date' | 'description' | 'amount' | 'currency' | 'category' | 'type' | 'paidBy' | 'sharedBy' | 'sharedAmounts';
/** What each column means. It opens with the best guess, and shows what comes out of it. */
function Columns({ g, file, guess, plan, onPlan, onDone, again, busy }: { g: Group; file: string; guess: ImportGuess; plan: ImportPlan; onPlan: (p: ImportPlan) => void; onDone: (d: ParsedImport) => void; again: () => void; busy: boolean }) {
  const [asking, setAsking] = useState<Part | null>(null);
  const me = g.members.find((m) => m.id === g.myMemberId)?.name ?? t('You');
  const { rows, header } = guess.file;
  const read = useMemo(() => {
    try {
      return readImport({ file: guess.file, plan }, { currency: g.currency, me, members: activeMembers(g).map((m) => m.name) });
    } catch (e) {
      if (e instanceof RuleError) return e;
      throw e;
    }
  }, [plan, guess, g, me]);
  const data = read instanceof Error ? null : read;
  const net = plan.people?.meaning === 'net';
  const sample = (i: number) => rows.map((r) => r.cells[i]).filter(Boolean).slice(0, 3).join(' · ');
  const namesOf = (i: number) => guess.groups[i]!.columns.map((c) => c.name).join(', ');
  const chosen = plan.people ? guess.groups.indexOf(plan.people) : -1;
  // What it means when no column is chosen.
  const NONE: Record<Part, string> = {
    date: t('Choose a column'), amount: t('Choose a column'), description: t('Not in the file'), currency: t('Everything is in {currency}', { currency: g.currency }), category: t('Not in the file'), type: t('Everything is an expense'),
    paidBy: t('I paid for everything'), sharedBy: data?.everyone === 'file' ? t('Everyone named in the file, equally') : t('Everyone in the group, equally'), sharedAmounts: t('Not in the file'),
  };
  const LABEL: Record<Part, string> = { date: t('Date'), amount: t('Amount'), description: t('Description'), currency: t('Currency'), category: t('Category'), type: t('Expense or payment'), paidBy: t('Paid by'), sharedBy: t('Shared by'), sharedAmounts: t('Amount for each person') };
  const shownAs = (part: Part) => (part === 'sharedBy' && plan.people ? t('A column for each person: {names}', { names: namesOf(chosen) }) : plan[part] === null ? NONE[part] : header[plan[part]]!);
  const field = (part: Part) => <SelectButton key={part} label={LABEL[part]} value={shownAs(part)} onPress={() => setAsking(part)} />;
  const set = (key: string) => {
    if (!asking) return;
    if (asking === 'sharedBy') return onPlan({ ...plan, people: key.startsWith('g') ? guess.groups[Number(key.slice(1))]! : null, sharedBy: /^\d+$/.test(key) ? Number(key) : null, ...(key === 'group' || key === 'file' ? { everyone: key } : {}), ...(/^\d+$/.test(key) ? {} : { sharedAmounts: null }) });
    onPlan({ ...plan, [asking]: key === '' ? null : Number(key) });
  };
  const nameOf = (i: number) => data!.people[i] ?? '';
  const line = (r: ParsedImport['rows'][number]) => {
    const paid = r.how ? r.how.paid.map((p) => nameOf(p.who)) : r.nets.flatMap((n, i) => (n > 0n ? [nameOf(i)] : []));
    const shares = r.how ? r.how.shares.map((p) => nameOf(p.who)) : r.nets.flatMap((n, i) => (n !== 0n ? [nameOf(i)] : []));
    return t('{payer} paid for {people}', { payer: paid.join(', '), people: shares.length > 4 ? plural(shares.length, 'person', 'people') : shares.join(', ') });
  };
  return (
    <Stack>
      <Text tone="textMuted">{file}</Text>
      <Text>{t('We found {count} in this file and worked out the columns. Check them, and change what isn’t right.', { count: plural(rows.length, 'row') })}</Text>
      {(['date', 'amount', 'description'] as const).map(field)}
      {plan.date !== null && guess.datesUnsure ? <Stack gap={8}><Text variant="label">{t('How are the dates written?')}</Text><Chips<DateOrder> label={t('How are the dates written?')} value={plan.dateOrder} onChange={(dateOrder) => onPlan({ ...plan, dateOrder })} options={[{ key: 'dmy', label: t('Day first') }, { key: 'mdy', label: t('Month first') }]} /></Stack> : null}
      {net ? null : field('paidBy')}
      {field('sharedBy')}
      {plan.sharedBy === null ? null : field('sharedAmounts')}
      {(['currency', 'category', 'type'] as const).map(field)}
      <Section title={t('How it will look')} />
      {read instanceof Error ? <Banner icon="alert" tone="warning">{fromServer(read.message)}</Banner> : read.rows.length ? (
        <List>{read.rows.slice(0, 4).map((r) => <ListRow key={r.key} title={r.description || t('Imported')} subtitle={`${dateText(r.date)} · ${line(r)}`} right={<Text variant="strong" style={tabular}>{formatMoney(r.costMinor, r.currency)}</Text>} />)}</List>
      ) : <Banner icon="alert" tone="warning">{t('No row can be read with these columns.')}{read.rejected[0] ? ` ${fromServer(read.rejected[0].reason)}` : ''}</Banner>}
      {data?.rows.length && data.rejected.length ? <Text variant="small" tone="textMuted">{t('{count} can’t be read and will be left out.', { count: plural(data.rejected.length, 'row') })} {fromServer(data.rejected[0]!.reason)}</Text> : null}
      <Button label={t('Continue')} disabled={!data?.rows.length} onPress={() => data && onDone(data)} />
      <Button kind="secondary" label={t('Choose another file')} disabled={busy} onPress={again} />
      <PickSheet
        open={asking !== null} onClose={() => setAsking(null)} title={asking ? LABEL[asking] : ''} value={!asking ? '' : asking === 'sharedBy' && plan.people ? `g${chosen}` : plan[asking] === null ? (asking === 'sharedBy' ? data?.everyone ?? 'group' : '') : String(plan[asking])} onPick={set}
        options={!asking ? [] : [
          ...(asking === 'date' || asking === 'amount' || asking === 'sharedBy' ? [] : [{ key: '', label: NONE[asking] }]),
          ...(asking === 'sharedBy' ? [{ key: 'group', label: t('Everyone in the group, equally') }, ...(plan.paidBy === null ? [] : [{ key: 'file', label: t('Everyone named in the file, equally') }])] : []),
          ...(asking === 'sharedBy' ? guess.groups.map((x, i) => ({ key: `g${i}`, label: x.meaning === 'net' ? t('A column for each person: how their balance changed') : t('A column for each person: their share'), detail: namesOf(i) })) : []),
          ...header.map((h, i) => ({ key: String(i), label: h, detail: sample(i) || t('Empty') })),
        ]}
      />
    </Stack>
  );
}
function Review({ g, file, data, again, back }: { g: Group; file: string; data: ParsedImport; again: () => void; /** To the columns. */ back?: () => void }) {
  const goBack = useBack(`/group/${g.id}`);
  const { toast } = useOverlays();
  const [busy, run] = useAction();
  const members = activeMembers(g);
  // Null means a new person with the name in the file.
  const [who, setWho] = useState<(string | null)[]>(() => {
    const free = [...members];
    const found = data.people.map((p) => { const i = free.findIndex((m) => same(m.name, p)); return i < 0 ? null : free.splice(i, 1)[0]!.id; });
    // Other apps often have only a first name. Shown below, so a wrong guess is easy to see and change.
    const me = free.find((m) => m.id === g.myMemberId);
    const like = me ? data.people.flatMap((p, i) => (found[i] === null && looksLike(p, me.name) ? [i] : [])) : [];
    if (like.length === 1) found[like[0]!] = me!.id;
    return found;
  });
  const [asking, setAsking] = useState<number | 'me' | null>(null);
  const mine = who.indexOf(g.myMemberId);
  const give = (at: number, v: string | null) => setWho(who.map((w, i) => (i === at ? v : v && w === v ? null : w)));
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
      {data.rows.some((r) => !r.how) ? <Text variant="small" tone="textMuted">{t('The file only says how each person’s balance changed, so who paid is worked out from that. Balances come out exactly the same.')}</Text> : null}
      <Section title={t('Who is who?')} />
      <SelectButton label={t('Which one is you?')} value={mine < 0 ? t('None of them') : data.people[mine]!} icon="person" onPress={() => setAsking('me')} />
      {mine < 0 ? <Text variant="small" tone="textMuted">{t('If you are in this file under another name, choose it. Otherwise you will be in the group twice.')}</Text> : null}
      {data.people.map((p, i) => i === mine ? null : <SelectButton key={p + i} label={p} value={who[i] ? members.find((m) => m.id === who[i])?.name ?? p : t('Add {name} as a new person', { name: p })} icon={who[i] ? 'person' : 'add-person'} onPress={() => setAsking(i)} />)}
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
          <List>{data.rejected.slice(0, 50).map((r) => <ListRow key={r.line} title={t('Line {line}: {reason}', { line: r.line, reason: fromServer(r.reason) })} subtitle={r.text} />)}</List>
        </>
      ) : null}
      <Section title={plural(data.rows.length, 'expense')} />
      <List>{rows.map((r) => <ListRow key={r.key} title={r.description || t('Imported')} subtitle={[r.date, r.category].filter(Boolean).join(' · ')} right={<Text variant="strong" style={tabular}>{formatMoney(r.costMinor, r.currency)}</Text>} />)}</List>
      {data.rows.length > PREVIEW && !all ? <Button kind="plain" small label={t('Show more')} onPress={() => setAll(true)} /> : null}
      <Button icon="check" label={t('Import {count}', { count: plural(data.rows.length, 'expense') })} busy={busy} disabled={!data.rows.length || badRate} onPress={save} />
      {back ? <Button kind="secondary" label={t('Back to the columns')} disabled={busy} onPress={back} /> : null}
      <Button kind="secondary" label={t('Choose another file')} disabled={busy} onPress={again} />
      <PickSheet
        open={asking !== null} onClose={() => setAsking(null)} title={asking === null ? '' : asking === 'me' ? t('Which one is you?') : t('Who is {x}?', { x: data.people[asking] })} value={asking === null ? '' : asking === 'me' ? (mine < 0 ? '' : String(mine)) : who[asking] ?? ''}
        options={asking === 'me' ? [{ key: '', label: t('None of them') }, ...data.people.map((p, i) => ({ key: String(i), label: p }))] : [{ key: '', label: t('Someone new') }, ...members.map((m) => ({ key: m.id, label: m.id === g.myMemberId ? t('{name} (you)', { name: m.name }) : m.name }))]}
        // Two people in the file are never the same person here, so the other one is asked about again.
        onPick={(v) => { if (asking === 'me') { if (v) give(Number(v), g.myMemberId); else if (mine >= 0) give(mine, null); } else if (asking !== null) give(asking, v || null); }}
      />
    </Stack>
  );
}

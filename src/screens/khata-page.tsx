import { LIMITS, type Khata, type KhataEntry } from '@app/contract';
import { deleteKhata, khataWith, messageOf, restoreKhata, saveKhata, useKhata, useKhataEntries } from '@app/data';
import { useLocalSearchParams, useRouter } from '@app/nav';
import { Banner, Button, dateText, Empty, IconButton, IconTile, List, ListRow, monthName, Panel, Row, Sheet, tabular, Text, useColors, useOverlays } from '@app/ui';
import { useState } from 'react';
import { Linking, View } from 'react-native';
import { t } from '@/i18n';
import { useStale } from '@/components/conflict';
import { ENTRY, EntrySheet, KhataIcon, KINDS, moneyOf, standing, type Editing } from '@/components/khata';
import { Gate, Page, useAction, useBack } from '@/components/page';
import { Section } from '@/components/rows-people';
import { settingRow } from '@/components/settings-sheet';
import { orKept } from '@/components/words';

const [FIRST, MORE] = [3, 6];
function Header({ k, onAdd }: { k: Khata; onAdd: (kind: 'paid' | 'due') => void }) {
  const c = useColors();
  const s = standing(k);
  return (
    <Panel style={{ backgroundColor: c.surface, borderRadius: 22, padding: 16, gap: 16, borderWidth: 1, borderColor: c.edge }}>
      <Row gap={16}>
        <KhataIcon kind={k.kind} size={60} />
        <View testID="khata-balance" style={{ flex: 1, gap: 2 }}>
          {s.minor || !k.keepsBalance ? (
            <>
              <Text variant="small" tone="textMuted">{s.words}</Text>
              <Text variant="amount" role="none" tone={s.tone} style={tabular} numberOfLines={1} adjustsFontSizeToFit>{moneyOf(k, s.minor)}</Text>
            </>
          ) : <Text variant="heading" role="none">{s.words}</Text>}
          {k.keepsBalance && k.monthMinor > 0n ? <Text variant="small" tone="textMuted">{t('{amount} paid this month', { amount: moneyOf(k, k.monthMinor) })}</Text> : null}
        </View>
      </Row>
      {k.monthlyMinor && k.nextDueOn && !k.archivedAt ? <Row gap={8}><Text variant="small" tone="textMuted" style={{ flex: 1 }}>{t('{amount} every month. Next on {date}.', { amount: moneyOf(k, k.monthlyMinor), date: dateText(k.nextDueOn) })}</Text></Row> : null}
      {k.note ? <Text variant="small" selectable>{k.note}</Text> : null}
      <Row gap={10}>
        <Button small label={t('Add a payment')} onPress={() => onAdd('paid')} style={{ flex: 1, minHeight: 48 }} />
        {k.keepsBalance ? <Button kind="secondary" small label={t('Add what’s due')} onPress={() => onAdd('due')} style={{ flex: 1, minHeight: 48 }} /> : null}
      </Row>
    </Panel>
  );
}
function Entries({ k, list, onOpen }: { k: Khata; list: readonly KhataEntry[]; onOpen: (e: KhataEntry) => void }) {
  const [shown, setShown] = useState(FIRST);
  if (!list.length) return <Empty icon="receipt" title={t('Nothing here yet')} body={t('Note a payment when you make it, and it stays here month by month.')} />;
  const months = new Map<string, KhataEntry[]>();
  for (const e of list) months.set(e.occurredOn.slice(0, 7), [...(months.get(e.occurredOn.slice(0, 7)) ?? []), e]);
  return (
    <>
      {[...months].slice(0, shown).map(([month, rows]) => {
        const paid = rows.reduce((s, e) => s + (e.kind === 'paid' ? e.amountMinor : e.kind === 'received' ? -e.amountMinor : 0n), 0n);
        return (
          <View key={month} style={{ gap: 14 }}>
            <Section title={monthName(`${month}-01`)} action={paid > 0n ? <Text variant="small" tone="textMuted" style={tabular}>{t('{amount} paid', { amount: moneyOf(k, paid) })}</Text> : null} />
            <List>{rows.map((e) => {
              const title = e.auto ? t('Monthly amount') : t(ENTRY[e.kind].name);
              const about = [dateText(e.occurredOn), e.note].filter(Boolean).join(' · ');
              return <ListRow key={e.id} testID="khata-entry" left={<IconTile icon={e.auto ? 'repeat' : e.kind === 'due' ? 'clock' : e.kind === 'paid' ? 'check' : 'banknote'} size={40} />} title={title} subtitle={about} label={`${title}, ${moneyOf(k, e.amountMinor)}, ${about}`}
                right={<Text variant="heading" role="none" tone={ENTRY[e.kind].tone} style={tabular} numberOfLines={1}>{moneyOf(k, e.amountMinor)}</Text>} onPress={() => onOpen(e)} />;
            })}</List>
          </View>
        );
      })}
      {months.size > shown ? <Button kind="secondary" label={t('Show older')} onPress={() => setShown(shown + MORE)} /> : null}
    </>
  );
}
export default function KhataPage() {
  const { id, add } = useLocalSearchParams<{ id: string; add?: string }>();
  const router = useRouter();
  const goBack = useBack('/khata');
  const khata = useKhata(id);
  const entries = useKhataEntries(id);
  const { confirm, toast } = useOverlays();
  const saveOver = useStale();
  const [, run] = useAction();
  const [menu, setMenu] = useState(false);
  const [editing, setEditing] = useState<Editing | null>(null);
  const [asked, setAsked] = useState<string | undefined>();
  // The round button in the bar asks for an entry through the address.
  if (add !== asked) {
    setAsked(add);
    if (add) setEditing({ kind: 'paid' });
  }
  const close = () => { setEditing(null); if (add) router.setParams({ add: undefined }); };
  const k = khata.data;
  const then = (work: () => void) => () => { setMenu(false); setTimeout(work, 280); };
  const archive = (archived: boolean) => void run(async () => {
    const said = await saveOver('this khata', k!.version, (baseVersion) => saveKhata(id, khataWith(k!, { archived, baseVersion })));
    if (said === 'saved') toast(orKept(archived ? t('Khata archived.') : t('Khata is back.')));
  });
  const remove = async () => {
    if (!(await confirm({ title: t('Delete “{title}”?', { title: k!.name }), body: t('You can bring it back from “Deleted khatas” for {days} days. After that it’s gone for good, with everything noted in it.', { days: LIMITS.khataRestoreDays }), confirm: t('Delete khata'), danger: true, swipe: true }))) return;
    void run(async () => { 
      const { id: gone, name } = k!;
      await deleteKhata(k!);
      toast({ text: orKept(t('Khata deleted.')), icon: 'trash', action: { label: t('Undo'), onPress: () => void restoreKhata(gone, name).then(() => toast(orKept(t('Khata is back.'))), (e: unknown) => toast({ text: messageOf(e), icon: 'alert' })) } });
      goBack();
     });
  };
  return (
    <Page tab back="/khata" title={k?.name ?? t('Khata')} {...(k && k.kind !== 'other' && k.name !== t(KINDS[k.kind].name) ? { kicker: t(KINDS[k.kind].name) } : {})} actions={k ? <IconButton name="more" label={t('More about {name}', { name: k.name })} onPress={() => setMenu(true)} /> : null}>
      <Gate of={khata}>
        {(d) => d ? (
          <>
            {d.archivedAt ? <Banner icon="archive" action={{ label: t('Bring back'), onPress: () => archive(false) }}>{t('This khata is archived.')}</Banner> : null}
            <Header k={d} onAdd={(kind) => setEditing({ kind })} />
            <Gate of={entries} compact>{(list) => <Entries k={d} list={list} onOpen={(entry) => setEditing({ entry })} />}</Gate>
          </>
        ) : <Empty icon="khata" title={t('This khata isn’t here any more')} body={t('It may have been deleted on another device.')} />}
      </Gate>
      {k ? (
        <>
          <EntrySheet khata={k} editing={editing} onClose={close} />
          <Sheet open={menu} onClose={() => setMenu(false)} title={k.name} picture={<KhataIcon kind={k.kind} size={42} />}>
            <List>
              {settingRow('edit', t('Edit khata'), '', then(() => router.push(`/khata/${id}/edit`)))}
              {k.phone ? settingRow('call', t('Call'), k.phone, then(() => void Linking.openURL(`tel:${k.phone!.replace(/[^\d+]/g, '')}`)), false) : null}
              {settingRow('archive', k.archivedAt ? t('Bring back') : t('Archive'), k.archivedAt ? '' : t('Hides it from the list and stops the monthly amount'), then(() => archive(!k.archivedAt)), false)}
              {settingRow('trash', t('Delete khata'), '', then(() => void remove()), false)}
            </List>
          </Sheet>
        </>
      ) : null}
    </Page>
  );
}

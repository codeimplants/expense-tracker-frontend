import { KHATA_KINDS, LIMITS, type Khata } from '@app/contract';
import { useDeletedKhatas, useKhatas, type CurrencyAmount } from '@app/data';
import { useRouter } from '@app/nav';
import { Button, dateText, Empty, IconButton, List, ListRow, tabular, Text, useColors, useWide } from '@app/ui';
import { useState } from 'react';
import { View } from 'react-native';
import { t } from '@/i18n';
import { KhataIcon, KINDS, moneyOf, standing, sumOf } from '@/components/khata';
import { Gate, Page } from '@/components/page';
import { Section } from '@/components/rows-people';
import { openSettings, settingRow } from '@/components/settings-sheet';
import { amounts } from '@/components/words';

function KhataList({ list }: { list: readonly Khata[] }) {
  const router = useRouter();
  return (
    <List>{list.map((k) => {
      const s = standing(k);
      const about = [k.name === t(KINDS[k.kind].name) || k.kind === 'other' ? '' : t(KINDS[k.kind].name), k.archivedAt ? t('Archived') : k.monthlyMinor && k.nextDueOn ? t('{amount} due {date}', { amount: moneyOf(k, k.monthlyMinor), date: dateText(k.nextDueOn) }) : ''].filter(Boolean).join(' · ');
      return (
        <ListRow key={k.id} testID="khata-row" left={<KhataIcon kind={k.kind} />} title={k.name} {...(about ? { subtitle: about } : {})} label={[k.name, about, s.words, s.minor ? moneyOf(k, s.minor) : ''].filter(Boolean).join(', ')} onPress={() => router.push(`/khata/${k.id}`)}
          right={<View style={{ alignItems: 'flex-end', gap: 2 }}><Text variant="small" tone={s.tone === 'text' ? 'textMuted' : s.tone} numberOfLines={1}>{s.words}</Text>{s.minor || !k.keepsBalance ? <Text variant="heading" role="none" tone={s.tone} style={tabular} numberOfLines={1}>{moneyOf(k, s.minor)}</Text> : null}</View>} />
      );
    })}</List>
  );
}
function Total({ title, list, tone }: { title: string; list: CurrencyAmount[]; tone: 'negative' | 'text' }) {
  const c = useColors();
  return (
    <View role="region" aria-label={title} style={{ flex: 1, minWidth: 0, padding: 16, borderRadius: 20, backgroundColor: c.surface, borderWidth: 1, borderColor: c.edge, gap: 2 }}>
      <Text variant="label" tone="textMuted">{title}</Text>
      <Text variant="title" role="none" tone={list.length ? tone : 'textMuted'} numberOfLines={1} adjustsFontSizeToFit style={tabular}>{list.length ? amounts(list) : t('Nothing')}</Text>
    </View>
  );
}
/** Your own accounts with the maid, the landlord, the gym and so on. */
export default function KhataTab() {
  const router = useRouter();
  const wide = useWide();
  const khatas = useKhatas();
  const deleted = useDeletedKhatas().data?.length ?? 0;
  const [archived, setArchived] = useState(false);
  const add = () => router.push('/khata/new');
  return (
    <Page tab title={t('Khata')} actions={wide ? <Button small icon="plus" label={t('New khata')} onPress={add} /> : <><IconButton name="plus" label={t('New khata')} onPress={add} /><IconButton name="settings" label={t('App settings')} onPress={openSettings} /></>}>
      <Gate of={khatas}>
        {(all) => {
          const open = all.filter((k) => !k.archivedAt).sort((a, b) => Number(b.keepsBalance && b.balanceMinor > 0n) - Number(a.keepsBalance && a.balanceMinor > 0n) || a.name.localeCompare(b.name));
          const old = all.filter((k) => k.archivedAt);
          return (
            <>
              {open.length ? (
                <>
                  <View style={{ flexDirection: 'row', gap: 12 }}>
                    <Total title={t('You owe')} tone="negative" list={sumOf(open, (k) => (k.keepsBalance && k.balanceMinor > 0n ? k.balanceMinor : 0n))} />
                    <Total title={t('Paid this month')} tone="text" list={sumOf(open, (k) => k.monthMinor).filter((x) => x.amountMinor > 0n)} />
                  </View>
                  <KhataList list={open} />
                </>
              ) : (
                <>
                  <Empty icon="khata" title={t('Keep your own khata')} body={t('Note what you pay your maid, landlord, milkman or gym, and see what is still due. Only you can see it.')} />
                  <Section title={t('Who is it for?')} />
                  <List>{KHATA_KINDS.map((k) => <ListRow key={k} chevron left={<KhataIcon kind={k} size={42} />} title={t(KINDS[k].name)} onPress={() => router.push(`/khata/new?kind=${k}`)} />)}</List>
                </>
              )}
              <List>
                {old.length ? settingRow('archive', t('Archived khatas'), archived ? t('Hide them again') : String(old.length), () => setArchived(!archived)) : null}
                {deleted ? settingRow('trash', t('Deleted khatas'), t('They can be brought back for {days} days', { days: LIMITS.khataRestoreDays }), () => router.push('/khata/deleted')) : null}
              </List>
              {archived && old.length ? <KhataList list={old} /> : null}
            </>
          );
        }}
      </Gate>
    </Page>
  );
}

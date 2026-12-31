import { categoryById, SPLIT_NAMES, type Expense, type Group, type Synced } from '@app/contract';
import { addComment, addReceipt, deleteComment, deleteExpense, restoreExpense, useComments, useEntityHistory, useExpense, useGroup, useLateChanges, useSession } from '@app/data';
import { countedExpense, formatFixed, formatMoney } from '@app/money';
import { Avatar, Banner, Button, Card, fullDate, IconButton, IconTile, Input, List, ListRow, Row, Stack, tabular, Text, timeText, useColors, useOverlays, useWide } from '@app/ui';
import { useRouter } from '@app/nav';
import { useState } from 'react';
import { View } from 'react-native';
import { ActivityList } from './activity-list';
import { Gate, useAction } from './page';
import { Receipts } from './receipts';
import { Section } from './rows-people';
import { abs, activeMembers, canWrite, cap, effectWords, groupTitle, keptWords, myEffect, nameIn, rateSource, transferText } from './words';
import { Face } from '@/components/face';
import { t } from '@/i18n';
import { fromServer } from '@/i18n/server';

/** Asks first, and still offers Undo afterwards. False when the person changed their mind. */
export function useDelete() {
  const { confirm, toast } = useOverlays();
  return async (e: Expense): Promise<boolean> => {
    const what = e.kind === 'transfer' ? t('Payment') : `“${e.description}”`;
    if (!(await confirm({ title: e.kind === 'transfer' ? t('Delete this payment?') : t('Delete “{name}”?', { name: e.description }), body: t('It’s removed for everyone, and balances are worked out again.'), confirm: t('Delete'), danger: true }))) return false;
    const r = await deleteExpense(e.id);
    if (r.state === 'failed') throw new Error(r.message ? fromServer(r.message) : t('That could not be deleted.'));
    toast({
      text: t('{what} deleted.{x}', { what, x: r.state === 'waiting' ? ` ${keptWords()}` : '' }), icon: 'trash',
      action: { label: t('Undo'), onPress: () => void restoreExpense(e.id).then((x) => toast(x.state === 'failed' ? { text: x.message ? fromServer(x.message) : t('That could not be restored.'), icon: 'alert' } : t('{what} is back.', { what }))) },
    });
    return true;
  };
}

export function ExpenseDetail({ id, onGone }: { id: string; onGone: () => void }) {
  const expense = useExpense(id);
  return <Gate of={expense}>{(e) => <InGroup e={e} onGone={onGone} />}</Gate>;
}
function InGroup({ e, onGone }: { e: Synced<Expense>; onGone: () => void }) {
  const group = useGroup(e.groupId);
  return <Gate of={group}>{(g) => <Detail e={e} g={g} onGone={onGone} />}</Gate>;
}
function Detail({ e, g, onGone }: { e: Synced<Expense>; g: Group; onGone: () => void }) {
  const router = useRouter();
  const actions = useWide();
  const remove = useDelete();
  const [busy, run] = useAction();
  const [adding, setAdding] = useState(false);
  // Deleting from this page closes it, so only an expense that was deleted before says so.
  const [wasDeleted] = useState(!!e.deletedAt);
  const late = useLateChanges().some((x) => x.expenseIds.includes(e.id));
  const c = categoryById(e.categoryId);
  const transfer = e.kind === 'transfer';
  const write = canWrite(g) && !e.deletedAt;
  const onServer = e.version > 0;
  const mine = myEffect(e, g);
  const counted = countedExpense(e, g.currency);
  const income = e.kind === 'income';
  const effect = !mine.involved ? t('You’re not part of this one.') : mine.amountMinor === 0n ? t('This doesn’t change your balance.') : `${cap(effectWords(mine.amountMinor))} ${formatMoney(abs(mine.amountMinor), mine.currency)}`;
  const input = (v: bigint | null) => (v === null ? '' : e.splitType === 'percent' ? `${formatFixed(v, 2)}%` : e.splitType === 'shares' ? `${formatFixed(v, 3)} ${v === 1000n ? t('share') : t('shares')}` : e.splitType === 'adjustment' && v !== 0n ? `${formatMoney(v, e.currency, { sign: true })} ${t('adjustment')}` : '');
  return (
    <Stack>
      {e.deletedAt && wasDeleted ? <Banner icon="trash" tone="warning" {...(canWrite(g) ? { action: { label: t('Restore'), onPress: () => void run(async () => { const r = await restoreExpense(e.id); if (r.state === 'failed') throw new Error(r.message ? fromServer(r.message) : t('That could not be restored.')); }) } } : {})}>{t('This was deleted.')}</Banner> : null}
      {e.syncState !== 'synced' && late ? <Banner icon={e.syncState === 'failed' ? 'alert' : 'clock'} tone={e.syncState === 'failed' ? 'negative' : 'warning'} action={{ label: t('Review'), onPress: () => router.push('/sync') }}>{e.syncState === 'failed' ? t('Your last change wasn’t saved.') : t('Waiting to sync. Only you can see this change so far.')}</Banner> : null}
      <View style={{ alignItems: 'center', gap: 4, paddingTop: 4 }}>
        <IconTile icon={transfer ? 'settle' : c.icon} color={transfer ? '#0A6B4B' : c.color} size={72} />
        <Text variant="heading" center style={{ marginTop: 10 }}>{transfer ? transferText(e, g) : e.description}</Text>
        <Text variant="amount" center style={tabular} testID="expense-total">{formatMoney(e.amountMinor, e.currency)}</Text>
        <Text variant="small" center tone="textMuted">{[income ? t('Income') : null, g.hidden ? t('With {name}', { name: groupTitle(g) }) : g.name, fullDate(e.occurredOn), transfer ? null : t(c.name)].filter(Boolean).join(' · ')}</Text>
        {counted.currency !== e.currency ? <Text variant="small" center tone="textMuted">{t('Counts as {amount} at a rate of {rate}{x}', { amount: formatMoney(counted.amountMinor, counted.currency), rate: e.rate, x: e.rateDate ? `, ${e.rateSource ? `${rateSource(e.rateSource)}, ` : ''}${e.rateDate}` : '' })}</Text> : null}
        {transfer ? null : <Text variant="strong" center tone={mine.amountMinor > 0n ? 'positive' : mine.amountMinor < 0n ? 'negative' : 'textMuted'} style={{ marginTop: 4 }}>{effect}</Text>}
      </View>
      {write && actions ? (
        <Row gap={10}>
          <Button small kind="secondary" icon="edit" label={t('Edit')} onPress={() => router.push(`/expense/${e.id}/edit`)} style={{ flex: 1 }} />
          <Button small kind="danger" icon="trash" label={t('Delete')} busy={busy} onPress={() => void run(async () => { if (await remove(e)) onGone(); })} style={{ flex: 1 }} />
        </Row>
      ) : null}
      {transfer ? <Text variant="small" center tone="textMuted">{t('This records a payment made outside the app. No money moved here.')}</Text> : (
        <>
          <Card style={{ gap: 4 }}>
            {e.payers.filter((p) => p.amountMinor > 0n).map((p) => <Row key={p.memberId} style={{ minHeight: 52 }}><Face g={g} id={p.memberId} size={40} /><Text variant="strong" style={{ flex: 1 }}>{t(income ? '{name} received' : '{name} paid', { name: cap(nameIn(g, p.memberId)) })}</Text><Text variant="strong" style={tabular}>{formatMoney(p.amountMinor, e.currency)}</Text></Row>)}
            {e.shares.map((x) => (
              <View key={x.memberId} testID="share-row" style={{ minHeight: 40, paddingLeft: 7, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <Face g={g} id={x.memberId} size={26} />
                <Text variant="label" tone="textMuted" style={{ flex: 1 }}>{`${x.memberId === g.myMemberId ? t('Your share') : t(income ? '{name} gets' : '{name} owes', { name: nameIn(g, x.memberId) })}${input(x.inputValue) ? ` · ${input(x.inputValue)}` : ''}`}</Text>
                <Text variant="label" style={[tabular, { fontFamily: 'Figtree_600SemiBold' }]}>{formatMoney(x.amountMinor, e.currency)}</Text>
              </View>
            ))}
            <Text variant="small" tone="textMuted" style={{ paddingTop: 6 }}>{`${income ? t('Shared') : t('Split')} ${t(SPLIT_NAMES[e.splitType])}${e.parts.map((p) => t(p.mode === 'even' ? ', with {amount} {kind} shared equally' : ', with {amount} {kind} shared in line with that', { amount: formatMoney(p.amountMinor, e.currency), kind: t(p.kind) })).join('')}`}</Text>
          </Card>
          {!e.counted && !e.deletedAt ? <Banner icon="calendar">{t('This is dated in the future, so it doesn’t change any balance yet.')}</Banner> : null}
          {e.items.length ? (
            <>
              <Section title={t('Items')} />
              <List>{e.items.map((i) => <ListRow key={i.id} title={i.name} subtitle={i.kind === 'item' ? i.members.map((m) => cap(nameIn(g, m.memberId))).join(', ') : t('Shared in line with each person’s items')} right={<Text variant="strong" style={tabular}>{formatMoney(i.kind === 'discount' ? -i.amountMinor : i.amountMinor, e.currency)}</Text>} />)}</List>
            </>
          ) : null}
        </>
      )}
      {e.notes ? <><Section title={t('Note')} /><Card><Text>{transfer ? t(e.notes) : e.notes}</Text></Card></> : null}
      {e.deletedAt && !onServer ? null : (
        <>
          {transfer && !e.attachmentIds.length ? null : <><Section title={t('Receipt')} /><Receipts ids={e.attachmentIds} groupId={g.id} expenseId={e.id} write={write} adding={adding} onAdd={async (image) => { setAdding(true); try { await addReceipt(g.id, e.id, image); } finally { setAdding(false); } }} />{e.attachmentIds.length || write ? null : <Text tone="textMuted">{t('No receipt.')}</Text>}</>}
          <Comments expense={e} write={write} alone={activeMembers(g).filter((m) => m.userId).length < 2} />
          {onServer ? <History id={e.id} /> : <Text variant="small" tone="textMuted">{t('The history appears once this has synced.')}</Text>}
        </>
      )}
    </Stack>
  );
}
function Comments({ expense: e, write, alone }: { expense: Expense; write: boolean; alone: boolean }) {
  const colors = useColors();
  const comments = useComments(e.id, e.commentCount);
  const me = useSession().profile?.userId;
  const [text, setText] = useState('');
  const [busy, run] = useAction();
  const { confirm } = useOverlays();
  const send = () => { if (text.trim()) void run(() => addComment(e.id, text.trim())).then((ok) => { if (ok) setText(''); }); };
  return (
    <>
      <Section title={t('Comments')} />
      <Gate of={comments} compact>
        {(list) => (
          <Stack gap={12}>
            {list.length ? <View style={{ gap: 10 }}>{list.map((x) => (
              <View key={x.id} style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
                <Avatar name={x.authorName} id={x.userId ? `u_${x.userId}` : x.id} size={32} />
                <View style={{ flexShrink: 1, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.edge, borderRadius: 18, borderBottomLeftRadius: 5, paddingHorizontal: 14, paddingVertical: 10 }}><Text>{x.body}</Text><Text variant="small" tone="textMuted">{`${x.userId === me ? t('You') : x.authorName} · ${timeText(x.createdAt)}`}</Text></View>
                {x.userId === me && write ? <IconButton name="trash" fill="transparent" color={colors.textMuted} label={t('Delete comment')} onPress={() => void confirm({ title: t('Delete your comment?'), confirm: t('Delete'), danger: true }).then((yes) => { if (yes) void run(() => deleteComment(e.id, x.id)); })} /> : null}
              </View>
            ))}</View> : null}
            {write ? (
              <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                <Input value={text} onChangeText={setText} placeholder={alone ? t('Add a comment for later') : t('Ask or explain something')} aria-label={t('Comment')} multiline numberOfLines={1} style={{ flex: 1, maxHeight: 140 }} />
                <IconButton name="send" label={t('Send')} fill={colors.brand} color={colors.onBrand} disabled={busy || !text.trim()} onPress={send} />
              </View>
            ) : list.length ? null : <Text tone="textMuted">{t('No comments.')}</Text>}
          </Stack>
        )}
      </Gate>
    </>
  );
}
function History({ id }: { id: string }) {
  const history = useEntityHistory(id);
  return <><Section title={t('Change history')} /><Gate of={history} compact>{(list) => <ActivityList items={list.map((a) => ({ ...a, canRestore: false }))} link={false} />}</Gate>{history.loadMore ? <Button kind="plain" small label={t('Show older changes')} onPress={history.loadMore} /> : null}</>;
}

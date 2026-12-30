import { useExpense, useGroup } from '@app/data';
import { useLocalSearchParams, useRouter } from '@app/nav';
import { IconButton, Row, useWide } from '@app/ui';
import { ExpenseDetail, useDelete } from '@/components/expense-detail';
import { Page, useAction, useBack } from '@/components/page';
import { canWrite } from '@/components/words';
import { t } from '@/i18n';

export default function ExpensePage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const wide = useWide();
  const expense = useExpense(id);
  const group = useGroup(expense.data?.groupId ?? '').data;
  const home = expense.data ? `/group/${expense.data.groupId}` : '/';
  const back = useBack(home);
  const remove = useDelete();
  const [busy, run] = useAction();
  const e = expense.data;
  const actions = !wide && e && !e.deletedAt && group && canWrite(group) ? (
    <Row gap={8}>
      <IconButton name="edit" label={t('Edit')} onPress={() => router.push(`/expense/${id}/edit`)} />
      <IconButton name="trash" label={t('Delete')} disabled={busy} onPress={() => void run(async () => { if (await remove(e)) back(); })} />
    </Row>
  ) : null;
  return <Page back={home} title={e?.kind === 'transfer' ? t('Payment') : t('Expense')} actions={actions}><ExpenseDetail id={id} onGone={back} /></Page>;
}

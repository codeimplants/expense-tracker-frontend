import type { Expense, Group } from '@app/contract';
import { formFromExpense, useExpense, useGroup } from '@app/data';
import { Loading } from '@app/ui';
import { useLocalSearchParams } from '@app/nav';
import { useEffect, useState } from 'react';
import { ExpenseEditor } from '@/components/expense-editor';
import { Gate, Page, useFresh } from '@/components/page';
import { PaymentEditor } from '@/components/payment-editor';
import { t } from '@/i18n';

export default function EditExpense() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const expense = useExpense(id);
  const group = useGroup(expense.data?.groupId ?? '');
  // The form keeps the version it was opened with. If someone else saves meanwhile, the server says so.
  const [opened, setOpened] = useState<{ e: Expense; g: Group } | null>(null);
  const [e, g] = [expense.data, group.data];
  const fresh = useFresh(expense);
  useEffect(() => { if (!opened && e && g && fresh) setOpened({ e, g }); }, [opened, e, g, fresh]);
  const back = `/expense/${id}`;
  if (!opened) return <Page back={back} title={t('Edit')}><Gate of={expense}>{() => <Loading rows={3} />}</Gate></Page>;
  if (opened.e.kind === 'transfer') return <PaymentEditor group={opened.g} expense={opened.e} back={back} />;
  return <ExpenseEditor initial={formFromExpense(opened.e, opened.g)} group={opened.g} mode={{ kind: 'edit', expense: opened.e }} back={back} />;
}

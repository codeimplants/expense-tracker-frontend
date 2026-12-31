import type { Expense, Group } from '@app/contract';
import { SPLIT_NAMES } from '@app/contract';
import { ApiFailure, discardChange, retryChange } from '@app/data';
import { formatMoney } from '@app/money';
import { dateText, useOverlays } from '@app/ui';
import { paidBy } from './words';
import { t } from '@/i18n';

type Shown = Pick<Expense, 'description' | 'amountMinor' | 'currency' | 'occurredOn' | 'splitType' | 'payers'>;
const line = (e: Shown, g: Group) => t('“{what}”, {amount}, paid by {who}, split {how}, {date}', { what: e.description, amount: formatMoney(e.amountMinor, e.currency), who: paidBy(e as Expense, g), how: t(SPLIT_NAMES[e.splitType]), date: dateText(e.occurredOn) });

/** Two people changed the same expense. Only the person holding the phone decides which one stays. */
export function useConflict() {
  const { choose } = useOverlays();
  return async (changeId: string, current: Expense, mine: Shown | null, g: Group): Promise<'mine' | 'theirs' | null> => {
    const gone = current.deletedAt !== null;
    const pick = await choose({
      title: gone ? t('This was deleted by someone else') : t('Someone else changed this first'),
      body: `${gone ? t('It was') : t('Saved now')}: ${line(current, g)}.\n\n${mine ? t('Yours: {x}.', { x: line(mine, g) }) : t('You wanted to delete it.')}`,
      options: [{ key: 'mine', label: mine ? t('Use my version') : t('Delete it anyway'), kind: 'primary' }, { key: 'theirs', label: gone ? t('Leave it deleted') : t('Keep theirs') }, { key: 'later', label: t('Decide later') }],
    });
    if (pick === 'mine') await retryChange(changeId, current.version);
    if (pick === 'theirs') await discardChange(changeId);
    return pick === 'mine' || pick === 'theirs' ? pick : null;
  };
}

/** For groups, notes and rules: saves again over the newer version only when the person says so. */
export function useStale() {
  const { choose } = useOverlays();
  return async (what: string, version: number | null, save: (version: number | null) => Promise<unknown>): Promise<'saved' | 'theirs'> => {
    for (let base = version; ;) {
      try {
        await save(base);
        return 'saved';
      } catch (e) {
        const current = e instanceof ApiFailure && e.code === 'stale_version' ? (e.details as { current?: { version?: number } } | null)?.current?.version : undefined;
        if (current === undefined) throw e;
        const pick = await choose({ title: t('Someone else changed {what} first', { what: t(what) }), body: t('Choose which version to keep. The other one stays in the activity history.'), options: [{ key: 'mine', label: t('Use my version'), kind: 'primary' }, { key: 'theirs', label: t('Keep theirs') }] });
        if (pick !== 'mine') return 'theirs';
        base = current;
      }
    }
  };
}

import { describe, expect, it } from 'vitest';
import { everyMonth, hasJumps, inYears, ranked, running, shiftMonth, spendingIn, weekdayOf } from '../src/components/spending';

const day = (d: string, mine: bigint, paid = 0n) => ({ day: d, mineMinor: mine, paidMinor: paid, count: 1 });
const all = {
  currency: 'INR', days: [day('2026-10-15', 900n), day('2026-11-30', 500n), day('2026-12-31', 300n, 400n), day('2027-01-02', 100n), day('2027-01-04', 60n)],
  categories: [{ month: '2026-12', categoryId: 'a', mineMinor: 300n }, { month: '2027-01', categoryId: 'b', mineMinor: 160n }], groups: [{ month: '2027-01', groupId: 'g', mineMinor: 160n }],
};
describe('your spending', () => {
  it('moves over the end of a year', () => expect([shiftMonth('2027-01', -1), shiftMonth('2026-12', 1), shiftMonth('2027-01', -13)]).toEqual(['2026-12', '2027-01', '2025-12']));
  it('adds up only the chosen months', () => {
    const [one, three] = [spendingIn(all, '1', '2027-01-04'), spendingIn(all, '3', '2027-01-04')];
    expect([one.mine, one.perDay, one.count, one.lastMonth, one.months]).toEqual([160n, 40n, 2, 0n, ['2027-01']]);
    expect([three.mine, three.paid, three.months]).toEqual([960n, 400n, ['2026-11', '2026-12', '2027-01']]);
    expect(three.byCategory).toEqual(new Map([['a', 300n], ['b', 160n]]));
  });
  it('starts the average at somebody’s first expense', () => expect(spendingIn({ ...all, days: all.days.slice(2) }, '12', '2027-01-04').perDay).toBe(92n));
  it('leaves days to come empty', () => expect(running(new Map([['2027-01-02', 5n]]), '2027-01', 4, 3)).toEqual([0n, 5n, 5n, null]));
  it('knows the day of the week', () => expect([weekdayOf('2024-01-01'), weekdayOf('2027-01-03')]).toEqual([1, 7]));
  it('orders categories by all they cost, and leaves out what only brought money in', () => expect(ranked([['a', 5n], [null, 9n], ['a', 6n], ['r', -4n]])).toEqual(['a', null]));
  it('leaves long empty stretches out, so an old import is not lost behind them', () => {
    const m = (month: string) => ({ month, groupMinor: 1n, mineMinor: 1n });
    const months = everyMonth([m('2026-12'), m('2022-04'), m('2022-07'), m('2026-10')]).map((x) => x.month);
    expect(months).toEqual(['2022-04', '2022-05', '2022-06', '2022-07', '2026-10', '2026-11', '2026-12']);
    expect([hasJumps(months), inYears(months), hasJumps(months.slice(4)), inYears(months.slice(4)), hasJumps([])]).toEqual([true, true, false, false, false]);
  });
  it('can show everything there ever was', () => {
    const old = { ...all, days: [day('2022-04-20', 5000n), ...all.days], categories: [{ month: '2022-04', categoryId: 'c', mineMinor: 5000n }, ...all.categories] };
    const [ever, year] = [spendingIn(old, 'all', '2027-01-04'), spendingIn(old, '12', '2027-01-04')];
    expect([ever.mine, ever.count, ever.months[0], ever.months.length, ever.byCategory.get('c')]).toEqual([6860n, 6, '2022-04', 5, 5000n]);
    expect([year.mine, year.months.length, year.byCategory.get('c')]).toEqual([1860n, 12, undefined]);
  });
  it('fills empty months', () => expect(everyMonth([{ month: '2027-01', groupMinor: 1n, mineMinor: 1n }, { month: '2026-11', groupMinor: 1n, mineMinor: 1n }]).map((m) => m.month)).toEqual(['2026-11', '2026-12', '2027-01']));
});

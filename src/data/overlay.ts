import { applyChange, isCounted, toWire, zExpense, zGroup, type Expense, type ExpenseWire, type FriendWire, type Group, type GroupWire, type SaveExpense, type Synced, type Wire } from '@app/contract';
import type { QueuedChange } from './queue';

export interface OverviewWire {
  groups: GroupWire[];
  friends: FriendWire[];
}

export function draftRecord(save: Wire<SaveExpense>, before: ExpenseWire | null, counted = true): ExpenseWire {
  const now = new Date().toISOString();
  const { baseVersion, ...fields } = save;
  return {
    ...fields, createdBy: before?.createdBy ?? null, createdAt: before?.createdAt ?? now, updatedAt: now, version: baseVersion ?? 0, deletedAt: null, counted,
    recurringRuleId: before?.recurringRuleId ?? null, commentCount: before?.commentCount ?? 0, attachmentIds: before?.attachmentIds ?? [],
  };
}

const newestFirst = (a: Expense, b: Expense) =>
  a.occurredOn !== b.occurredOn ? (a.occurredOn < b.occurredOn ? 1 : -1) : a.createdAt !== b.createdAt ? (a.createdAt < b.createdAt ? 1 : -1) : a.id < b.id ? 1 : -1;

/** Lays queued changes over the server's expenses, newest first. A change the server refused stays visible as "not saved". */
export function overlay(server: readonly Expense[], changes: readonly QueuedChange[], groupId: string, timezone = 'UTC'): Synced<Expense>[] {
  const mine = changes.filter((c) => c.groupIds.includes(groupId));
  if (!mine.length) return server.map(synced);
  const rows = new Map(server.map((e) => [e.id, synced(e)]));
  for (const c of mine) {
    const failed = c.status === 'failed';
    if (c.type === 'delete') {
      const row = rows.get(c.expenseIds[0]!);
      if (row && failed) rows.set(row.id, { ...row, syncState: 'failed' });
      else if (row) rows.delete(row.id);
    } else if (c.type === 'restore') {
      if (c.before && !rows.has(c.before.id)) rows.set(c.before.id, { ...zExpense.parse({ ...c.before, deletedAt: null }), syncState: c.status });
    } else {
      for (const save of c.saves) {
        if (save.groupId !== groupId) continue;
        const row = rows.get(save.id);
        if (failed && row) rows.set(save.id, { ...row, syncState: 'failed' });
        else rows.set(save.id, { ...zExpense.parse(draftRecord(save, c.before, isCounted(save.occurredOn, timezone))), syncState: c.status });
      }
    }
  }
  return [...rows.values()].sort(newestFirst);
}
const known = new WeakMap<Expense, Synced<Expense>>();
/** The same record always gives the same object, so rows that did not change are not drawn again. */
export function synced(e: Expense): Synced<Expense> {
  let s = known.get(e);
  if (!s) known.set(e, (s = { ...e, syncState: 'synced' }));
  return s;
}

/**
 * The group with waiting changes added to the server's balances. Only the changed expenses are needed, so it takes the
 * same time in a group with ten expenses as in one with ten thousand. Changes the server refused do not count.
 */
export function withQueued(group: Group, changes: readonly QueuedChange[]): Group {
  const first = new Map<string, Expense | null>();
  const last = new Map<string, Expense | null>();
  for (const c of changes) {
    if (!c.groupIds.includes(group.id)) continue;
    const before = c.before ? zExpense.parse(c.before) : null;
    const steps: [string, Expense | null, Expense | null][] = c.type === 'delete' ? [[c.expenseIds[0]!, before, null]]
      : c.type === 'restore' ? [[c.expenseIds[0]!, null, before && { ...before, deletedAt: null }]]
        : c.saves.filter((s) => s.groupId === group.id).map((s) => [s.id, before, zExpense.parse(draftRecord(s, c.before, isCounted(s.occurredOn, group.timezone)))]);
    for (const [id, from, to] of steps) {
      if (!first.has(id)) first.set(id, from);
      if (c.status !== 'failed') last.set(id, to);
    }
  }
  let g = group;
  for (const [id, to] of last) g = applyChange(g, first.get(id) ?? null, to);
  return g;
}

/** After the server accepts a change, its effect moves from the queue into the saved overview, until the server's own totals arrive. */
export function patchOverview(old: OverviewWire, records: readonly ExpenseWire[], c: QueuedChange): OverviewWire {
  return {
    ...old,
    groups: old.groups.map((wire) => {
      const mine = records.filter((r) => r.groupId === wire.id);
      if (!mine.length) return wire;
      let g = zGroup.parse(wire);
      for (const r of mine) {
        const before = c.type === 'restore' || !c.before || c.before.id !== r.id ? null : zExpense.parse(c.before);
        const after = r.deletedAt ? null : zExpense.parse(r);
        g = applyChange(g, before, after);
      }
      return toWire(g) as GroupWire;
    }),
  };
}

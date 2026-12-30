import type { ExpenseWire, SaveExpense, Wire } from '@app/contract';
import { ApiFailure, isOffline } from './http';
import { Store } from './store';

type Save = Wire<SaveExpense>;
export interface QueuedChange {
  id: string;
  type: 'save' | 'delete' | 'restore' | 'transfers';
  /** Every expense this touches. */
  expenseIds: string[];
  groupIds: string[];
  saves: Save[];
  /** The record before the change, so the app can show it without the server. */
  before: ExpenseWire | null;
  /** The version a delete was based on. */
  baseVersion: number | null;
  /** Made on top of an earlier queued change, so its base version comes from that one. */
  chained: boolean;
  status: 'waiting' | 'failed';
  error: { code: string; message: string } | null;
  /** The server's record when the change clashed with somebody else's. */
  current: ExpenseWire | null;
  createdAt: string;
}
export type NewChange = Pick<QueuedChange, 'type' | 'expenseIds' | 'groupIds'> & Partial<Pick<QueuedChange, 'saves' | 'before' | 'baseVersion'>>;
export interface Outcome {
  state: 'synced' | 'waiting' | 'failed';
  changeId: string;
  records: ExpenseWire[];
  error: QueuedChange['error'];
  current: ExpenseWire | null;
}
interface Deps {
  load(): Promise<string | null>;
  persist(text: string): Promise<void>;
  send(change: QueuedChange): Promise<ExpenseWire[]>;
  /** Called before the change leaves the queue, so the screen never flickers back to the old value. */
  onSynced(records: ExpenseWire[], change: QueuedChange): void;
  newId(): string;
}

/**
 * Every expense change goes through here in order. Online it is sent at once. Offline it waits, survives a
 * restart, and is sent again. The server ignores repeats, so sending twice is safe.
 */
export class ChangeQueue {
  readonly items = new Store<readonly QueuedChange[]>([]);
  private running: Promise<void> | null = null;
  private outcomes = new Map<string, (o: Outcome) => void>();
  private writing: Promise<void> = Promise.resolve();
  constructor(private deps: Deps) {}

  async restore(): Promise<void> {
    const text = await this.deps.load();
    this.items.set(text ? (JSON.parse(text) as QueuedChange[]) : []);
  }

  private update(next: readonly QueuedChange[]): Promise<void> {
    this.items.set(next);
    this.writing = this.writing.catch(() => {}).then(() => this.deps.persist(JSON.stringify(next)));
    return this.writing;
  }

  async add(change: NewChange): Promise<Outcome> {
    const id = this.deps.newId();
    const chained = this.items.get().some((c) => c.expenseIds.some((x) => change.expenseIds.includes(x)));
    const item: QueuedChange = {
      saves: [], before: null, baseVersion: null, ...change, id, chained, status: 'waiting', error: null, current: null, createdAt: new Date().toISOString(),
    };
    const outcome = new Promise<Outcome>((resolve) => this.outcomes.set(id, resolve));
    await this.update([...this.items.get(), item]); // stored before it is sent
    void this.flush();
    return outcome;
  }

  /** Sends what is waiting. A change stays in line behind a failed change to the same expense. */
  flush(): Promise<void> {
    this.running ??= this.run().finally(() => { this.running = null; });
    return this.running;
  }

  private async run(): Promise<void> {
    for (;;) {
      const blocked = new Set<string>();
      let next: QueuedChange | undefined;
      for (const c of this.items.get()) {
        if (c.status === 'failed' || c.expenseIds.some((x) => blocked.has(x))) {
          c.expenseIds.forEach((x) => blocked.add(x));
          if (c.status === 'waiting') this.settle(c, 'waiting', []);
        } else {
          next = c;
          break;
        }
      }
      if (!next) return;
      const change = next;
      try {
        const records = await this.deps.send(change);
        this.deps.onSynced(records, change);
        const version = new Map(records.map((r) => [r.id, r.version]));
        const rest = this.items.get().filter((c) => c.id !== change.id);
        const seen = new Set<string>();
        await this.update(rest.map((c) => {
          const target = c.expenseIds.find((x) => version.has(x) && !seen.has(x));
          if (!c.chained || !target) return c;
          seen.add(target);
          const v = version.get(target)!;
          const stillChained = rest.some((o) => o !== c && rest.indexOf(o) < rest.indexOf(c) && o.expenseIds.includes(target));
          return { ...c, chained: stillChained, baseVersion: c.baseVersion === null ? null : v, saves: c.saves.map((s) => (s.id === target && s.baseVersion !== null ? { ...s, baseVersion: v } : s)) };
        }));
        this.settle(change, 'synced', records);
      } catch (e) {
        const temporary = isOffline(e) || (e instanceof ApiFailure && (e.status >= 500 || e.status === 429 || e.status === 401));
        if (temporary || !(e instanceof ApiFailure)) {
          for (const c of this.items.get()) if (c.status === 'waiting') this.settle(c, 'waiting', []);
          return;
        }
        const failed: QueuedChange = {
          ...change, status: 'failed', error: { code: e.code, message: e.message }, current: (e.details as { current?: ExpenseWire } | null)?.current ?? null,
        };
        await this.update(this.items.get().map((c) => (c.id === change.id ? failed : c)));
        this.settle(failed, 'failed', []);
      }
    }
  }

  private settle(c: QueuedChange, state: Outcome['state'], records: ExpenseWire[]): void {
    this.outcomes.get(c.id)?.({ state, changeId: c.id, records, error: c.error, current: c.current });
    this.outcomes.delete(c.id);
  }

  /** Tries a failed change again. After a clash, `overVersion` says which version the user chose to replace. */
  async retry(id: string, overVersion?: number): Promise<void> {
    await this.update(this.items.get().map((c) => (c.id !== id ? c : {
      ...c, status: 'waiting', error: null, current: null,
      ...(overVersion === undefined ? {} : { baseVersion: overVersion, saves: c.saves.map((s) => (s.baseVersion === null ? s : { ...s, baseVersion: overVersion })) }),
    })));
    await this.flush();
  }

  /** Drops a change, and any later ones that were built on it. */
  async discard(id: string): Promise<void> {
    const all = this.items.get();
    const at = all.findIndex((c) => c.id === id);
    if (at < 0) return;
    const gone = new Set(all[at]!.expenseIds);
    await this.update(all.filter((c, i) => i !== at && !(i > at && c.chained && c.expenseIds.some((x) => gone.has(x)))));
    void this.flush();
  }

  clear(): Promise<void> {
    return this.update([]);
  }
}

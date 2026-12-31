import type { ExpenseWire, SaveExpense, Wire } from '@app/contract';
import { ApiFailure, isOffline } from './http';
import { alreadySaved, gives, needs, opKey, versionAfter, type Op } from './ops';
import { Store } from './store';

type Save = Wire<SaveExpense>;
export interface QueuedChange {
  id: string;
  type: 'save' | 'delete' | 'restore' | 'transfers' | 'op';
  /** Every expense this touches. */
  expenseIds: string[];
  groupIds: string[];
  saves: Save[];
  /** For everything that is not an expense. */
  op?: Op | null;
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
export type NewChange = Pick<QueuedChange, 'type' | 'expenseIds' | 'groupIds'> & Partial<Pick<QueuedChange, 'saves' | 'op' | 'before' | 'baseVersion'>>;
export interface Outcome {
  state: 'synced' | 'waiting' | 'failed';
  changeId: string;
  records: ExpenseWire[];
  error: QueuedChange['error'];
  current: ExpenseWire | null;
  /** What the server answered to a change that is not an expense. */
  answer?: unknown;
}
/** What the server made of a change. */
export interface Sent {
  records: ExpenseWire[];
  answer?: unknown;
}
interface Deps {
  load(): Promise<string | null>;
  persist(text: string): Promise<void>;
  send(change: QueuedChange): Promise<Sent>;
  /** False when the last request got no answer. Then nobody waits for the next one. */
  online(): boolean;
  /** Called before the change leaves the queue, so the screen never flickers back to the old value. */
  onSynced(sent: Sent, change: QueuedChange): void;
  newId(): string;
}

/** How long a form waits for the server before it says that the change is kept on this device. */
const PATIENCE = 8000;
/**
 * Every change goes through here in order. Online it is sent at once. Offline it waits, survives a
 * restart, and is sent again. The server ignores repeats, so sending twice is safe.
 */
export class ChangeQueue {
  readonly items = new Store<readonly QueuedChange[]>([]);
  private running: Promise<void> | null = null;
  private again = false;
  /** The change that is on its way now. */
  private sending: string | null = null;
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
      saves: [], op: null, before: null, baseVersion: null, ...change, id, chained, status: 'waiting', error: null, current: null, createdAt: new Date().toISOString(),
    };
    const outcome = new Promise<Outcome>((resolve) => this.outcomes.set(id, resolve));
    await this.update([...this.items.get(), item]); // stored before it is sent
    if (!this.deps.online()) this.settle(item, 'waiting', []);
    const late = setTimeout(() => this.settle(item, 'waiting', []), PATIENCE);
    void outcome.then(() => clearTimeout(late));
    void this.flush();
    return outcome;
  }

  /** Sends what is waiting. A change stays in line behind a failed change to the same expense. */
  flush(): Promise<void> {
    if (this.running) {
      this.again = true; // a change that arrives while the last one finishes is not left behind
      return this.running;
    }
    this.running = (async () => {
      try {
        do {
          this.again = false;
          await this.run();
        } while (this.again && this.deps.online());
      } finally {
        this.running = null;
      }
    })();
    return this.running;
  }
  isSending = (id: string): boolean => this.sending === id;

  private async run(): Promise<void> {
    for (;;) {
      const blocked = new Set<string>();
      let next: QueuedChange | undefined;
      for (const c of this.items.get()) {
        if (c.status === 'failed' || (blocked.size && [...needs(c)].some((x) => blocked.has(x)))) {
          gives(c).forEach((x) => blocked.add(x));
          if (c.status === 'waiting') this.settle(c, 'waiting', []);
        } else {
          next = c;
          break;
        }
      }
      if (!next) return;
      const change = next;
      try {
        this.sending = change.id;
        const sent = await this.deps.send(change).catch((e: unknown) => {
          const now = e instanceof ApiFailure && e.code === 'stale_version' ? (e.details as { current?: unknown } | null)?.current : undefined;
          if (change.op && alreadySaved(change.op, now)) return { records: [], answer: now } satisfies Sent;
          throw e;
        });
        const { records } = sent;
        const opVersion = change.op ? versionAfter(change.op, sent.answer) : null;
        this.deps.onSynced(sent, change);
        const version = new Map(records.map((r) => [r.id, r.version]));
        const rest = this.items.get().filter((c) => c.id !== change.id);
        const seen = new Set<string>();
        await this.update(rest.map((c) => {
          if (c.op && change.op && opVersion !== null && !c.op.isNew && c.op.version !== null && opKey(c.op) === opKey(change.op)) return { ...c, op: { ...c.op, version: opVersion } };
          const target = c.expenseIds.find((x) => version.has(x) && !seen.has(x));
          if (!c.chained || !target) return c;
          seen.add(target);
          const v = version.get(target)!;
          const stillChained = rest.some((o) => o !== c && rest.indexOf(o) < rest.indexOf(c) && o.expenseIds.includes(target));
          return { ...c, chained: stillChained, baseVersion: c.baseVersion === null ? null : v, saves: c.saves.map((s) => (s.id === target && s.baseVersion !== null ? { ...s, baseVersion: v } : s)) };
        }));
        this.settle(change, 'synced', records, sent.answer);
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
      } finally {
        this.sending = null;
      }
    }
  }

  private settle(c: QueuedChange, state: Outcome['state'], records: ExpenseWire[], answer?: unknown): void {
    this.outcomes.get(c.id)?.({ state, changeId: c.id, records, error: c.error, current: c.current, answer });
    this.outcomes.delete(c.id);
  }

  /** Tries a failed change again. After a clash, `overVersion` says which version the user chose to replace. */
  async retry(id: string, overVersion?: number): Promise<void> {
    await this.update(this.items.get().map((c) => (c.id !== id ? c : {
      ...c, status: 'waiting', error: null, current: null,
      ...(overVersion === undefined ? {} : { op: c.op ? { ...c.op, version: overVersion } : null, baseVersion: overVersion, saves: c.saves.map((s) => (s.baseVersion === null ? s : { ...s, baseVersion: overVersion })) }),
    })));
    await this.flush();
  }

  /** Drops a change, and any later ones that were built on it. */
  async discard(id: string): Promise<void> {
    const all = this.items.get();
    const at = all.findIndex((c) => c.id === id);
    if (at < 0) return;
    const gone = new Set(gives(all[at]!));
    await this.update(all.filter((c, i) => {
      if (i <= at) return i !== at;
      const built = [...needs(c)].some((x) => gone.has(x)) && (!c.expenseIds.length || c.chained || c.expenseIds.every((x) => !gone.has(`expense:${x}`)));
      if (built) gives(c).forEach((x) => gone.add(x));
      return !built;
    }));
    void this.flush();
  }

  clear(): Promise<void> {
    return this.update([]);
  }
}

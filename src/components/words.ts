import { APP_NAME, categoryById, describeChanges, type Activity, type Change, type Expense, type Group, type Member, type Role } from '@app/contract';
import { dateText } from '@app/ui';
import { t } from '@/i18n';
import { changeWords } from '@/i18n/server';
import { TYPED_RATE, wasKept, type CurrencyAmount, type Person, type Repeat } from '@app/data';
import { countedExpense, expenseNets, formatMoney, toDecimalString } from '@app/money';

/** What to say after a change that had to stay on this device. */
export const keptWords = (): string => t('You’re offline. Your change is saved on this device and will sync once you’re online.');
/** The usual words after saving, or the ones above when there was no connection. */
export const orKept = (text: string): string => (wasKept() ? keptWords() : text);
export const abs = (v: bigint) => (v < 0n ? -v : v);
export const money = (b: CurrencyAmount) => formatMoney(abs(b.amountMinor), b.currency);
export const amounts = (list: readonly CurrencyAmount[]) => list.map(money).join(' + ');
export const above = (list: readonly CurrencyAmount[]) => list.filter((b) => b.amountMinor > 0n);
export const below = (list: readonly CurrencyAmount[]) => list.filter((b) => b.amountMinor < 0n);
const join = (parts: string[]) => {
  const text = parts.filter(Boolean).join(t(', and '));
  return text.charAt(0).toUpperCase() + text.slice(1);
};
/** Your balance in one plain sentence. */
export function mySentence(list: readonly CurrencyAmount[], where = ''): string {
  if (!list.length) return where ? `${t('You’re settled up')}${where}` : t('You’re all settled up');
  const [plus, minus] = [above(list), below(list)];
  return join([plus.length ? t('you get back {amount}', { amount: amounts(plus) }) : '', minus.length ? t('you owe {amount}', { amount: amounts(minus) }) : '']) + where;
}
export function personSentence(name: string, list: readonly CurrencyAmount[]): string {
  if (!list.length) return t('You and {name} are settled up', { name });
  const [plus, minus] = [above(list), below(list)];
  return join([plus.length ? t('{name} owes you {amount}', { name, amount: amounts(plus) }) : '', minus.length ? t('you owe {name} {amount}', { name, amount: amounts(minus) }) : '']);
}
export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${t(n === 1 ? one : many)}`;

export const nameIn = (g: Group, id: string, you = t('you')): string => (id === g.myMemberId ? you : g.members.find((m) => m.id === id)?.name ?? t('Someone'));
export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
export const activeMembers = (g: Group): Member[] => g.members.filter((m) => m.active).sort((a, b) => Number(b.id === g.myMemberId) - Number(a.id === g.myMemberId) || a.name.localeCompare(b.name));
export const canWrite = (g: Group) => g.myRole !== 'read';
/** A two-person balance is named after the other person. */
export const groupTitle = (g: Group): string => (g.hidden ? g.members.find((m) => m.id !== g.myMemberId)?.name ?? g.name : g.name);

/** What an expense did to your balance, in the currency it counts in. */
export function myEffect(e: Expense, g: Group): CurrencyAmount & { involved: boolean } {
  const c = countedExpense(e, g.currency);
  const involved = c.payers.has(g.myMemberId) || c.shares.has(g.myMemberId);
  return { currency: c.currency, amountMinor: expenseNets(c).get(g.myMemberId) ?? 0n, involved };
}
/** What an entry did for you, in a few words. */
export const effectWords = (amountMinor: bigint): string => (amountMinor > 0n ? t('you get') : t('you owe'));
export function paidBy(e: Expense, g: Group): string {
  const payers = e.payers.filter((p) => p.amountMinor > 0n);
  return payers.length === 1 ? cap(nameIn(g, payers[0]!.memberId)) : plural(payers.length, 'person', 'people');
}
export const transferText = (e: Expense, g: Group): string => t('{from} paid {to}', { from: cap(nameIn(g, e.payers[0]?.memberId ?? '')), to: nameIn(g, e.shares[0]?.memberId ?? '') });

const text = (r: Record<string, unknown> | null, key: string) => (typeof r?.[key] === 'string' ? (r[key] as string) : '');
export interface ActivityWords {
  title: string;
  detail: string;
  changes: Change[];
  icon: string;
  color?: string;
}
const EVERY: Record<string, string> = { daily: 'Every day', weekly: 'Every week', monthly: 'Every month', yearly: 'Every year' };
const EVERY_N: Record<string, string> = { daily: 'Every {n} days', weekly: 'Every {n} weeks', monthly: 'Every {n} months', yearly: 'Every {n} years' };
/** "Every 2 weeks, 10 times" */
export function repeatText(r: { frequency: string; interval?: number; untilOn?: string | null; maxCount?: number | null }): string {
  const n = r.interval ?? 1;
  return [
    t((n === 1 ? EVERY : EVERY_N)[r.frequency] ?? r.frequency, { n }),
    r.maxCount ? (r.maxCount === 1 ? t('once') : t('{n} times', { n: r.maxCount })) : '',
    r.untilOn ? t('until {date}', { date: dateText(r.untilOn).toLowerCase() }) : '',
  ].filter(Boolean).join(', ');
}
export const defaultRepeat: Repeat = { frequency: 'monthly', interval: 1, untilOn: null, maxCount: null };
export const rateSource = (source: string | null): string => (source === TYPED_RATE || !source ? t('Typed by hand') : source);
export const ROLE_NAMES: Record<Role, string> = { owner: 'Admin', write: 'Can add and edit', read: 'Can only view' };
const countOf = (r: Record<string, unknown> | null) => (typeof r?.count === 'number' ? r.count : 0);
/** One activity entry in a plain sentence. */
export function activityWords(a: Activity, myUserId: string, group?: Group): ActivityWords {
  const who = a.actorUserId === myUserId ? t('You') : a.actorName;
  const where = a.groupHidden ? '' : t(' in {group}', { group: a.groupName });
  const now = a.after ?? a.before;
  const nameOf = (id: string) => (group ? nameIn(group, id, t('You')) : t('Someone'));
  const changes = a.action === 'updated' ? describeChanges(a.before, a.after, nameOf).map(changeWords) : [];
  const name = text(now, 'name');
  const title = text(now, 'title');
  const what = text(now, 'description');
  const [currency, rate, group_] = [text(a.after, 'currency'), text(a.after, 'rate'), a.groupName];
  const parts = { who, name, title, what, currency, rate, group: group_ };
  /** Finds the sentence for this action, or the last one when there is none. */
  const say = (sentences: Record<string, string>, icon: string, detail = '', color?: string, inGroup = where): ActivityWords => ({ title: `${t(sentences[a.action] ?? sentences.other!, parts)}${inGroup}`, detail, changes, icon, ...(color ? { color } : {}) });
  switch (a.entityType) {
    case 'expense': {
      const amount = text(now, 'amountMinor') && currencyOf(now) ? formatMoney(BigInt(text(now, 'amountMinor')), currencyOf(now)) : '';
      if (text(now, 'kind') === 'transfer') {
        const line = (k: 'payers' | 'shares') => nameOf((now?.[k] as { memberId: string }[] | undefined)?.[0]?.memberId ?? '');
        return say({ created: '{who} recorded a payment', updated: '{who} updated a payment', deleted: '{who} deleted a payment', restored: '{who} restored a payment', other: '{who} updated a payment' }, 'transfer', t('{from} paid {to} {amount}', { from: line('payers'), to: line('shares') === t('You') ? t('you') : line('shares'), amount }));
      }
      const c = categoryById(text(now, 'categoryId'));
      return say({ created: '{who} added “{what}”', updated: '{who} updated “{what}”', deleted: '{who} deleted “{what}”', restored: '{who} restored “{what}”', other: '{who} updated “{what}”' }, c.icon, amount, c.color);
    }
    case 'batch':
      return a.action === 'imported' ? { ...say({ other: '' }, 'upload'), title: `${t('{who} imported {count}', { who, count: plural(countOf(a.after), 'expense') })}${where}` } : { ...say({ other: '' }, 'restore'), title: `${t('{who} undid {count} that were saved together', { who, count: plural(countOf(a.before), 'entry', 'entries') })}${where}` };
    case 'category': return say({ created: '{who} added the category “{name}”', deleted: '{who} deleted the category “{name}”', other: '{who} changed the category “{name}”' }, 'tag');
    case 'comment': return say({ commented: '{who} commented on “{what}”', other: '{who} deleted a comment' }, 'comment', text(now, 'body'));
    case 'receipt': return say({ created: '{who} added a receipt', other: '{who} removed a receipt' }, 'image');
    case 'photo': return say({ created: '{who} added a group photo', updated: '{who} changed the group photo', other: '{who} removed the group photo' }, 'image');
    case 'note': return say({ created: '{who} added the note “{title}”', deleted: '{who} deleted the note “{title}”', other: '{who} edited the note “{title}”' }, 'note');
    case 'recurring': {
      if (!now) return say({ other: 'A repeating expense was paused' }, 'repeat', t('Open repeating expenses to see why.'));
      const every = text(now, 'frequency') ? repeatText({ frequency: text(now, 'frequency'), interval: typeof now.interval === 'number' ? now.interval : 1 }) : '';
      return say({ created: '{who} set up the repeating expense “{what}”', updated: '{who} changed the repeating expense “{what}”', paused: '{who} paused the repeating expense “{what}”', other: '{who} stopped the repeating expense “{what}”' }, 'repeat', every);
    }
    case 'invite': return say({ created: '{who} made an invite link', other: '{who} cancelled an invite link' }, 'link');
    case 'live_split': return say({ other: '{who} shared the bill “{title}”' }, 'qr');
    case 'friend': return say({ other: '{who} added {name} as a friend' }, 'add-person');
    case 'group': {
      const own = { created: '{who} created {group}', deleted: '{who} deleted {group}', restored: '{who} brought {group} back', converted: '{who} converted {group} to {currency}', other: '{who} changed {group}' };
      if (a.action in own) return say(own, { created: 'people', deleted: 'trash', restored: 'restore', converted: 'transfer' }[a.action as 'created'], a.action === 'created' && text(a.after, 'copiedFrom') ? t('A copy of another group') : '', undefined, '');
      if (a.action === 'published' || a.action === 'unpublished') return say({ published: '{who} made a public link', other: '{who} turned off the public link' }, 'globe', a.action === 'published' ? t('Anyone with the link can read the group.') : '');
      if (a.action === 'rate_changed') return say({ other: '{who} changed the {currency} rate to {rate}' }, 'transfer', t('Used for {count}', { count: plural(countOf(a.after), 'expense') }));
      if (a.action === 'code_changed' || a.action === 'code_removed') return say({ code_changed: '{who} made a new group ID', other: '{who} turned off the group ID' }, 'key');
      if (a.action === 'unconverted') return say({ other: '{who} went back to separate currencies' }, 'transfer');
      return say(own, 'settings', '', undefined, '');
    }
    case 'member': {
      if (a.action === 'left') return say({ other: '{who} left {group}' }, 'person', '', undefined, '');
      if (a.action === 'joined') return say({ other: name ? '{name} joined {group}' : '{who} joined {group}' }, 'person', '', undefined, '');
      const role = a.action === 'role_changed' ? t(ROLE_NAMES[text(a.after, 'role') as Role] ?? '') : '';
      return say({
        created: '{who} added {name}', removed: '{who} removed {name}', admitted: '{who} let {name} in', claimed: '{name} joined and took their place', reminded: '{who} sent {name} a reminder', account_deleted: '{who} deleted their account. Their name stays', merged: '{who} took over everything under {name}',
        updated: '{who} changed the details of {name}', role_changed: '{who} changed what {name} can do', other: '{who} made a change',
      }, a.action === 'reminded' ? 'bell' : 'person', role);
    }
    default: return say({ other: '{who} made a change' }, 'person');
  }
}
const currencyOf = (r: Record<string, unknown> | null) => text(r, 'currency');

/** The person entry behind a group member, for links to their page. */
export const personOf = (people: readonly Person[] | undefined, memberId: string): Person | undefined => people?.find((p) => p.places.some((x) => x.member.id === memberId));
/** For a group in which you owe nothing and are owed nothing. The others may not be done yet. */
export const settledWords = (g: Group): string => (g.debts.length ? t('others still owe') : t('settled up'));
/** An amount as somebody would type it: no currency, and no decimals when they are zero. */
export const amountText = (minor: bigint, currency: string): string => toDecimalString(minor, currency).replace(/\.0+$/, '');
/** The message that goes with an invite link. */
export const inviteWords = (g: Group, url: string) => (g.hidden ? t('Join me on {APP_NAME} to see what we share: {url}', { APP_NAME, url }) : t('Join “{name}” on {APP_NAME} to see our shared expenses: {url}', { name: g.name, APP_NAME, url }));

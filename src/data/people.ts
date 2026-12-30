import type { Friend, Group, Member } from '@app/contract';

export interface CurrencyAmount {
  currency: string;
  amountMinor: bigint;
}
export interface Place {
  group: Group;
  member: Member;
  /** Above zero: they owe you in this group. */
  balances: CurrencyAmount[];
}
export interface Person {
  /** Used in addresses. The server understands the same keys. */
  key: string;
  name: string;
  userId: string | null;
  friend: Friend | null;
  upiId: string | null;
  email: string | null;
  phone: string | null;
  places: Place[];
  /** Above zero: they owe you, across every shared group. */
  balances: CurrencyAmount[];
  directGroupId: string | null;
}

/** The main currency comes first, then the others by name. */
export const mainFirst = (main?: string) => (a: { currency: string }, b: { currency: string }): number =>
  Number(b.currency === main) - Number(a.currency === main) || (a.currency < b.currency ? -1 : a.currency > b.currency ? 1 : 0);
export function addUp(amounts: Iterable<CurrencyAmount>, main?: string): CurrencyAmount[] {
  const totals = new Map<string, bigint>();
  for (const a of amounts) totals.set(a.currency, (totals.get(a.currency) ?? 0n) + a.amountMinor);
  return [...totals].filter(([, v]) => v !== 0n).map(([currency, amountMinor]) => ({ currency, amountMinor })).sort(mainFirst(main));
}
export const myBalances = (g: Group): CurrencyAmount[] => g.balances.filter((b) => b.memberId === g.myMemberId).map(({ currency, amountMinor }) => ({ currency, amountMinor }));

/** What a member owes you in one group, from the group's own list of who owes whom. */
export function debtWithMe(g: Group, memberId: string): CurrencyAmount[] {
  return addUp(g.debts.flatMap((d) =>
    d.from === memberId && d.to === g.myMemberId ? [{ currency: d.currency, amountMinor: d.amountMinor }]
      : d.to === memberId && d.from === g.myMemberId ? [{ currency: d.currency, amountMinor: -d.amountMinor }] : []), g.currency);
}

export function personKey(m: Member, friends: readonly Friend[]): string {
  if (m.userId) return `u_${m.userId}`;
  const f = m.friendId ? friends.find((x) => x.id === m.friendId) : undefined;
  if (f) return f.userId ? `u_${f.userId}` : `f_${f.id}`;
  return `m_${m.id}`;
}

/** One entry for each person you share something with, however many groups you share. */
export function peopleFrom(groups: readonly Group[], friends: readonly Friend[], main?: string): Person[] {
  const people = new Map<string, Person>();
  const blank = (key: string, name: string, friend: Friend | null, userId: string | null): Person => ({
    key, name, userId, friend, upiId: friend?.upiId ?? null, email: friend?.email ?? null, phone: friend?.phone ?? null, places: [], balances: [], directGroupId: null,
  });
  for (const f of friends) {
    const key = f.userId ? `u_${f.userId}` : `f_${f.id}`;
    if (!people.has(key)) people.set(key, blank(key, f.name, f, f.userId));
  }
  for (const group of groups) {
    for (const member of group.members) {
      if (member.id === group.myMemberId) continue;
      const balances = debtWithMe(group, member.id);
      if (!member.active && !balances.length) continue;
      const key = personKey(member, friends);
      const p = people.get(key) ?? blank(key, member.name, null, member.userId);
      people.set(key, p);
      p.places.push({ group, member, balances });
      p.upiId = (member.userId ? member.upiId : null) ?? p.upiId ?? member.upiId;
      p.email ??= member.email;
      p.phone ??= member.phone;
      if (group.hidden) p.directGroupId = group.id;
    }
  }
  for (const p of people.values()) p.balances = addUp(p.places.flatMap((x) => x.balances), main);
  return [...people.values()].sort((a, b) => Number(b.balances.length > 0) - Number(a.balances.length > 0) || a.name.localeCompare(b.name));
}

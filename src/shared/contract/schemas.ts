import { isCurrency, isRate, ITEM_KINDS, SPLIT_TYPES } from '@app/money';
import { z } from 'zod';
import { isTimezone } from './schedule';

export const zId = z.uuid().transform((s) => s.toLowerCase());
/** Whole minor units: a string in JSON, a bigint in code. */
export const zMinor = z.string().regex(/^-?\d{1,18}$/).transform((s) => BigInt(s));
export const zCurrency = z.string().refine(isCurrency, 'Choose a currency from the list.');
export const zDate = z.iso.date();
export const zRate = z.string().refine(isRate, 'Enter a rate above zero, such as 83.125.');
export const zVersion = z.number().int().positive();
const zName = z.string().trim().min(1, 'Enter a name.').max(80);
const zOptionalText = (max: number) => z.string().trim().max(max).nullable().transform((s) => s || null);
export const zUpiId = z.string().trim().regex(/^[A-Za-z0-9._-]{2,256}@[A-Za-z][A-Za-z0-9.-]{1,64}$/, 'A UPI ID looks like name@bank.');

export const GROUP_TYPES = ['home', 'trip', 'couple', 'event', 'other'] as const;
export const zTimezone = z.string().max(60).refine(isTimezone, 'That time zone is not known.');
/** International form, such as +919876543210. A ten-digit number is taken as Indian. */
export const zPhone = z.string().transform((s) => s.replace(/[\s().-]/g, '')).transform((s) => (/^[6-9]\d{9}$/.test(s) ? `+91${s}` : s))
  .refine((s) => /^\+[1-9]\d{7,14}$/.test(s), 'Enter a phone number with its country code, such as +91 98765 43210.');
export const zEmail = z.string().trim().toLowerCase().pipe(z.email('Enter an email address.').max(200));
export const zPassword = z.string().min(8, 'Use at least 8 characters.').max(200);
/** A group's ID: no letters or numbers that look alike, and typed with or without its dash. */
export const JOIN_CODE_LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const JOIN_CODE_LENGTH = 8;
export const zJoinCode = z.string().transform((s) => s.toUpperCase().replace(/[\s-]/g, '')).refine((s) => s.length === JOIN_CODE_LENGTH && [...s].every((x) => JOIN_CODE_LETTERS.includes(x)), 'A group ID looks like ABCD-2345.');
export const joinCodeText = (code: string): string => `${code.slice(0, 4)}-${code.slice(4)}`;
/** `owner` is an admin. A group can have several. */
export const ROLES = ['owner', 'write', 'read'] as const;
export const EXPENSE_KINDS = ['expense', 'income', 'transfer'] as const;
export const FREQUENCIES = ['daily', 'weekly', 'monthly', 'yearly'] as const;
export const GROUP_COLORS = ['#4F46E5', '#0F766E', '#B45309', '#BE185D', '#0369A1', '#6D28D9', '#4D7C0F', '#9F1239'] as const;
export const KHATA_KINDS = ['maid', 'landlord', 'milk', 'shop', 'gym', 'office', 'other'] as const;
/** `due`: you owe this much more. `paid`: you paid it. `received`: they gave you money. */
export const KHATA_ENTRY_KINDS = ['due', 'paid', 'received'] as const;
export type KhataKind = (typeof KHATA_KINDS)[number];
export type KhataEntryKind = (typeof KHATA_ENTRY_KINDS)[number];
export type GroupType = (typeof GROUP_TYPES)[number];
export type Role = (typeof ROLES)[number];
export type Frequency = (typeof FREQUENCIES)[number];

// ---- Split details -------------------------------------------------------
export const zPayer = z.object({ memberId: zId, amountMinor: zMinor });
/** `locked`: somebody typed this amount, so it stays when the total changes. */
export const zShare = z.object({ memberId: zId, inputValue: zMinor.nullable(), amountMinor: zMinor, locked: z.boolean().default(false) });
export const zPart = z.object({ kind: z.enum(['tip', 'tax']), amountMinor: zMinor, mode: z.enum(['even', 'proportional']) });
/** `parts`: the total was worked out from what each person had. */
export const ENTRY_MODES = ['total', 'parts'] as const;
export const zItem = z.object({
  id: zId,
  name: z.string().trim().max(120),
  kind: z.enum(ITEM_KINDS),
  amountMinor: zMinor,
  members: z.array(z.object({ memberId: zId, weight: zMinor })).max(60),
});
export const zDefaultSplit = z.object({
  splitType: z.enum(['equal', 'percent', 'shares']),
  people: z.array(z.object({ memberId: zId, inputValue: zMinor })).min(1).max(60),
});

// ---- Records the server returns ------------------------------------------
export const zExpense = z.object({
  id: zId,
  groupId: zId,
  kind: z.enum(EXPENSE_KINDS),
  description: z.string(),
  categoryId: z.string().nullable(),
  amountMinor: zMinor,
  currency: z.string(),
  rate: z.string().nullable(),
  rateDate: z.string().nullable(),
  rateSource: z.string().nullable(),
  splitType: z.enum(SPLIT_TYPES),
  occurredOn: z.string(),
  notes: z.string().nullable(),
  createdBy: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
  version: z.number(),
  deletedAt: z.string().nullable(),
  recurringRuleId: z.string().nullable(),
  entryMode: z.enum(ENTRY_MODES),
  /** Entries saved together, which can be undone together. */
  batchId: z.string().nullable(),
  importKey: z.string().nullable(),
  /** False until its date arrives. Until then it does not change any balance. */
  counted: z.boolean(),
  payers: z.array(zPayer),
  shares: z.array(zShare),
  items: z.array(zItem),
  parts: z.array(zPart),
  commentCount: z.number(),
  attachmentIds: z.array(z.string()),
});
export const zMember = z.object({
  id: zId,
  groupId: zId,
  userId: z.string().nullable(),
  friendId: z.string().nullable(),
  name: z.string(),
  email: z.string().nullable(),
  phone: z.string().nullable(),
  upiId: z.string().nullable(),
  defaultWeight: z.number(),
  role: z.enum(ROLES),
  active: z.boolean(),
  remindersEnabled: z.boolean(),
  version: z.number(),
});
export const zCategory = z.object({ id: zId, key: z.string(), name: z.string(), icon: z.string(), color: z.string() });
export const zGroup = z.object({
  id: zId,
  name: z.string(),
  type: z.enum(GROUP_TYPES),
  currency: z.string(),
  color: z.string(),
  /** The attachment that is the group's picture. Null: its icon is shown. */
  photoId: zId.nullable().default(null),
  simplifyDebts: z.boolean(),
  hidden: z.boolean(),
  defaultSplit: zDefaultSplit.nullable(),
  /** When you archived it. Others in the group are not told, and it stays where it is for them. */
  archivedAt: z.string().nullable(),
  createdBy: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
  version: z.number(),
  timezone: z.string(),
  /** Someone with the public link can read this group. */
  publicLink: z.boolean(),
  /** The group's ID, with which people can ask to join. Null: turned off, or a balance between two people. */
  joinCode: z.string().nullable().default(null),
  /** People waiting to be let in. Only admins are told. */
  joinRequests: z.number().default(0),
  expenseCount: z.number(),
  categories: z.array(zCategory),
  myMemberId: zId,
  myRole: z.enum(ROLES),
  members: z.array(zMember),
  balances: z.array(z.object({ memberId: zId, currency: z.string(), amountMinor: zMinor })),
  debts: z.array(z.object({ from: zId, to: zId, currency: z.string(), amountMinor: zMinor })),
  lastExpenseOn: z.string().nullable(),
  /** The last thing that happened in it. A list loaded with the same mark is still right, so it is not loaded again. */
  changedAt: z.string().nullable().default(null),
});
export const zFriend = z.object({
  id: zId,
  name: z.string(),
  email: z.string().nullable(),
  phone: z.string().nullable(),
  upiId: z.string().nullable(),
  userId: z.string().nullable(),
  directGroupId: z.string().nullable(),
  version: z.number(),
});
export const zOverview = z.object({ groups: z.array(zGroup), friends: z.array(zFriend) });

export const zProfile = z.object({
  userId: z.string(),
  name: z.string(),
  email: z.string().nullable(),
  phone: z.string().nullable(),
  hasPassword: z.boolean(),
  /** Signs in with Google. */
  hasGoogle: z.boolean().default(false),
  createdAt: z.string(),
  defaultCurrency: z.string(),
  locale: z.string(),
  timezone: z.string(),
  upiId: z.string().nullable(),
  categoryMemory: z.record(z.string(), z.string()),
});
export const zActivity = z.object({
  id: z.string(),
  groupId: zId,
  groupName: z.string(),
  groupHidden: z.boolean(),
  actorUserId: z.string().nullable(),
  actorName: z.string(),
  action: z.string(),
  entityType: z.string(),
  entityId: z.string(),
  before: z.record(z.string(), z.unknown()).nullable(),
  after: z.record(z.string(), z.unknown()).nullable(),
  createdAt: z.string(),
  canRestore: z.boolean(),
});
export const zComment = z.object({
  id: zId, expenseId: zId, userId: z.string().nullable(), authorName: z.string(), body: z.string(), createdAt: z.string(),
});
export const zNotification = z.object({
  id: z.string(), kind: z.string(), title: z.string(), body: z.string(), groupId: z.string().nullable(),
  entityType: z.string().nullable(), entityId: z.string().nullable(), readAt: z.string().nullable(), createdAt: z.string(),
});
export const zNote = z.object({
  id: zId, groupId: zId, title: z.string(), body: z.string(), updatedByName: z.string(), updatedAt: z.string(), version: z.number(),
});
/** What one person keeps for themselves about a maid, a landlord, a gym and so on. Nobody else sees it. */
export const zKhata = z.object({
  id: zId, name: z.string(), kind: z.enum(KHATA_KINDS), phone: z.string().nullable(), note: z.string().nullable(), currency: z.string(), keepsBalance: z.boolean(),
  /** Added by itself every month, on the day of `nextDueOn`. */
  monthlyMinor: zMinor.nullable(), nextDueOn: z.string().nullable(), archivedAt: z.string().nullable(), updatedAt: z.string(), version: z.number(),
  /** Above zero you owe them. Below zero you paid ahead, or they owe you. */
  balanceMinor: zMinor,
  /** Paid this month, less what came back. */
  monthMinor: zMinor,
});
export const zKhataEntry = z.object({
  id: zId, khataId: zId, kind: z.enum(KHATA_ENTRY_KINDS), amountMinor: zMinor, occurredOn: z.string(), note: z.string().nullable(),
  /** Added by itself on a monthly date. */
  auto: z.boolean(),
  /** Part of the balance. What was noted while no balance was kept is not. */
  counted: z.boolean(), createdAt: z.string(), version: z.number(),
});
export const zRecurring = z.object({
  id: zId, groupId: zId, frequency: z.enum(FREQUENCIES), interval: z.number(), startOn: z.string(), untilOn: z.string().nullable(), maxCount: z.number().nullable(), createdCount: z.number(),
  /** Null once the schedule has ended. */
  nextOn: z.string().nullable(), timezone: z.string(),
  active: z.boolean(), pausedReason: z.string().nullable(), version: z.number(),
  description: z.string(), categoryId: z.string().nullable(), amountMinor: zMinor, currency: z.string(), splitType: z.enum(SPLIT_TYPES),
});
export const zInvite = z.object({
  id: zId, groupId: zId, memberId: z.string().nullable(), role: z.enum(ROLES), expiresAt: z.string(), revokedAt: z.string().nullable(), createdAt: z.string(),
});
export const zInvitePreview = z.object({
  groupId: zId, groupName: z.string(), groupType: z.enum(GROUP_TYPES), hidden: z.boolean(), invitedBy: z.string(), alreadyMember: z.boolean(),
  mustClaim: z.boolean(), claimable: z.array(z.object({ id: zId, name: z.string() })),
});
export const zJoinPreview = z.object({ groupId: z.string().nullable(), groupName: z.string(), groupType: z.enum(GROUP_TYPES), people: z.number(), state: z.enum(['none', 'waiting', 'declined', 'member']) });
export const zJoinRequest = z.object({ id: zId, userId: z.string(), name: z.string(), createdAt: z.string() });
export const zLiveSplit = z.object({
  id: zId, groupId: zId, title: z.string(), currency: z.string(), status: z.enum(['open', 'saved', 'closed']), expiresAt: z.string(),
  expenseId: z.string().nullable(),
  items: z.array(z.object({ id: zId, name: z.string(), kind: z.enum(ITEM_KINDS), amountMinor: zMinor, guestIds: z.array(z.string()) })),
  guests: z.array(z.object({ id: zId, name: z.string() })),
});
export const zServerConfig = z.object({
  google: z.boolean(), email: z.boolean(), rates: z.boolean(), webUrl: z.string(),
  /** Phone sign-in needs the messaging service, or the test codes used in development. */
  phone: z.boolean(),
  /** Notifications on phones need a Firebase key. */
  push: z.boolean().default(false),
  /** Settings for the CodeImplants services the app talks to directly. None of them are secret. */
  platform: z.object({
    nexusUrl: z.string().nullable(), nexusKey: z.string().nullable(),
    support: z.object({ whatsapp: z.string().nullable(), email: z.string().nullable(), phone: z.string().nullable() }),
  }),
});
/** What signing in returns. The web keeps its refresh token in a cookie that scripts cannot read, so there it is null. */
export const zSession = z.object({ accessToken: z.string(), expiresIn: z.number(), refreshToken: z.string().nullable(), isNew: z.boolean() });
export const zOtpSent = z.object({ challengeId: z.string(), resendAfter: z.string(), expiresAt: z.string(), devCode: z.string().nullable() });
export const zDevice = z.object({ id: z.string(), label: z.string(), createdAt: z.string(), lastUsedAt: z.string(), current: z.boolean() });
export const zTotals = z.array(z.object({
  currency: z.string(), groupMinor: zMinor, mineMinor: zMinor, paidMinor: zMinor, count: z.number(),
  months: z.array(z.object({ month: z.string(), groupMinor: zMinor, mineMinor: zMinor })),
  categories: z.array(z.object({ categoryId: z.string().nullable(), groupMinor: zMinor, mineMinor: zMinor })),
  // Totals that a phone saved before these existed do not have them.
  /** 1 is Monday. */
  weekdays: z.array(z.object({ weekday: z.number(), groupMinor: zMinor, mineMinor: zMinor })).default([]),
  members: z.array(z.object({ memberId: z.string(), paidMinor: zMinor, shareMinor: zMinor })).default([]),
}));
/** One person's own share of everything, in every group, over the last year. */
export const zSpending = z.array(z.object({
  currency: z.string(),
  days: z.array(z.object({ day: z.string(), mineMinor: zMinor, paidMinor: zMinor, count: z.number() })),
  categories: z.array(z.object({ month: z.string(), categoryId: z.string().nullable(), mineMinor: zMinor })),
  groups: z.array(z.object({ month: z.string(), groupId: z.string(), mineMinor: zMinor })),
}));
export const zConvertPreview = z.object({
  currency: z.string(),
  rows: z.array(z.object({ currency: z.string(), count: z.number(), totalMinor: zMinor, rate: z.string().nullable(), rateDate: z.string().nullable(), rateSource: z.string().nullable() })),
});

// ---- What the client sends -----------------------------------------------
const baseVersion = zVersion.nullable();
export const zSaveGroup = z.object({
  name: zName, type: z.enum(GROUP_TYPES), currency: zCurrency, color: z.enum(GROUP_COLORS),
  simplifyDebts: z.boolean(), defaultSplit: zDefaultSplit.nullable(), baseVersion,
  /** Sent by older versions of the app. It only changes the sender's own archive. */
  archived: z.boolean().optional(),
  /** Only read when the group is created. */
  timezone: zTimezone.optional(),
  myMemberId: zId.optional(),
  members: z.array(z.object({ id: zId, name: zName, friendId: zId.nullable(), sourceMemberId: zId.nullable().optional() })).max(59).optional(),
});
export const zSaveMember = z.object({
  name: zName, email: z.email().nullable(), phone: zOptionalText(30), upiId: zUpiId.nullable(),
  defaultWeight: z.number().int().min(0).max(1_000_000), active: z.boolean(), friendId: zId.nullable(),
  /** Copies a person you already share a group with, including their account. */
  sourceMemberId: zId.nullable().optional(), baseVersion,
  /** When someone is removed: keep every expense and payment they are in, or delete those for the whole group. */
  records: z.enum(['keep', 'delete']).optional(),
});
export const zMemberRecords = z.object({ count: z.number() });
export const zSaveExpense = z.object({
  id: zId, groupId: zId, kind: z.enum(EXPENSE_KINDS), description: z.string().trim().min(1, 'Enter a description.').max(200),
  categoryId: zId.nullable(), amountMinor: zMinor, currency: zCurrency, rate: zRate.nullable(), rateDate: zDate.nullable(), rateSource: zOptionalText(60),
  splitType: z.enum(SPLIT_TYPES), occurredOn: zDate, notes: zOptionalText(2000),
  payers: z.array(zPayer).min(1).max(60), shares: z.array(zShare).min(1).max(60), items: z.array(zItem).max(200),
  parts: z.array(zPart).max(4).default([]), entryMode: z.enum(ENTRY_MODES).default('total'), batchId: zId.nullable().default(null), importKey: z.string().max(80).nullable().default(null), baseVersion,
});
export const zSaveFriend = z.object({
  name: zName, email: z.email().nullable(), phone: zOptionalText(30), upiId: zUpiId.nullable(), baseVersion,
  /** Only read when the friend is created. */
  directGroupId: zId.optional(), currency: zCurrency.optional(),
  /** The two people in the balance that comes with a new friend. A device that is offline needs them to add expenses at once. */
  myMemberId: zId.optional(), memberId: zId.optional(),
});
export const zSaveProfile = z.object({
  name: zName, defaultCurrency: zCurrency, locale: z.string().max(20), timezone: zTimezone, upiId: zUpiId.nullable(),
});
export const zSaveNote = z.object({ groupId: zId, title: z.string().trim().min(1, 'Enter a title.').max(120), body: z.string().max(10000), baseVersion });
export const zSaveKhata = z.object({
  name: zName, kind: z.enum(KHATA_KINDS), phone: zOptionalText(40), note: zOptionalText(500), currency: zCurrency, keepsBalance: z.boolean(),
  monthlyMinor: zMinor.refine((v) => v > 0n, 'Enter an amount above zero.').nullable(), nextDueOn: zDate.nullable(), archived: z.boolean().default(false), baseVersion,
}).refine((k) => (k.monthlyMinor === null) === (k.nextDueOn === null), 'Choose when the next amount is due.');
export const zSaveKhataEntry = z.object({
  khataId: zId, kind: z.enum(KHATA_ENTRY_KINDS), amountMinor: zMinor.refine((v) => v > 0n, 'Enter an amount above zero.'), occurredOn: zDate, note: zOptionalText(200), baseVersion,
});
export const zSaveComment = z.object({ expenseId: zId, body: z.string().trim().min(1, 'Write a comment.').max(2000) });
export const zSaveRecurring = z.object({
  groupId: zId, frequency: z.enum(FREQUENCIES), interval: z.number().int().min(1).max(99).default(1), startOn: zDate, untilOn: zDate.nullable().default(null), maxCount: z.number().int().min(1).max(999).nullable().default(null),
  timezone: zTimezone, active: z.boolean(),
  template: zSaveExpense.omit({ id: true, groupId: true, baseVersion: true, occurredOn: true, batchId: true, importKey: true }), baseVersion,
});
export const zConvert = z.object({ currency: zCurrency, rates: z.record(z.string(), z.object({ rate: zRate, date: zDate, source: z.string().max(60) })), baseVersion: zVersion });
export const zSaveCategory = z.object({ name: zName.max(40), icon: z.string().regex(/^[a-z0-9-]{1,40}$/), color: z.string().regex(/^#[0-9A-Fa-f]{6}$/) });
/** Changes the rate of every expense in one currency, or only those between two dates. */
export const zBulkRate = z.object({ currency: zCurrency, rate: zRate, date: zDate, source: z.string().max(60), from: zDate.nullable().default(null), to: zDate.nullable().default(null) });
export const zClone = z.object({ id: zId, name: zName });
export const zImport = z.object({ batchId: zId, expenses: z.array(zSaveExpense).min(1).max(500) });
export const zReminder = z.object({ memberId: zId, groupId: zId, message: z.string().trim().min(1).max(1000) });
export const zSaveLiveSplit = z.object({
  groupId: zId, title: z.string().trim().min(1, 'Enter a title.').max(120), currency: zCurrency,
  items: z.array(z.object({ id: zId, name: z.string().trim().max(120), kind: z.enum(ITEM_KINDS), amountMinor: zMinor })).min(1).max(200),
});
export const zSearch = z.object({
  q: z.string().trim().max(100).optional(), groupId: zId.optional(), memberIds: z.string().max(8000).optional(), categoryId: z.string().optional(),
  kind: z.enum(EXPENSE_KINDS).optional(), currency: z.string().max(3).optional(), before: z.string().max(100).optional(),
  from: zDate.optional(), to: zDate.optional(), min: z.string().regex(/^\d{1,12}(\.\d{1,3})?$/).optional(), max: z.string().regex(/^\d{1,12}(\.\d{1,3})?$/).optional(),
});

/** Turns bigints into strings at any depth, matching what JSON carries. */
export type Wire<T> = T extends bigint ? string : T extends readonly (infer U)[] ? Wire<U>[] : T extends object ? { [K in keyof T]: Wire<T[K]> } : T;
export function toWire<T>(value: T): Wire<T> {
  if (typeof value === 'bigint') return value.toString() as Wire<T>;
  if (value instanceof Date) return value.toISOString() as Wire<T>;
  if (Array.isArray(value)) return value.map(toWire) as Wire<T>;
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, toWire(v)])) as Wire<T>;
  }
  return value as Wire<T>;
}

export type SyncState = 'synced' | 'waiting' | 'failed';
export type Synced<T> = T & { syncState: SyncState };
export type Expense = z.output<typeof zExpense>;
export type ExpenseWire = z.input<typeof zExpense>;
export type ExpenseItem = z.output<typeof zItem>;
export type Member = z.output<typeof zMember>;
export type Part = z.output<typeof zPart>;
export type GroupCategory = z.output<typeof zCategory>;
export type Session = z.output<typeof zSession>;
export type OtpSent = z.output<typeof zOtpSent>;
export type Device = z.output<typeof zDevice>;
export type SaveCategory = z.output<typeof zSaveCategory>;
export type BulkRate = z.output<typeof zBulkRate>;
export type Group = z.output<typeof zGroup>;
export type GroupWire = z.input<typeof zGroup>;
export type Friend = z.output<typeof zFriend>;
export type FriendWire = z.input<typeof zFriend>;
export type Overview = z.output<typeof zOverview>;
export type Profile = z.output<typeof zProfile>;
export type Activity = z.output<typeof zActivity>;
export type Comment = z.output<typeof zComment>;
export type AppNotification = z.output<typeof zNotification>;
export type Note = z.output<typeof zNote>;
export type Khata = z.output<typeof zKhata>;
export type KhataEntry = z.output<typeof zKhataEntry>;
export type Recurring = z.output<typeof zRecurring>;
export type Invite = z.output<typeof zInvite>;
export type JoinPreview = z.output<typeof zJoinPreview>;
export type JoinRequest = z.output<typeof zJoinRequest>;
export type InvitePreview = z.output<typeof zInvitePreview>;
export type LiveSplit = z.output<typeof zLiveSplit>;
export type ServerConfig = z.output<typeof zServerConfig>;
export type Totals = z.output<typeof zTotals>;
export type Spending = z.output<typeof zSpending>;
export type ConvertPreview = z.output<typeof zConvertPreview>;
export type DefaultSplit = z.output<typeof zDefaultSplit>;
export type SaveGroup = z.output<typeof zSaveGroup>;
export type SaveMember = z.output<typeof zSaveMember>;
export type SaveExpense = z.output<typeof zSaveExpense>;
export type SaveFriend = z.output<typeof zSaveFriend>;
export type SaveProfile = z.output<typeof zSaveProfile>;
export type SaveNote = z.output<typeof zSaveNote>;
export type SaveKhata = z.output<typeof zSaveKhata>;
export type SaveKhataEntry = z.output<typeof zSaveKhataEntry>;
export type SaveRecurring = z.output<typeof zSaveRecurring>;
export type SaveLiveSplit = z.output<typeof zSaveLiveSplit>;
export type SearchFilter = Omit<z.output<typeof zSearch>, 'q' | 'before'>;

// ---- Lists that load a page at a time -------------------------------------
/** `next` goes back as `before` to get the page after this one. */
/** `changedAt` is the group's, from just before the page was read. */
export const zExpensePage = z.object({ expenses: z.array(zExpense), next: z.string().nullable(), changedAt: z.string().nullable().optional() });
/** What a search found in all, not only on this page. Payments are left out, and money received counts as less spent. */
export const zSearchPage = zExpensePage.extend({ totals: z.array(z.object({ currency: z.string(), amountMinor: zMinor, count: z.number() })) });
export const zActivityPage = z.object({ activity: z.array(zActivity), next: z.string().nullable() });
export const zNotificationPage = z.object({ notifications: z.array(zNotification), unread: z.number(), next: z.string().nullable() });
/** The expenses behind one balance, newest first, each with the balance after it. */
export const zExplain = z.object({
  lines: z.array(z.object({
    expenseId: zId, description: z.string(), kind: z.enum(EXPENSE_KINDS), categoryId: z.string().nullable(), occurredOn: z.string(),
    currency: z.string(), amountMinor: zMinor, paidMinor: zMinor, shareMinor: zMinor, effectMinor: zMinor, runningMinor: zMinor,
  })),
  next: z.string().nullable(),
});
export type ExpensePage = z.output<typeof zExpensePage>;
export type ExpensePageWire = z.input<typeof zExpensePage>;
export type SearchPage = z.output<typeof zSearchPage>;
export type ActivityPage = z.output<typeof zActivityPage>;
export type NotificationPage = z.output<typeof zNotificationPage>;
export type Explain = z.output<typeof zExplain>;

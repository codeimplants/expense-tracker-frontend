import type { Change } from '@app/contract';
import { t } from './index';

/**
 * Texts that do not come from a screen: what the server answers, its notifications, and the rules it shares with the app.
 * They arrive in English, already filled in, so the sentence is looked up here to say it in the chosen language. `{name}`
 * stands for the part that was filled in, and a `{message}` is itself one of these.
 */
export const SERVER: readonly string[] = [
  // Any request
  'Something went wrong. Try again.', 'Something went wrong on our side. Your data was not changed.', 'Check the form and try again.', 'Bad request.', 'Not found.', 'This site may not use the API.',
  'You’re offline. Check your connection and try again.', 'Too many tries. Wait a minute and try again.', 'Too many tries. Wait {n} seconds and try again.', 'Too many tries. Wait {n} minutes and try again.',
  'Someone else changed this after you opened it.', 'That ID is already in use.', 'An item ID is already in use.', 'The IDs do not match.', 'Only an admin of this group can do that.', 'You can view this group but not change it.',
  ...['group', 'expense', 'person', 'friend', 'photo', 'comment', 'note', 'invite', 'bill', 'repeating expense', 'user', 'khata', 'entry'].map((x) => `That ${x} was not found, or you do not have access.`),
  'That was not found, or you do not have access.', 'Your account was not found, or you do not have access.', 'Anything to undo was not found, or you do not have access.', 'That person was not found.',
  // Signing in
  'Sign in again', 'Sign in to continue.', 'Enter a name.', 'Enter your name.', 'Enter the code from the message.', 'Enter the code sent to your phone.', 'Google sign-in took too long. Try again.', 'Google sign-in did not finish. Try again.',
  'Google has not confirmed that email address, so it cannot be used here.', 'That is already your number.', 'That number is used by another account.', 'This number is how you sign in. You can change it, but not remove it.', 'This account has no phone number.',
  'That code is not right.', 'That code is not right. You have {n} try left.', 'That code is not right. You have {n} tries left.', 'That code has expired. Ask for a new one.', 'That code was already used. Ask for a new one.', 'Too many wrong codes. Ask for a new one.', 'A newer code was sent. Use that one.',
  'Signing in with a phone number is not set up on this server.', 'Too many codes were sent to this number. Wait an hour and try again.', 'Wait {n} seconds before asking for another code.', 'No more codes can be sent to this number today. Try again tomorrow, or sign in with your email.',
  'A code cannot be sent to that number. Check it and try again.', 'Codes cannot be sent right now. Try again in a few minutes, or sign in with your email.', 'That email already has an account. Sign in instead.', 'The email or password is not right.',
  'This link has expired or was already used. Ask for a new one.', 'Your current password is not right.', 'Enter an email address to sign in with.', 'That email is used by another account.', 'That password is not right.', 'Confirm that this is you to continue.',
  // Groups and people
  'The group needs your member ID.', 'Some expenses use a rate for the current currency. Use “Convert currency” to change it.', 'This balance is between you and a friend, so there is no group to delete.', 'This balance is between two people, so there is no group to copy.',
  'This balance is between two people. Create a group to add more.', 'A group can have up to {n} people.', '{name} is already in this group.', '{name} has an account, so only they can change their name.', 'This balance is between two people, so nobody can be removed.',
  'Use “Leave group” to remove yourself.', '{name} is an admin. Take that away first, then remove them.', '{name} still has a balance in this group. Settle up first.', 'You share this balance equally, so there are no roles.', '{name} needs an account before they can be an admin.',
  '{name} started this group, so only they can change this.', 'Make someone else an admin first.', 'This balance is between you and a friend, so there is no group to leave.', 'You still have a balance in this group. Settle up, then leave.', 'A group can have up to 40 categories of its own.',
  'A balance between two people cannot be made public.', 'Enter a rate for {currency}.', 'This person already has an account.', 'This invite has expired or was cancelled. Ask for a new link.', 'No group has this ID. Check it with the person who gave it to you.',
  'An admin said no to your request. You can ask again tomorrow.', 'This request was already answered or taken back.', 'This balance is between two people, so nobody else can join.', 'Someone has already joined as that person.',
  'You were in this group before as {name}. Join without choosing a name to get your place back.', '{name} has not joined yet.', '{name} does not owe you anything here.',
  '{name} joined with their own account, so they cannot be you.', 'That is already you.', 'This balance is between two people, so they cannot be the same person.',
  // Expenses, bills and photos
  'Only payments can be recorded here.', 'Every imported row needs a key.', 'That is the group’s own currency, so it has no rate.', 'That category is not in this group.', 'This expense was deleted. Restore it before editing.', 'This row was imported before.', 'Every row must be a new expense in this group.',
  'This row was imported again, so the older copy stays deleted.', 'Only the person who saved these together can undo them.', 'Add at least one item.', 'That bill was already shared.', 'This bill is finished.', 'This link does not work any more. Ask for a new one.', 'This bill is finished and has been saved.',
  'This link has expired. Ask for a new one.', 'This bill already has 50 people.', 'Enter your name again to choose items.', 'That photo is over 8 MB. Choose a smaller one.', 'Choose a photo to upload.', 'Choose a JPEG, PNG or WebP photo.', 'Photos are not available right now. Try again in a moment.',
  'The end date is before the first date.', 'This group has too many expenses for one file.', 'Nobody in this group has an account.', 'Nobody in this group can add expenses.',
  'That expense is not on this device. Open it again and try once more.', 'That photo could not be loaded.', 'That photo is no longer on this device. Add it again from the expense.', 'That photo is no longer on this device. Choose it again.',
  // Rules the app and the server share
  'Enter an amount above zero.', 'The same person is listed twice as a payer.', 'An amount paid cannot be negative.', 'A payment goes from one person to one other person.', 'This expense is already in the group’s currency, so it has no rate.', 'The shares do not match the way this expense is split.',
  'A payment has no tip or tax.', 'Someone in this expense is not in the group.', '{name} is no longer in the group.', 'The default split includes someone who is not in the group.', 'The percentages must add up to exactly 100.', 'At least one share must be more than zero.', 'Payments cannot repeat.',
  'Choose a currency from the list.', 'Enter a rate above zero, such as 83.125.', 'A UPI ID looks like name@bank.', 'That time zone is not known.', 'Enter a phone number with its country code, such as +91 98765 43210.', 'Enter an email address.', 'Use at least 8 characters.', 'A group ID looks like ABCD-2345.',
  'Choose when the next amount is due.', 'Choose a date in the last 5 years.',
  'Enter a description.', 'Enter a title.', 'Write a comment.', 'Choose at least one person.', 'The amount cannot be negative.', 'The same person appears twice.', 'A share cannot be negative.', 'Enter a rate to convert {from} to {to}.', 'The rate must be above zero.', 'Enter a number.', '{currency} has no decimal places.',
  '{currency} has only {n} decimal places.', 'That amount is too large.', 'The amounts paid must add up to the total.', 'The shares must add up to the total.', 'Add tip and tax as items on an itemized bill.', 'Tip and tax cannot be negative.', 'Tip and tax are more than the total.', 'The amounts must add up to the total.',
  'The adjustments are more than the total.', 'That adjustment would make someone’s share negative.', 'An item cannot be negative.', 'The items must add up to the total.', 'Choose who had each item.', 'The discount is more than the items.',
  // Reading a file to import
  'No people were found in this file.', 'The date is not in the form YYYY-MM-DD.', 'No table with dates and amounts was found in this file.', 'This file has too many rows. Split it into smaller files.',
  'Choose which columns have the date and the amount.', 'The date could not be read.', 'This row does not say who paid.', 'This row does not say who shares the cost.', 'What people paid does not add up to the cost.', 'The people’s shares do not add up to the cost.', 'The currency “{currency}” is not known.', 'An amount could not be read.',
  'The cost is not above zero.', 'The people’s amounts do not add up to zero.', 'Nobody owes anything in this row, so it does not change a balance.', 'The people’s amounts are more than the cost.',
  // Notifications. The longer of two sentences that begin alike comes first.
  '{what} was added again', '{name} commented on {what}', 'You’re an admin now', '{name} made you an admin of {group}.', '{name} joined', 'You now share one balance, and both of you can add expenses.', 'They are now in {group}.',
  '{name} wants to join', 'Let them into {group}, or say no.', 'You’re in {group}', '{name} let you in.', 'Not let into {group}', 'An admin said no to your request to join.', '{name} shared more with you', 'You can now see one more balance you share.',
  'You can now see {n} more balances you share.', 'Reminder from {name}', 'In {group}. You can turn these reminders off in the group’s settings.', 'A repeating expense was paused', '“{what}”: {message}', '{name} recorded a payment',
  '{name}: {amount} is due', 'Added to your khata for this month.',
  '{name} changed a payment', '{name} deleted a payment', '{name} added {what}', '{name} changed {what}', '{name} deleted {what}', 'You owe {amount} in {group}.', 'You owe {amount}', 'You get back {amount} in {group}.', 'You get back {amount}.',
  'You paid {name} {amount}.', '{name} paid you {amount}.', 'You are not part of it any more.', 'Your balance is up to date.', 'In {group}.',
];

const exact = new Set(SERVER);
let patterns: { text: string; keys: string[]; like: RegExp }[] | null = null;
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function patternsOf() {
  return (patterns ??= SERVER.filter((s) => s.includes('{')).map((text) => {
    const keys = [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]!);
    // A count is a number, so a sentence about counts never swallows another one.
    const like = text.split(/(\{\w+\})/).map((p) => (p === '{n}' ? '(\\d+)' : /^\{\w+\}$/.test(p) ? '(.+?)' : escape(p))).join('');
    return { text, keys, like: new RegExp(`^${like}$`, 's') };
  }));
}
/** A message from the server in the chosen language, or as it came when it is not a known one. */
export function fromServer(message: string): string {
  if (exact.has(message)) return t(message);
  for (const p of patternsOf()) {
    const m = p.like.exec(message);
    if (m) return t(p.text, Object.fromEntries(p.keys.map((k, i) => [k, k === 'message' ? fromServer(m[i + 1]!) : m[i + 1]!])));
  }
  return message;
}

/** The names and values in the list of what an edit changed. What people typed themselves is left alone. */
export const CHANGE_LABELS = ['Description', 'Amount', 'Date', 'Category', 'Paid by', 'Split', 'Shares', 'Rate', 'Tip and tax', 'Notes', 'Name', 'Type', 'Currency', 'Title', 'Text', 'Email', 'Phone', 'UPI ID', 'Simplify debts', 'Archived', 'Default split'] as const;
export const CHANGE_VALUES = ['none', 'on', 'off', 'yes', 'no', 'equal', 'saved split'] as const;
const typed = new Set(['Description', 'Notes', 'Name', 'Title', 'Text']);
export function changeWords(c: Change): Change {
  const say = (v: string): string => {
    if (v === 'none') return t('none');
    if (typed.has(c.label)) return v;
    if (c.label === 'Tip and tax') return v.replace(/\bTip /g, `${t('Tip')} `).replace(/\bTax /g, `${t('Tax')} `).replace(/ shared evenly/g, t(' shared evenly'));
    return t(c.label === 'Type' ? v.charAt(0).toUpperCase() + v.slice(1) : v);
  };
  return { label: t(c.label), before: say(c.before), after: say(c.after) };
}

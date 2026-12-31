import { decimalsOf, getCurrency, isCurrency } from '@app/money';
import { hashText } from './ids';
import { parseCsv, parseSplitwise, type ImportRow, type ParsedImport } from './import';
import { RuleError } from './rules';

/*
 * Reads a table that any other app exported. The columns are guessed from their names and from what is in them, and
 * the person importing can correct every guess. A row says who paid and who shares in one of three ways: names in a
 * cell, one column for each person with their share, or one column for each person with how much their balance changed.
 */
export type Table = string[][];
export type DateOrder = 'dmy' | 'mdy';
/** One column for each person. `share`: what each one's part costs. `net`: how the row changed what they are owed. */
export interface PeopleColumns { meaning: 'share' | 'net'; columns: { at: number; name: string }[] }
export interface ImportPlan {
  date: number | null;
  dateOrder: DateOrder;
  description: number | null;
  amount: number | null;
  /** Null: everything is in the group's currency. */
  currency: number | null;
  category: number | null;
  /** Says whether a row is an expense, an income or a payment between two people. */
  type: number | null;
  /** Null: the person importing paid for everything. */
  paidBy: number | null;
  /** Who “everyone” is, for a row that does not name who shares it. Left out: the group, unless the file names somebody who is not in it. */
  everyone?: 'group' | 'file';
  /** Names of the people who share a row. Null, without columns for people: everyone does, equally. */
  sharedBy: number | null;
  /** Amounts that belong to those names, in the same order. */
  sharedAmounts: number | null;
  people: PeopleColumns | null;
}
export interface TableFile {
  /** What each column is called. */
  header: string[];
  /** Each row with its line in the file. */
  rows: { line: number; cells: string[]; afterGap: boolean }[];
}
export interface ImportGuess { file: TableFile; plan: ImportPlan; groups: PeopleColumns[]; /** The dates could be read both ways. */ datesUnsure: boolean }

const MAX_ROWS = 20_000;

// ---- Text to a table ---------------------------------------------------------
/** Apps separate cells with commas, semicolons, tabs or bars. The one that gives the most even rows is right. */
export function parseTable(text: string): Table {
  const start = text.slice(0, 20_000);
  let best = { mark: ',', score: 0 };
  for (const mark of [',', ';', '\t', '|']) {
    const widths = parseCsv(start, mark).slice(0, 40).map((r) => r.length).filter((n) => n > 1);
    const common = Math.max(0, ...widths.map((n) => widths.filter((x) => x === n).length * Math.min(n, 12)));
    if (common > best.score) best = { mark, score: common };
  }
  return parseCsv(text, best.mark);
}

// ---- Reading one cell ---------------------------------------------------------
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const day = (y: number, m: number, d: number): string | null => {
  const year = y < 100 ? 2000 + y : y;
  const at = new Date(Date.UTC(year, m - 1, d));
  return year >= 1970 && year < 2200 && at.getUTCMonth() === m - 1 && at.getUTCDate() === d ? at.toISOString().slice(0, 10) : null;
};
const NUMERIC_DATE = /^(\d{1,2})[-/. ](\d{1,2})[-/. ](\d{4}|\d{2})(?!\d)/;
/** Reads the ways apps write a date. A time after it is left out. */
export function readDate(text: string, order: DateOrder): string | null {
  const s = text.trim().replace(/^(?:mon|tue|wed|thu|fri|sat|sun)[a-z]*[,.]?\s+/i, '');
  let m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?!\d)/.exec(s) ?? /^(\d{4})(\d{2})(\d{2})(?!\d)/.exec(s);
  if (m) return day(+m[1]!, +m[2]!, +m[3]!);
  m = NUMERIC_DATE.exec(s);
  if (m) return order === 'mdy' ? day(+m[3]!, +m[1]!, +m[2]!) : day(+m[3]!, +m[2]!, +m[1]!);
  m = /^(\d{1,2})(?:st|nd|rd|th)?[-\s.]+([a-z]{3,})[-\s.,]+(\d{4}|\d{2})(?!\d)/i.exec(s);
  if (m) return day(+m[3]!, MONTHS.indexOf(m[2]!.slice(0, 3).toLowerCase()) + 1, +m[1]!);
  m = /^([a-z]{3,})[-\s.]+(\d{1,2})(?:st|nd|rd|th)?[-\s.,]+(\d{4}|\d{2})(?!\d)/i.exec(s);
  if (m) return day(+m[3]!, MONTHS.indexOf(m[1]!.slice(0, 3).toLowerCase()) + 1, +m[2]!);
  return null;
}
const SYMBOLS: [RegExp, string][] = [[/₹|\brs\.?(?=\s|\d|$)/i, 'INR'], [/€/, 'EUR'], [/£/, 'GBP']];
/** A currency named inside a cell or a heading, such as "€12" or "Amount (USD)". */
export function currencyIn(text: string): string | null {
  const code = [...text.matchAll(/(?<![A-Za-z])[A-Z]{3}(?![A-Za-z])/g)].map((m) => m[0]).find(isCurrency);
  return code ?? SYMBOLS.find(([s]) => s.test(text))?.[1] ?? null;
}
/** The amount as plain digits with a point, such as "-1200.5". Null: there is no number in it. */
export function readNumber(text: string, decimalComma = false): string | null {
  let s = text.trim();
  if (/^-?\d+(?:\.\d+)?e[-+]?\d+$/i.test(s)) s = Number(s).toFixed(6);
  // Two numbers in one cell are not one amount.
  if (/\d\s*[^\d.,\s'’]+\s*\d/.test(s)) return null;
  const below = /^\(.*\)$/.test(s) || /^[^\d]*[-−–]/.test(s) || /\d\s*-$/.test(s);
  s = s.replace(/\brs\.?/gi, '').replace(/[^\d.,]/g, '').replace(/^[.,]+(?=\d*[.,])|[.,]+$/g, '');
  if (!/\d/.test(s)) return null;
  const [point, comma] = [s.lastIndexOf('.'), s.lastIndexOf(',')];
  if (point >= 0 && comma >= 0) s = comma > point ? s.replaceAll('.', '').replace(',', '.') : s.replaceAll(',', '');
  else if (comma >= 0) s = (decimalComma || /^\d*,\d{1,2}$/.test(s)) && s.indexOf(',') === comma ? s.replace(',', '.') : s.replaceAll(',', '');
  else if (point >= 0 && (s.indexOf('.') !== point || (decimalComma && /\.\d{3}$/.test(s)))) s = s.replaceAll('.', '');
  return /^\d*(?:\.\d*)?$/.test(s) ? `${below ? '-' : ''}${s}` : null;
}
/** To the smallest unit of the currency. Spreadsheets carry long fractions, so those are rounded. */
function toMinor(text: string | undefined, currency: string, comma: boolean): bigint | null {
  const n = readNumber(text ?? '', comma);
  if (n === null) return null;
  const [whole = '', fraction = ''] = n.replace('-', '').split('.');
  if (whole.length > 13) return null;
  const decimals = decimalsOf(currency);
  const digits = BigInt((whole || '0') + fraction.padEnd(decimals + 1, '0').slice(0, decimals + 1));
  const v = (digits + 5n) / 10n;
  return n.startsWith('-') ? -v : v;
}
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
/** "Asha 10.00; Ben 20" and "Asha, Ben": names, with an amount when there is one. */
export function readNames(text: string): { name: string; amount: string | null }[] {
  const mark = [';', '\n', '|'].find((m) => text.includes(m)) ?? /,(?!\d)|\s[&+]\s|\s(?:and|und|et|y)\s/;
  const parts = text.split(mark).map((x) => x.trim()).filter(Boolean);
  const read = parts.map((x) => {
    const m = /^(.*?[^\d\s:(=-])\s*[:(=-]?\s*([^\w\s)]{0,3}\d[\d.,]*)\)?$/.exec(x);
    return m && /[\s:(=]/.test(x.slice(m[1]!.length, m[1]!.length + 1)) ? { name: m[1]!.trim(), amount: m[2]! } : { name: x, amount: null };
  });
  // "Flat 402" is a name. A number is an amount when everyone has one, or when it is written like money.
  const money = parts.length > 1 ? read.every((x) => x.amount !== null) : /[.,]\d{1,2}\)?$|[(:=₹$€£]/.test(text);
  return money ? read : parts.map((name) => ({ name, amount: null }));
}

// ---- Guessing the columns -------------------------------------------------------
type Role = 'date' | 'description' | 'amount' | 'currency' | 'category' | 'type' | 'paidBy' | 'sharedBy' | 'sharedAmounts';
/** Most telling first. Matched against the heading in lower case, without what is in brackets. */
const NAMES: Record<Role, RegExp[]> = {
  date: [/^date$/, /^(?:transaction|expense|spent|payment|bill) ?date\b/, /^date\b/, /^(?:datum|fecha|data|when|day|दिनांक|तारीख|તારીખ)$/, /\bdate$/, /^(?:created|time|timestamp)\b/],
  description: [/^(?:description|title|purpose|expense|expense name|what|what for|for what|subject|particulars|narration|item)$/, /^(?:titel|zweck|beschreibung|concepto|descripci[oó]n|libell[eé]|titre|description\b.*|name|details|merchant|payee|remarks?)$/, /^(?:notes?|memo|comments?)$/],
  amount: [/^(?:amount|cost|total|total amount|price|sum|value|expense amount)$/, /^(?:betrag|importe|monto|montant|importo|valor|रक्कम|राशि|રકમ)$/, /^(?:amount|cost|total|price)\b(?!.*(?:convert|exchange|split|each|owed|share|paid by))/, /^(?:debit|withdrawal|spent)\b/],
  currency: [/^currency(?: code)?$/, /^(?:w[aä]hrung|moneda|devise|valuta)$/, /^(?:original )?currency\b/],
  category: [/^(?:category|categories|kategorie|categor[ií]a|cat[eé]gorie|categoria)$/, /^(?:category|tag|label)s?\b/],
  type: [/^(?:type|transaction type|expense type|kind|typ|tipo)$/, /^(?:is )?(?:transfer|payment|reimbursement|settlement)\??$/],
  paidBy: [/^(?:paid by|who paid|payer|payers|paid from|payed by|payor)$/, /^(?:bezahlt von|gezahlt von|pagado por|pay[eé] par|pagato da|pago por)$/, /^(?:who|by|from|spent by|added by|created by|person|member|user)$/],
  sharedBy: [/^(?:for whom|split between|split with|split among|shared (?:with|between|by|among)|participants?|involved|owed by|paid for|people|members)$/, /^(?:f[uü]r wen|f[uü]r|para|para qui[eé]n|pour|pour qui|per chi|beneficiar\w*)$/, /^(?:for|to|with|who shares)$/],
  sharedAmounts: [/^(?:split amounts?|share amounts?|amounts? owed|shares?|splits?|owed amounts?)$/],
};
const plainName = (h: string) => h.toLowerCase().replace(/\(.*?\)|\[.*?\]/g, '').replace(/[_:*]+/g, ' ').replace(/\s+/g, ' ').trim();
const wordsIn = (row: readonly string[]) => new Set(row.flatMap((h) => (Object.keys(NAMES) as Role[]).filter((r) => NAMES[r].some((n) => n.test(plainName(h)))).slice(0, 1))).size;
const isAmount = (s: string) => /\d/.test(s) && readNumber(s) !== null && !/[a-z]{4,}/i.test(s) && !readDate(s, 'dmy') && !readDate(s, 'mdy');
const isDay = (s: string) => readDate(s, 'dmy') !== null || readDate(s, 'mdy') !== null;

/** The heading is the first row that names several things. Some files put a title and other lines above it. */
export function tableFile(table: Table): TableFile {
  const filled = (r: readonly string[]) => r.filter((c) => c.trim()).length;
  const top = table.slice(0, 40);
  const words = top.map(wordsIn);
  const most = Math.max(0, ...words);
  let at = most >= 2 ? words.indexOf(most) : -1;
  if (at < 0) {
    // No known word. The row above the first one with a date and an amount is the heading, if it is not data itself.
    const first = top.findIndex((r) => r.some(isDay) && r.some(isAmount));
    if (first < 0) throw new RuleError('No table with dates and amounts was found in this file.');
    at = first > 0 && filled(table[first - 1]!) >= 2 && !table[first - 1]!.some(isDay) ? first - 1 : first - 1.5;
  }
  const none = !Number.isInteger(at);
  const start = none ? at + 1.5 : at + 1;
  const width = Math.max(...table.slice(none ? start : at).map((r) => r.length), 0);
  const header = Array.from({ length: width }, (_, i) => (none ? '' : table[at]![i]?.trim() ?? '') || `Column ${i + 1}`);
  const rows: TableFile['rows'] = [];
  let gap = false;
  table.slice(start).forEach((cells, i) => {
    if (!filled(cells)) { gap = rows.length > 0; return; }
    rows.push({ line: start + i + 1, cells: cells.map((c) => c.trim()), afterGap: gap });
  });
  if (!rows.length) throw new RuleError('No table with dates and amounts was found in this file.');
  if (rows.length > MAX_ROWS) throw new RuleError('This file has too many rows. Split it into smaller files.');
  return { header, rows };
}

const near = (a: bigint, b: bigint, by: bigint) => (a > b ? a - b : b - a) <= by;
const commaIn = (values: readonly string[]) => values.some((v) => /\d,\d{1,2}\D*$/.test(v)) && !values.some((v) => /\d\.\d{1,2}\D*$/.test(v));
/** The word before or after a name that all columns of one kind share: "Impacted to Asha", "Asha (share)". */
function affix(h: string): [kind: string, name: string] {
  const after = /^(.+?)\s*[([](.+)[)\]]$/.exec(h) ?? /^(.+?)\s*(?:'s|’s)\s+(share|part|amount|balance)$/i.exec(h);
  if (after) return [`after:${after[2]!.toLowerCase()}`, after[1]!.trim()];
  const before = /^(impacted to|paid for|share of|share for|owed by|for|part of|split)[\s:]+(.+)$/i.exec(h);
  return before ? [`before:${before[1]!.toLowerCase()}`, before[2]!.trim()] : ['', h];
}
function peopleColumns(file: TableFile, amount: number | null, taken: ReadonlySet<number>): PeopleColumns[] {
  const kinds = new Map<string, { at: number; name: string }[]>();
  const rows = file.rows.filter((r) => !r.afterGap || r.cells.some(isDay));
  file.header.forEach((h, at) => {
    if (taken.has(at) || /^column \d+$/i.test(h) || /^(?:rate|exchange rate|status|balance|id|no\.?|#|receipt|tip and tax|counts (?:as|in)|rate (?:date|source)|amount\b.*|converted\b.*|total\b.*)$/i.test(h.trim())) return;
    const values = rows.map((r) => r.cells[at] ?? '').filter((v) => v && v !== '-');
    if (!values.length || values.some((v) => !isAmount(v))) return;
    const [kind, name] = affix(h);
    kinds.set(kind, [...(kinds.get(kind) ?? []), { at, name }]);
  });
  const found: PeopleColumns[] = [];
  for (const columns of kinds.values()) {
    if (columns.length < 2) continue;
    const comma = commaIn(rows.flatMap((r) => columns.map((c) => r.cells[c.at] ?? '')));
    let [net, share, all] = [0, 0, 0];
    for (const r of rows) {
      const v = columns.map((c) => toMinor(r.cells[c.at], 'INR', comma) ?? 0n);
      if (v.every((x) => x === 0n)) continue;
      all += 1;
      const sum = v.reduce((a, b) => a + b, 0n);
      const cost = amount === null ? null : toMinor(r.cells[amount], 'INR', comma);
      const slack = BigInt(columns.length);
      if (near(sum, 0n, slack) && v.some((x) => x < 0n)) net += 1;
      else if (cost !== null && near(sum < 0n ? -sum : sum, cost < 0n ? -cost : cost, slack)) share += 1;
    }
    const meaning = net > share ? 'net' : 'share';
    if (all && Math.max(net, share) * 10 >= all * 6) found.push({ meaning, columns });
  }
  return found.sort((a) => (a.meaning === 'share' ? -1 : 1));
}

export function guessImport(table: Table, groupCurrency = 'INR'): ImportGuess {
  const file = tableFile(table);
  const names = file.header.map(plainName);
  const values = (i: number) => file.rows.slice(0, 200).filter((r) => !r.afterGap).map((r) => r.cells[i] ?? '').filter(Boolean);
  const share = (i: number, ok: (v: string) => boolean) => { const v = values(i); return v.length ? v.filter(ok).length / v.length : 0; };
  const taken = new Set<number>();
  const take = (role: Role, fits: (i: number) => boolean = () => true): number | null => {
    for (const n of NAMES[role]) {
      const i = names.findIndex((h, k) => !taken.has(k) && n.test(h) && fits(k));
      if (i >= 0) { taken.add(i); return i; }
    }
    return null;
  };
  const best = (ok: (v: string) => boolean, least = 0.8): number | null => {
    const i = names.map((_, k) => (taken.has(k) ? 0 : share(k, ok))).reduce((a, v, k, all) => (v >= least && v > (all[a] ?? 0) ? k : a), -1);
    if (i < 0) return null;
    taken.add(i);
    return i;
  };
  const wordy = (i: number) => share(i, (v) => !isAmount(v) && !isDay(v)) > 0.5;
  const date = take('date', (i) => share(i, isDay) > 0.5) ?? best(isDay);
  const amount = take('amount', (i) => share(i, isAmount) > 0.5) ?? best(isAmount);
  const currency = take('currency', (i) => share(i, (v) => v.includes('$') || currencyIn(v.toUpperCase()) !== null) > 0.5);
  const category = take('category', wordy);
  const type = take('type', wordy);
  const paidBy = take('paidBy', wordy);
  const sharedBy = take('sharedBy', wordy);
  const sharedAmounts = sharedBy === null ? null : take('sharedAmounts');
  const description = take('description', wordy) ?? best((v) => !isAmount(v) && !isDay(v) && v.length > 2);
  const groups = peopleColumns(file, amount, taken);
  const numeric = date === null ? [] : values(date).flatMap((v) => { const m = NUMERIC_DATE.exec(v); return m ? [[+m[1]!, +m[2]!]] : []; });
  const [dayFirst, monthFirst] = [numeric.some(([a]) => a! > 12), numeric.some(([, b]) => b! > 12)];
  return {
    file, groups, datesUnsure: numeric.length > 0 && dayFirst === monthFirst,
    plan: {
      date, dateOrder: monthFirst && !dayFirst ? 'mdy' : dayFirst ? 'dmy' : groupCurrency === 'USD' ? 'mdy' : 'dmy', description, amount, currency, category, type,
      paidBy, sharedBy, sharedAmounts, people: sharedBy === null ? groups.find((g) => paidBy === null || g.meaning === 'share') ?? groups[0] ?? null : null,
    },
  };
}

// ---- Rows to expenses -------------------------------------------------------------
const TRANSFER = /\b(?:transfer|payment|settle\w*|settlement|repay\w*|paid back|reimburse\w*|überweisung|remboursement)\b/i;
const INCOME = /\b(?:income|refund|deposit|salary|einnahme|ingreso|revenu)\b/i;
export interface ImportOptions { currency: string; me: string; members: readonly string[] }

export function readImport({ file, plan }: Pick<ImportGuess, 'file' | 'plan'>, { currency: own, me, members }: ImportOptions): ParsedImport {
  if (plan.date === null || plan.amount === null) throw new RuleError('Choose which columns have the date and the amount.');
  const at = (cells: readonly string[], i: number | null) => (i === null ? '' : cells[i] ?? '');
  const money = [plan.amount, plan.sharedAmounts, ...(plan.people?.columns.map((c) => c.at) ?? [])];
  const comma = commaIn(file.rows.flatMap((r) => money.map((i) => at(r.cells, i)).filter(Boolean)));
  const amounts = file.rows.filter((r) => readDate(at(r.cells, plan.date), plan.dateOrder)).map((r) => readNumber(at(r.cells, plan.amount), comma)).filter((n) => n !== null && /[1-9]/.test(n));
  // Apps for one person's money write what was spent below zero.
  const flip = amounts.filter((n) => n!.startsWith('-')).length * 2 > amounts.length;
  // Many currencies use this sign. In a group that has one of them, that is the one.
  const dollars = (text: string) => (text.includes('$') ? (getCurrency(own).symbol.includes('$') ? own : 'USD') : null);
  const headed = currencyIn(file.header[plan.amount] ?? '');

  const people: string[] = [];
  const person = (name: string) => {
    const wanted = /^(?:me|you|i|myself|ich|yo|moi)$/i.test(name.trim()) ? me : name.trim();
    const i = people.findIndex((p) => same(p, wanted));
    return i >= 0 ? i : people.push(wanted) - 1;
  };
  plan.people?.columns.forEach((c) => person(c.name));
  if (plan.paidBy === null && plan.people?.meaning !== 'net') person(me);
  if (plan.paidBy !== null) for (const r of file.rows) if (readDate(at(r.cells, plan.date), plan.dateOrder)) readNames(at(r.cells, plan.paidBy)).forEach((n) => person(n.name));
  let everyone: ParsedImport['everyone'];
  const dated = file.rows.filter((r) => readDate(at(r.cells, plan.date), plan.dateOrder));
  if (plan.people === null && dated.some((r) => !readNames(at(r.cells, plan.sharedBy)).length)) {
    for (const r of dated) readNames(at(r.cells, plan.sharedBy)).forEach((n) => person(n.name));
    // Somebody who never paid still shares. But a name that is not in the group can be a member under another name, who must not count twice.
    everyone = people.length < 2 ? 'group' : plan.everyone ?? (people.every((p) => members.some((m) => same(m, p))) ? 'group' : 'file');
    if (everyone === 'group') members.forEach(person);
  }
  const all = people.map((_, i) => i);

  const rows: ImportRow[] = [];
  const rejected: ParsedImport['rejected'] = [];
  const seen = new Map<string, number>();
  for (const { line, cells, afterGap } of file.rows) {
    const date = readDate(at(cells, plan.date), plan.dateOrder);
    const [description, category, type] = [at(cells, plan.description), at(cells, plan.category), at(cells, plan.type)];
    // Totals at the end, and other tables below the first one.
    if (!date && (afterGap || cells.some((c) => /^(?:grand )?total\b/i.test(c)))) continue;
    const written = at(cells, plan.amount);
    const reject = (reason: string) => { rejected.push({ line, text: [at(cells, plan.date), description, written].filter(Boolean).join(' · '), reason }); };
    if (!date) { reject('The date could not be read.'); continue; }
    const named = at(cells, plan.currency);
    const currency = plan.currency === null || !named ? currencyIn(written) ?? headed ?? dollars(written) ?? own : currencyIn(named.toUpperCase()) ?? dollars(named);
    if (!currency) { reject(`The currency “${named}” is not known.`); continue; }
    // Several people who paid can have their amounts in one cell.
    const several = written.split(/[;|\n]/).filter((x) => x.trim());
    const each = several.length > 1 ? several.map((x) => toMinor(x, currency, comma)) : [];
    const read = each.length && each.every((x) => x !== null) ? each.reduce<bigint>((n, x) => n + x!, 0n) : toMinor(written, currency, comma);
    if (read === null) { reject('An amount could not be read.'); continue; }
    if (read === 0n) { reject('The cost is not above zero.'); continue; }
    const below = read < 0n !== flip;
    const costMinor = read < 0n ? -read : read;
    const slack = BigInt(Math.max(1, cells.length));
    // From the row itself, so choosing other columns does not make the same file look new.
    const content = JSON.stringify(cells);
    const copy = seen.get(content) ?? 0;
    seen.set(content, copy + 1);
    const base = { line, date, description, category, currency, costMinor, key: `any:${hashText(`${content}#${copy}`)}` };

    if (plan.people?.meaning === 'net') {
      const nets = people.map(() => 0n);
      for (const c of plan.people.columns) nets[person(c.name)]! += toMinor(cells[c.at], currency, comma) ?? 0n;
      const off = nets.reduce((a, b) => a + b, 0n);
      if (!near(off, 0n, slack)) { reject('The people’s amounts do not add up to zero.'); continue; }
      const big = nets.reduce((a, v, i) => (v > nets[a]! ? i : a), 0);
      nets[big]! -= off;
      const owed = nets.reduce((a, b) => (b > 0n ? a + b : a), 0n);
      if (owed === 0n) { reject('Nobody owes anything in this row, so it does not change a balance.'); continue; }
      if (owed > costMinor) { reject('The people’s amounts are more than the cost.'); continue; }
      rows.push({ ...base, category: TRANSFER.test(type) ? 'Payment' : category, nets });
      continue;
    }
    type Part = { who: number; minor: bigint | null };
    const list = (text: string, extra = ''): Part[] => {
      const amountsOf = extra.split(/[;|\n]|,(?!\d)|\s+/).filter(Boolean);
      const found = readNames(text);
      return found.map((n, i) => ({ who: person(n.name), minor: toMinor(n.amount ?? (amountsOf.length === found.length ? amountsOf[i] : undefined), currency, comma) }));
    };
    const paid: Part[] = plan.paidBy === null ? [{ who: person(me), minor: null }] : list(at(cells, plan.paidBy), each.length ? several.join(';') : '');
    if (!paid.length) { reject('This row does not say who paid.'); continue; }
    let shares: Part[];
    if (plan.people) {
      shares = plan.people.columns.map((c) => ({ who: person(c.name), minor: toMinor(cells[c.at], currency, comma) ?? 0n })).map((p) => ({ ...p, minor: p.minor < 0n ? -p.minor : p.minor })).filter((p) => p.minor > 0n);
      if (!shares.length) { reject('This row does not say who shares the cost.'); continue; }
    } else shares = list(at(cells, plan.sharedBy), at(cells, plan.sharedAmounts));
    if (!shares.length) shares = (all.length ? all : [person(me)]).map((who) => ({ who, minor: null }));
    const sumOf = (parts: readonly Part[]) => parts.reduce((n, p) => n + (p.minor ?? 0n), 0n);
    const clear = (parts: Part[]) => (parts.length === 1 || parts.some((p) => p.minor === null || p.minor < 0n) ? parts.map((p) => ({ ...p, minor: null })) : parts);
    const [payers, sharers] = [clear(paid), clear(shares)];
    if (payers[0]!.minor !== null && !near(sumOf(payers), costMinor, slack)) { reject('What people paid does not add up to the cost.'); continue; }
    if (sharers[0]!.minor !== null && !near(sumOf(sharers), costMinor, slack)) { reject('The people’s shares do not add up to the cost.'); continue; }
    const two = payers.length === 1 && sharers.length === 1 && payers[0]!.who !== sharers[0]!.who;
    const kind = two && (TRANSFER.test(type) || (!INCOME.test(type) && TRANSFER.test(category))) ? 'transfer' : below || INCOME.test(type) ? 'income' : 'expense';
    rows.push({ ...base, nets: [], how: { kind, paid: payers, shares: sharers } });
  }
  return { people, rows, rejected, currencies: [...new Set(rows.map((r) => r.currency))], ...(everyone ? { everyone } : {}) };
}

/** The sheet of a file that looks most like a list of expenses, and whether it is one that Splitwise made. */
export function openImport(sheets: readonly Table[], groupCurrency: string): { splitwise: ParsedImport } | { guess: ImportGuess } {
  let error: unknown = new RuleError('No table with dates and amounts was found in this file.');
  let best: ImportGuess | null = null;
  for (const table of sheets) {
    try {
      return { splitwise: parseSplitwise(table) };
    } catch { /* Not from Splitwise: read as any other table. */ }
    try {
      const guess = guessImport(table, groupCurrency);
      const score = (g: ImportGuess) => (g.plan.date !== null && g.plan.amount !== null ? 1_000_000 : 0) + g.file.rows.length;
      if (!best || score(guess) > score(best)) best = guess;
    } catch (e) {
      error = e;
    }
  }
  if (!best) throw error;
  return { guess: best };
}

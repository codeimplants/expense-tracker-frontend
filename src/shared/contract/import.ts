import { allocate, computeShares, isCurrency, parseAmount } from '@app/money';
import { CATEGORIES } from './categories';
import { hashText, uuidv7 } from './ids';
import { RuleError } from './rules';
import type { SaveExpense } from './schemas';

/**
 * Reads the CSV that Splitwise exports for a group: Date, Description, Category, Cost, Currency, then one column per
 * person with how much the row changed their balance. UNCONFIRMED: written without a real sample file.
 */
export interface ImportRow {
  line: number;
  date: string;
  description: string;
  category: string;
  currency: string;
  costMinor: bigint;
  /** In the same order as `people`. Above zero: the row left them owed money. */
  nets: bigint[];
  key: string;
}
export interface ParsedImport {
  people: string[];
  rows: ImportRow[];
  rejected: { line: number; text: string; reason: string }[];
  currencies: string[];
}

export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  const source = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < source.length; i++) {
    const c = source[i]!;
    if (quoted) {
      if (c === '"' && source[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"' && cell === '') quoted = true;
    else if (c === ',') { row.push(cell); cell = ''; } else if (c === '\n' || c === '\r') {
      if (c === '\r' && source[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else cell += c;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

const HEADER = ['date', 'description', 'category', 'cost', 'currency'];
const isDate = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(`${d}T00:00:00Z`)) && new Date(`${d}T00:00:00Z`).toISOString().startsWith(d);

export function parseSplitwise(text: string): ParsedImport {
  if (text.length > 5_000_000) throw new RuleError('This file is too large. The limit is 5 MB.');
  const all = parseCsv(text);
  const start = all.findIndex((r) => HEADER.every((h, i) => r[i]?.trim().toLowerCase() === h));
  if (start < 0) throw new RuleError('This does not look like a Splitwise export. The first columns should be Date, Description, Category, Cost, Currency.');
  const people = all[start]!.slice(5).map((p) => p.trim());
  while (people.at(-1) === '') people.pop();
  if (people.length < 2 || people.some((p) => p === '')) throw new RuleError('No people were found in this file.');
  const rows: ImportRow[] = [];
  const rejected: ParsedImport['rejected'] = [];
  const seen = new Map<string, number>();
  all.slice(start + 1).forEach((cells, i) => {
    if (cells.every((c) => c.trim() === '')) return;
    const [date = '', description = '', category = '', cost = '', code = ''] = cells.map((c) => c.trim());
    if (/^total balance$/i.test(description)) return;
    const reject = (reason: string) => { rejected.push({ line: start + i + 2, text: [date, description, cost, code].join(' · '), reason }); };
    const day = date.slice(0, 10).replaceAll('/', '-');
    const currency = code.toUpperCase();
    if (!isDate(day)) return reject('The date is not in the form YYYY-MM-DD.');
    if (!isCurrency(currency)) return reject(`The currency “${code}” is not known.`);
    let costMinor: bigint;
    let nets: bigint[];
    try {
      costMinor = parseAmount(cost, currency);
      nets = people.map((_, k) => parseAmount(cells[5 + k]?.trim() || '0', currency));
    } catch {
      return reject('An amount could not be read.');
    }
    if (costMinor <= 0n) return reject('The cost is not above zero.');
    if (nets.reduce((a, b) => a + b, 0n) !== 0n) return reject('The people’s amounts do not add up to zero.');
    const owed = nets.reduce((a, b) => (b > 0n ? a + b : a), 0n);
    if (owed === 0n) return reject('Nobody owes anything in this row, so it does not change a balance.');
    if (owed > costMinor) return reject('The people’s amounts are more than the cost.');
    // The same row twice in one file is two expenses. The same file twice is not.
    const content = JSON.stringify([day, description, category, currency, String(costMinor), people.map((p, k) => [p, String(nets[k])])]);
    const copy = seen.get(content) ?? 0;
    seen.set(content, copy + 1);
    rows.push({ line: start + i + 2, date: day, description, category, currency, costMinor, nets, key: `sw:${hashText(`${content}#${copy}`)}` });
  });
  return { people, rows, rejected, currencies: [...new Set(rows.map((r) => r.currency))] };
}

const WORDS: [RegExp, string][] = [
  [/grocer/i, 'groceries'], [/dining|restaurant|food/i, 'restaurant'], [/liquor|drink/i, 'drinks'], [/taxi/i, 'taxi'], [/gas\/|fuel/i, 'fuel'], [/rent|mortgage/i, 'rent'],
  [/furniture/i, 'furniture'], [/household|clean/i, 'household'], [/maintenance/i, 'help'], [/electric/i, 'electricity'], [/water/i, 'water'], [/heat|gas/i, 'gas'], [/internet|phone|tv/i, 'internet'],
  [/cloth|electronics/i, 'shopping'], [/medical/i, 'health'], [/insurance|tax/i, 'insurance'], [/gift/i, 'gifts'], [/pet/i, 'pets'], [/child/i, 'kids'], [/education/i, 'education'],
];
const categoryFor = (name: string): string | null => {
  const key = WORDS.find(([w]) => w.test(name))?.[1];
  return CATEGORIES.find((c) => c.key === key)?.id ?? null;
};

/** The file only has each person's net change, so who paid is worked out from it. Balances are exact. */
export function expenseFromImport(row: ImportRow, groupId: string, batchId: string, memberIds: readonly string[], rate: { rate: string; date: string; source: string } | null): SaveExpense {
  const id = uuidv7();
  const nets = new Map<string, bigint>();
  row.nets.forEach((n, i) => nets.set(memberIds[i]!, (nets.get(memberIds[i]!) ?? 0n) + n));
  const gained = [...nets].filter(([, n]) => n > 0n);
  const lost = [...nets].filter(([, n]) => n < 0n);
  const common = {
    id, groupId, description: (row.description || 'Imported').slice(0, 200), categoryId: categoryFor(row.category), amountMinor: row.costMinor, currency: row.currency,
    rate: rate?.rate ?? null, rateDate: rate?.date ?? null, rateSource: rate?.source ?? null, occurredOn: row.date, notes: null, entryMode: 'total' as const,
    batchId, importKey: row.key, parts: [], items: [], splitType: 'exact' as const, baseVersion: null,
  };
  const line = (memberId: string, v: bigint) => ({ memberId, inputValue: v, amountMinor: v, locked: true });
  if (/payment/i.test(row.category) && gained.length === 1 && lost.length === 1 && gained[0]![1] === row.costMinor) {
    return { ...common, kind: 'transfer', categoryId: null, payers: [{ memberId: gained[0]![0], amountMinor: row.costMinor }], shares: [line(lost[0]![0], row.costMinor)] };
  }
  const own = row.costMinor - gained.reduce((t, [, n]) => t + n, 0n);
  const extra = allocate(own, gained.map(([memberId, weight]) => ({ id: memberId, weight })), id);
  const shares = [...gained.map(([m]) => line(m, extra.get(m)!)), ...lost.map(([m, n]) => line(m, -n))].filter((s) => s.amountMinor > 0n);
  const checked = computeShares({ totalMinor: row.costMinor, splitType: 'exact', seed: id, people: shares });
  return {
    ...common, kind: 'expense', payers: gained.map(([memberId, n]) => ({ memberId, amountMinor: n + extra.get(memberId)! })),
    shares: shares.map((s) => ({ ...s, amountMinor: checked.get(s.memberId)! })),
  };
}

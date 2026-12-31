import { parseTable, type Table } from '@app/contract';
import { strFromU8, unzipSync } from 'fflate';
import { t } from '@/i18n';

/** Unpacked, a spreadsheet can be far larger than its file. This is enough for any list of expenses. */
const MOST = 60 * 1024 * 1024;
const starts = (b: Uint8Array, ...bytes: number[]) => bytes.every((x, i) => b[i] === x);

/** Every sheet of a CSV or Excel file as rows of text. Dates in Excel files come out as YYYY-MM-DD. */
export function readTables(bytes: Uint8Array): Table[] {
  if (starts(bytes, 0x50, 0x4b)) return readXlsx(bytes);
  if (starts(bytes, 0xd0, 0xcf, 0x11, 0xe0)) throw new Error(t('This is an older Excel file. Open it in Excel or Google Sheets, save it as .xlsx or .csv, and choose that one.'));
  if (starts(bytes, 0x25, 0x50, 0x44, 0x46)) throw new Error(t('A PDF can’t be read. Export a CSV or Excel file from the other app instead.'));
  return [parseTable(decode(bytes))];
}
function decode(b: Uint8Array): string {
  if (starts(b, 0xff, 0xfe) || starts(b, 0xfe, 0xff)) {
    const [low, high] = b[0] === 0xff ? [0, 1] : [1, 0];
    const out: string[] = [];
    for (let i = 2; i + 1 < b.length; i += 2) out.push(String.fromCharCode(b[i + low]! | (b[i + high]! << 8)));
    return out.join('');
  }
  // Older programs save plain Western text, which is not valid UTF-8.
  try {
    const text = strFromU8(b);
    return text.includes('\uFFFD') ? strFromU8(b, true) : text;
  } catch {
    return strFromU8(b, true);
  }
}

const NAMED: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const plain = (s: string) => s.replace(/&(?:#x([0-9a-f]+)|#(\d+)|(\w+));/gi, (all, hex?: string, dec?: string, name?: string) => (hex || dec ? String.fromCodePoint(hex ? parseInt(hex, 16) : Number(dec)) : NAMED[name!] ?? all));
/** The text in a cell can be in pieces with their own style. Hints for reading aloud are left out. */
const textIn = (xml: string) => [...xml.replace(/<(?:\w+:)?rPh\b[\s\S]*?<\/(?:\w+:)?rPh>/g, '').matchAll(/<(?:\w+:)?t(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?t>/g)].map((m) => plain(m[1]!)).join('');
const attr = (tag: string, name: string) => new RegExp(`(?:^|\\s)${name}="([^"]*)"`).exec(tag)?.[1];
const columnOf = (ref: string) => [...ref.replace(/\d+$/, '')].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;

/** Which cell styles show a number as a date. */
function dateStyles(xml: string): Set<number> {
  const own = new Map([...xml.matchAll(/<(?:\w+:)?numFmt\s([^>]*)>/g)].map((m) => [Number(attr(m[1]!, 'numFmtId')), plain(attr(m[1]!, 'formatCode') ?? '')]));
  const isDate = (id: number) => (id >= 14 && id <= 17) || id === 22 || (id >= 27 && id <= 36) || (id >= 50 && id <= 58) || /[dy]/i.test((own.get(id) ?? '').replace(/"[^"]*"|\[[^\]]*\]|\\./g, ''));
  const cells = /<(?:\w+:)?cellXfs[\s\S]*?<\/(?:\w+:)?cellXfs>/.exec(xml)?.[0] ?? '';
  return new Set([...cells.matchAll(/<(?:\w+:)?xf\s([^>]*)>/g)].flatMap((m, i) => (isDate(Number(attr(m[1]!, 'numFmtId') ?? 0)) ? [i] : [])));
}
function readXlsx(bytes: Uint8Array): Table[] {
  const unreadable = () => new Error(t('This file could not be opened. Export it again as a CSV or Excel file.'));
  let files: Record<string, Uint8Array>;
  let size = 0;
  try {
    files = unzipSync(bytes, { filter: (f) => {
      if (!/^xl\/(?:worksheets\/[^/]+|sharedStrings|styles|workbook)\.xml$/i.test(f.name)) return false;
      size += f.originalSize;
      if (size > MOST) throw new Error('large');
      return true;
    } });
  } catch {
    throw size > MOST ? new Error(t('That file is too large.')) : unreadable();
  }
  const part = (name: string) => { const key = Object.keys(files).find((k) => k.toLowerCase() === name); return key ? strFromU8(files[key]!) : ''; };
  const strings = [...part('xl/sharedstrings.xml').matchAll(/<(?:\w+:)?si>([\s\S]*?)<\/(?:\w+:)?si>|<(?:\w+:)?si\s*\/>/g)].map((m) => textIn(m[1] ?? ''));
  const dates = dateStyles(part('xl/styles.xml'));
  // Files made on older Macs count days from 1904.
  const first = Date.UTC(1899, 11, 30) + (/date1904="(?:1|true)"/.test(part('xl/workbook.xml')) ? 1462 * 86_400_000 : 0);
  const sheets = Object.keys(files).filter((k) => /worksheets\//i.test(k)).sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
  if (!sheets.length) throw unreadable();
  return sheets.map((name) => {
    const rows: Table = [];
    for (const row of strFromU8(files[name]!).matchAll(/<(?:\w+:)?row(\s[^>]*)?(?:\/>|>([\s\S]*?)<\/(?:\w+:)?row>)/g)) {
      const at = Number(attr(row[1] ?? '', 'r') ?? rows.length + 1) - 1;
      // Empty rows are not in the file. They matter, because a total or another table often follows one.
      while (rows.length < Math.min(at, rows.length + 3)) rows.push([]);
      const cells: string[] = [];
      for (const c of (row[2] ?? '').matchAll(/<(?:\w+:)?c(\s[^>]*?)?(?:\/>|>([\s\S]*?)<\/(?:\w+:)?c>)/g)) {
        const [tag, inside] = [c[1] ?? '', c[2] ?? ''];
        const i = attr(tag, 'r') ? columnOf(attr(tag, 'r')!) : cells.length;
        if (i < 0 || i > 500) continue;
        while (cells.length < i) cells.push('');
        const [type, value] = [attr(tag, 't'), plain(/<(?:\w+:)?v(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?v>/.exec(inside)?.[1] ?? '')];
        const isDay = (!type || type === 'n') && value !== '' && dates.has(Number(attr(tag, 's') ?? 0)) && Number(value) >= 1 && Number(value) < 2_958_466;
        cells[i] = type === 's' ? strings[Number(value)] ?? '' : type === 'inlineStr' ? textIn(inside) : isDay ? new Date(first + Math.floor(Number(value)) * 86_400_000).toISOString().slice(0, 10) : value;
      }
      rows.push(cells);
    }
    return rows;
  });
}

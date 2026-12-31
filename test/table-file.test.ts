import { openImport, readImport } from '@app/contract';
import { strToU8, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { readTables } from '../src/data/table-file';

const sheet = (rows: string) => strToU8(`<?xml version="1.0"?><worksheet><sheetData>${rows}</sheetData></worksheet>`);
const xlsx = (rows: string, more: Record<string, Uint8Array> = {}) => zipSync({ 'xl/worksheets/sheet1.xml': sheet(rows), ...more });
const text = (r: string, s: string) => `<c r="${r}" t="inlineStr"><is><t>${s}</t></is></c>`;

describe('Excel files', () => {
  const styles = strToU8('<styleSheet><numFmts count="2"><numFmt numFmtId="164" formatCode="dd\\-mmm\\-yy"/><numFmt numFmtId="165" formatCode="[Red]0.00&quot; days&quot;"/></numFmts><cellStyleXfs><xf numFmtId="14"/></cellStyleXfs><cellXfs count="4"><xf numFmtId="0"/><xf numFmtId="14"/><xf numFmtId="164" applyNumberFormat="1"/><xf numFmtId="165"/></cellXfs></styleSheet>');
  it('reads shared text, gaps, dates and numbers', () => {
    const file = xlsx('<row r="1"><c r="A1" t="s"><v>0</v></c><c r="C1" t="s"><v>1</v></c></row><row r="3"><c r="A3" s="1"><v>46387</v></c><c r="B3" s="2"><v>46387.75</v></c><c r="C3" s="3"><v>12.5</v></c><c r="AA3" t="b"><v>1</v></c><c r="AB3" s="1"/></row>', {
      'xl/sharedStrings.xml': strToU8('<sst><si><t>Tea &amp; snacks</t></si><si><r><t>Am</t></r><r><t xml:space="preserve">ount </t></r><rPh sb="0" eb="1"><t>no</t></rPh></si></sst>'), 'xl/styles.xml': styles,
    });
    const [rows] = readTables(file);
    expect(rows![0]).toEqual(['Tea & snacks', '', 'Amount ']);
    expect(rows![1]).toEqual([]);
    expect(rows![2]!.slice(0, 3)).toEqual(['2026-12-31', '2026-12-31', '12.5']);
    expect(rows![2]![26]).toBe('1');
  });
  it('counts from 1904 when the file says so, and reads every sheet in order', () => {
    const file = xlsx('<row r="1"><c r="A1" s="1"><v>0</v></c><c r="B1" s="1"><v>1</v></c></row>', { 'xl/styles.xml': styles, 'xl/workbook.xml': strToU8('<workbook><workbookPr date1904="1"/></workbook>'), 'xl/worksheets/sheet10.xml': sheet(`<row>${text('A1', 'ten')}</row>`), 'xl/worksheets/sheet2.xml': sheet(`<row>${text('A1', 'two')}</row>`) });
    expect(readTables(file)).toEqual([[['0', '1904-01-02']], [['two']], [['ten']]]);
  });
  it('goes all the way to expenses', () => {
    const head = ['Date', 'Title', 'Amount', 'Paid by'].map((h, i) => text(`${'ABCD'[i]}1`, h)).join('');
    const file = xlsx(`<row r="1">${head}</row><row r="2"><c r="A2" s="1"><v>46387</v></c>${text('B2', 'Dinner')}<c r="C2"><v>900.5</v></c>${text('D2', 'Riya')}</row>`, { 'xl/styles.xml': styles });
    const found = openImport(readTables(file), 'INR');
    if (!('guess' in found)) throw new Error('not a Splitwise file');
    const { rows, rejected } = readImport({ file: found.guess.file, plan: found.guess.plan }, { currency: 'INR', me: 'Sam', members: ['Sam', 'Riya'] });
    expect(rejected).toEqual([]);
    expect(rows).toMatchObject([{ date: '2026-12-31', description: 'Dinner', costMinor: 90050n }]);
  });
  it('explains files it cannot read', () => {
    expect(() => readTables(new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 1]))).toThrow('older Excel');
    expect(() => readTables(strToU8('%PDF-1.7'))).toThrow('PDF');
    expect(() => readTables(new Uint8Array([0x50, 0x4b, 3, 4, 9]))).toThrow('could not be opened');
    expect(() => readTables(zipSync({ 'word/document.xml': strToU8('<x/>') }))).toThrow('could not be opened');
  });
});
describe('text files', () => {
  const csv = 'Date,What\n2026-12-31,Café';
  const want = [['Date', 'What'], ['2026-12-31', 'Café']];
  it.each([
    ['UTF-8', strToU8(csv)], ['UTF-8 with a mark', strToU8(`\uFEFF${csv}`)], ['Western', Uint8Array.from(csv, (c) => c.charCodeAt(0))],
    ['UTF-16', new Uint8Array([0xff, 0xfe, ...[...csv].flatMap((c) => [c.charCodeAt(0) & 255, c.charCodeAt(0) >> 8])])],
  ])('reads %s', (_, bytes) => expect(readTables(bytes)).toEqual([want]));
});

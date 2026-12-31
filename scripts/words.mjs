/**
 * The app's texts and how far each language covers them. `node scripts/words.mjs` prints the totals, with a language
 * (`mr`, `hi`, `gu`) it lists what is missing or wrong there, and `--all` prints every text as JSON.
 * Texts are read from the code itself: t('…'), plural(…), and the tables whose names are listed below.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import ts from 'typescript';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
/** Names and sentences kept outside the place that shows them. */
const TABLES = new Set(['METHODS', 'HELP', 'TYPES', 'UNIT_NAMES', 'EVERY', 'EVERY_N', 'ROLE_NAMES', 'KINDS', 'VERB', 'PAYMENT', 'OPS', 'TABS', 'ENTRY', 'TOO_LARGE', 'ICONS', 'COLOURS', 'COLOUR_NAMES', 'SERVER', 'CHANGE_LABELS', 'CHANGE_VALUES', 'SPLIT_NAMES', 'own']);
const COMMON_CURRENCIES = 11;
const files = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? files(path.join(dir, f.name)) : /\.tsx?$/.test(f.name) ? [path.join(dir, f.name)] : []));
const parse = (file) => ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);

export function allTexts() {
  const texts = new Set();
  const literal = (n) => ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n);
  /** Every text a value can be: both sides of a condition, and all rows of a table. Keys and conditions are not texts. */
  const take = (n, only = () => true) => {
    if (literal(n)) { if (only(n.text)) texts.add(n.text); return; }
    if (ts.isConditionalExpression(n)) { take(n.whenTrue, only); take(n.whenFalse, only); return; }
    if (ts.isPropertyAssignment(n)) { if (!['key', 'icon'].includes(n.name.getText())) take(n.initializer, only); return; }
    if (ts.isElementAccessExpression(n)) { take(n.expression, only); return; }
    if (ts.isTemplateExpression(n) || ts.isBinaryExpression(n) && n.operatorToken.kind !== ts.SyntaxKind.QuestionQuestionToken || ts.isTypeNode(n)) return;
    ts.forEachChild(n, (x) => take(x, only));
  };
  const named = (s) => /^[A-Z{“]/.test(s) || /^(?:by|with|equally)\b/.test(s);
  for (const file of files(path.join(root, 'src'))) {
    if (/[\\/]i18n[\\/](?:mr|hi|gu)\.ts$/.test(file)) continue;
    const walk = (n) => {
      if (ts.isCallExpression(n)) {
        const [name, args] = [n.expression.getText(), n.arguments];
        if (name === 't' && args[0]) take(args[0]);
        else if (name === 'plural' && args[1]) { take(args[1]); if (args[2]) take(args[2]); else if (literal(args[1])) texts.add(`${args[1].text}s`); }
        else if (name === 'say' && args[0]) take(args[0]);
        else if (name === 'saveOver') args.forEach((x) => literal(x) && / /.test(x.text) && texts.add(x.text));
        else if (/^(?:change|row|useStale|stale)$/.test(name)) args.forEach((x) => literal(x) && / /.test(x.text) && texts.add(x.text));
      }
      if (ts.isVariableDeclaration(n) && n.initializer && TABLES.has(n.name.getText())) take(n.initializer, n.name.getText() === 'CHANGE_VALUES' || n.name.getText() === 'SERVER' ? undefined : named);
      if (/categories\.ts$/.test(file)) {
        if (ts.isPropertyAssignment(n) && ['name', 'section'].includes(n.name.getText()) && literal(n.initializer)) texts.add(n.initializer.text);
        if (ts.isArrayLiteralExpression(n) && n.elements.length === 5 && ts.isNumericLiteral(n.elements[0])) texts.add(n.elements[2].text);
      }
      ts.forEachChild(n, walk);
    };
    walk(parse(file));
  }
  for (const x of ['group', 'expense', 'person', 'friend', 'photo', 'comment', 'note', 'invite', 'bill', 'repeating expense', 'user', 'khata', 'entry']) { texts.delete(x === 'user' ? 'user' : ''); texts.add(`That ${x} was not found, or you do not have access.`); }
  // One day, week, month or year: the names above without their last letter. And the kinds of extra on a bill.
  for (const x of ['Day', 'Week', 'Month', 'Year', 'tip', 'tax', 'discount']) texts.add(x);
  const list = /const LIST = `([^`]*)`/.exec(fs.readFileSync(path.join(root, 'src/shared/money/currency.ts'), 'utf8'))[1];
  list.split(';').slice(0, COMMON_CURRENCIES).forEach((row) => texts.add(row.trim().split('|')[1]));
  texts.delete('');
  return [...texts].filter((x) => /\p{L}/u.test(x));
}
/** A language file as plain data. */
export function wordsOf(language) {
  const words = {};
  const walk = (n) => {
    if (ts.isVariableDeclaration(n) && n.name.getText() === 'words') for (const p of n.initializer.properties) words[p.name.text] = p.initializer.text;
    else ts.forEachChild(n, walk);
  };
  walk(parse(path.join(root, 'src/i18n', `${language}.ts`)));
  return words;
}
const parts = (s) => [...s.matchAll(/\{\w+\}/g)].map((m) => m[0]).sort().join();
export function problems(language, texts = allTexts()) {
  const words = wordsOf(language);
  return [
    ...texts.filter((x) => !(x in words)).map((x) => `missing: ${JSON.stringify(x)}`),
    ...Object.entries(words).filter(([k, v]) => [...new Set(parts(k).split(','))].join() !== [...new Set(parts(v).split(','))].join()).map(([k]) => `different {parts}: ${JSON.stringify(k)}`),
    ...Object.keys(words).filter((k) => !texts.includes(k)).map((k) => `not used any more: ${JSON.stringify(k)}`),
  ];
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const texts = allTexts();
  const asked = process.argv[2];
  if (asked === '--all') console.log(JSON.stringify(texts, null, 1));
  else if (asked) console.log(problems(asked, texts).join('\n') || 'Everything is translated.');
  else for (const l of ['mr', 'hi', 'gu']) { const words = wordsOf(l); const n = texts.filter((x) => x in words).length; console.log(`${l}: ${n} of ${texts.length} texts (${Math.round((n / texts.length) * 100)}%)`); }
}

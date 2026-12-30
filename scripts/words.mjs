/**
 * Lists the app's texts that a language has no translation for yet: `node scripts/words.mjs mr`. Without a language it
 * prints how much each one covers. Texts come from t('…') in the source, plus the names kept in tables.
 */
import fs from 'node:fs';
import path from 'node:path';

const read = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? read(path.join(dir, f.name)) : /\.tsx?$/.test(f.name) ? [path.join(dir, f.name)] : []));
const texts = new Set();
const quoted = /'((?:[^'\\\n]|\\.)*)'/g;
const plain = (s) => s.replace(/\\'/g, "'").replace(/\\n/g, '\n').replace(/\\\\/g, '\\');
for (const file of read('src')) {
  if (/[\\/]i18n[\\/]/.test(file)) continue;
  const code = fs.readFileSync(file, 'utf8');
  if (!/[\\/]shared[\\/]/.test(file)) {
    for (const m of code.matchAll(/\bt\('((?:[^'\\\n]|\\.)*)'/g)) texts.add(plain(m[1]));
    for (const m of code.matchAll(/plural\([^']*'([^']+)'(?:, '([^']+)')?\)/g)) { texts.add(m[1]); texts.add(m[2] ?? `${m[1]}s`); }
    // Sentences of the activity list, and names kept in tables outside a component.
    for (const m of code.matchAll(/\b(?:created|updated|deleted|restored|other|commented|paused|converted|published|removed|claimed|reminded|account_deleted|role_changed): '([^']*(?:\{|\s)[^']*)'/g)) texts.add(m[1]);
    for (const m of code.matchAll(/^(?:export )?const (?:METHODS|HELP|TYPES|UNIT_NAMES|EVERY|EVERY_N|ROLE_NAMES|KINDS|VERB|TABS|TOO_LARGE)\b[\s\S]*?;$/gm)) for (const q of m[0].matchAll(quoted)) if (/^[A-Z]/.test(q[1])) texts.add(plain(q[1]));
    for (const m of code.matchAll(/fail\('\w+', '([^']+)'/g)) texts.add(m[1]);
  } else if (/categor/i.test(file)) for (const m of code.matchAll(/(?:name|section): '([^']+)'/g)) texts.add(m[1]);
  else for (const m of code.matchAll(/SPLIT_NAMES[\s\S]*?\n\};/g)) for (const q of m[0].matchAll(quoted)) texts.add(q[1]);
}
texts.delete('');
const known = (language) => { const code = fs.readFileSync(`src/i18n/${language}.ts`, 'utf8'); return new Set([...code.matchAll(/^ {2}(?:'((?:[^'\\]|\\.)*)'|([A-Za-z]+)):/gm)].map((m) => plain(m[1] ?? m[2]))); };
const asked = process.argv[2];
if (asked === '--all') console.log(JSON.stringify([...texts], null, 1));
else if (asked) { const have = known(asked); console.log([...texts].filter((x) => !have.has(x)).join('\n')); }
else for (const l of ['mr', 'hi', 'gu']) { const have = known(l); const n = [...texts].filter((x) => have.has(x)).length; console.log(`${l}: ${n} of ${texts.size} texts (${Math.round((n / texts.size) * 100)}%)`); }

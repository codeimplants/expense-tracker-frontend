// The money engine and the API contract live in the backend. This copies them here unchanged.
// With --check it only reports whether both copies are the same.
import { cpSync, existsSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const from = resolve(root, '../expense-backend/src/shared');
const to = join(root, 'src/shared');
const check = process.argv.includes('--check');

if (!existsSync(from)) {
  if (check) { console.log('The backend is not next to this folder, so the shared code was not compared.'); process.exit(0); }
  console.error(`Not found: ${from}`);
  process.exit(1);
}
const files = (dir) => readdirSync(dir, { recursive: true }).map(String).filter((f) => statSync(join(dir, f)).isFile()).sort();
const text = (p) => readFileSync(p, 'utf8').replace(/\r\n/g, '\n');
const differences = () => {
  const [a, b] = [files(from), existsSync(to) ? files(to) : []];
  return [...new Set([...a, ...b])].filter((f) => !a.includes(f) || !b.includes(f) || text(join(from, f)) !== text(join(to, f)));
};
if (check) {
  const diff = differences();
  if (!diff.length) { console.log('The shared code is the same in the backend and here.'); process.exit(0); }
  console.error(`The shared code differs from the backend:\n${diff.map((f) => `  ${f}`).join('\n')}\nChange it in the backend, then run: npm run sync:shared`);
  process.exit(1);
}
rmSync(to, { recursive: true, force: true });
cpSync(from, to, { recursive: true });
console.log(`Copied ${files(to).length} files to ${relative(root, to)}.`);

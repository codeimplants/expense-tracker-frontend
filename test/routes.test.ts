import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { createMatcher } from '../src/nav/match';
import { NOT_FOUND, routes } from '../src/nav/routes';

const src = path.resolve(import.meta.dirname, '../src');
const { match } = createMatcher(routes, NOT_FOUND);
// The side menu is left out: opening the main tabs is what it is for.
const links = readdirSync(src, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.tsx') && !f.endsWith('sidebar.tsx')).flatMap((file) =>
  [...readFileSync(path.join(src, file), 'utf8').matchAll(/\b(?:push|go)\((['`])(\/.*?)\1/g)].map((m) => ({ file, href: m[2]!.replace(/\$\{[^}]*\}/g, 'x') })));

describe('links', () => {
  it('are found', () => expect(links.length).toBeGreaterThan(20));
  // Opening a main tab closes every page above it, so Back could not return to the page the link was on.
  it('open a page on top of this one, never a main tab', () => expect(links.filter((l) => match(l.href).route.tab)).toEqual([]));
});

import { expect, it } from 'vitest';
import { looksLike } from '../src/components/same-name';

it('takes the same first name as a hint, and nothing less', () => {
  for (const [a, b] of [['Asha', 'asha Kulkarni'], ['Asha K', ' Asha  Rao'], ['આશા', 'આશા પટેલ']] as const) expect(looksLike(a, b)).toBe(true);
  for (const [a, b] of [['Asha', 'Ashay'], ['A', 'A Rao'], ['Rao Asha', 'Asha Rao'], ['', '']] as const) expect(looksLike(a, b)).toBe(false);
});

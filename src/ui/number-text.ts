/** What a number field takes: whole numbers, a decimal number, one with a sign, a small sum such as 120+80, or a phone number. */
export type NumberKind = 'whole' | 'decimal' | 'signed' | 'sum' | 'phone';

const NOT: Record<NumberKind, RegExp> = { whole: /\D/g, decimal: /[^\d.,]/g, signed: /[^\d.,+-]/g, sum: /[^\d.,+\-−*×/÷ ]/g, phone: /[^\d+() -]/g };
/** Leaves out what cannot be part of the number, typed or pasted. Marathi, Hindi and Gujarati digits become ordinary ones. */
export function numberText(text: string, kind: NumberKind): string {
  const plain = text.replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 0x966)).replace(/[૦-૯]/g, (d) => String(d.charCodeAt(0) - 0xae6)).replace(NOT[kind], '');
  if (kind === 'whole' || kind === 'phone') return plain;
  const signs = kind === 'signed' ? plain.replace(/(?!^)[+-]/g, '') : plain;
  // One decimal point in each number, and nothing but digits after it.
  return signs.replace(/[\d.,]+/g, (n) => { const at = n.indexOf('.'); return at < 0 ? n : n.slice(0, at + 1) + n.slice(at + 1).replace(/[.,]/g, ''); });
}

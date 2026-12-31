const first = (s: string) => s.trim().split(/\s+/)[0]!.toLocaleLowerCase();
/** “Asha K” and “Asha Kulkarni” may well be one person. Only good enough to ask about. */
export const looksLike = (a: string, b: string): boolean => first(a).length > 1 && first(a) === first(b);

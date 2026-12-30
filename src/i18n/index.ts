import { Store, useStore } from '@app/data/store';

/**
 * The app's words in other languages. The English text is the key, so the code stays readable, and a text without a
 * translation is shown in English. `{name}` marks a part that is filled in.
 */
export const LANGUAGES = [
  { key: 'en', name: 'English', english: 'English', short: 'EN', locale: 'en-GB' },
  { key: 'mr', name: 'मराठी', english: 'Marathi', short: 'म', locale: 'mr-IN-u-nu-latn' },
  { key: 'hi', name: 'हिंदी', english: 'Hindi', short: 'हि', locale: 'hi-IN-u-nu-latn' },
  { key: 'gu', name: 'ગુજરાતી', english: 'Gujarati', short: 'ગુ', locale: 'gu-IN-u-nu-latn' },
] as const;
export type Language = (typeof LANGUAGES)[number]['key'];
/** Where the choice is kept on this device. */
export const LANGUAGE = 'language';

type Words = Record<string, string>;
/** Each language is a file of its own, loaded only when somebody chooses it. */
const files: Record<Exclude<Language, 'en'>, () => Promise<{ default: Words }>> = { mr: () => import('./mr'), hi: () => import('./hi'), gu: () => import('./gu') };
let words: Words = {};
const spoken = new Store<Language>('en');

export async function loadLanguage(language: Language): Promise<void> {
  words = language === 'en' ? {} : (await files[language]()).default;
  spoken.set(language);
}
export const language = (): Language => spoken.get();
/** For what has to be drawn again when the words change. */
export const useSpoken = (): Language => useStore(spoken);
export const locale = (): string => LANGUAGES.find((l) => l.key === language())!.locale;
export function t(text: string, parts?: Record<string, string | number | null | undefined>): string {
  const s = words[text] ?? text;
  return parts ? s.replace(/\{(\w+)\}/g, (all, key: string) => (key in parts ? String(parts[key] ?? '') : all)) : s;
}

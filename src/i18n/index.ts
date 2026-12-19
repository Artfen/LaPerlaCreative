import en from './en.json';
import fr from './fr.json';
import es from './es.json';

export type Key = keyof typeof en;
const dicts: Record<Lang, Record<string, string>> = { en, fr, es };

export const LANGS = {
  en: { path: '/', locale: 'en_GB' },
  fr: { path: '/fr/', locale: 'fr_FR' },
  es: { path: '/es/', locale: 'es_ES' },
} as const;
export type Lang = keyof typeof LANGS;

/** Translator for one language; a missing string fails the build instead of shipping English. */
export function useT(lang: Lang) {
  return (key: Key): string => {
    const value = dicts[lang][key];
    if (!value) throw new Error(`Missing translation ${lang}:${key}`);
    return value;
  };
}
export type T = ReturnType<typeof useT>;

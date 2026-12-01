import { SupportedLanguage } from '../types';
import { en, TranslationDict } from './en';
import { ru } from './ru';

export { en, ru };
export type { TranslationDict };

const dictionaries: Record<SupportedLanguage, TranslationDict> = {
  en,
  ru
};

export type I18nKey = keyof TranslationDict;

export function getTranslation(
  lang: SupportedLanguage,
  key: I18nKey,
  ...args: unknown[]
): string {
  const dict = dictionaries[lang] || dictionaries.en;
  const val = dict[key] || dictionaries.en[key] || key;
  if (typeof val === 'function') {
    return (val as (...a: unknown[]) => string)(...args);
  }
  return val;
}

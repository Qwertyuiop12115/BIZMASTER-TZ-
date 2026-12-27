import { en, type TranslationDictionary } from './en';
import { sw } from './sw';
import { DEFAULT_LANGUAGE, isLanguage, type Language } from './types';

export {
  DEFAULT_LANGUAGE,
  LANGUAGE_CONFIRMED_KEY,
  LANGUAGE_STORAGE_KEY,
  SUPPORTED_LANGUAGES,
  isLanguage,
} from './types';
export type { Language, TranslationDictionary };

export const TRANSLATIONS: Record<Language, TranslationDictionary> = {
  en,
  sw,
};

export function interpolate(
  template: string,
  vars: Record<string, string | number>,
): string {
  return template.replace(/\{(\w+)\}/g, (_match, key: string) =>
    key in vars ? String(vars[key]) : `{${key}}`,
  );
}

export function getDateLocale(language: Language): string {
  return language === 'sw' ? 'sw-TZ' : 'en-GB';
}

export function getTranslation(language: Language): TranslationDictionary {
  return isLanguage(language) ? TRANSLATIONS[language] : TRANSLATIONS[DEFAULT_LANGUAGE];
}

export type Language = 'en' | 'sw';

export const DEFAULT_LANGUAGE: Language = 'sw';

export const LANGUAGE_STORAGE_KEY = 'bizmaster_lang';
export const LANGUAGE_CONFIRMED_KEY = 'bizmaster_lang_confirmed';

export const SUPPORTED_LANGUAGES: { code: Language; label: string }[] = [
  { code: 'sw', label: 'Kiswahili' },
  { code: 'en', label: 'English' },
];

export function isLanguage(value: unknown): value is Language {
  return value === 'en' || value === 'sw';
}

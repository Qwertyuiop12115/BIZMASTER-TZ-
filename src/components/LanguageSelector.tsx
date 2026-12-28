import { Globe } from 'lucide-react';
import { SUPPORTED_LANGUAGES, type Language } from '../shared/i18n';
import { useI18n } from '../lib/i18nContext';

interface LanguageSelectorProps {
  variant?: 'light' | 'dark';
  compact?: boolean;
  className?: string;
}

export function LanguageSelector({
  variant = 'light',
  compact = false,
  className = '',
}: LanguageSelectorProps) {
  const { language, setLanguage, t } = useI18n();

  const isDark = variant === 'dark';

  if (compact) {
    const nextLang: Language = language === 'sw' ? 'en' : 'sw';
    return (
      <button
        type="button"
        onClick={() => setLanguage(nextLang)}
        aria-label={t.common.selectLanguage}
        title={language === 'sw' ? 'Switch to English' : 'Badili kwenda Kiswahili'}
        className={`app-press inline-flex h-9 shrink-0 items-center justify-center gap-1 rounded-full px-2.5 text-xs font-bold tracking-wide transition-colors ${
          isDark
            ? 'bg-white/10 text-white hover:bg-white/20'
            : 'bg-slate-100 text-[#051328] hover:bg-slate-200/80 sm:rounded-xl sm:border sm:border-slate-200 sm:bg-white sm:hover:bg-slate-50'
        } ${className}`}
      >
        <Globe
          className={`h-3.5 w-3.5 shrink-0 ${isDark ? 'text-emerald-300' : 'text-[#4D7C0F]'}`}
          aria-hidden="true"
        />
        <span>{language.toUpperCase()}</span>
      </button>
    );
  }

  return (
    <div
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-2 py-1 transition-colors ${
        isDark
          ? 'border-white/20 bg-white/10 text-white hover:bg-white/15'
          : 'border-slate-200 bg-white text-[#0B1F3A] hover:bg-slate-50'
      } ${className}`}
    >
      <Globe
        className={`h-3.5 w-3.5 shrink-0 ${
          isDark ? 'text-emerald-300' : 'text-[#047857]'
        }`}
        aria-hidden="true"
      />
      <select
        value={language}
        onChange={(e) => setLanguage(e.target.value as Language)}
        aria-label={t.common.selectLanguage}
        className={`cursor-pointer bg-transparent text-xs font-medium focus:outline-none sm:text-sm ${
          isDark ? 'text-white [&>option]:bg-[#0B1F3A] [&>option]:text-white' : 'text-[#0B1F3A]'
        }`}
      >
        {SUPPORTED_LANGUAGES.map((lang) => (
          <option key={lang.code} value={lang.code}>
            {lang.label}
          </option>
        ))}
      </select>
    </div>
  );
}

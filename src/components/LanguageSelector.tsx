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

  return (
    <div
      className={`inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 transition-colors shrink-0 ${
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
        className={`cursor-pointer bg-transparent font-medium focus:outline-none ${
          compact ? 'text-xs' : 'text-xs sm:text-sm'
        } ${isDark ? 'text-white [&>option]:bg-[#0B1F3A] [&>option]:text-white' : 'text-[#0B1F3A]'}`}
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

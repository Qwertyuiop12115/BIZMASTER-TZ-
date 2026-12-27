import { Check, Globe } from 'lucide-react';
import { useI18n } from '../lib/i18nContext';

export function LanguageWelcomeModal() {
  const { languageConfirmed, confirmLanguage } = useI18n();

  if (languageConfirmed) return null;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-[#051328]/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="lang-welcome-title"
    >
      <div className="w-full max-w-sm overflow-hidden rounded-2xl border border-[#84CC16]/30 bg-white shadow-2xl">
        <div className="bg-[#051328] px-6 py-6 text-center text-white">
          <img
            src="/pwa-192x192.png"
            alt="BIZMASTER TZ"
            className="mx-auto h-16 w-16 rounded-full object-cover ring-2 ring-[#84CC16]/60"
          />
          <h2
            id="lang-welcome-title"
            className="mt-4 font-display text-xl font-extrabold tracking-tight text-white"
          >
            Karibu BIZMASTER TZ
          </h2>
          <p className="mt-1 text-xs text-slate-300">
            Chagua lugha yako · Choose your language
          </p>
        </div>

        <div className="space-y-3 p-6">
          <button
            type="button"
            onClick={() => confirmLanguage('sw')}
            className="flex w-full items-center justify-between gap-3 rounded-xl bg-[#051328] px-4 py-3.5 text-left transition-colors hover:bg-[#0B1F3A]"
          >
            <div>
              <p className="text-sm font-extrabold text-[#84CC16]">
                Endelea na Kiswahili
              </p>
              <p className="text-[11px] text-slate-300">
                Lugha kuu inayopendekezwa (Tanzania)
              </p>
            </div>
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#84CC16] text-[#051328]">
              <Check className="h-4 w-4 stroke-[2.75]" />
            </span>
          </button>

          <button
            type="button"
            onClick={() => confirmLanguage('en')}
            className="flex w-full items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3.5 text-left transition-colors hover:border-slate-300 hover:bg-slate-50"
          >
            <div>
              <p className="text-sm font-bold text-[#051328]">Continue in English</p>
              <p className="text-[11px] text-slate-500">Switch interface to English</p>
            </div>
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-600">
              <Globe className="h-4 w-4" />
            </span>
          </button>

          <p className="pt-1 text-center text-[11px] text-slate-500">
            Unaweza kubadilisha lugha muda wowote kwenye app.
          </p>
        </div>
      </div>
    </div>
  );
}

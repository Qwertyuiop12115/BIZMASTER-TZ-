import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  DEFAULT_LANGUAGE,
  getDateLocale,
  getTranslation,
  interpolate,
  isLanguage,
  LANGUAGE_CONFIRMED_KEY,
  LANGUAGE_STORAGE_KEY,
  type Language,
  type TranslationDictionary,
} from '../shared/i18n';
import type { PlanCode } from '../shared/plans';
import { api } from './api';
import { auth } from './firebase';

interface I18nContextValue {
  language: Language;
  languageConfirmed: boolean;
  confirmLanguage: (next: Language) => void;
  t: TranslationDictionary;
  setLanguage: (next: Language) => void;
  syncUserLanguage: (preferred?: string | null) => void;
  savingLanguage: boolean;
  tr: (template: string, vars: Record<string, string | number>) => string;
  formatDate: (iso: string | null | undefined) => string;
  formatPlanName: (code: PlanCode | string | null | undefined) => string;
  formatPlanShortName: (code: PlanCode | string | null | undefined) => string;
  formatPlanAudience: (code: PlanCode) => string;
  formatPlanCadence: (code: PlanCode) => string;
  formatPlanFeatures: (code: PlanCode) => string[];
  formatPaymentMethod: (method: string) => string;
  formatPaymentStatus: (status: string) => string;
  formatDebtStatus: (status: string) => string;
  formatBusinessCategory: (category: string) => string;
  formatExpenseCategory: (category: string) => string;
  formatUnit: (unit: string) => string;
  formatSubStatus: (status: string) => string;
  formatAuditStatus: (status: string) => string;
  formatServerMessage: (message: string) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

function readLanguageConfirmed(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    return window.localStorage.getItem(LANGUAGE_CONFIRMED_KEY) === '1';
  } catch {
    return true;
  }
}

function readInitialLanguage(): Language {
  if (typeof window === 'undefined') return DEFAULT_LANGUAGE;
  try {
    const confirmed = window.localStorage.getItem(LANGUAGE_CONFIRMED_KEY) === '1';
    if (!confirmed) {
      // Every brand-new customer ALWAYS starts in Kiswahili first.
      return DEFAULT_LANGUAGE;
    }
    const stored = window.localStorage.getItem(LANGUAGE_STORAGE_KEY);
    if (isLanguage(stored)) return stored;
  } catch {
    // Ignore storage access errors
  }
  return DEFAULT_LANGUAGE;
}

function writeStoredLanguage(lang: Language) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LANGUAGE_STORAGE_KEY, lang);
  } catch {
    // Ignore storage access errors
  }
}

function writeLanguageConfirmed() {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LANGUAGE_CONFIRMED_KEY, '1');
  } catch {
    // Ignore storage access errors
  }
}

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState<Language>(readInitialLanguage);
  const [languageConfirmed, setLanguageConfirmed] = useState<boolean>(readLanguageConfirmed);
  const [savingLanguage, setSavingLanguage] = useState(false);

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.lang = language;
    }
  }, [language]);

  const setLanguage = useCallback((next: Language) => {
    if (!isLanguage(next)) return;
    setLanguageState(next);
    setLanguageConfirmed(true);
    writeStoredLanguage(next);
    writeLanguageConfirmed();

    // Persist preference for authenticated users so it survives logout/login and devices.
    if (auth.currentUser) {
      setSavingLanguage(true);
      api
        .updateLanguage(next)
        .catch(() => {
          // Keep instant local UI change even if background save encounters a transient error.
        })
        .finally(() => setSavingLanguage(false));
    }
  }, []);

  const confirmLanguage = useCallback(
    (next: Language) => {
      setLanguage(next);
    },
    [setLanguage],
  );

  const syncUserLanguage = useCallback((preferred?: string | null) => {
    if (isLanguage(preferred)) {
      setLanguageState(preferred);
      setLanguageConfirmed(true);
      writeStoredLanguage(preferred);
      writeLanguageConfirmed();
    } else {
      setLanguageState(DEFAULT_LANGUAGE);
      writeStoredLanguage(DEFAULT_LANGUAGE);
    }
  }, []);

  const t = useMemo(() => getTranslation(language), [language]);

  const value = useMemo<I18nContextValue>(() => {
    const dateLocale = getDateLocale(language);

    const resolvePlan = (code: PlanCode | string | null | undefined) => {
      if (code === 'free' || code === 'basic' || code === 'standard' || code === 'premium') {
        return t.plans[code];
      }
      return null;
    };

    return {
      language,
      languageConfirmed,
      confirmLanguage,
      t,
      setLanguage,
      syncUserLanguage,
      savingLanguage,
      tr: interpolate,
      formatDate: (iso) => {
        if (!iso) return t.common.noData;
        const d = new Date(iso);
        if (Number.isNaN(d.getTime())) return t.common.noData;
        try {
          return d.toLocaleDateString(dateLocale, {
            day: '2-digit',
            month: 'short',
            year: 'numeric',
          });
        } catch {
          return d.toLocaleDateString('en-GB', {
            day: '2-digit',
            month: 'short',
            year: 'numeric',
          });
        }
      },
      formatPlanName: (code) => resolvePlan(code)?.name ?? String(code ?? ''),
      formatPlanShortName: (code) => resolvePlan(code)?.shortName ?? String(code ?? ''),
      formatPlanAudience: (code) => t.plans[code].audience,
      formatPlanCadence: (code) => t.plans[code].cadence,
      formatPlanFeatures: (code) => t.plans[code].features,
      formatPaymentMethod: (method) => t.enums.paymentMethods[method] ?? method,
      formatPaymentStatus: (status) => t.enums.paymentStatuses[status] ?? status,
      formatDebtStatus: (status) => t.enums.debtStatuses[status] ?? status,
      formatBusinessCategory: (cat) => t.enums.businessCategories[cat] ?? cat,
      formatExpenseCategory: (cat) => t.enums.expenseCategories[cat] ?? cat,
      formatUnit: (unit) => t.enums.productUnits[unit] ?? unit,
      formatSubStatus: (status) => t.enums.subStatuses[status] ?? status,
      formatAuditStatus: (status) => t.enums.auditStatuses[status] ?? status,
      formatServerMessage: (message) => {
        if (message in t.serverMessages) {
          return t.serverMessages[message];
        }
        // Pattern translation for known server messages containing dynamic values
        const limitMatch = message.match(
          /^Your (.+) allows up to (\d+) products\. Upgrade your plan in Subscription to add more\.$/,
        );
        if (limitMatch && language === 'sw') {
          return `Mpango wako wa sasa unaruhusu hadi bidhaa ${limitMatch[2]}. Pandisha mpango wako kwenye Usajili ili kuongeza zaidi.`;
        }
        const stockMatch = message.match(
          /^Insufficient stock for (.+)\. Available: (\d+) (.+)\.$/,
        );
        if (stockMatch && language === 'sw') {
          return `Mzigo hautoshi kwa ${stockMatch[1]}. Zilizopo: ${stockMatch[2]} ${t.enums.productUnits[stockMatch[3]] ?? stockMatch[3]}.`;
        }
        const interestMatch = message.match(
          /^Upgrade interest for the (.+) has been saved\./,
        );
        if (interestMatch && language === 'sw') {
          const planMap: Record<string, string> = {
            'Basic Plan': t.plans.basic.name,
            'Standard Plan': t.plans.standard.name,
            'Premium Plan': t.plans.premium.name,
          };
          const translatedPlan = planMap[interestMatch[1]] ?? interestMatch[1];
          return interpolate(t.subscription.requestSavedMsg, { plan: translatedPlan });
        }
        return message;
      },
    };
  }, [language, languageConfirmed, confirmLanguage, t, setLanguage, syncUserLanguage, savingLanguage]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    throw new Error('useI18n must be used within a LanguageProvider');
  }
  return ctx;
}

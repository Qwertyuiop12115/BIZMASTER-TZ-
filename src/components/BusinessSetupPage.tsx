import { useState, type ChangeEvent, type FormEvent } from 'react';
import { Building2, LogOut, ShieldCheck, Upload, X } from 'lucide-react';
import { BizmasterLogo } from './Logo';
import { LanguageSelector } from './LanguageSelector';
import { AlertBanner, inputClass, labelClass } from './UiPrimitives';
import { BUSINESS_CATEGORIES } from '../shared/plans';
import { api, type BusinessRecord, type SubscriptionRecord } from '../lib/api';
import { useI18n } from '../lib/i18nContext';

interface BusinessSetupPageProps {
  userEmail: string;
  userName: string;
  userPhone?: string;
  isAdmin?: boolean;
  onOpenAdmin?: () => void;
  onComplete: (business: BusinessRecord, subscription: SubscriptionRecord) => void;
  onLogout: () => void;
}

const MAX_LOGO_BYTES = 950_000;
const ALLOWED_MIME = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];

export function BusinessSetupPage({
  userEmail,
  userName,
  userPhone = '',
  isAdmin = false,
  onOpenAdmin,
  onComplete,
  onLogout,
}: BusinessSetupPageProps) {
  const { t, formatBusinessCategory, formatServerMessage } = useI18n();
  const [name, setName] = useState('');
  const [category, setCategory] = useState<string>(BUSINESS_CATEGORIES[0]);
  const [phone, setPhone] = useState(userPhone);
  const [location, setLocation] = useState('');
  const [logoDataUrl, setLogoDataUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleLogoChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    if (!ALLOWED_MIME.includes(file.type)) {
      setError(t.setup.validationLogoType);
      return;
    }
    if (file.size > MAX_LOGO_BYTES) {
      setError(t.common.imageSizeError);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setLogoDataUrl(reader.result);
      }
    };
    reader.onerror = () => setError(t.common.imageReadError);
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (name.trim().length < 2) {
      setError(t.setup.validationName);
      return;
    }
    if (phone.trim().length < 6) {
      setError(t.setup.validationPhone);
      return;
    }
    if (location.trim().length < 2) {
      setError(t.setup.validationLocation);
      return;
    }

    setSaving(true);
    try {
      const result = await api.setupBusiness({
        name: name.trim(),
        category,
        phone: phone.trim(),
        location: location.trim(),
        logoDataUrl,
      });
      onComplete(result.business, result.subscription);
    } catch (err) {
      setError(
        err instanceof Error ? formatServerMessage(err.message) : t.setup.saveError,
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-3 px-4 sm:px-6">
          <BizmasterLogo />
          <div className="flex items-center gap-2 sm:gap-3">
            <span className="hidden text-sm text-slate-600 md:inline">
              {userName || userEmail}
            </span>
            <LanguageSelector compact />
            {isAdmin && onOpenAdmin && (
              <button
                type="button"
                onClick={onOpenAdmin}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B1F3A] px-3 py-1.5 text-sm font-medium text-emerald-300 transition-colors hover:bg-[#132C50] whitespace-nowrap shrink-0"
              >
                <ShieldCheck className="h-4 w-4" />
                <span className="hidden sm:inline">{t.nav.adminDashboard}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <LogOut className="h-4 w-4" />
              <span className="hidden sm:inline">{t.common.logout}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 py-10 sm:px-6 lg:py-14">
        <div className="mb-8">
          <p className="text-sm font-medium text-[#047857]">{t.setup.stepLabel}</p>
          <h1 className="mt-2 font-display text-3xl font-bold tracking-tight text-[#0B1F3A]">
            {t.setup.title}
          </h1>
          <p className="mt-2 text-sm text-slate-600">{t.setup.subtitle}</p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8"
        >
          {error && (
            <div className="mb-6">
              <AlertBanner type="error" message={error} onDismiss={() => setError(null)} />
            </div>
          )}

          {/* Logo Upload */}
          <div className="mb-6 flex flex-col gap-4 border-b border-slate-100 pb-6 sm:flex-row sm:items-center">
            <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
              {logoDataUrl ? (
                <img
                  src={logoDataUrl}
                  alt={t.setup.logoPreviewAlt}
                  className="h-full w-full object-cover"
                />
              ) : (
                <Building2 className="h-8 w-8 text-slate-400" />
              )}
            </div>
            <div className="flex-1">
              <p className="text-sm font-medium text-[#0B1F3A]">
                {t.setup.logoLabel}{' '}
                <span className="font-normal text-slate-500">{t.common.optional}</span>
              </p>
              <p className="mt-0.5 text-xs text-slate-500">{t.common.logoRequirements}</p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-[#0B1F3A] transition-colors hover:bg-slate-50">
                  <Upload className="h-3.5 w-3.5" />
                  {logoDataUrl ? t.setup.changeLogo : t.setup.uploadLogo}
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    onChange={handleLogoChange}
                    className="sr-only"
                  />
                </label>
                {logoDataUrl && (
                  <button
                    type="button"
                    onClick={() => setLogoDataUrl(null)}
                    className="inline-flex items-center gap-1 rounded-lg px-2.5 py-2 text-xs font-medium text-red-700 hover:bg-red-50"
                  >
                    <X className="h-3.5 w-3.5" />
                    {t.common.remove}
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="grid gap-5 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label htmlFor="biz-name" className={labelClass}>
                {t.setup.businessName}
              </label>
              <input
                id="biz-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={t.setup.businessNamePlaceholder}
                className={inputClass}
              />
            </div>

            <div>
              <label htmlFor="biz-category" className={labelClass}>
                {t.setup.businessCategory}
              </label>
              <select
                id="biz-category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className={inputClass}
              >
                {BUSINESS_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {formatBusinessCategory(cat)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="biz-phone" className={labelClass}>
                {t.setup.businessPhone}
              </label>
              <input
                id="biz-phone"
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder={t.setup.businessPhonePlaceholder}
                className={inputClass}
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="biz-location" className={labelClass}>
                {t.setup.businessLocation}
              </label>
              <input
                id="biz-location"
                type="text"
                required
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder={t.setup.businessLocationPlaceholder}
                className={inputClass}
              />
            </div>
          </div>

          <div className="mt-8 flex flex-col items-start justify-between gap-4 border-t border-slate-100 pt-6 sm:flex-row sm:items-center">
            <p className="text-xs text-slate-500">{t.setup.currencyNote}</p>
            <button
              type="submit"
              disabled={saving}
              className="w-full rounded-xl bg-[#051328] px-6 py-2.5 text-sm font-extrabold text-[#84CC16] transition-colors hover:bg-[#0B1F3A] disabled:opacity-60 sm:w-auto whitespace-nowrap shrink-0"
            >
              {saving ? t.common.savingWorkspace : t.setup.completeButton}
            </button>
          </div>
        </form>
      </main>
    </div>
  );
}

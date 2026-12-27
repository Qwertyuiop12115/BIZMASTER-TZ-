import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Building2,
  Mail,
  MessageCircle,
  Trash2,
  Upload,
  UserCheck,
  UserPlus,
  Users,
  UserX,
  X,
} from 'lucide-react';
import {
  api,
  type BusinessRecord,
  type StaffMemberRecord,
  type UserProfile,
} from '../lib/api';
import { BUSINESS_CATEGORIES } from '../shared/plans';
import { SUPPORTED_LANGUAGES, type Language } from '../shared/i18n';
import { useI18n } from '../lib/i18nContext';
import { AlertBanner, ConfirmModal, inputClass, labelClass } from './UiPrimitives';

interface SettingsViewProps {
  user: UserProfile;
  business: BusinessRecord;
  onUpdated: (user: UserProfile, business: BusinessRecord) => void;
}

const MAX_LOGO_BYTES = 950_000;
const ALLOWED_MIME = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];

export function SettingsView({ user, business, onUpdated }: SettingsViewProps) {
  const {
    t,
    language,
    setLanguage,
    formatBusinessCategory,
    formatServerMessage,
  } = useI18n();

  const [fullName, setFullName] = useState(user.fullName);
  const [accountPhone, setAccountPhone] = useState(user.phone || business.phone || '');
  const [name, setName] = useState(business.name);
  const [category, setCategory] = useState(business.category);
  const [phone, setPhone] = useState(business.phone);
  const [location, setLocation] = useState(business.location);
  const [logoDataUrl, setLogoDataUrl] = useState<string | null>(business.logoDataUrl);
  const [saving, setSaving] = useState(false);
  const isSw = language === 'sw';
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Staff / Cashier accounts state
  const [staffMembers, setStaffMembers] = useState<StaffMemberRecord[]>([]);
  const [usedSeats, setUsedSeats] = useState(1);
  const [userLimit, setUserLimit] = useState(1);
  const [staffLoading, setStaffLoading] = useState(true);
  const [staffName, setStaffName] = useState('');
  const [staffEmail, setStaffEmail] = useState('');
  const [staffSaving, setStaffSaving] = useState(false);
  const [staffFeedback, setStaffFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [removeTarget, setRemoveTarget] = useState<StaffMemberRecord | null>(null);
  const [removingStaff, setRemovingStaff] = useState(false);

  const loadStaff = useCallback(async () => {
    setStaffLoading(true);
    try {
      const res = await api.getStaff();
      setStaffMembers(res.members);
      setUsedSeats(res.usedSeats);
      setUserLimit(res.userLimit);
    } catch {
      // keep existing state silently if unavailable offline
    } finally {
      setStaffLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadStaff();
  }, [loadStaff]);

  const handleAddStaff = async (e: FormEvent) => {
    e.preventDefault();
    setStaffFeedback(null);
    setStaffSaving(true);
    try {
      const res = await api.addStaff({
        fullName: staffName.trim(),
        email: staffEmail.trim().toLowerCase(),
      });
      setStaffName('');
      setStaffEmail('');
      setStaffFeedback({
        type: 'success',
        text: res.reactivated
          ? isSw
            ? `${res.member.email} amewashwa tena kama muuzaji.`
            : `${res.member.email} has been reactivated.`
          : isSw
            ? `Muuzaji ${res.member.fullName || res.member.email} ameongezwa.`
            : `Cashier ${res.member.fullName || res.member.email} added.`,
      });
      await loadStaff();
    } catch (err) {
      setStaffFeedback({
        type: 'error',
        text:
          err instanceof Error
            ? formatServerMessage(err.message)
            : isSw
              ? 'Imeshindikana kuongeza muuzaji.'
              : 'Unable to add staff member.',
      });
    } finally {
      setStaffSaving(false);
    }
  };

  const handleToggleStaff = async (member: StaffMemberRecord) => {
    setStaffFeedback(null);
    const nextStatus = member.status === 'active' ? 'disabled' : 'active';
    try {
      await api.updateStaffStatus(member.id, nextStatus);
      await loadStaff();
    } catch (err) {
      setStaffFeedback({
        type: 'error',
        text:
          err instanceof Error
            ? formatServerMessage(err.message)
            : isSw
              ? 'Imeshindikana kubadilisha hali.'
              : 'Unable to update staff status.',
      });
    }
  };

  const handleRemoveStaff = async () => {
    if (!removeTarget) return;
    setRemovingStaff(true);
    try {
      await api.removeStaff(removeTarget.id);
      setRemoveTarget(null);
      await loadStaff();
    } catch (err) {
      setStaffFeedback({
        type: 'error',
        text:
          err instanceof Error
            ? formatServerMessage(err.message)
            : isSw
              ? 'Imeshindikana kumwondoa muuzaji.'
              : 'Unable to remove staff member.',
      });
    } finally {
      setRemovingStaff(false);
    }
  };

  const handleLogoChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!ALLOWED_MIME.includes(file.type)) {
      setFeedback({ type: 'error', text: t.common.imageFormatError });
      return;
    }
    if (file.size > MAX_LOGO_BYTES) {
      setFeedback({ type: 'error', text: t.common.imageSizeError });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setLogoDataUrl(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setSaving(true);
    try {
      const [profileRes, bizRes] = await Promise.all([
        fullName.trim().length >= 2
          ? api.updateProfile(fullName.trim(), accountPhone.trim() || undefined)
          : Promise.resolve({ user }),
        api.updateBusiness({
          name: name.trim(),
          category,
          phone: phone.trim(),
          location: location.trim(),
          logoDataUrl,
        }),
      ]);
      onUpdated(profileRes.user, bizRes.business);
      setFeedback({ type: 'success', text: t.settings.savedSuccess });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? formatServerMessage(err.message) : t.settings.saveError,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-[#0B1F3A]">
          {t.settings.title}
        </h1>
        <p className="mt-1 text-sm text-slate-600">{t.settings.subtitle}</p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="space-y-6 rounded-xl border border-slate-200 bg-white p-6 sm:p-8"
      >
        {feedback && (
          <AlertBanner
            type={feedback.type}
            message={feedback.text}
            onDismiss={() => setFeedback(null)}
          />
        )}

        {/* Logo */}
        <div className="flex flex-col gap-4 border-b border-slate-100 pb-6 sm:flex-row sm:items-center">
          <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
            {logoDataUrl ? (
              <img
                src={logoDataUrl}
                alt={t.settings.logoAlt}
                className="h-full w-full object-cover"
              />
            ) : (
              <Building2 className="h-8 w-8 text-slate-400" />
            )}
          </div>
          <div>
            <p className="text-sm font-medium text-[#0B1F3A]">{t.settings.logoTitle}</p>
            <p className="mt-0.5 text-xs text-slate-500">{t.common.logoRequirements}</p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-[#0B1F3A] hover:bg-slate-50">
                <Upload className="h-3.5 w-3.5" />
                {logoDataUrl ? t.settings.replaceLogo : t.settings.uploadLogo}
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
          <div>
            <label htmlFor="set-owner" className={labelClass}>
              {t.settings.ownerFullName}
            </label>
            <input
              id="set-owner"
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="set-email" className={labelClass}>
              {t.settings.accountEmail}
            </label>
            <input
              id="set-email"
              type="email"
              disabled
              value={user.email}
              className={`${inputClass} bg-slate-50 text-slate-500`}
            />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="set-account-phone" className={labelClass}>
              {isSw ? 'Namba ya simu ya kuingia (Akaunti)' : 'Account login phone number'}
            </label>
            <input
              id="set-account-phone"
              type="tel"
              value={accountPhone}
              onChange={(e) => setAccountPhone(e.target.value)}
              placeholder="mf. 0616085714 au 0712345678"
              className={inputClass}
            />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="set-biz-name" className={labelClass}>
              {t.settings.businessName}
            </label>
            <input
              id="set-biz-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="set-biz-cat" className={labelClass}>
              {t.settings.businessCategory}
            </label>
            <select
              id="set-biz-cat"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className={inputClass}
            >
              {BUSINESS_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {formatBusinessCategory(c)}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="set-biz-phone" className={labelClass}>
              {t.settings.phoneNumber}
            </label>
            <input
              id="set-biz-phone"
              type="tel"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className={inputClass}
            />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="set-biz-loc" className={labelClass}>
              {t.settings.businessLocation}
            </label>
            <input
              id="set-biz-loc"
              type="text"
              required
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              className={inputClass}
            />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="set-lang" className={labelClass}>
              {t.settings.languageLabel}
            </label>
            <select
              id="set-lang"
              value={language}
              onChange={(e) => setLanguage(e.target.value as Language)}
              className={inputClass}
            >
              {SUPPORTED_LANGUAGES.map((lang) => (
                <option key={lang.code} value={lang.code}>
                  {lang.label}
                </option>
              ))}
            </select>
            <p className="mt-1.5 text-xs text-slate-500">{t.settings.languageHelp}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-5">
          <p className="text-xs text-slate-500">{t.settings.defaultCurrency}</p>
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-[#047857] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#065f46] disabled:opacity-60"
          >
            {saving ? t.common.saving : t.common.saveChanges}
          </button>
        </div>
      </form>

      {/* Staff / Cashier Accounts */}
      <section className="space-y-5 rounded-xl border border-slate-200 bg-white p-6 sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-[#047857]">
              <Users className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-base font-semibold text-[#0B1F3A]">
                {isSw ? 'Wauzaji / Wafanyakazi (Cashier Mode)' : 'Staff / Cashiers'}
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                {isSw
                  ? 'Mpe muuzaji ruhusa ya kuuza na kuona bidhaa pekee bila kuona faida, mtaji, ripoti, wala kufuta mauzo.'
                  : 'Let cashiers record sales and view stock without seeing profit, buying prices, reports, or delete controls.'}
              </p>
            </div>
          </div>
          <span className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 font-mono text-xs font-semibold text-[#0B1F3A] tabular-nums whitespace-nowrap">
            {isSw ? `Nafasi: ${usedSeats}/${userLimit}` : `Seats: ${usedSeats}/${userLimit}`}
          </span>
        </div>

        {staffFeedback && (
          <AlertBanner
            type={staffFeedback.type}
            message={staffFeedback.text}
            onDismiss={() => setStaffFeedback(null)}
          />
        )}

        <form onSubmit={handleAddStaff} className="grid gap-3 sm:grid-cols-12">
          <div className="sm:col-span-4">
            <label htmlFor="staff-name" className="sr-only">
              {isSw ? 'Jina la Muuzaji' : 'Cashier Name'}
            </label>
            <input
              id="staff-name"
              type="text"
              required
              value={staffName}
              onChange={(e) => setStaffName(e.target.value)}
              placeholder={isSw ? 'Jina la muuzaji' : 'Cashier full name'}
              className={inputClass}
            />
          </div>
          <div className="sm:col-span-5">
            <label htmlFor="staff-email" className="sr-only">
              {isSw ? 'Barua pepe' : 'Email'}
            </label>
            <input
              id="staff-email"
              type="email"
              required
              value={staffEmail}
              onChange={(e) => setStaffEmail(e.target.value)}
              placeholder={isSw ? 'Barua pepe ya muuzaji' : 'Cashier email'}
              className={inputClass}
            />
          </div>
          <div className="sm:col-span-3">
            <button
              type="submit"
              disabled={staffSaving || usedSeats >= userLimit}
              className="inline-flex h-full min-h-[42px] w-full items-center justify-center gap-1.5 rounded-xl bg-[#051328] px-4 py-2 text-sm font-bold text-[#84CC16] transition-colors hover:bg-[#0B1F3A] disabled:opacity-50"
            >
              <UserPlus className="h-4 w-4 shrink-0" />
              {staffSaving ? t.common.saving : isSw ? 'Ongeza' : 'Add'}
            </button>
          </div>
        </form>

        <p className="text-xs text-slate-500">
          {isSw
            ? 'Muuzaji aingie kwa barua pepe (na nenosiri) inayofanana na uliyoiweka hapa. Kama nafasi zimejaa, panda mpango wako kwenye Usajili.'
            : 'Cashiers should sign in with the email and password matching their invite. Upgrade your plan in Subscription if you need more seats.'}
        </p>

        {staffLoading ? (
          <div className="h-14 animate-pulse rounded-lg bg-slate-100" />
        ) : staffMembers.length === 0 ? (
          <p className="rounded-lg border border-dashed border-slate-200 bg-slate-50 px-4 py-5 text-center text-xs text-slate-500">
            {isSw
              ? 'Bado hujaongeza muuzaji yeyote.'
              : 'No cashiers added yet.'}
          </p>
        ) : (
          <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
            {staffMembers.map((member) => {
              const active = member.status === 'active';
              return (
                <li
                  key={member.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium text-[#0B1F3A]">
                      {member.fullName || member.email}
                    </p>
                    <p className="truncate text-xs text-slate-500">
                      {member.email} ·{' '}
                      <span className={active ? 'text-[#047857]' : 'text-slate-400'}>
                        {active
                          ? isSw
                            ? 'Inatumika'
                            : 'Active'
                          : isSw
                            ? 'Imezimwa'
                            : 'Disabled'}
                      </span>
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void handleToggleStaff(member)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-[#0B1F3A] hover:bg-slate-50"
                      title={active ? (isSw ? 'Zima' : 'Disable') : isSw ? 'Washa' : 'Enable'}
                    >
                      {active ? (
                        <>
                          <UserX className="h-3.5 w-3.5 text-amber-700" />
                          {isSw ? 'Zima' : 'Disable'}
                        </>
                      ) : (
                        <>
                          <UserCheck className="h-3.5 w-3.5 text-[#047857]" />
                          {isSw ? 'Washa' : 'Enable'}
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => setRemoveTarget(member)}
                      className="rounded-lg border border-red-200 bg-red-50 p-1.5 text-red-700 hover:bg-red-100"
                      aria-label={isSw ? `Ondoa ${member.email}` : `Remove ${member.email}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* WhatsApp & Email Customer Support Card */}
      <div className="rounded-2xl border border-[#051328]/15 bg-[#051328] p-6 text-white shadow-sm">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#84CC16] text-[#051328]">
              <MessageCircle className="h-5 w-5" />
            </div>
            <div>
              <p className="font-display text-base font-bold text-white">
                {isSw ? 'Msaada wa Wateja (Customer Support)' : 'Customer Support'}
              </p>
              <p className="mt-0.5 text-xs text-slate-300">
                {isSw
                  ? 'Unahitaji msaada wa matumizi, usajili au malipo ya HaloPesa? Wasiliana nasi moja kwa moja:'
                  : 'Need help with setup, billing, or HaloPesa payments? Reach us directly:'}
              </p>
              <p className="mt-1.5 font-mono text-sm font-semibold text-[#84CC16] tabular-nums">
                WhatsApp: +255 616 085 714
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <a
              href={`https://wa.me/255616085714?text=${encodeURIComponent(
                `Habari BIZMASTER TZ, nahitaji msaada kuhusu duka langu "${business.name}".`,
              )}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-xl bg-[#16A34A] px-4 py-2.5 text-xs font-bold text-white transition-colors hover:bg-[#15803D] whitespace-nowrap"
            >
              <MessageCircle className="h-4 w-4" />
              {isSw ? 'Fungua WhatsApp' : 'Chat on WhatsApp'}
            </a>
            <a
              href="mailto:ahmadiseif12@gmail.com"
              className="inline-flex items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-3.5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-white/20 whitespace-nowrap"
            >
              <Mail className="h-4 w-4" />
              {isSw ? 'Barua Pepe' : 'Email'}
            </a>
          </div>
        </div>
      </div>

      {/* Privacy Policy */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-6 py-4">
        <div>
          <p className="text-sm font-medium text-[#0B1F3A]">
            {isSw ? 'Sera ya Faragha & Usalama' : 'Privacy Policy & Security'}
          </p>
          <p className="text-xs text-slate-500">
            {isSw
              ? 'Soma jinsi BIZMASTER TZ inavyolinda data za biashara yako.'
              : 'Read how BIZMASTER TZ protects your business data.'}
          </p>
        </div>
        <a
          href="/privacy"
          className="rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-semibold text-[#0B1F3A] transition-colors hover:bg-slate-50 whitespace-nowrap"
        >
          {isSw ? 'Fungua Sera' : 'View Policy'}
        </a>
      </div>

      <ConfirmModal
        open={Boolean(removeTarget)}
        title={isSw ? 'Ondoa Muuzaji?' : 'Remove Cashier?'}
        message={
          isSw
            ? `Una uhakika unataka kumwondoa ${removeTarget?.fullName || removeTarget?.email || ''} kwenye duka lako?`
            : `Are you sure you want to remove ${removeTarget?.fullName || removeTarget?.email || ''} from your shop?`
        }
        busy={removingStaff}
        onCancel={() => setRemoveTarget(null)}
        onConfirm={() => void handleRemoveStaff()}
      />
    </div>
  );
}

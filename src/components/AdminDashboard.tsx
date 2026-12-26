import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  BarChart3,
  Building2,
  CheckCircle2,
  CreditCard,
  Download,
  Eye,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
  RefreshCw,
  Search,
  Settings,
  ShieldCheck,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  adminApi,
  type AdminBroadcastRecord,
  type AdminBusinessDetailPayload,
  type AdminBusinessRow,
  type AdminOverviewPayload,
  type AdminPaymentRecord,
  type AdminPlatformMetrics,
  type AdminSettingsPayload,
  type AdminUserRow,
} from '../lib/adminApi';
import { useI18n } from '../lib/i18nContext';
import { formatTZS, PAYMENT_METHODS, PLAN_BY_CODE, type PlanCode } from '../shared/plans';
import { LanguageSelector } from './LanguageSelector';
import { BizmasterLogo } from './Logo';
import { TutorialsView } from './TutorialsView';
import { AdminBroadcastView } from './AdminBroadcastView';
import type { NavSection } from './AppShell';
import { AlertBanner, inputClass, labelClass, Modal, TableSkeleton } from './UiPrimitives';

type AdminTab =
  | 'overview'
  | 'businesses'
  | 'users'
  | 'subscriptions'
  | 'reports'
  | 'announcements'
  | 'tutorials'
  | 'settings';

const ADMIN_NAV_ITEMS: { id: AdminTab; icon: typeof LayoutDashboard }[] = [
  { id: 'overview', icon: LayoutDashboard },
  { id: 'businesses', icon: Building2 },
  { id: 'users', icon: Users },
  { id: 'subscriptions', icon: CreditCard },
  { id: 'reports', icon: BarChart3 },
  { id: 'announcements', icon: Megaphone },
  { id: 'tutorials', icon: GraduationCap },
  { id: 'settings', icon: Settings },
];

function escapeCsvCell(value: unknown): string {
  const str = String(value ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function downloadCsv(filename: string, rows: unknown[][]) {
  const content = rows.map((row) => row.map(escapeCsvCell).join(',')).join('\r\n');
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

interface AdminDashboardProps {
  onBackToApp: (targetSection?: NavSection) => void;
  onLogout: () => void;
  hasBusiness: boolean;
}

export function AdminDashboard({
  onBackToApp,
  onLogout,
  hasBusiness,
}: AdminDashboardProps) {
  const {
    language,
    t,
    tr,
    formatDate,
    formatPlanName,
    formatPlanShortName,
    formatPaymentMethod,
    formatBusinessCategory,
    formatSubStatus,
    formatAuditStatus,
    formatServerMessage,
  } = useI18n();

  const [tab, setTab] = useState<AdminTab>('overview');
  const [drawerOpen, setDrawerOpen] = useState(false);

  const [overviewData, setOverviewData] = useState<AdminOverviewPayload | null>(null);
  const [businesses, setBusinesses] = useState<AdminBusinessRow[]>([]);
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [subscriptions, setSubscriptions] = useState<AdminBusinessRow[]>([]);
  const [payments, setPayments] = useState<AdminPaymentRecord[]>([]);
  const [platformMetrics, setPlatformMetrics] = useState<AdminPlatformMetrics | null>(null);
  const [settingsData, setSettingsData] = useState<AdminSettingsPayload | null>(null);
  const [broadcasts, setBroadcasts] = useState<AdminBroadcastRecord[]>([]);

  const [loading, setLoading] = useState(true);
  const [accessDenied, setAccessDenied] = useState<string | null>(null);
  const [accessDeniedCode, setAccessDeniedCode] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [bizSearch, setBizSearch] = useState('');
  const [bizPlanFilter, setBizPlanFilter] = useState('all');
  const [userSearch, setUserSearch] = useState('');
  const [subPlanFilter, setSubPlanFilter] = useState('all');

  // Business detail modal state
  const [detailTargetId, setDetailTargetId] = useState<number | null>(null);
  const [detailData, setDetailData] = useState<AdminBusinessDetailPayload | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);

  // Approve modal state
  const [approveTarget, setApproveTarget] = useState<AdminBusinessRow | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<string>(PAYMENT_METHODS[1]); // M-Pesa
  const [paymentRef, setPaymentRef] = useState('');
  const [durationMonths, setDurationMonths] = useState(1);
  const [approveNotes, setApproveNotes] = useState('');
  const [paymentConfirmed, setPaymentConfirmed] = useState(false);
  const [approving, setApproving] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  // Reject modal state
  const [rejectTarget, setRejectTarget] = useState<AdminBusinessRow | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [rejecting, setRejecting] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    setAccessDenied(null);
    setAccessDeniedCode(null);
    try {
      const [ov, bizRes, userRes, subRes, repRes, setRes, bcRes] = await Promise.all([
        adminApi.getOverview(),
        adminApi.getBusinesses(),
        adminApi.getUsers(),
        adminApi.getSubscriptions(),
        adminApi.getReports(),
        adminApi.getSettings(),
        adminApi.getBroadcasts(),
      ]);
      setOverviewData(ov);
      setBusinesses(bizRes.businesses);
      setUsers(userRes.users);
      setSubscriptions(subRes.subscriptions);
      setPayments(subRes.payments);
      setPlatformMetrics(repRes.platformMetrics);
      setSettingsData(setRes);
      setBroadcasts(bcRes.broadcasts);
    } catch (err) {
      const typedErr = err as { status?: number; code?: string };
      const status = typedErr?.status;
      if (status === 403 || status === 401) {
        setAccessDeniedCode(typedErr?.code ?? null);
        setAccessDenied(
          err instanceof Error
            ? formatServerMessage(err.message)
            : t.admin.accessDeniedDefault,
        );
      } else {
        setError(
          err instanceof Error ? formatServerMessage(err.message) : t.admin.errLoadConsole,
        );
      }
    } finally {
      setLoading(false);
    }
  }, [formatServerMessage, t.admin.accessDeniedDefault, t.admin.errLoadConsole]);

  const openBusinessDetail = async (businessId: number) => {
    setDetailTargetId(businessId);
    setDetailData(null);
    setDetailError(null);
    setDetailLoading(true);
    try {
      const detail = await adminApi.getBusinessDetail(businessId);
      setDetailData(detail);
    } catch (err) {
      setDetailError(
        err instanceof Error ? formatServerMessage(err.message) : t.admin.errLoadConsole,
      );
    } finally {
      setDetailLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const filteredBusinesses = useMemo(() => {
    const q = bizSearch.trim().toLowerCase();
    return businesses.filter((b) => {
      if (bizPlanFilter === 'pending' && !b.pendingUpgradePlan) return false;
      if (bizPlanFilter !== 'all' && bizPlanFilter !== 'pending' && b.planCode !== bizPlanFilter) {
        return false;
      }
      if (!q) return true;
      return (
        b.name.toLowerCase().includes(q) ||
        b.ownerName.toLowerCase().includes(q) ||
        b.ownerEmail.toLowerCase().includes(q) ||
        b.phone.toLowerCase().includes(q) ||
        b.location.toLowerCase().includes(q)
      );
    });
  }, [businesses, bizSearch, bizPlanFilter]);

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) =>
        u.email.toLowerCase().includes(q) ||
        u.fullName.toLowerCase().includes(q) ||
        (u.businessName ?? '').toLowerCase().includes(q),
    );
  }, [users, userSearch]);

  const pendingUpgrades = useMemo(
    () => subscriptions.filter((s) => s.pendingUpgradePlan !== null),
    [subscriptions],
  );

  const filteredSubscriptions = useMemo(() => {
    if (subPlanFilter === 'pending') return pendingUpgrades;
    if (subPlanFilter === 'all') return subscriptions;
    return subscriptions.filter((s) => s.planCode === subPlanFilter);
  }, [subscriptions, pendingUpgrades, subPlanFilter]);

  const localizedPlanBreakdown = useMemo(() => {
    if (!overviewData) return [];
    return overviewData.overview.planBreakdown.map((item) => {
      const code = String(item.plan).toLowerCase();
      return {
        ...item,
        label: formatPlanShortName(code),
      };
    });
  }, [overviewData, formatPlanShortName]);

  const openApprove = (row: AdminBusinessRow) => {
    setApproveTarget(row);
    setPaymentMethod(PAYMENT_METHODS[1]);
    setPaymentRef('');
    setDurationMonths(1);
    setApproveNotes('');
    setPaymentConfirmed(false);
    setModalError(null);
  };

  const handleApproveSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!approveTarget) return;
    setModalError(null);
    if (!paymentConfirmed) {
      setModalError(t.admin.errConfirmPayment);
      return;
    }
    if (paymentRef.trim().length < 4) {
      setModalError(t.admin.errRefLength);
      return;
    }
    setApproving(true);
    try {
      const res = await adminApi.approveUpgrade(approveTarget.id, {
        paymentConfirmed: true,
        paymentMethod,
        paymentReference: paymentRef.trim(),
        durationMonths,
        notes: approveNotes.trim(),
      });
      setApproveTarget(null);
      setFeedback({ type: 'success', text: formatServerMessage(res.message) });
      await loadAll();
    } catch (err) {
      setModalError(
        err instanceof Error ? formatServerMessage(err.message) : t.admin.errApprove,
      );
    } finally {
      setApproving(false);
    }
  };

  const handleRejectSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!rejectTarget) return;
    setModalError(null);
    setRejecting(true);
    try {
      const res = await adminApi.rejectUpgrade(rejectTarget.id, rejectReason.trim());
      setRejectTarget(null);
      setRejectReason('');
      setFeedback({ type: 'success', text: formatServerMessage(res.message) });
      await loadAll();
    } catch (err) {
      setModalError(
        err instanceof Error ? formatServerMessage(err.message) : t.admin.errReject,
      );
    } finally {
      setRejecting(false);
    }
  };

  const exportBusinessesCsv = () => {
    downloadCsv('bizmaster-tz-admin-businesses.csv', [
      t.admin.csvBusinessesHeaders,
      ...businesses.map((b) => [
        b.id,
        b.name,
        formatBusinessCategory(b.category),
        b.ownerName,
        b.ownerEmail,
        b.phone,
        b.location,
        formatPlanName(b.planCode),
        formatSubStatus(b.subscriptionStatus),
        b.productCount,
        formatDate(b.expiresAt),
        formatDate(b.createdAt),
      ]),
    ]);
  };

  const exportUsersCsv = () => {
    downloadCsv('bizmaster-tz-admin-users.csv', [
      t.admin.csvUsersHeaders,
      ...users.map((u) => [
        u.id,
        u.fullName,
        u.email,
        u.businessName ?? t.admin.csvUsersNoBiz,
        u.planCode ? formatPlanName(u.planCode) : t.common.noData,
        formatDate(u.createdAt),
      ]),
    ]);
  };

  const exportSubscriptionsCsv = () => {
    downloadCsv('bizmaster-tz-admin-payments.csv', [
      t.admin.csvPaymentsHeaders,
      ...payments.map((p) => [
        p.id,
        p.businessName,
        p.ownerEmail ?? '',
        formatPlanName(p.planCode),
        p.amountTzs,
        p.durationMonths ?? '',
        formatPaymentMethod(p.paymentMethod),
        p.paymentReference,
        formatAuditStatus(p.status),
        p.verifiedByEmail,
        formatDate(p.verifiedAt),
        p.notes ?? '',
      ]),
    ]);
  };

  const formatDurationOption = (months: number) =>
    months === 1 ? t.common.monthSingular : tr(t.common.monthsPlural, { count: months });

  if (accessDenied) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#061325] px-4 py-10">
        <div className="w-full max-w-md rounded-xl border border-white/10 bg-[#0B1F3A] p-8 text-white">
          <div className="flex items-center justify-between gap-3">
            <BizmasterLogo variant="light" />
            <LanguageSelector variant="dark" compact />
          </div>
          <div className="mt-6 flex items-center gap-2.5 text-red-300">
            <XCircle className="h-5 w-5 shrink-0" />
            <h1 className="font-display text-xl font-bold">{t.admin.accessDeniedTitle}</h1>
          </div>
          <p className="mt-3 text-sm leading-relaxed text-slate-300">
            {formatServerMessage(accessDenied)}
          </p>
          {accessDeniedCode === 'ADMIN_NOT_CONFIGURED' ? (
            <p className="mt-3 rounded-lg border border-amber-400/30 bg-amber-500/10 p-3 text-xs leading-relaxed text-amber-100">
              {t.admin.accessDeniedHintPrefix}{' '}
              <code className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-white">
                ADMIN_EMAIL
              </code>{' '}
              {t.admin.accessDeniedHintSuffix}
            </p>
          ) : (
            <p className="mt-3 text-xs leading-relaxed text-slate-400">
              {t.admin.accessDeniedDefault}
            </p>
          )}
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onBackToApp()}
              className="flex-1 rounded-lg bg-[#059669] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#047857] whitespace-nowrap"
            >
              {hasBusiness ? t.admin.goToDashboard : t.admin.backToHome}
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="rounded-lg border border-white/20 px-4 py-2.5 text-sm font-medium text-white hover:bg-white/10 whitespace-nowrap"
            >
              {t.common.logout}
            </button>
          </div>
        </div>
      </div>
    );
  }

  const activeLabel = t.admin.tabs[tab];

  const SidebarBody = (
    <div className="flex h-full flex-col bg-[#061325] text-slate-200">
      <div className="flex h-16 items-center justify-between border-b border-white/10 px-5">
        <BizmasterLogo variant="light" />
        <button
          type="button"
          onClick={() => setDrawerOpen(false)}
          className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 lg:hidden"
          aria-label={t.admin.closeAdminSidebar}
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="border-b border-white/10 px-5 py-4">
        <div className="flex items-center gap-2 text-xs font-medium text-emerald-400">
          <ShieldCheck className="h-4 w-4 shrink-0" />
          <span>{t.admin.platformAdmin}</span>
        </div>
        <p className="mt-1 truncate text-xs text-slate-400">
          {overviewData?.admin.email || t.admin.verifyingAdmin}
        </p>
      </div>

      <nav aria-label={t.admin.adminNavAria} className="flex-1 overflow-y-auto px-3 py-4">
        <ul className="space-y-1">
          {ADMIN_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => {
                    setTab(item.id);
                    setDrawerOpen(false);
                  }}
                  className={`flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[#047857] text-white'
                      : 'text-slate-300 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <Icon className="h-4 w-4 shrink-0" />
                    {t.admin.tabs[item.id]}
                  </span>
                  {item.id === 'subscriptions' && pendingUpgrades.length > 0 && (
                    <span className="font-mono text-xs font-semibold tabular-nums text-amber-300">
                      {pendingUpgrades.length}
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="space-y-1 border-t border-white/10 p-3">
        {hasBusiness && (
          <button
            type="button"
            onClick={() => onBackToApp()}
            className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-slate-300 transition-colors hover:bg-white/10 hover:text-white whitespace-nowrap"
          >
            <ArrowLeft className="h-4 w-4 shrink-0" />
            <span>{t.admin.businessApp}</span>
          </button>
        )}
        <button
          type="button"
          onClick={onLogout}
          className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-slate-300 transition-colors hover:bg-white/10 hover:text-white whitespace-nowrap"
        >
          <LogOut className="h-4 w-4 shrink-0" />
          <span>{t.common.logout}</span>
        </button>
      </div>
    </div>
  );

  const approvePlanPrice = approveTarget?.pendingUpgradePlan
    ? PLAN_BY_CODE[approveTarget.pendingUpgradePlan as PlanCode]?.priceTzs ?? 0
    : 0;

  return (
    <div className="min-h-screen bg-[#0B1F3A]/[0.03] lg:flex">
      <aside className="hidden w-64 shrink-0 lg:sticky lg:top-0 lg:block lg:h-screen">
        {SidebarBody}
      </aside>

      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden" role="dialog" aria-modal="true">
          <div
            className="fixed inset-0 bg-[#061325]/60"
            onClick={() => setDrawerOpen(false)}
          />
          <aside className="relative z-10 w-64 max-w-[80vw] shrink-0">{SidebarBody}</aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 text-[#0B1F3A] lg:hidden shrink-0"
              aria-label={t.admin.openAdminMenu}
            >
              <Menu className="h-5 w-5" />
            </button>
            <p className="truncate text-sm text-slate-500">
              <span className="hidden sm:inline">{t.admin.consoleTitle} / </span>
              <span className="font-semibold text-[#0B1F3A]">{activeLabel}</span>
            </p>
          </div>
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <LanguageSelector compact />
            <button
              type="button"
              onClick={() => void loadAll()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-[#0B1F3A] hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{t.common.refresh}</span>
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          {feedback && (
            <div className="mb-5">
              <AlertBanner
                type={feedback.type}
                message={feedback.text}
                onDismiss={() => setFeedback(null)}
              />
            </div>
          )}
          {error && (
            <div className="mb-5">
              <AlertBanner type="error" message={error} onDismiss={() => setError(null)} />
            </div>
          )}

          {loading ? (
            <div className="space-y-6">
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {Array.from({ length: 6 }).map((_, i) => (
                  <div
                    key={i}
                    className="h-24 animate-pulse rounded-xl border border-slate-200 bg-white"
                  />
                ))}
              </div>
              <TableSkeleton rows={5} />
            </div>
          ) : (
            <>
              {/* OVERVIEW */}
              {tab === 'overview' && overviewData && (
                <div className="space-y-6">
                  <div>
                    <h1 className="font-display text-2xl font-bold tracking-tight text-[#0B1F3A]">
                      {t.admin.overviewTitle}
                    </h1>
                    <p className="mt-1 text-sm text-slate-600">{t.admin.overviewSubtitle}</p>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                    <div className="rounded-xl border border-slate-200 bg-white p-5">
                      <p className="text-xs font-medium text-slate-500">
                        {t.admin.kpiBusinesses}
                      </p>
                      <p className="mt-2 font-mono text-2xl font-bold text-[#0B1F3A] tabular-nums">
                        {overviewData.overview.totalBusinesses}
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white p-5">
                      <p className="text-xs font-medium text-slate-500">{t.admin.kpiUsers}</p>
                      <p className="mt-2 font-mono text-2xl font-bold text-[#0B1F3A] tabular-nums">
                        {overviewData.overview.totalUsers}
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white p-5">
                      <p className="text-xs font-medium text-slate-500">
                        {t.admin.kpiActiveSubs}
                      </p>
                      <p className="mt-2 font-mono text-2xl font-bold text-[#047857] tabular-nums">
                        {overviewData.overview.activeSubscriptions}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        {tr(t.admin.kpiPaidActive, {
                          count: overviewData.overview.activePaidSubscriptions,
                        })}
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white p-5">
                      <p className="text-xs font-medium text-slate-500">
                        {t.admin.kpiFreePlan}
                      </p>
                      <p className="mt-2 font-mono text-2xl font-bold text-[#0B1F3A] tabular-nums">
                        {overviewData.overview.freePlanBusinesses}
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white p-5">
                      <p className="text-xs font-medium text-slate-500">
                        {t.admin.kpiPendingUpgrades}
                      </p>
                      <p className="mt-2 font-mono text-2xl font-bold text-amber-800 tabular-nums">
                        {overviewData.overview.pendingUpgradeRequests}
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white p-5">
                      <p className="text-xs font-medium text-slate-500">
                        {t.admin.kpiVerifiedRevenue}
                      </p>
                      <p className="mt-2 font-mono text-2xl font-bold text-[#047857] tabular-nums">
                        {formatTZS(overviewData.overview.totalVerifiedRevenueTzs)}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">{t.admin.kpiVerifiedOnly}</p>
                    </div>
                  </div>

                  <div className="grid gap-6 lg:grid-cols-12">
                    <section className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-7">
                      <h2 className="font-display text-base font-semibold text-[#0B1F3A]">
                        {t.admin.registrationsChart}
                      </h2>
                      <div className="mt-4 h-64 w-full">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={overviewData.overview.registrationTrend}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                            <XAxis
                              dataKey="label"
                              tick={{ fontSize: 11, fill: '#64748B' }}
                              tickLine={false}
                            />
                            <YAxis
                              allowDecimals={false}
                              tick={{ fontSize: 11, fill: '#64748B' }}
                              tickLine={false}
                              axisLine={false}
                              width={32}
                            />
                            <Tooltip />
                            <Bar
                              dataKey="users"
                              name={t.admin.chartUsers}
                              fill="#0B1F3A"
                              radius={[4, 4, 0, 0]}
                            />
                            <Bar
                              dataKey="businesses"
                              name={t.admin.chartBusinesses}
                              fill="#047857"
                              radius={[4, 4, 0, 0]}
                            />
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    </section>

                    <section className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-5">
                      <h2 className="font-display text-base font-semibold text-[#0B1F3A]">
                        {t.admin.subscriptionPlansChart}
                      </h2>
                      <div className="mt-4 h-64 w-full">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={localizedPlanBreakdown}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                            <XAxis
                              dataKey="label"
                              tick={{ fontSize: 12, fill: '#334155' }}
                              tickLine={false}
                            />
                            <YAxis
                              allowDecimals={false}
                              tick={{ fontSize: 11, fill: '#64748B' }}
                              tickLine={false}
                              axisLine={false}
                              width={32}
                            />
                            <Tooltip />
                            <Bar
                              dataKey="count"
                              name={t.admin.chartBusinesses}
                              fill="#047857"
                              radius={[4, 4, 0, 0]}
                            />
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    </section>
                  </div>

                  {/* Pending upgrade queue preview */}
                  <section className="rounded-xl border border-slate-200 bg-white">
                    <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
                      <h2 className="font-display text-base font-semibold text-[#0B1F3A]">
                        {t.admin.kpiPendingUpgrades}
                      </h2>
                      <button
                        type="button"
                        onClick={() => setTab('subscriptions')}
                        className="text-xs font-medium text-[#047857] hover:underline whitespace-nowrap"
                      >
                        {t.admin.manageSubscriptions}
                      </button>
                    </div>
                    {overviewData.overview.pendingRequests.length === 0 ? (
                      <p className="px-5 py-8 text-center text-sm text-slate-500">
                        {t.admin.noPendingOverview}
                      </p>
                    ) : (
                      <ul className="divide-y divide-slate-100">
                        {overviewData.overview.pendingRequests.map((req) => (
                          <li
                            key={req.businessId}
                            className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 text-sm"
                          >
                            <div>
                              <p className="font-medium text-[#0B1F3A]">{req.businessName}</p>
                              <p className="text-xs text-slate-500">
                                {req.ownerName || req.ownerEmail} ·{' '}
                                {formatPlanName(req.currentPlan)} →{' '}
                                <span className="font-medium text-[#047857]">
                                  {formatPlanName(req.pendingUpgradePlan)}
                                </span>
                              </p>
                            </div>
                            <span className="text-xs text-slate-500">
                              {formatDate(req.pendingRequestedAt)}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>
                </div>
              )}

              {/* BUSINESSES */}
              {tab === 'businesses' && (
                <div className="space-y-6">
                  <div>
                    <h1 className="font-display text-2xl font-bold tracking-tight text-[#0B1F3A]">
                      {t.admin.businessesTitle}
                    </h1>
                    <p className="mt-1 text-sm text-slate-600">
                      {tr(t.admin.businessesCount, {
                        shown: filteredBusinesses.length,
                        total: businesses.length,
                      })}
                    </p>
                  </div>

                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="relative max-w-sm flex-1">
                      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        value={bizSearch}
                        onChange={(e) => setBizSearch(e.target.value)}
                        placeholder={t.admin.businessesSearch}
                        className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm focus:border-[#047857] focus:outline-none focus:ring-2 focus:ring-[#047857]/20"
                      />
                    </div>
                    <select
                      value={bizPlanFilter}
                      onChange={(e) => setBizPlanFilter(e.target.value)}
                      aria-label={t.admin.businessesFilterAria}
                      className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#0B1F3A]"
                    >
                      <option value="all">{t.admin.allPlans}</option>
                      <option value="free">{formatPlanShortName('free')}</option>
                      <option value="basic">{formatPlanShortName('basic')}</option>
                      <option value="standard">{formatPlanShortName('standard')}</option>
                      <option value="premium">{formatPlanShortName('premium')}</option>
                      <option value="pending">{t.admin.pendingUpgradeOption}</option>
                    </select>
                  </div>

                  <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
                    <table className="w-full text-left text-sm">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                          <th className="px-5 py-3">{t.admin.colBusiness}</th>
                          <th className="px-5 py-3">{t.admin.colOwner}</th>
                          <th className="px-5 py-3">{t.common.phone}</th>
                          <th className="px-5 py-3">{t.admin.colPlanStatus}</th>
                          <th className="px-5 py-3 text-right">{t.admin.colProducts}</th>
                          <th className="px-5 py-3">{t.admin.colRegistered}</th>
                          <th className="px-5 py-3 text-right">{t.common.actions}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filteredBusinesses.length === 0 ? (
                          <tr>
                            <td colSpan={7} className="px-5 py-10 text-center text-slate-500">
                              {t.admin.noBusinessesMatch}
                            </td>
                          </tr>
                        ) : (
                          filteredBusinesses.map((b) => (
                            <tr key={b.id} className="hover:bg-slate-50/70">
                              <td className="px-5 py-3.5">
                                <p className="font-medium text-[#0B1F3A]">{b.name}</p>
                                <p className="text-xs text-slate-500">
                                  {formatBusinessCategory(b.category)} · {b.location}
                                </p>
                              </td>
                              <td className="px-5 py-3.5">
                                <p className="text-[#0B1F3A]">{b.ownerName || t.common.noData}</p>
                                <p className="text-xs text-slate-500">{b.ownerEmail}</p>
                              </td>
                              <td className="px-5 py-3.5 text-slate-600 whitespace-nowrap">
                                {b.phone}
                              </td>
                              <td className="px-5 py-3.5 text-xs whitespace-nowrap">
                                <span className="font-semibold text-[#0B1F3A]">
                                  {formatPlanName(b.planCode)}
                                </span>{' '}
                                ·{' '}
                                <span className="text-[#047857]">
                                  {formatSubStatus(b.subscriptionStatus)}
                                </span>
                                {b.pendingUpgradePlan && (
                                  <p className="text-amber-800">
                                    {tr(t.admin.pendingPrefix, {
                                      plan: formatPlanName(b.pendingUpgradePlan),
                                    })}
                                  </p>
                                )}
                              </td>
                              <td className="px-5 py-3.5 text-right font-mono tabular-nums">
                                {b.productCount}
                                {b.productLimit !== null ? ` / ${b.productLimit}` : ''}
                              </td>
                              <td className="px-5 py-3.5 text-xs text-slate-500 whitespace-nowrap tabular-nums">
                                {formatDate(b.createdAt)}
                              </td>
                              <td className="px-5 py-3.5 text-right whitespace-nowrap">
                                <button
                                  type="button"
                                  onClick={() => void openBusinessDetail(b.id)}
                                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-[#0B1F3A] hover:bg-slate-50"
                                >
                                  <Eye className="h-3.5 w-3.5" />
                                  <span>{language === 'sw' ? 'Tazama' : 'View'}</span>
                                </button>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* USERS */}
              {tab === 'users' && (
                <div className="space-y-6">
                  <div>
                    <h1 className="font-display text-2xl font-bold tracking-tight text-[#0B1F3A]">
                      {t.admin.usersTitle}
                    </h1>
                    <p className="mt-1 text-sm text-slate-600">
                      {tr(t.admin.usersCount, {
                        shown: filteredUsers.length,
                        total: users.length,
                      })}
                    </p>
                  </div>

                  <div className="relative max-w-sm">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={userSearch}
                      onChange={(e) => setUserSearch(e.target.value)}
                      placeholder={t.admin.usersSearch}
                      className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm focus:border-[#047857] focus:outline-none focus:ring-2 focus:ring-[#047857]/20"
                    />
                  </div>

                  <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
                    <table className="w-full text-left text-sm">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                          <th className="px-5 py-3">{t.admin.colUser}</th>
                          <th className="px-5 py-3">{t.admin.colAssociatedBiz}</th>
                          <th className="px-5 py-3">{t.admin.colPlan}</th>
                          <th className="px-5 py-3">Lang</th>
                          <th className="px-5 py-3">{t.admin.colRegistered}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filteredUsers.length === 0 ? (
                          <tr>
                            <td colSpan={5} className="px-5 py-10 text-center text-slate-500">
                              {t.admin.noUsersMatch}
                            </td>
                          </tr>
                        ) : (
                          filteredUsers.map((u) => (
                            <tr key={u.id} className="hover:bg-slate-50/70">
                              <td className="px-5 py-3.5">
                                <div className="flex flex-wrap items-center gap-2">
                                  <p className="font-medium text-[#0B1F3A]">
                                    {u.fullName || t.admin.unnamedUser}
                                  </p>
                                  {u.isPlatformAdmin && (
                                    <span className="inline-flex items-center gap-1 rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-[#047857]">
                                      <ShieldCheck className="h-3 w-3" />
                                      Admin
                                    </span>
                                  )}
                                </div>
                                <p className="text-xs text-slate-500">{u.email}</p>
                              </td>
                              <td className="px-5 py-3.5">
                                {u.businessName ? (
                                  <>
                                    <p className="text-[#0B1F3A]">{u.businessName}</p>
                                    <p className="text-xs text-slate-500">
                                      {u.businessCategory
                                        ? formatBusinessCategory(u.businessCategory)
                                        : t.common.noData}{' '}
                                      · {u.businessLocation}
                                    </p>
                                  </>
                                ) : (
                                  <span className="text-xs text-slate-400">
                                    {t.admin.bizSetupPending}
                                  </span>
                                )}
                              </td>
                              <td className="px-5 py-3.5 text-xs font-medium text-[#0B1F3A]">
                                {u.planCode ? formatPlanName(u.planCode) : t.common.noData}
                              </td>
                              <td className="px-5 py-3.5 font-mono text-xs uppercase text-slate-600">
                                {u.preferredLanguage || 'en'}
                              </td>
                              <td className="px-5 py-3.5 text-xs text-slate-500 whitespace-nowrap tabular-nums">
                                {formatDate(u.createdAt)}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* SUBSCRIPTIONS */}
              {tab === 'subscriptions' && (
                <div className="space-y-6">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <h1 className="font-display text-2xl font-bold tracking-tight text-[#0B1F3A]">
                        {t.admin.subscriptionsTitle}
                      </h1>
                      <p className="mt-1 text-sm text-slate-600">
                        {t.admin.subscriptionsSubtitle}
                      </p>
                    </div>
                  </div>

                  {/* Pending upgrade requests */}
                  <section className="rounded-xl border border-slate-200 bg-white">
                    <div className="border-b border-slate-200 px-5 py-4">
                      <h2 className="font-display text-base font-semibold text-[#0B1F3A]">
                        {tr(t.admin.pendingQueueTitle, { count: pendingUpgrades.length })}
                      </h2>
                    </div>
                    {pendingUpgrades.length === 0 ? (
                      <p className="px-5 py-8 text-center text-sm text-slate-500">
                        {t.admin.noPendingQueue}
                      </p>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm">
                          <thead>
                            <tr className="border-b border-slate-100 bg-slate-50 text-xs font-medium text-slate-500">
                              <th className="px-5 py-3">{t.admin.colBusiness}</th>
                              <th className="px-5 py-3">{t.admin.colCurrentRequested}</th>
                              <th className="px-5 py-3">{t.admin.colRequestedDate}</th>
                              <th className="px-5 py-3 text-right">{t.common.actions}</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {pendingUpgrades.map((row) => (
                              <tr key={row.id}>
                                <td className="px-5 py-3.5">
                                  <p className="font-medium text-[#0B1F3A]">{row.name}</p>
                                  <p className="text-xs text-slate-500">{row.ownerEmail}</p>
                                </td>
                                <td className="px-5 py-3.5 text-sm">
                                  {formatPlanName(row.planCode)} →{' '}
                                  <span className="font-semibold text-[#047857]">
                                    {row.pendingUpgradePlan
                                      ? formatPlanName(row.pendingUpgradePlan)
                                      : ''}
                                  </span>
                                </td>
                                <td className="px-5 py-3.5 text-xs text-slate-500 tabular-nums">
                                  {formatDate(row.pendingRequestedAt)}
                                </td>
                                <td className="px-5 py-3.5 text-right whitespace-nowrap">
                                  <div className="inline-flex items-center gap-2">
                                    <button
                                      type="button"
                                      onClick={() => openApprove(row)}
                                      className="inline-flex items-center gap-1 rounded-lg bg-[#047857] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#065f46]"
                                    >
                                      <CheckCircle2 className="h-3.5 w-3.5" />
                                      {t.admin.verifyApproveBtn}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setRejectTarget(row);
                                        setRejectReason('');
                                        setModalError(null);
                                      }}
                                      className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-800 hover:bg-red-100"
                                    >
                                      <XCircle className="h-3.5 w-3.5" />
                                      {t.admin.rejectBtn}
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </section>

                  {/* Filter tabs + all subscribers */}
                  <section className="rounded-xl border border-slate-200 bg-white">
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
                      <h2 className="font-display text-base font-semibold text-[#0B1F3A]">
                        {tr(t.admin.allSubscribersTitle, {
                          count: filteredSubscriptions.length,
                        })}
                      </h2>
                      <div className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-slate-200 bg-slate-100 p-1">
                        {(['all', 'free', 'basic', 'standard', 'premium', 'pending'] as const).map(
                          (code) => {
                            const label =
                              code === 'all'
                                ? t.admin.filterAll
                                : code === 'pending'
                                  ? t.admin.filterPending
                                  : formatPlanShortName(code);
                            return (
                              <button
                                key={code}
                                type="button"
                                onClick={() => setSubPlanFilter(code)}
                                className={`rounded-md px-2.5 py-1 text-xs font-medium ${
                                  subPlanFilter === code
                                    ? 'bg-white text-[#0B1F3A] shadow-sm'
                                    : 'text-slate-600 hover:text-[#0B1F3A]'
                                }`}
                              >
                                {label}
                              </button>
                            );
                          },
                        )}
                      </div>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-sm">
                        <thead>
                          <tr className="border-b border-slate-100 bg-slate-50 text-xs font-medium text-slate-500">
                            <th className="px-5 py-3">{t.admin.colBusiness}</th>
                            <th className="px-5 py-3">{t.admin.colPlan}</th>
                            <th className="px-5 py-3">{t.common.status}</th>
                            <th className="px-5 py-3">{t.admin.colMonthlyPrice}</th>
                            <th className="px-5 py-3">{t.admin.colStarted}</th>
                            <th className="px-5 py-3">{t.admin.colExpires}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {filteredSubscriptions.map((s) => (
                            <tr key={s.id}>
                              <td className="px-5 py-3.5">
                                <p className="font-medium text-[#0B1F3A]">{s.name}</p>
                                <p className="text-xs text-slate-500">{s.ownerEmail}</p>
                              </td>
                              <td className="px-5 py-3.5 font-medium text-[#0B1F3A]">
                                {formatPlanName(s.planCode)}
                              </td>
                              <td className="px-5 py-3.5 text-xs text-[#047857]">
                                {formatSubStatus(s.subscriptionStatus)}
                              </td>
                              <td className="px-5 py-3.5 font-mono tabular-nums">
                                {formatTZS(s.priceTzs)}
                              </td>
                              <td className="px-5 py-3.5 text-xs text-slate-500 tabular-nums">
                                {formatDate(s.startedAt)}
                              </td>
                              <td className="px-5 py-3.5 text-xs text-slate-500 tabular-nums">
                                {s.expiresAt ? formatDate(s.expiresAt) : t.common.noExpiry}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </section>

                  {/* Audit log */}
                  <section className="rounded-xl border border-slate-200 bg-white">
                    <div className="border-b border-slate-200 px-5 py-4">
                      <h2 className="font-display text-base font-semibold text-[#0B1F3A]">
                        {t.admin.auditLogTitle}
                      </h2>
                    </div>
                    {payments.length === 0 ? (
                      <p className="px-5 py-8 text-center text-sm text-slate-500">
                        {t.admin.noAuditLogs}
                      </p>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm">
                          <thead>
                            <tr className="border-b border-slate-100 bg-slate-50 text-xs font-medium text-slate-500">
                              <th className="px-5 py-3">{t.common.date}</th>
                              <th className="px-5 py-3">{t.admin.colBusiness}</th>
                              <th className="px-5 py-3">{t.admin.colPlanAuditStatus}</th>
                              <th className="px-5 py-3">{t.admin.colReference}</th>
                              <th className="px-5 py-3 text-right">{t.common.amountTzs}</th>
                              <th className="px-5 py-3">{t.admin.colReviewedBy}</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {payments.map((p) => (
                              <tr key={p.id}>
                                <td className="px-5 py-3 text-xs text-slate-500 tabular-nums">
                                  {formatDate(p.verifiedAt)}
                                </td>
                                <td className="px-5 py-3 font-medium text-[#0B1F3A]">
                                  {p.businessName}
                                </td>
                                <td className="px-5 py-3 text-xs">
                                  <span className="font-medium">
                                    {formatPlanShortName(p.planCode)}
                                  </span>{' '}
                                  ·{' '}
                                  <span
                                    className={
                                      p.status === 'verified'
                                        ? 'text-[#047857]'
                                        : p.status === 'pending'
                                          ? 'text-amber-700'
                                          : p.status === 'cancelled'
                                            ? 'text-slate-600'
                                            : 'text-red-700'
                                    }
                                  >
                                    {formatAuditStatus(p.status)}
                                  </span>
                                </td>
                                <td className="px-5 py-3 font-mono text-xs text-slate-600">
                                  {p.paymentReference || t.common.noData}
                                </td>
                                <td className="px-5 py-3 text-right font-mono font-medium tabular-nums">
                                  {formatTZS(p.amountTzs)}
                                </td>
                                <td className="px-5 py-3 text-xs text-slate-500">
                                  {p.verifiedByEmail}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </section>
                </div>
              )}

              {/* REPORTS */}
              {tab === 'reports' && overviewData && (
                <div className="space-y-6">
                  <div>
                    <h1 className="font-display text-2xl font-bold tracking-tight text-[#0B1F3A]">
                      {t.admin.reportsTitle}
                    </h1>
                    <p className="mt-1 text-sm text-slate-600">{t.admin.reportsSubtitle}</p>
                  </div>

                  {platformMetrics && (
                    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                      <div className="rounded-xl border border-slate-200 bg-white p-4">
                        <p className="text-xs font-medium text-slate-500">Sales Recorded</p>
                        <p className="mt-1.5 font-mono text-xl font-bold text-[#0B1F3A] tabular-nums">
                          {platformMetrics.totalSalesCount}
                        </p>
                        <p className="mt-0.5 font-mono text-xs text-[#047857] tabular-nums">
                          {formatTZS(platformMetrics.totalSalesVolumeTzs)}
                        </p>
                      </div>
                      <div className="rounded-xl border border-slate-200 bg-white p-4">
                        <p className="text-xs font-medium text-slate-500">Products & Suppliers</p>
                        <p className="mt-1.5 font-mono text-xl font-bold text-[#0B1F3A] tabular-nums">
                          {platformMetrics.totalProducts}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500">
                          Suppliers: {platformMetrics.totalSuppliers}
                        </p>
                      </div>
                      <div className="rounded-xl border border-slate-200 bg-white p-4">
                        <p className="text-xs font-medium text-slate-500">Customers & Open Debts</p>
                        <p className="mt-1.5 font-mono text-xl font-bold text-[#0B1F3A] tabular-nums">
                          {platformMetrics.totalCustomers}
                        </p>
                        <p className="mt-0.5 font-mono text-xs text-amber-800 tabular-nums">
                          {platformMetrics.openDebtsCount} · {formatTZS(platformMetrics.totalOutstandingDebtTzs)}
                        </p>
                      </div>
                      <div className="rounded-xl border border-slate-200 bg-white p-4">
                        <p className="text-xs font-medium text-slate-500">Mafunzo & Expenses</p>
                        <p className="mt-1.5 font-mono text-xl font-bold text-[#047857] tabular-nums">
                          {platformMetrics.publishedTutorials}/{platformMetrics.totalTutorials}
                        </p>
                        <p className="mt-0.5 font-mono text-xs text-slate-500 tabular-nums">
                          Completed: {platformMetrics.completedTutorialLessons} · {formatTZS(platformMetrics.totalExpensesTzs)}
                        </p>
                      </div>
                    </div>
                  )}

                  <div className="grid gap-4 sm:grid-cols-3">
                    <div className="rounded-xl border border-slate-200 bg-white p-5">
                      <h2 className="font-display text-base font-semibold text-[#0B1F3A]">
                        {t.admin.businessesReportTitle}
                      </h2>
                      <p className="mt-1 text-xs text-slate-500">
                        {tr(t.admin.businessesReportDesc, { count: businesses.length })}
                      </p>
                      <button
                        type="button"
                        onClick={exportBusinessesCsv}
                        className="mt-4 inline-flex items-center gap-2 rounded-lg bg-[#0B1F3A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#132C50]"
                      >
                        <Download className="h-3.5 w-3.5" />
                        {t.admin.exportBusinessesCsv}
                      </button>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white p-5">
                      <h2 className="font-display text-base font-semibold text-[#0B1F3A]">
                        {t.admin.usersReportTitle}
                      </h2>
                      <p className="mt-1 text-xs text-slate-500">
                        {tr(t.admin.usersReportDesc, { count: users.length })}
                      </p>
                      <button
                        type="button"
                        onClick={exportUsersCsv}
                        className="mt-4 inline-flex items-center gap-2 rounded-lg bg-[#0B1F3A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#132C50]"
                      >
                        <Download className="h-3.5 w-3.5" />
                        {t.admin.exportUsersCsv}
                      </button>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white p-5">
                      <h2 className="font-display text-base font-semibold text-[#0B1F3A]">
                        {t.admin.paymentsReportTitle}
                      </h2>
                      <p className="mt-1 text-xs text-slate-500">
                        {tr(t.admin.paymentsReportDesc, {
                          count: payments.length,
                          revenue: formatTZS(overviewData.overview.totalVerifiedRevenueTzs),
                        })}
                      </p>
                      <button
                        type="button"
                        onClick={exportSubscriptionsCsv}
                        className="mt-4 inline-flex items-center gap-2 rounded-lg bg-[#047857] px-4 py-2 text-xs font-semibold text-white hover:bg-[#065f46]"
                      >
                        <Download className="h-3.5 w-3.5" />
                        {t.admin.exportPaymentsCsv}
                      </button>
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-white p-5">
                    <h2 className="font-display text-base font-semibold text-[#0B1F3A]">
                      {t.admin.tierDistribution}
                    </h2>
                    <div className="mt-4 h-72 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={localizedPlanBreakdown}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                          <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#334155' }} />
                          <YAxis
                            allowDecimals={false}
                            tick={{ fontSize: 11, fill: '#64748B' }}
                            axisLine={false}
                            tickLine={false}
                            width={36}
                          />
                          <Tooltip />
                          <Bar
                            dataKey="count"
                            name={t.admin.chartBusinesses}
                            fill="#0B1F3A"
                            radius={[4, 4, 0, 0]}
                          />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                </div>
              )}

              {/* EMERGENCY BROADCAST ALERTS */}
              {tab === 'announcements' && overviewData && (
                <AdminBroadcastView
                  businesses={businesses}
                  broadcasts={broadcasts}
                  onBroadcastsUpdated={(items) => setBroadcasts(items)}
                />
              )}

              {/* TUTORIAL CENTER (MAFUNZO) */}
              {tab === 'tutorials' && overviewData && (
                <TutorialsView
                  isAdmin={true}
                  defaultAdminMode={true}
                  onNavigate={(section) => {
                    if (hasBusiness) {
                      onBackToApp(section);
                    } else {
                      setTab('overview');
                    }
                  }}
                />
              )}

              {/* ADMIN SETTINGS */}
              {tab === 'settings' && overviewData && (
                <div className="max-w-3xl space-y-6">
                  <div>
                    <h1 className="font-display text-2xl font-bold tracking-tight text-[#0B1F3A]">
                      {t.admin.settingsTitle}
                    </h1>
                    <p className="mt-1 text-sm text-slate-600">{t.admin.settingsSubtitle}</p>
                  </div>

                  <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-6">
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div>
                        <p className="text-xs font-medium text-slate-500">
                          {t.admin.verifiedAdminEmail}
                        </p>
                        <p className="mt-1 font-medium text-[#0B1F3A]">
                          {settingsData?.adminEmail || overviewData.admin.email}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs font-medium text-slate-500">
                          {t.admin.firebaseProject}
                        </p>
                        <p className="mt-1 font-mono text-sm text-[#0B1F3A]">
                          {settingsData?.firebaseProjectId || overviewData.admin.projectId}
                        </p>
                      </div>
                      {settingsData && (
                        <>
                          <div>
                            <p className="text-xs font-medium text-slate-500">PostgreSQL Database</p>
                            <p className="mt-1 text-sm font-semibold text-[#047857]">
                              {settingsData.databaseConnected ? 'Connected' : 'Offline'}
                            </p>
                          </div>
                          <div>
                            <p className="text-xs font-medium text-slate-500">Intro Audio (Kiswahili)</p>
                            <p className="mt-1 text-sm font-medium text-[#0B1F3A]">
                              {settingsData.introAudio.available
                                ? `Active (${Math.round(settingsData.introAudio.sizeBytes / 1024)} KB)`
                                : 'Missing'}
                            </p>
                          </div>
                        </>
                      )}
                      <div className="sm:col-span-2">
                        <p className="text-xs font-medium text-slate-500">
                          {t.admin.authRuleLabel}
                        </p>
                        <p className="mt-1 text-sm text-slate-600">
                          {t.admin.authRuleTextStart}{' '}
                          <code className="font-mono text-xs">/api/admin/*</code>{' '}
                          {t.admin.authRuleTextMid}{' '}
                          <code className="font-mono text-xs">ADMIN_EMAIL</code>{' '}
                          {t.admin.authRuleTextEnd}
                        </p>
                      </div>
                    </div>

                    {settingsData && settingsData.plans.length > 0 && (
                      <div className="border-t border-slate-100 pt-5">
                        <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-500">
                          Subscription Plans (Read-Only)
                        </p>
                        <div className="grid gap-2 sm:grid-cols-2">
                          {settingsData.plans.map((p) => (
                            <div
                              key={p.code}
                              className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
                            >
                              <div>
                                <p className="font-semibold text-[#0B1F3A]">{formatPlanName(p.code)}</p>
                                <p className="text-slate-500">
                                  Products: {p.productLimit ?? 'Unlimited'} · Users: {p.userLimit}
                                </p>
                              </div>
                              <span className="font-mono font-semibold text-[#047857] tabular-nums">
                                {formatTZS(p.priceTzs)}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-3 border-t border-slate-100 pt-5">
                      {hasBusiness && (
                        <button
                          type="button"
                          onClick={() => onBackToApp()}
                          className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-[#0B1F3A] hover:bg-slate-50"
                        >
                          {t.admin.openBusinessDashboard}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={onLogout}
                        className="inline-flex items-center gap-2 rounded-lg bg-[#0B1F3A] px-4 py-2 text-sm font-semibold text-white hover:bg-[#132C50]"
                      >
                        <LogOut className="h-4 w-4" />
                        {t.admin.secureLogout}
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </main>
      </div>

      {/* Business Detail Modal */}
      <Modal
        open={detailTargetId !== null}
        title={detailData?.business.name ?? 'Business Details'}
        subtitle={
          detailData
            ? `${detailData.business.ownerName || detailData.business.ownerEmail} · ${detailData.business.ownerEmail}`
            : ''
        }
        onClose={() => {
          setDetailTargetId(null);
          setDetailData(null);
          setDetailError(null);
        }}
        maxWidth="max-w-2xl"
      >
        {detailLoading ? (
          <p className="py-8 text-center text-sm text-slate-500">Loading business details...</p>
        ) : detailError ? (
          <AlertBanner type="error" message={detailError} />
        ) : detailData ? (
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                <p className="text-[11px] font-medium text-slate-500">Plan & Status</p>
                <p className="mt-1 text-sm font-bold text-[#0B1F3A]">
                  {formatPlanName(detailData.business.planCode)}
                </p>
                <p className="text-xs text-[#047857]">
                  {formatSubStatus(detailData.business.subscriptionStatus)}
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                <p className="text-[11px] font-medium text-slate-500">Sales Volume</p>
                <p className="mt-1 font-mono text-sm font-bold text-[#047857] tabular-nums">
                  {formatTZS(detailData.metrics.salesVolumeTzs)}
                </p>
                <p className="text-xs text-slate-500">{detailData.metrics.salesCount} sales</p>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                <p className="text-[11px] font-medium text-slate-500">Open Debts</p>
                <p className="mt-1 font-mono text-sm font-bold text-amber-800 tabular-nums">
                  {formatTZS(detailData.metrics.outstandingDebtTzs)}
                </p>
                <p className="text-xs text-slate-500">{detailData.metrics.openDebtsCount} open</p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
              <div className="rounded-lg border border-slate-200 p-2.5">
                <span className="text-slate-500">Products</span>
                <p className="mt-0.5 font-mono font-semibold text-[#0B1F3A]">
                  {detailData.metrics.productCount}
                  {detailData.business.productLimit !== null
                    ? ` / ${detailData.business.productLimit}`
                    : ''}
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 p-2.5">
                <span className="text-slate-500">Customers</span>
                <p className="mt-0.5 font-mono font-semibold text-[#0B1F3A]">
                  {detailData.metrics.customerCount}
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 p-2.5">
                <span className="text-slate-500">Suppliers</span>
                <p className="mt-0.5 font-mono font-semibold text-[#0B1F3A]">
                  {detailData.metrics.supplierCount}
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 p-2.5">
                <span className="text-slate-500">Expenses</span>
                <p className="mt-0.5 font-mono font-semibold text-[#0B1F3A]">
                  {formatTZS(detailData.metrics.expensesTzs)}
                </p>
              </div>
            </div>

            {detailData.business.pendingUpgradePlan && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-950">
                <span>
                  Pending upgrade request:{' '}
                  <strong>{formatPlanName(detailData.business.pendingUpgradePlan)}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const row = detailData.business;
                    setDetailTargetId(null);
                    setTab('subscriptions');
                    openApprove(row);
                  }}
                  className="rounded-lg bg-[#047857] px-3 py-1.5 font-semibold text-white hover:bg-[#065f46]"
                >
                  {t.admin.verifyApproveBtn}
                </button>
              </div>
            )}

            <div className="border-t border-slate-100 pt-3">
              <p className="mb-2 text-xs font-semibold text-[#0B1F3A]">Payment Audit History</p>
              {detailData.payments.length === 0 ? (
                <p className="text-xs text-slate-500">{t.admin.noAuditLogs}</p>
              ) : (
                <ul className="divide-y divide-slate-100 text-xs">
                  {detailData.payments.map((p) => (
                    <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                      <div>
                        <span className="font-semibold text-[#0B1F3A]">
                          {formatPlanName(p.planCode)}
                        </span>{' '}
                        ·{' '}
                        <span
                          className={
                            p.status === 'verified'
                              ? 'text-[#047857]'
                              : p.status === 'pending'
                                ? 'text-amber-700'
                                : p.status === 'cancelled'
                                  ? 'text-slate-600'
                                  : 'text-red-700'
                          }
                        >
                          {formatAuditStatus(p.status)}
                        </span>
                        {p.paymentReference ? ` · ${p.paymentReference}` : ''}
                      </div>
                      <span className="font-mono text-slate-600 tabular-nums">
                        {formatTZS(p.amountTzs)} · {formatDate(p.verifiedAt)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        ) : null}
      </Modal>

      {/* Approve Modal */}
      <Modal
        open={Boolean(approveTarget)}
        title={t.admin.approveModalTitle}
        subtitle={
          approveTarget
            ? `${approveTarget.name} → ${
                approveTarget.pendingUpgradePlan
                  ? formatPlanName(approveTarget.pendingUpgradePlan)
                  : ''
              }`
            : ''
        }
        onClose={() => setApproveTarget(null)}
      >
        <form onSubmit={handleApproveSubmit} className="space-y-4">
          {modalError && <AlertBanner type="error" message={modalError} />}

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="adm-pay-method" className={labelClass}>
                {t.common.paymentMethod}
              </label>
              <select
                id="adm-pay-method"
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
                className={inputClass}
              >
                {PAYMENT_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {formatPaymentMethod(m)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="adm-duration" className={labelClass}>
                {t.admin.billingPeriod}
              </label>
              <select
                id="adm-duration"
                value={durationMonths}
                onChange={(e) => setDurationMonths(Number(e.target.value))}
                className={inputClass}
              >
                {[1, 3, 6, 12].map((m) => (
                  <option key={m} value={m}>
                    {formatDurationOption(m)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-4 py-3">
            <span className="text-sm text-slate-600">{t.admin.verifiedAmount}</span>
            <span className="font-mono text-lg font-bold text-[#0B1F3A] tabular-nums">
              {formatTZS(approvePlanPrice * durationMonths)}
            </span>
          </div>

          <div>
            <label htmlFor="adm-ref" className={labelClass}>
              {t.admin.referenceLabel}
            </label>
            <input
              id="adm-ref"
              type="text"
              required
              minLength={4}
              value={paymentRef}
              onChange={(e) => setPaymentRef(e.target.value)}
              placeholder={t.admin.referencePlaceholder}
              className={`${inputClass} font-mono`}
            />
          </div>

          <div>
            <label htmlFor="adm-notes" className={labelClass}>
              {t.admin.verificationNotes}{' '}
              <span className="font-normal text-slate-500">{t.common.optional}</span>
            </label>
            <input
              id="adm-notes"
              type="text"
              value={approveNotes}
              onChange={(e) => setApproveNotes(e.target.value)}
              placeholder={t.admin.verificationNotesPlaceholder}
              className={inputClass}
            />
          </div>

          <label className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-amber-950">
            <input
              type="checkbox"
              checked={paymentConfirmed}
              onChange={(e) => setPaymentConfirmed(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#047857]"
            />
            <span>
              {tr(t.admin.confirmCheckboxText, {
                amount: formatTZS(approvePlanPrice * durationMonths),
              })}
            </span>
          </label>

          <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={() => setApproveTarget(null)}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700"
            >
              {t.common.cancel}
            </button>
            <button
              type="submit"
              disabled={approving || !paymentConfirmed}
              className="rounded-lg bg-[#047857] px-5 py-2 text-sm font-semibold text-white hover:bg-[#065f46] disabled:opacity-60"
            >
              {approving ? t.common.approving : t.admin.approveActivateBtn}
            </button>
          </div>
        </form>
      </Modal>

      {/* Reject Modal */}
      <Modal
        open={Boolean(rejectTarget)}
        title={t.admin.rejectModalTitle}
        subtitle={rejectTarget ? `${rejectTarget.name} (${rejectTarget.ownerEmail})` : ''}
        onClose={() => setRejectTarget(null)}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleRejectSubmit} className="space-y-4">
          {modalError && <AlertBanner type="error" message={modalError} />}
          <p className="text-sm text-slate-600">{t.admin.rejectModalDesc}</p>
          <div>
            <label htmlFor="adm-reject-reason" className={labelClass}>
              {t.admin.rejectReasonLabel}{' '}
              <span className="font-normal text-slate-500">{t.common.optional}</span>
            </label>
            <input
              id="adm-reject-reason"
              type="text"
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder={t.admin.rejectReasonPlaceholder}
              className={inputClass}
            />
          </div>
          <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={() => setRejectTarget(null)}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700"
            >
              {t.common.cancel}
            </button>
            <button
              type="submit"
              disabled={rejecting}
              className="rounded-lg bg-red-700 px-5 py-2 text-sm font-semibold text-white hover:bg-red-800 disabled:opacity-60"
            >
              {rejecting ? t.common.rejecting : t.admin.rejectRequestBtn}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

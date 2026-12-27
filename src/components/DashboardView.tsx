import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  BarChart3,
  HandCoins,
  Package,
  Plus,
  Receipt,
  RefreshCw,
  TrendingUp,
  Wallet,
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
import { api, type DashboardSummary, type SubscriptionRecord } from '../lib/api';
import { OFFLINE_SYNC_EVENT, type OfflineSyncResult } from '../lib/offlineCache';
import { formatCompactTZS, formatTZS, PLAN_BY_CODE, type PlanCode } from '../shared/plans';
import { useI18n } from '../lib/i18nContext';
import { DailyClosingModal } from './DailyClosingModal';
import { AlertBanner, EmptyState, TableSkeleton } from './UiPrimitives';
import type { NavSection } from './AppShell';

interface DashboardViewProps {
  onNavigate: (section: NavSection) => void;
  businessName: string;
  businessPhone?: string;
  memberRole?: 'owner' | 'cashier';
}

export function DashboardView({
  onNavigate,
  businessName,
  businessPhone,
  memberRole = 'owner',
}: DashboardViewProps) {
  const isCashier = memberRole === 'cashier';
  const {
    language,
    t,
    tr,
    formatDate,
    formatPlanName,
    formatUnit,
    formatPaymentMethod,
    formatPaymentStatus,
    formatExpenseCategory,
    formatServerMessage,
  } = useI18n();

  const isSw = language === 'sw';
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [subscription, setSubscription] = useState<SubscriptionRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [closingOpen, setClosingOpen] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.getDashboard();
      setSummary(data.summary);
      setSubscription(data.subscription);
    } catch (err) {
      setError(err instanceof Error ? formatServerMessage(err.message) : t.dashboard.loadError);
    } finally {
      setLoading(false);
    }
  }, [formatServerMessage, t.dashboard.loadError]);

  useEffect(() => {
    void load();
  }, [load]);

  // Automatically reload dashboard totals once offline sales sync back to the server
  useEffect(() => {
    const onSynced = (event: Event) => {
      const detail = (event as CustomEvent<OfflineSyncResult>).detail;
      if (detail && detail.synced > 0) {
        void load();
      }
    };
    window.addEventListener(OFFLINE_SYNC_EVENT, onSynced);
    return () => window.removeEventListener(OFFLINE_SYNC_EVENT, onSynced);
  }, [load]);

  const currentPlan = subscription
    ? PLAN_BY_CODE[subscription.planCode as PlanCode] ?? PLAN_BY_CODE.free
    : PLAN_BY_CODE.free;
  const currentPlanName = formatPlanName(currentPlan.code);

  const localizedChartData = useMemo(() => {
    if (!summary) return [];
    const locale = isSw ? 'sw-TZ' : 'en-US';
    return summary.chartData.map((point) => {
      if (!point.dateKey) return point;
      const d = new Date(`${point.dateKey}T12:00:00Z`);
      if (Number.isNaN(d.getTime())) return point;
      try {
        return {
          ...point,
          label: d.toLocaleDateString(locale, { day: 'numeric', month: 'short' }),
        };
      } catch {
        return point;
      }
    });
  }, [summary, isSw]);

  const localizeTxDetail = (type: 'sale' | 'expense', detail: string) => {
    const parts = detail.split(' · ').map((part) => part.trim());
    if (type === 'sale') {
      return parts
        .map((p, idx) => {
          if (idx === 0 && /^\d+\s*×\s*unit$/.test(p)) {
            return p.replace('unit', '').trim();
          }
          if (idx === 1) return formatPaymentMethod(p);
          if (idx === 2) return formatPaymentStatus(p);
          return p;
        })
        .join(' · ');
    }
    return parts
      .map((p, idx) => {
        if (idx === 0) return formatExpenseCategory(p);
        if (idx === 1) return formatPaymentMethod(p);
        return p;
      })
      .join(' · ');
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="grid gap-3 grid-cols-2 sm:grid-cols-5">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="h-16 animate-pulse rounded-xl border border-slate-200 bg-white" />
          ))}
        </div>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-32 animate-pulse rounded-xl border border-slate-200 bg-white" />
          ))}
        </div>
        <TableSkeleton rows={5} />
      </div>
    );
  }

  const todaySales = summary?.todaySales ?? 0;
  const todayExpenses = summary?.todayExpenses ?? 0;
  const todayProfit = summary?.todayProfit ?? 0;
  const todaySalesCount = summary?.todaySalesCount ?? 0;
  const inventoryValue = summary?.inventoryValue ?? 0;
  const retailStockValue = summary?.retailStockValue ?? 0;
  const totalUnitsInStock = summary?.totalUnitsInStock ?? 0;
  const outOfStockCount = summary?.outOfStockCount ?? 0;
  const creditSalesTotal = summary?.creditSalesTotal ?? 0;
  const paidSalesTotal = summary?.paidSalesTotal ?? 0;
  const paymentBreakdown = summary?.paymentBreakdown ?? [];
  const topProducts = summary?.topProducts ?? [];
  const totalPaymentVol = paymentBreakdown.reduce((acc, item) => acc + item.amountTzs, 0);
  const totalTopMax = topProducts[0]?.revenueTzs ?? 1;

  const allQuickActions: {
    id: NavSection;
    label: string;
    icon: typeof Plus;
    primary?: boolean;
  }[] = [
    {
      id: 'sales',
      label: isSw ? 'Uza Haraka' : 'Quick Sale',
      icon: Receipt,
      primary: true,
    },
    {
      id: 'products',
      label: isSw ? 'Bidhaa & Stoo' : 'Add Stock',
      icon: Package,
    },
    {
      id: 'expenses',
      label: isSw ? 'Matumizi' : 'Expense',
      icon: Wallet,
    },
    {
      id: 'debts',
      label: isSw ? 'Madeni' : 'Debts',
      icon: HandCoins,
    },
    {
      id: 'reports',
      label: isSw ? 'Ripoti' : 'Reports',
      icon: BarChart3,
    },
  ];
  const quickActions = isCashier
    ? allQuickActions.filter((a) => a.id !== 'reports')
    : allQuickActions;

  const todayDisplay = (() => {
    try {
      return new Date().toLocaleDateString(isSw ? 'sw-TZ' : 'en-GB', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      });
    } catch {
      return new Date().toDateString();
    }
  })();

  return (
    <div className="space-y-6">
      {/* Deep Navy Hero Summary Card — sleek, instant clarity */}
      <section className="overflow-hidden rounded-2xl bg-gradient-to-br from-[#051328] via-[#0B1F3A] to-[#0E2849] p-5 text-white shadow-lg shadow-[#051328]/15 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <p className="text-xs font-medium text-[#84CC16]">
              {todayDisplay} · {currentPlanName}
            </p>
            <h1 className="mt-1 font-display text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
              {isSw ? 'Muhtasari wa Leo' : t.dashboard.title}
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {!isCashier && (
              <button
                type="button"
                onClick={() => setClosingOpen(true)}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-white/20 whitespace-nowrap shrink-0"
              >
                <Wallet className="h-4 w-4 text-[#84CC16]" />
                {isSw ? 'Funga Hesabu' : 'Close Day'}
              </button>
            )}
            <button
              type="button"
              onClick={() => void load()}
              aria-label={t.common.refresh}
              className="inline-flex min-h-[42px] items-center justify-center rounded-xl border border-white/20 bg-white/5 px-3 py-2 text-sm font-medium text-white transition-colors hover:bg-white/15 whitespace-nowrap shrink-0"
            >
              <RefreshCw className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('sales')}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#84CC16] px-4 py-2 text-sm font-extrabold text-[#051328] transition-colors hover:bg-[#9BE02C] whitespace-nowrap shrink-0"
            >
              <Plus className="h-4 w-4 stroke-[2.5]" />
              {isSw ? 'Uza Haraka' : t.dashboard.recordSale}
            </button>
          </div>
        </div>

        <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl bg-white/10 p-4 backdrop-blur-sm border border-white/10">
            <p className="text-xs font-medium text-slate-300">
              {isSw ? 'Mauzo ya Leo' : "Today's Sales"}
            </p>
            <p className="mt-1.5 font-mono text-2xl font-bold text-white tabular-nums">
              {formatTZS(todaySales)}
            </p>
            <p className="mt-1 text-xs text-slate-300">
              {isSw
                ? `${todaySalesCount} leo · Jumla: ${formatCompactTZS(summary?.totalSales ?? 0)}`
                : `${todaySalesCount} today · All: ${formatCompactTZS(summary?.totalSales ?? 0)}`}
            </p>
          </div>

          <div className="rounded-xl bg-white/10 p-4 backdrop-blur-sm border border-white/10">
            <p className="text-xs font-medium text-slate-300">
              {isCashier
                ? isSw
                  ? 'Matumizi ya Leo'
                  : "Today's Expenses"
                : isSw
                  ? 'Faida ya Leo'
                  : "Today's Net Profit"}
            </p>
            <p
              className={`mt-1.5 font-mono text-2xl font-bold tabular-nums ${
                isCashier
                  ? 'text-white'
                  : todayProfit < 0
                    ? 'text-red-300'
                    : 'text-[#84CC16]'
              }`}
            >
              {formatTZS(isCashier ? todayExpenses : todayProfit)}
            </p>
            <p className="mt-1 text-xs text-slate-300">
              {isCashier
                ? isSw
                  ? `Mauzo leo: ${todaySalesCount}`
                  : `Sales today: ${todaySalesCount}`
                : isSw
                  ? `Matumizi leo: ${formatTZS(todayExpenses)}`
                  : `Expenses: ${formatTZS(todayExpenses)}`}
            </p>
          </div>

          <div className="rounded-xl bg-white/10 p-4 backdrop-blur-sm border border-white/10">
            <p className="text-xs font-medium text-slate-300">
              {isSw ? 'Madeni ya Wateja' : 'Customer Debts'}
            </p>
            <p
              className={`mt-1.5 font-mono text-2xl font-bold tabular-nums ${
                (summary?.totalCustomerDebt ?? 0) > 0 ? 'text-amber-300' : 'text-white'
              }`}
            >
              {formatTZS(summary?.totalCustomerDebt ?? 0)}
            </p>
            <button
              type="button"
              onClick={() => onNavigate('debts')}
              className="mt-1 text-xs font-semibold text-[#84CC16] hover:underline"
            >
              {isSw ? 'Fuatilia madeni →' : 'Collect payments →'}
            </button>
          </div>

          <div className="rounded-xl bg-white/10 p-4 backdrop-blur-sm border border-white/10">
            <p className="text-xs font-medium text-slate-300">
              {isCashier
                ? isSw
                  ? 'Bidhaa Zilizopo'
                  : 'Stock Units'
                : isSw
                  ? 'Thamani ya Stoo'
                  : 'Stock Value (Cost)'}
            </p>
            <p className="mt-1.5 font-mono text-2xl font-bold text-white tabular-nums">
              {isCashier
                ? `${totalUnitsInStock} ${isSw ? 'vitu' : 'units'}`
                : formatTZS(inventoryValue)}
            </p>
            <p className="mt-1 text-xs text-slate-300">
              {isCashier
                ? isSw
                  ? `Aina ${summary?.totalProducts ?? 0}${outOfStockCount > 0 ? ` · Zimeisha ${outOfStockCount}` : ''}`
                  : `${summary?.totalProducts ?? 0} SKUs${outOfStockCount > 0 ? ` · ${outOfStockCount} out` : ''}`
                : isSw
                  ? `Aina ${summary?.totalProducts ?? 0}${currentPlan.productLimit !== null ? `/${currentPlan.productLimit}` : ''} · Stoo ${totalUnitsInStock}`
                  : `${summary?.totalProducts ?? 0}${currentPlan.productLimit !== null ? `/${currentPlan.productLimit}` : ''} SKUs · ${totalUnitsInStock} units`}
            </p>
          </div>
        </div>
      </section>

      {/* One-tap Quick Actions Grid */}
      <section aria-label={isSw ? 'Vitendo vya haraka' : 'Quick actions'}>
        <div
          className={`grid grid-cols-2 gap-3 sm:grid-cols-3 ${
            isCashier ? 'lg:grid-cols-4' : 'lg:grid-cols-5'
          }`}
        >
          {quickActions.map((action) => {
            const Icon = action.icon;
            return (
              <button
                key={action.id}
                type="button"
                onClick={() => onNavigate(action.id)}
                className={`flex min-h-[58px] items-center gap-3 rounded-2xl px-4 py-3 text-left text-sm font-semibold shadow-sm transition-all hover:-translate-y-0.5 ${
                  action.primary
                    ? 'bg-[#051328] text-white hover:bg-[#0B1F3A]'
                    : 'border border-slate-200/80 bg-white text-[#051328] hover:border-[#65A30D]/50 hover:bg-[#F7FEE7]'
                }`}
              >
                <span
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                    action.primary ? 'bg-[#84CC16] text-[#051328]' : 'bg-[#F7FEE7] text-[#3F6212]'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                </span>
                <span className="truncate">{action.label}</span>
              </button>
            );
          })}
        </div>
      </section>

      {error && (
        <AlertBanner type="error" message={error} onDismiss={() => setError(null)} />
      )}

      {summary && (
        <>

          {/* Lifetime summary bar — clean, unboxed editorial strip */}
          <div className="grid gap-4 rounded-xl border border-slate-200 bg-slate-50/80 px-5 py-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <p className="text-xs text-slate-500">{t.dashboard.totalSales}</p>
              <p className="mt-0.5 font-mono text-sm font-semibold text-[#0B1F3A] tabular-nums">
                {formatTZS(summary.totalSales)}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">{t.dashboard.totalExpenses}</p>
              <p className="mt-0.5 font-mono text-sm font-semibold text-[#0B1F3A] tabular-nums">
                {formatTZS(summary.totalExpenses)}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">
                {isSw ? 'Taslimu vs Mkopo (Jumla)' : 'Paid vs Credit Sales'}
              </p>
              <p className="mt-0.5 font-mono text-sm font-semibold text-[#0B1F3A] tabular-nums">
                {formatCompactTZS(paidSalesTotal)} · {formatCompactTZS(creditSalesTotal)}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">
                {isSw ? 'Thamani ya Mauzo ya Stoo' : 'Retail Stock Potential'}
              </p>
              <p className="mt-0.5 font-mono text-sm font-semibold text-[#047857] tabular-nums">
                {formatTZS(retailStockValue)}
              </p>
            </div>
          </div>

          {/* Chart & Low Stock split */}
          <div className="grid gap-6 lg:grid-cols-12">
            <section className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-8">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="font-display text-base font-semibold text-[#0B1F3A]">
                    {t.dashboard.chartTitle}
                  </h2>
                  <p className="text-xs text-slate-500">{t.dashboard.chartSubtitle}</p>
                </div>
                <div className="flex items-center gap-4 text-xs text-slate-600">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="inline-block h-2.5 w-2.5 rounded-sm bg-[#65A30D]" />
                    {t.dashboard.salesLegend}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="inline-block h-2.5 w-2.5 rounded-sm bg-[#051328]" />
                    {t.dashboard.expensesLegend}
                  </span>
                </div>
              </div>

              {summary.salesCount === 0 && summary.expensesCount === 0 ? (
                <div className="flex h-64 items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50/70 px-6 text-center">
                  <div>
                    <p className="text-sm font-medium text-[#0B1F3A]">
                      {t.dashboard.noChartTitle}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      {t.dashboard.noChartSubtitle}
                    </p>
                  </div>
                </div>
              ) : (
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={localizedChartData}
                      margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                      <XAxis
                        dataKey="label"
                        tick={{ fontSize: 12, fill: '#64748B' }}
                        axisLine={{ stroke: '#CBD5E1' }}
                        tickLine={false}
                      />
                      <YAxis
                        tickFormatter={(v) => formatCompactTZS(Number(v)).replace('TZS ', '')}
                        tick={{ fontSize: 11, fill: '#64748B' }}
                        axisLine={false}
                        tickLine={false}
                        width={54}
                      />
                      <Tooltip
                        formatter={(value) => formatTZS(Number(value))}
                        contentStyle={{
                          borderRadius: '8px',
                          borderColor: '#CBD5E1',
                          fontSize: '12px',
                        }}
                      />
                      <Bar
                        dataKey="sales"
                        name={t.dashboard.salesLegend}
                        fill="#65A30D"
                        radius={[6, 6, 0, 0]}
                      />
                      <Bar
                        dataKey="expenses"
                        name={t.dashboard.expensesLegend}
                        fill="#051328"
                        radius={[6, 6, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </section>

            {/* Low stock alerts */}
            <section className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-4">
              <div className="mb-4 flex items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-base font-semibold text-[#0B1F3A]">
                    {t.dashboard.lowStockTitle}
                  </h2>
                  <p className="text-xs text-slate-500">
                    {isSw ? 'Stoo inapungua kiotomatiki ukishauza' : 'Stock updates automatically on every sale'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('products')}
                  className="text-xs font-medium text-[#047857] hover:underline whitespace-nowrap shrink-0"
                >
                  {t.dashboard.viewProducts}
                </button>
              </div>

              {summary.lowStockAlerts.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50/70 px-4 py-8 text-center">
                  <p className="text-sm font-medium text-[#0B1F3A]">
                    {t.dashboard.noLowStockTitle}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    {summary.totalProducts === 0
                      ? t.dashboard.noLowStockEmptyProducts
                      : t.dashboard.noLowStockAllGood}
                  </p>
                </div>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {summary.lowStockAlerts.map((item) => (
                    <li
                      key={item.id}
                      className="flex items-center justify-between gap-3 py-3 text-sm"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-medium text-[#0B1F3A]">{item.name}</p>
                        <p className="text-xs text-slate-500">
                          {tr(t.dashboard.reorderAt, {
                            qty: item.lowStockThreshold,
                            unit: formatUnit(item.unit),
                          })}
                        </p>
                      </div>
                      <span
                        className={`inline-flex shrink-0 items-center gap-1 font-mono text-xs font-semibold tabular-nums ${
                          item.stockQty <= 0 ? 'text-red-700' : 'text-amber-800'
                        }`}
                      >
                        <AlertTriangle className="h-3.5 w-3.5" />
                        {item.stockQty} {formatUnit(item.unit)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>

          {/* Business Makini insights: Payment channels & Top-selling products */}
          {(paymentBreakdown.length > 0 || topProducts.length > 0) && (
            <div className="grid gap-6 lg:grid-cols-2">
              <section className="rounded-xl border border-slate-200 bg-white p-5">
                <div className="mb-4">
                  <h2 className="font-display text-base font-semibold text-[#0B1F3A]">
                    {isSw ? 'Fedha Zilipoingia (Njia za Malipo)' : 'Collections by Payment Method'}
                  </h2>
                  <p className="text-xs text-slate-500">
                    {isSw ? 'Jumla ya mauzo yaliyolipwa kwa kila njia' : 'Total paid sales broken down by method'}
                  </p>
                </div>
                {paymentBreakdown.length === 0 ? (
                  <p className="py-6 text-sm text-slate-500">
                    {isSw ? 'Bado hakuna mauzo yaliyolipwa.' : 'No paid sales recorded yet.'}
                  </p>
                ) : (
                  <div className="space-y-3.5">
                    {paymentBreakdown.map((item) => {
                      const pct = totalPaymentVol > 0 ? Math.round((item.amountTzs / totalPaymentVol) * 100) : 0;
                      return (
                        <div key={item.method} className="space-y-1">
                          <div className="flex items-center justify-between text-sm">
                            <span className="font-medium text-[#0B1F3A]">
                              {formatPaymentMethod(item.method)}
                            </span>
                            <span className="font-mono text-xs font-semibold text-slate-700 tabular-nums">
                              {formatTZS(item.amountTzs)} · {pct}%
                            </span>
                          </div>
                          <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                            <div
                              className="h-full rounded-full bg-[#65A30D]"
                              style={{ width: `${Math.max(4, pct)}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              <section className="rounded-xl border border-slate-200 bg-white p-5">
                <div className="mb-4 flex items-center justify-between gap-2">
                  <div>
                    <h2 className="font-display text-base font-semibold text-[#0B1F3A]">
                      {isSw ? 'Bidhaa Zinazouzwa Zaidi' : 'Top Selling Products'}
                    </h2>
                    <p className="text-xs text-slate-500">
                      {isSw ? 'Zinazokuletea mapato makubwa zaidi' : 'Highest revenue items from your real sales'}
                    </p>
                  </div>
                  <TrendingUp className="h-4 w-4 text-[#047857]" />
                </div>
                {topProducts.length === 0 ? (
                  <p className="py-6 text-sm text-slate-500">
                    {isSw ? 'Rekodi mauzo uone bidhaa zinazoongoza.' : 'Record sales to see top sellers.'}
                  </p>
                ) : (
                  <ul className="divide-y divide-slate-100">
                    {topProducts.map((prod, idx) => {
                      const pct = totalTopMax > 0 ? Math.round((prod.revenueTzs / totalTopMax) * 100) : 0;
                      return (
                        <li key={prod.name} className="py-3 first:pt-0 last:pb-0">
                          <div className="flex items-center justify-between gap-3 text-sm">
                            <div className="flex min-w-0 items-center gap-2.5">
                              <span className="font-mono text-xs font-semibold text-slate-400">
                                {idx + 1}.
                              </span>
                              <span className="truncate font-medium text-[#0B1F3A]">
                                {prod.name}
                              </span>
                            </div>
                            <span className="shrink-0 font-mono text-xs font-semibold text-[#047857] tabular-nums">
                              {formatTZS(prod.revenueTzs)}
                            </span>
                          </div>
                          <div className="mt-1.5 flex items-center justify-between gap-3 text-xs text-slate-500">
                            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100">
                              <div
                                className="h-full rounded-full bg-[#0B1F3A]"
                                style={{ width: `${Math.max(4, pct)}%` }}
                              />
                            </div>
                            <span className="shrink-0 tabular-nums">
                              {isSw ? `Zimeuzwa ${prod.qtySold}` : `${prod.qtySold} sold`}
                            </span>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            </div>
          )}

          {/* Recent transactions */}
          <section className="rounded-xl border border-slate-200 bg-white">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 px-5 py-4">
              <div>
                <h2 className="font-display text-base font-semibold text-[#0B1F3A]">
                  {t.dashboard.recentTitle}
                </h2>
                <p className="text-xs text-slate-500">{t.dashboard.recentSubtitle}</p>
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => onNavigate('expenses')}
                  className="text-xs font-medium text-slate-600 hover:text-[#0B1F3A] hover:underline whitespace-nowrap shrink-0"
                >
                  {t.dashboard.logExpense}
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('sales')}
                  className="text-xs font-medium text-[#047857] hover:underline whitespace-nowrap shrink-0"
                >
                  {t.dashboard.allSales}
                </button>
              </div>
            </div>

            {summary.recentTransactions.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  icon={<ArrowUpRight className="h-5 w-5" />}
                  title={t.dashboard.emptyLedgerTitle}
                  description={t.dashboard.emptyLedgerDesc}
                  actionLabel={t.dashboard.addFirstProduct}
                  onAction={() => onNavigate('products')}
                />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-100 bg-slate-50/70 text-xs font-medium text-slate-500">
                      <th className="px-5 py-3">{t.dashboard.colTransaction}</th>
                      <th className="px-5 py-3">{t.dashboard.colDetails}</th>
                      <th className="px-5 py-3">{t.common.date}</th>
                      <th className="px-5 py-3 text-right">{t.common.amountTzs}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {summary.recentTransactions.map((tx) => (
                      <tr key={tx.id} className="hover:bg-slate-50/80">
                        <td className="px-5 py-3.5">
                          <div className="flex items-center gap-2 font-medium text-[#0B1F3A]">
                            {tx.type === 'sale' ? (
                              <ArrowUpRight className="h-4 w-4 shrink-0 text-[#047857]" />
                            ) : (
                              <ArrowDownRight className="h-4 w-4 shrink-0 text-red-700" />
                            )}
                            <span className="truncate">{tx.label}</span>
                          </div>
                        </td>
                        <td className="px-5 py-3.5 text-xs text-slate-600">
                          {tx.type === 'sale' ? t.dashboard.typeSale : t.dashboard.typeExpense} ·{' '}
                          {localizeTxDetail(tx.type, tx.detail)}
                        </td>
                        <td className="px-5 py-3.5 text-xs text-slate-500 whitespace-nowrap tabular-nums">
                          {formatDate(tx.date)}
                        </td>
                        <td
                          className={`px-5 py-3.5 text-right font-mono text-sm font-medium whitespace-nowrap tabular-nums ${
                            tx.type === 'sale' ? 'text-[#047857]' : 'text-red-700'
                          }`}
                        >
                          {tx.type === 'sale' ? '+' : '-'}
                          {formatTZS(tx.amountTzs)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}

      {!isCashier && (
        <DailyClosingModal
          open={closingOpen}
          onClose={() => setClosingOpen(false)}
          businessName={businessName}
          businessPhone={businessPhone}
        />
      )}
    </div>
  );
}

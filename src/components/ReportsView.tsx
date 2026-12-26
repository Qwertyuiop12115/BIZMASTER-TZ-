import { useCallback, useEffect, useState } from 'react';
import { Download, RefreshCw } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api, type BusinessRecord, type ReportsPayload } from '../lib/api';
import { formatCompactTZS, formatTZS } from '../shared/plans';
import { buildReportWhatsAppMessage } from '../shared/whatsapp';
import { useI18n } from '../lib/i18nContext';
import { AlertBanner, TableSkeleton } from './UiPrimitives';
import { WhatsAppIcon } from './WhatsAppIcon';
import { WhatsAppShareModal } from './WhatsAppShareModal';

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

interface ReportsViewProps {
  business: BusinessRecord;
}

export function ReportsView({ business }: ReportsViewProps) {
  const {
    t,
    tr,
    language,
    formatDate,
    formatExpenseCategory,
    formatPaymentMethod,
    formatPaymentStatus,
    formatServerMessage,
  } = useI18n();

  const [report, setReport] = useState<ReportsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [waOpen, setWaOpen] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getReports();
      setReport(res);
    } catch (err) {
      setError(err instanceof Error ? formatServerMessage(err.message) : t.reports.loadError);
    } finally {
      setLoading(false);
    }
  }, [formatServerMessage, t.reports.loadError]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleExportSales = () => {
    if (!report) return;
    downloadCsv('bizmaster-tz-sales-report.csv', [
      t.reports.csvSalesHeaders,
      ...report.sales.map((s) => [
        new Date(s.soldAt).toISOString().slice(0, 10),
        s.itemName,
        s.quantity,
        s.unitPriceTzs,
        s.totalTzs,
        formatPaymentMethod(s.paymentMethod),
        formatPaymentStatus(s.paymentStatus),
        s.customerName ?? t.reports.walkInCsv,
      ]),
    ]);
  };

  const handleExportExpenses = () => {
    if (!report) return;
    downloadCsv('bizmaster-tz-expenses-report.csv', [
      t.reports.csvExpensesHeaders,
      ...report.expenses.map((e) => [
        new Date(e.incurredAt).toISOString().slice(0, 10),
        e.title,
        formatExpenseCategory(e.category),
        e.amountTzs,
        formatPaymentMethod(e.paymentMethod),
        e.notes,
      ]),
    ]);
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-28 animate-pulse rounded-xl border border-slate-200 bg-white" />
        <TableSkeleton rows={6} />
      </div>
    );
  }

  const localizedExpenseData =
    report?.expenseBreakdown.slice(0, 6).map((row) => ({
      ...row,
      label: formatExpenseCategory(row.category),
    })) ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#0B1F3A]">
            {t.reports.title}
          </h1>
          <p className="mt-1 text-sm text-slate-600">{t.reports.subtitle}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void load()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-[#0B1F3A] hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <RefreshCw className="h-4 w-4" />
            {t.common.refresh}
          </button>
          <button
            type="button"
            onClick={() => setWaOpen(true)}
            disabled={!report}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#128C7E] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0e7065] disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <WhatsAppIcon className="h-4 w-4 shrink-0" />
            {t.whatsapp.shareReportBtn}
          </button>
          <button
            type="button"
            onClick={handleExportSales}
            disabled={!report || report.sales.length === 0}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-[#0B1F3A] hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Download className="h-4 w-4" />
            {t.reports.salesCsv}
          </button>
          <button
            type="button"
            onClick={handleExportExpenses}
            disabled={!report || report.expenses.length === 0}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B1F3A] px-3.5 py-2 text-sm font-medium text-white hover:bg-[#132C50] disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Download className="h-4 w-4" />
            {t.reports.expensesCsv}
          </button>
        </div>
      </div>

      {error && (
        <AlertBanner type="error" message={error} onDismiss={() => setError(null)} />
      )}

      {report && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-xs font-medium text-slate-500">{t.reports.grossProfit}</p>
              <p className="mt-2 font-mono text-xl font-semibold text-[#0B1F3A] tabular-nums">
                {formatTZS(report.totals.grossProfit)}
              </p>
              <p className="mt-1 text-xs text-slate-500">{t.reports.grossProfitDesc}</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-xs font-medium text-slate-500">{t.reports.netProfit}</p>
              <p
                className={`mt-2 font-mono text-xl font-semibold tabular-nums ${
                  report.totals.estimatedNetProfit < 0 ? 'text-red-700' : 'text-[#047857]'
                }`}
              >
                {formatTZS(report.totals.estimatedNetProfit)}
              </p>
              <p className="mt-1 text-xs text-slate-500">{t.reports.netProfitDesc}</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-xs font-medium text-slate-500">{t.reports.inventoryValue}</p>
              <p className="mt-2 font-mono text-xl font-semibold text-[#0B1F3A] tabular-nums">
                {formatTZS(report.totals.inventoryValue)}
              </p>
              <p className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
                {tr(t.reports.retailLabel, {
                  amount: formatTZS(report.totals.retailStockValue),
                })}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-xs font-medium text-slate-500">{t.reports.customerDebt}</p>
              <p className="mt-2 font-mono text-xl font-semibold text-amber-800 tabular-nums">
                {formatTZS(report.totals.totalCustomerDebt)}
              </p>
              <p className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
                {tr(t.reports.creditSalesLabel, {
                  amount: formatTZS(report.totals.creditSales),
                })}
              </p>
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            {/* Expense Breakdown */}
            <section className="rounded-xl border border-slate-200 bg-white p-5">
              <h2 className="font-display text-base font-semibold text-[#0B1F3A]">
                {t.reports.expensesByCategory}
              </h2>
              {localizedExpenseData.length === 0 ? (
                <p className="mt-6 text-sm text-slate-500">{t.reports.noExpenses}</p>
              ) : (
                <div className="mt-4 h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={localizedExpenseData}
                      layout="vertical"
                      margin={{ top: 4, right: 16, left: 0, bottom: 0 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                      <XAxis
                        type="number"
                        tickFormatter={(v) => formatCompactTZS(Number(v)).replace('TZS ', '')}
                        tick={{ fontSize: 11, fill: '#64748B' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis
                        type="category"
                        dataKey="label"
                        width={135}
                        tick={{ fontSize: 11, fill: '#334155' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip formatter={(value) => formatTZS(Number(value))} />
                      <Bar
                        dataKey="amountTzs"
                        name={t.reports.chartAmountName}
                        fill="#0B1F3A"
                        radius={[0, 4, 4, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </section>

            {/* Collected cash by payment method */}
            <section className="rounded-xl border border-slate-200 bg-white p-5">
              <h2 className="font-display text-base font-semibold text-[#0B1F3A]">
                {t.reports.salesByMethod}
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                {tr(t.reports.collectedCashNote, {
                  total: formatTZS(report.totals.collectedCashTotal),
                  paid: formatTZS(report.totals.paidSalesCash),
                  debtPaid: formatTZS(report.totals.debtPaymentsCollected),
                })}
              </p>
              {report.paymentMethodBreakdown.length === 0 ? (
                <p className="mt-6 text-sm text-slate-500">{t.reports.noSales}</p>
              ) : (
                <ul className="mt-4 divide-y divide-slate-100">
                  {report.paymentMethodBreakdown.map((item) => {
                    const share =
                      report.totals.collectedCashTotal > 0
                        ? Math.round((item.amountTzs / report.totals.collectedCashTotal) * 100)
                        : 0;
                    return (
                      <li key={item.method} className="py-3">
                        <div className="flex items-center justify-between text-sm">
                          <span className="font-medium text-[#0B1F3A]">
                            {formatPaymentMethod(item.method)}
                          </span>
                          <span className="font-mono font-semibold text-[#047857] tabular-nums">
                            {formatTZS(item.amountTzs)}
                          </span>
                        </div>
                        <div className="mt-2 flex items-center gap-3">
                          <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
                            <div
                              className="h-full rounded-full bg-[#047857]"
                              style={{ width: `${share}%` }}
                            />
                          </div>
                          <span className="w-10 text-right font-mono text-xs text-slate-500 tabular-nums">
                            {share}%
                          </span>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </div>
        </>
      )}

      {report && (
        <WhatsAppShareModal
          open={waOpen}
          title={t.whatsapp.shareReportTitle}
          initialMessage={buildReportWhatsAppMessage(
            {
              businessName: business.name,
              dateLabel: formatDate(new Date().toISOString()),
              totalSalesTzs: report.totals.totalSales,
              collectedCashTzs: report.totals.collectedCashTotal,
              creditSalesTzs: report.totals.creditSales,
              grossProfitTzs: report.totals.grossProfit,
              totalExpensesTzs: report.totals.totalExpenses,
              estimatedNetProfitTzs: report.totals.estimatedNetProfit,
              totalCustomerDebtTzs: report.totals.totalCustomerDebt,
              inventoryValueTzs: report.totals.inventoryValue,
              salesCount: report.sales.length,
              paymentMethods: report.paymentMethodBreakdown.map((pm) => ({
                label: formatPaymentMethod(pm.method),
                amountTzs: pm.amountTzs,
              })),
            },
            language,
          )}
          onClose={() => setWaOpen(false)}
        />
      )}
    </div>
  );
}

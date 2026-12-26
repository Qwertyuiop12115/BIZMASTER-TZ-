import { useCallback, useEffect, useState } from 'react';
import { Calendar, Printer, RefreshCw, Wallet, X } from 'lucide-react';
import { api, type DailyClosingSummary } from '../lib/api';
import { formatTZS } from '../shared/plans';
import { buildDailyClosingWhatsAppMessage } from '../shared/whatsapp';
import { useI18n } from '../lib/i18nContext';
import { WhatsAppIcon } from './WhatsAppIcon';
import { WhatsAppShareModal } from './WhatsAppShareModal';
import { AlertBanner } from './UiPrimitives';

interface DailyClosingModalProps {
  open: boolean;
  onClose: () => void;
  businessName: string;
  businessPhone?: string;
}

function getTodayEatKey(): string {
  const eat = new Date(Date.now() + 3 * 60 * 60 * 1000);
  return eat.toISOString().slice(0, 10);
}

export function DailyClosingModal({
  open,
  onClose,
  businessName,
  businessPhone,
}: DailyClosingModalProps) {
  const { language, formatDate, formatPaymentMethod, formatServerMessage } = useI18n();
  const isSw = language === 'sw';
  const [dateKey, setDateKey] = useState<string>(getTodayEatKey);
  const [closing, setClosing] = useState<DailyClosingSummary | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [waOpen, setWaOpen] = useState(false);

  const load = useCallback(
    async (targetDate: string) => {
      setLoading(true);
      setError(null);
      try {
        const res = await api.getDailyClosing(targetDate);
        setClosing(res.closing);
      } catch (err) {
        setError(
          err instanceof Error
            ? formatServerMessage(err.message)
            : isSw
              ? 'Imeshindikana kupakia hesabu za siku.'
              : 'Unable to load daily cash closing.',
        );
      } finally {
        setLoading(false);
      }
    },
    [formatServerMessage, isSw],
  );

  useEffect(() => {
    if (open) {
      void load(dateKey);
    }
  }, [open, dateKey, load]);

  if (!open) return null;

  const waMessage = closing
    ? buildDailyClosingWhatsAppMessage(
        {
          businessName,
          dateLabel: formatDate(`${closing.dateKey}T12:00:00Z`),
          salesCount: closing.salesCount,
          totalSalesTzs: closing.totalSales,
          cashSalesTzs: closing.cashSales,
          mobileMoneySalesTzs: closing.mobileMoneySales,
          bankCardSalesTzs: closing.bankCardSales,
          creditSalesTzs: closing.creditSales,
          debtPaymentsTotalTzs: closing.debtPaymentsTotal,
          debtPaymentsCashTzs: closing.debtPaymentsCash,
          totalExpensesTzs: closing.totalExpenses,
          cashExpensesTzs: closing.cashExpenses,
          expectedCashInDrawerTzs: closing.expectedCashInDrawer,
          estimatedProfitTzs: closing.estimatedProfit,
        },
        language,
      )
    : '';

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-[#061325]/60 p-4 backdrop-blur-[2px]"
        role="dialog"
        aria-modal="true"
        aria-label={isSw ? 'Funga Hesabu za Siku' : 'Daily Cash Closing'}
      >
        <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-xl">
          <div className="flex items-start justify-between gap-3 border-b border-slate-100 bg-[#0B1F3A] px-5 py-4 text-white">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#10B981]/20 text-[#10B981]">
                <Wallet className="h-5 w-5" />
              </div>
              <div>
                <h2 className="font-display text-base font-bold">
                  {isSw ? 'Funga Hesabu za Siku' : 'Daily Cash Closing'}
                </h2>
                <p className="text-xs text-slate-300">
                  {isSw
                    ? 'Pesa halisi inayopaswa kuwa kwenye droo'
                    : 'Expected cash & shift summary for your shop'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1 text-slate-300 hover:bg-white/10 hover:text-white"
              aria-label={isSw ? 'Funga' : 'Close'}
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="space-y-5 p-5">
            {/* Date picker row */}
            <div className="flex items-center justify-between gap-3">
              <label
                htmlFor="closing-date"
                className="inline-flex items-center gap-2 text-xs font-medium text-slate-600"
              >
                <Calendar className="h-4 w-4 text-[#047857]" />
                {isSw ? 'Chagua Tarehe:' : 'Select Date:'}
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="closing-date"
                  type="date"
                  value={dateKey}
                  max={getTodayEatKey()}
                  onChange={(e) => setDateKey(e.target.value || getTodayEatKey())}
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-[#0B1F3A] focus:border-[#047857] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => void load(dateKey)}
                  className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50"
                  aria-label={isSw ? 'Onyesha upya' : 'Refresh'}
                >
                  <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
                </button>
              </div>
            </div>

            {error && <AlertBanner type="error" message={error} onDismiss={() => setError(null)} />}

            {loading && !closing ? (
              <div className="space-y-3 py-6">
                <div className="h-20 animate-pulse rounded-xl bg-slate-100" />
                <div className="h-32 animate-pulse rounded-xl bg-slate-100" />
              </div>
            ) : closing ? (
              <>
                {/* Dominant Expected Cash in Drawer readout */}
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/80 p-5 text-center">
                  <p className="text-xs font-semibold text-emerald-900">
                    {isSw
                      ? 'PESA HALISI KWENYE DROO (TASLIMU)'
                      : 'EXPECTED CASH IN DRAWER'}
                  </p>
                  <p className="mt-1.5 font-mono text-3xl font-bold text-[#047857] tabular-nums">
                    {formatTZS(closing.expectedCashInDrawer)}
                  </p>
                  <p className="mt-1 text-xs text-emerald-800/90">
                    {isSw
                      ? 'Mauzo Cash + Malipo ya Madeni Cash − Matumizi Cash'
                      : 'Cash Sales + Cash Debt Payments − Cash Expenses'}
                  </p>
                </div>

                {/* Clean breakdown ledger */}
                <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white text-sm">
                  <div className="flex items-center justify-between px-4 py-3">
                    <span className="text-slate-600">
                      {isSw ? `Jumla ya Mauzo (${closing.salesCount})` : `Total Sales (${closing.salesCount})`}
                    </span>
                    <span className="font-mono font-semibold text-[#0B1F3A] tabular-nums">
                      {formatTZS(closing.totalSales)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between px-4 py-2.5 text-xs">
                    <span className="text-slate-500">
                      • {isSw ? 'Taslimu (Cash)' : 'Cash Sales'}
                    </span>
                    <span className="font-mono font-medium text-[#0B1F3A] tabular-nums">
                      {formatTZS(closing.cashSales)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between px-4 py-2.5 text-xs">
                    <span className="text-slate-500">
                      • {isSw ? 'Simu (M-Pesa / Tigo / Airtel / Halo)' : 'Mobile Money Sales'}
                    </span>
                    <span className="font-mono font-medium text-[#0B1F3A] tabular-nums">
                      {formatTZS(closing.mobileMoneySales)}
                    </span>
                  </div>
                  {closing.bankCardSales > 0 && (
                    <div className="flex items-center justify-between px-4 py-2.5 text-xs">
                      <span className="text-slate-500">
                        • {isSw ? 'Benki / Kadi' : 'Bank / Card'}
                      </span>
                      <span className="font-mono font-medium text-[#0B1F3A] tabular-nums">
                        {formatTZS(closing.bankCardSales)}
                      </span>
                    </div>
                  )}
                  <div className="flex items-center justify-between px-4 py-2.5 text-xs">
                    <span className="text-slate-500">
                      • {isSw ? 'Mauzo ya Mkopo' : 'Credit Sales'}
                    </span>
                    <span className="font-mono font-medium text-amber-800 tabular-nums">
                      {formatTZS(closing.creditSales)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between px-4 py-3">
                    <span className="text-slate-600">
                      {isSw ? 'Malipo ya Madeni (Jumla)' : 'Debt Payments Collected'}
                    </span>
                    <span className="font-mono font-medium text-[#047857] tabular-nums">
                      +{formatTZS(closing.debtPaymentsTotal)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between px-4 py-3">
                    <span className="text-slate-600">
                      {isSw
                        ? `Matumizi ya Siku (${closing.expensesCount})`
                        : `Expenses (${closing.expensesCount})`}
                    </span>
                    <span className="font-mono font-medium text-red-700 tabular-nums">
                      -{formatTZS(closing.totalExpenses)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between bg-slate-50 px-4 py-3 font-semibold">
                    <span className="text-[#0B1F3A]">
                      {isSw ? 'Kadirio la Faida ya Siku' : 'Estimated Daily Profit'}
                    </span>
                    <span
                      className={`font-mono tabular-nums ${
                        closing.estimatedProfit < 0 ? 'text-red-700' : 'text-[#047857]'
                      }`}
                    >
                      {formatTZS(closing.estimatedProfit)}
                    </span>
                  </div>
                </div>

                {closing.paymentBreakdown.length > 0 && (
                  <div className="rounded-xl border border-slate-100 bg-slate-50 px-4 py-3">
                    <p className="mb-2 text-xs font-medium text-slate-600">
                      {isSw ? 'Mgawanyo wa Njia za Malipo:' : 'By Payment Method:'}
                    </p>
                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-700">
                      {closing.paymentBreakdown.map((pm) => (
                        <span key={pm.method} className="tabular-nums">
                          {formatPaymentMethod(pm.method)}:{' '}
                          <strong className="font-mono">{formatTZS(pm.amountTzs)}</strong>
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2.5 pt-1 print:hidden">
                  <button
                    type="button"
                    onClick={() => setWaOpen(true)}
                    className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-[#047857] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#065f46]"
                  >
                    <WhatsAppIcon className="h-4 w-4 shrink-0" />
                    {isSw ? 'Tuma WhatsApp' : 'Send via WhatsApp'}
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-[#0B1F3A] hover:bg-slate-50"
                  >
                    <Printer className="h-4 w-4" />
                    {isSw ? 'Chapisha' : 'Print'}
                  </button>
                </div>
              </>
            ) : null}
          </div>
        </div>
      </div>

      <WhatsAppShareModal
        open={waOpen}
        onClose={() => setWaOpen(false)}
        title={isSw ? 'Tuma Ripoti ya Kufunga Siku' : 'Share Daily Closing Report'}
        initialPhone={businessPhone ?? null}
        initialMessage={waMessage}
      />
    </>
  );
}

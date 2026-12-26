import { useCallback, useEffect, useState } from 'react';
import {
  Check,
  Clock,
  CreditCard,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  XCircle,
} from 'lucide-react';
import {
  api,
  type SubscriptionPaymentRecord,
  type SubscriptionRecord,
} from '../lib/api';
import { formatTZS, PLAN_BY_CODE, SUBSCRIPTION_PLANS, type PlanCode } from '../shared/plans';
import { useI18n } from '../lib/i18nContext';
import { AlertBanner } from './UiPrimitives';
import { StakabaCheckoutModal } from './StakabaCheckoutModal';

interface SubscriptionViewProps {
  subscription: SubscriptionRecord;
  productCount: number;
  onSubscriptionUpdated: (sub: SubscriptionRecord) => void;
}

export function SubscriptionView({
  subscription,
  productCount,
  onSubscriptionUpdated,
}: SubscriptionViewProps) {
  const {
    language,
    t,
    tr,
    formatDate,
    formatPlanName,
    formatPlanShortName,
    formatPlanAudience,
    formatPlanCadence,
    formatPlanFeatures,
    formatServerMessage,
  } = useI18n();
  const isSw = language === 'sw';

  const [busyPlan, setBusyPlan] = useState<string | null>(null);
  const [checkoutPlan, setCheckoutPlan] = useState<'basic' | 'standard' | 'premium' | null>(null);
  const [gatewayStatus, setGatewayStatus] = useState<{
    configured: boolean;
    mode: 'sandbox' | 'live' | 'live_blocked' | 'unconfigured';
  }>({ configured: false, mode: 'unconfigured' });
  const [payments, setPayments] = useState<SubscriptionPaymentRecord[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [rowBusyId, setRowBusyId] = useState<number | null>(null);
  const [message, setMessage] = useState<{
    type: 'success' | 'info' | 'error';
    text: string;
  } | null>(null);

  const loadBillingData = useCallback(async () => {
    setLoadingHistory(true);
    try {
      const [statusRes, payRes] = await Promise.all([
        api.getStakabaStatus(),
        api.getSubscriptionPayments(),
      ]);
      setGatewayStatus({ configured: statusRes.configured, mode: statusRes.mode });
      setPayments(payRes.payments);
    } catch {
      // Keep UI usable even if status endpoint fails temporarily
    } finally {
      setLoadingHistory(false);
    }
  }, []);

  useEffect(() => {
    void loadBillingData();
  }, [loadBillingData]);

  const currentPlan = PLAN_BY_CODE[subscription.planCode as PlanCode] ?? PLAN_BY_CODE.free;
  const pendingPlan = subscription.pendingUpgradePlan
    ? PLAN_BY_CODE[subscription.pendingUpgradePlan as PlanCode]
    : null;

  const usagePercent =
    currentPlan.productLimit !== null
      ? Math.min(100, Math.round((productCount / currentPlan.productLimit) * 100))
      : null;

  const handleRequestUpgrade = async (planCode: 'basic' | 'standard' | 'premium' | null) => {
    setBusyPlan(planCode ?? 'cancel');
    setMessage(null);
    try {
      const res = await api.requestPlanUpgrade(planCode);
      onSubscriptionUpdated(res.subscription);
      setMessage({ type: 'info', text: formatServerMessage(res.message) });
    } catch (err) {
      setMessage({
        type: 'error',
        text: err instanceof Error ? formatServerMessage(err.message) : t.subscription.saveError,
      });
    } finally {
      setBusyPlan(null);
    }
  };

  const handleVerifyRow = async (paymentId: number) => {
    setRowBusyId(paymentId);
    setMessage(null);
    try {
      const res = await api.verifyStakabaPayment(paymentId);
      setPayments((prev) => prev.map((p) => (p.id === paymentId ? res.payment : p)));
      if (res.activated || res.alreadyProcessed) {
        onSubscriptionUpdated(res.subscription);
      }
      setMessage({
        type: res.verifiedStatus === 'SUCCESS' ? 'success' : res.verifiedStatus === 'PENDING' ? 'info' : 'error',
        text: res.message,
      });
    } catch (err) {
      setMessage({
        type: 'error',
        text: err instanceof Error ? err.message : isSw ? 'Imeshindikana kuthibitisha malipo.' : 'Failed to verify payment.',
      });
    } finally {
      setRowBusyId(null);
    }
  };

  const handleCancelRow = async (paymentId: number) => {
    setRowBusyId(paymentId);
    setMessage(null);
    try {
      const res = await api.cancelStakabaPayment(paymentId);
      setPayments((prev) => prev.map((p) => (p.id === paymentId ? res.payment : p)));
      setMessage({ type: 'info', text: res.message });
    } catch (err) {
      setMessage({
        type: 'error',
        text: err instanceof Error ? err.message : isSw ? 'Imeshindikana kughairi malipo.' : 'Failed to cancel payment.',
      });
    } finally {
      setRowBusyId(null);
    }
  };

  const handleModalPaymentUpdated = useCallback(
    (payment: SubscriptionPaymentRecord, updatedSub?: SubscriptionRecord) => {
      setPayments((prev) => {
        const idx = prev.findIndex((p) => p.id === payment.id);
        if (idx === -1) return [payment, ...prev];
        const next = [...prev];
        next[idx] = payment;
        return next;
      });
      if (updatedSub) {
        onSubscriptionUpdated(updatedSub);
        setMessage({
          type: 'success',
          text: isSw
            ? `Malipo yamethibitishwa! Mpango wako wa ${formatPlanName(updatedSub.planCode)} sasa upo hewani.`
            : `Payment verified! Your ${formatPlanName(updatedSub.planCode)} is now active.`,
        });
      }
    },
    [formatPlanName, isSw, onSubscriptionUpdated],
  );

  const statusBadge = (status: string) => {
    if (status === 'verified') {
      return (
        <span className="inline-flex items-center gap-1 rounded bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-[#047857]">
          <Check className="h-3 w-3" />
          {isSw ? 'Imethibitishwa' : 'Verified'}
        </span>
      );
    }
    if (status === 'pending') {
      return (
        <span className="inline-flex items-center gap-1 rounded bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-900">
          <Clock className="h-3 w-3" />
          {isSw ? 'Inasubiri' : 'Pending'}
        </span>
      );
    }
    if (status === 'cancelled') {
      return (
        <span className="inline-flex items-center gap-1 rounded bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
          <XCircle className="h-3 w-3" />
          {isSw ? 'Imeghairiwa' : 'Cancelled'}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 rounded bg-red-100 px-2 py-0.5 text-[11px] font-semibold text-red-700">
        <XCircle className="h-3 w-3" />
        {status === 'rejected'
          ? isSw
            ? 'Imekataliwa'
            : 'Rejected'
          : isSw
            ? 'Imeshindikana'
            : 'Failed'}
      </span>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#0B1F3A]">
            {t.subscription.title}
          </h1>
          <p className="mt-1 text-sm text-slate-600">{t.subscription.subtitle}</p>
        </div>
        <span
          className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold ${
            gatewayStatus.mode === 'live'
              ? 'border-emerald-200 bg-emerald-50 text-[#047857]'
              : gatewayStatus.mode === 'sandbox'
                ? 'border-amber-200 bg-amber-50 text-amber-900'
                : 'border-slate-200 bg-slate-50 text-slate-600'
          }`}
        >
          <ShieldCheck className="h-3.5 w-3.5" />
          {gatewayStatus.mode === 'live'
            ? isSw
              ? 'Stakaba Live Tayari (Malipo Halisi)'
              : 'Stakaba Live Ready'
            : gatewayStatus.mode === 'sandbox'
              ? isSw
                ? 'Stakaba Sandbox Tayari (Majaribio)'
                : 'Stakaba Sandbox Ready (Test Mode)'
              : gatewayStatus.mode === 'live_blocked'
                ? isSw
                  ? 'Live Inasubiri Ruhusa (STAKABA_ALLOW_LIVE)'
                  : 'Live Awaiting STAKABA_ALLOW_LIVE'
                : isSw
                  ? 'Stakaba Haijasanidiwa'
                  : 'Stakaba Not Configured'}
        </span>
      </div>

      {/* Current Subscription Card */}
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500">
              {t.subscription.currentActiveLabel}
            </p>
            <h2 className="mt-1 font-display text-2xl font-bold text-[#0B1F3A]">
              {formatPlanName(currentPlan.code)}
              <span className="ml-2 font-mono text-base font-medium text-[#047857] tabular-nums">
                {currentPlan.priceLabel}
                {currentPlan.priceTzs > 0 ? t.common.perMonth : ''}
              </span>
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              {tr(t.subscription.activeSince, { date: formatDate(subscription.startedAt) })} ·{' '}
              {currentPlan.userLimit}{' '}
              {currentPlan.userLimit === 1 ? t.common.userSingular : t.common.userPlural} ·{' '}
              {currentPlan.productLimit === null
                ? t.common.unlimitedProducts
                : tr(t.common.maxProducts, { limit: currentPlan.productLimit })}
              {subscription.expiresAt ? (
                <>
                  {' '}
                  · {isSw ? 'Hadi' : 'Expires'} {formatDate(subscription.expiresAt)}
                </>
              ) : null}
            </p>
          </div>

          <div className="w-full max-w-xs">
            <div className="flex items-center justify-between text-xs font-medium text-slate-600">
              <span>{t.subscription.productsUsed}</span>
              <span className="font-mono tabular-nums">
                {productCount}
                {currentPlan.productLimit !== null
                  ? ` / ${currentPlan.productLimit}`
                  : ` ${t.common.unlimited}`}
              </span>
            </div>
            {usagePercent !== null && (
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100">
                <div
                  className={`h-full rounded-full ${
                    usagePercent >= 90 ? 'bg-amber-600' : 'bg-[#047857]'
                  }`}
                  style={{ width: `${usagePercent}%` }}
                />
              </div>
            )}
          </div>
        </div>

        <div className="mt-5 flex items-start gap-3 rounded-lg border border-emerald-200 bg-emerald-50/60 px-4 py-3 text-sm text-emerald-950">
          <Smartphone className="mt-0.5 h-4 w-4 shrink-0 text-[#047857]" />
          <p>
            {gatewayStatus.mode === 'live'
              ? isSw
                ? 'Malipo ya simu (HaloPesa, M-Pesa, Mixx by Yas / Tigo Pesa na Airtel Money) yameunganishwa moja kwa moja kupitia Stakaba Live. Utapokea ujumbe wa PIN kwenye simu yako na mpango utawaka automatic baada ya seva kuthibitisha.'
                : 'Mobile Money payments (HaloPesa, M-Pesa, Mixx by Yas / Tigo Pesa, and Airtel Money) are live via Stakaba. Approve the STK/USSD PIN prompt on your phone and your plan activates automatically after server verification.'
              : isSw
                ? 'Malipo ya simu (HaloPesa, M-Pesa, Mixx by Yas / Tigo Pesa na Airtel Money) yameunganishwa kupitia Stakaba Sandbox. Hii ni hali ya majaribio — hakuna pesa halisi inayokatwa. Mpango unawashwa tu baada ya seva kuthibitisha malipo.'
                : 'Mobile Money payments (HaloPesa, M-Pesa, Mixx by Yas / Tigo Pesa, and Airtel Money) are connected via Stakaba Sandbox. This is test mode — no real funds are charged. Plans activate only after server-side verification.'}
          </p>
        </div>

        {pendingPlan && (
          <div className="mt-4 flex flex-col items-start justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-800 sm:flex-row sm:items-center">
            <p>
              {tr(t.subscription.pendingBanner, {
                pendingPlan: formatPlanName(pendingPlan.code),
                price: pendingPlan.priceLabel,
                currentPlan: formatPlanName(currentPlan.code),
              })}
            </p>
            <button
              type="button"
              onClick={() => void handleRequestUpgrade(null)}
              disabled={busyPlan !== null}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 whitespace-nowrap shrink-0"
            >
              {busyPlan === 'cancel' ? t.common.clearing : t.subscription.cancelRequest}
            </button>
          </div>
        )}
      </section>

      {message && (
        <AlertBanner
          type={message.type}
          message={message.text}
          onDismiss={() => setMessage(null)}
        />
      )}

      {/* Plan Comparison Grid */}
      <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-4">
        {SUBSCRIPTION_PLANS.map((plan) => {
          const isCurrent = subscription.planCode === plan.code;
          const isPending = subscription.pendingUpgradePlan === plan.code;
          const isPaid = plan.code !== 'free';

          return (
            <div
              key={plan.code}
              className={`flex flex-col rounded-xl border bg-white p-6 ${
                isCurrent
                  ? 'border-[#047857] ring-1 ring-[#047857]'
                  : plan.highlighted
                    ? 'border-[#0B1F3A]'
                    : 'border-slate-200'
              }`}
            >
              <div>
                <p className="text-xs font-medium text-slate-500">
                  {isCurrent
                    ? t.subscription.currentPlanTag
                    : isPending
                      ? t.subscription.upgradeRequestedTag
                      : formatPlanAudience(plan.code)}
                </p>
                <h3 className="mt-1 font-display text-xl font-bold text-[#0B1F3A]">
                  {formatPlanName(plan.code)}
                </h3>
                <div className="mt-4 flex items-baseline gap-2">
                  <span className="font-mono text-2xl font-semibold text-[#0B1F3A] tabular-nums">
                    {plan.priceLabel}
                  </span>
                  <span className="text-xs text-slate-500">
                    {formatPlanCadence(plan.code)}
                  </span>
                </div>
              </div>

              <div className="my-5 border-t border-slate-100" />

              <ul className="flex-1 space-y-3 text-sm text-slate-700">
                {formatPlanFeatures(plan.code).map((feat) => (
                  <li key={feat} className="flex items-start gap-2.5">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#047857]" />
                    <span>{feat}</span>
                  </li>
                ))}
              </ul>

              {isPaid ? (
                <div className="mt-7 space-y-2">
                  <button
                    type="button"
                    onClick={() =>
                      setCheckoutPlan(plan.code as 'basic' | 'standard' | 'premium')
                    }
                    className={`w-full inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      plan.highlighted
                        ? 'bg-[#0B1F3A] text-white hover:bg-[#132C50]'
                        : 'bg-[#047857] text-white hover:bg-[#065f46]'
                    }`}
                  >
                    <Smartphone className="h-4 w-4" />
                    {isCurrent
                      ? isSw
                        ? 'Lipia / Ongeza Muda'
                        : 'Renew Plan'
                      : isSw
                        ? `Lipia ${formatPlanShortName(plan.code)}`
                        : `Pay for ${formatPlanShortName(plan.code)}`}
                  </button>

                  {!isCurrent && (
                    <button
                      type="button"
                      onClick={() =>
                        void handleRequestUpgrade(plan.code as 'basic' | 'standard' | 'premium')
                      }
                      disabled={busyPlan !== null || isPending}
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-60"
                    >
                      {busyPlan === plan.code
                        ? t.common.savingRequest
                        : isPending
                          ? t.subscription.upgradeRequestedBtn
                          : isSw
                            ? 'Hifadhi ombi kwa msimamizi'
                            : 'Save request for admin'}
                    </button>
                  )}
                </div>
              ) : (
                <button
                  type="button"
                  disabled
                  className="mt-7 w-full rounded-lg border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm font-medium text-slate-500"
                >
                  {isCurrent ? t.subscription.activePlanBtn : t.subscription.defaultStarterBtn}
                </button>
              )}
            </div>
          );
        })}
      </div>

      {/* Business Subscription Payment History */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-6 py-4">
          <div className="flex items-center gap-2">
            <CreditCard className="h-4 w-4 text-[#0B1F3A]" />
            <div>
              <h2 className="text-sm font-bold text-[#0B1F3A]">
                {isSw ? 'Historia ya Malipo ya Usajili' : 'Subscription Payment History'}
              </h2>
              <p className="text-xs text-slate-500">
                {isSw
                  ? 'Miamala ya biashara yako pekee — ikijumuisha kumbukumbu za Stakaba na hali ya uthibitisho.'
                  : 'Payments for your business only — including Stakaba references and verification status.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void loadBillingData()}
            disabled={loadingHistory}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-[#0B1F3A] hover:bg-slate-50 disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loadingHistory ? 'animate-spin' : ''}`} />
            {isSw ? 'Sasisha' : 'Refresh'}
          </button>
        </div>

        {loadingHistory && payments.length === 0 ? (
          <div className="p-6 text-xs text-slate-500">
            {isSw ? 'Inapakia historia...' : 'Loading payment history...'}
          </div>
        ) : payments.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            {isSw
              ? 'Bado hakuna muamala wa malipo ya usajili uliorekodiwa.'
              : 'No subscription payment transactions recorded yet.'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-left text-xs">
              <thead className="border-b border-slate-100 bg-slate-50 text-[11px] font-semibold uppercase text-slate-500">
                <tr>
                  <th className="px-5 py-3">{isSw ? 'Kumbukumbu' : 'Reference'}</th>
                  <th className="px-5 py-3">{isSw ? 'Mpango' : 'Plan'}</th>
                  <th className="px-5 py-3">{isSw ? 'Njia / Namba' : 'Method / Phone'}</th>
                  <th className="px-5 py-3 text-right">{isSw ? 'Kiasi' : 'Amount'}</th>
                  <th className="px-5 py-3">{isSw ? 'Hali' : 'Status'}</th>
                  <th className="px-5 py-3">{isSw ? 'Tarehe' : 'Date'}</th>
                  <th className="px-5 py-3 text-right">{isSw ? 'Hatua' : 'Actions'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {payments.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3 font-mono text-[#0B1F3A]">
                      {p.paymentReference || '—'}
                      {p.environment === 'sandbox' && (
                        <span className="ml-1.5 rounded bg-amber-100 px-1.5 py-0.5 text-[9px] font-bold uppercase text-amber-900">
                          test
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-3 font-medium text-[#0B1F3A]">
                      {formatPlanShortName(p.planCode)}
                      {p.durationMonths > 0 ? ` · ${p.durationMonths}m` : ''}
                    </td>
                    <td className="px-5 py-3 text-slate-600">
                      {p.paymentMethod}
                      {p.mobileNumber ? (
                        <span className="ml-1 font-mono text-[11px] text-slate-500">
                          ({p.mobileNumber})
                        </span>
                      ) : null}
                    </td>
                    <td className="px-5 py-3 text-right font-mono font-semibold text-[#0B1F3A] tabular-nums">
                      {formatTZS(p.amountTzs)}
                    </td>
                    <td className="px-5 py-3">{statusBadge(p.status)}</td>
                    <td className="px-5 py-3 text-slate-500 tabular-nums">
                      {formatDate(p.createdAt)}
                    </td>
                    <td className="px-5 py-3 text-right">
                      {p.provider === 'stakaba' && p.status === 'pending' ? (
                        <div className="inline-flex items-center gap-1.5">
                          {p.paymentReference && (
                            <button
                              type="button"
                              onClick={() => void handleVerifyRow(p.id)}
                              disabled={rowBusyId === p.id}
                              className="rounded border border-emerald-300 bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-[#047857] hover:bg-emerald-100 disabled:opacity-60"
                            >
                              {isSw ? 'Thibitisha' : 'Verify'}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => void handleCancelRow(p.id)}
                            disabled={rowBusyId === p.id}
                            className="rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-100 disabled:opacity-60"
                          >
                            {isSw ? 'Ghairi' : 'Cancel'}
                          </button>
                        </div>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {checkoutPlan && (
        <StakabaCheckoutModal
          planCode={checkoutPlan}
          gatewayConfigured={gatewayStatus.configured}
          gatewayMode={gatewayStatus.mode}
          onClose={() => setCheckoutPlan(null)}
          onPaymentUpdated={handleModalPaymentUpdated}
        />
      )}
    </div>
  );
}

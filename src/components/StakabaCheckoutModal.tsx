import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  X,
  XCircle,
} from 'lucide-react';
import {
  api,
  type StakabaNetworkCode,
  type SubscriptionPaymentRecord,
  type SubscriptionRecord,
} from '../lib/api';
import { formatTZS, PLAN_BY_CODE } from '../shared/plans';
import { useI18n } from '../lib/i18nContext';

interface StakabaCheckoutModalProps {
  planCode: 'basic' | 'standard' | 'premium';
  gatewayConfigured: boolean;
  gatewayMode: 'sandbox' | 'live' | 'live_blocked' | 'unconfigured';
  onClose: () => void;
  onPaymentUpdated: (payment: SubscriptionPaymentRecord, subscription?: SubscriptionRecord) => void;
}

const NETWORK_OPTIONS: { code: StakabaNetworkCode; label: string; hint: string }[] = [
  { code: 'HaloPesa', label: 'HaloPesa', hint: '061 / 062' },
  { code: 'Mpesa', label: 'M-Pesa', hint: '074 / 075 / 076' },
  { code: 'TigoPesa', label: 'Mixx by Yas (Tigo)', hint: '065 / 067 / 071 / 077' },
  { code: 'AirtelMoney', label: 'Airtel Money', hint: '068 / 069 / 078' },
];

const DURATION_OPTIONS = [1, 3, 6, 12];

function suggestNetwork(phone: string): StakabaNetworkCode | null {
  const digits = phone.replace(/[^\d]/g, '');
  let local = '';
  if (digits.startsWith('255') && digits.length >= 5) {
    local = digits.slice(3, 5);
  } else if (digits.startsWith('0') && digits.length >= 3) {
    local = digits.slice(1, 3);
  } else if (digits.length >= 2) {
    local = digits.slice(0, 2);
  }
  if (local === '61' || local === '62') return 'HaloPesa';
  if (local === '74' || local === '75' || local === '76') return 'Mpesa';
  if (local === '65' || local === '67' || local === '71' || local === '77') return 'TigoPesa';
  if (local === '68' || local === '69' || local === '78') return 'AirtelMoney';
  return null;
}

function previewMsisdn(phone: string, allowSandboxFail: boolean): string | null {
  const digits = phone.replace(/[^\d]/g, '');
  let normalized = '';
  if (digits.startsWith('255') && digits.length === 12) normalized = digits;
  else if (digits.startsWith('0') && digits.length === 10) normalized = `255${digits.slice(1)}`;
  else if ((digits.startsWith('6') || digits.startsWith('7')) && digits.length === 9) {
    normalized = `255${digits}`;
  } else return null;
  if ((allowSandboxFail && normalized === '255000000001') || /^255[67]\d{8}$/.test(normalized)) {
    return normalized;
  }
  return null;
}

export function StakabaCheckoutModal({
  planCode,
  gatewayConfigured,
  gatewayMode,
  onClose,
  onPaymentUpdated,
}: StakabaCheckoutModalProps) {
  const { language, formatPlanName } = useI18n();
  const isSw = language === 'sw';
  const plan = PLAN_BY_CODE[planCode];

  const [durationMonths, setDurationMonths] = useState(1);
  const [network, setNetwork] = useState<StakabaNetworkCode>('HaloPesa');
  const [mobileNumber, setMobileNumber] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [activePayment, setActivePayment] = useState<SubscriptionPaymentRecord | null>(null);
  const [pollCount, setPollCount] = useState(0);
  const idempotencyRef = useRef<string>(
    `sub-${planCode}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`,
  );

  const isLive = gatewayMode === 'live';
  const isSandbox = gatewayMode === 'sandbox';
  const totalTzs = useMemo(() => plan.priceTzs * durationMonths, [plan.priceTzs, durationMonths]);
  const normalizedPreview = useMemo(
    () => previewMsisdn(mobileNumber, isSandbox),
    [mobileNumber, isSandbox],
  );

  const handlePhoneChange = (value: string) => {
    setMobileNumber(value);
    const suggested = suggestNetwork(value);
    if (suggested) setNetwork(suggested);
  };

  const resetForRetry = () => {
    setActivePayment(null);
    setError(null);
    setStatusMessage(null);
    setPollCount(0);
    idempotencyRef.current = `sub-${planCode}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  };

  const handleInitiate = async () => {
    setError(null);
    setStatusMessage(null);
    if (!normalizedPreview) {
      setError(
        isSw
          ? 'Weka namba sahihi ya simu ya Tanzania (mf. 0742000331, 0621000001 au 255742000331).'
          : 'Enter a valid Tanzanian mobile number (e.g. 0742000331, 0621000001, or 255742000331).',
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.initiateStakabaPayment({
        planCode,
        durationMonths,
        network,
        mobileNumber: normalizedPreview,
        idempotencyKey: idempotencyRef.current,
      });
      setActivePayment(res.payment);
      setStatusMessage(res.message);
      setPollCount(0);
      onPaymentUpdated(res.payment);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isSw
            ? 'Imeshindikana kuanzisha malipo ya Stakaba.'
            : 'Unable to initiate Stakaba payment.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerify = useCallback(
    async (silent = false) => {
      if (!activePayment) return;
      if (!silent) {
        setVerifying(true);
        setError(null);
      }
      try {
        const res = await api.verifyStakabaPayment(activePayment.id);
        setActivePayment(res.payment);
        setStatusMessage(res.message);
        onPaymentUpdated(res.payment, res.activated || res.alreadyProcessed ? res.subscription : undefined);
      } catch (err) {
        if (!silent) {
          setError(
            err instanceof Error
              ? err.message
              : isSw
                ? 'Imeshindikana kuthibitisha malipo sasa hivi.'
                : 'Unable to verify payment status right now.',
          );
        }
      } finally {
        if (!silent) setVerifying(false);
      }
    },
    [activePayment, isSw, onPaymentUpdated],
  );

  const handleCancel = async () => {
    if (!activePayment || activePayment.status !== 'pending') return;
    setCancelling(true);
    setError(null);
    try {
      const res = await api.cancelStakabaPayment(activePayment.id);
      setActivePayment(res.payment);
      setStatusMessage(res.message);
      onPaymentUpdated(res.payment);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isSw
            ? 'Imeshindikana kughairi muamala unaosubiri.'
            : 'Unable to cancel pending transaction.',
      );
    } finally {
      setCancelling(false);
    }
  };

  // Gentle auto-poll while transaction is pending (max 12 polls x 5s = 60s)
  useEffect(() => {
    if (!activePayment || activePayment.status !== 'pending' || !activePayment.paymentReference) {
      return;
    }
    if (pollCount >= 12) return;
    const timer = window.setTimeout(() => {
      setPollCount((c) => c + 1);
      void handleVerify(true);
    }, 5000);
    return () => window.clearTimeout(timer);
  }, [activePayment, pollCount, handleVerify]);

  const canPay = gatewayConfigured && (gatewayMode === 'sandbox' || gatewayMode === 'live');

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="stakaba-checkout-title"
    >
      <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 bg-slate-50 px-6 py-4">
          <div>
            <div className="flex items-center gap-2">
              <span
                className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                  isLive
                    ? 'bg-emerald-100 text-[#047857]'
                    : 'bg-amber-100 text-amber-900'
                }`}
              >
                {isLive
                  ? isSw
                    ? 'Stakaba · Malipo Halisi (Live)'
                    : 'Stakaba · Live Payment'
                  : isSw
                    ? 'Stakaba Sandbox · Majaribio'
                    : 'Stakaba Sandbox · Test Mode'}
              </span>
            </div>
            <h2
              id="stakaba-checkout-title"
              className="mt-1.5 font-display text-lg font-bold text-[#0B1F3A]"
            >
              {isSw
                ? `Lipia ${formatPlanName(planCode)}`
                : `Pay for ${formatPlanName(planCode)}`}
            </h2>
            <p className="text-xs text-slate-600">
              {isLive
                ? isSw
                  ? 'Utapokea ujumbe wa kuweka PIN kwenye simu yako kukamilisha malipo halisi.'
                  : 'You will receive an STK/USSD PIN prompt on your phone to complete this real payment.'
                : isSw
                  ? 'Malipo ya jaribio kupitia Stakaba — hakuna pesa halisi inayokatwa.'
                  : 'Sandbox test checkout via Stakaba — no real money is charged.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200/70 hover:text-slate-900"
            aria-label={isSw ? 'Funga' : 'Close'}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-5 p-6">
          {!canPay && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800">
              {gatewayMode === 'live_blocked'
                ? isSw
                  ? 'Ufunguo wa Live umewekwa lakini STAKABA_ALLOW_LIVE=true haijawekwa kwenye Settings → Secrets za seva.'
                  : 'Live Stakaba key detected, but STAKABA_ALLOW_LIVE=true is not enabled in server Settings → Secrets yet.'
                : isSw
                  ? 'Ufunguo wa STAKABA_SECRET_KEY haujapatikana kwenye seva. Hakikisha umewekwa kwenye Settings → Secrets.'
                  : 'STAKABA_SECRET_KEY is not configured on the server yet. Please set it in Settings → Secrets.'}
            </div>
          )}

          {!activePayment ? (
            <>
              {/* Plan & Duration Summary */}
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-medium text-slate-500">
                      {isSw ? 'Muda wa usajili' : 'Billing duration'}
                    </p>
                    <p className="mt-0.5 text-sm font-semibold text-[#0B1F3A]">
                      {formatTZS(plan.priceTzs)} / {isSw ? 'mwezi' : 'month'}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs font-medium text-slate-500">
                      {isSw ? 'Jumla ya kulipa' : 'Total due'}
                    </p>
                    <p className="font-mono text-xl font-bold text-[#047857] tabular-nums">
                      {formatTZS(totalTzs)}
                    </p>
                  </div>
                </div>
                <div className="mt-3 grid grid-cols-4 gap-2">
                  {DURATION_OPTIONS.map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setDurationMonths(m)}
                      className={`rounded-lg border px-2 py-1.5 text-xs font-semibold transition-colors ${
                        durationMonths === m
                          ? 'border-[#0B1F3A] bg-[#0B1F3A] text-white'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {m} {isSw ? (m === 1 ? 'mwezi' : 'miezi') : m === 1 ? 'mo' : 'mos'}
                    </button>
                  ))}
                </div>
              </div>

              {/* Network selector */}
              <div>
                <label className="mb-2 block text-xs font-semibold text-[#0B1F3A]">
                  {isSw ? 'Chagua mtandao wa simu' : 'Select mobile money network'}
                </label>
                <div className="grid grid-cols-2 gap-2.5">
                  {NETWORK_OPTIONS.map((opt) => (
                    <button
                      key={opt.code}
                      type="button"
                      onClick={() => setNetwork(opt.code)}
                      className={`flex flex-col items-start rounded-xl border px-3.5 py-2.5 text-left transition-colors ${
                        network === opt.code
                          ? 'border-[#047857] bg-emerald-50 ring-1 ring-[#047857]'
                          : 'border-slate-200 bg-white hover:bg-slate-50'
                      }`}
                    >
                      <span className="text-sm font-semibold text-[#0B1F3A]">{opt.label}</span>
                      <span className="text-[11px] text-slate-500">{opt.hint}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Phone number input */}
              <div>
                <label
                  htmlFor="stakaba-phone-input"
                  className="mb-1.5 block text-xs font-semibold text-[#0B1F3A]"
                >
                  {isSw ? 'Namba ya simu ya Tanzania' : 'Tanzanian mobile money number'}
                </label>
                <div className="relative">
                  <Smartphone className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="stakaba-phone-input"
                    type="tel"
                    inputMode="numeric"
                    value={mobileNumber}
                    onChange={(e) => handlePhoneChange(e.target.value)}
                    placeholder="0742000331 / 0621000001 / 255742000331"
                    className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-9 pr-3 font-mono text-sm text-[#0B1F3A] focus:border-[#047857] focus:outline-none focus:ring-2 focus:ring-emerald-100"
                  />
                </div>
                {normalizedPreview && (
                  <p className="mt-1 text-[11px] text-[#047857]">
                    {isSw ? 'Itatumwa kama:' : 'Formatted MSISDN:'}{' '}
                    <span className="font-mono font-semibold">{normalizedPreview}</span>
                  </p>
                )}

                {/* Sandbox test numbers quick fill (Sandbox mode only) */}
                {isSandbox && (
                  <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-[11px] text-amber-950">
                    <p className="font-semibold">
                      {isSw
                        ? 'Namba za majaribio za Stakaba Sandbox:'
                        : 'Official Stakaba Sandbox test numbers:'}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => handlePhoneChange('255742000331')}
                        className="rounded border border-emerald-300 bg-white px-2.5 py-1 font-mono font-medium text-[#047857] hover:bg-emerald-50"
                      >
                        255742000331 ({isSw ? 'Mafanikio' : 'Success'})
                      </button>
                      <button
                        type="button"
                        onClick={() => handlePhoneChange('255000000001')}
                        className="rounded border border-red-300 bg-white px-2.5 py-1 font-mono font-medium text-red-700 hover:bg-red-50"
                      >
                        255000000001 ({isSw ? 'Kushindwa' : 'Fail'})
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {error && (
                <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <div className="flex items-start gap-2 text-[11px] text-slate-500">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#047857]" />
                <span>
                  {isSw
                    ? 'Mpango wako hautawashwa mpaka seva itakapothibitisha malipo moja kwa moja kutoka Stakaba (kiasi cha TZS, sarafu, na kumbukumbu).'
                    : 'Your plan is only activated after our server independently verifies status, TZS amount, currency, and reference directly with Stakaba.'}
                </span>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  {isSw ? 'Ghairi' : 'Cancel'}
                </button>
                <button
                  type="button"
                  onClick={() => void handleInitiate()}
                  disabled={submitting || !canPay}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#047857] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#065f46] disabled:opacity-60"
                >
                  {submitting && <RefreshCw className="h-4 w-4 animate-spin" />}
                  {isSw ? `Lipa ${formatTZS(totalTzs)}` : `Pay ${formatTZS(totalTzs)}`}
                </button>
              </div>
            </>
          ) : (
            /* Live Transaction Status View */
            <div className="space-y-4">
              <div
                className={`rounded-xl border p-4 ${
                  activePayment.status === 'verified'
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-950'
                    : activePayment.status === 'pending'
                      ? 'border-amber-200 bg-amber-50 text-amber-950'
                      : 'border-red-200 bg-red-50 text-red-950'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  {activePayment.status === 'verified' ? (
                    <CheckCircle2 className="h-5 w-5 shrink-0 text-[#047857]" />
                  ) : activePayment.status === 'pending' ? (
                    <Clock className="h-5 w-5 shrink-0 text-amber-600" />
                  ) : (
                    <XCircle className="h-5 w-5 shrink-0 text-red-600" />
                  )}
                  <div>
                    <p className="text-sm font-bold">
                      {activePayment.status === 'verified'
                        ? isSw
                          ? 'Malipo Yamethibitishwa!'
                          : 'Payment Verified!'
                        : activePayment.status === 'pending'
                          ? isSw
                            ? 'Inasubiri Uthibitisho (PENDING)'
                            : 'Awaiting Confirmation (PENDING)'
                          : activePayment.status === 'cancelled'
                            ? isSw
                              ? 'Malipo Yameghairiwa'
                              : 'Payment Cancelled'
                            : isSw
                              ? 'Malipo Yameshindikana'
                              : 'Payment Failed'}
                    </p>
                    {statusMessage && <p className="mt-0.5 text-xs opacity-90">{statusMessage}</p>}
                  </div>
                </div>
              </div>

              <dl className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-slate-50 text-xs">
                <div className="flex items-center justify-between gap-3 px-4 py-2.5">
                  <dt className="text-slate-500">{isSw ? 'Kumbukumbu (Ref)' : 'Reference'}</dt>
                  <dd className="font-mono font-semibold text-[#0B1F3A]">
                    {activePayment.paymentReference || '—'}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3 px-4 py-2.5">
                  <dt className="text-slate-500">{isSw ? 'Mpango' : 'Plan'}</dt>
                  <dd className="font-semibold text-[#0B1F3A]">
                    {formatPlanName(activePayment.planCode)} ({activePayment.durationMonths}{' '}
                    {isSw ? 'mwezi' : 'mo'})
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3 px-4 py-2.5">
                  <dt className="text-slate-500">{isSw ? 'Kiasi' : 'Amount'}</dt>
                  <dd className="font-mono font-semibold text-[#0B1F3A] tabular-nums">
                    {formatTZS(activePayment.amountTzs)} ({activePayment.currency})
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3 px-4 py-2.5">
                  <dt className="text-slate-500">{isSw ? 'Mtandao / Namba' : 'Network / Phone'}</dt>
                  <dd className="font-mono text-[#0B1F3A]">
                    {activePayment.paymentMethod} · {activePayment.mobileNumber || '—'}
                  </dd>
                </div>
              </dl>

              {activePayment.status === 'pending' && (
                <p className="rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-xs leading-relaxed text-slate-600">
                  {isLive
                    ? isSw
                      ? 'Angalia ujumbe wa STK/USSD kwenye simu yako na weka PIN yako ya malipo. Baada ya kuthibitisha, mpango wako utawaka automatic (au bonyeza "Thibitisha Hali").'
                      : 'Check the STK/USSD prompt on your phone and enter your Mobile Money PIN. Once confirmed, your plan activates automatically (or click "Check Status").'
                    : isSw
                      ? 'Hii ni hali ya majaribio (Sandbox). Bonyeza "Thibitisha Hali" kuangalia uthibitisho wa seva.'
                      : 'This is Sandbox test mode. Click "Check Status" below to run authoritative server-side verification.'}
                </p>
              )}

              {error && (
                <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                {activePayment.status === 'pending' && (
                  <>
                    <button
                      type="button"
                      onClick={() => void handleCancel()}
                      disabled={cancelling || verifying}
                      className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
                    >
                      {cancelling
                        ? isSw
                          ? 'Inaghairi...'
                          : 'Cancelling...'
                        : isSw
                          ? 'Ghairi Muamala'
                          : 'Cancel Pending'}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleVerify(false)}
                      disabled={verifying || cancelling}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#0B1F3A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#132C50] disabled:opacity-60"
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${verifying ? 'animate-spin' : ''}`} />
                      {isSw ? 'Thibitisha Hali' : 'Check Status'}
                    </button>
                  </>
                )}

                {(activePayment.status === 'failed' || activePayment.status === 'cancelled') && (
                  <button
                    type="button"
                    onClick={resetForRetry}
                    className="rounded-xl bg-[#047857] px-4 py-2 text-xs font-semibold text-white hover:bg-[#065f46]"
                  >
                    {isSw ? 'Jaribu Tena' : 'Try Again'}
                  </button>
                )}

                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  {isSw ? 'Funga' : 'Close'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

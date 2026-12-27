import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  MessageCircle,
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

const HALOPESA_NUMBER = '0616085714';
const HALOPESA_NAME = 'AHMADI SEIF ATHUMANI';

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

  const isLive = gatewayMode === 'live';
  const isSandbox = gatewayMode === 'sandbox';
  const canPayAuto = gatewayConfigured && (isLive || isSandbox);

  // Default to Direct HaloPesa when Stakaba Live is not active yet, or let user switch freely
  const [payTab, setPayTab] = useState<'auto' | 'halopesa'>(isLive ? 'auto' : 'halopesa');
  const [durationMonths, setDurationMonths] = useState(1);

  // Automatic (Stakaba STK Push) state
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

  // Direct HaloPesa (0616085714) state — saved strictly as PENDING
  const [copied, setCopied] = useState(false);
  const [senderPhone, setSenderPhone] = useState('');
  const [txRef, setTxRef] = useState('');
  const [manualSubmitting, setManualSubmitting] = useState(false);
  const [manualSaved, setManualSaved] = useState<SubscriptionPaymentRecord | null>(null);

  const totalTzs = useMemo(() => plan.priceTzs * durationMonths, [plan.priceTzs, durationMonths]);
  const normalizedPreview = useMemo(
    () => previewMsisdn(mobileNumber, isSandbox),
    [mobileNumber, isSandbox],
  );

  const handleCopyNumber = async () => {
    try {
      await navigator.clipboard.writeText(HALOPESA_NUMBER);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  };

  const handlePhoneChange = (value: string) => {
    setMobileNumber(value);
    const suggested = suggestNetwork(value);
    if (suggested) setNetwork(suggested);
  };

  const resetForRetry = () => {
    setActivePayment(null);
    setManualSaved(null);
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

  const handleSubmitManualHaloPesa = async () => {
    setError(null);
    setStatusMessage(null);
    if (senderPhone.replace(/\D/g, '').length < 9) {
      setError(
        isSw
          ? 'Weka namba ya simu uliyotumia kulipa (mf. 0621234567).'
          : 'Enter the phone number you paid from.',
      );
      return;
    }
    if (txRef.trim().length < 4) {
      setError(
        isSw
          ? 'Weka kumbukumbu (Transaction ID) kutoka kwenye SMS ya HaloPesa.'
          : 'Enter the transaction reference ID from your HaloPesa SMS.',
      );
      return;
    }

    setManualSubmitting(true);
    try {
      const res = await api.submitManualHaloPesaPayment({
        planCode,
        durationMonths,
        senderPhone: senderPhone.trim(),
        transactionReference: txRef.trim(),
      });
      setManualSaved(res.payment);
      setStatusMessage(res.message);
      onPaymentUpdated(res.payment);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isSw
            ? 'Imeshindikana kuhifadhi taarifa za malipo.'
            : 'Unable to save HaloPesa payment details.',
      );
    } finally {
      setManualSubmitting(false);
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

  const whatsappProofUrl = manualSaved
    ? `https://wa.me/255616085714?text=${encodeURIComponent(
        `Habari AHMADI, nimelipia BIZMASTER TZ kupitia HaloPesa.\nMpango: ${formatPlanName(
          manualSaved.planCode,
        )} (${manualSaved.durationMonths} mwezi/miezi)\nKiasi: ${formatTZS(
          manualSaved.amountTzs,
        )}\nNamba yangu: ${manualSaved.mobileNumber}\nKumbukumbu (Ref): ${
          manualSaved.paymentReference
        }`,
      )}`
    : `https://wa.me/255616085714?text=${encodeURIComponent(
        `Habari AHMADI, nahitaji msaada wa kulipia ${formatPlanName(planCode)} (${formatTZS(
          totalTzs,
        )}) kwa HaloPesa.`,
      )}`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#051328]/70 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="stakaba-checkout-title"
    >
      <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 bg-[#051328] px-6 py-5 text-white">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#84CC16]">
              {isSw ? 'Malipo kwa Simu Pekee' : 'Mobile Money Only'}
            </p>
            <h2
              id="stakaba-checkout-title"
              className="mt-1 font-display text-lg font-extrabold text-white"
            >
              {isSw ? `Lipia ${formatPlanName(planCode)}` : `Pay for ${formatPlanName(planCode)}`}
            </h2>
            <p className="mt-0.5 text-xs text-slate-300">
              HaloPesa · M-Pesa · Mixx by Yas (Tigo) · Airtel Money
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-1.5 text-slate-300 hover:bg-white/10 hover:text-white"
            aria-label={isSw ? 'Funga' : 'Close'}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-5 p-6">
          {/* Payment mode selector when neither result screen is showing */}
          {!activePayment && !manualSaved && (
            <>
              <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setPayTab('halopesa');
                  }}
                  className={`rounded-lg px-3 py-2 text-xs font-bold transition-colors ${
                    payTab === 'halopesa'
                      ? 'bg-[#051328] text-[#84CC16] shadow-sm'
                      : 'text-slate-600 hover:text-[#051328]'
                  }`}
                >
                  {isSw ? 'HaloPesa 0616085714' : 'HaloPesa Direct'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setPayTab('auto');
                  }}
                  className={`rounded-lg px-3 py-2 text-xs font-bold transition-colors ${
                    payTab === 'auto'
                      ? 'bg-[#051328] text-[#84CC16] shadow-sm'
                      : 'text-slate-600 hover:text-[#051328]'
                  }`}
                >
                  {isSw ? 'Automatic (STK Push)' : 'Automatic (STK Push)'}
                </button>
              </div>

              {/* Duration & Total Summary */}
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-medium text-slate-500">
                      {isSw ? 'Muda wa usajili' : 'Billing duration'}
                    </p>
                    <p className="mt-0.5 text-sm font-semibold text-[#051328]">
                      {formatTZS(plan.priceTzs)} / {isSw ? 'mwezi' : 'month'}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs font-medium text-slate-500">
                      {isSw ? 'Jumla ya kulipa' : 'Total due'}
                    </p>
                    <p className="font-mono text-xl font-extrabold text-[#4D7C0F] tabular-nums">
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
                          ? 'border-[#051328] bg-[#051328] text-[#84CC16]'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {m} {isSw ? (m === 1 ? 'mwezi' : 'miezi') : m === 1 ? 'mo' : 'mos'}
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}

          {/* TAB 1: Direct HaloPesa Transfer (0616085714 · AHMADI SEIF ATHUMANI) */}
          {!activePayment && !manualSaved && payTab === 'halopesa' && (
            <div className="space-y-4">
              <div className="rounded-xl border border-[#65A30D]/40 bg-[#F7FEE7] p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wide text-[#3F6212]">
                      {isSw ? 'Tuma pesa kwa HaloPesa' : 'Send via HaloPesa'}
                    </p>
                    <p className="mt-1 font-mono text-2xl font-extrabold text-[#051328] tabular-nums">
                      {HALOPESA_NUMBER}
                    </p>
                    <p className="text-xs font-bold text-[#051328]">{HALOPESA_NAME}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleCopyNumber()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#051328] px-3.5 py-2 text-xs font-bold text-[#84CC16] hover:bg-[#0B1F3A]"
                  >
                    {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    {copied ? (isSw ? 'Imenakiliwa!' : 'Copied!') : isSw ? 'Nakili' : 'Copy'}
                  </button>
                </div>
              </div>

              <div className="space-y-3">
                <div>
                  <label
                    htmlFor="hp-sender-phone"
                    className="mb-1 block text-xs font-semibold text-[#051328]"
                  >
                    {isSw ? 'Namba uliyotumia kulipa' : 'Phone number you paid from'}
                  </label>
                  <input
                    id="hp-sender-phone"
                    type="tel"
                    inputMode="numeric"
                    value={senderPhone}
                    onChange={(e) => setSenderPhone(e.target.value)}
                    placeholder="mf. 0621234567"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm text-[#051328] focus:border-[#65A30D] focus:outline-none focus:ring-2 focus:ring-[#84CC16]/25"
                  />
                </div>
                <div>
                  <label
                    htmlFor="hp-tx-ref"
                    className="mb-1 block text-xs font-semibold text-[#051328]"
                  >
                    {isSw
                      ? 'Kumbukumbu / Transaction ID (kutoka SMS ya HaloPesa)'
                      : 'Transaction Reference ID (from HaloPesa SMS)'}
                  </label>
                  <input
                    id="hp-tx-ref"
                    type="text"
                    value={txRef}
                    onChange={(e) => setTxRef(e.target.value.toUpperCase())}
                    placeholder="mf. HP987654321"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm uppercase text-[#051328] focus:border-[#65A30D] focus:outline-none focus:ring-2 focus:ring-[#84CC16]/25"
                  />
                </div>
              </div>

              <p className="rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-[11px] leading-relaxed text-amber-950">
                {isSw
                  ? 'Kwa usalama wa malipo yako, uhamisho wa moja kwa moja kwenda namba binafsi (0616085714) huhifadhiwa kama PENDING. Kwa uanzishaji wa AUTOMATIC 100% bila uthibitisho wa admin, tumia kichupo cha "Automatic (STK Push)" mara Stakaba Live itakapowashwa.'
                  : 'For security, direct transfers to personal number 0616085714 are stored as PENDING. For 100% automatic activation with zero manual approval, use the "Automatic (STK Push)" tab once Stakaba Live is active.'}
              </p>

              {error && (
                <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  {isSw ? 'Funga' : 'Cancel'}
                </button>
                <button
                  type="button"
                  onClick={() => void handleSubmitManualHaloPesa()}
                  disabled={manualSubmitting}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#051328] px-5 py-2.5 text-sm font-extrabold text-[#84CC16] hover:bg-[#0B1F3A] disabled:opacity-60"
                >
                  {manualSubmitting && <RefreshCw className="h-4 w-4 animate-spin" />}
                  {isSw ? 'Tuma Taarifa za Malipo' : 'Submit Payment Details'}
                </button>
              </div>
            </div>
          )}

          {/* Direct HaloPesa Saved (PENDING) confirmation */}
          {manualSaved && (
            <div className="space-y-4">
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-amber-950">
                <div className="flex items-start gap-2.5">
                  <Clock className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
                  <div>
                    <p className="text-sm font-bold">
                      {isSw
                        ? 'Taarifa Zimehifadhiwa (PENDING)'
                        : 'Payment Details Saved (PENDING)'}
                    </p>
                    <p className="mt-0.5 text-xs">{statusMessage}</p>
                  </div>
                </div>
              </div>

              <dl className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-slate-50 text-xs">
                <div className="flex items-center justify-between gap-3 px-4 py-2.5">
                  <dt className="text-slate-500">{isSw ? 'Kumbukumbu (Ref)' : 'Reference'}</dt>
                  <dd className="font-mono font-bold text-[#051328]">{manualSaved.paymentReference}</dd>
                </div>
                <div className="flex items-center justify-between gap-3 px-4 py-2.5">
                  <dt className="text-slate-500">{isSw ? 'Mpango' : 'Plan'}</dt>
                  <dd className="font-semibold text-[#051328]">
                    {formatPlanName(manualSaved.planCode)} ({manualSaved.durationMonths}m)
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3 px-4 py-2.5">
                  <dt className="text-slate-500">{isSw ? 'Kiasi' : 'Amount'}</dt>
                  <dd className="font-mono font-bold text-[#051328] tabular-nums">
                    {formatTZS(manualSaved.amountTzs)}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3 px-4 py-2.5">
                  <dt className="text-slate-500">{isSw ? 'Namba iliyotumwa' : 'Sender Phone'}</dt>
                  <dd className="font-mono text-[#051328]">{manualSaved.mobileNumber}</dd>
                </div>
              </dl>

              <a
                href={whatsappProofUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#16A34A] px-4 py-3 text-sm font-bold text-white transition-colors hover:bg-[#15803D]"
              >
                <MessageCircle className="h-4 w-4" />
                {isSw
                  ? 'Tuma Uthibitisho WhatsApp (+255 616 085 714)'
                  : 'Send Proof on WhatsApp (+255 616 085 714)'}
              </a>

              <div className="flex justify-end gap-2">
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

          {/* TAB 2: Automatic Stakaba STK Push Checkout */}
          {!activePayment && !manualSaved && payTab === 'auto' && (
            <>
              {!canPayAuto && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800">
                  {gatewayMode === 'live_blocked'
                    ? isSw
                      ? 'Ufunguo wa Live umewekwa lakini STAKABA_ALLOW_LIVE=true haijawekwa kwenye Settings → Secrets za seva.'
                      : 'Live Stakaba key detected, but STAKABA_ALLOW_LIVE=true is not enabled in server Settings → Secrets yet.'
                    : isSw
                      ? 'Stakaba haijasanidiwa bado. Weka STAKABA_SECRET_KEY (Live) na STAKABA_ALLOW_LIVE=true kwenye Settings → Secrets ili malipo yawake automatic 100%.'
                      : 'Stakaba is not configured yet. Set STAKABA_SECRET_KEY (Live) and STAKABA_ALLOW_LIVE=true in server Secrets to enable 100% automatic activation.'}
                </div>
              )}

              <div>
                <label className="mb-2 block text-xs font-semibold text-[#051328]">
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
                          ? 'border-[#65A30D] bg-[#F7FEE7] ring-1 ring-[#65A30D]'
                          : 'border-slate-200 bg-white hover:bg-slate-50'
                      }`}
                    >
                      <span className="text-sm font-semibold text-[#051328]">{opt.label}</span>
                      <span className="text-[11px] text-slate-500">{opt.hint}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label
                  htmlFor="stakaba-phone-input"
                  className="mb-1.5 block text-xs font-semibold text-[#051328]"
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
                    className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-9 pr-3 font-mono text-sm text-[#051328] focus:border-[#65A30D] focus:outline-none focus:ring-2 focus:ring-[#84CC16]/25"
                  />
                </div>
                {normalizedPreview && (
                  <p className="mt-1 text-[11px] text-[#4D7C0F]">
                    {isSw ? 'Itatumwa kama:' : 'Formatted MSISDN:'}{' '}
                    <span className="font-mono font-semibold">{normalizedPreview}</span>
                  </p>
                )}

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
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#4D7C0F]" />
                <span>
                  {isSw
                    ? 'Mpango wako utawaka AUTOMATIC mara tu seva itakapothibitisha malipo moja kwa moja kutoka Stakaba (kiasi cha TZS, sarafu, na kumbukumbu).'
                    : 'Your plan activates AUTOMATICALLY after our server independently verifies status, TZS amount, currency, and reference directly with Stakaba.'}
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
                  disabled={submitting || !canPayAuto}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#051328] px-5 py-2.5 text-sm font-extrabold text-[#84CC16] hover:bg-[#0B1F3A] disabled:opacity-60"
                >
                  {submitting && <RefreshCw className="h-4 w-4 animate-spin" />}
                  {isSw ? `Lipa ${formatTZS(totalTzs)}` : `Pay ${formatTZS(totalTzs)}`}
                </button>
              </div>
            </>
          )}

          {/* Live Stakaba Transaction Status View */}
          {activePayment && (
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
                  <dd className="font-mono font-semibold text-[#051328]">
                    {activePayment.paymentReference || '—'}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3 px-4 py-2.5">
                  <dt className="text-slate-500">{isSw ? 'Mpango' : 'Plan'}</dt>
                  <dd className="font-semibold text-[#051328]">
                    {formatPlanName(activePayment.planCode)} ({activePayment.durationMonths}{' '}
                    {isSw ? 'mwezi' : 'mo'})
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3 px-4 py-2.5">
                  <dt className="text-slate-500">{isSw ? 'Kiasi' : 'Amount'}</dt>
                  <dd className="font-mono font-semibold text-[#051328] tabular-nums">
                    {formatTZS(activePayment.amountTzs)} ({activePayment.currency})
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3 px-4 py-2.5">
                  <dt className="text-slate-500">{isSw ? 'Mtandao / Namba' : 'Network / Phone'}</dt>
                  <dd className="font-mono text-[#051328]">
                    {activePayment.paymentMethod} · {activePayment.mobileNumber || '—'}
                  </dd>
                </div>
              </dl>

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
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#051328] px-4 py-2 text-xs font-bold text-[#84CC16] hover:bg-[#0B1F3A] disabled:opacity-60"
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
                    className="rounded-xl bg-[#051328] px-4 py-2 text-xs font-bold text-[#84CC16] hover:bg-[#0B1F3A]"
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

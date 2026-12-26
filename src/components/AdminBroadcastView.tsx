import { useMemo, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Info,
  Loader2,
  Megaphone,
  Send,
  Trash2,
} from 'lucide-react';
import {
  adminApi,
  type AdminBroadcastRecord,
  type AdminBusinessRow,
} from '../lib/adminApi';
import { useI18n } from '../lib/i18nContext';
import type { PlanCode } from '../shared/plans';
import { AlertBanner, inputClass, labelClass } from './UiPrimitives';

interface AdminBroadcastViewProps {
  businesses: AdminBusinessRow[];
  broadcasts: AdminBroadcastRecord[];
  onBroadcastsUpdated: (items: AdminBroadcastRecord[]) => void;
}

type Severity = 'danger' | 'warning' | 'info' | 'success';
type TargetMode = 'all' | 'plan' | 'business';

function severityMeta(severity: Severity, isSw: boolean) {
  switch (severity) {
    case 'danger':
      return {
        label: isSw ? 'Dharura' : 'Emergency',
        badgeClass: 'border-red-200 bg-red-50 text-red-800',
        previewClass: 'border-red-200 bg-red-50/70',
        Icon: AlertCircle,
        iconClass: 'text-red-600',
      };
    case 'warning':
      return {
        label: isSw ? 'Tahadhari' : 'Warning',
        badgeClass: 'border-amber-200 bg-amber-50 text-amber-900',
        previewClass: 'border-amber-200 bg-amber-50/70',
        Icon: AlertTriangle,
        iconClass: 'text-amber-600',
      };
    case 'success':
      return {
        label: isSw ? 'Taarifa Njema' : 'Update',
        badgeClass: 'border-emerald-200 bg-emerald-50 text-[#047857]',
        previewClass: 'border-emerald-200 bg-emerald-50/60',
        Icon: CheckCircle2,
        iconClass: 'text-[#047857]',
      };
    default:
      return {
        label: isSw ? 'Taarifa ya Kawaida' : 'Info',
        badgeClass: 'border-slate-200 bg-slate-100 text-slate-700',
        previewClass: 'border-slate-200 bg-slate-50',
        Icon: Info,
        iconClass: 'text-slate-600',
      };
  }
}

export function AdminBroadcastView({
  businesses,
  broadcasts,
  onBroadcastsUpdated,
}: AdminBroadcastViewProps) {
  const { language, formatDate, formatPlanName } = useI18n();
  const isSw = language === 'sw';

  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [severity, setSeverity] = useState<Severity>('danger');
  const [targetMode, setTargetMode] = useState<TargetMode>('all');
  const [targetPlan, setTargetPlan] = useState<PlanCode>('free');
  const [targetBusinessId, setTargetBusinessId] = useState<number>(businesses[0]?.id ?? 0);

  const [confirming, setConfirming] = useState(false);
  const [sending, setSending] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const estimatedRecipients = useMemo(() => {
    if (targetMode === 'all') return businesses.length;
    if (targetMode === 'plan') {
      return businesses.filter((b) => b.planCode === targetPlan).length;
    }
    return targetBusinessId && businesses.some((b) => b.id === targetBusinessId) ? 1 : 0;
  }, [businesses, targetBusinessId, targetMode, targetPlan]);

  const formatAudience = (audience: string) => {
    if (audience === 'all') return isSw ? 'Biashara zote' : 'All businesses';
    if (audience.startsWith('plan:')) {
      const code = audience.slice(5);
      return `${isSw ? 'Mpango' : 'Plan'}: ${formatPlanName(code)}`;
    }
    if (audience.startsWith('business:')) {
      return audience.slice(9);
    }
    return audience;
  };

  const handlePrepareSend = (e: FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (title.trim().length < 3) {
      setFeedback({
        type: 'error',
        text: isSw
          ? 'Andika kichwa cha ujumbe (angalau herufi 3).'
          : 'Enter a short alert title (at least 3 characters).',
      });
      return;
    }
    if (message.trim().length < 5) {
      setFeedback({
        type: 'error',
        text: isSw
          ? 'Andika ujumbe kamili (angalau herufi 5).'
          : 'Enter the alert message (at least 5 characters).',
      });
      return;
    }
    if (estimatedRecipients === 0) {
      setFeedback({
        type: 'error',
        text: isSw
          ? 'Hakuna biashara inayolingana na walengwa uliochagua.'
          : 'No businesses match the selected target audience.',
      });
      return;
    }
    setConfirming(true);
  };

  const handleConfirmSend = async () => {
    setSending(true);
    setFeedback(null);
    try {
      const res = await adminApi.sendBroadcast({
        title: title.trim(),
        message: message.trim(),
        severity,
        targetMode,
        targetPlan: targetMode === 'plan' ? targetPlan : undefined,
        targetBusinessId: targetMode === 'business' ? targetBusinessId : undefined,
      });
      onBroadcastsUpdated(res.broadcasts);
      setTitle('');
      setMessage('');
      setConfirming(false);
      setFeedback({
        type: 'success',
        text: isSw
          ? `Ujumbe umetumwa kwenye Notification za biashara ${res.recipientCount}.`
          : `Alert sent to notifications of ${res.recipientCount} business(es).`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : isSw
              ? 'Imeshindikana kutuma ujumbe.'
              : 'Unable to send notification.',
      });
    } finally {
      setSending(false);
    }
  };

  const handleDelete = async (broadcastId: string) => {
    setDeletingId(broadcastId);
    setFeedback(null);
    try {
      const res = await adminApi.deleteBroadcast(broadcastId);
      onBroadcastsUpdated(res.broadcasts);
      setConfirmDeleteId(null);
      setFeedback({
        type: 'success',
        text: isSw
          ? 'Ujumbe umeondolewa kwenye notification za watumiaji.'
          : 'Announcement removed from user notifications.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : isSw
              ? 'Imeshindikana kuondoa ujumbe.'
              : 'Unable to remove announcement.',
      });
    } finally {
      setDeletingId(null);
    }
  };

  const previewMeta = severityMeta(severity, isSw);
  const PreviewIcon = previewMeta.Icon;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-[#0B1F3A]">
          {isSw ? 'Ujumbe wa Dharura na Matangazo' : 'Emergency & Broadcast Alerts'}
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          {isSw
            ? 'Tuma ujumbe wa haraka au tangazo la mfumo litakalofika moja kwa moja kwenye kengele ya Notification ya watumiaji.'
            : 'Send an urgent notice or platform announcement directly to users’ Notification Bell.'}
        </p>
      </div>

      {feedback && (
        <AlertBanner
          type={feedback.type}
          message={feedback.text}
          onDismiss={() => setFeedback(null)}
        />
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Composer Form */}
        <form
          onSubmit={handlePrepareSend}
          className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 sm:p-6 lg:col-span-7"
        >
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
            <Megaphone className="h-4 w-4 text-red-600" />
            <h2 className="font-display text-base font-semibold text-[#0B1F3A]">
              {isSw ? 'Andika Ujumbe Mpya' : 'Compose New Alert'}
            </h2>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="bc-severity" className={labelClass}>
                {isSw ? 'Aina ya Ujumbe' : 'Alert Type'}
              </label>
              <select
                id="bc-severity"
                value={severity}
                onChange={(e) => {
                  setSeverity(e.target.value as Severity);
                  setConfirming(false);
                }}
                className={inputClass}
              >
                <option value="danger">{isSw ? 'Dharura (Nyekundu)' : 'Emergency (Red)'}</option>
                <option value="warning">{isSw ? 'Tahadhari (Njano)' : 'Warning (Amber)'}</option>
                <option value="info">{isSw ? 'Taarifa (Kawaida)' : 'Information (Neutral)'}</option>
                <option value="success">{isSw ? 'Habari Njema (Kijani)' : 'Update (Green)'}</option>
              </select>
            </div>

            <div>
              <label htmlFor="bc-target" className={labelClass}>
                {isSw ? 'Walengwa' : 'Recipients'}
              </label>
              <select
                id="bc-target"
                value={targetMode}
                onChange={(e) => {
                  setTargetMode(e.target.value as TargetMode);
                  setConfirming(false);
                }}
                className={inputClass}
              >
                <option value="all">
                  {isSw
                    ? `Biashara Zote (${businesses.length})`
                    : `All Businesses (${businesses.length})`}
                </option>
                <option value="plan">
                  {isSw ? 'Biashara za Mpango Maalum' : 'By Subscription Plan'}
                </option>
                <option value="business">
                  {isSw ? 'Biashara Moja Maalum' : 'Specific Business'}
                </option>
              </select>
            </div>
          </div>

          {targetMode === 'plan' && (
            <div>
              <label htmlFor="bc-plan" className={labelClass}>
                {isSw ? 'Chagua Mpango' : 'Select Plan'}
              </label>
              <select
                id="bc-plan"
                value={targetPlan}
                onChange={(e) => {
                  setTargetPlan(e.target.value as PlanCode);
                  setConfirming(false);
                }}
                className={inputClass}
              >
                <option value="free">{formatPlanName('free')}</option>
                <option value="basic">{formatPlanName('basic')}</option>
                <option value="standard">{formatPlanName('standard')}</option>
                <option value="premium">{formatPlanName('premium')}</option>
              </select>
            </div>
          )}

          {targetMode === 'business' && (
            <div>
              <label htmlFor="bc-biz" className={labelClass}>
                {isSw ? 'Chagua Biashara' : 'Select Business'}
              </label>
              <select
                id="bc-biz"
                value={targetBusinessId}
                onChange={(e) => {
                  setTargetBusinessId(Number(e.target.value));
                  setConfirming(false);
                }}
                className={inputClass}
              >
                {businesses.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} ({b.ownerEmail})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label htmlFor="bc-title" className={labelClass}>
              {isSw ? 'Kichwa cha Ujumbe' : 'Alert Title'}
            </label>
            <input
              id="bc-title"
              type="text"
              maxLength={120}
              required
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                setConfirming(false);
              }}
              placeholder={
                isSw
                  ? 'Mfano: Matengenezo ya dharura ya mfumo leo saa 4 usiku'
                  : 'e.g. Scheduled emergency maintenance tonight at 10 PM'
              }
              className={inputClass}
            />
          </div>

          <div>
            <label htmlFor="bc-msg" className={labelClass}>
              {isSw ? 'Ujumbe Kamili' : 'Full Message'}
            </label>
            <textarea
              id="bc-msg"
              rows={4}
              maxLength={1000}
              required
              value={message}
              onChange={(e) => {
                setMessage(e.target.value);
                setConfirming(false);
              }}
              placeholder={
                isSw
                  ? 'Andika maelezo mafupi na yanayoeleweka kwa watumiaji wote...'
                  : 'Write a clear, concise message for your users...'
              }
              className={inputClass}
            />
            <p className="mt-1 text-right text-[11px] text-slate-400">
              {message.length}/1000
            </p>
          </div>

          {!confirming ? (
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
              <span className="text-xs text-slate-600">
                {isSw ? 'Itawafikia wamiliki wa biashara:' : 'Estimated recipients:'}{' '}
                <strong className="text-[#0B1F3A]">{estimatedRecipients}</strong>
              </span>
              <button
                type="submit"
                disabled={estimatedRecipients === 0}
                className="inline-flex items-center gap-2 rounded-lg bg-[#047857] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#065f46] disabled:opacity-60"
              >
                <Send className="h-4 w-4" />
                {isSw ? 'Hakiki na Tuma' : 'Review & Send'}
              </button>
            </div>
          ) : (
            <div className="space-y-3 rounded-xl border border-amber-200 bg-amber-50 p-4">
              <p className="text-xs font-medium text-amber-950">
                {isSw
                  ? `Una uhakika unataka kutuma ujumbe huu wa "${previewMeta.label}" kwenye Notification za biashara ${estimatedRecipients}?`
                  : `Confirm sending this "${previewMeta.label}" alert to notifications of ${estimatedRecipients} business(es)?`}
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={sending}
                  onClick={() => void handleConfirmSend()}
                  className="inline-flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-60"
                >
                  {sending ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Send className="h-3.5 w-3.5" />
                  )}
                  {sending
                    ? isSw
                      ? 'Inatuma...'
                      : 'Sending...'
                    : isSw
                      ? 'Thibitisha na Tuma Sasa'
                      : 'Confirm & Send Now'}
                </button>
                <button
                  type="button"
                  disabled={sending}
                  onClick={() => setConfirming(false)}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  {isSw ? 'Rudi' : 'Cancel'}
                </button>
              </div>
            </div>
          )}
        </form>

        {/* Live Preview */}
        <div className="space-y-4 lg:col-span-5">
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              {isSw ? 'Mwonekano wa Notification kwa Mtumiaji' : 'User Notification Preview'}
            </p>
            <div className={`mt-3 rounded-xl border p-4 ${previewMeta.previewClass}`}>
              <div className="flex items-start gap-3">
                <PreviewIcon className={`mt-0.5 h-4 w-4 shrink-0 ${previewMeta.iconClass}`} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className={`rounded border px-1.5 py-0.5 text-[10px] font-bold uppercase ${previewMeta.badgeClass}`}>
                      {isSw ? 'Ujumbe wa Msimamizi' : 'Platform Alert'}
                    </span>
                    <span className="h-2 w-2 rounded-full bg-red-600" aria-hidden="true" />
                  </div>
                  <p className="mt-1.5 text-sm font-semibold text-[#0B1F3A]">
                    {title.trim() ||
                      (isSw ? 'Kichwa cha ujumbe wako...' : 'Your alert title...')}
                  </p>
                  <p className="mt-1 whitespace-pre-wrap text-xs leading-relaxed text-slate-700">
                    {message.trim() ||
                      (isSw
                        ? 'Ujumbe utaonekana hapa kama utakavyowafikia watumiaji kwenye kengele ya arifa.'
                        : 'Your message will appear here exactly as users see it in their Notification Bell.')}
                  </p>
                  <p className="mt-2 text-[11px] text-slate-500">
                    {isSw ? 'Sasa hivi' : 'Just now'}
                  </p>
                </div>
              </div>
            </div>
            <p className="mt-3 text-xs leading-relaxed text-slate-500">
              {isSw
                ? 'Arifa inahifadhiwa kwenye PostgreSQL na kuonekana mara moja kwenye kengele ya kila mtumiaji aliyelengwa (na huwasilishwa upya kila baada ya sekunde 45 au anapobonyeza kengele).'
                : 'Alerts are stored in PostgreSQL and appear in every targeted user’s Notification Bell (auto-refreshing every 45 seconds or when opened).'}
            </p>
          </div>
        </div>
      </div>

      {/* History */}
      <section className="rounded-xl border border-slate-200 bg-white">
        <div className="border-b border-slate-200 px-5 py-4">
          <h2 className="font-display text-base font-semibold text-[#0B1F3A]">
            {isSw
              ? `Historia ya Ujumbe Uliotumwa (${broadcasts.length})`
              : `Sent Alerts History (${broadcasts.length})`}
          </h2>
        </div>

        {broadcasts.length === 0 ? (
          <p className="px-5 py-10 text-center text-sm text-slate-500">
            {isSw
              ? 'Bado hujatuma ujumbe wowote wa dharura au tangazo.'
              : 'No emergency alerts or announcements have been sent yet.'}
          </p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {broadcasts.map((item) => {
              const meta = severityMeta(item.severity, isSw);
              const ItemIcon = meta.Icon;
              const isConfirmDel = confirmDeleteId === item.broadcastId;
              const isDeleting = deletingId === item.broadcastId;

              return (
                <li key={item.dedupKey} className="px-5 py-4">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="flex min-w-0 items-start gap-3">
                      <ItemIcon className={`mt-0.5 h-4 w-4 shrink-0 ${meta.iconClass}`} />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold uppercase ${meta.badgeClass}`}>
                            {meta.label}
                          </span>
                          <p className="font-semibold text-[#0B1F3A]">{item.title}</p>
                        </div>
                        <p className="mt-1 whitespace-pre-wrap text-sm text-slate-600">
                          {item.message}
                        </p>
                        <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-slate-500">
                          <span>
                            {isSw ? 'Walengwa:' : 'Audience:'} {formatAudience(item.audience)}
                          </span>
                          <span>
                            {isSw ? 'Wamesoma:' : 'Read:'} {item.readCount}/{item.recipientCount}
                          </span>
                          <span>{formatDate(item.createdAt)}</span>
                        </div>
                      </div>
                    </div>

                    <div className="shrink-0">
                      {!isConfirmDel ? (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(item.broadcastId)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          {isSw ? 'Ondoa' : 'Remove'}
                        </button>
                      ) : (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={isDeleting}
                            onClick={() => void handleDelete(item.broadcastId)}
                            className="rounded-lg bg-red-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-60"
                          >
                            {isDeleting ? '...' : isSw ? 'Thibitisha' : 'Confirm'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-600 hover:bg-slate-50"
                          >
                            {isSw ? 'Ghairi' : 'Cancel'}
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}

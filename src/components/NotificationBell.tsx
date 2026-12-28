import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Bell,
  Check,
  CheckCheck,
  CheckCircle2,
  Info,
} from 'lucide-react';
import {
  api,
  NOTIFICATIONS_REFRESH_EVENT,
  type NotificationRecord,
} from '../lib/api';
import { formatTZS } from '../shared/plans';
import { useI18n } from '../lib/i18nContext';

function severityIcon(severity: NotificationRecord['severity']) {
  switch (severity) {
    case 'danger':
      return <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />;
    case 'warning':
      return <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />;
    case 'success':
      return <CheckCircle2 className="h-4 w-4 shrink-0 text-[#047857]" />;
    default:
      return <Info className="h-4 w-4 shrink-0 text-slate-600" />;
  }
}

export function NotificationBell() {
  const {
    language,
    t,
    tr,
    formatDate,
    formatPlanName,
    formatUnit,
    formatPaymentMethod,
    formatServerMessage,
  } = useI18n();

  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<NotificationRecord[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [markingAll, setMarkingAll] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const loadNotifications = useCallback(
    async (silent = true) => {
      if (!silent) setLoading(true);
      setError(null);
      try {
        const res = await api.getNotifications();
        setItems(res.notifications);
        setUnreadCount(res.unreadCount);
      } catch (err) {
        if (!silent || open) {
          setError(
            err instanceof Error
              ? formatServerMessage(err.message)
              : t.notifications.loadError,
          );
        }
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [formatServerMessage, open, t.notifications.loadError],
  );

  useEffect(() => {
    void loadNotifications(true);
    const interval = window.setInterval(() => {
      void loadNotifications(true);
    }, 45_000);
    const onFocus = () => void loadNotifications(true);
    const onRefreshEvent = () => void loadNotifications(true);

    window.addEventListener('focus', onFocus);
    window.addEventListener(NOTIFICATIONS_REFRESH_EVENT, onRefreshEvent);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener(NOTIFICATIONS_REFRESH_EVENT, onRefreshEvent);
    };
  }, [loadNotifications]);

  useEffect(() => {
    if (!open) return;
    const onClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onClickOutside);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onClickOutside);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const handleToggle = () => {
    const next = !open;
    setOpen(next);
    if (next) {
      void loadNotifications(false);
    }
  };

  const handleMarkRead = async (id: number) => {
    try {
      await api.markNotificationRead(id);
      setItems((prev) =>
        prev.map((item) =>
          item.id === id ? { ...item, isRead: true, readAt: new Date().toISOString() } : item,
        ),
      );
      setUnreadCount((prev) => Math.max(0, prev - 1));
    } catch (err) {
      setError(
        err instanceof Error ? formatServerMessage(err.message) : t.notifications.loadError,
      );
    }
  };

  const handleMarkAllRead = async () => {
    if (unreadCount === 0) return;
    setMarkingAll(true);
    try {
      await api.markAllNotificationsRead();
      const nowIso = new Date().toISOString();
      setItems((prev) => prev.map((item) => ({ ...item, isRead: true, readAt: nowIso })));
      setUnreadCount(0);
    } catch (err) {
      setError(
        err instanceof Error ? formatServerMessage(err.message) : t.notifications.loadError,
      );
    } finally {
      setMarkingAll(false);
    }
  };

  const renderText = (item: NotificationRecord) => {
    const titleTemplate = t.notifications.items[item.titleKey] ?? item.titleKey;
    const messageTemplate = t.notifications.items[item.messageKey] ?? item.messageKey;
    const formattedParams: Record<string, string | number> = { ...item.params };

    if ('plan' in formattedParams && formattedParams.plan !== undefined) {
      formattedParams.plan = formatPlanName(String(formattedParams.plan));
    }
    if ('unit' in formattedParams && formattedParams.unit !== undefined) {
      formattedParams.unit = formatUnit(String(formattedParams.unit));
    }
    if ('method' in formattedParams && formattedParams.method !== undefined) {
      formattedParams.method = formatPaymentMethod(String(formattedParams.method));
    }
    if ('amount' in formattedParams && formattedParams.amount !== undefined) {
      formattedParams.amount = formatTZS(Number(formattedParams.amount));
    }
    if ('balance' in formattedParams && formattedParams.balance !== undefined) {
      formattedParams.balance = formatTZS(Number(formattedParams.balance));
    }

    return {
      title: tr(titleTemplate, formattedParams),
      message: tr(messageTemplate, formattedParams),
    };
  };

  const badgeLabel = unreadCount > 99 ? '99+' : String(unreadCount);

  return (
    <div ref={containerRef} className="relative shrink-0 print:hidden">
      <button
        type="button"
        onClick={handleToggle}
        className="app-press relative flex h-10 w-10 items-center justify-center rounded-full text-[#051328] transition-colors hover:bg-slate-100 sm:h-9 sm:w-9 sm:rounded-xl sm:border sm:border-slate-200 sm:bg-white sm:hover:bg-slate-50"
        aria-label={
          unreadCount > 0
            ? tr(t.notifications.bellAriaUnread, { count: unreadCount })
            : t.notifications.bellAria
        }
        aria-expanded={open}
        aria-haspopup="menu"
      >
        <Bell className="h-[19px] w-[19px] sm:h-4 sm:w-4" />
        {unreadCount > 0 && (
          <span className="absolute right-0.5 top-0.5 flex h-[17px] min-w-[17px] items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold leading-none text-white ring-2 ring-white tabular-nums sm:-right-1.5 sm:-top-1.5 sm:ring-0">
            {badgeLabel}
          </span>
        )}
      </button>

      {open && (
        <div
          role="menu"
          className="fixed inset-x-3 top-[4.25rem] z-50 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-96"
        >
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 bg-slate-50 px-4 py-3">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-[#0B1F3A]">{t.notifications.title}</p>
              <p className="text-xs text-slate-500">
                {unreadCount > 0
                  ? tr(t.notifications.unreadCount, { count: unreadCount })
                  : t.notifications.allCaughtUp}
              </p>
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={() => void handleMarkAllRead()}
                disabled={markingAll}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-[#0B1F3A] hover:bg-slate-100 disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                {t.notifications.markAllRead}
              </button>
            )}
          </div>

          {error && (
            <div className="border-b border-red-100 bg-red-50 px-4 py-2 text-xs text-red-700">
              {error}
            </div>
          )}

          <div className="max-h-[65vh] overflow-y-auto divide-y divide-slate-100 sm:max-h-96">
            {loading && items.length === 0 ? (
              <div className="space-y-3 p-4">
                {[0, 1, 2].map((i) => (
                  <div key={i} className="h-12 animate-pulse rounded-lg bg-slate-100" />
                ))}
              </div>
            ) : items.length === 0 ? (
              <div className="px-5 py-10 text-center">
                <Bell className="mx-auto h-6 w-6 text-slate-300" />
                <p className="mt-2 text-sm font-medium text-[#0B1F3A]">
                  {t.notifications.emptyTitle}
                </p>
                <p className="mt-1 text-xs text-slate-500">{t.notifications.emptyDesc}</p>
              </div>
            ) : (
              items.map((item) => {
                const { title, message } = renderText(item);
                const isBroadcast = item.type === 'admin_broadcast';
                const unreadRowClass =
                  isBroadcast && item.severity === 'danger'
                    ? 'bg-red-50/70'
                    : isBroadcast && item.severity === 'warning'
                      ? 'bg-amber-50/70'
                      : 'bg-emerald-50/40';
                const badgeClass =
                  item.severity === 'danger'
                    ? 'border-red-200 bg-red-100 text-red-800'
                    : item.severity === 'warning'
                      ? 'border-amber-200 bg-amber-100 text-amber-900'
                      : item.severity === 'success'
                        ? 'border-emerald-200 bg-emerald-100 text-[#047857]'
                        : 'border-slate-200 bg-slate-100 text-slate-700';

                return (
                  <div
                    key={item.id}
                    className={`flex items-start gap-3 px-4 py-3.5 transition-colors ${
                      item.isRead ? 'bg-white' : unreadRowClass
                    }`}
                  >
                    <div className="mt-0.5">{severityIcon(item.severity)}</div>
                    <div className="min-w-0 flex-1">
                      {isBroadcast && (
                        <span
                          className={`mb-1 inline-block rounded border px-1.5 py-0.5 text-[10px] font-bold uppercase ${badgeClass}`}
                        >
                          {item.severity === 'danger'
                            ? language === 'sw'
                              ? 'Dharura · Msimamizi'
                              : 'Emergency · Admin'
                            : language === 'sw'
                              ? 'Ujumbe wa Msimamizi'
                              : 'Platform Alert'}
                        </span>
                      )}
                      <div className="flex items-start justify-between gap-2">
                        <p
                          className={`text-xs font-semibold ${
                            item.isRead ? 'text-slate-700' : 'text-[#0B1F3A]'
                          }`}
                        >
                          {title}
                        </p>
                        {!item.isRead && (
                          <span
                            className={`mt-1 h-2 w-2 shrink-0 rounded-full ${
                              isBroadcast && item.severity === 'danger'
                                ? 'bg-red-600'
                                : 'bg-[#047857]'
                            }`}
                            aria-hidden="true"
                          />
                        )}
                      </div>
                      <p className="mt-0.5 whitespace-pre-wrap text-xs leading-relaxed text-slate-600">
                        {message}
                      </p>
                      <div className="mt-2 flex items-center justify-between gap-2">
                        <span className="text-[11px] text-slate-400 tabular-nums">
                          {formatDate(item.createdAt)}
                        </span>
                        {!item.isRead && (
                          <button
                            type="button"
                            onClick={() => void handleMarkRead(item.id)}
                            className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium text-[#047857] hover:bg-emerald-100/70"
                          >
                            <Check className="h-3 w-3" />
                            {t.notifications.markRead}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}

import { useEffect, useState } from 'react';
import { CheckCircle2, CloudOff, RefreshCw, Wifi } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { useI18n } from '../lib/i18nContext';
import {
  getOfflineQueue,
  OFFLINE_QUEUE_EVENT,
  OFFLINE_SYNC_EVENT,
  syncOfflineQueue,
  type OfflineSyncResult,
} from '../lib/offlineCache';

interface OfflineIndicatorProps {
  uid: string | null | undefined;
}

export function OfflineIndicator({ uid }: OfflineIndicatorProps) {
  const isOnline = useOnlineStatus();
  const { language } = useI18n();
  const isSw = language === 'sw';
  const [queuedCount, setQueuedCount] = useState<number>(() => getOfflineQueue(uid).length);
  const [syncing, setSyncing] = useState(false);
  const [syncNotice, setSyncNotice] = useState<OfflineSyncResult | null>(null);

  useEffect(() => {
    setQueuedCount(getOfflineQueue(uid).length);
  }, [uid]);

  useEffect(() => {
    const onQueueChange = () => {
      setQueuedCount(getOfflineQueue(uid).length);
    };
    const onSyncComplete = (event: Event) => {
      const detail = (event as CustomEvent<OfflineSyncResult>).detail;
      if (detail) {
        setSyncNotice(detail);
        setQueuedCount(detail.remaining);
        window.setTimeout(() => setSyncNotice(null), 4500);
      }
    };

    window.addEventListener(OFFLINE_QUEUE_EVENT, onQueueChange);
    window.addEventListener(OFFLINE_SYNC_EVENT, onSyncComplete);
    return () => {
      window.removeEventListener(OFFLINE_QUEUE_EVENT, onQueueChange);
      window.removeEventListener(OFFLINE_SYNC_EVENT, onSyncComplete);
    };
  }, [uid]);

  const handleManualSync = async () => {
    if (!uid || syncing || !isOnline) return;
    setSyncing(true);
    try {
      await syncOfflineQueue(uid);
    } finally {
      setSyncing(false);
    }
  };

  if (isOnline && queuedCount === 0 && !syncNotice) {
    return null;
  }

  return (
    <div className="fixed bottom-20 left-4 right-4 z-50 flex justify-start pointer-events-none sm:right-auto lg:bottom-4 print:hidden">
      <div className="pointer-events-auto flex max-w-sm items-center gap-3 rounded-xl border border-slate-200 bg-[#0B1F3A] px-4 py-3 text-xs text-white shadow-lg">
        {!isOnline ? (
          <>
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-500/20 text-amber-300">
              <CloudOff className="h-4 w-4" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="font-semibold text-white">
                {isSw ? 'Uko offline (hakuna intaneti)' : 'You are offline'}
              </p>
              <p className="text-[11px] text-slate-300">
                {queuedCount > 0
                  ? isSw
                    ? `Miamala ${queuedCount} inasubiri intaneti ili isawazishwe.`
                    : `${queuedCount} queued record(s) will sync when online.`
                  : isSw
                    ? 'Data iliyohifadhiwa inapatikana. Mauzo, matumizi, bidhaa na madeni mapya yatahifadhiwa.'
                    : 'Cached data is available. New sales, expenses, items & debt payments will be queued.'}
              </p>
            </div>
          </>
        ) : queuedCount > 0 ? (
          <>
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-500/20 text-emerald-300">
              <Wifi className="h-4 w-4" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="font-semibold text-white">
                {isSw
                  ? `Miamala ${queuedCount} haijasawazishwa`
                  : `${queuedCount} pending record(s)`}
              </p>
              <p className="text-[11px] text-slate-300">
                {isSw ? 'Mtandao umerudi — tayari kutuma.' : 'Back online — ready to sync.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void handleManualSync()}
              disabled={syncing}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#059669] px-2.5 py-1.5 text-[11px] font-semibold text-white transition-colors hover:bg-[#047857] disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
              <span>{isSw ? 'Sawazisha' : 'Sync'}</span>
            </button>
          </>
        ) : syncNotice ? (
          <>
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-500/20 text-emerald-300">
              <CheckCircle2 className="h-4 w-4" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="font-semibold text-white">
                {isSw
                  ? syncNotice.failed > 0
                    ? `Miamala ${syncNotice.synced} imesawazishwa, ${syncNotice.failed} imeshindikana.`
                    : `Miamala ${syncNotice.synced} imesawazishwa!`
                  : syncNotice.failed > 0
                    ? `${syncNotice.synced} synced, ${syncNotice.failed} failed.`
                    : `${syncNotice.synced} offline record(s) synced!`}
              </p>
            </div>
          </>
        ) : null}
      </div>
    </div>
  );
}

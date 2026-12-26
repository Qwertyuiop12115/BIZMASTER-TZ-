import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode';
import { Camera, Keyboard, RefreshCw, ScanLine, X } from 'lucide-react';
import { useI18n } from '../lib/i18nContext';
import { inputClass, labelClass } from './UiPrimitives';

interface BarcodeScannerModalProps {
  open: boolean;
  title?: string;
  subtitle?: string;
  onDetected: (barcode: string) => void;
  onClose: () => void;
}

const SUPPORTED_FORMATS = [
  Html5QrcodeSupportedFormats.EAN_13,
  Html5QrcodeSupportedFormats.EAN_8,
  Html5QrcodeSupportedFormats.UPC_A,
  Html5QrcodeSupportedFormats.UPC_E,
  Html5QrcodeSupportedFormats.CODE_128,
  Html5QrcodeSupportedFormats.CODE_39,
];

const READER_ELEMENT_ID = 'bizmaster-barcode-reader';

function extractErrorInfo(err: unknown): { name: string; message: string } {
  if (typeof err === 'string') {
    return { name: '', message: err };
  }
  if (err && typeof err === 'object') {
    const obj = err as { name?: unknown; message?: unknown };
    return {
      name: typeof obj.name === 'string' ? obj.name : '',
      message: typeof obj.message === 'string' ? obj.message : String(err),
    };
  }
  return { name: '', message: '' };
}

function isLocalhostHost(): boolean {
  if (typeof window === 'undefined') return false;
  const host = window.location.hostname;
  return host === 'localhost' || host === '127.0.0.1' || host === '[::1]';
}

function isInsideIframe(): boolean {
  try {
    return typeof window !== 'undefined' && window.self !== window.top;
  } catch {
    return true;
  }
}

export function BarcodeScannerModal({
  open,
  title,
  subtitle,
  onDetected,
  onClose,
}: BarcodeScannerModalProps) {
  const { t } = useI18n();
  const [cameraState, setCameraState] = useState<
    'idle' | 'starting' | 'scanning' | 'unavailable'
  >('idle');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraDetail, setCameraDetail] = useState<string | null>(null);
  const [manualCode, setManualCode] = useState('');
  const [retryCount, setRetryCount] = useState(0);

  const scannerRef = useRef<Html5Qrcode | null>(null);
  const isStartingRef = useRef(false);
  const sessionIdRef = useRef(0);
  const handledRef = useRef(false);
  const onDetectedRef = useRef(onDetected);

  useEffect(() => {
    onDetectedRef.current = onDetected;
  }, [onDetected]);

  const stopScanner = useCallback(async () => {
    const instance = scannerRef.current;
    scannerRef.current = null;
    if (!instance) return;
    try {
      if (instance.isScanning) {
        await instance.stop();
      }
    } catch {
      // Stream may already be stopped
    }
    try {
      instance.clear();
    } catch {
      // Container may already be unmounted
    }
  }, []);

  const classifyError = useCallback(
    (err: unknown): { message: string; detail: string | null } => {
      const { name, message } = extractErrorInfo(err);
      const combined = `${name} ${message}`.toLowerCase();
      const shortDetail = message.trim()
        ? message.trim().slice(0, 140)
        : name || null;

      if (
        combined.includes('permissions policy') ||
        combined.includes('feature policy') ||
        (isInsideIframe() &&
          (combined.includes('notallowed') ||
            combined.includes('permission') ||
            combined.includes('denied')))
      ) {
        return {
          message: t.barcode.iframeCameraBlocked,
          detail: shortDetail,
        };
      }
      if (
        name === 'NotAllowedError' ||
        name === 'PermissionDeniedError' ||
        combined.includes('notallowed') ||
        combined.includes('permission') ||
        combined.includes('denied')
      ) {
        return { message: t.barcode.permissionDenied, detail: shortDetail };
      }
      if (
        name === 'NotFoundError' ||
        name === 'DevicesNotFoundError' ||
        combined.includes('notfound') ||
        combined.includes('no camera') ||
        combined.includes('requested device not found')
      ) {
        return { message: t.barcode.noCameraFound, detail: shortDetail };
      }
      if (
        name === 'NotReadableError' ||
        name === 'TrackStartError' ||
        combined.includes('notreadable') ||
        combined.includes('in use') ||
        combined.includes('could not start video source')
      ) {
        return { message: t.barcode.cameraInUse, detail: shortDetail };
      }
      if (name === 'SecurityError' || combined.includes('secure context')) {
        return { message: t.barcode.httpsRequired, detail: shortDetail };
      }
      return { message: t.barcode.cameraUnavailable, detail: shortDetail };
    },
    [
      t.barcode.cameraInUse,
      t.barcode.cameraUnavailable,
      t.barcode.httpsRequired,
      t.barcode.iframeCameraBlocked,
      t.barcode.noCameraFound,
      t.barcode.permissionDenied,
    ],
  );

  useEffect(() => {
    if (!open) {
      sessionIdRef.current += 1;
      isStartingRef.current = false;
      handledRef.current = false;
      setManualCode('');
      setCameraError(null);
      setCameraDetail(null);
      setCameraState('idle');
      void stopScanner();
      return;
    }

    const currentSession = ++sessionIdRef.current;
    let cancelled = false;
    handledRef.current = false;

    const isStale = () => cancelled || sessionIdRef.current !== currentSession;

    const startScanner = async () => {
      if (isStartingRef.current) return;
      isStartingRef.current = true;

      try {
        await stopScanner();
        if (isStale()) return;

        // 1. Require HTTPS secure context (except localhost dev)
        if (
          typeof window !== 'undefined' &&
          !window.isSecureContext &&
          !isLocalhostHost()
        ) {
          setCameraState('unavailable');
          setCameraError(t.barcode.httpsRequired);
          setCameraDetail(null);
          return;
        }

        // 2. Check browser mediaDevices support
        if (
          typeof navigator === 'undefined' ||
          !navigator.mediaDevices ||
          typeof navigator.mediaDevices.getUserMedia !== 'function'
        ) {
          setCameraState('unavailable');
          setCameraError(t.barcode.browserUnsupported);
          setCameraDetail(null);
          return;
        }

        setCameraState('starting');
        setCameraError(null);
        setCameraDetail(null);

        const readerEl = document.getElementById(READER_ELEMENT_ID);
        if (!readerEl) {
          setCameraState('unavailable');
          setCameraError(t.barcode.cameraUnavailable);
          return;
        }

        // 3. Build camera candidates: prefer rear-facing camera on Android
        const candidates: (string | MediaTrackConstraints)[] = [];
        let lastErr: unknown = null;

        try {
          const devices = await Html5Qrcode.getCameras();
          if (isStale()) return;
          if (devices && devices.length > 0) {
            const rearCamera = devices.find((d) =>
              /back|rear|environment|world|main/i.test(d.label),
            );
            if (rearCamera) {
              candidates.push(rearCamera.id);
            } else if (devices.length > 1) {
              // On many Android browsers the rear camera is the last entry
              candidates.push(devices[devices.length - 1].id);
            }
            for (const d of devices) {
              if (!candidates.includes(d.id)) {
                candidates.push(d.id);
              }
            }
          }
        } catch (enumErr) {
          lastErr = enumErr;
          const enumInfo = extractErrorInfo(enumErr);
          const lower = `${enumInfo.name} ${enumInfo.message}`.toLowerCase();
          // Fail immediately on permission/policy/security errors — retrying won't help
          if (
            enumInfo.name === 'NotAllowedError' ||
            enumInfo.name === 'PermissionDeniedError' ||
            enumInfo.name === 'SecurityError' ||
            lower.includes('notallowed') ||
            lower.includes('permission') ||
            lower.includes('denied')
          ) {
            const classified = classifyError(enumErr);
            setCameraState('unavailable');
            setCameraError(classified.message);
            setCameraDetail(classified.detail);
            return;
          }
        }

        // Also include facingMode fallbacks when enumeration returns empty or fails generically
        candidates.push({ facingMode: 'environment' });
        candidates.push({ facingMode: 'user' });

        const scanConfig = {
          fps: 10,
          qrbox: (viewfinderWidth: number, viewfinderHeight: number) => {
            const w = Math.max(120, Math.min(280, Math.floor(viewfinderWidth * 0.8)));
            const h = Math.max(80, Math.min(150, Math.floor(viewfinderHeight * 0.55)));
            return { width: w, height: h };
          },
        };

        for (const cameraIdOrConfig of candidates) {
          if (isStale()) return;
          const instance = new Html5Qrcode(READER_ELEMENT_ID, {
            formatsToSupport: SUPPORTED_FORMATS,
            verbose: false,
          });
          scannerRef.current = instance;

          try {
            await instance.start(
              cameraIdOrConfig,
              scanConfig,
              (decodedText) => {
                if (isStale() || handledRef.current) return;
                const clean = decodedText.trim();
                if (!clean) return;
                handledRef.current = true;
                void stopScanner().finally(() => {
                  onDetectedRef.current(clean);
                });
              },
              () => {
                // Frame miss — ignore quietly
              },
            );

            if (isStale()) {
              await stopScanner();
              return;
            }
            setCameraState('scanning');
            return;
          } catch (startErr) {
            lastErr = startErr;
            await stopScanner();
            const info = extractErrorInfo(startErr);
            const lower = `${info.name} ${info.message}`.toLowerCase();
            // Stop trying fallbacks immediately if permission or policy blocked the camera
            if (
              info.name === 'NotAllowedError' ||
              info.name === 'PermissionDeniedError' ||
              info.name === 'SecurityError' ||
              lower.includes('notallowed') ||
              lower.includes('permission') ||
              lower.includes('denied')
            ) {
              break;
            }
          }
        }

        if (!isStale()) {
          const classified = classifyError(lastErr);
          setCameraState('unavailable');
          setCameraError(classified.message);
          setCameraDetail(classified.detail);
        }
      } finally {
        isStartingRef.current = false;
      }
    };

    const timer = window.setTimeout(() => {
      void startScanner();
    }, 100);

    return () => {
      cancelled = true;
      sessionIdRef.current += 1;
      isStartingRef.current = false;
      window.clearTimeout(timer);
      void stopScanner();
    };
  }, [
    open,
    retryCount,
    stopScanner,
    classifyError,
    t.barcode.browserUnsupported,
    t.barcode.cameraUnavailable,
    t.barcode.httpsRequired,
  ]);

  if (!open) return null;

  const handleManualSubmit = (e: FormEvent) => {
    e.preventDefault();
    const clean = manualCode.trim();
    if (!clean) return;
    handledRef.current = true;
    void stopScanner().finally(() => {
      onDetected(clean);
    });
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center overflow-y-auto bg-[#061325]/70 p-3 sm:p-4 print:hidden"
      role="dialog"
      aria-modal="true"
      aria-labelledby="barcode-scanner-title"
    >
      <div className="my-auto w-full max-w-md overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#0B1F3A] text-emerald-400">
              <ScanLine className="h-5 w-5" />
            </span>
            <div>
              <h2
                id="barcode-scanner-title"
                className="font-display text-base font-semibold text-[#0B1F3A]"
              >
                {title || t.barcode.scannerTitle}
              </h2>
              <p className="text-xs text-slate-500">
                {subtitle || t.barcode.scannerSubtitle}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-[#0B1F3A]"
            aria-label={t.barcode.closeScanner}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4 px-5 py-4">
          {/* Camera viewport */}
          <div className="relative overflow-hidden rounded-xl border border-slate-200 bg-[#061325]">
            <div
              id={READER_ELEMENT_ID}
              className={`w-full ${
                cameraState === 'unavailable' ? 'hidden' : 'min-h-[220px]'
              }`}
            />

            {cameraState === 'starting' && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#061325]/90 px-4 py-10 text-center text-white/90">
                <Camera className="h-7 w-7 animate-pulse text-emerald-400" />
                <p className="mt-2 text-xs">{t.barcode.startingCamera}</p>
              </div>
            )}

            {cameraState === 'unavailable' && (
              <div className="flex flex-col items-center justify-center px-5 py-7 text-center">
                <Camera className="h-7 w-7 text-slate-400" />
                <p className="mt-2.5 text-xs font-medium leading-relaxed text-white">
                  {cameraError || t.barcode.cameraUnavailable}
                </p>
                {cameraDetail && (
                  <p className="mt-1.5 rounded bg-white/10 px-2 py-1 font-mono text-[10px] text-slate-300 break-words max-w-full">
                    {cameraDetail}
                  </p>
                )}
                <p className="mt-2 text-[11px] text-slate-300">
                  {t.barcode.useManualHint}
                </p>
                <button
                  type="button"
                  onClick={() => setRetryCount((c) => c + 1)}
                  className="mt-3.5 inline-flex items-center gap-1.5 rounded-lg bg-white/15 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-white/25"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  {t.barcode.retryCameraBtn}
                </button>
              </div>
            )}
          </div>

          {cameraState === 'scanning' && (
            <p className="text-center text-xs font-medium text-[#047857]">
              {t.barcode.cameraActiveHint}
            </p>
          )}

          <p className="text-center text-[11px] text-slate-500">
            {t.barcode.supportedFormatsNote}
          </p>

          {/* Manual fallback / USB scanner input */}
          <form
            onSubmit={handleManualSubmit}
            className="space-y-2 border-t border-slate-100 pt-4"
          >
            <label
              htmlFor="manual-barcode-input"
              className={`${labelClass} flex items-center gap-1.5`}
            >
              <Keyboard className="h-3.5 w-3.5 text-slate-500" />
              {t.barcode.manualEntryLabel}
            </label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                id="manual-barcode-input"
                type="text"
                autoFocus={cameraState === 'unavailable'}
                value={manualCode}
                onChange={(e) => setManualCode(e.target.value)}
                placeholder={t.barcode.manualEntryPlaceholder}
                className={`${inputClass} flex-1 font-mono`}
              />
              <button
                type="submit"
                disabled={!manualCode.trim()}
                className="rounded-lg bg-[#047857] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#065f46] disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                {t.barcode.useCodeBtn}
              </button>
            </div>
          </form>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              {t.barcode.closeScanner}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

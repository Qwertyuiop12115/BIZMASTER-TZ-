import { useState } from 'react';
import { Download, MoreVertical, PlusSquare, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useI18n } from '../lib/i18nContext';

interface PWAInstallButtonProps {
  variant?: 'sidebar' | 'header' | 'mobile-menu';
  onAction?: () => void;
}

export function PWAInstallButton({ variant = 'header', onAction }: PWAInstallButtonProps) {
  const { isInstalled, isIos, canPromptNative, triggerInstall } = usePWAInstall();
  const { language } = useI18n();
  const isSw = language === 'sw';
  const [guideOpen, setGuideOpen] = useState(false);

  if (isInstalled) {
    return null;
  }

  const label = isSw ? 'Sakinisha App' : 'Install App';

  const handleClick = async () => {
    const outcome = await triggerInstall();
    if (outcome === 'manual') {
      setGuideOpen(true);
    } else {
      onAction?.();
    }
  };

  let buttonClass =
    'inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-[#0B1F3A] transition-colors hover:border-[#047857]/40 hover:bg-emerald-50 hover:text-[#047857] whitespace-nowrap shrink-0';

  if (variant === 'sidebar') {
    buttonClass =
      'flex w-full items-center gap-3 rounded-lg bg-[#059669]/15 px-3 py-2.5 text-sm font-medium text-emerald-200 transition-colors hover:bg-[#059669]/25 hover:text-white whitespace-nowrap';
  } else if (variant === 'mobile-menu') {
    buttonClass =
      'flex w-full items-center justify-center gap-2 rounded-lg border border-[#047857]/30 bg-emerald-50 px-4 py-2.5 text-sm font-semibold text-[#047857] transition-colors hover:bg-emerald-100';
  }

  return (
    <>
      <button type="button" onClick={() => void handleClick()} className={buttonClass}>
        <Download className="h-4 w-4 shrink-0" />
        <span>{label}</span>
      </button>

      {guideOpen && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-[#061325]/60 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-label={isSw ? 'Jinsi ya kusakinisha BIZMASTER TZ' : 'How to install BIZMASTER TZ'}
        >
          <div className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 bg-[#0B1F3A] px-5 py-4 text-white">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#10B981]/20 text-[#10B981]">
                  <Smartphone className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="font-display text-base font-bold">
                    {isSw ? 'Sakinisha BIZMASTER TZ' : 'Install BIZMASTER TZ'}
                  </h2>
                  <p className="text-xs text-slate-300">
                    {isSw
                      ? 'Itumie kama app kamili — hata bila intaneti'
                      : 'Use it like a native app — even offline'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setGuideOpen(false)}
                className="rounded-lg p-1 text-slate-300 hover:bg-white/10 hover:text-white"
                aria-label={isSw ? 'Funga' : 'Close'}
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-4 p-5 text-sm text-slate-700">
              {isIos ? (
                <div className="space-y-3">
                  <p className="font-semibold text-[#0B1F3A]">
                    {isSw ? 'Kwenye iPhone au iPad (Safari):' : 'On iPhone or iPad (Safari):'}
                  </p>
                  <div className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
                    <Share className="mt-0.5 h-5 w-5 shrink-0 text-[#047857]" />
                    <p>
                      {isSw
                        ? '1. Bonyeza kitufe cha Share (mraba wenye mshale kwenda juu) chini ya skrini.'
                        : '1. Tap the Share button at the bottom of Safari.'}
                    </p>
                  </div>
                  <div className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
                    <PlusSquare className="mt-0.5 h-5 w-5 shrink-0 text-[#047857]" />
                    <p>
                      {isSw
                        ? '2. Chagua "Add to Home Screen", kisha bonyeza "Add".'
                        : '2. Scroll down, tap "Add to Home Screen", then tap "Add".'}
                    </p>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <p className="font-semibold text-[#0B1F3A]">
                    {isSw ? 'Kwenye Android (Chrome) au Kompyuta:' : 'On Android (Chrome) or Desktop:'}
                  </p>
                  <div className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
                    <MoreVertical className="mt-0.5 h-5 w-5 shrink-0 text-[#047857]" />
                    <p>
                      {isSw
                        ? '1. Bonyeza menyu ya nukta tatu (⋮) juu kulia kwenye kivinjari.'
                        : '1. Open the browser menu (⋮) in the top-right corner.'}
                    </p>
                  </div>
                  <div className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
                    <Download className="mt-0.5 h-5 w-5 shrink-0 text-[#047857]" />
                    <p>
                      {isSw
                        ? '2. Chagua "Install app" au "Add to Home screen", kisha thibitisha.'
                        : '2. Tap "Install app" or "Add to Home screen", then confirm.'}
                    </p>
                  </div>
                  {canPromptNative && (
                    <button
                      type="button"
                      onClick={() => void handleClick()}
                      className="w-full rounded-lg bg-[#047857] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#065f46]"
                    >
                      {isSw ? 'Sakinisha sasa' : 'Install now'}
                    </button>
                  )}
                </div>
              )}

              <p className="rounded-lg bg-emerald-50 px-3 py-2 text-xs text-emerald-900">
                {isSw
                  ? 'Ukishasakinisha, utaweza kufungua BIZMASTER TZ moja kwa moja kutoka kwenye skrini ya simu na kurekodi mauzo hata intaneti ikikatika.'
                  : 'Once installed, launch BIZMASTER TZ directly from your home screen and record sales even if your connection drops.'}
              </p>

              <button
                type="button"
                onClick={() => {
                  setGuideOpen(false);
                  onAction?.();
                }}
                className="w-full rounded-lg bg-[#0B1F3A] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#132f57]"
              >
                {isSw ? 'Sawa, nimeelewa' : 'Got it'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

import { useEffect, useState } from 'react';
import { Check, Copy, ExternalLink, X } from 'lucide-react';
import {
  buildWhatsAppUrl,
  formatPhoneDisplay,
  normalizeTanzaniaPhone,
} from '../shared/whatsapp';
import { useI18n } from '../lib/i18nContext';
import { inputClass, labelClass } from './UiPrimitives';
import { WhatsAppIcon } from './WhatsAppIcon';

interface WhatsAppShareModalProps {
  open: boolean;
  title?: string;
  initialPhone?: string | null;
  initialMessage: string;
  onClose: () => void;
}

function copyTextFallback(text: string): boolean {
  try {
    const el = document.createElement('textarea');
    el.value = text;
    el.setAttribute('readonly', 'true');
    el.style.position = 'fixed';
    el.style.left = '-9999px';
    document.body.appendChild(el);
    el.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(el);
    return ok;
  } catch {
    return false;
  }
}

export function WhatsAppShareModal({
  open,
  title,
  initialPhone,
  initialMessage,
  onClose,
}: WhatsAppShareModalProps) {
  const { t } = useI18n();
  const [phone, setPhone] = useState(initialPhone ?? '');
  const [message, setMessage] = useState(initialMessage);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (open) {
      setPhone(initialPhone ?? '');
      setMessage(initialMessage);
      setCopied(false);
    }
  }, [open, initialPhone, initialMessage]);

  if (!open) return null;

  const trimmedPhone = phone.trim();
  const normalizedPhone = trimmedPhone ? normalizeTanzaniaPhone(trimmedPhone) : null;
  const invalidPhone = trimmedPhone.length > 0 && normalizedPhone === null;
  const waUrl = buildWhatsAppUrl(normalizedPhone, message);

  const handleCopy = async () => {
    let ok = false;
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(message);
        ok = true;
      } catch {
        ok = copyTextFallback(message);
      }
    } else {
      ok = copyTextFallback(message);
    }
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center overflow-y-auto bg-[#061325]/60 p-4 print:hidden"
      role="dialog"
      aria-modal="true"
      aria-labelledby="wa-share-title"
    >
      <div className="my-auto w-full max-w-lg overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#25D366]/15 text-[#128C7E]">
              <WhatsAppIcon className="h-5 w-5" />
            </span>
            <div>
              <h2
                id="wa-share-title"
                className="font-display text-base font-semibold text-[#0B1F3A]"
              >
                {title || t.whatsapp.modalTitle}
              </h2>
              <p className="text-xs text-slate-500">{t.whatsapp.modalSubtitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-[#0B1F3A]"
            aria-label={t.common.closeModal}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 px-5 py-4">
          <div>
            <label htmlFor="wa-phone" className={labelClass}>
              {t.whatsapp.phoneLabel}{' '}
              <span className="font-normal text-slate-500">{t.common.optional}</span>
            </label>
            <input
              id="wa-phone"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder={t.whatsapp.phonePlaceholder}
              className={inputClass}
            />
            {invalidPhone ? (
              <p className="mt-1 text-xs text-amber-700">{t.whatsapp.invalidPhoneHint}</p>
            ) : normalizedPhone ? (
              <p className="mt-1 text-xs text-[#047857] font-mono tabular-nums">
                {t.whatsapp.formattedLabel}: {formatPhoneDisplay(normalizedPhone)}
              </p>
            ) : (
              <p className="mt-1 text-xs text-slate-500">{t.whatsapp.anyContactHint}</p>
            )}
          </div>

          <div>
            <label htmlFor="wa-message" className={labelClass}>
              {t.whatsapp.messageLabel}
            </label>
            <textarea
              id="wa-message"
              rows={8}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              className={`${inputClass} resize-y font-mono text-xs leading-relaxed`}
            />
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600">
            {t.whatsapp.confirmNotice}
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-3">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              {t.common.cancel}
            </button>
            <button
              type="button"
              onClick={() => void handleCopy()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-[#0B1F3A] hover:bg-slate-50"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-[#047857]" />
                  <span className="text-[#047857]">{t.whatsapp.copied}</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  <span>{t.whatsapp.copyMessage}</span>
                </>
              )}
            </button>
            <a
              href={invalidPhone ? '#' : waUrl}
              target={invalidPhone ? undefined : '_blank'}
              rel={invalidPhone ? undefined : 'noopener noreferrer'}
              onClick={(e) => {
                if (invalidPhone) e.preventDefault();
              }}
              aria-disabled={invalidPhone}
              className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold text-white transition-colors ${
                invalidPhone
                  ? 'cursor-not-allowed bg-slate-300'
                  : 'bg-[#128C7E] hover:bg-[#0e7065]'
              }`}
            >
              <WhatsAppIcon className="h-3.5 w-3.5 shrink-0" />
              <span>{t.whatsapp.openWhatsApp}</span>
              <ExternalLink className="h-3 w-3 opacity-80" />
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}

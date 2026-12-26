import { useEffect, useState } from 'react';
import { Printer, X } from 'lucide-react';
import { formatTZS } from '../shared/plans';
import {
  buildSaleReceiptWhatsAppMessage,
  type ReceiptData,
} from '../shared/whatsapp';
import { useI18n } from '../lib/i18nContext';
import { WhatsAppIcon } from './WhatsAppIcon';
import { WhatsAppShareModal } from './WhatsAppShareModal';

type PaperSize = 'a4' | '80mm' | '58mm';

interface ReceiptModalProps {
  open: boolean;
  receipt: ReceiptData | null;
  onClose: () => void;
}

export function ReceiptModal({ open, receipt, onClose }: ReceiptModalProps) {
  const { t, language, formatPaymentMethod, formatPaymentStatus } = useI18n();
  const [paperSize, setPaperSize] = useState<PaperSize>('80mm');
  const [waOpen, setWaOpen] = useState(false);

  useEffect(() => {
    if (!open) {
      setWaOpen(false);
    }
  }, [open]);

  if (!open || !receipt) return null;

  const formattedDateTime = (() => {
    try {
      return new Intl.DateTimeFormat(language === 'sw' ? 'sw-TZ' : 'en-GB', {
        year: 'numeric',
        month: 'short',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      }).format(new Date(receipt.soldAtIso));
    } catch {
      return receipt.soldAtIso.slice(0, 16).replace('T', ' ');
    }
  })();

  const subtotal = receipt.items.reduce((acc, item) => acc + item.subtotalTzs, 0);
  const discount = receipt.discountTzs ?? 0;

  const handlePrint = () => {
    // Inject dynamic @page rule so thermal 58mm, 80mm, and A4 PDF/print render crisply
    const styleEl = document.createElement('style');
    styleEl.setAttribute('data-bizmaster-print-page', 'true');
    if (paperSize === '58mm') {
      styleEl.textContent = '@page { size: 58mm auto; margin: 2mm; }';
    } else if (paperSize === '80mm') {
      styleEl.textContent = '@page { size: 80mm auto; margin: 3mm; }';
    } else {
      styleEl.textContent = '@page { size: A4 portrait; margin: 12mm; }';
    }
    document.head.appendChild(styleEl);
    document.body.classList.add('printing-receipt');

    const cleanup = () => {
      document.body.classList.remove('printing-receipt');
      styleEl.remove();
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);

    window.setTimeout(() => {
      window.print();
      // Fallback cleanup in case a browser does not fire afterprint
      window.setTimeout(cleanup, 1500);
    }, 60);
  };

  const waMessage = buildSaleReceiptWhatsAppMessage(receipt, language, {
    paymentMethod: formatPaymentMethod(receipt.paymentMethod),
    paymentStatus: formatPaymentStatus(receipt.paymentStatus),
    dateTime: formattedDateTime,
  });

  const widthClass =
    paperSize === '58mm'
      ? 'max-w-[235px] text-[11px] receipt-thermal-58'
      : paperSize === '80mm'
        ? 'max-w-[320px] text-[12px] receipt-thermal-80'
        : 'max-w-[680px] text-sm receipt-a4';

  const isThermal = paperSize !== 'a4';

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#061325]/60 p-3 sm:p-4"
        role="dialog"
        aria-modal="true"
        aria-labelledby="receipt-modal-title"
      >
        <div className="my-auto flex max-h-[94vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
          {/* Controls Header (hidden in print) */}
          <div className="flex flex-col gap-3 border-b border-slate-200 bg-slate-50 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between print:hidden">
            <div>
              <h2
                id="receipt-modal-title"
                className="font-display text-base font-semibold text-[#0B1F3A]"
              >
                {t.receipt.modalTitle}
              </h2>
              <p className="text-xs text-slate-500">{t.receipt.pdfHint}</p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white p-0.5"
                role="group"
                aria-label={t.receipt.paperSizeLabel}
              >
                {(['a4', '80mm', '58mm'] as const).map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => setPaperSize(sz)}
                    className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                      paperSize === sz
                        ? 'bg-[#0B1F3A] text-white'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-[#0B1F3A]'
                    }`}
                  >
                    {sz === 'a4' ? t.receipt.sizeA4 : sz === '80mm' ? '80mm' : '58mm'}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={onClose}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200/70 hover:text-[#0B1F3A]"
                aria-label={t.common.closeModal}
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Printable Preview Body */}
          <div className="flex-1 overflow-y-auto bg-slate-100/80 p-4 sm:p-6">
            <div
              id="receipt-print-area"
              className={`mx-auto w-full rounded-lg border border-slate-200 bg-white text-[#0B1F3A] shadow-sm ${
                isThermal ? 'p-4' : 'p-6 sm:p-8'
              } ${widthClass}`}
            >
              {/* Business Header */}
              <div
                className={`border-b border-dashed border-slate-300 pb-3 ${
                  isThermal ? 'text-center' : 'flex items-start justify-between gap-4'
                }`}
              >
                <div className={isThermal ? 'flex flex-col items-center' : 'flex items-start gap-3'}>
                  {receipt.businessLogoUrl && (
                    <img
                      src={receipt.businessLogoUrl}
                      alt={receipt.businessName}
                      className={`rounded-lg object-contain ${
                        isThermal ? 'mb-2 h-12 w-12' : 'h-14 w-14'
                      }`}
                    />
                  )}
                  <div>
                    <h3
                      className={`font-display font-bold text-[#0B1F3A] ${
                        isThermal ? 'text-sm' : 'text-xl'
                      }`}
                    >
                      {receipt.businessName}
                    </h3>
                    {receipt.businessLocation && (
                      <p className="text-slate-600">{receipt.businessLocation}</p>
                    )}
                    {receipt.businessPhone && (
                      <p className="font-mono text-slate-600 tabular-nums">
                        {receipt.businessPhone}
                      </p>
                    )}
                  </div>
                </div>

                <div className={isThermal ? 'mt-2' : 'text-right'}>
                  <p className="font-display text-xs font-bold uppercase tracking-wide text-[#047857]">
                    {t.receipt.salesReceiptHeading}
                  </p>
                  {receipt.isReprint && (
                    <p className="mt-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                      {t.receipt.reprintLabel}
                    </p>
                  )}
                  <p className="mt-1 font-mono font-semibold tabular-nums">
                    {receipt.receiptNumber}
                  </p>
                  <p className="text-slate-500 tabular-nums">{formattedDateTime}</p>
                </div>
              </div>

              {/* Customer Details */}
              <div className="border-b border-dashed border-slate-300 py-2.5">
                <div className="flex flex-wrap justify-between gap-2">
                  <div>
                    <span className="text-slate-500">{t.receipt.customerLabel}: </span>
                    <span className="font-medium">
                      {receipt.customerName || t.sales.walkIn}
                    </span>
                  </div>
                  {receipt.customerPhone && (
                    <span className="font-mono text-slate-600 tabular-nums">
                      {receipt.customerPhone}
                    </span>
                  )}
                </div>
              </div>

              {/* Line Items Table */}
              <div className="border-b border-dashed border-slate-300 py-3">
                <table className="w-full border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 text-left text-[11px] font-semibold text-slate-500">
                      <th className="pb-1.5 pr-2">{t.receipt.colItem}</th>
                      <th className="pb-1.5 px-1 text-right">{t.receipt.colQty}</th>
                      {!isThermal && (
                        <th className="pb-1.5 px-2 text-right">{t.receipt.colPrice}</th>
                      )}
                      <th className="pb-1.5 pl-2 text-right">{t.receipt.colTotal}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {receipt.items.map((item, idx) => (
                      <tr key={idx}>
                        <td className="py-1.5 pr-2 align-top">
                          <p className="font-medium text-[#0B1F3A]">{item.itemName}</p>
                          {isThermal && (
                            <p className="font-mono text-[10px] text-slate-500 tabular-nums">
                              @ {formatTZS(item.unitPriceTzs)}
                            </p>
                          )}
                        </td>
                        <td className="py-1.5 px-1 text-right align-top font-mono tabular-nums whitespace-nowrap">
                          {item.quantity}
                        </td>
                        {!isThermal && (
                          <td className="py-1.5 px-2 text-right align-top font-mono text-slate-600 tabular-nums whitespace-nowrap">
                            {formatTZS(item.unitPriceTzs)}
                          </td>
                        )}
                        <td className="py-1.5 pl-2 text-right align-top font-mono font-medium tabular-nums whitespace-nowrap">
                          {formatTZS(item.subtotalTzs)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Totals */}
              <div className="space-y-1.5 border-b border-dashed border-slate-300 py-3">
                <div className="flex justify-between gap-2 text-slate-600">
                  <span>{t.receipt.subtotalLabel}</span>
                  <span className="font-mono tabular-nums">{formatTZS(subtotal)}</span>
                </div>
                {discount > 0 && (
                  <div className="flex justify-between gap-2 text-slate-600">
                    <span>{t.receipt.discountLabel}</span>
                    <span className="font-mono tabular-nums">-{formatTZS(discount)}</span>
                  </div>
                )}
                <div
                  className={`flex justify-between gap-2 pt-1 font-bold text-[#0B1F3A] ${
                    isThermal ? 'text-sm' : 'text-base'
                  }`}
                >
                  <span>{t.receipt.grandTotalLabel}</span>
                  <span className="font-mono tabular-nums">
                    {formatTZS(receipt.grandTotalTzs)}
                  </span>
                </div>
                <div className="flex justify-between gap-2 text-[#047857]">
                  <span>{t.receipt.amountPaidLabel}</span>
                  <span className="font-mono font-semibold tabular-nums">
                    {formatTZS(receipt.amountPaidTzs)}
                  </span>
                </div>
                {receipt.balanceTzs > 0 && (
                  <div className="flex justify-between gap-2 font-semibold text-amber-800">
                    <span>{t.receipt.balanceDueLabel}</span>
                    <span className="font-mono tabular-nums">
                      {formatTZS(receipt.balanceTzs)}
                    </span>
                  </div>
                )}
              </div>

              {/* Payment Meta */}
              <div className="space-y-1 border-b border-dashed border-slate-300 py-2.5 text-slate-600">
                <div className="flex justify-between gap-2">
                  <span>{t.common.paymentMethod}</span>
                  <span className="font-medium text-[#0B1F3A]">
                    {formatPaymentMethod(receipt.paymentMethod)}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span>{t.common.status}</span>
                  <span
                    className={`font-semibold ${
                      receipt.paymentStatus === 'Credit'
                        ? 'text-amber-800'
                        : 'text-[#047857]'
                    }`}
                  >
                    {formatPaymentStatus(receipt.paymentStatus)}
                  </span>
                </div>
                {receipt.notes && (
                  <p className="pt-1 text-slate-500">
                    {t.common.notes}: {receipt.notes}
                  </p>
                )}
              </div>

              {/* Footer Thank You */}
              <div className="pt-3 text-center">
                <p className="font-medium text-[#0B1F3A]">{t.receipt.thankYou}</p>
                <p className="mt-0.5 text-[10px] text-slate-400">
                  {t.receipt.poweredBy}
                </p>
              </div>
            </div>
          </div>

          {/* Action Bar (pinned and hidden in print) */}
          <div className="shrink-0 flex flex-col-reverse gap-2 border-t border-slate-200 bg-white px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5 sm:py-3.5 print:hidden">
            <button
              type="button"
              onClick={onClose}
              className="w-full rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 sm:w-auto"
            >
              {t.common.closeModal}
            </button>
            <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
              <button
                type="button"
                onClick={() => setWaOpen(true)}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#128C7E] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#0e7065] sm:w-auto sm:py-2"
              >
                <WhatsAppIcon className="h-4 w-4 shrink-0" />
                {t.whatsapp.shareReceiptBtn}
              </button>
              <button
                type="button"
                onClick={handlePrint}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#0B1F3A] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#132C50] sm:w-auto sm:py-2"
              >
                <Printer className="h-4 w-4 shrink-0" />
                {t.receipt.printSavePdfBtn}
              </button>
            </div>
          </div>
        </div>
      </div>

      <WhatsAppShareModal
        open={waOpen}
        title={t.whatsapp.shareReceiptTitle}
        initialPhone={receipt.customerPhone}
        initialMessage={waMessage}
        onClose={() => setWaOpen(false)}
      />
    </>
  );
}

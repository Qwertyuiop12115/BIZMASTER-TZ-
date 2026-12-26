import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Minus,
  Plus,
  Printer,
  Receipt,
  ScanLine,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  api,
  notifyNotificationsChanged,
  type BusinessRecord,
  type CustomerRecord,
  type ProductRecord,
  type SaleRecord,
} from '../lib/api';
import { OFFLINE_SYNC_EVENT, type OfflineSyncResult } from '../lib/offlineCache';
import { formatTZS, PAYMENT_METHODS } from '../shared/plans';
import {
  buildSaleReceiptWhatsAppMessage,
  formatReceiptNumber,
  type ReceiptData,
} from '../shared/whatsapp';
import { useI18n } from '../lib/i18nContext';
import { BarcodeScannerModal } from './BarcodeScannerModal';
import { ReceiptModal } from './ReceiptModal';
import { WhatsAppIcon } from './WhatsAppIcon';
import { WhatsAppShareModal } from './WhatsAppShareModal';
import {
  AlertBanner,
  ConfirmModal,
  EmptyState,
  inputClass,
  labelClass,
  Modal,
  TableSkeleton,
} from './UiPrimitives';

interface CartItem {
  productId: number;
  itemName: string;
  unitPriceTzs: number;
  stockQty: number;
  unit: string;
  quantity: number;
}

interface SalesViewProps {
  business: BusinessRecord;
  memberRole?: 'owner' | 'cashier';
}

export function SalesView({ business, memberRole = 'owner' }: SalesViewProps) {
  const isCashier = memberRole === 'cashier';
  const {
    t,
    tr,
    language,
    formatDate,
    formatPaymentMethod,
    formatPaymentStatus,
    formatUnit,
    formatServerMessage,
  } = useI18n();

  const [sales, setSales] = useState<SaleRecord[]>([]);
  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [customers, setCustomers] = useState<CustomerRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'Paid' | 'Credit'>('all');

  const [modalOpen, setModalOpen] = useState(false);
  const [selectedProductId, setSelectedProductId] = useState<string>('');
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>('');
  const [itemName, setItemName] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [unitPriceTzs, setUnitPriceTzs] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<string>(PAYMENT_METHODS[0]);
  const [paymentStatus, setPaymentStatus] = useState<'Paid' | 'Credit'>('Paid');
  const [soldDate, setSoldDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [dueDate, setDueDate] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<SaleRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Barcode scanner & cart state
  const [scannerOpen, setScannerOpen] = useState(false);
  const [lookingUpBarcode, setLookingUpBarcode] = useState(false);
  const [scanFeedback, setScanFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const [cartItems, setCartItems] = useState<CartItem[]>([]);

  // Receipt printing & WhatsApp sharing state
  const [receiptOpen, setReceiptOpen] = useState(false);
  const [receiptData, setReceiptData] = useState<ReceiptData | null>(null);
  const [waShare, setWaShare] = useState<{ phone: string | null; message: string } | null>(
    null,
  );

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [salesRes, prodRes, custRes] = await Promise.all([
        api.getSales(),
        api.getProducts(),
        api.getCustomers(),
      ]);
      setSales(salesRes.sales);
      setProducts(prodRes.products);
      setCustomers(custRes.customers);
    } catch (err) {
      setError(err instanceof Error ? formatServerMessage(err.message) : t.sales.loadError);
    } finally {
      setLoading(false);
    }
  }, [formatServerMessage, t.sales.loadError]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const onSynced = (event: Event) => {
      const detail = (event as CustomEvent<OfflineSyncResult>).detail;
      if (detail && detail.synced > 0) {
        void load();
      }
    };
    window.addEventListener(OFFLINE_SYNC_EVENT, onSynced);
    return () => window.removeEventListener(OFFLINE_SYNC_EVENT, onSynced);
  }, [load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sales.filter((s) => {
      if (statusFilter !== 'all' && s.paymentStatus !== statusFilter) return false;
      if (!q) return true;
      return (
        s.itemName.toLowerCase().includes(q) ||
        (s.customerName ?? '').toLowerCase().includes(q) ||
        s.paymentMethod.toLowerCase().includes(q) ||
        formatPaymentMethod(s.paymentMethod).toLowerCase().includes(q)
      );
    });
  }, [sales, search, statusFilter, formatPaymentMethod]);

  const totalRevenue = useMemo(
    () => filtered.reduce((acc, s) => acc + s.totalTzs, 0),
    [filtered],
  );

  const handleProductPick = (value: string) => {
    setSelectedProductId(value);
    const found = products.find((p) => String(p.id) === value);
    if (found) {
      setItemName(found.name);
      setUnitPriceTzs(String(found.sellingPriceTzs));
    }
  };

  const openModal = (preserveCart = false) => {
    setSelectedProductId('');
    setSelectedCustomerId('');
    setItemName('');
    setQuantity('1');
    setUnitPriceTzs('');
    setPaymentMethod(PAYMENT_METHODS[0]);
    setPaymentStatus('Paid');
    setSoldDate(new Date().toISOString().slice(0, 10));
    setDueDate('');
    setNotes('');
    setFormError(null);
    if (!preserveCart) {
      setCartItems([]);
      setScanFeedback(null);
    }
    setModalOpen(true);
  };

  const formatReceiptDateTime = (iso: string) => {
    try {
      return new Intl.DateTimeFormat(language === 'sw' ? 'sw-TZ' : 'en-GB', {
        year: 'numeric',
        month: 'short',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      }).format(new Date(iso));
    } catch {
      return iso.slice(0, 16).replace('T', ' ');
    }
  };

  const buildReceiptFromSale = (s: SaleRecord, isReprint: boolean): ReceiptData => {
    const matchedCustomer = s.customerId
      ? customers.find((c) => c.id === s.customerId)
      : undefined;
    const paid =
      typeof s.amountPaidTzs === 'number'
        ? s.amountPaidTzs
        : s.paymentStatus === 'Credit'
          ? 0
          : s.totalTzs;
    const balance =
      typeof s.balanceTzs === 'number'
        ? s.balanceTzs
        : s.paymentStatus === 'Credit'
          ? s.totalTzs
          : 0;
    return {
      receiptNumber: formatReceiptNumber(s.id, s.soldAt),
      businessName: business.name,
      businessPhone: business.phone,
      businessLocation: business.location,
      businessLogoUrl: business.logoDataUrl,
      soldAtIso: s.soldAt,
      customerName: s.customerName ?? matchedCustomer?.name ?? null,
      customerPhone: s.customerPhone ?? matchedCustomer?.phone ?? null,
      items: [
        {
          itemName: s.itemName,
          quantity: s.quantity,
          unitPriceTzs: s.unitPriceTzs,
          subtotalTzs: s.totalTzs,
        },
      ],
      grandTotalTzs: s.totalTzs,
      amountPaidTzs: paid,
      balanceTzs: balance,
      paymentMethod: s.paymentMethod,
      paymentStatus: s.paymentStatus,
      dueDateIso: s.dueDate ?? null,
      notes: s.notes,
      isReprint,
    };
  };

  const openSaleWhatsApp = (s: SaleRecord) => {
    const r = buildReceiptFromSale(s, true);
    const msg = buildSaleReceiptWhatsAppMessage(r, language, {
      paymentMethod: formatPaymentMethod(r.paymentMethod),
      paymentStatus: formatPaymentStatus(r.paymentStatus),
      dateTime: formatReceiptDateTime(r.soldAtIso),
    });
    setWaShare({ phone: r.customerPhone ?? null, message: msg });
  };

  const handleBarcodeDetected = async (code: string) => {
    const clean = code.trim();
    setScannerOpen(false);
    if (!clean) return;
    if (!modalOpen) {
      openModal(true);
    }
    setLookingUpBarcode(true);
    setFormError(null);
    setScanFeedback(null);
    try {
      const { product } = await api.lookupProductByBarcode(clean);
      if (product.stockQty <= 0) {
        setScanFeedback({
          type: 'error',
          message: tr(t.barcode.outOfStockError, { name: product.name }),
        });
        return;
      }
      setCartItems((prev) => {
        const existing = prev.find((item) => item.productId === product.id);
        if (existing) {
          if (existing.quantity + 1 > product.stockQty) {
            setScanFeedback({
              type: 'error',
              message: tr(t.barcode.stockLimitError, {
                qty: product.stockQty,
                unit: formatUnit(product.unit),
                name: product.name,
              }),
            });
            return prev;
          }
          const nextQty = existing.quantity + 1;
          setScanFeedback({
            type: 'success',
            message: tr(t.barcode.incrementedNotice, {
              name: product.name,
              qty: nextQty,
            }),
          });
          return prev.map((item) =>
            item.productId === product.id
              ? { ...item, quantity: nextQty, stockQty: product.stockQty }
              : item,
          );
        }
        setScanFeedback({
          type: 'success',
          message: tr(t.barcode.addedNotice, { name: product.name }),
        });
        return [
          ...prev,
          {
            productId: product.id,
            itemName: product.name,
            unitPriceTzs: product.sellingPriceTzs,
            stockQty: product.stockQty,
            unit: product.unit,
            quantity: 1,
          },
        ];
      });
    } catch (err) {
      const rawMsg = err instanceof Error ? err.message : '';
      if (rawMsg.includes('No product found')) {
        setScanFeedback({
          type: 'error',
          message: tr(t.barcode.notFoundError, { code: clean }),
        });
      } else {
        setScanFeedback({
          type: 'error',
          message: rawMsg ? formatServerMessage(rawMsg) : t.barcode.lookupError,
        });
      }
    } finally {
      setLookingUpBarcode(false);
    }
  };

  const updateCartItemQty = (productId: number, delta: number) => {
    setScanFeedback(null);
    setCartItems((prev) =>
      prev.flatMap((item) => {
        if (item.productId !== productId) return [item];
        const nextQty = item.quantity + delta;
        if (nextQty <= 0) return [];
        if (nextQty > item.stockQty) {
          setScanFeedback({
            type: 'error',
            message: tr(t.barcode.stockLimitError, {
              qty: item.stockQty,
              unit: formatUnit(item.unit),
              name: item.itemName,
            }),
          });
          return [item];
        }
        return [{ ...item, quantity: nextQty }];
      }),
    );
  };

  const removeCartItem = (productId: number) => {
    setCartItems((prev) => prev.filter((item) => item.productId !== productId));
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (paymentStatus === 'Credit' && !selectedCustomerId) {
      setFormError(t.sales.creditCustomerRequired);
      return;
    }

    const soldAtIso = `${soldDate}T12:00:00Z`;
    const dueDateIso =
      paymentStatus === 'Credit' && dueDate ? `${dueDate}T23:59:59Z` : null;
    const customerRecord = selectedCustomerId
      ? customers.find((c) => String(c.id) === selectedCustomerId)
      : undefined;

    if (cartItems.length > 0) {
      for (const item of cartItems) {
        if (item.quantity > item.stockQty) {
          setFormError(
            tr(t.barcode.stockLimitError, {
              qty: item.stockQty,
              unit: formatUnit(item.unit),
              name: item.itemName,
            }),
          );
          return;
        }
      }
      setSaving(true);
      try {
        const res = await api.createBatchSale({
          items: cartItems.map((item) => ({
            productId: item.productId,
            itemName: item.itemName,
            quantity: item.quantity,
            unitPriceTzs: item.unitPriceTzs,
          })),
          customerId: selectedCustomerId ? Number(selectedCustomerId) : null,
          paymentMethod,
          paymentStatus,
          notes: notes.trim(),
          soldAt: soldAtIso,
          dueDate: dueDateIso,
        });
        const firstSale = res.sales[0];
        const grandTotal = res.sales.reduce((acc, s) => acc + s.totalTzs, 0);
        setModalOpen(false);
        setCartItems([]);
        setScanFeedback(null);
        await load();
        notifyNotificationsChanged();
        if (firstSale) {
          setReceiptData({
            receiptNumber: formatReceiptNumber(firstSale.id, firstSale.soldAt),
            businessName: business.name,
            businessPhone: business.phone,
            businessLocation: business.location,
            businessLogoUrl: business.logoDataUrl,
            soldAtIso: firstSale.soldAt,
            customerName: customerRecord?.name ?? firstSale.customerName ?? null,
            customerPhone: customerRecord?.phone ?? firstSale.customerPhone ?? null,
            items: res.sales.map((s) => ({
              itemName: s.itemName,
              quantity: s.quantity,
              unitPriceTzs: s.unitPriceTzs,
              subtotalTzs: s.totalTzs,
            })),
            grandTotalTzs: grandTotal,
            amountPaidTzs: paymentStatus === 'Credit' ? 0 : grandTotal,
            balanceTzs: paymentStatus === 'Credit' ? grandTotal : 0,
            paymentMethod,
            paymentStatus,
            dueDateIso,
            notes: notes.trim(),
            isReprint: false,
          });
          setReceiptOpen(true);
        }
      } catch (err) {
        setFormError(err instanceof Error ? formatServerMessage(err.message) : t.sales.saveError);
      } finally {
        setSaving(false);
      }
      return;
    }

    setSaving(true);
    try {
      const res = await api.createSale({
        productId: selectedProductId ? Number(selectedProductId) : null,
        customerId: selectedCustomerId ? Number(selectedCustomerId) : null,
        itemName: itemName.trim(),
        quantity: Number(quantity),
        unitPriceTzs: Number(unitPriceTzs),
        paymentMethod,
        paymentStatus,
        notes: notes.trim(),
        soldAt: soldAtIso,
        dueDate: dueDateIso,
      });
      setModalOpen(false);
      await load();
      notifyNotificationsChanged();
      if (res.sale) {
        const created: SaleRecord = {
          ...res.sale,
          customerName: customerRecord?.name ?? res.sale.customerName ?? null,
          customerPhone: customerRecord?.phone ?? res.sale.customerPhone ?? null,
          amountPaidTzs: paymentStatus === 'Credit' ? 0 : res.sale.totalTzs,
          balanceTzs: paymentStatus === 'Credit' ? res.sale.totalTzs : 0,
          dueDate: dueDateIso,
        };
        setReceiptData(buildReceiptFromSale(created, false));
        setReceiptOpen(true);
      }
    } catch (err) {
      setFormError(err instanceof Error ? formatServerMessage(err.message) : t.sales.saveError);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.deleteSale(deleteTarget.id);
      setDeleteTarget(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? formatServerMessage(err.message) : t.sales.deleteError);
    } finally {
      setDeleting(false);
    }
  };

  const cartTotal = useMemo(
    () => cartItems.reduce((acc, item) => acc + item.quantity * item.unitPriceTzs, 0),
    [cartItems],
  );
  const lineTotal =
    cartItems.length > 0
      ? cartTotal
      : (Number(quantity) || 0) * (Number(unitPriceTzs) || 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#0B1F3A]">
            {t.sales.title}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {tr(t.sales.summary, {
              count: filtered.length,
              unit: filtered.length === 1 ? t.common.saleSingular : t.common.salePlural,
            })}
            <span className="font-mono font-semibold text-[#0B1F3A] tabular-nums">
              {formatTZS(totalRevenue)}
            </span>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setScannerOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-semibold text-[#0B1F3A] transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <ScanLine className="h-4 w-4 text-[#047857]" />
            {t.barcode.scanBarcodeBtn}
          </button>
          <button
            type="button"
            onClick={() => openModal(false)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#047857] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#065f46] whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" />
            {t.sales.recordSale}
          </button>
        </div>
      </div>

      {error && (
        <AlertBanner type="error" message={error} onDismiss={() => setError(null)} />
      )}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative max-w-sm flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t.sales.searchPlaceholder}
            className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-[#0B1F3A] focus:border-[#047857] focus:outline-none focus:ring-2 focus:ring-[#047857]/20"
          />
        </div>
        <div className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-100 p-1">
          {(['all', 'Paid', 'Credit'] as const).map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => setStatusFilter(status)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                statusFilter === status
                  ? 'bg-white text-[#0B1F3A] shadow-sm'
                  : 'text-slate-600 hover:text-[#0B1F3A]'
              }`}
            >
              {status === 'all' ? t.sales.filterAll : formatPaymentStatus(status)}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <TableSkeleton rows={5} />
      ) : sales.length === 0 ? (
        <EmptyState
          icon={<Receipt className="h-5 w-5" />}
          title={t.sales.emptyTitle}
          description={t.sales.emptyDesc}
          actionLabel={t.sales.emptyAction}
          onAction={() => openModal(false)}
        />
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white px-6 py-10 text-center text-sm text-slate-600">
          {t.sales.noMatches}
        </div>
      ) : (
        <>
          {/* Mobile sales cards with always-visible WhatsApp & Print buttons */}
          <div className="space-y-3 md:hidden">
            {filtered.map((s) => (
              <div
                key={s.id}
                className="rounded-xl border border-slate-200 bg-white p-4 space-y-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-semibold text-[#0B1F3A]">{s.itemName}</p>
                    <p className="text-xs text-slate-500">
                      {formatDate(s.soldAt)} · {s.customerName || t.sales.walkIn}
                    </p>
                    <p className="mt-1 text-xs text-slate-600">
                      {s.quantity} × {formatTZS(s.unitPriceTzs)} ·{' '}
                      {formatPaymentMethod(s.paymentMethod)} ·{' '}
                      <span
                        className={
                          s.paymentStatus === 'Credit'
                            ? 'font-medium text-amber-800'
                            : 'font-medium text-[#047857]'
                        }
                      >
                        {formatPaymentStatus(s.paymentStatus)}
                      </span>
                    </p>
                  </div>
                  <p className="font-mono text-sm font-bold text-[#0B1F3A] tabular-nums whitespace-nowrap shrink-0">
                    {formatTZS(s.totalTzs)}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-2.5">
                  <button
                    type="button"
                    onClick={() => openSaleWhatsApp(s)}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#128C7E] px-3 py-2 text-xs font-semibold text-white hover:bg-[#0e7065] whitespace-nowrap"
                  >
                    <WhatsAppIcon className="h-3.5 w-3.5 shrink-0" />
                    {t.whatsapp.shareReceiptBtn}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setReceiptData(buildReceiptFromSale(s, true));
                      setReceiptOpen(true);
                    }}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-[#0B1F3A] hover:bg-slate-50 whitespace-nowrap"
                  >
                    <Printer className="h-3.5 w-3.5 shrink-0" />
                    {t.receipt.printReceiptBtn}
                  </button>
                  {!isCashier && (
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(s)}
                      className="inline-flex items-center justify-center rounded-lg border border-red-200 bg-red-50 p-2 text-red-700 hover:bg-red-100"
                      aria-label={tr(t.sales.deleteSaleLabel, { name: s.itemName })}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          {/* Desktop / tablet table */}
          <div className="hidden overflow-x-auto rounded-xl border border-slate-200 bg-white md:block">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                  <th className="px-4 py-3">{t.common.date}</th>
                  <th className="px-4 py-3">{t.sales.colItem}</th>
                  <th className="px-4 py-3">{t.sales.colCustomer}</th>
                  <th className="px-4 py-3">{t.common.payment}</th>
                  <th className="px-4 py-3 text-right">{t.sales.colQty}</th>
                  <th className="px-4 py-3 text-right">{t.common.totalTzs}</th>
                  <th className="px-4 py-3 text-right">{t.common.action}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 text-xs text-slate-500 whitespace-nowrap tabular-nums">
                      {formatDate(s.soldAt)}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-[#0B1F3A]">{s.itemName}</p>
                      <p className="text-xs text-slate-500 font-mono tabular-nums">
                        {tr(t.common.eachUnit, { amount: formatTZS(s.unitPriceTzs) })}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {s.customerName || t.sales.walkIn}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600 whitespace-nowrap">
                      {formatPaymentMethod(s.paymentMethod)} ·{' '}
                      <span
                        className={
                          s.paymentStatus === 'Credit'
                            ? 'font-medium text-amber-800'
                            : 'font-medium text-[#047857]'
                        }
                      >
                        {formatPaymentStatus(s.paymentStatus)}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-slate-700 tabular-nums">
                      {s.quantity}
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-semibold text-[#0B1F3A] tabular-nums whitespace-nowrap">
                      {formatTZS(s.totalTzs)}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openSaleWhatsApp(s)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#128C7E] px-2.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#0e7065]"
                          title={t.whatsapp.shareReceiptTitle}
                          aria-label={t.whatsapp.shareReceiptBtn}
                        >
                          <WhatsAppIcon className="h-3.5 w-3.5 shrink-0" />
                          <span>{t.whatsapp.shareReceiptBtn}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setReceiptData(buildReceiptFromSale(s, true));
                            setReceiptOpen(true);
                          }}
                          className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 transition-colors hover:bg-slate-100 hover:text-[#0B1F3A]"
                          title={t.receipt.printReceiptBtn}
                          aria-label={tr(t.receipt.reprintReceiptLabel, {
                            id: formatReceiptNumber(s.id, s.soldAt),
                          })}
                        >
                          <Printer className="h-4 w-4" />
                        </button>
                        {!isCashier && (
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(s)}
                            className="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-red-50 hover:text-red-700"
                            aria-label={tr(t.sales.deleteSaleLabel, { name: s.itemName })}
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      <Modal
        open={modalOpen}
        title={t.sales.modalTitle}
        subtitle={t.sales.modalSubtitle}
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={handleSave} className="space-y-4">
          {formError && <AlertBanner type="error" message={formError} />}

          {/* Quick Barcode Scanner Bar */}
          <div className="flex flex-col gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-slate-600">{t.barcode.scanToAddHint}</p>
            <button
              type="button"
              disabled={lookingUpBarcode}
              onClick={() => setScannerOpen(true)}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#0B1F3A] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#132C50] disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              <ScanLine className="h-3.5 w-3.5 text-emerald-400" />
              {lookingUpBarcode ? t.barcode.lookingUp : t.barcode.scanBarcodeBtn}
            </button>
          </div>

          {scanFeedback && (
            <AlertBanner
              type={scanFeedback.type}
              message={scanFeedback.message}
              onDismiss={() => setScanFeedback(null)}
            />
          )}

          {cartItems.length > 0 ? (
            <div className="space-y-2 rounded-lg border border-emerald-200 bg-emerald-50/40 p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#0B1F3A]">
                  {tr(t.barcode.cartTitle, {
                    count: cartItems.reduce((acc, i) => acc + i.quantity, 0),
                  })}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setCartItems([]);
                    setScanFeedback(null);
                  }}
                  className="text-xs font-medium text-slate-600 hover:text-red-700"
                >
                  {t.barcode.clearCartBtn}
                </button>
              </div>
              <ul className="divide-y divide-emerald-100 rounded-md border border-emerald-100 bg-white">
                {cartItems.map((item) => (
                  <li
                    key={item.productId}
                    className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold text-[#0B1F3A]">{item.itemName}</p>
                      <p className="font-mono text-[11px] text-slate-500 tabular-nums">
                        {formatTZS(item.unitPriceTzs)} ·{' '}
                        {tr(t.barcode.cartStockAvailable, {
                          qty: item.stockQty,
                          unit: formatUnit(item.unit),
                        })}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="inline-flex items-center rounded-md border border-slate-200">
                        <button
                          type="button"
                          onClick={() => updateCartItemQty(item.productId, -1)}
                          className="p-1 text-slate-600 hover:bg-slate-100"
                          aria-label="-"
                        >
                          <Minus className="h-3 w-3" />
                        </button>
                        <span className="min-w-[1.75rem] text-center font-mono font-semibold tabular-nums">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => updateCartItemQty(item.productId, 1)}
                          className="p-1 text-slate-600 hover:bg-slate-100"
                          aria-label="+"
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                      </div>
                      <span className="min-w-[5rem] text-right font-mono font-semibold text-[#0B1F3A] tabular-nums">
                        {formatTZS(item.quantity * item.unitPriceTzs)}
                      </span>
                      <button
                        type="button"
                        onClick={() => removeCartItem(item.productId)}
                        className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-700"
                        aria-label={t.barcode.cartRemoveItem}
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <>
              <div>
                <label htmlFor="sale-product" className={labelClass}>
                  {t.sales.fieldProduct}{' '}
                  <span className="font-normal text-slate-500">{t.common.optional}</span>
                </label>
                <select
                  id="sale-product"
                  value={selectedProductId}
                  onChange={(e) => handleProductPick(e.target.value)}
                  className={inputClass}
                >
                  <option value="">{t.sales.customItemOption}</option>
                  {products.map((p) => (
                    <option key={p.id} value={String(p.id)}>
                      {tr(t.sales.productOptionFormat, {
                        name: p.name,
                        qty: p.stockQty,
                        unit: formatUnit(p.unit),
                        price: formatTZS(p.sellingPriceTzs),
                      })}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="sale-item" className={labelClass}>
                  {t.sales.fieldItem}
                </label>
                <input
                  id="sale-item"
                  type="text"
                  required
                  value={itemName}
                  onChange={(e) => setItemName(e.target.value)}
                  placeholder={t.sales.fieldItemPlaceholder}
                  className={inputClass}
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="sale-qty" className={labelClass}>
                    {t.sales.fieldQty}
                  </label>
                  <input
                    id="sale-qty"
                    type="number"
                    min={1}
                    required
                    value={quantity}
                    onChange={(e) => setQuantity(e.target.value)}
                    className={`${inputClass} font-mono tabular-nums`}
                  />
                </div>
                <div>
                  <label htmlFor="sale-price" className={labelClass}>
                    {t.sales.fieldUnitPrice}
                  </label>
                  <input
                    id="sale-price"
                    type="number"
                    min={1}
                    required
                    value={unitPriceTzs}
                    onChange={(e) => setUnitPriceTzs(e.target.value)}
                    className={`${inputClass} font-mono tabular-nums`}
                  />
                </div>
              </div>
            </>
          )}

          <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 flex items-center justify-between">
            <span className="text-sm font-medium text-slate-600">{t.sales.totalAmount}</span>
            <span className="font-mono text-lg font-bold text-[#0B1F3A] tabular-nums">
              {formatTZS(lineTotal)}
            </span>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="sale-method" className={labelClass}>
                {t.common.paymentMethod}
              </label>
              <select
                id="sale-method"
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
                className={inputClass}
              >
                {PAYMENT_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {formatPaymentMethod(m)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="sale-status" className={labelClass}>
                {t.sales.fieldStatus}
              </label>
              <select
                id="sale-status"
                value={paymentStatus}
                onChange={(e) => setPaymentStatus(e.target.value as 'Paid' | 'Credit')}
                className={inputClass}
              >
                <option value="Paid">{t.sales.statusPaidOption}</option>
                <option value="Credit">{t.sales.statusCreditOption}</option>
              </select>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="sale-customer" className={labelClass}>
                {t.sales.fieldCustomer}{' '}
                {paymentStatus === 'Credit' ? t.common.required : t.common.optional}
              </label>
              <select
                id="sale-customer"
                value={selectedCustomerId}
                onChange={(e) => setSelectedCustomerId(e.target.value)}
                required={paymentStatus === 'Credit'}
                className={inputClass}
              >
                <option value="">{t.sales.walkIn}</option>
                {customers.map((c) => (
                  <option key={c.id} value={String(c.id)}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="sale-date" className={labelClass}>
                {t.sales.fieldDate}
              </label>
              <input
                id="sale-date"
                type="date"
                value={soldDate}
                onChange={(e) => setSoldDate(e.target.value)}
                className={inputClass}
              />
            </div>
          </div>

          {paymentStatus === 'Credit' && (
            <div>
              <label htmlFor="sale-due-date" className={labelClass}>
                {t.sales.fieldDueDate}{' '}
                <span className="font-normal text-slate-500">{t.common.optional}</span>
              </label>
              <input
                id="sale-due-date"
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className={inputClass}
              />
            </div>
          )}

          <div>
            <label htmlFor="sale-notes" className={labelClass}>
              {t.common.notes}{' '}
              <span className="font-normal text-slate-500">{t.common.optional}</span>
            </label>
            <input
              id="sale-notes"
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={t.sales.fieldNotesPlaceholder}
              className={inputClass}
            />
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              {t.common.cancel}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-[#047857] px-5 py-2 text-sm font-semibold text-white hover:bg-[#065f46] disabled:opacity-60"
            >
              {saving ? t.common.recording : t.sales.submitSave}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title={t.sales.deleteTitle}
        message={tr(t.sales.deleteMessage, {
          name: deleteTarget?.itemName ?? '',
          amount: formatTZS(deleteTarget?.totalTzs ?? 0),
        })}
        busy={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void handleDelete()}
      />

      <BarcodeScannerModal
        open={scannerOpen}
        onDetected={(code) => void handleBarcodeDetected(code)}
        onClose={() => setScannerOpen(false)}
      />

      <ReceiptModal
        open={receiptOpen}
        receipt={receiptData}
        onClose={() => setReceiptOpen(false)}
      />

      <WhatsAppShareModal
        open={Boolean(waShare)}
        title={t.whatsapp.shareReceiptTitle}
        initialPhone={waShare?.phone ?? null}
        initialMessage={waShare?.message ?? ''}
        onClose={() => setWaShare(null)}
      />
    </div>
  );
}

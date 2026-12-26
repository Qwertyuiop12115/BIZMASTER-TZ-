import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Banknote,
  Download,
  FileText,
  HandCoins,
  History,
  Plus,
  Printer,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import {
  api,
  notifyNotificationsChanged,
  type BusinessRecord,
  type CustomerDebtStatement,
  type CustomerRecord,
  type DebtPaymentRecord,
  type DebtRecord,
  type DebtsSummary,
  type DebtStatus,
  type ProductRecord,
  type UnlinkedCreditSale,
} from '../lib/api';
import { formatTZS, PAYMENT_METHODS } from '../shared/plans';
import { buildDebtWhatsAppMessage } from '../shared/whatsapp';
import { useI18n } from '../lib/i18nContext';
import { WhatsAppIcon } from './WhatsAppIcon';
import { WhatsAppShareModal } from './WhatsAppShareModal';
import {
  AlertBanner,
  EmptyState,
  inputClass,
  labelClass,
  Modal,
  TableSkeleton,
} from './UiPrimitives';

function escapeCsvCell(value: unknown): string {
  const str = String(value ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function downloadCsv(filename: string, rows: unknown[][]) {
  const content = rows.map((row) => row.map(escapeCsvCell).join(',')).join('\r\n');
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function generateIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `debt-pay-${crypto.randomUUID()}`;
  }
  return `debt-pay-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function statusBadgeClass(status: DebtStatus): string {
  switch (status) {
    case 'Paid':
      return 'bg-emerald-50 text-[#047857] border-emerald-200';
    case 'Partially Paid':
      return 'bg-blue-50 text-blue-700 border-blue-200';
    case 'Overdue':
      return 'bg-red-50 text-red-700 border-red-200';
    default:
      return 'bg-amber-50 text-amber-800 border-amber-200';
  }
}

const EMPTY_SUMMARY: DebtsSummary = {
  totalOriginalTzs: 0,
  totalPaidTzs: 0,
  totalOutstandingTzs: 0,
  pendingCount: 0,
  partiallyPaidCount: 0,
  paidCount: 0,
  overdueCount: 0,
};

interface DebtsViewProps {
  business: BusinessRecord;
}

export function DebtsView({ business }: DebtsViewProps) {
  const {
    t,
    tr,
    language,
    formatDate,
    formatDebtStatus,
    formatPaymentMethod,
    formatUnit,
    formatServerMessage,
  } = useI18n();

  const [tab, setTab] = useState<'debts' | 'history'>('debts');
  const [debts, setDebts] = useState<DebtRecord[]>([]);
  const [summary, setSummary] = useState<DebtsSummary>(EMPTY_SUMMARY);
  const [unlinkedSales, setUnlinkedSales] = useState<UnlinkedCreditSale[]>([]);
  const [payments, setPayments] = useState<DebtPaymentRecord[]>([]);
  const [customers, setCustomers] = useState<CustomerRecord[]>([]);
  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Filters
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | DebtStatus>('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  // Record Debt modal (new credit sale or link existing credit sale)
  const [recordOpen, setRecordOpen] = useState(false);
  const [recordMode, setRecordMode] = useState<'new' | 'link'>('new');
  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [selectedProductId, setSelectedProductId] = useState('');
  const [itemName, setItemName] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [unitPriceTzs, setUnitPriceTzs] = useState('');
  const [saleMethod, setSaleMethod] = useState<string>(PAYMENT_METHODS[0]);
  const [debtDate, setDebtDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [dueDate, setDueDate] = useState('');
  const [debtNotes, setDebtNotes] = useState('');
  const [selectedSaleId, setSelectedSaleId] = useState('');
  const [savingDebt, setSavingDebt] = useState(false);
  const [debtFormError, setDebtFormError] = useState<string | null>(null);

  // Payment modal
  const [payTarget, setPayTarget] = useState<DebtRecord | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState<string>(PAYMENT_METHODS[0]);
  const [payRef, setPayRef] = useState('');
  const [payDate, setPayDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [payNotes, setPayNotes] = useState('');
  const [payIdemKey, setPayIdemKey] = useState('');
  const [paying, setPaying] = useState(false);
  const [payFormError, setPayFormError] = useState<string | null>(null);

  // Debt-specific Payment History modal
  const [historyTarget, setHistoryTarget] = useState<DebtRecord | null>(null);
  const [historyItems, setHistoryItems] = useState<DebtPaymentRecord[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  // Customer Statement modal
  const [statementOpen, setStatementOpen] = useState(false);
  const [statementLoading, setStatementLoading] = useState(false);
  const [statement, setStatement] = useState<CustomerDebtStatement | null>(null);
  const [statementError, setStatementError] = useState<string | null>(null);

  // WhatsApp share state
  const [waShare, setWaShare] = useState<{ phone: string | null; message: string } | null>(
    null,
  );

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [debtsRes, payRes, custRes, prodRes] = await Promise.all([
        api.getDebts(),
        api.getDebtPayments(),
        api.getCustomers(),
        api.getProducts(),
      ]);
      setDebts(debtsRes.debts);
      setSummary(debtsRes.summary);
      setUnlinkedSales(debtsRes.unlinkedCreditSales);
      setPayments(payRes.payments);
      setCustomers(custRes.customers);
      setProducts(prodRes.products);
    } catch (err) {
      setError(err instanceof Error ? formatServerMessage(err.message) : t.debts.loadError);
    } finally {
      setLoading(false);
    }
  }, [formatServerMessage, t.debts.loadError]);

  useEffect(() => {
    void load();
  }, [load]);

  const formatDebtDescription = useCallback(
    (desc: string) => (desc === 'Opening balance' ? t.debts.openingBalance : desc),
    [t.debts.openingBalance],
  );

  const filteredDebts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return debts.filter((d) => {
      if (statusFilter !== 'all' && d.status !== statusFilter) return false;
      const day = d.debtDate.slice(0, 10);
      if (fromDate && day < fromDate) return false;
      if (toDate && day > toDate) return false;
      if (!q) return true;
      return (
        d.customerName.toLowerCase().includes(q) ||
        d.customerPhone.toLowerCase().includes(q) ||
        d.description.toLowerCase().includes(q) ||
        (d.saleItemName ?? '').toLowerCase().includes(q) ||
        formatDebtStatus(d.status).toLowerCase().includes(q)
      );
    });
  }, [debts, search, statusFilter, fromDate, toDate, formatDebtStatus]);

  const filteredPayments = useMemo(() => {
    const q = search.trim().toLowerCase();
    return payments.filter((p) => {
      const day = p.paidAt.slice(0, 10);
      if (fromDate && day < fromDate) return false;
      if (toDate && day > toDate) return false;
      if (!q) return true;
      return (
        p.customerName.toLowerCase().includes(q) ||
        p.debtDescription.toLowerCase().includes(q) ||
        p.reference.toLowerCase().includes(q) ||
        formatPaymentMethod(p.paymentMethod).toLowerCase().includes(q)
      );
    });
  }, [payments, search, fromDate, toDate, formatPaymentMethod]);

  const hasFilters = Boolean(search || statusFilter !== 'all' || fromDate || toDate);

  const clearFilters = () => {
    setSearch('');
    setStatusFilter('all');
    setFromDate('');
    setToDate('');
  };

  const openRecordModal = () => {
    setRecordMode('new');
    setSelectedCustomerId('');
    setSelectedProductId('');
    setItemName('');
    setQuantity('1');
    setUnitPriceTzs('');
    setSaleMethod(PAYMENT_METHODS[0]);
    setDebtDate(new Date().toISOString().slice(0, 10));
    setDueDate('');
    setDebtNotes('');
    setSelectedSaleId(unlinkedSales[0] ? String(unlinkedSales[0].id) : '');
    setDebtFormError(null);
    setRecordOpen(true);
  };

  const handleProductPick = (value: string) => {
    setSelectedProductId(value);
    const found = products.find((p) => String(p.id) === value);
    if (found) {
      setItemName(found.name);
      setUnitPriceTzs(String(found.sellingPriceTzs));
    }
  };

  const handleSaveDebt = async (e: FormEvent) => {
    e.preventDefault();
    setDebtFormError(null);
    setSavingDebt(true);
    try {
      if (recordMode === 'new') {
        if (!selectedCustomerId) {
          setDebtFormError(t.debts.errCustomerRequired);
          setSavingDebt(false);
          return;
        }
        await api.createSale({
          productId: selectedProductId ? Number(selectedProductId) : null,
          customerId: Number(selectedCustomerId),
          itemName: itemName.trim(),
          quantity: Number(quantity),
          unitPriceTzs: Number(unitPriceTzs),
          paymentMethod: saleMethod,
          paymentStatus: 'Credit',
          notes: debtNotes.trim(),
          soldAt: `${debtDate}T12:00:00Z`,
          dueDate: dueDate ? `${dueDate}T23:59:59Z` : null,
        });
      } else {
        if (!selectedSaleId) {
          setDebtFormError(t.debts.errSelectSale);
          setSavingDebt(false);
          return;
        }
        await api.linkDebtFromSale({
          saleId: Number(selectedSaleId),
          dueDate: dueDate ? `${dueDate}T23:59:59Z` : null,
          notes: debtNotes.trim(),
        });
      }
      setRecordOpen(false);
      setSuccess(t.debts.msgDebtRecorded);
      await load();
      notifyNotificationsChanged();
    } catch (err) {
      setDebtFormError(
        err instanceof Error ? formatServerMessage(err.message) : t.debts.saveError,
      );
    } finally {
      setSavingDebt(false);
    }
  };

  const openPayModal = (debt: DebtRecord) => {
    setPayTarget(debt);
    setPayAmount(String(debt.balanceTzs));
    setPayMethod(PAYMENT_METHODS[0]);
    setPayRef('');
    setPayDate(new Date().toISOString().slice(0, 10));
    setPayNotes('');
    setPayIdemKey(generateIdempotencyKey());
    setPayFormError(null);
  };

  const handleRecordPayment = async (e: FormEvent) => {
    e.preventDefault();
    if (!payTarget) return;
    setPayFormError(null);
    const amount = Number(payAmount);
    if (!Number.isInteger(amount) || amount <= 0) {
      setPayFormError(t.debts.errInvalidAmount);
      return;
    }
    if (amount > payTarget.balanceTzs) {
      setPayFormError(
        tr(t.debts.errOverpayment, { balance: formatTZS(payTarget.balanceTzs) }),
      );
      return;
    }

    setPaying(true);
    try {
      const res = await api.recordDebtPayment(payTarget.id, {
        amountTzs: amount,
        paymentMethod: payMethod,
        reference: payRef.trim(),
        idempotencyKey: payIdemKey || generateIdempotencyKey(),
        notes: payNotes.trim(),
        paidAt: `${payDate}T12:00:00Z`,
      });
      setPayTarget(null);
      if (res.duplicate) {
        setSuccess(t.debts.errDuplicatePayment);
      } else {
        setSuccess(
          tr(t.debts.msgPaymentSaved, {
            amount: formatTZS(amount),
            balance: formatTZS(res.debt?.balanceTzs ?? 0),
          }),
        );
      }
      await load();
      notifyNotificationsChanged();
    } catch (err) {
      setPayFormError(
        err instanceof Error ? formatServerMessage(err.message) : t.debts.payError,
      );
    } finally {
      setPaying(false);
    }
  };

  const openHistoryModal = async (debt: DebtRecord) => {
    setHistoryTarget(debt);
    setHistoryLoading(true);
    setHistoryItems([]);
    try {
      const res = await api.getDebtPayments(debt.id);
      setHistoryItems(res.payments);
    } catch (err) {
      setError(err instanceof Error ? formatServerMessage(err.message) : t.debts.loadError);
    } finally {
      setHistoryLoading(false);
    }
  };

  const openStatementModal = async (customerId: number) => {
    setStatementOpen(true);
    setStatementLoading(true);
    setStatement(null);
    setStatementError(null);
    try {
      const res = await api.getCustomerDebtStatement(customerId);
      setStatement(res.statement);
    } catch (err) {
      setStatementError(
        err instanceof Error ? formatServerMessage(err.message) : t.debts.statementError,
      );
    } finally {
      setStatementLoading(false);
    }
  };

  const handleExportCsv = () => {
    if (tab === 'history') {
      downloadCsv('bizmaster-tz-debt-payments.csv', [
        t.debts.csvPaymentsHeaders,
        ...filteredPayments.map((p) => [
          p.paidAt.slice(0, 10),
          p.customerName,
          formatDebtDescription(p.debtDescription),
          formatPaymentMethod(p.paymentMethod),
          p.reference,
          p.amountTzs,
          p.notes,
        ]),
      ]);
      return;
    }
    downloadCsv('bizmaster-tz-debts-report.csv', [
      t.debts.csvDebtsHeaders,
      ...filteredDebts.map((d) => [
        d.customerName,
        d.customerPhone,
        formatDebtDescription(d.description),
        d.saleId ?? '',
        d.originalAmountTzs,
        d.amountPaidTzs,
        d.balanceTzs,
        d.debtDate.slice(0, 10),
        d.dueDate ? d.dueDate.slice(0, 10) : '',
        formatDebtStatus(d.status),
      ]),
    ]);
  };

  const handleExportStatementCsv = () => {
    if (!statement) return;
    const slug = statement.customer.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    downloadCsv(`bizmaster-tz-statement-${slug || statement.customer.id}.csv`, [
      t.debts.csvStatementHeaders,
      ...statement.debts.map((d) => [
        t.debts.csvSectionDebt,
        d.debtDate.slice(0, 10),
        formatDebtDescription(d.description),
        formatDebtStatus(d.status),
        d.originalAmountTzs,
        d.amountPaidTzs,
        d.balanceTzs,
      ]),
      ...statement.payments.map((p) => [
        t.debts.csvSectionPayment,
        p.paidAt.slice(0, 10),
        `${formatDebtDescription(p.debtDescription)} (${formatPaymentMethod(p.paymentMethod)})`,
        p.reference,
        '',
        p.amountTzs,
        '',
      ]),
    ]);
  };

  const openDebtWhatsApp = (d: DebtRecord) => {
    const message = buildDebtWhatsAppMessage(
      {
        businessName: business.name,
        businessPhone: business.phone,
        customerName: d.customerName,
        description: formatDebtDescription(d.description),
        originalAmountTzs: d.originalAmountTzs,
        amountPaidTzs: d.amountPaidTzs,
        balanceTzs: d.balanceTzs,
        dueDateLabel: d.dueDate ? formatDate(d.dueDate) : t.debts.noDueDate,
        statusLabel: formatDebtStatus(d.status),
      },
      language,
    );
    setWaShare({ phone: d.customerPhone || null, message });
  };

  const openStatementWhatsApp = (stmt: CustomerDebtStatement) => {
    const unpaidDebts = stmt.debts.filter((d) => d.balanceTzs > 0);
    const earliestDue = unpaidDebts
      .map((d) => d.dueDate)
      .filter((v): v is string => Boolean(v))
      .sort()[0];
    const overallStatus: DebtStatus =
      stmt.summary.outstandingBalanceTzs <= 0
        ? 'Paid'
        : stmt.summary.overdueCount > 0
          ? 'Overdue'
          : stmt.summary.totalPaidTzs > 0
            ? 'Partially Paid'
            : 'Pending';
    const message = buildDebtWhatsAppMessage(
      {
        businessName: business.name,
        businessPhone: business.phone,
        customerName: stmt.customer.name,
        itemsCount: stmt.debts.length,
        originalAmountTzs: stmt.summary.totalDebtTzs,
        amountPaidTzs: stmt.summary.totalPaidTzs,
        balanceTzs: stmt.summary.outstandingBalanceTzs,
        dueDateLabel: earliestDue ? formatDate(earliestDue) : t.debts.noDueDate,
        statusLabel: formatDebtStatus(overallStatus),
      },
      language,
    );
    setWaShare({ phone: stmt.customer.phone || null, message });
  };

  const lineTotal = (Number(quantity) || 0) * (Number(unitPriceTzs) || 0);

  return (
    <div className="space-y-6">
      {/* Main view — hidden during print if Statement modal is open */}
      <div className={`space-y-6 ${statementOpen ? 'print:hidden' : ''}`}>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-[#0B1F3A]">
              {t.debts.title}
            </h1>
            <p className="mt-1 text-sm text-slate-600">{t.debts.subtitle}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2 print:hidden">
            <button
              type="button"
              onClick={() => void load()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-[#0B1F3A] hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <RefreshCw className="h-4 w-4" />
              {t.common.refresh}
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={
                tab === 'debts' ? filteredDebts.length === 0 : filteredPayments.length === 0
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-[#0B1F3A] hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <Download className="h-4 w-4" />
              {t.debts.exportCsv}
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-[#0B1F3A] hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <Printer className="h-4 w-4" />
              {t.debts.printReport}
            </button>
            <button
              type="button"
              onClick={openRecordModal}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#047857] px-4 py-2 text-sm font-semibold text-white hover:bg-[#065f46] whitespace-nowrap shrink-0"
            >
              <Plus className="h-4 w-4" />
              {t.debts.recordDebt}
            </button>
          </div>
        </div>

        <p className="hidden text-xs text-slate-500 print:block">
          {tr(t.debts.printGeneratedNote, { date: formatDate(new Date().toISOString()) })}
        </p>

        {error && (
          <AlertBanner type="error" message={error} onDismiss={() => setError(null)} />
        )}
        {success && (
          <AlertBanner
            type="success"
            message={success}
            onDismiss={() => setSuccess(null)}
          />
        )}

        {/* KPI Cards */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <p className="text-xs font-medium text-slate-500">{t.debts.kpiTotalDebts}</p>
            <p className="mt-2 font-mono text-xl font-semibold text-[#0B1F3A] tabular-nums">
              {formatTZS(summary.totalOriginalTzs)}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {tr(t.debts.kpiRecordsMeta, { count: debts.length })}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <p className="text-xs font-medium text-slate-500">{t.debts.kpiTotalPaid}</p>
            <p className="mt-2 font-mono text-xl font-semibold text-[#047857] tabular-nums">
              {formatTZS(summary.totalPaidTzs)}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {tr(t.debts.kpiRecordsMeta, { count: payments.length })}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <p className="text-xs font-medium text-slate-500">{t.debts.kpiOutstanding}</p>
            <p className="mt-2 font-mono text-xl font-semibold text-amber-800 tabular-nums">
              {formatTZS(summary.totalOutstandingTzs)}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {tr(t.debts.kpiPendingMeta, {
                pending: summary.pendingCount,
                partial: summary.partiallyPaidCount,
              })}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <p className="text-xs font-medium text-slate-500">{t.debts.kpiOverdue}</p>
            <p
              className={`mt-2 font-mono text-xl font-semibold tabular-nums ${
                summary.overdueCount > 0 ? 'text-red-700' : 'text-[#0B1F3A]'
              }`}
            >
              {summary.overdueCount}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {formatDebtStatus('Overdue')}
            </p>
          </div>
        </div>

        {/* Tabs + Filters */}
        <div className="space-y-3 print:hidden">
          <div className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setTab('debts')}
              className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                tab === 'debts'
                  ? 'bg-white text-[#0B1F3A] shadow-sm'
                  : 'text-slate-600 hover:text-[#0B1F3A]'
              }`}
            >
              {t.debts.tabDebts} ({debts.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('history')}
              className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                tab === 'history'
                  ? 'bg-white text-[#0B1F3A] shadow-sm'
                  : 'text-slate-600 hover:text-[#0B1F3A]'
              }`}
            >
              {t.debts.tabHistory} ({payments.length})
            </button>
          </div>

          <div className="grid gap-3 md:grid-cols-12">
            <div className="relative md:col-span-4">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t.debts.searchPlaceholder}
                className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-[#0B1F3A] focus:border-[#047857] focus:outline-none focus:ring-2 focus:ring-[#047857]/20"
              />
            </div>
            {tab === 'debts' && (
              <div className="md:col-span-3">
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as 'all' | DebtStatus)}
                  aria-label={t.common.status}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#0B1F3A] focus:border-[#047857] focus:outline-none focus:ring-2 focus:ring-[#047857]/20"
                >
                  <option value="all">{t.debts.filterAllStatuses}</option>
                  <option value="Pending">{formatDebtStatus('Pending')}</option>
                  <option value="Partially Paid">{formatDebtStatus('Partially Paid')}</option>
                  <option value="Overdue">{formatDebtStatus('Overdue')}</option>
                  <option value="Paid">{formatDebtStatus('Paid')}</option>
                </select>
              </div>
            )}
            <div className={tab === 'debts' ? 'md:col-span-2' : 'md:col-span-3'}>
              <input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                aria-label={t.debts.filterFrom}
                title={t.debts.filterFrom}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#0B1F3A] focus:border-[#047857] focus:outline-none focus:ring-2 focus:ring-[#047857]/20"
              />
            </div>
            <div className={tab === 'debts' ? 'md:col-span-2' : 'md:col-span-3'}>
              <input
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                aria-label={t.debts.filterTo}
                title={t.debts.filterTo}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#0B1F3A] focus:border-[#047857] focus:outline-none focus:ring-2 focus:ring-[#047857]/20"
              />
            </div>
            {hasFilters && (
              <div className={tab === 'debts' ? 'md:col-span-1 flex items-center' : 'md:col-span-2 flex items-center'}>
                <button
                  type="button"
                  onClick={clearFilters}
                  className="inline-flex w-full items-center justify-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50"
                >
                  <X className="h-3.5 w-3.5" />
                  <span className="truncate">{t.debts.clearFilters}</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Content */}
        {loading ? (
          <TableSkeleton rows={5} />
        ) : tab === 'debts' ? (
          debts.length === 0 ? (
            <EmptyState
              icon={<HandCoins className="h-5 w-5" />}
              title={t.debts.emptyTitle}
              description={t.debts.emptyDesc}
              actionLabel={t.debts.emptyAction}
              onAction={openRecordModal}
            />
          ) : filteredDebts.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white px-6 py-10 text-center text-sm text-slate-600">
              {t.debts.noMatches}
            </div>
          ) : (
            <>
              {/* Mobile debt cards with always-visible Share via WhatsApp button */}
              <div className="space-y-3 lg:hidden print:hidden">
                {filteredDebts.map((d) => (
                  <div
                    key={d.id}
                    className="rounded-xl border border-slate-200 bg-white p-4 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-semibold text-[#0B1F3A]">{d.customerName}</p>
                        <p className="text-xs text-slate-500">
                          {d.customerPhone || t.common.noData}
                        </p>
                        <p className="mt-1 text-xs font-medium text-slate-700">
                          {formatDebtDescription(d.description)}
                        </p>
                      </div>
                      <span
                        className={`inline-flex shrink-0 rounded-md border px-2 py-0.5 text-[11px] font-semibold ${statusBadgeClass(d.status)}`}
                      >
                        {formatDebtStatus(d.status)}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-2 rounded-lg bg-slate-50 p-2.5 text-xs">
                      <div>
                        <p className="text-[10px] text-slate-500">{t.debts.colOriginal}</p>
                        <p className="font-mono font-medium text-[#0B1F3A] tabular-nums">
                          {formatTZS(d.originalAmountTzs)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] text-slate-500">{t.debts.colPaid}</p>
                        <p className="font-mono font-medium text-[#047857] tabular-nums">
                          {formatTZS(d.amountPaidTzs)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] text-slate-500">{t.debts.colBalance}</p>
                        <p
                          className={`font-mono font-semibold tabular-nums ${
                            d.balanceTzs > 0 ? 'text-amber-800' : 'text-slate-500'
                          }`}
                        >
                          {formatTZS(d.balanceTzs)}
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-2.5">
                      <button
                        type="button"
                        onClick={() => openDebtWhatsApp(d)}
                        className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#128C7E] px-3 py-2 text-xs font-semibold text-white hover:bg-[#0e7065] whitespace-nowrap"
                      >
                        <WhatsAppIcon className="h-3.5 w-3.5 shrink-0" />
                        {t.whatsapp.shareDebtBtn}
                      </button>
                      {d.balanceTzs > 0 && (
                        <button
                          type="button"
                          onClick={() => openPayModal(d)}
                          className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-[#047857] hover:bg-emerald-100"
                        >
                          <Banknote className="h-3.5 w-3.5" />
                          {t.debts.payBtn}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void openHistoryModal(d)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        title={t.debts.historyBtn}
                      >
                        <History className="h-3.5 w-3.5" />
                        {t.debts.historyBtn}
                      </button>
                      <button
                        type="button"
                        onClick={() => void openStatementModal(d.customerId)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-[#0B1F3A] hover:bg-slate-50"
                        title={t.debts.statementBtn}
                      >
                        <FileText className="h-3.5 w-3.5" />
                        {t.debts.statementBtn}
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop table (always used for printing too) */}
              <div className="hidden overflow-x-auto rounded-xl border border-slate-200 bg-white lg:block print:block">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                      <th className="px-3.5 py-3">{t.debts.colCustomer}</th>
                      <th className="px-3.5 py-3">{t.debts.colSaleItem}</th>
                      <th className="px-3.5 py-3 text-right">{t.debts.colOriginal}</th>
                      <th className="px-3.5 py-3 text-right">{t.debts.colPaid}</th>
                      <th className="px-3.5 py-3 text-right">{t.debts.colBalance}</th>
                      <th className="px-3.5 py-3">{t.debts.colDebtDate}</th>
                      <th className="px-3.5 py-3">{t.debts.colDueDate}</th>
                      <th className="px-3.5 py-3">{t.common.status}</th>
                      <th className="px-3.5 py-3 text-right print:hidden">{t.common.actions}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredDebts.map((d) => (
                      <tr key={d.id} className="hover:bg-slate-50/70">
                        <td className="px-3.5 py-3.5">
                          <p className="font-medium text-[#0B1F3A]">{d.customerName}</p>
                          <p className="text-xs text-slate-500 whitespace-nowrap">
                            {d.customerPhone || t.common.noData}
                          </p>
                        </td>
                        <td className="px-3.5 py-3.5">
                          <p className="font-medium text-slate-800">
                            {formatDebtDescription(d.description)}
                          </p>
                          {d.saleId && (
                            <p className="text-xs text-slate-500">
                              {tr(t.debts.linkedSaleRef, { id: d.saleId })}
                            </p>
                          )}
                        </td>
                        <td className="px-3.5 py-3.5 text-right font-mono text-slate-700 tabular-nums whitespace-nowrap">
                          {formatTZS(d.originalAmountTzs)}
                        </td>
                        <td className="px-3.5 py-3.5 text-right font-mono text-[#047857] tabular-nums whitespace-nowrap">
                          {formatTZS(d.amountPaidTzs)}
                        </td>
                        <td
                          className={`px-3.5 py-3.5 text-right font-mono font-semibold tabular-nums whitespace-nowrap ${
                            d.balanceTzs > 0 ? 'text-amber-800' : 'text-slate-500'
                          }`}
                        >
                          {formatTZS(d.balanceTzs)}
                        </td>
                        <td className="px-3.5 py-3.5 text-xs text-slate-600 whitespace-nowrap tabular-nums">
                          {formatDate(d.debtDate)}
                        </td>
                        <td className="px-3.5 py-3.5 text-xs text-slate-600 whitespace-nowrap tabular-nums">
                          {d.dueDate ? formatDate(d.dueDate) : t.debts.noDueDate}
                        </td>
                        <td className="px-3.5 py-3.5 whitespace-nowrap">
                          <span
                            className={`inline-flex rounded-md border px-2 py-0.5 text-xs font-semibold ${statusBadgeClass(d.status)}`}
                          >
                            {formatDebtStatus(d.status)}
                          </span>
                        </td>
                        <td className="px-3.5 py-3.5 text-right whitespace-nowrap print:hidden">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openDebtWhatsApp(d)}
                              className="inline-flex items-center gap-1 rounded-lg bg-[#128C7E] px-2.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#0e7065]"
                              title={t.whatsapp.shareDebtTitle}
                              aria-label={t.whatsapp.shareDebtBtn}
                            >
                              <WhatsAppIcon className="h-3.5 w-3.5 shrink-0" />
                              <span>{t.whatsapp.shareDebtShortBtn}</span>
                            </button>
                            {d.balanceTzs > 0 && (
                              <button
                                type="button"
                                onClick={() => openPayModal(d)}
                                className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-medium text-[#047857] hover:bg-emerald-100"
                              >
                                <Banknote className="h-3.5 w-3.5" />
                                {t.debts.payBtn}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => void openHistoryModal(d)}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                              title={t.debts.historyBtn}
                            >
                              <History className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void openStatementModal(d.customerId)}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs font-medium text-[#0B1F3A] hover:bg-slate-50"
                              title={t.debts.statementBtn}
                            >
                              <FileText className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )
        ) : payments.length === 0 ? (
          <EmptyState
            icon={<History className="h-5 w-5" />}
            title={t.debts.historyEmptyTitle}
            description={t.debts.historyEmptyDesc}
          />
        ) : filteredPayments.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white px-6 py-10 text-center text-sm text-slate-600">
            {t.debts.noMatches}
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                  <th className="px-4 py-3">{t.debts.colPaidAt}</th>
                  <th className="px-4 py-3">{t.debts.colCustomer}</th>
                  <th className="px-4 py-3">{t.debts.colDebtItem}</th>
                  <th className="px-4 py-3">{t.debts.colMethod}</th>
                  <th className="px-4 py-3">{t.debts.colReference}</th>
                  <th className="px-4 py-3 text-right">{t.debts.colAmountPaid}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredPayments.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3.5 text-xs text-slate-600 whitespace-nowrap tabular-nums">
                      {formatDate(p.paidAt)}
                    </td>
                    <td className="px-4 py-3.5 font-medium text-[#0B1F3A]">
                      {p.customerName}
                    </td>
                    <td className="px-4 py-3.5 text-slate-700">
                      {formatDebtDescription(p.debtDescription)}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-600 whitespace-nowrap">
                      {formatPaymentMethod(p.paymentMethod)}
                    </td>
                    <td className="px-4 py-3.5 text-xs font-mono text-slate-600 whitespace-nowrap">
                      {p.reference || t.common.noData}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono font-semibold text-[#047857] tabular-nums whitespace-nowrap">
                      {formatTZS(p.amountTzs)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Record Debt Modal (New Credit Sale or Link Existing Credit Sale) */}
      <Modal
        open={recordOpen}
        title={t.debts.recordModalTitle}
        subtitle={t.debts.recordModalSubtitle}
        onClose={() => setRecordOpen(false)}
      >
        <form onSubmit={handleSaveDebt} className="space-y-4">
          {debtFormError && <AlertBanner type="error" message={debtFormError} />}

          <div className="grid grid-cols-2 gap-1 rounded-lg border border-slate-200 bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setRecordMode('new')}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                recordMode === 'new'
                  ? 'bg-white text-[#0B1F3A] shadow-sm'
                  : 'text-slate-600 hover:text-[#0B1F3A]'
              }`}
            >
              {t.debts.modeNewSale}
            </button>
            <button
              type="button"
              onClick={() => setRecordMode('link')}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                recordMode === 'link'
                  ? 'bg-white text-[#0B1F3A] shadow-sm'
                  : 'text-slate-600 hover:text-[#0B1F3A]'
              }`}
            >
              {t.debts.modeLinkExisting} ({unlinkedSales.length})
            </button>
          </div>

          {recordMode === 'new' ? (
            <>
              <div>
                <label htmlFor="debt-customer" className={labelClass}>
                  {t.debts.fieldCustomer}
                </label>
                <select
                  id="debt-customer"
                  required
                  value={selectedCustomerId}
                  onChange={(e) => setSelectedCustomerId(e.target.value)}
                  className={inputClass}
                >
                  <option value="">{t.debts.selectCustomer}</option>
                  {customers.map((c) => (
                    <option key={c.id} value={String(c.id)}>
                      {c.name} {c.phone ? `(${c.phone})` : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="debt-product" className={labelClass}>
                  {t.debts.fieldProduct}{' '}
                  <span className="font-normal text-slate-500">{t.common.optional}</span>
                </label>
                <select
                  id="debt-product"
                  value={selectedProductId}
                  onChange={(e) => handleProductPick(e.target.value)}
                  className={inputClass}
                >
                  <option value="">{t.debts.customItemOption}</option>
                  {products.map((p) => (
                    <option key={p.id} value={String(p.id)}>
                      {tr(t.debts.productOptionFormat, {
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
                <label htmlFor="debt-item" className={labelClass}>
                  {t.debts.fieldItem}
                </label>
                <input
                  id="debt-item"
                  type="text"
                  required
                  value={itemName}
                  onChange={(e) => setItemName(e.target.value)}
                  placeholder={t.debts.fieldItemPlaceholder}
                  className={inputClass}
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="debt-qty" className={labelClass}>
                    {t.debts.fieldQty}
                  </label>
                  <input
                    id="debt-qty"
                    type="number"
                    min={1}
                    required
                    value={quantity}
                    onChange={(e) => setQuantity(e.target.value)}
                    className={`${inputClass} font-mono tabular-nums`}
                  />
                </div>
                <div>
                  <label htmlFor="debt-price" className={labelClass}>
                    {t.debts.fieldUnitPrice}
                  </label>
                  <input
                    id="debt-price"
                    type="number"
                    min={1}
                    required
                    value={unitPriceTzs}
                    onChange={(e) => setUnitPriceTzs(e.target.value)}
                    className={`${inputClass} font-mono tabular-nums`}
                  />
                </div>
              </div>

              <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-4 py-3">
                <span className="text-sm font-medium text-slate-600">
                  {t.common.totalTzs}
                </span>
                <span className="font-mono text-lg font-bold text-[#0B1F3A] tabular-nums">
                  {formatTZS(lineTotal)}
                </span>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="debt-date" className={labelClass}>
                    {t.debts.fieldDebtDate}
                  </label>
                  <input
                    id="debt-date"
                    type="date"
                    required
                    value={debtDate}
                    onChange={(e) => setDebtDate(e.target.value)}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label htmlFor="debt-due" className={labelClass}>
                    {t.debts.fieldDueDate}{' '}
                    <span className="font-normal text-slate-500">{t.common.optional}</span>
                  </label>
                  <input
                    id="debt-due"
                    type="date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className={inputClass}
                  />
                </div>
              </div>

              <div>
                <label htmlFor="debt-sale-method" className={labelClass}>
                  {t.common.paymentMethod}
                </label>
                <select
                  id="debt-sale-method"
                  value={saleMethod}
                  onChange={(e) => setSaleMethod(e.target.value)}
                  className={inputClass}
                >
                  {PAYMENT_METHODS.map((m) => (
                    <option key={m} value={m}>
                      {formatPaymentMethod(m)}
                    </option>
                  ))}
                </select>
              </div>
            </>
          ) : (
            <>
              <AlertBanner type="info" message={t.debts.linkSaleNotice} />
              {unlinkedSales.length === 0 ? (
                <p className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600">
                  {t.debts.noUnlinkedSales}
                </p>
              ) : (
                <>
                  <div>
                    <label htmlFor="link-sale" className={labelClass}>
                      {t.debts.selectExistingSale}
                    </label>
                    <select
                      id="link-sale"
                      required
                      value={selectedSaleId}
                      onChange={(e) => setSelectedSaleId(e.target.value)}
                      className={inputClass}
                    >
                      <option value="">{t.debts.chooseSaleOption}</option>
                      {unlinkedSales.map((s) => (
                        <option key={s.id} value={String(s.id)}>
                          #{s.id} · {s.customerName} — {s.itemName} ({formatTZS(s.totalTzs)})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="link-due" className={labelClass}>
                      {t.debts.fieldDueDate}{' '}
                      <span className="font-normal text-slate-500">{t.common.optional}</span>
                    </label>
                    <input
                      id="link-due"
                      type="date"
                      value={dueDate}
                      onChange={(e) => setDueDate(e.target.value)}
                      className={inputClass}
                    />
                  </div>
                </>
              )}
            </>
          )}

          <div>
            <label htmlFor="debt-notes" className={labelClass}>
              {t.common.notes}{' '}
              <span className="font-normal text-slate-500">{t.common.optional}</span>
            </label>
            <input
              id="debt-notes"
              type="text"
              value={debtNotes}
              onChange={(e) => setDebtNotes(e.target.value)}
              placeholder={t.debts.fieldNotesPlaceholder}
              className={inputClass}
            />
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={() => setRecordOpen(false)}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              {t.common.cancel}
            </button>
            <button
              type="submit"
              disabled={savingDebt || (recordMode === 'link' && unlinkedSales.length === 0)}
              className="rounded-lg bg-[#047857] px-5 py-2 text-sm font-semibold text-white hover:bg-[#065f46] disabled:opacity-60"
            >
              {savingDebt ? t.common.saving : t.debts.submitRecordDebt}
            </button>
          </div>
        </form>
      </Modal>

      {/* Record Payment Modal */}
      <Modal
        open={Boolean(payTarget)}
        title={t.debts.payModalTitle}
        subtitle={
          payTarget
            ? tr(t.debts.payModalSubtitle, {
                customer: payTarget.customerName,
                balance: formatTZS(payTarget.balanceTzs),
              })
            : ''
        }
        onClose={() => setPayTarget(null)}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleRecordPayment} className="space-y-4">
          {payFormError && <AlertBanner type="error" message={payFormError} />}
          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <label htmlFor="pay-amount" className="text-sm font-medium text-[#0B1F3A]">
                {t.debts.payAmountLabel}
              </label>
              {payTarget && (
                <button
                  type="button"
                  onClick={() => setPayAmount(String(payTarget.balanceTzs))}
                  className="text-xs font-semibold text-[#047857] hover:underline"
                >
                  {t.debts.payFullBtn}
                </button>
              )}
            </div>
            <input
              id="pay-amount"
              type="number"
              min={1}
              max={payTarget?.balanceTzs ?? undefined}
              required
              value={payAmount}
              onChange={(e) => setPayAmount(e.target.value)}
              className={`${inputClass} font-mono tabular-nums`}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="pay-method" className={labelClass}>
                {t.debts.payMethodLabel}
              </label>
              <select
                id="pay-method"
                value={payMethod}
                onChange={(e) => setPayMethod(e.target.value)}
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
              <label htmlFor="pay-date" className={labelClass}>
                {t.debts.payDateLabel}
              </label>
              <input
                id="pay-date"
                type="date"
                required
                value={payDate}
                onChange={(e) => setPayDate(e.target.value)}
                className={inputClass}
              />
            </div>
          </div>

          <div>
            <label htmlFor="pay-ref" className={labelClass}>
              {t.debts.payRefLabel}{' '}
              <span className="font-normal text-slate-500">{t.common.optional}</span>
            </label>
            <input
              id="pay-ref"
              type="text"
              value={payRef}
              onChange={(e) => setPayRef(e.target.value)}
              placeholder={t.debts.payRefPlaceholder}
              className={inputClass}
            />
          </div>

          <div>
            <label htmlFor="pay-notes" className={labelClass}>
              {t.common.notes}{' '}
              <span className="font-normal text-slate-500">{t.common.optional}</span>
            </label>
            <input
              id="pay-notes"
              type="text"
              value={payNotes}
              onChange={(e) => setPayNotes(e.target.value)}
              placeholder={t.debts.payNotesPlaceholder}
              className={inputClass}
            />
          </div>

          <p className="text-xs text-slate-500">{t.debts.payIdempotencyNote}</p>

          <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={() => setPayTarget(null)}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              {t.common.cancel}
            </button>
            <button
              type="submit"
              disabled={paying}
              className="rounded-lg bg-[#047857] px-5 py-2 text-sm font-semibold text-white hover:bg-[#065f46] disabled:opacity-60"
            >
              {paying ? t.common.recording : t.debts.submitPayment}
            </button>
          </div>
        </form>
      </Modal>

      {/* Debt Payment History Modal */}
      <Modal
        open={Boolean(historyTarget)}
        title={t.debts.historyModalTitle}
        subtitle={
          historyTarget
            ? tr(t.debts.historyModalSubtitle, {
                customer: historyTarget.customerName,
                item: formatDebtDescription(historyTarget.description),
              })
            : ''
        }
        onClose={() => setHistoryTarget(null)}
      >
        {historyLoading ? (
          <TableSkeleton rows={3} />
        ) : historyItems.length === 0 ? (
          <p className="py-6 text-center text-sm text-slate-500">
            {t.debts.historyModalEmpty}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                  <th className="pb-2 pr-3">{t.debts.colPaidAt}</th>
                  <th className="pb-2 pr-3">{t.debts.colMethod}</th>
                  <th className="pb-2 pr-3">{t.debts.colReference}</th>
                  <th className="pb-2 text-right">{t.debts.colAmountPaid}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {historyItems.map((p) => (
                  <tr key={p.id}>
                    <td className="py-2.5 pr-3 text-xs text-slate-600 tabular-nums whitespace-nowrap">
                      {formatDate(p.paidAt)}
                    </td>
                    <td className="py-2.5 pr-3 text-xs text-slate-700 whitespace-nowrap">
                      {formatPaymentMethod(p.paymentMethod)}
                    </td>
                    <td className="py-2.5 pr-3 text-xs font-mono text-slate-600 whitespace-nowrap">
                      {p.reference || t.common.noData}
                    </td>
                    <td className="py-2.5 text-right font-mono font-semibold text-[#047857] tabular-nums whitespace-nowrap">
                      {formatTZS(p.amountTzs)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Modal>

      {/* Customer Debt Statement Modal (printable via window.print()) */}
      {statementOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#061325]/60 p-4 print:static print:block print:bg-white print:p-0"
          role="dialog"
          aria-modal="true"
        >
          <div className="my-auto w-full max-w-3xl overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl print:max-w-none print:rounded-none print:border-0 print:shadow-none">
            <div className="flex flex-col gap-3 border-b border-slate-100 px-5 py-4 sm:flex-row sm:items-start sm:justify-between sm:px-6">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="font-display text-lg font-semibold text-[#0B1F3A]">
                    {t.debts.statementTitle}
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {tr(t.debts.statementSubtitle, {
                      date: formatDate(new Date().toISOString()),
                    })}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setStatementOpen(false)}
                  className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-[#0B1F3A] sm:hidden print:hidden"
                  aria-label={t.common.closeModal}
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-2 print:hidden">
                {statement && (
                  <>
                    <button
                      type="button"
                      onClick={() => openStatementWhatsApp(statement)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#128C7E] px-3 py-2 text-xs font-semibold text-white hover:bg-[#0e7065] whitespace-nowrap"
                    >
                      <WhatsAppIcon className="h-3.5 w-3.5 shrink-0" />
                      {t.whatsapp.shareDebtBtn}
                    </button>
                    <button
                      type="button"
                      onClick={handleExportStatementCsv}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium text-[#0B1F3A] hover:bg-slate-50 whitespace-nowrap"
                    >
                      <Download className="h-3.5 w-3.5" />
                      {t.debts.statementExportCsv}
                    </button>
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#0B1F3A] px-2.5 py-2 text-xs font-medium text-white hover:bg-[#132C50] whitespace-nowrap"
                    >
                      <Printer className="h-3.5 w-3.5" />
                      {t.debts.statementPrint}
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => setStatementOpen(false)}
                  className="hidden rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-[#0B1F3A] sm:inline-flex"
                  aria-label={t.common.closeModal}
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            <div className="max-h-[78vh] space-y-6 overflow-y-auto px-6 py-5 print:max-h-none print:overflow-visible">
              {statementLoading ? (
                <TableSkeleton rows={4} />
              ) : statementError ? (
                <AlertBanner type="error" message={statementError} />
              ) : statement ? (
                <>
                  <div className="flex flex-col justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4 sm:flex-row">
                    <div>
                      <p className="font-display text-base font-bold text-[#0B1F3A]">
                        {statement.customer.name}
                      </p>
                      <p className="text-xs text-slate-600">
                        {statement.customer.phone || t.common.noData}
                        {statement.customer.email ? ` · ${statement.customer.email}` : ''}
                      </p>
                      {statement.customer.address && (
                        <p className="text-xs text-slate-500">
                          {statement.customer.address}
                        </p>
                      )}
                    </div>
                    <div className="grid grid-cols-2 gap-x-6 gap-y-2 text-right sm:grid-cols-4">
                      <div>
                        <p className="text-[11px] text-slate-500">
                          {t.debts.statementTotalDebt}
                        </p>
                        <p className="font-mono text-xs font-semibold text-[#0B1F3A] tabular-nums">
                          {formatTZS(statement.summary.totalDebtTzs)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-slate-500">
                          {t.debts.statementTotalPaid}
                        </p>
                        <p className="font-mono text-xs font-semibold text-[#047857] tabular-nums">
                          {formatTZS(statement.summary.totalPaidTzs)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-slate-500">
                          {t.debts.statementBalance}
                        </p>
                        <p className="font-mono text-xs font-bold text-amber-800 tabular-nums">
                          {formatTZS(statement.summary.outstandingBalanceTzs)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-slate-500">
                          {t.debts.statementOverdue}
                        </p>
                        <p
                          className={`font-mono text-xs font-semibold tabular-nums ${
                            statement.summary.overdueCount > 0
                              ? 'text-red-700'
                              : 'text-[#0B1F3A]'
                          }`}
                        >
                          {statement.summary.overdueCount}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div>
                    <h3 className="mb-2 text-sm font-semibold text-[#0B1F3A]">
                      {t.debts.statementDebtsSection}
                    </h3>
                    {statement.debts.length === 0 ? (
                      <p className="text-xs text-slate-500">{t.debts.statementNoDebts}</p>
                    ) : (
                      <div className="overflow-x-auto rounded-lg border border-slate-200">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-slate-50 text-slate-500">
                            <tr className="border-b border-slate-200">
                              <th className="px-3 py-2">{t.debts.colDebtDate}</th>
                              <th className="px-3 py-2">{t.debts.colSaleItem}</th>
                              <th className="px-3 py-2">{t.debts.colDueDate}</th>
                              <th className="px-3 py-2">{t.common.status}</th>
                              <th className="px-3 py-2 text-right">{t.debts.colOriginal}</th>
                              <th className="px-3 py-2 text-right">{t.debts.colPaid}</th>
                              <th className="px-3 py-2 text-right">{t.debts.colBalance}</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {statement.debts.map((d) => (
                              <tr key={d.id}>
                                <td className="px-3 py-2 whitespace-nowrap tabular-nums">
                                  {formatDate(d.debtDate)}
                                </td>
                                <td className="px-3 py-2 font-medium text-[#0B1F3A]">
                                  {formatDebtDescription(d.description)}
                                </td>
                                <td className="px-3 py-2 whitespace-nowrap tabular-nums">
                                  {d.dueDate ? formatDate(d.dueDate) : t.common.noData}
                                </td>
                                <td className="px-3 py-2 whitespace-nowrap">
                                  {formatDebtStatus(d.status)}
                                </td>
                                <td className="px-3 py-2 text-right font-mono tabular-nums whitespace-nowrap">
                                  {formatTZS(d.originalAmountTzs)}
                                </td>
                                <td className="px-3 py-2 text-right font-mono text-[#047857] tabular-nums whitespace-nowrap">
                                  {formatTZS(d.amountPaidTzs)}
                                </td>
                                <td className="px-3 py-2 text-right font-mono font-semibold text-amber-800 tabular-nums whitespace-nowrap">
                                  {formatTZS(d.balanceTzs)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>

                  <div>
                    <h3 className="mb-2 text-sm font-semibold text-[#0B1F3A]">
                      {t.debts.statementPaymentsSection}
                    </h3>
                    {statement.payments.length === 0 ? (
                      <p className="text-xs text-slate-500">
                        {t.debts.statementNoPayments}
                      </p>
                    ) : (
                      <div className="overflow-x-auto rounded-lg border border-slate-200">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-slate-50 text-slate-500">
                            <tr className="border-b border-slate-200">
                              <th className="px-3 py-2">{t.debts.colPaidAt}</th>
                              <th className="px-3 py-2">{t.debts.colDebtItem}</th>
                              <th className="px-3 py-2">{t.debts.colMethod}</th>
                              <th className="px-3 py-2">{t.debts.colReference}</th>
                              <th className="px-3 py-2 text-right">{t.debts.colAmountPaid}</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {statement.payments.map((p) => (
                              <tr key={p.id}>
                                <td className="px-3 py-2 whitespace-nowrap tabular-nums">
                                  {formatDate(p.paidAt)}
                                </td>
                                <td className="px-3 py-2">
                                  {formatDebtDescription(p.debtDescription)}
                                </td>
                                <td className="px-3 py-2 whitespace-nowrap">
                                  {formatPaymentMethod(p.paymentMethod)}
                                </td>
                                <td className="px-3 py-2 font-mono whitespace-nowrap">
                                  {p.reference || t.common.noData}
                                </td>
                                <td className="px-3 py-2 text-right font-mono font-semibold text-[#047857] tabular-nums whitespace-nowrap">
                                  {formatTZS(p.amountTzs)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </>
              ) : null}
            </div>
          </div>
        </div>
      )}

      <WhatsAppShareModal
        open={Boolean(waShare)}
        title={t.whatsapp.shareDebtTitle}
        initialPhone={waShare?.phone ?? null}
        initialMessage={waShare?.message ?? ''}
        onClose={() => setWaShare(null)}
      />
    </div>
  );
}

import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Download,
  Package,
  PackagePlus,
  Pencil,
  Plus,
  ScanLine,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { api, notifyNotificationsChanged, type ProductRecord } from '../lib/api';
import { OFFLINE_SYNC_EVENT, type OfflineSyncResult } from '../lib/offlineCache';
import { formatTZS, PRODUCT_UNITS, type PlanCode } from '../shared/plans';
import { useI18n } from '../lib/i18nContext';
import { BarcodeScannerModal } from './BarcodeScannerModal';
import {
  AlertBanner,
  ConfirmModal,
  EmptyState,
  inputClass,
  labelClass,
  Modal,
  TableSkeleton,
} from './UiPrimitives';

interface ProductsViewProps {
  onOpenSubscription: () => void;
  memberRole?: 'owner' | 'cashier';
}

type CsvProductRow = Omit<ProductRecord, 'id' | 'businessId' | 'createdAt' | 'updatedAt'>;

const CSV_TEMPLATE_HEADER =
  'name,sku,barcode,category,unit,buyingPriceTzs,sellingPriceTzs,stockQty,lowStockThreshold';

const CSV_TEMPLATE_SAMPLE = [
  CSV_TEMPLATE_HEADER,
  '"Unga wa Sembe 1kg",SEM-1KG,6281001234567,Vyakula,pcs,1500,2000,40,10',
  '"Sukari 1kg",SUK-1KG,,Vyakula,kg,2800,3400,25,5',
].join('\n');

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function parseProductsCsv(rawText: string): { rows: CsvProductRow[]; parseError: string | null } {
  const lines = rawText
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  if (lines.length === 0) {
    return { rows: [], parseError: 'Faili haina taarifa za bidhaa.' };
  }
  const firstCols = parseCsvLine(lines[0]).map((c) => c.toLowerCase().replace(/[^a-z0-9]/g, ''));
  const hasHeader =
    firstCols.includes('name') ||
    firstCols.includes('jina') ||
    firstCols.includes('sellingpricetzs') ||
    firstCols.includes('price');

  const dataLines = hasHeader ? lines.slice(1) : lines;
  if (dataLines.length === 0) {
    return { rows: [], parseError: 'Faili ina kichwa cha habari pekee bila bidhaa.' };
  }

  const colIndex = (candidates: string[], fallback: number) => {
    if (!hasHeader) return fallback;
    const found = firstCols.findIndex((c) => candidates.includes(c));
    return found >= 0 ? found : fallback;
  };

  const idxName = colIndex(['name', 'jina', 'productname', 'bidhaa'], 0);
  const idxSku = colIndex(['sku', 'code', 'muda'], 1);
  const idxBarcode = colIndex(['barcode', 'bar'], 2);
  const idxCat = colIndex(['category', 'aina', 'kategoria'], 3);
  const idxUnit = colIndex(['unit', 'kipimo'], 4);
  const idxBuy = colIndex(['buyingpricetzs', 'buyingprice', 'cost', 'beinunua'], 5);
  const idxSell = colIndex(['sellingpricetzs', 'sellingprice', 'price', 'beiuza'], 6);
  const idxQty = colIndex(['stockqty', 'stock', 'qty', 'quantity', 'stoo', 'idadi'], 7);
  const idxLow = colIndex(['lowstockthreshold', 'lowstock', 'threshold', 'onyo'], 8);

  const validUnits = new Set<string>(PRODUCT_UNITS);
  const rows: CsvProductRow[] = [];

  for (const line of dataLines) {
    const cols = parseCsvLine(line);
    const name = (cols[idxName] ?? '').trim();
    if (!name) continue;
    const rawUnit = (cols[idxUnit] ?? 'pcs').trim().toLowerCase();
    const unit = validUnits.has(rawUnit) ? rawUnit : 'pcs';
    const buyingPriceTzs = Math.max(0, Math.round(Number((cols[idxBuy] ?? '0').replace(/,/g, '')) || 0));
    const sellingPriceTzs = Math.max(0, Math.round(Number((cols[idxSell] ?? '0').replace(/,/g, '')) || 0));
    const stockQty = Math.max(0, Math.round(Number((cols[idxQty] ?? '0').replace(/,/g, '')) || 0));
    const lowStockThreshold = Math.max(
      0,
      Math.round(Number((cols[idxLow] ?? '5').replace(/,/g, '')) || 5),
    );
    rows.push({
      name,
      sku: (cols[idxSku] ?? '').trim(),
      barcode: (cols[idxBarcode] ?? '').trim() || null,
      category: (cols[idxCat] ?? 'General').trim() || 'General',
      unit,
      buyingPriceTzs,
      sellingPriceTzs,
      stockQty,
      lowStockThreshold,
    });
  }

  return {
    rows,
    parseError: rows.length === 0 ? 'Hakuna bidhaa halali zilizopatikana kwenye CSV.' : null,
  };
}

const emptyForm = {
  name: '',
  sku: '',
  barcode: '',
  category: 'General',
  unit: 'pcs',
  buyingPriceTzs: '0',
  sellingPriceTzs: '',
  stockQty: '0',
  lowStockThreshold: '5',
};

export function ProductsView({
  onOpenSubscription,
  memberRole = 'owner',
}: ProductsViewProps) {
  const isCashier = memberRole === 'cashier';
  const { language, t, tr, formatPlanName, formatUnit, formatServerMessage } = useI18n();
  const isSw = language === 'sw';
  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [limit, setLimit] = useState<number | null>(60);
  const [planCode, setPlanCode] = useState<PlanCode>('free');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'low'>('all');

  const [modalOpen, setModalOpen] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [editing, setEditing] = useState<ProductRecord | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<ProductRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Quick Restock (+ Stoo) state
  const [restockTarget, setRestockTarget] = useState<ProductRecord | null>(null);
  const [restockQty, setRestockQty] = useState('10');
  const [restocking, setRestocking] = useState(false);
  const [restockError, setRestockError] = useState<string | null>(null);

  // Bulk CSV Import state
  const [csvOpen, setCsvOpen] = useState(false);
  const [csvFileName, setCsvFileName] = useState('');
  const [csvRows, setCsvRows] = useState<CsvProductRow[]>([]);
  const [csvError, setCsvError] = useState<string | null>(null);
  const [csvImporting, setCsvImporting] = useState(false);
  const [csvResult, setCsvResult] = useState<{
    importedCount: number;
    skipped: { row: number; name: string; reason: string }[];
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.getProducts();
      setProducts(data.products);
      setLimit(data.limit);
      setPlanCode(data.planCode);
    } catch (err) {
      setError(err instanceof Error ? formatServerMessage(err.message) : t.products.loadError);
    } finally {
      setLoading(false);
    }
  }, [formatServerMessage, t.products.loadError]);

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
    return products.filter((p) => {
      if (filterMode === 'low' && p.stockQty > p.lowStockThreshold) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        (p.barcode ?? '').toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
      );
    });
  }, [products, search, filterMode]);

  const atLimit = limit !== null && products.length >= limit;
  const planName = formatPlanName(planCode);

  const openCreate = () => {
    setEditing(null);
    setForm(emptyForm);
    setFormError(null);
    setModalOpen(true);
  };

  const openEdit = (product: ProductRecord) => {
    setEditing(product);
    setForm({
      name: product.name,
      sku: product.sku,
      barcode: product.barcode ?? '',
      category: product.category,
      unit: product.unit,
      buyingPriceTzs: String(product.buyingPriceTzs),
      sellingPriceTzs: String(product.sellingPriceTzs),
      stockQty: String(product.stockQty),
      lowStockThreshold: String(product.lowStockThreshold),
    });
    setFormError(null);
    setModalOpen(true);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        sku: form.sku.trim(),
        barcode: form.barcode.trim() || null,
        category: form.category.trim() || 'General',
        unit: form.unit,
        buyingPriceTzs: Number(form.buyingPriceTzs) || 0,
        sellingPriceTzs: Number(form.sellingPriceTzs),
        stockQty: Number(form.stockQty) || 0,
        lowStockThreshold: Number(form.lowStockThreshold) || 0,
      };
      if (editing) {
        const res = await api.updateProduct(editing.id, payload);
        setProducts((prev) => prev.map((p) => (p.id === editing.id ? res.product : p)));
      } else {
        const res = await api.createProduct(payload);
        setProducts((prev) => [res.product, ...prev]);
      }
      setModalOpen(false);
      notifyNotificationsChanged();
    } catch (err) {
      setFormError(err instanceof Error ? formatServerMessage(err.message) : t.products.saveError);
      notifyNotificationsChanged();
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.deleteProduct(deleteTarget.id);
      setProducts((prev) => prev.filter((p) => p.id !== deleteTarget.id));
      setDeleteTarget(null);
    } catch (err) {
      setError(err instanceof Error ? formatServerMessage(err.message) : t.products.deleteError);
    } finally {
      setDeleting(false);
    }
  };

  const openRestock = (product: ProductRecord) => {
    setRestockTarget(product);
    setRestockQty('10');
    setRestockError(null);
  };

  const handleRestock = async (e: FormEvent) => {
    e.preventDefault();
    if (!restockTarget) return;
    const qty = Math.round(Number(restockQty));
    if (!Number.isFinite(qty) || qty < 1) {
      setRestockError(
        isSw ? 'Weka idadi sahihi (angalau 1).' : 'Enter a valid quantity (minimum 1).',
      );
      return;
    }
    setRestocking(true);
    setRestockError(null);
    try {
      const res = await api.restockProduct(restockTarget.id, qty);
      setProducts((prev) => prev.map((p) => (p.id === restockTarget.id ? res.product : p)));
      setSuccess(
        isSw
          ? `Stoo ya "${res.product.name}" imeongezwa (+${qty}). Sasa zimebaki ${res.product.stockQty} ${formatUnit(res.product.unit)}.`
          : `Added +${qty} to "${res.product.name}". New stock: ${res.product.stockQty} ${formatUnit(res.product.unit)}.`,
      );
      setRestockTarget(null);
      notifyNotificationsChanged();
    } catch (err) {
      setRestockError(
        err instanceof Error
          ? formatServerMessage(err.message)
          : isSw
            ? 'Imeshindikana kuongeza stoo.'
            : 'Unable to restock product.',
      );
    } finally {
      setRestocking(false);
    }
  };

  const handleDownloadCsvTemplate = () => {
    const blob = new Blob([CSV_TEMPLATE_SAMPLE], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'bizmaster-tz-bidhaa-template.csv';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleCsvFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    setCsvResult(null);
    setCsvError(null);
    setCsvRows([]);
    if (!file) {
      setCsvFileName('');
      return;
    }
    setCsvFileName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      const { rows, parseError } = parseProductsCsv(text);
      if (parseError) {
        setCsvError(parseError);
      } else {
        setCsvRows(rows);
      }
    };
    reader.onerror = () => {
      setCsvError(isSw ? 'Imeshindikana kusoma faili ya CSV.' : 'Failed to read CSV file.');
    };
    reader.readAsText(file);
  };

  const handleImportCsv = async () => {
    if (csvRows.length === 0) return;
    setCsvImporting(true);
    setCsvError(null);
    try {
      const res = await api.importProducts(csvRows);
      setCsvResult(res);
      if (res.importedCount > 0) {
        await load();
        notifyNotificationsChanged();
      }
    } catch (err) {
      setCsvError(
        err instanceof Error
          ? formatServerMessage(err.message)
          : isSw
            ? 'Imeshindikana kupakia bidhaa.'
            : 'Unable to import products.',
      );
    } finally {
      setCsvImporting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#0B1F3A]">
            {t.products.title}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {limit !== null
              ? tr(t.products.usageLimited, {
                  count: products.length,
                  limit,
                  plan: planName,
                })
              : tr(t.products.usageUnlimited, { count: products.length, plan: planName })}
          </p>
        </div>
        {!isCashier && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setCsvOpen(true);
                setCsvResult(null);
                setCsvError(null);
                setCsvRows([]);
                setCsvFileName('');
                if (fileInputRef.current) fileInputRef.current.value = '';
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-semibold text-[#0B1F3A] transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <Upload className="h-4 w-4 text-[#047857]" />
              {isSw ? 'Pakia CSV' : 'Import CSV'}
            </button>
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#047857] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#065f46] whitespace-nowrap shrink-0"
            >
              <Plus className="h-4 w-4" />
              {t.products.addProduct}
            </button>
          </div>
        )}
      </div>

      {!isCashier && atLimit && (
        <div className="flex flex-col items-start justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-5 py-4 text-sm text-amber-950 sm:flex-row sm:items-center">
          <p>{tr(t.products.limitBanner, { limit: limit ?? 0, plan: planName })}</p>
          <button
            type="button"
            onClick={onOpenSubscription}
            className="rounded-lg bg-[#0B1F3A] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#132C50] whitespace-nowrap shrink-0"
          >
            {t.products.viewPlans}
          </button>
        </div>
      )}

      {success && (
        <AlertBanner type="success" message={success} onDismiss={() => setSuccess(null)} />
      )}

      {error && (
        <AlertBanner type="error" message={error} onDismiss={() => setError(null)} />
      )}

      {/* Search & Filter bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative max-w-sm flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t.products.searchPlaceholder}
            className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-[#0B1F3A] focus:border-[#047857] focus:outline-none focus:ring-2 focus:ring-[#047857]/20"
          />
        </div>
        <div className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => setFilterMode('all')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              filterMode === 'all'
                ? 'bg-white text-[#0B1F3A] shadow-sm'
                : 'text-slate-600 hover:text-[#0B1F3A]'
            }`}
          >
            {tr(t.products.filterAll, { count: products.length })}
          </button>
          <button
            type="button"
            onClick={() => setFilterMode('low')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              filterMode === 'low'
                ? 'bg-white text-[#0B1F3A] shadow-sm'
                : 'text-slate-600 hover:text-[#0B1F3A]'
            }`}
          >
            {tr(t.products.filterLow, {
              count: products.filter((p) => p.stockQty <= p.lowStockThreshold).length,
            })}
          </button>
        </div>
      </div>

      {loading ? (
        <TableSkeleton rows={5} />
      ) : products.length === 0 ? (
        <EmptyState
          icon={<Package className="h-5 w-5" />}
          title={t.products.emptyTitle}
          description={t.products.emptyDesc}
          actionLabel={isCashier ? undefined : t.products.emptyAction}
          onAction={isCashier ? undefined : openCreate}
        />
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white px-6 py-10 text-center text-sm text-slate-600">
          {t.products.noMatches}
        </div>
      ) : (
        <>
          {/* Mobile product cards */}
          <div className="space-y-3 md:hidden">
            {filtered.map((p) => {
              const isLow = p.stockQty <= p.lowStockThreshold;
              const unitLabel = formatUnit(p.unit);
              return (
                <div
                  key={p.id}
                  className="rounded-xl border border-slate-200 bg-white p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-semibold text-[#0B1F3A]">{p.name}</p>
                      <p className="text-xs text-slate-500">
                        {p.category}
                        {p.sku ? ` · ${tr(t.products.skuLabel, { sku: p.sku })}` : ''}
                      </p>
                      <p className="mt-1 font-mono text-xs text-slate-700">
                        <span className="font-sans font-medium text-slate-500">
                          {t.barcode.fieldBarcode}:{' '}
                        </span>
                        {p.barcode ? (
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[#0B1F3A]">
                            {p.barcode}
                          </span>
                        ) : (
                          <span className="font-sans text-slate-400">
                            {t.barcode.noBarcode}
                          </span>
                        )}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="font-mono text-sm font-semibold text-[#0B1F3A] tabular-nums">
                        {formatTZS(p.sellingPriceTzs)}
                      </p>
                      <p
                        className={`font-mono text-xs font-medium tabular-nums ${
                          isLow ? 'text-amber-800' : 'text-[#047857]'
                        }`}
                      >
                        {p.stockQty} {unitLabel}
                      </p>
                    </div>
                  </div>
                  {!isCashier && (
                    <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-2.5">
                      <button
                        type="button"
                        onClick={() => openRestock(p)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-[#047857] hover:bg-emerald-100"
                      >
                        <PackagePlus className="h-3.5 w-3.5" />
                        {isSw ? '+ Stoo' : '+ Stock'}
                      </button>
                      <button
                        type="button"
                        onClick={() => openEdit(p)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-[#0B1F3A] hover:bg-slate-50"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        {t.common.edit}
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(p)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-100"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        {t.common.delete}
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Desktop / tablet table */}
          <div className="hidden overflow-x-auto rounded-xl border border-slate-200 bg-white md:block">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                  <th className="px-4 py-3">{t.products.colProduct}</th>
                  <th className="px-4 py-3">{t.products.colBarcode}</th>
                  <th className="px-4 py-3">{t.products.colCategory}</th>
                  {!isCashier && (
                    <th className="px-4 py-3 text-right">{t.products.colBuying}</th>
                  )}
                  <th className="px-4 py-3 text-right">{t.products.colSelling}</th>
                  <th className="px-4 py-3 text-right">{t.products.colStock}</th>
                  {!isCashier && (
                    <th className="px-4 py-3 text-right">{t.common.actions}</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((p) => {
                  const isLow = p.stockQty <= p.lowStockThreshold;
                  const unitLabel = formatUnit(p.unit);
                  return (
                    <tr key={p.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3.5">
                        <p className="font-medium text-[#0B1F3A]">{p.name}</p>
                        <p className="text-xs text-slate-500">
                          {p.sku ? tr(t.products.skuLabel, { sku: p.sku }) : ''}
                          {tr(t.products.unitLabel, { unit: unitLabel })}
                        </p>
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        {p.barcode ? (
                          <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs text-[#0B1F3A]">
                            {p.barcode}
                          </span>
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-slate-600">{p.category}</td>
                      {!isCashier && (
                        <td className="px-4 py-3.5 text-right font-mono text-slate-600 tabular-nums whitespace-nowrap">
                          {formatTZS(p.buyingPriceTzs)}
                        </td>
                      )}
                      <td className="px-4 py-3.5 text-right font-mono font-medium text-[#0B1F3A] tabular-nums whitespace-nowrap">
                        {formatTZS(p.sellingPriceTzs)}
                      </td>
                      <td className="px-4 py-3.5 text-right whitespace-nowrap">
                        <span
                          className={`font-mono text-sm font-medium tabular-nums ${
                            isLow ? 'text-amber-800' : 'text-[#047857]'
                          }`}
                        >
                          {p.stockQty} {unitLabel}
                        </span>
                        {isLow && (
                          <p className="text-xs text-amber-700">{t.products.lowStockTag}</p>
                        )}
                      </td>
                      {!isCashier && (
                        <td className="px-4 py-3.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openRestock(p)}
                              className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-[#047857] transition-colors hover:bg-emerald-100"
                              title={isSw ? 'Ongeza Stoo' : 'Add Stock'}
                            >
                              <PackagePlus className="h-3.5 w-3.5" />
                              {isSw ? '+ Stoo' : '+ Stock'}
                            </button>
                            <button
                              type="button"
                              onClick={() => openEdit(p)}
                              className="rounded-lg p-2 text-slate-500 transition-colors hover:bg-slate-100 hover:text-[#0B1F3A]"
                              aria-label={tr(t.common.editItem, { name: p.name })}
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(p)}
                              className="rounded-lg p-2 text-slate-500 transition-colors hover:bg-red-50 hover:text-red-700"
                              aria-label={tr(t.common.deleteItem, { name: p.name })}
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}

      <Modal
        open={modalOpen}
        title={editing ? t.products.modalEditTitle : t.products.modalCreateTitle}
        subtitle={t.products.modalSubtitle}
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={handleSave} className="space-y-4">
          {formError && <AlertBanner type="error" message={formError} />}

          <div>
            <label htmlFor="prod-name" className={labelClass}>
              {t.products.fieldName}
            </label>
            <input
              id="prod-name"
              type="text"
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder={t.products.fieldNamePlaceholder}
              className={inputClass}
            />
          </div>

          <div>
            <label htmlFor="prod-barcode" className={labelClass}>
              {t.barcode.fieldBarcode}{' '}
              <span className="font-normal text-slate-500">{t.common.optional}</span>
            </label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                id="prod-barcode"
                type="text"
                value={form.barcode}
                onChange={(e) => setForm({ ...form, barcode: e.target.value })}
                placeholder={t.barcode.fieldBarcodePlaceholder}
                className={`${inputClass} flex-1 font-mono`}
              />
              <button
                type="button"
                onClick={() => setScannerOpen(true)}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#047857]/40 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-[#047857] transition-colors hover:bg-emerald-100 whitespace-nowrap shrink-0"
              >
                <ScanLine className="h-4 w-4" />
                {t.barcode.scanBarcodeBtn}
              </button>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="prod-sku" className={labelClass}>
                {t.products.fieldSku}{' '}
                <span className="font-normal text-slate-500">{t.common.optional}</span>
              </label>
              <input
                id="prod-sku"
                type="text"
                value={form.sku}
                onChange={(e) => setForm({ ...form, sku: e.target.value })}
                placeholder={t.products.fieldSkuPlaceholder}
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="prod-category" className={labelClass}>
                {t.products.fieldCategory}
              </label>
              <input
                id="prod-category"
                type="text"
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                placeholder={t.products.fieldCategoryPlaceholder}
                className={inputClass}
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="prod-buy" className={labelClass}>
                {t.products.fieldBuying}
              </label>
              <input
                id="prod-buy"
                type="number"
                min={0}
                required
                value={form.buyingPriceTzs}
                onChange={(e) => setForm({ ...form, buyingPriceTzs: e.target.value })}
                className={`${inputClass} font-mono tabular-nums`}
              />
            </div>
            <div>
              <label htmlFor="prod-sell" className={labelClass}>
                {t.products.fieldSelling}
              </label>
              <input
                id="prod-sell"
                type="number"
                min={1}
                required
                value={form.sellingPriceTzs}
                onChange={(e) => setForm({ ...form, sellingPriceTzs: e.target.value })}
                className={`${inputClass} font-mono tabular-nums`}
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="prod-stock" className={labelClass}>
                {t.products.fieldStock}
              </label>
              <input
                id="prod-stock"
                type="number"
                min={0}
                required
                value={form.stockQty}
                onChange={(e) => setForm({ ...form, stockQty: e.target.value })}
                className={`${inputClass} font-mono tabular-nums`}
              />
            </div>
            <div>
              <label htmlFor="prod-unit" className={labelClass}>
                {t.products.fieldUnit}
              </label>
              <select
                id="prod-unit"
                value={form.unit}
                onChange={(e) => setForm({ ...form, unit: e.target.value })}
                className={inputClass}
              >
                {PRODUCT_UNITS.map((u) => (
                  <option key={u} value={u}>
                    {formatUnit(u)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="prod-threshold" className={labelClass}>
                {t.products.fieldThreshold}
              </label>
              <input
                id="prod-threshold"
                type="number"
                min={0}
                required
                value={form.lowStockThreshold}
                onChange={(e) => setForm({ ...form, lowStockThreshold: e.target.value })}
                className={`${inputClass} font-mono tabular-nums`}
              />
            </div>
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
              {saving
                ? t.common.saving
                : editing
                  ? t.common.saveChanges
                  : t.products.submitCreate}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title={t.products.deleteTitle}
        message={tr(t.products.deleteMessage, { name: deleteTarget?.name ?? '' })}
        busy={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void handleDelete()}
      />

      <BarcodeScannerModal
        open={scannerOpen}
        onDetected={(code) => {
          setForm((prev) => ({ ...prev, barcode: code }));
          setScannerOpen(false);
        }}
        onClose={() => setScannerOpen(false)}
      />

      {/* Quick Restock (+ Stoo) Modal */}
      <Modal
        open={Boolean(restockTarget)}
        title={isSw ? 'Ongeza Stoo' : 'Quick Restock'}
        subtitle={
          restockTarget
            ? `${restockTarget.name} · ${isSw ? 'Stoo ya sasa' : 'Current stock'}: ${restockTarget.stockQty} ${formatUnit(restockTarget.unit)}`
            : undefined
        }
        onClose={() => setRestockTarget(null)}
      >
        <form onSubmit={handleRestock} className="space-y-4">
          {restockError && <AlertBanner type="error" message={restockError} />}
          <div>
            <label htmlFor="restock-qty" className={labelClass}>
              {isSw ? 'Idadi Unayoongeza' : 'Quantity to Add'}
            </label>
            <input
              id="restock-qty"
              type="number"
              min={1}
              required
              autoFocus
              value={restockQty}
              onChange={(e) => setRestockQty(e.target.value)}
              className={`${inputClass} font-mono tabular-nums`}
            />
            {restockTarget && (
              <p className="mt-1.5 text-xs text-slate-500">
                {isSw ? 'Stoo mpya itakuwa: ' : 'New stock will be: '}
                <strong className="font-mono text-[#047857]">
                  {restockTarget.stockQty + Math.max(0, Math.round(Number(restockQty) || 0))}{' '}
                  {formatUnit(restockTarget.unit)}
                </strong>
              </p>
            )}
          </div>
          <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={() => setRestockTarget(null)}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              {t.common.cancel}
            </button>
            <button
              type="submit"
              disabled={restocking}
              className="rounded-lg bg-[#047857] px-5 py-2 text-sm font-semibold text-white hover:bg-[#065f46] disabled:opacity-60"
            >
              {restocking ? t.common.saving : isSw ? 'Ongeza Stoo' : 'Add Stock'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Bulk CSV Import Modal */}
      <Modal
        open={csvOpen}
        title={isSw ? 'Pakia Bidhaa kwa Faili ya CSV' : 'Bulk Import Products (CSV)'}
        subtitle={
          isSw
            ? 'Ongeza bidhaa nyingi kwa wakati mmoja kwa kupakia faili ya CSV/Excel.'
            : 'Import many products at once using a CSV file.'
        }
        onClose={() => setCsvOpen(false)}
      >
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3.5">
            <div className="text-xs text-slate-600">
              <p className="font-semibold text-[#0B1F3A]">
                {isSw ? 'Hatua ya 1: Pakua Kiolezo (Template)' : 'Step 1: Download Template'}
              </p>
              <p className="mt-0.5">
                {isSw
                  ? 'Safu: jina, sku, barcode, category, unit, buyingPriceTzs, sellingPriceTzs, stockQty, lowStockThreshold'
                  : 'Columns: name, sku, barcode, category, unit, buyingPriceTzs, sellingPriceTzs, stockQty, lowStockThreshold'}
              </p>
            </div>
            <button
              type="button"
              onClick={handleDownloadCsvTemplate}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-[#0B1F3A] hover:bg-slate-100 whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              {isSw ? 'Pakua Kiolezo' : 'Download CSV'}
            </button>
          </div>

          <div>
            <label htmlFor="csv-upload" className={labelClass}>
              {isSw ? 'Hatua ya 2: Chagua Faili ya CSV' : 'Step 2: Choose CSV File'}
            </label>
            <input
              ref={fileInputRef}
              id="csv-upload"
              type="file"
              accept=".csv,text/csv"
              onChange={handleCsvFileChange}
              className="block w-full rounded-lg border border-slate-300 bg-white p-2 text-sm text-slate-700 file:mr-3 file:rounded-md file:border-0 file:bg-[#0B1F3A] file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white hover:file:bg-[#132C50]"
            />
            {csvFileName && (
              <p className="mt-1 text-xs text-slate-500">
                {csvFileName} ·{' '}
                {isSw ? `Bidhaa ${csvRows.length} zimepatikana` : `${csvRows.length} rows found`}
              </p>
            )}
          </div>

          {csvError && <AlertBanner type="error" message={csvError} />}

          {csvRows.length > 0 && !csvResult && (
            <div className="max-h-48 overflow-auto rounded-lg border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500">
                  <tr>
                    <th className="px-3 py-2">{isSw ? 'Jina' : 'Name'}</th>
                    <th className="px-3 py-2 text-right">{isSw ? 'Bei Uza' : 'Sell'}</th>
                    <th className="px-3 py-2 text-right">{isSw ? 'Stoo' : 'Stock'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {csvRows.slice(0, 8).map((row, idx) => (
                    <tr key={`${row.name}-${idx}`}>
                      <td className="px-3 py-1.5 font-medium text-[#0B1F3A]">{row.name}</td>
                      <td className="px-3 py-1.5 text-right font-mono tabular-nums">
                        {formatTZS(row.sellingPriceTzs)}
                      </td>
                      <td className="px-3 py-1.5 text-right font-mono tabular-nums">
                        {row.stockQty} {formatUnit(row.unit)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {csvRows.length > 8 && (
                <p className="border-t border-slate-100 bg-slate-50 px-3 py-1.5 text-center text-[11px] text-slate-500">
                  {isSw ? `+ bidhaa nyingine ${csvRows.length - 8}` : `+ ${csvRows.length - 8} more rows`}
                </p>
              )}
            </div>
          )}

          {csvResult && (
            <div className="space-y-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3.5 text-xs text-emerald-950">
              <p className="font-semibold">
                {isSw
                  ? `Zimepakiwa kikamilifu: bidhaa ${csvResult.importedCount}.`
                  : `Successfully imported ${csvResult.importedCount} products.`}
              </p>
              {csvResult.skipped.length > 0 && (
                <div className="space-y-1 border-t border-emerald-200 pt-2 text-amber-900">
                  <p className="font-medium">
                    {isSw
                      ? `Zimerukwa (${csvResult.skipped.length}):`
                      : `Skipped (${csvResult.skipped.length}):`}
                  </p>
                  <ul className="max-h-28 list-disc space-y-0.5 overflow-y-auto pl-4">
                    {csvResult.skipped.slice(0, 15).map((s, idx) => (
                      <li key={idx}>
                        #{s.row} {s.name}: {formatServerMessage(s.reason)}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={() => setCsvOpen(false)}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              {csvResult ? (isSw ? 'Funga' : 'Close') : t.common.cancel}
            </button>
            {!csvResult && (
              <button
                type="button"
                disabled={csvImporting || csvRows.length === 0}
                onClick={() => void handleImportCsv()}
                className="rounded-lg bg-[#047857] px-5 py-2 text-sm font-semibold text-white hover:bg-[#065f46] disabled:opacity-50"
              >
                {csvImporting
                  ? isSw
                    ? 'Inapakia...'
                    : 'Importing...'
                  : isSw
                    ? `Pakia Bidhaa (${csvRows.length})`
                    : `Import (${csvRows.length})`}
              </button>
            )}
          </div>
        </div>
      </Modal>
    </div>
  );
}

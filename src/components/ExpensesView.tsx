import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Plus, Search, Trash2, Wallet } from 'lucide-react';
import { api, type ExpenseRecord } from '../lib/api';
import { EXPENSE_CATEGORIES, formatTZS, PAYMENT_METHODS } from '../shared/plans';
import { useI18n } from '../lib/i18nContext';
import {
  AlertBanner,
  ConfirmModal,
  EmptyState,
  inputClass,
  labelClass,
  Modal,
  TableSkeleton,
} from './UiPrimitives';

export function ExpensesView() {
  const {
    t,
    tr,
    formatDate,
    formatExpenseCategory,
    formatPaymentMethod,
    formatServerMessage,
  } = useI18n();

  const [expenses, setExpenses] = useState<ExpenseRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');

  const [modalOpen, setModalOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<string>(EXPENSE_CATEGORIES[0]);
  const [amountTzs, setAmountTzs] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<string>(PAYMENT_METHODS[0]);
  const [incurredDate, setIncurredDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<ExpenseRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getExpenses();
      setExpenses(res.expenses);
    } catch (err) {
      setError(err instanceof Error ? formatServerMessage(err.message) : t.expenses.loadError);
    } finally {
      setLoading(false);
    }
  }, [formatServerMessage, t.expenses.loadError]);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return expenses.filter((e) => {
      if (categoryFilter !== 'all' && e.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        e.title.toLowerCase().includes(q) ||
        e.category.toLowerCase().includes(q) ||
        formatExpenseCategory(e.category).toLowerCase().includes(q) ||
        e.paymentMethod.toLowerCase().includes(q) ||
        formatPaymentMethod(e.paymentMethod).toLowerCase().includes(q)
      );
    });
  }, [expenses, search, categoryFilter, formatExpenseCategory, formatPaymentMethod]);

  const totalAmount = useMemo(
    () => filtered.reduce((acc, e) => acc + e.amountTzs, 0),
    [filtered],
  );

  const openModal = () => {
    setTitle('');
    setCategory(EXPENSE_CATEGORIES[0]);
    setAmountTzs('');
    setPaymentMethod(PAYMENT_METHODS[0]);
    setIncurredDate(new Date().toISOString().slice(0, 10));
    setNotes('');
    setFormError(null);
    setModalOpen(true);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSaving(true);
    try {
      const res = await api.createExpense({
        title: title.trim(),
        category,
        amountTzs: Number(amountTzs),
        paymentMethod,
        notes: notes.trim(),
        incurredAt: `${incurredDate}T12:00:00Z`,
      });
      setExpenses((prev) => [res.expense, ...prev]);
      setModalOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? formatServerMessage(err.message) : t.expenses.saveError);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.deleteExpense(deleteTarget.id);
      setExpenses((prev) => prev.filter((e) => e.id !== deleteTarget.id));
      setDeleteTarget(null);
    } catch (err) {
      setError(err instanceof Error ? formatServerMessage(err.message) : t.expenses.deleteError);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#0B1F3A]">
            {t.expenses.title}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {tr(t.expenses.summary, {
              count: filtered.length,
              unit: filtered.length === 1 ? t.common.entrySingular : t.common.entryPlural,
            })}
            <span className="font-mono font-semibold text-[#0B1F3A] tabular-nums">
              {formatTZS(totalAmount)}
            </span>
          </p>
        </div>
        <button
          type="button"
          onClick={openModal}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#047857] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#065f46] whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4" />
          {t.expenses.recordExpense}
        </button>
      </div>

      {error && (
        <AlertBanner type="error" message={error} onDismiss={() => setError(null)} />
      )}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative max-w-sm flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t.expenses.searchPlaceholder}
            className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-[#0B1F3A] focus:border-[#047857] focus:outline-none focus:ring-2 focus:ring-[#047857]/20"
          />
        </div>
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          aria-label={t.expenses.filterAria}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#0B1F3A] focus:border-[#047857] focus:outline-none focus:ring-2 focus:ring-[#047857]/20"
        >
          <option value="all">{t.expenses.allCategories}</option>
          {EXPENSE_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {formatExpenseCategory(c)}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <TableSkeleton rows={5} />
      ) : expenses.length === 0 ? (
        <EmptyState
          icon={<Wallet className="h-5 w-5" />}
          title={t.expenses.emptyTitle}
          description={t.expenses.emptyDesc}
          actionLabel={t.expenses.emptyAction}
          onAction={openModal}
        />
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white px-6 py-10 text-center text-sm text-slate-600">
          {t.expenses.noMatches}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                <th className="px-5 py-3">{t.common.date}</th>
                <th className="px-5 py-3">{t.expenses.colDescription}</th>
                <th className="px-5 py-3">{t.common.category}</th>
                <th className="px-5 py-3">{t.common.payment}</th>
                <th className="px-5 py-3 text-right">{t.common.amountTzs}</th>
                <th className="px-5 py-3 text-right">{t.common.action}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((item) => (
                <tr key={item.id} className="hover:bg-slate-50/70">
                  <td className="px-5 py-3.5 text-xs text-slate-500 whitespace-nowrap tabular-nums">
                    {formatDate(item.incurredAt)}
                  </td>
                  <td className="px-5 py-3.5">
                    <p className="font-medium text-[#0B1F3A]">{item.title}</p>
                    {item.notes && (
                      <p className="text-xs text-slate-500">{item.notes}</p>
                    )}
                  </td>
                  <td className="px-5 py-3.5 text-slate-600">
                    {formatExpenseCategory(item.category)}
                  </td>
                  <td className="px-5 py-3.5 text-xs text-slate-600 whitespace-nowrap">
                    {formatPaymentMethod(item.paymentMethod)}
                  </td>
                  <td className="px-5 py-3.5 text-right font-mono font-semibold text-red-700 tabular-nums whitespace-nowrap">
                    -{formatTZS(item.amountTzs)}
                  </td>
                  <td className="px-5 py-3.5 text-right">
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(item)}
                      className="rounded-lg p-2 text-slate-500 transition-colors hover:bg-red-50 hover:text-red-700"
                      aria-label={tr(t.expenses.deleteExpenseLabel, { name: item.title })}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal
        open={modalOpen}
        title={t.expenses.modalTitle}
        subtitle={t.expenses.modalSubtitle}
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={handleSave} className="space-y-4">
          {formError && <AlertBanner type="error" message={formError} />}

          <div>
            <label htmlFor="exp-title" className={labelClass}>
              {t.expenses.fieldTitle}
            </label>
            <input
              id="exp-title"
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={t.expenses.fieldTitlePlaceholder}
              className={inputClass}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="exp-cat" className={labelClass}>
                {t.common.category}
              </label>
              <select
                id="exp-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className={inputClass}
              >
                {EXPENSE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {formatExpenseCategory(c)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="exp-amount" className={labelClass}>
                {t.common.amountTzs}
              </label>
              <input
                id="exp-amount"
                type="number"
                min={1}
                required
                value={amountTzs}
                onChange={(e) => setAmountTzs(e.target.value)}
                className={`${inputClass} font-mono tabular-nums`}
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="exp-method" className={labelClass}>
                {t.common.paymentMethod}
              </label>
              <select
                id="exp-method"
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
              <label htmlFor="exp-date" className={labelClass}>
                {t.common.date}
              </label>
              <input
                id="exp-date"
                type="date"
                value={incurredDate}
                onChange={(e) => setIncurredDate(e.target.value)}
                className={inputClass}
              />
            </div>
          </div>

          <div>
            <label htmlFor="exp-notes" className={labelClass}>
              {t.common.notes}{' '}
              <span className="font-normal text-slate-500">{t.common.optional}</span>
            </label>
            <input
              id="exp-notes"
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={t.expenses.fieldNotesPlaceholder}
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
              {saving ? t.common.saving : t.expenses.submitSave}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title={t.expenses.deleteTitle}
        message={tr(t.expenses.deleteMessage, {
          name: deleteTarget?.title ?? '',
          amount: formatTZS(deleteTarget?.amountTzs ?? 0),
        })}
        busy={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void handleDelete()}
      />
    </div>
  );
}

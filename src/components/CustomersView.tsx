import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Banknote, Pencil, Plus, Search, Trash2, Users } from 'lucide-react';
import { api, notifyNotificationsChanged, type CustomerRecord } from '../lib/api';
import { formatTZS } from '../shared/plans';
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

const emptyForm = {
  name: '',
  phone: '',
  email: '',
  address: '',
  debtBalanceTzs: '0',
  notes: '',
};

export function CustomersView() {
  const { t, tr, formatServerMessage } = useI18n();
  const [customers, setCustomers] = useState<CustomerRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<CustomerRecord | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [payTarget, setPayTarget] = useState<CustomerRecord | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payIdemKey, setPayIdemKey] = useState('');
  const [paying, setPaying] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<CustomerRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getCustomers();
      setCustomers(res.customers);
    } catch (err) {
      setError(err instanceof Error ? formatServerMessage(err.message) : t.customers.loadError);
    } finally {
      setLoading(false);
    }
  }, [formatServerMessage, t.customers.loadError]);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.address.toLowerCase().includes(q),
    );
  }, [customers, search]);

  const totalDebt = useMemo(
    () => customers.reduce((acc, c) => acc + c.debtBalanceTzs, 0),
    [customers],
  );

  const openCreate = () => {
    setEditing(null);
    setForm(emptyForm);
    setFormError(null);
    setModalOpen(true);
  };

  const openEdit = (c: CustomerRecord) => {
    setEditing(c);
    setForm({
      name: c.name,
      phone: c.phone,
      email: c.email,
      address: c.address,
      debtBalanceTzs: String(c.debtBalanceTzs),
      notes: c.notes,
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
        phone: form.phone.trim(),
        email: form.email.trim(),
        address: form.address.trim(),
        debtBalanceTzs: Number(form.debtBalanceTzs) || 0,
        notes: form.notes.trim(),
      };
      if (editing) {
        const res = await api.updateCustomer(editing.id, payload);
        setCustomers((prev) => prev.map((c) => (c.id === editing.id ? res.customer : c)));
      } else {
        const res = await api.createCustomer(payload);
        setCustomers((prev) => [res.customer, ...prev]);
      }
      setModalOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? formatServerMessage(err.message) : t.customers.saveError);
    } finally {
      setSaving(false);
    }
  };

  const handlePayDebt = async (e: FormEvent) => {
    e.preventDefault();
    if (!payTarget) return;
    setPaying(true);
    try {
      const res = await api.payCustomerDebt(payTarget.id, Number(payAmount), {
        idempotencyKey: payIdemKey || undefined,
      });
      setCustomers((prev) =>
        prev.map((c) => (c.id === payTarget.id ? res.customer : c)),
      );
      setPayTarget(null);
      setPayAmount('');
      setPayIdemKey('');
      notifyNotificationsChanged();
    } catch (err) {
      setError(err instanceof Error ? formatServerMessage(err.message) : t.customers.payError);
    } finally {
      setPaying(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.deleteCustomer(deleteTarget.id);
      setCustomers((prev) => prev.filter((c) => c.id !== deleteTarget.id));
      setDeleteTarget(null);
    } catch (err) {
      setError(err instanceof Error ? formatServerMessage(err.message) : t.customers.deleteError);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#0B1F3A]">
            {t.customers.title}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {tr(t.customers.summary, {
              count: customers.length,
              unit:
                customers.length === 1 ? t.common.customerSingular : t.common.customerPlural,
            })}
            <span className="font-mono font-semibold text-amber-800 tabular-nums">
              {formatTZS(totalDebt)}
            </span>
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#047857] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#065f46] whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4" />
          {t.customers.addCustomer}
        </button>
      </div>

      {error && (
        <AlertBanner type="error" message={error} onDismiss={() => setError(null)} />
      )}

      <div className="relative max-w-sm">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={t.customers.searchPlaceholder}
          className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-[#0B1F3A] focus:border-[#047857] focus:outline-none focus:ring-2 focus:ring-[#047857]/20"
        />
      </div>

      {loading ? (
        <TableSkeleton rows={5} />
      ) : customers.length === 0 ? (
        <EmptyState
          icon={<Users className="h-5 w-5" />}
          title={t.customers.emptyTitle}
          description={t.customers.emptyDesc}
          actionLabel={t.customers.emptyAction}
          onAction={openCreate}
        />
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white px-6 py-10 text-center text-sm text-slate-600">
          {t.customers.noMatches}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                <th className="px-5 py-3">{t.customers.colCustomer}</th>
                <th className="px-5 py-3">{t.common.phone}</th>
                <th className="px-5 py-3">{t.common.location}</th>
                <th className="px-5 py-3 text-right">{t.customers.colDebt}</th>
                <th className="px-5 py-3 text-right">{t.common.actions}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((c) => (
                <tr key={c.id} className="hover:bg-slate-50/70">
                  <td className="px-5 py-3.5">
                    <p className="font-medium text-[#0B1F3A]">{c.name}</p>
                    {c.email && <p className="text-xs text-slate-500">{c.email}</p>}
                  </td>
                  <td className="px-5 py-3.5 text-slate-600 whitespace-nowrap">
                    {c.phone || t.common.noData}
                  </td>
                  <td className="px-5 py-3.5 text-slate-600">
                    {c.address || t.common.noData}
                  </td>
                  <td
                    className={`px-5 py-3.5 text-right font-mono font-semibold tabular-nums whitespace-nowrap ${
                      c.debtBalanceTzs > 0 ? 'text-amber-800' : 'text-slate-500'
                    }`}
                  >
                    {formatTZS(c.debtBalanceTzs)}
                  </td>
                  <td className="px-5 py-3.5 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1">
                      {c.debtBalanceTzs > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setPayTarget(c);
                            setPayAmount(String(c.debtBalanceTzs));
                            setPayIdemKey(
                              typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
                                ? `cust-pay-${crypto.randomUUID()}`
                                : `cust-pay-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`,
                            );
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-medium text-[#047857] hover:bg-emerald-100"
                        >
                          <Banknote className="h-3.5 w-3.5" />
                          {t.customers.payDebt}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => openEdit(c)}
                        className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-[#0B1F3A]"
                        aria-label={tr(t.common.editItem, { name: c.name })}
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(c)}
                        className="rounded-lg p-2 text-slate-500 hover:bg-red-50 hover:text-red-700"
                        aria-label={tr(t.common.deleteItem, { name: c.name })}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal
        open={modalOpen}
        title={editing ? t.customers.modalEditTitle : t.customers.modalCreateTitle}
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={handleSave} className="space-y-4">
          {formError && <AlertBanner type="error" message={formError} />}
          <div>
            <label htmlFor="cust-name" className={labelClass}>
              {t.customers.fieldName}
            </label>
            <input
              id="cust-name"
              type="text"
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className={inputClass}
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="cust-phone" className={labelClass}>
                {t.customers.fieldPhone}
              </label>
              <input
                id="cust-phone"
                type="tel"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder={t.customers.fieldPhonePlaceholder}
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="cust-email" className={labelClass}>
                {t.common.email}{' '}
                <span className="font-normal text-slate-500">{t.common.optional}</span>
              </label>
              <input
                id="cust-email"
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className={inputClass}
              />
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="cust-address" className={labelClass}>
                {t.customers.fieldAddress}
              </label>
              <input
                id="cust-address"
                type="text"
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                placeholder={t.customers.fieldAddressPlaceholder}
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="cust-debt" className={labelClass}>
                {t.customers.fieldOpeningDebt}
              </label>
              <input
                id="cust-debt"
                type="number"
                min={0}
                value={form.debtBalanceTzs}
                onChange={(e) => setForm({ ...form, debtBalanceTzs: e.target.value })}
                className={`${inputClass} font-mono tabular-nums`}
              />
            </div>
          </div>
          <div>
            <label htmlFor="cust-notes" className={labelClass}>
              {t.common.notes}
            </label>
            <input
              id="cust-notes"
              type="text"
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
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
              {saving
                ? t.common.saving
                : editing
                  ? t.common.saveChanges
                  : t.customers.submitCreate}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(payTarget)}
        title={t.customers.payModalTitle}
        subtitle={
          payTarget
            ? tr(t.customers.payModalSubtitle, {
                name: payTarget.name,
                amount: formatTZS(payTarget.debtBalanceTzs),
              })
            : ''
        }
        onClose={() => setPayTarget(null)}
        maxWidth="max-w-md"
      >
        <form onSubmit={handlePayDebt} className="space-y-4">
          <div>
            <label htmlFor="debt-pay-amount" className={labelClass}>
              {t.customers.payAmountLabel}
            </label>
            <input
              id="debt-pay-amount"
              type="number"
              min={1}
              required
              value={payAmount}
              onChange={(e) => setPayAmount(e.target.value)}
              className={`${inputClass} font-mono tabular-nums`}
            />
          </div>
          <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={() => setPayTarget(null)}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700"
            >
              {t.common.cancel}
            </button>
            <button
              type="submit"
              disabled={paying}
              className="rounded-lg bg-[#047857] px-5 py-2 text-sm font-semibold text-white hover:bg-[#065f46] disabled:opacity-60"
            >
              {paying ? t.common.saving : t.customers.confirmPayment}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title={t.customers.deleteTitle}
        message={tr(t.customers.deleteMessage, { name: deleteTarget?.name ?? '' })}
        busy={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void handleDelete()}
      />
    </div>
  );
}

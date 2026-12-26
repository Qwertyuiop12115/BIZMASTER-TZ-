import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Pencil, Plus, Search, Trash2, Truck } from 'lucide-react';
import { api, type SupplierRecord } from '../lib/api';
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
  contactPerson: '',
  phone: '',
  email: '',
  category: 'Wholesale',
  notes: '',
};

export function SuppliersView() {
  const { t, tr, formatServerMessage } = useI18n();
  const [suppliers, setSuppliers] = useState<SupplierRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<SupplierRecord | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<SupplierRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getSuppliers();
      setSuppliers(res.suppliers);
    } catch (err) {
      setError(err instanceof Error ? formatServerMessage(err.message) : t.suppliers.loadError);
    } finally {
      setLoading(false);
    }
  }, [formatServerMessage, t.suppliers.loadError]);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return suppliers;
    return suppliers.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.contactPerson.toLowerCase().includes(q) ||
        s.category.toLowerCase().includes(q),
    );
  }, [suppliers, search]);

  const openCreate = () => {
    setEditing(null);
    setForm(emptyForm);
    setFormError(null);
    setModalOpen(true);
  };

  const openEdit = (s: SupplierRecord) => {
    setEditing(s);
    setForm({
      name: s.name,
      contactPerson: s.contactPerson,
      phone: s.phone,
      email: s.email,
      category: s.category,
      notes: s.notes,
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
        contactPerson: form.contactPerson.trim(),
        phone: form.phone.trim(),
        email: form.email.trim(),
        category: form.category.trim() || 'General',
        notes: form.notes.trim(),
      };
      if (editing) {
        const res = await api.updateSupplier(editing.id, payload);
        setSuppliers((prev) => prev.map((s) => (s.id === editing.id ? res.supplier : s)));
      } else {
        const res = await api.createSupplier(payload);
        setSuppliers((prev) => [res.supplier, ...prev]);
      }
      setModalOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? formatServerMessage(err.message) : t.suppliers.saveError);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.deleteSupplier(deleteTarget.id);
      setSuppliers((prev) => prev.filter((s) => s.id !== deleteTarget.id));
      setDeleteTarget(null);
    } catch (err) {
      setError(err instanceof Error ? formatServerMessage(err.message) : t.suppliers.deleteError);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#0B1F3A]">
            {t.suppliers.title}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {tr(t.suppliers.summary, {
              count: suppliers.length,
              unit:
                suppliers.length === 1 ? t.common.supplierSingular : t.common.supplierPlural,
            })}
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#047857] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#065f46] whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4" />
          {t.suppliers.addSupplier}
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
          placeholder={t.suppliers.searchPlaceholder}
          className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-[#0B1F3A] focus:border-[#047857] focus:outline-none focus:ring-2 focus:ring-[#047857]/20"
        />
      </div>

      {loading ? (
        <TableSkeleton rows={5} />
      ) : suppliers.length === 0 ? (
        <EmptyState
          icon={<Truck className="h-5 w-5" />}
          title={t.suppliers.emptyTitle}
          description={t.suppliers.emptyDesc}
          actionLabel={t.suppliers.emptyAction}
          onAction={openCreate}
        />
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white px-6 py-10 text-center text-sm text-slate-600">
          {t.suppliers.noMatches}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                <th className="px-5 py-3">{t.suppliers.colSupplier}</th>
                <th className="px-5 py-3">{t.suppliers.colContact}</th>
                <th className="px-5 py-3">{t.common.phone}</th>
                <th className="px-5 py-3">{t.common.category}</th>
                <th className="px-5 py-3 text-right">{t.common.actions}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((s) => (
                <tr key={s.id} className="hover:bg-slate-50/70">
                  <td className="px-5 py-3.5">
                    <p className="font-medium text-[#0B1F3A]">{s.name}</p>
                    {s.email && <p className="text-xs text-slate-500">{s.email}</p>}
                  </td>
                  <td className="px-5 py-3.5 text-slate-600">
                    {s.contactPerson || t.common.noData}
                  </td>
                  <td className="px-5 py-3.5 text-slate-600 whitespace-nowrap">
                    {s.phone || t.common.noData}
                  </td>
                  <td className="px-5 py-3.5 text-slate-600">{s.category}</td>
                  <td className="px-5 py-3.5 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEdit(s)}
                        className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-[#0B1F3A]"
                        aria-label={tr(t.common.editItem, { name: s.name })}
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(s)}
                        className="rounded-lg p-2 text-slate-500 hover:bg-red-50 hover:text-red-700"
                        aria-label={tr(t.common.deleteItem, { name: s.name })}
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
        title={editing ? t.suppliers.modalEditTitle : t.suppliers.modalCreateTitle}
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={handleSave} className="space-y-4">
          {formError && <AlertBanner type="error" message={formError} />}
          <div>
            <label htmlFor="sup-name" className={labelClass}>
              {t.suppliers.fieldName}
            </label>
            <input
              id="sup-name"
              type="text"
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className={inputClass}
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="sup-contact" className={labelClass}>
                {t.suppliers.fieldContact}
              </label>
              <input
                id="sup-contact"
                type="text"
                value={form.contactPerson}
                onChange={(e) => setForm({ ...form, contactPerson: e.target.value })}
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="sup-category" className={labelClass}>
                {t.common.category}
              </label>
              <input
                id="sup-category"
                type="text"
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                placeholder={t.suppliers.fieldCategoryPlaceholder}
                className={inputClass}
              />
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="sup-phone" className={labelClass}>
                {t.customers.fieldPhone}
              </label>
              <input
                id="sup-phone"
                type="tel"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder={t.customers.fieldPhonePlaceholder}
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="sup-email" className={labelClass}>
                {t.common.email}
              </label>
              <input
                id="sup-email"
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className={inputClass}
              />
            </div>
          </div>
          <div>
            <label htmlFor="sup-notes" className={labelClass}>
              {t.common.notes}
            </label>
            <input
              id="sup-notes"
              type="text"
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              placeholder={t.suppliers.fieldNotesPlaceholder}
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
                  : t.suppliers.submitCreate}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title={t.suppliers.deleteTitle}
        message={tr(t.suppliers.deleteMessage, { name: deleteTarget?.name ?? '' })}
        busy={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void handleDelete()}
      />
    </div>
  );
}

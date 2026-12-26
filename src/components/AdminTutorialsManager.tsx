import { useCallback, useRef, useState, type MouseEvent } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Loader2,
  MapPin,
  Pencil,
  Plus,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  api,
  type TutorialAnnotationPinItem,
  type TutorialCategoryKey,
  type TutorialItem,
  type TutorialStepItem,
  type TutorialTargetSectionType,
  type TutorialUpsertPayload,
  type TutorialVisualKeyType,
} from '../lib/api';
import {
  TARGET_SECTION_OPTIONS,
  TUTORIAL_CATEGORY_LABEL,
  VISUAL_KEY_OPTIONS,
} from '../shared/tutorials';
import { TutorialVisual } from './TutorialVisual';
import { IntroAudioPlayer } from './IntroAudioPlayer';

function emptyForm(): TutorialUpsertPayload {
  return {
    title: '',
    featureTag: '',
    shortDescription: '',
    category: 'mwanzo',
    visualKey: 'dashboard',
    targetSection: 'dashboard',
    targetLabel: 'Fungua Sehemu Hii',
    estimatedMinutes: 3,
    meaning: '',
    importance: '',
    steps: [
      {
        title: 'Hatua ya kwanza',
        instruction: '',
        highlightLabel: '',
      },
    ],
    exampleScenario: '',
    exampleOutcome: '',
    tips: [''],
    mistakes: [''],
    isPublished: true,
    isFeatured: false,
  };
}

async function resizeImageFileToDataUrl(file: File): Promise<string> {
  if (!['image/png', 'image/jpeg', 'image/jpg', 'image/webp'].includes(file.type)) {
    throw new Error('Tumia picha ya PNG, JPG au WEBP pekee.');
  }
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Imeshindikana kusoma picha hii.'));
      el.src = objectUrl;
    });
    const maxW = 1400;
    const scale = img.width > maxW ? maxW / img.width : 1;
    const w = Math.max(1, Math.round(img.width * scale));
    const h = Math.max(1, Math.round(img.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Kivinjari kimeshindwa kuchakata picha.');
    ctx.drawImage(img, 0, 0, w, h);
    const preferredMime = file.type === 'image/png' ? 'image/png' : 'image/webp';
    let dataUrl = canvas.toDataURL(preferredMime, 0.86);
    if (dataUrl.length > 3_400_000) {
      dataUrl = canvas.toDataURL('image/jpeg', 0.78);
    }
    if (dataUrl.length > 3_500_000) {
      throw new Error('Picha bado ni kubwa mno (upeo ni 2.5MB). Tumia picha ndogo zaidi.');
    }
    return dataUrl;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

interface AdminTutorialsManagerProps {
  tutorials: TutorialItem[];
  onDataUpdated: (items: TutorialItem[]) => void;
  onPreviewTutorial: (tutorial: TutorialItem) => void;
}

export function AdminTutorialsManager({
  tutorials,
  onDataUpdated,
  onPreviewTutorial,
}: AdminTutorialsManagerProps) {
  const [busyId, setBusyId] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  // Add / Edit modal
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState<TutorialUpsertPayload>(emptyForm());
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Image Manager modal
  const [imageTutorial, setImageTutorial] = useState<TutorialItem | null>(null);
  const [imageSlot, setImageSlot] = useState<'cover' | number>('cover');
  const [imgCaption, setImgCaption] = useState('');
  const [imgDataUrl, setImgDataUrl] = useState('');
  const [imgPins, setImgPins] = useState<TutorialAnnotationPinItem[]>([]);
  const [pinLabelDraft, setPinLabelDraft] = useState('');
  const [imgUploading, setImgUploading] = useState(false);
  const [imgError, setImgError] = useState<string | null>(null);
  const previewContainerRef = useRef<HTMLDivElement | null>(null);

  const openCreateModal = () => {
    setEditingId(null);
    setForm(emptyForm());
    setFormError(null);
    setEditorOpen(true);
  };

  const openEditModal = (t: TutorialItem) => {
    setEditingId(t.id);
    setForm({
      title: t.title,
      featureTag: t.featureTag,
      shortDescription: t.shortDescription,
      category: t.category,
      visualKey: t.visualKey,
      targetSection: t.targetSection,
      targetLabel: t.targetLabel,
      estimatedMinutes: t.estimatedMinutes,
      meaning: t.meaning,
      importance: t.importance,
      steps: t.steps.length > 0 ? t.steps.map((s) => ({ ...s })) : [{ title: '', instruction: '', highlightLabel: '' }],
      exampleScenario: t.exampleScenario,
      exampleOutcome: t.exampleOutcome,
      tips: t.tips.length > 0 ? [...t.tips] : [''],
      mistakes: t.mistakes.length > 0 ? [...t.mistakes] : [''],
      isPublished: t.isPublished,
      isFeatured: t.isFeatured,
    });
    setFormError(null);
    setEditorOpen(true);
  };

  const handleSaveTutorial = async () => {
    setFormError(null);
    const cleanSteps: TutorialStepItem[] = form.steps
      .map((s) => ({
        title: s.title.trim(),
        instruction: s.instruction.trim(),
        highlightLabel: s.highlightLabel.trim(),
      }))
      .filter((s) => s.title && s.instruction);

    if (form.title.trim().length < 2 || form.shortDescription.trim().length < 2) {
      setFormError('Tafadhali weka jina la somo na maelezo mafupi.');
      return;
    }
    if (cleanSteps.length === 0) {
      setFormError('Tafadhali weka angalau hatua moja yenye kichwa na maelezo.');
      return;
    }

    const payload: TutorialUpsertPayload = {
      ...form,
      title: form.title.trim(),
      featureTag: form.featureTag.trim(),
      shortDescription: form.shortDescription.trim(),
      meaning: form.meaning.trim(),
      importance: form.importance.trim(),
      exampleScenario: form.exampleScenario.trim(),
      exampleOutcome: form.exampleOutcome.trim(),
      steps: cleanSteps,
      tips: form.tips.map((x) => x.trim()).filter(Boolean),
      mistakes: form.mistakes.map((x) => x.trim()).filter(Boolean),
    };

    setSaving(true);
    try {
      const res = editingId
        ? await api.updateAdminTutorial(editingId, payload)
        : await api.createAdminTutorial(payload);
      onDataUpdated(res.tutorials);
      setEditorOpen(false);
      setFeedback({
        type: 'success',
        text: editingId ? 'Somo limehaririwa na kuhifadhiwa.' : 'Somo jipya limeongezwa.',
      });
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Imeshindikana kuhifadhi somo.');
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePublish = async (t: TutorialItem) => {
    setBusyId(t.id);
    setFeedback(null);
    try {
      const res = await api.updateAdminTutorial(t.id, { isPublished: !t.isPublished });
      onDataUpdated(res.tutorials);
      setFeedback({
        type: 'success',
        text: !t.isPublished
          ? `Somo "${t.title}" limechapishwa kwa wateja.`
          : `Somo "${t.title}" limefichwa kwa muda.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Imeshindikana kubadili hali ya kuchapisha.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleMove = async (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= tutorials.length) return;
    const nextOrder = tutorials.slice();
    const [moved] = nextOrder.splice(index, 1);
    nextOrder.splice(target, 0, moved!);
    setBusyId(moved!.id);
    setFeedback(null);
    try {
      const res = await api.reorderAdminTutorials(nextOrder.map((i) => i.id));
      onDataUpdated(res.tutorials);
      setFeedback({ type: 'success', text: 'Mpangilio wa masomo umesasishwa.' });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Imeshindikana kupanga upya masomo.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (id: number) => {
    setBusyId(id);
    setFeedback(null);
    try {
      const res = await api.deleteAdminTutorial(id);
      onDataUpdated(res.tutorials);
      setConfirmDeleteId(null);
      setFeedback({ type: 'success', text: 'Somo limefutwa.' });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Imeshindikana kufuta somo.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const syncImageSlot = useCallback((tut: TutorialItem, slot: 'cover' | number) => {
    setImageSlot(slot);
    setImgError(null);
    const stepIdx = slot === 'cover' ? null : slot;
    const existing = tut.images.find((im) => im.stepIndex === stepIdx);
    if (existing) {
      setImgCaption(existing.caption);
      setImgDataUrl(existing.imageDataUrl);
      setImgPins(existing.annotations.map((p) => ({ ...p })));
    } else {
      setImgCaption('');
      setImgDataUrl('');
      setImgPins([]);
    }
  }, []);

  const openImageManager = (tut: TutorialItem) => {
    setImageTutorial(tut);
    syncImageSlot(tut, 'cover');
  };

  const handleSelectImageFile = async (file: File | null) => {
    if (!file) return;
    setImgError(null);
    try {
      const resized = await resizeImageFileToDataUrl(file);
      setImgDataUrl(resized);
    } catch (err) {
      setImgError(err instanceof Error ? err.message : 'Imeshindikana kuchakata picha.');
    }
  };

  const handleImageCanvasClick = (e: MouseEvent<HTMLDivElement>) => {
    if (!imgDataUrl || !previewContainerRef.current) return;
    const rect = previewContainerRef.current.getBoundingClientRect();
    const xPercent = Math.round(((e.clientX - rect.left) / rect.width) * 100);
    const yPercent = Math.round(((e.clientY - rect.top) / rect.height) * 100);
    if (imgPins.length >= 12) return;
    const nextNum = imgPins.length + 1;
    setImgPins((prev) => [
      ...prev,
      {
        number: nextNum,
        xPercent: Math.max(4, Math.min(96, xPercent)),
        yPercent: Math.max(6, Math.min(94, yPercent)),
        label: pinLabelDraft.trim() || `Hatua ${nextNum}`,
      },
    ]);
    setPinLabelDraft('');
  };

  const handleSaveImage = async () => {
    if (!imageTutorial) return;
    if (!imgDataUrl) {
      setImgError('Tafadhali chagua picha (PNG, JPG au WEBP) kwanza.');
      return;
    }
    setImgUploading(true);
    setImgError(null);
    try {
      const stepIndex = imageSlot === 'cover' ? null : imageSlot;
      const res = await api.uploadAdminTutorialImage(imageTutorial.id, {
        stepIndex,
        caption: imgCaption.trim(),
        annotations: imgPins,
        imageDataUrl: imgDataUrl,
      });
      onDataUpdated(res.tutorials);
      const refreshed = res.tutorials.find((t) => t.id === imageTutorial.id) ?? null;
      setImageTutorial(refreshed);
      setFeedback({ type: 'success', text: 'Picha ya mafunzo imehifadhiwa.' });
    } catch (err) {
      setImgError(err instanceof Error ? err.message : 'Imeshindikana kupakia picha.');
    } finally {
      setImgUploading(false);
    }
  };

  const handleRemoveSlotImage = async () => {
    if (!imageTutorial) return;
    const stepIndex = imageSlot === 'cover' ? null : imageSlot;
    const existing = imageTutorial.images.find((im) => im.stepIndex === stepIndex);
    if (!existing) return;
    setImgUploading(true);
    setImgError(null);
    try {
      const res = await api.deleteAdminTutorialImage(imageTutorial.id, existing.id);
      onDataUpdated(res.tutorials);
      const refreshed = res.tutorials.find((t) => t.id === imageTutorial.id) ?? null;
      setImageTutorial(refreshed);
      if (refreshed) syncImageSlot(refreshed, imageSlot);
      setFeedback({ type: 'success', text: 'Picha imeondolewa; somo litatumia visual walkthrough.' });
    } catch (err) {
      setImgError(err instanceof Error ? err.message : 'Imeshindikana kuondoa picha.');
    } finally {
      setImgUploading(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
        <div>
          <h3 className="text-lg font-bold text-[#0B1F3A]">Usimamizi wa Masomo (Admin)</h3>
          <p className="mt-0.5 text-xs text-slate-600">
            Ongeza masomo, hariri maelezo, pakia screenshots zenye namba/alama, panga mpangilio na uchapishe au ufiche somo.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#047857] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#065f46]"
        >
          <Plus className="h-4 w-4" />
          Ongeza Somo Jipya
        </button>
      </div>

      {/* Summary Stats from PostgreSQL */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-3.5">
          <p className="text-[11px] font-medium text-slate-500">Jumla ya Masomo</p>
          <p className="mt-1 font-mono text-xl font-bold text-[#0B1F3A] tabular-nums">
            {tutorials.length}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-3.5">
          <p className="text-[11px] font-medium text-slate-500">Yaliyochapishwa</p>
          <p className="mt-1 font-mono text-xl font-bold text-[#047857] tabular-nums">
            {tutorials.filter((t) => t.isPublished).length}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-3.5">
          <p className="text-[11px] font-medium text-slate-500">Yaliyofichwa</p>
          <p className="mt-1 font-mono text-xl font-bold text-amber-800 tabular-nums">
            {tutorials.filter((t) => !t.isPublished).length}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-3.5">
          <p className="text-[11px] font-medium text-slate-500">Picha Zilizopakiwa</p>
          <p className="mt-1 font-mono text-xl font-bold text-[#0B1F3A] tabular-nums">
            {tutorials.reduce((sum, t) => sum + t.images.length, 0)}
          </p>
        </div>
      </div>

      {/* Static Swahili Intro Audio Preview */}
      <IntroAudioPlayer uiLanguage="sw" />

      {feedback && (
        <div
          className={`flex items-center justify-between rounded-lg border px-4 py-2.5 text-xs font-medium ${
            feedback.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-red-200 bg-red-50 text-red-800'
          }`}
        >
          <span>{feedback.text}</span>
          <button type="button" onClick={() => setFeedback(null)} aria-label="Funga">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Lessons List */}
      <div className="space-y-2.5">
        {tutorials.map((tut, idx) => {
          const coverImg = tut.images.find((im) => im.stepIndex === null) ?? null;
          const isBusy = busyId === tut.id;

          return (
            <div
              key={tut.id}
              className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3.5 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex shrink-0 flex-col gap-0.5">
                  <button
                    type="button"
                    disabled={idx === 0 || isBusy}
                    onClick={() => void handleMove(idx, -1)}
                    className="rounded border border-slate-200 p-1 text-slate-600 hover:bg-slate-50 disabled:opacity-30"
                    title="Pandisha juu"
                    aria-label="Pandisha juu"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === tutorials.length - 1 || isBusy}
                    onClick={() => void handleMove(idx, 1)}
                    className="rounded border border-slate-200 p-1 text-slate-600 hover:bg-slate-50 disabled:opacity-30"
                    title="Shusha chini"
                    aria-label="Shusha chini"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="h-14 w-24 shrink-0 overflow-hidden rounded-lg border border-slate-200">
                  <TutorialVisual
                    visualKey={tut.visualKey}
                    compact
                    uploadedImage={coverImg}
                  />
                </div>

                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
                    <span className="rounded bg-[#0B1F3A] px-1.5 py-0.5 text-white">
                      #{idx + 1}
                    </span>
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 text-slate-600">
                      {TUTORIAL_CATEGORY_LABEL[tut.category]}
                    </span>
                    {tut.isPublished ? (
                      <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[#047857]">
                        Imechapishwa
                      </span>
                    ) : (
                      <span className="rounded bg-amber-50 px-1.5 py-0.5 text-amber-800">
                        Imefichwa
                      </span>
                    )}
                    {tut.images.length > 0 && (
                      <span className="inline-flex items-center gap-0.5 rounded bg-blue-50 px-1.5 py-0.5 text-blue-800">
                        <ImageIcon className="h-3 w-3" /> {tut.images.length} picha
                      </span>
                    )}
                  </div>
                  <p className="mt-1 truncate text-sm font-bold text-[#0B1F3A]">{tut.title}</p>
                  <p className="truncate text-xs text-slate-500">{tut.steps.length} hatua</p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 sm:shrink-0">
                <button
                  type="button"
                  onClick={() => onPreviewTutorial(tut)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <Eye className="h-3.5 w-3.5" />
                  Angalia
                </button>
                <button
                  type="button"
                  onClick={() => openImageManager(tut)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-[#0B1F3A] hover:bg-slate-50"
                >
                  <ImageIcon className="h-3.5 w-3.5" />
                  Picha
                </button>
                <button
                  type="button"
                  onClick={() => openEditModal(tut)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-[#0B1F3A] hover:bg-slate-50"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  Hariri
                </button>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => void handleTogglePublish(tut)}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold ${
                    tut.isPublished
                      ? 'border border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
                      : 'bg-[#047857] text-white hover:bg-[#065f46]'
                  }`}
                >
                  {tut.isPublished ? (
                    <>
                      <EyeOff className="h-3.5 w-3.5" /> Ficha
                    </>
                  ) : (
                    <>
                      <Eye className="h-3.5 w-3.5" /> Chapisha
                    </>
                  )}
                </button>
                {confirmDeleteId === tut.id ? (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleDelete(tut.id)}
                      className="rounded-lg bg-red-700 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-red-800"
                    >
                      Thibitisha
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(null)}
                      className="rounded-lg border border-slate-300 px-2 py-1.5 text-xs font-semibold text-slate-600"
                    >
                      Ghairi
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(tut.id)}
                    className="rounded-lg border border-red-200 bg-red-50 p-1.5 text-red-700 hover:bg-red-100"
                    title="Futa somo"
                    aria-label="Futa somo"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Add / Edit Lesson Modal */}
      {editorOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1F3A]/60 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-lg font-bold text-[#0B1F3A]">
                {editingId ? 'Hariri Somo' : 'Ongeza Somo Jipya'}
              </h3>
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
                aria-label="Funga"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 space-y-4">
              {formError && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
                  {formError}
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700">Jina la Somo</label>
                  <input
                    type="text"
                    value={form.title}
                    onChange={(e) => setForm({ ...form, title: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Lebo ya Kipengele (mf. Products)
                  </label>
                  <input
                    type="text"
                    value={form.featureTag}
                    onChange={(e) => setForm({ ...form, featureTag: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Category</label>
                  <select
                    value={form.category}
                    onChange={(e) =>
                      setForm({ ...form, category: e.target.value as TutorialCategoryKey })
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  >
                    {Object.entries(TUTORIAL_CATEGORY_LABEL).map(([k, label]) => (
                      <option key={k} value={k}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Visual Walkthrough ya Msingi
                  </label>
                  <select
                    value={form.visualKey}
                    onChange={(e) =>
                      setForm({ ...form, visualKey: e.target.value as TutorialVisualKeyType })
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  >
                    {VISUAL_KEY_OPTIONS.map((v) => (
                      <option key={v.key} value={v.key}>
                        {v.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Sehemu ya App (Kitufe cha Kwenda)
                  </label>
                  <select
                    value={form.targetSection}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        targetSection: e.target.value as TutorialTargetSectionType,
                      })
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  >
                    {TARGET_SECTION_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">Maelezo Mafupi</label>
                <textarea
                  rows={2}
                  value={form.shortDescription}
                  onChange={(e) => setForm({ ...form, shortDescription: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Maana ya Kipengele
                  </label>
                  <textarea
                    rows={3}
                    value={form.meaning}
                    onChange={(e) => setForm({ ...form, meaning: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Umuhimu katika Biashara
                  </label>
                  <textarea
                    rows={3}
                    value={form.importance}
                    onChange={(e) => setForm({ ...form, importance: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              {/* Steps Builder */}
              <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-[#0B1F3A]">
                    Hatua za Somo ({form.steps.length})
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setForm({
                        ...form,
                        steps: [...form.steps, { title: '', instruction: '', highlightLabel: '' }],
                      })
                    }
                    className="text-xs font-semibold text-[#047857] hover:underline"
                  >
                    + Ongeza Hatua
                  </button>
                </div>
                {form.steps.map((step, i) => (
                  <div key={i} className="space-y-1.5 rounded-lg border border-slate-200 bg-white p-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-[#0B1F3A]">Hatua #{i + 1}</span>
                      {form.steps.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setForm({
                              ...form,
                              steps: form.steps.filter((_, idx) => idx !== i),
                            })
                          }
                          className="text-[11px] text-red-600 hover:underline"
                        >
                          Ondoa
                        </button>
                      )}
                    </div>
                    <input
                      type="text"
                      placeholder="Kichwa cha hatua"
                      value={step.title}
                      onChange={(e) => {
                        const next = form.steps.slice();
                        next[i] = { ...step, title: e.target.value };
                        setForm({ ...form, steps: next });
                      }}
                      className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs"
                    />
                    <textarea
                      rows={2}
                      placeholder="Maelezo ya hatua hii..."
                      value={step.instruction}
                      onChange={(e) => {
                        const next = form.steps.slice();
                        next[i] = { ...step, instruction: e.target.value };
                        setForm({ ...form, steps: next });
                      }}
                      className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs"
                    />
                  </div>
                ))}
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Mfano wa Vitendo (Hali Halisi)
                  </label>
                  <textarea
                    rows={2}
                    value={form.exampleScenario}
                    onChange={(e) => setForm({ ...form, exampleScenario: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Matokeo ya Mfano
                  </label>
                  <textarea
                    rows={2}
                    value={form.exampleOutcome}
                    onChange={(e) => setForm({ ...form, exampleOutcome: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Vidokezo (kila mstari mmoja)
                  </label>
                  <textarea
                    rows={3}
                    value={form.tips.join('\n')}
                    onChange={(e) => setForm({ ...form, tips: e.target.value.split('\n') })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Makosa ya Kuepuka (kila mstari mmoja)
                  </label>
                  <textarea
                    rows={3}
                    value={form.mistakes.join('\n')}
                    onChange={(e) => setForm({ ...form, mistakes: e.target.value.split('\n') })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-4">
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700">
                  <input
                    type="checkbox"
                    checked={form.isPublished}
                    onChange={(e) => setForm({ ...form, isPublished: e.target.checked })}
                    className="h-4 w-4 accent-[#047857]"
                  />
                  Chapisha somo hili kwa wateja
                </label>
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700">
                  <input
                    type="checkbox"
                    checked={form.isFeatured}
                    onChange={(e) => setForm({ ...form, isFeatured: e.target.checked })}
                    className="h-4 w-4 accent-[#047857]"
                  />
                  Onyesha kama Somo Muhimu (Featured)
                </label>
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-2 border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
              >
                Ghairi
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSaveTutorial()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#047857] px-5 py-2 text-xs font-semibold text-white hover:bg-[#065f46] disabled:opacity-60"
              >
                {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Hifadhi Somo
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Screenshot / Image Upload & Annotation Modal */}
      {imageTutorial && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1F3A]/60 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-[#047857]">
                  Picha za Mafunzo &amp; Alama
                </p>
                <h3 className="text-lg font-bold text-[#0B1F3A]">{imageTutorial.title}</h3>
              </div>
              <button
                type="button"
                onClick={() => setImageTutorial(null)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
                aria-label="Funga"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 space-y-4">
              {/* Slot Picker */}
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => syncImageSlot(imageTutorial, 'cover')}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                    imageSlot === 'cover'
                      ? 'bg-[#0B1F3A] text-white'
                      : 'border border-slate-200 bg-slate-50 text-slate-700'
                  }`}
                >
                  Picha Kuu (Cover)
                </button>
                {imageTutorial.steps.map((st, idx) => (
                  <button
                    key={st.title}
                    type="button"
                    onClick={() => syncImageSlot(imageTutorial, idx)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                      imageSlot === idx
                        ? 'bg-[#047857] text-white'
                        : 'border border-slate-200 bg-slate-50 text-slate-700'
                    }`}
                  >
                    Hatua {idx + 1}
                    {imageTutorial.images.some((im) => im.stepIndex === idx) ? ' ✓' : ''}
                  </button>
                ))}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Pakia Screenshot Halisi (PNG, JPG au WEBP)
                </label>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) => void handleSelectImageFile(e.target.files?.[0] ?? null)}
                  className="mt-1.5 block w-full rounded-lg border border-slate-300 px-3 py-2 text-xs file:mr-3 file:rounded-md file:border-0 file:bg-emerald-50 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-[#047857]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Maelezo ya Picha (Caption ya Kiswahili)
                </label>
                <input
                  type="text"
                  value={imgCaption}
                  onChange={(e) => setImgCaption(e.target.value)}
                  placeholder="mf. Bonyeza kitufe cha Scan Barcode chini ya jina la bidhaa."
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
              </div>

              {/* Interactive Annotation Pin Placer */}
              {imgDataUrl && (
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#0B1F3A]">
                      <MapPin className="h-3.5 w-3.5 text-[#dc2626]" />
                      Bonyeza juu ya picha kuweka namba ya alama:
                    </span>
                    <input
                      type="text"
                      value={pinLabelDraft}
                      onChange={(e) => setPinLabelDraft(e.target.value)}
                      placeholder="Lebo fupi ya alama inayofuata (hiari)"
                      className="flex-1 min-w-[180px] rounded border border-slate-300 px-2.5 py-1 text-xs"
                    />
                  </div>
                  <div
                    ref={previewContainerRef}
                    onClick={handleImageCanvasClick}
                    className="relative cursor-crosshair overflow-hidden rounded-xl border border-slate-300 bg-slate-900"
                  >
                    <img
                      src={imgDataUrl}
                      alt="Hakiki ya screenshot"
                      className="max-h-80 w-full object-contain"
                    />
                    {imgPins.map((pin) => (
                      <div
                        key={`${pin.number}-${pin.xPercent}-${pin.yPercent}`}
                        className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2"
                        style={{ left: `${pin.xPercent}%`, top: `${pin.yPercent}%` }}
                      >
                        <div className="flex flex-col items-center">
                          <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#dc2626] text-[11px] font-bold text-white ring-2 ring-white">
                            {pin.number}
                          </span>
                          {pin.label && (
                            <span className="mt-0.5 rounded bg-[#0B1F3A]/90 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                              {pin.label}
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                  {imgPins.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      {imgPins.map((pin, idx) => (
                        <button
                          key={`rm-${idx}`}
                          type="button"
                          onClick={() =>
                            setImgPins((prev) =>
                              prev
                                .filter((_, i) => i !== idx)
                                .map((p, i) => ({ ...p, number: i + 1 })),
                            )
                          }
                          className="inline-flex items-center gap-1 rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-red-50 hover:text-red-700"
                        >
                          #{pin.number} {pin.label} <X className="h-3 w-3" />
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {imgError && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
                  {imgError}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4">
                <div>
                  {imageTutorial.images.some(
                    (im) => im.stepIndex === (imageSlot === 'cover' ? null : imageSlot),
                  ) && (
                    <button
                      type="button"
                      disabled={imgUploading}
                      onClick={() => void handleRemoveSlotImage()}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-100"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Ondoa Picha
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setImageTutorial(null)}
                    className="rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-semibold text-slate-700"
                  >
                    Funga
                  </button>
                  <button
                    type="button"
                    disabled={imgUploading || !imgDataUrl}
                    onClick={() => void handleSaveImage()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#047857] px-4 py-2 text-xs font-semibold text-white hover:bg-[#065f46] disabled:opacity-50"
                  >
                    {imgUploading ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Upload className="h-3.5 w-3.5" />
                    )}
                    Hifadhi Picha
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

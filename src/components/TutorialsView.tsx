import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Circle,
  ExternalLink,
  Lightbulb,
  Loader2,
  Search,
  Settings2,
  Sparkles,
} from 'lucide-react';
import { api, type TutorialCategoryKey, type TutorialItem } from '../lib/api';
import { TUTORIAL_CATEGORIES, TUTORIAL_CATEGORY_LABEL } from '../shared/tutorials';
import { TutorialVisual } from './TutorialVisual';
import { AdminTutorialsManager } from './AdminTutorialsManager';
import { IntroAudioPlayer } from './IntroAudioPlayer';
import type { NavSection } from './AppShell';

interface TutorialsViewProps {
  isAdmin: boolean;
  onNavigate: (section: NavSection) => void;
  defaultAdminMode?: boolean;
}

export function TutorialsView({
  isAdmin,
  onNavigate,
  defaultAdminMode = false,
}: TutorialsViewProps) {
  const [tutorials, setTutorials] = useState<TutorialItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [adminMode, setAdminMode] = useState(Boolean(isAdmin && defaultAdminMode));

  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<TutorialCategoryKey | 'zote'>('zote');
  const [progressFilter, setProgressFilter] = useState<'zote' | 'bado' | 'tayari'>('zote');

  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [activeStepIndex, setActiveStepIndex] = useState(0);
  const [savingProgress, setSavingProgress] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = isAdmin && adminMode
        ? await api.getAdminTutorials()
        : await api.getTutorials();
      setTutorials(data.tutorials);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Imeshindikana kupakia mafunzo kwa sasa. Tafadhali jaribu tena.',
      );
    } finally {
      setLoading(false);
    }
  }, [adminMode, isAdmin]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const selectedTutorial = useMemo(
    () => (selectedId ? tutorials.find((t) => t.id === selectedId) ?? null : null),
    [selectedId, tutorials],
  );

  const persistProgress = useCallback(
    async (
      tutorial: TutorialItem,
      completedSteps: number[],
      lastStepIndex: number,
      isCompleted?: boolean,
    ) => {
      const computedDone =
        typeof isCompleted === 'boolean'
          ? isCompleted
          : tutorial.steps.length > 0 && completedSteps.length >= tutorial.steps.length;

      // Optimistic local state update
      setTutorials((prev) =>
        prev.map((item) =>
          item.id === tutorial.id
            ? {
                ...item,
                progress: {
                  completedSteps,
                  lastStepIndex,
                  isCompleted: computedDone,
                  updatedAt: new Date().toISOString(),
                },
              }
            : item,
        ),
      );

      setSavingProgress(true);
      try {
        const res = await api.saveTutorialProgress(tutorial.id, {
          completedSteps,
          lastStepIndex,
          isCompleted: computedDone,
        });
        setTutorials((prev) =>
          prev.map((item) =>
            item.id === tutorial.id ? { ...item, progress: res.progress } : item,
          ),
        );
      } catch {
        // Keep optimistic UI without crashing learner experience
      } finally {
        setSavingProgress(false);
      }
    },
    [],
  );

  const openTutorial = useCallback((tutorial: TutorialItem) => {
    setSelectedId(tutorial.id);
    const savedStep = tutorial.progress.lastStepIndex;
    const safeIdx =
      savedStep >= 0 && savedStep < tutorial.steps.length ? savedStep : 0;
    setActiveStepIndex(safeIdx);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const visibleTutorials = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tutorials.filter((item) => {
      if (!adminMode && !item.isPublished) return false;
      if (categoryFilter !== 'zote' && item.category !== categoryFilter) return false;
      if (progressFilter === 'tayari' && !item.progress.isCompleted) return false;
      if (progressFilter === 'bado' && item.progress.isCompleted) return false;
      if (!q) return true;
      const haystack = [
        item.title,
        item.featureTag,
        item.shortDescription,
        item.meaning,
        item.importance,
        TUTORIAL_CATEGORY_LABEL[item.category],
        ...item.steps.map((s) => `${s.title} ${s.instruction}`),
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [adminMode, categoryFilter, progressFilter, searchQuery, tutorials]);

  const publishedTutorials = useMemo(
    () => tutorials.filter((t) => t.isPublished),
    [tutorials],
  );
  const completedCount = useMemo(
    () => publishedTutorials.filter((t) => t.progress.isCompleted).length,
    [publishedTutorials],
  );
  const overallPct =
    publishedTutorials.length > 0
      ? Math.round((completedCount / publishedTutorials.length) * 100)
      : 0;

  // Lesson Detail View
  if (selectedTutorial) {
    const listForNav = tutorials.filter((t) => adminMode || t.isPublished);
    const currentIdx = listForNav.findIndex((t) => t.id === selectedTutorial.id);
    const prevTutorial = currentIdx > 0 ? listForNav[currentIdx - 1] ?? null : null;
    const nextTutorial =
      currentIdx >= 0 && currentIdx < listForNav.length - 1
        ? listForNav[currentIdx + 1] ?? null
        : null;

    const completedSteps = selectedTutorial.progress.completedSteps;
    const isLessonDone = selectedTutorial.progress.isCompleted;
    const activeStep =
      selectedTutorial.steps[activeStepIndex] ?? selectedTutorial.steps[0]!;
    const stepSpecificImg =
      selectedTutorial.images.find((im) => im.stepIndex === activeStepIndex) ??
      selectedTutorial.images.find((im) => im.stepIndex === null) ??
      null;

    const handleToggleStep = (idx: number) => {
      const exists = completedSteps.includes(idx);
      const nextSteps = exists
        ? completedSteps.filter((n) => n !== idx)
        : [...completedSteps, idx].sort((a, b) => a - b);
      void persistProgress(selectedTutorial, nextSteps, idx);
    };

    const handleCompleteLesson = () => {
      const allSteps = selectedTutorial.steps.map((_, i) => i);
      void persistProgress(
        selectedTutorial,
        allSteps,
        Math.max(0, selectedTutorial.steps.length - 1),
        true,
      );
    };

    return (
      <div className="mx-auto max-w-5xl space-y-6">
        {/* Top Action Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setSelectedId(null)}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            <ArrowLeft className="h-4 w-4" />
            Rudi kwenye Mafunzo
          </button>

          <div className="flex flex-wrap items-center gap-2">
            {isLessonDone ? (
              <span className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-50 px-3 py-2 text-xs font-semibold text-[#047857]">
                <CheckCircle2 className="h-4 w-4" />
                Somo Limekamilika
              </span>
            ) : (
              <button
                type="button"
                onClick={handleCompleteLesson}
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs font-semibold text-[#047857] hover:bg-emerald-100"
              >
                <CheckCircle2 className="h-4 w-4" />
                Kamilisha Somo
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setSelectedId(null);
                onNavigate(selectedTutorial.targetSection);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#047857] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#065f46]"
            >
              {selectedTutorial.targetLabel}
              <ExternalLink className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Title Header Card */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
            <span className="rounded-md bg-[#0B1F3A] px-2.5 py-1 text-white">
              Somo #{currentIdx >= 0 ? currentIdx + 1 : selectedTutorial.sortOrder}
            </span>
            <span className="rounded-md bg-slate-100 px-2.5 py-1 text-slate-700">
              {TUTORIAL_CATEGORY_LABEL[selectedTutorial.category]}
            </span>
            {selectedTutorial.featureTag && (
              <span className="rounded-md bg-emerald-50 px-2.5 py-1 text-[#047857]">
                {selectedTutorial.featureTag}
              </span>
            )}
            {!selectedTutorial.isPublished && (
              <span className="rounded-md bg-amber-100 px-2.5 py-1 text-amber-900">
                Imefichwa (Admin Preview)
              </span>
            )}
          </div>

          <h2 className="mt-3 text-xl font-bold text-[#0B1F3A] sm:text-2xl">
            {selectedTutorial.title}
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            {selectedTutorial.shortDescription}
          </p>

          <div className="mt-4 flex flex-wrap items-center gap-4 text-xs text-slate-500">
            <span>
              Hatua zilizokamilika: <strong className="text-[#0B1F3A]">{completedSteps.length} / {selectedTutorial.steps.length}</strong>
            </span>
            <span>Muda: Takriban dakika {selectedTutorial.estimatedMinutes}</span>
            {savingProgress && <span className="text-[#047857]">Inahifadhi maendeleo...</span>}
          </div>
        </div>

        {/* Visual Walkthrough / Real Screenshot Showcase */}
        <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-bold uppercase tracking-wide text-[#0B1F3A]">
              Mwongozo wa Picha · Hatua {activeStepIndex + 1}: {activeStep.title}
            </p>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={activeStepIndex === 0}
                onClick={() => setActiveStepIndex((i) => Math.max(0, i - 1))}
                className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
              </button>
              <span className="text-xs font-semibold text-slate-600">
                {activeStepIndex + 1}/{selectedTutorial.steps.length}
              </span>
              <button
                type="button"
                disabled={activeStepIndex >= selectedTutorial.steps.length - 1}
                onClick={() => {
                  const nextIdx = Math.min(selectedTutorial.steps.length - 1, activeStepIndex + 1);
                  if (!completedSteps.includes(activeStepIndex)) {
                    handleToggleStep(activeStepIndex);
                  }
                  setActiveStepIndex(nextIdx);
                }}
                className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
              >
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <TutorialVisual
            visualKey={selectedTutorial.visualKey}
            activeStep={activeStepIndex}
            uploadedImage={stepSpecificImg}
          />

          <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-sm leading-relaxed text-emerald-950">
            <strong className="font-bold">Hatua {activeStepIndex + 1}:</strong>{' '}
            {activeStep.instruction}
          </div>
        </div>

        {/* Meaning & Business Importance */}
        <div className="grid gap-4 md:grid-cols-2">
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <h3 className="text-sm font-bold uppercase tracking-wide text-[#0B1F3A]">
              Maana ya Kipengele Hiki
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-700">
              {selectedTutorial.meaning}
            </p>
          </div>
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-5">
            <h3 className="text-sm font-bold uppercase tracking-wide text-emerald-950">
              Umuhimu Wake katika Biashara
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-700">
              {selectedTutorial.importance}
            </p>
          </div>
        </div>

        {/* Interactive Step-by-Step Checklist + Practical Example */}
        <div className="grid gap-5 lg:grid-cols-3">
          <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-5 lg:col-span-2">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-bold text-[#0B1F3A]">
                Jinsi ya Kutumia Hatua kwa Hatua
              </h3>
              <span className="text-xs font-medium text-slate-500">
                Bonyeza hatua kuiona kwenye picha
              </span>
            </div>

            <div className="space-y-2.5">
              {selectedTutorial.steps.map((step, idx) => {
                const isDone = completedSteps.includes(idx);
                const isCurrent = idx === activeStepIndex;
                return (
                  <div
                    key={`${step.title}-${idx}`}
                    className={`rounded-lg border p-3.5 transition ${
                      isCurrent
                        ? 'border-[#047857] bg-emerald-50/40'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <button
                        type="button"
                        onClick={() => handleToggleStep(idx)}
                        className="mt-0.5 shrink-0 text-[#047857]"
                        aria-label={isDone ? 'Ondoa alama ya kukamilika' : 'Weka alama ya kukamilika'}
                      >
                        {isDone ? (
                          <CheckCircle2 className="h-5 w-5" />
                        ) : (
                          <Circle className="h-5 w-5 text-slate-300 hover:text-emerald-600" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setActiveStepIndex(idx);
                          void persistProgress(selectedTutorial, completedSteps, idx);
                        }}
                        className="min-w-0 flex-1 text-left"
                      >
                        <p className="flex flex-wrap items-center gap-2 text-sm font-bold text-[#0B1F3A]">
                          <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#dc2626] text-[11px] font-bold text-white">
                            {idx + 1}
                          </span>
                          <span>{step.title}</span>
                        </p>
                        <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                          {step.instruction}
                        </p>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="space-y-4">
            {/* Practical TZ Example */}
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-5">
              <h3 className="text-sm font-bold text-emerald-950">
                Mfano wa Vitendo (Tanzania)
              </h3>
              <p className="mt-2 text-[11px] font-bold uppercase tracking-wide text-emerald-800">
                Hali Halisi
              </p>
              <p className="mt-1 text-sm leading-relaxed text-slate-700">
                {selectedTutorial.exampleScenario}
              </p>
              <p className="mt-3 text-[11px] font-bold uppercase tracking-wide text-emerald-800">
                Matokeo
              </p>
              <p className="mt-1 text-sm leading-relaxed text-slate-700">
                {selectedTutorial.exampleOutcome}
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <h3 className="text-sm font-bold text-[#0B1F3A]">Fanya Mazoezi Sasa</h3>
              <p className="mt-1 text-xs text-slate-600">
                Fungua sehemu hii moja kwa moja kwenye BIZMASTER TZ.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSelectedId(null);
                  onNavigate(selectedTutorial.targetSection);
                }}
                className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#047857] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#065f46]"
              >
                {selectedTutorial.targetLabel}
                <ExternalLink className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Tips & Common Mistakes */}
        <div className="grid gap-4 md:grid-cols-2">
          <div className="rounded-xl border border-blue-200 bg-blue-50/40 p-5">
            <h3 className="flex items-center gap-2 text-sm font-bold text-[#0B1F3A]">
              <Lightbulb className="h-4 w-4 text-blue-700" />
              Vidokezo Muhimu
            </h3>
            <ul className="mt-3 space-y-2 text-xs leading-relaxed text-slate-700">
              {selectedTutorial.tips.map((tip, i) => (
                <li key={i} className="flex items-start gap-2">
                  <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-blue-600" />
                  <span>{tip}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-xl border border-amber-200 bg-amber-50/40 p-5">
            <h3 className="flex items-center gap-2 text-sm font-bold text-amber-950">
              <AlertTriangle className="h-4 w-4 text-amber-700" />
              Makosa ya Kuepuka
            </h3>
            <ul className="mt-3 space-y-2 text-xs leading-relaxed text-slate-700">
              {selectedTutorial.mistakes.map((m, i) => (
                <li key={i} className="flex items-start gap-2">
                  <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-600" />
                  <span>{m}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Bottom Prev / Next Navigation */}
        <div className="flex flex-col gap-3 border-t border-slate-200 pt-4 sm:flex-row sm:items-center sm:justify-between">
          {prevTutorial ? (
            <button
              type="button"
              onClick={() => openTutorial(prevTutorial)}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-left text-xs font-semibold text-[#0B1F3A] hover:bg-slate-50"
            >
              <ArrowLeft className="h-4 w-4 shrink-0" />
              <span className="truncate">Somo Lililopita: {prevTutorial.title}</span>
            </button>
          ) : (
            <span />
          )}

          {nextTutorial && (
            <button
              type="button"
              onClick={() => {
                if (!isLessonDone) {
                  handleCompleteLesson();
                }
                openTutorial(nextTutorial);
              }}
              className="inline-flex items-center justify-end gap-2 rounded-lg bg-[#0B1F3A] px-4 py-2.5 text-right text-xs font-semibold text-white hover:bg-[#132c50]"
            >
              <span className="truncate">Somo Linalofuata: {nextTutorial.title}</span>
              <ArrowRight className="h-4 w-4 shrink-0" />
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Welcome Hero Banner */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-1.5 rounded-md bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-[#047857]">
              <BookOpen className="h-3.5 w-3.5" />
              Interactive Visual Tutorials · Kiswahili
            </div>
            <h2 className="mt-2.5 text-xl font-extrabold tracking-tight text-[#0B1F3A] sm:text-2xl">
              KARIBU KWENYE MAFUNZO YA BIZMASTER TZ
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Jifunze jinsi ya kutumia kila kipengele cha BIZMASTER TZ kwa picha zenye alama, maelezo mafupi ya Kiswahili na mifano halisi ya biashara za Tanzania — hatua kwa hatua kwenye simu au kompyuta.
            </p>
          </div>

          <div className="w-full max-w-xs space-y-2 rounded-xl border border-emerald-200 bg-emerald-50/50 p-4">
            <div className="flex items-center justify-between text-xs font-bold text-[#0B1F3A]">
              <span>Maendeleo Yako</span>
              <span className="text-[#047857]">
                {completedCount}/{publishedTutorials.length} ({overallPct}%)
              </span>
            </div>
            <div className="h-2.5 overflow-hidden rounded-full bg-white ring-1 ring-emerald-200">
              <div
                className="h-full rounded-full bg-[#047857] transition-all"
                style={{ width: `${overallPct}%` }}
              />
            </div>
            <p className="text-[11px] text-slate-600">
              {completedCount === publishedTutorials.length && publishedTutorials.length > 0
                ? 'Hongera! Umemaliza masomo yote.'
                : 'Maendeleo yako yanahifadhiwa moja kwa moja kwenye akaunti yako.'}
            </p>
          </div>
        </div>

        {/* Admin View Switcher */}
        {isAdmin && (
          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={() => setAdminMode(false)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
                !adminMode
                  ? 'bg-[#0B1F3A] text-white'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <BookOpen className="h-3.5 w-3.5" />
              Mwonekano wa Kujifunza
            </button>
            <button
              type="button"
              onClick={() => setAdminMode(true)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
                adminMode
                  ? 'bg-[#047857] text-white'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Settings2 className="h-3.5 w-3.5" />
              Simamia Masomo (Admin)
            </button>
          </div>
        )}
      </div>

      {/* Error */}
      {error && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => void loadData()}
            className="rounded-lg bg-red-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-800"
          >
            Jaribu Tena
          </button>
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white py-16 text-sm text-slate-600">
          <Loader2 className="h-5 w-5 animate-spin text-[#047857]" />
          Inapakia masomo ya BIZMASTER TZ...
        </div>
      ) : isAdmin && adminMode ? (
        <AdminTutorialsManager
          tutorials={tutorials}
          onDataUpdated={(items) => setTutorials(items)}
          onPreviewTutorial={(tut) => openTutorial(tut)}
        />
      ) : (
        <>
          {/* Free Swahili Audio Overview */}
          <IntroAudioPlayer uiLanguage="sw" />

          {/* Search & Category Filters */}
          <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
            <div className="flex flex-col gap-3 md:flex-row md:items-center">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Tafuta somo... mf. bidhaa, barcode, mauzo, madeni, WhatsApp, AI"
                  className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-9 pr-3 text-sm text-slate-800 placeholder:text-slate-400 focus:border-[#047857] focus:outline-none focus:ring-2 focus:ring-emerald-100"
                />
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: 'zote', label: 'Zote' },
                    { id: 'bado', label: 'Bado' },
                    { id: 'tayari', label: 'Yaliyokamilika' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setProgressFilter(opt.id)}
                    className={`rounded-lg px-3 py-2 text-xs font-semibold transition ${
                      progressFilter === opt.id
                        ? 'bg-[#0B1F3A] text-white'
                        : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-3">
              {TUTORIAL_CATEGORIES.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setCategoryFilter(cat.id)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    categoryFilter === cat.id
                      ? 'bg-[#047857] text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>
          </div>

          {/* Lessons Card Grid */}
          {visibleTutorials.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white px-6 py-12 text-center">
              <p className="text-sm font-semibold text-[#0B1F3A]">
                Hakuna somo lililopatikana kwa utafutaji huo.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setCategoryFilter('zote');
                  setProgressFilter('zote');
                }}
                className="mt-3 rounded-lg bg-[#047857] px-4 py-2 text-xs font-semibold text-white hover:bg-[#065f46]"
              >
                Onyesha Masomo Yote
              </button>
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {visibleTutorials.map((item, idx) => {
                const coverImg = item.images.find((im) => im.stepIndex === null) ?? null;
                const doneSteps = item.progress.completedSteps.length;
                const totalSteps = item.steps.length;
                const pct =
                  totalSteps > 0 ? Math.round((doneSteps / totalSteps) * 100) : 0;
                const isDone = item.progress.isCompleted;
                const hasStarted = doneSteps > 0;

                return (
                  <article
                    key={item.id}
                    className="group flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white transition hover:border-[#047857]"
                  >
                    <button
                      type="button"
                      onClick={() => openTutorial(item)}
                      className="relative block w-full overflow-hidden text-left"
                    >
                      <TutorialVisual
                        visualKey={item.visualKey}
                        compact
                        uploadedImage={coverImg}
                      />
                      <div className="pointer-events-none absolute left-2.5 top-2.5 flex items-center gap-1.5">
                        <span className="rounded bg-[#0B1F3A]/90 px-2 py-0.5 text-[11px] font-bold text-white shadow">
                          #{item.sortOrder || idx + 1}
                        </span>
                        {item.isFeatured && (
                          <span className="inline-flex items-center gap-1 rounded bg-[#047857]/95 px-2 py-0.5 text-[10px] font-semibold text-white shadow">
                            <Sparkles className="h-3 w-3" /> Muhimu
                          </span>
                        )}
                      </div>
                      {isDone && (
                        <span className="pointer-events-none absolute right-2.5 top-2.5 inline-flex items-center gap-1 rounded bg-emerald-600 px-2 py-0.5 text-[11px] font-semibold text-white shadow">
                          <CheckCircle2 className="h-3 w-3" /> Imekamilika
                        </span>
                      )}
                    </button>

                    <div className="flex flex-1 flex-col p-4">
                      <p className="text-[11px] font-semibold text-[#047857]">
                        {TUTORIAL_CATEGORY_LABEL[item.category]}
                        {item.featureTag ? ` · ${item.featureTag}` : ''}
                      </p>
                      <h3 className="mt-1 text-base font-bold leading-snug text-[#0B1F3A] group-hover:text-[#047857]">
                        {item.title}
                      </h3>
                      <p className="mt-1.5 flex-1 text-xs leading-relaxed text-slate-600">
                        {item.shortDescription}
                      </p>

                      <div className="mt-4">
                        <div className="flex items-center justify-between text-[11px] text-slate-500">
                          <span>
                            Hatua: {doneSteps}/{totalSteps}
                          </span>
                          <span>Dakika {item.estimatedMinutes}</span>
                        </div>
                        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-100">
                          <div
                            className="h-full rounded-full bg-[#047857] transition-all"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => openTutorial(item)}
                        className={`mt-4 inline-flex w-full items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-xs font-semibold transition ${
                          isDone
                            ? 'border border-emerald-200 bg-emerald-50 text-[#047857] hover:bg-emerald-100'
                            : 'bg-[#047857] text-white hover:bg-[#065f46]'
                        }`}
                      >
                        {isDone
                          ? 'Rudia Somo'
                          : hasStarted
                            ? 'Endelea Kujifunza'
                            : 'Anza Kujifunza'}
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}

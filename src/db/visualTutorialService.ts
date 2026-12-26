import { asc, eq, and } from 'drizzle-orm';
import { db } from './index.ts';
import { tutorialImages, tutorialProgress, tutorials } from './schema.ts';
import {
  INITIAL_TUTORIAL_SEEDS,
  type TutorialAnnotationPin,
  type TutorialCategory,
  type TutorialStep,
  type TutorialTargetSection,
  type TutorialVisualKey,
} from '../shared/tutorials.ts';

const SAFE_IMAGE_DATA_URL_REGEX = /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/;
const MAX_IMAGE_DATA_URL_LENGTH = 3_500_000; // ~2.5 MB decoded image

let seedPromise: Promise<void> | null = null;

function parseJsonArray<T>(raw: string, fallback: T[]): T[] {
  try {
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as T[]) : fallback;
  } catch {
    return fallback;
  }
}

export function sanitizeImageDataUrl(raw: string): { mimeType: string; dataUrl: string } | { error: string } {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { error: 'Tafadhali chagua picha halali (PNG, JPG au WEBP).' };
  }
  if (trimmed.length > MAX_IMAGE_DATA_URL_LENGTH) {
    return { error: 'Picha ni kubwa mno (upeo ni 2.5MB). Tafadhali punguza ukubwa wa picha.' };
  }
  const match = SAFE_IMAGE_DATA_URL_REGEX.exec(trimmed);
  if (!match) {
    return { error: 'Aina ya picha hairuhusiwi. Tumia PNG, JPG au WEBP pekee.' };
  }
  const ext = match[1] === 'jpg' ? 'jpeg' : match[1]!;
  return { mimeType: `image/${ext}`, dataUrl: trimmed };
}

export async function ensureTutorialsSeeded(): Promise<void> {
  if (!seedPromise) {
    seedPromise = (async () => {
      const existing = await db
        .select({ id: tutorials.id, slug: tutorials.slug })
        .from(tutorials);
      const existingSlugs = new Set(existing.map((r) => r.slug));

      // Seed missing initial lessons without overwriting admin edits
      for (const seed of INITIAL_TUTORIAL_SEEDS) {
        if (!existingSlugs.has(seed.slug)) {
          await db
            .insert(tutorials)
            .values({
              slug: seed.slug,
              sortOrder: seed.sortOrder,
              title: seed.title,
              featureTag: seed.featureTag,
              shortDescription: seed.shortDescription,
              category: seed.category,
              visualKey: seed.visualKey,
              targetSection: seed.targetSection,
              targetLabel: seed.targetLabel,
              estimatedMinutes: seed.estimatedMinutes,
              meaning: seed.meaning,
              importance: seed.importance,
              stepsJson: JSON.stringify(seed.steps),
              exampleScenario: seed.exampleScenario,
              exampleOutcome: seed.exampleOutcome,
              tipsJson: JSON.stringify(seed.tips),
              mistakesJson: JSON.stringify(seed.mistakes),
              isPublished: true,
              isFeatured: seed.isFeatured,
            })
            .onConflictDoNothing({ target: tutorials.slug });
        }
      }
    })().catch((err) => {
      seedPromise = null;
      throw err;
    });
  }
  return seedPromise;
}

export interface HydratedTutorialImage {
  id: number;
  tutorialId: number;
  stepIndex: number | null;
  caption: string;
  annotations: TutorialAnnotationPin[];
  mimeType: string;
  imageDataUrl: string;
  sortOrder: number;
  updatedAt: string;
}

export interface HydratedTutorialProgress {
  completedSteps: number[];
  lastStepIndex: number;
  isCompleted: boolean;
  updatedAt: string | null;
}

export interface HydratedTutorial {
  id: number;
  slug: string;
  sortOrder: number;
  title: string;
  featureTag: string;
  shortDescription: string;
  category: TutorialCategory;
  visualKey: TutorialVisualKey;
  targetSection: TutorialTargetSection;
  targetLabel: string;
  estimatedMinutes: number;
  meaning: string;
  importance: string;
  steps: TutorialStep[];
  exampleScenario: string;
  exampleOutcome: string;
  tips: string[];
  mistakes: string[];
  isPublished: boolean;
  isFeatured: boolean;
  images: HydratedTutorialImage[];
  progress: HydratedTutorialProgress;
  updatedAt: string;
}

function hydrateRow(
  row: typeof tutorials.$inferSelect,
  imgs: (typeof tutorialImages.$inferSelect)[],
  prog: typeof tutorialProgress.$inferSelect | undefined,
): HydratedTutorial {
  const steps = parseJsonArray<TutorialStep>(row.stepsJson, []);
  const tips = parseJsonArray<string>(row.tipsJson, []);
  const mistakes = parseJsonArray<string>(row.mistakesJson, []);
  const completedStepsRaw = prog ? parseJsonArray<number>(prog.completedStepsJson, []) : [];
  const completedSteps = Array.from(
    new Set(completedStepsRaw.filter((n) => Number.isInteger(n) && n >= 0 && n < steps.length)),
  ).sort((a, b) => a - b);

  return {
    id: row.id,
    slug: row.slug,
    sortOrder: row.sortOrder,
    title: row.title,
    featureTag: row.featureTag,
    shortDescription: row.shortDescription,
    category: row.category as TutorialCategory,
    visualKey: row.visualKey as TutorialVisualKey,
    targetSection: row.targetSection as TutorialTargetSection,
    targetLabel: row.targetLabel,
    estimatedMinutes: row.estimatedMinutes,
    meaning: row.meaning,
    importance: row.importance,
    steps,
    exampleScenario: row.exampleScenario,
    exampleOutcome: row.exampleOutcome,
    tips,
    mistakes,
    isPublished: row.isPublished,
    isFeatured: row.isFeatured,
    images: imgs
      .slice()
      .sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id)
      .map((img) => ({
        id: img.id,
        tutorialId: img.tutorialId,
        stepIndex: img.stepIndex,
        caption: img.caption,
        annotations: parseJsonArray<TutorialAnnotationPin>(img.annotationsJson, []),
        mimeType: img.mimeType,
        imageDataUrl: img.imageDataUrl,
        sortOrder: img.sortOrder,
        updatedAt: img.updatedAt.toISOString(),
      })),
    progress: {
      completedSteps,
      lastStepIndex: prog?.lastStepIndex ?? 0,
      isCompleted: Boolean(prog?.isCompleted),
      updatedAt: prog?.updatedAt ? prog.updatedAt.toISOString() : null,
    },
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function listTutorialsForUser(options: {
  userId: number | null;
  includeUnpublished: boolean;
}) {
  await ensureTutorialsSeeded();

  const rows = options.includeUnpublished
    ? await db.select().from(tutorials).orderBy(asc(tutorials.sortOrder), asc(tutorials.id))
    : await db
        .select()
        .from(tutorials)
        .where(eq(tutorials.isPublished, true))
        .orderBy(asc(tutorials.sortOrder), asc(tutorials.id));

  const allImages = await db
    .select()
    .from(tutorialImages)
    .orderBy(asc(tutorialImages.sortOrder), asc(tutorialImages.id));

  const imagesByTutorial = new Map<number, (typeof tutorialImages.$inferSelect)[]>();
  for (const img of allImages) {
    const list = imagesByTutorial.get(img.tutorialId) ?? [];
    list.push(img);
    imagesByTutorial.set(img.tutorialId, list);
  }

  const progByTutorial = new Map<number, typeof tutorialProgress.$inferSelect>();
  if (options.userId) {
    const progs = await db
      .select()
      .from(tutorialProgress)
      .where(eq(tutorialProgress.userId, options.userId));
    for (const p of progs) {
      progByTutorial.set(p.tutorialId, p);
    }
  }

  const items = rows.map((row) =>
    hydrateRow(row, imagesByTutorial.get(row.id) ?? [], progByTutorial.get(row.id)),
  );

  const publishedCount = items.filter((i) => i.isPublished).length;
  const completedCount = items.filter((i) => i.progress.isCompleted).length;
  return {
    tutorials: items,
    summary: {
      total: items.length,
      publishedCount,
      completedCount,
    },
  };
}

export async function saveUserTutorialProgress(input: {
  userId: number;
  tutorialId: number;
  completedSteps: number[];
  lastStepIndex: number;
  isCompleted?: boolean;
}) {
  await ensureTutorialsSeeded();
  const [tut] = await db
    .select({ id: tutorials.id, stepsJson: tutorials.stepsJson })
    .from(tutorials)
    .where(eq(tutorials.id, input.tutorialId))
    .limit(1);

  if (!tut) {
    return { ok: false as const, status: 404 as const, error: 'Somo halijapatikana.' };
  }

  const steps = parseJsonArray<TutorialStep>(tut.stepsJson, []);
  const cleanSteps = Array.from(
    new Set(
      input.completedSteps.filter((n) => Number.isInteger(n) && n >= 0 && n < steps.length),
    ),
  ).sort((a, b) => a - b);
  const safeLastStep = Math.max(0, Math.min(Math.max(0, steps.length - 1), input.lastStepIndex));
  const computedDone =
    typeof input.isCompleted === 'boolean'
      ? input.isCompleted
      : steps.length > 0 && cleanSteps.length >= steps.length;

  const existing = await db
    .select({ id: tutorialProgress.id })
    .from(tutorialProgress)
    .where(
      and(
        eq(tutorialProgress.userId, input.userId),
        eq(tutorialProgress.tutorialId, input.tutorialId),
      ),
    )
    .limit(1);

  if (existing.length > 0) {
    await db
      .update(tutorialProgress)
      .set({
        completedStepsJson: JSON.stringify(cleanSteps),
        lastStepIndex: safeLastStep,
        isCompleted: computedDone,
        updatedAt: new Date(),
      })
      .where(eq(tutorialProgress.id, existing[0]!.id));
  } else {
    await db.insert(tutorialProgress).values({
      userId: input.userId,
      tutorialId: input.tutorialId,
      completedStepsJson: JSON.stringify(cleanSteps),
      lastStepIndex: safeLastStep,
      isCompleted: computedDone,
    });
  }

  return {
    ok: true as const,
    progress: {
      completedSteps: cleanSteps,
      lastStepIndex: safeLastStep,
      isCompleted: computedDone,
      updatedAt: new Date().toISOString(),
    },
  };
}

function slugifyTitle(raw: string): string {
  const base = raw
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return base || `somo-${Date.now()}`;
}

export interface UpsertTutorialInput {
  slug?: string;
  title: string;
  featureTag?: string;
  shortDescription: string;
  category: TutorialCategory;
  visualKey: TutorialVisualKey;
  targetSection: TutorialTargetSection;
  targetLabel?: string;
  estimatedMinutes?: number;
  meaning: string;
  importance: string;
  steps: TutorialStep[];
  exampleScenario: string;
  exampleOutcome: string;
  tips: string[];
  mistakes: string[];
  isPublished?: boolean;
  isFeatured?: boolean;
  adminEmail: string;
}

export async function createTutorialAdmin(input: UpsertTutorialInput) {
  await ensureTutorialsSeeded();
  const baseSlug = slugifyTitle(input.slug?.trim() || input.title);
  let finalSlug = baseSlug;
  const dup = await db
    .select({ id: tutorials.id })
    .from(tutorials)
    .where(eq(tutorials.slug, finalSlug))
    .limit(1);
  if (dup.length > 0) {
    finalSlug = `${baseSlug}-${Math.floor(Math.random() * 900 + 100)}`;
  }

  const all = await db.select({ sortOrder: tutorials.sortOrder }).from(tutorials);
  const maxOrder = all.reduce((max, row) => Math.max(max, row.sortOrder), 0);

  const [created] = await db
    .insert(tutorials)
    .values({
      slug: finalSlug,
      sortOrder: maxOrder + 1,
      title: input.title.trim(),
      featureTag: (input.featureTag ?? '').trim(),
      shortDescription: input.shortDescription.trim(),
      category: input.category,
      visualKey: input.visualKey,
      targetSection: input.targetSection,
      targetLabel: (input.targetLabel ?? 'Fungua Sehemu Hii').trim() || 'Fungua Sehemu Hii',
      estimatedMinutes: Math.max(1, Math.min(60, Math.round(input.estimatedMinutes ?? 3))),
      meaning: input.meaning.trim(),
      importance: input.importance.trim(),
      stepsJson: JSON.stringify(input.steps),
      exampleScenario: input.exampleScenario.trim(),
      exampleOutcome: input.exampleOutcome.trim(),
      tipsJson: JSON.stringify(input.tips),
      mistakesJson: JSON.stringify(input.mistakes),
      isPublished: input.isPublished ?? true,
      isFeatured: input.isFeatured ?? false,
      updatedByEmail: input.adminEmail,
    })
    .returning();

  return { ok: true as const, tutorialId: created!.id };
}

export async function updateTutorialAdmin(id: number, input: Partial<UpsertTutorialInput>) {
  await ensureTutorialsSeeded();
  const [existing] = await db.select().from(tutorials).where(eq(tutorials.id, id)).limit(1);
  if (!existing) {
    return { ok: false as const, status: 404 as const, error: 'Somo halijapatikana.' };
  }

  await db
    .update(tutorials)
    .set({
      title: input.title !== undefined ? input.title.trim() : existing.title,
      featureTag: input.featureTag !== undefined ? input.featureTag.trim() : existing.featureTag,
      shortDescription:
        input.shortDescription !== undefined
          ? input.shortDescription.trim()
          : existing.shortDescription,
      category: input.category !== undefined ? input.category : existing.category,
      visualKey: input.visualKey !== undefined ? input.visualKey : existing.visualKey,
      targetSection:
        input.targetSection !== undefined ? input.targetSection : existing.targetSection,
      targetLabel:
        input.targetLabel !== undefined
          ? input.targetLabel.trim() || 'Fungua Sehemu Hii'
          : existing.targetLabel,
      estimatedMinutes:
        input.estimatedMinutes !== undefined
          ? Math.max(1, Math.min(60, Math.round(input.estimatedMinutes)))
          : existing.estimatedMinutes,
      meaning: input.meaning !== undefined ? input.meaning.trim() : existing.meaning,
      importance: input.importance !== undefined ? input.importance.trim() : existing.importance,
      stepsJson:
        input.steps !== undefined ? JSON.stringify(input.steps) : existing.stepsJson,
      exampleScenario:
        input.exampleScenario !== undefined
          ? input.exampleScenario.trim()
          : existing.exampleScenario,
      exampleOutcome:
        input.exampleOutcome !== undefined
          ? input.exampleOutcome.trim()
          : existing.exampleOutcome,
      tipsJson: input.tips !== undefined ? JSON.stringify(input.tips) : existing.tipsJson,
      mistakesJson:
        input.mistakes !== undefined ? JSON.stringify(input.mistakes) : existing.mistakesJson,
      isPublished:
        input.isPublished !== undefined ? input.isPublished : existing.isPublished,
      isFeatured: input.isFeatured !== undefined ? input.isFeatured : existing.isFeatured,
      updatedByEmail: input.adminEmail ?? existing.updatedByEmail,
      updatedAt: new Date(),
    })
    .where(eq(tutorials.id, id));

  return { ok: true as const };
}

export async function deleteTutorialAdmin(id: number) {
  const [deleted] = await db
    .delete(tutorials)
    .where(eq(tutorials.id, id))
    .returning({ id: tutorials.id });
  if (!deleted) {
    return { ok: false as const, status: 404 as const, error: 'Somo halijapatikana.' };
  }
  return { ok: true as const };
}

export async function reorderTutorialsAdmin(orderedIds: number[], adminEmail: string) {
  await ensureTutorialsSeeded();
  const uniqueIds = Array.from(new Set(orderedIds.filter((n) => Number.isInteger(n) && n > 0)));
  if (uniqueIds.length === 0) {
    return { ok: false as const, status: 400 as const, error: 'Orodha ya mpangilio ni tupu.' };
  }

  await db.transaction(async (tx) => {
    for (let i = 0; i < uniqueIds.length; i++) {
      await tx
        .update(tutorials)
        .set({ sortOrder: i + 1, updatedByEmail: adminEmail, updatedAt: new Date() })
        .where(eq(tutorials.id, uniqueIds[i]!));
    }
  });

  return { ok: true as const };
}

export async function addOrReplaceTutorialImageAdmin(input: {
  tutorialId: number;
  imageId?: number;
  stepIndex: number | null;
  caption: string;
  annotations: TutorialAnnotationPin[];
  imageDataUrl: string;
  adminEmail: string;
}) {
  await ensureTutorialsSeeded();
  const [tut] = await db
    .select({ id: tutorials.id })
    .from(tutorials)
    .where(eq(tutorials.id, input.tutorialId))
    .limit(1);
  if (!tut) {
    return { ok: false as const, status: 404 as const, error: 'Somo halijapatikana.' };
  }

  const sanitized = sanitizeImageDataUrl(input.imageDataUrl);
  if ('error' in sanitized) {
    return { ok: false as const, status: 400 as const, error: sanitized.error };
  }

  const cleanAnnotations = input.annotations
    .slice(0, 12)
    .map((pin, idx) => ({
      number: Number.isInteger(pin.number) && pin.number > 0 ? pin.number : idx + 1,
      xPercent: Math.max(4, Math.min(96, Number(pin.xPercent) || 50)),
      yPercent: Math.max(6, Math.min(94, Number(pin.yPercent) || 50)),
      label: String(pin.label ?? '').trim().slice(0, 120),
    }));

  if (input.imageId) {
    const [updated] = await db
      .update(tutorialImages)
      .set({
        stepIndex: input.stepIndex,
        caption: input.caption.trim().slice(0, 240),
        annotationsJson: JSON.stringify(cleanAnnotations),
        mimeType: sanitized.mimeType,
        imageDataUrl: sanitized.dataUrl,
        uploadedByEmail: input.adminEmail,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(tutorialImages.id, input.imageId),
          eq(tutorialImages.tutorialId, input.tutorialId),
        ),
      )
      .returning({ id: tutorialImages.id });
    if (!updated) {
      return { ok: false as const, status: 404 as const, error: 'Picha haijapatikana.' };
    }
    return { ok: true as const, imageId: updated.id };
  }

  // If uploading for a slot (cover=null or specific stepIndex), replace existing slot cleanly
  const existing = await db
    .select()
    .from(tutorialImages)
    .where(eq(tutorialImages.tutorialId, input.tutorialId));
  const sameSlot = existing.find((img) => img.stepIndex === input.stepIndex);

  if (sameSlot) {
    await db
      .update(tutorialImages)
      .set({
        caption: input.caption.trim().slice(0, 240),
        annotationsJson: JSON.stringify(cleanAnnotations),
        mimeType: sanitized.mimeType,
        imageDataUrl: sanitized.dataUrl,
        uploadedByEmail: input.adminEmail,
        updatedAt: new Date(),
      })
      .where(eq(tutorialImages.id, sameSlot.id));
    return { ok: true as const, imageId: sameSlot.id };
  }

  const [inserted] = await db
    .insert(tutorialImages)
    .values({
      tutorialId: input.tutorialId,
      stepIndex: input.stepIndex,
      caption: input.caption.trim().slice(0, 240),
      annotationsJson: JSON.stringify(cleanAnnotations),
      mimeType: sanitized.mimeType,
      imageDataUrl: sanitized.dataUrl,
      sortOrder: input.stepIndex === null ? 0 : input.stepIndex + 1,
      uploadedByEmail: input.adminEmail,
    })
    .returning({ id: tutorialImages.id });

  return { ok: true as const, imageId: inserted!.id };
}

export async function deleteTutorialImageAdmin(tutorialId: number, imageId: number) {
  const [deleted] = await db
    .delete(tutorialImages)
    .where(and(eq(tutorialImages.id, imageId), eq(tutorialImages.tutorialId, tutorialId)))
    .returning({ id: tutorialImages.id });
  if (!deleted) {
    return { ok: false as const, status: 404 as const, error: 'Picha haijapatikana.' };
  }
  return { ok: true as const };
}

import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { z } from 'zod';
import { createServer as createViteServer } from 'vite';
import {
  isAdminConfigured,
  isAdminToken,
  requireAdmin,
  requireAuth,
  type AuthRequest,
} from './src/middleware/auth.ts';
import firebaseConfig from './firebase-applet-config.json';
import {
  countActiveStaff,
  countProducts,
  createBatchSaleAtomic,
  createCustomer,
  createExpense,
  createProduct,
  createSaleAtomic,
  createSupplier,
  deleteCustomer,
  deleteExpense,
  deleteProduct,
  deleteSaleAtomic,
  deleteSupplier,
  getBusinessContextByUid,
  getDailyClosingSummary,
  getDashboardSummary,
  getOrCreateUser,
  getProductByBarcode,
  getUserByNormalizedPhone,
  importProductsBatch,
  inviteStaffMember,
  listCustomers,
  listExpenses,
  listProducts,
  listSales,
  listStaffMembers,
  listSuppliers,
  normalizeTzPhoneForAuth,
  recordCustomerDebtPayment,
  removeStaffMember,
  restockProductAtomic,
  setPendingUpgradePlan,
  setupBusinessWithFreePlan,
  updateBusinessProfile,
  updateCustomer,
  updateProduct,
  updateStaffStatus,
  updateSupplier,
  updateUserFullName,
  updateUserLanguage,
  updateUserPhone,
} from './src/db/service.ts';
import { adminAuth } from './src/lib/firebase-admin.ts';
import {
  approvePendingUpgrade,
  deleteAdminBroadcast,
  deleteAdminBusiness,
  deleteAdminUser,
  getAdminBusinessDetail,
  getAdminOverview,
  getAdminPlatformMetrics,
  listAdminAuthUsers,
  listAdminBroadcastHistory,
  listAdminBusinesses,
  listAdminSubscriptionsAndPayments,
  listAdminUsers,
  rejectPendingPayment,
  rejectPendingUpgrade,
  sendAdminBroadcast,
  setAdminAuthUserDisabled,
  syncAdminAuthUsersToDb,
  updateAdminBusiness,
  updateAdminBusinessSubscription,
  updateAdminUser,
  verifyPendingPayment,
} from './src/db/adminService.ts';
import {
  emitNotification,
  getCustomerDebtStatement,
  getTotalDebtPaymentsCollected,
  linkExistingCreditSaleToDebtAtomic,
  listDebtPayments,
  listDebts,
  listNotifications,
  listUnlinkedCreditSales,
  markAllNotificationsRead,
  markNotificationRead,
  recordDebtPaymentAtomic,
} from './src/db/debtAndNotificationService.ts';
import {
  buildBusinessAnalysisContext,
  clearAiConversationMessages,
  createAiConversation,
  deleteAiConversation,
  getAiConversationWithMessages,
  listAiConversations,
  recordAiMessageUsed,
  saveAiExchange,
} from './src/db/aiService.ts';
import {
  AI_MODEL,
  AI_PROVIDER,
  generateBizmasterAiReply,
  MAX_AI_MESSAGE_CHARS,
} from './src/lib/serverGemini.ts';
import { db } from './src/db/index.ts';
import {
  addOrReplaceTutorialImageAdmin,
  createTutorialAdmin,
  deleteTutorialAdmin,
  deleteTutorialImageAdmin,
  listTutorialsForUser,
  reorderTutorialsAdmin,
  saveUserTutorialProgress,
  updateTutorialAdmin,
} from './src/db/visualTutorialService.ts';
import { PLAN_BY_CODE, SUBSCRIPTION_PLANS, type PlanCode } from './src/shared/plans.ts';
import {
  getStakabaConfigStatus,
  initiateStakabaCollection,
  isValidStakabaReference,
  normalizeTanzanianMsisdn,
  STAKABA_NETWORKS,
  StakabaError,
  verifyStakabaWebhookSignature,
} from './src/lib/stakaba.ts';
import {
  attachStakabaReference,
  cancelPendingStakabaPayment,
  createManualHaloPesaPayment,
  createPendingStakabaPayment,
  listBusinessSubscriptionPayments,
  markStakabaPaymentFailedLocal,
  recordWebhookEventIdempotent,
  updateWebhookEventResult,
  verifyAndSettleStakabaPayment,
} from './src/db/stakabaPaymentService.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const SAFE_LOGO_REGEX = /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/;

function sanitizeLogo(value: unknown): string | null {
  if (typeof value !== 'string' || value.trim() === '') return null;
  const trimmed = value.trim();
  if (trimmed.length > 1_400_000) return null;
  return SAFE_LOGO_REGEX.test(trimmed) ? trimmed : null;
}

const businessSchema = z.object({
  name: z.string().trim().min(2, 'Business name must be at least 2 characters.').max(120),
  category: z.string().trim().min(2, 'Select a business category.').max(100),
  phone: z.string().trim().min(6, 'Enter a valid phone number.').max(30),
  location: z.string().trim().min(2, 'Enter your business location.').max(160),
  logoDataUrl: z.string().nullable().optional(),
});

const productSchema = z.object({
  name: z.string().trim().min(1, 'Product name is required.').max(140),
  sku: z.string().trim().max(60).optional().default(''),
  barcode: z.string().trim().max(80).nullable().optional().default(null),
  category: z.string().trim().max(80).optional().default('General'),
  unit: z.string().trim().max(30).optional().default('pcs'),
  buyingPriceTzs: z.coerce.number().int().min(0).max(1_000_000_000).default(0),
  sellingPriceTzs: z.coerce.number().int().min(1, 'Selling price must be greater than 0.').max(1_000_000_000),
  stockQty: z.coerce.number().int().min(0).max(1_000_000).default(0),
  lowStockThreshold: z.coerce.number().int().min(0).max(100_000).default(5),
});

const batchSaleSchema = z.object({
  items: z
    .array(
      z.object({
        productId: z.coerce.number().int().positive().nullable().optional().default(null),
        itemName: z.string().trim().min(1, 'Item name is required.').max(140),
        quantity: z.coerce.number().int().min(1, 'Quantity must be at least 1.').max(100_000),
        unitPriceTzs: z.coerce.number().int().min(1, 'Unit price must be greater than 0.').max(1_000_000_000),
      }),
    )
    .min(1, 'Add at least one item to complete the sale.')
    .max(100),
  customerId: z.coerce.number().int().positive().nullable().optional().default(null),
  paymentMethod: z.string().trim().min(1).max(40).default('Cash'),
  paymentStatus: z.enum(['Paid', 'Credit']).default('Paid'),
  notes: z.string().trim().max(400).optional().default(''),
  soldAt: z.string().optional(),
  dueDate: z.string().nullable().optional(),
});

const saleSchema = z.object({
  productId: z.coerce.number().int().positive().nullable().optional().default(null),
  customerId: z.coerce.number().int().positive().nullable().optional().default(null),
  itemName: z.string().trim().min(1, 'Item name is required.').max(140),
  quantity: z.coerce.number().int().min(1, 'Quantity must be at least 1.').max(100_000),
  unitPriceTzs: z.coerce.number().int().min(1, 'Unit price must be greater than 0.').max(1_000_000_000),
  paymentMethod: z.string().trim().min(1).max(40).default('Cash'),
  paymentStatus: z.enum(['Paid', 'Credit']).default('Paid'),
  notes: z.string().trim().max(400).optional().default(''),
  soldAt: z.string().optional(),
  dueDate: z.string().nullable().optional(),
});

const expenseSchema = z.object({
  title: z.string().trim().min(1, 'Expense title is required.').max(140),
  category: z.string().trim().min(1, 'Category is required.').max(80),
  amountTzs: z.coerce.number().int().min(1, 'Amount must be greater than 0.').max(1_000_000_000),
  paymentMethod: z.string().trim().min(1).max(40).default('Cash'),
  notes: z.string().trim().max(400).optional().default(''),
  incurredAt: z.string().optional(),
});

const customerSchema = z.object({
  name: z.string().trim().min(1, 'Customer name is required.').max(120),
  phone: z.string().trim().max(30).optional().default(''),
  email: z.string().trim().max(120).optional().default(''),
  address: z.string().trim().max(160).optional().default(''),
  debtBalanceTzs: z.coerce.number().int().min(0).max(1_000_000_000).optional().default(0),
  notes: z.string().trim().max(400).optional().default(''),
});

const supplierSchema = z.object({
  name: z.string().trim().min(1, 'Supplier name is required.').max(120),
  contactPerson: z.string().trim().max(120).optional().default(''),
  phone: z.string().trim().max(30).optional().default(''),
  email: z.string().trim().max(120).optional().default(''),
  category: z.string().trim().max(80).optional().default('General'),
  notes: z.string().trim().max(400).optional().default(''),
});

const parsePositiveId = (raw: string): number | null => {
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? n : null;
};

const parseDateOrNow = (raw?: string): Date => {
  if (!raw) return new Date();
  const parsed = new Date(raw);
  return Number.isNaN(parsed.getTime()) ? new Date() : parsed;
};

const parseOptionalDate = (raw?: string | null): Date | null => {
  if (!raw || raw.trim() === '') return null;
  const parsed = new Date(raw);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
};

const app = express();
app.disable('x-powered-by');

const ALLOWED_CAPACITOR_ORIGINS = new Set([
  'https://localhost',
  'http://localhost',
  'capacitor://localhost',
]);

app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (typeof origin === 'string' && ALLOWED_CAPACITOR_ORIGINS.has(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader(
      'Access-Control-Allow-Methods',
      'GET,POST,PUT,PATCH,DELETE,OPTIONS',
    );
    res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
    res.setHeader('Access-Control-Max-Age', '86400');
  }
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  next();
});

app.use(
  express.json({
    limit: '2mb',
    verify: (req, _res, buf) => {
      if (req.url && req.url.startsWith('/api/payments/stakaba/webhook')) {
        (req as express.Request & { rawBody?: Buffer }).rawBody = Buffer.from(buf);
      }
    },
  }),
);

// Health endpoint
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok' });
});

// Resolve current user, business, and subscription
async function resolveBusinessContext(req: AuthRequest, res: express.Response) {
  const uid = req.user!.uid;
  const ctx = await getBusinessContextByUid(uid, Boolean(req.user!.email_verified));
  if (!ctx || !ctx.business || !ctx.subscription) {
    res.status(409).json({
      error: 'Please complete your business setup before managing records.',
      code: 'BUSINESS_SETUP_REQUIRED',
    });
    return null;
  }
  return {
    user: ctx.user,
    business: ctx.business,
    subscription: ctx.subscription,
    memberRole: ctx.memberRole,
  };
}

function requireOwner(
  ctx: { memberRole: 'owner' | 'cashier' },
  res: express.Response,
): boolean {
  if (ctx.memberRole !== 'owner') {
    res.status(403).json({
      error: 'This action is restricted to the business owner.',
      code: 'OWNER_ONLY',
    });
    return false;
  }
  return true;
}

// --- Session & Profile ---
app.get('/api/me', requireAuth, async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const email = req.user!.email ?? '';
    const displayName = typeof req.user!.name === 'string' ? req.user!.name : '';
    await getOrCreateUser(uid, email, displayName, Boolean(req.user!.email_verified));
    const ctx = await getBusinessContextByUid(uid, Boolean(req.user!.email_verified));
    const productCount = ctx?.business ? await countProducts(ctx.business.id) : 0;
    res.json({
      user: ctx?.user ?? null,
      business: ctx?.business ?? null,
      subscription: ctx?.subscription ?? null,
      usage: { productCount },
      memberRole: ctx?.memberRole ?? 'owner',
      isAdmin: isAdminToken(req.user),
    });
  } catch (error) {
    console.error('GET /api/me failed:', error);
    res.status(500).json({ error: 'Unable to load your account details.' });
  }
});

// --- Phone + Password Login (No email enumeration, returns Firebase Custom Token) ---
const phoneLoginRateMap = new Map<string, { count: number; resetAt: number }>();

app.post('/api/auth/login-phone', async (req, res) => {
  const clientIp = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'local')
    .split(',')[0]
    .trim();
  const now = Date.now();
  const entry = phoneLoginRateMap.get(clientIp);
  if (entry && entry.resetAt > now && entry.count >= 15) {
    res.status(429).json({
      error: 'Umejaribu mara nyingi mno. Tafadhali subiri dakika chache kisha jaribu tena.',
    });
    return;
  }
  if (!entry || entry.resetAt <= now) {
    phoneLoginRateMap.set(clientIp, { count: 1, resetAt: now + 10 * 60 * 1000 });
  } else {
    entry.count += 1;
  }

  const parsed = z
    .object({
      phone: z.string().trim().min(6).max(30),
      password: z.string().min(1).max(200),
    })
    .safeParse(req.body);

  if (!parsed.success) {
    res.status(400).json({ error: 'Weka namba ya simu na nenosiri sahihi.' });
    return;
  }

  const normalizedPhone = normalizeTzPhoneForAuth(parsed.data.phone);
  if (!normalizedPhone) {
    res.status(401).json({ error: 'Namba ya simu au nenosiri si sahihi.' });
    return;
  }

  try {
    const user = await getUserByNormalizedPhone(normalizedPhone);
    if (!user || !user.email) {
      res.status(401).json({ error: 'Namba ya simu au nenosiri si sahihi.' });
      return;
    }

    // Verify password server-side against Firebase Identity Toolkit (never expose user email!)
    const verifyRes = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${encodeURIComponent(firebaseConfig.apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: user.email,
          password: parsed.data.password,
          returnSecureToken: false,
        }),
      },
    );

    if (!verifyRes.ok) {
      res.status(401).json({ error: 'Namba ya simu au nenosiri si sahihi.' });
      return;
    }

    const customToken = await adminAuth.createCustomToken(user.uid);
    res.json({ customToken });
  } catch (error) {
    console.error('POST /api/auth/login-phone failed:', error);
    res.status(500).json({
      error: 'Imeshindikana kuingia kwa namba ya simu kwa sasa. Jaribu kutumia barua pepe.',
    });
  }
});

app.patch('/api/me/profile', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = z
      .object({
        fullName: z.string().trim().min(2).max(120),
        phone: z.string().trim().max(30).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid profile details.' });
      return;
    }
    const user = await getOrCreateUser(
      req.user!.uid,
      req.user!.email ?? '',
      parsed.data.fullName,
      Boolean(req.user!.email_verified),
    );
    let updated = await updateUserFullName(user.id, parsed.data.fullName);
    if (parsed.data.phone !== undefined) {
      updated = await updateUserPhone(user.id, parsed.data.phone);
    }
    res.json({ user: updated });
  } catch (error) {
    const status =
      error && typeof error === 'object' && 'status' in error
        ? Number((error as { status: number }).status)
        : 500;
    console.error('PATCH /api/me/profile failed:', error);
    res.status(status >= 400 && status < 600 ? status : 500).json({
      error:
        error instanceof Error && status < 500
          ? error.message
          : 'Unable to update your profile.',
    });
  }
});

app.patch('/api/me/language', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = z
      .object({ language: z.enum(['en', 'sw']) })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid language selection.' });
      return;
    }
    const user = await getOrCreateUser(
      req.user!.uid,
      req.user!.email ?? '',
      typeof req.user!.name === 'string' ? req.user!.name : '',
      Boolean(req.user!.email_verified),
    );
    const updated = await updateUserLanguage(user.id, parsed.data.language);
    res.json({ user: updated });
  } catch (error) {
    console.error('PATCH /api/me/language failed:', error);
    res.status(500).json({ error: 'Unable to save language preference.' });
  }
});

// --- Business Setup & Settings ---
app.post('/api/business/setup', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = businessSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid business details.' });
      return;
    }
    const logoDataUrl = sanitizeLogo(parsed.data.logoDataUrl);
    if (parsed.data.logoDataUrl && !logoDataUrl) {
      res.status(400).json({ error: 'Logo must be a valid PNG, JPEG, WebP, or GIF image under 1MB.' });
      return;
    }
    const user = await getOrCreateUser(
      req.user!.uid,
      req.user!.email ?? '',
      typeof req.user!.name === 'string' ? req.user!.name : '',
      Boolean(req.user!.email_verified),
    );
    const result = await setupBusinessWithFreePlan(user.id, {
      name: parsed.data.name,
      category: parsed.data.category,
      phone: parsed.data.phone,
      location: parsed.data.location,
      logoDataUrl,
    });
    res.status(201).json(result);
  } catch (error) {
    console.error('POST /api/business/setup failed:', error);
    res.status(500).json({ error: 'Unable to save business setup.' });
  }
});

app.put('/api/business', requireAuth, async (req: AuthRequest, res) => {
  try {
    const ctx = await resolveBusinessContext(req, res);
    if (!ctx || !requireOwner(ctx, res)) return;
    const parsed = businessSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid business details.' });
      return;
    }
    let logoDataUrl: string | null = ctx.business.logoDataUrl;
    if (parsed.data.logoDataUrl === null || parsed.data.logoDataUrl === '') {
      logoDataUrl = null;
    } else if (parsed.data.logoDataUrl !== undefined) {
      const safe = sanitizeLogo(parsed.data.logoDataUrl);
      if (!safe) {
        res.status(400).json({ error: 'Logo must be a valid PNG, JPEG, WebP, or GIF image under 1MB.' });
        return;
      }
      logoDataUrl = safe;
    }
    const updated = await updateBusinessProfile(ctx.business.id, {
      name: parsed.data.name,
      category: parsed.data.category,
      phone: parsed.data.phone,
      location: parsed.data.location,
      logoDataUrl,
    });
    res.json({ business: updated });
  } catch (error) {
    console.error('PUT /api/business failed:', error);
    res.status(500).json({ error: 'Unable to update business settings.' });
  }
});

// --- Dashboard ---
app.get('/api/dashboard', requireAuth, async (req: AuthRequest, res) => {
  try {
    const ctx = await resolveBusinessContext(req, res);
    if (!ctx) return;
    const summary = await getDashboardSummary(ctx.business.id);
    if (ctx.memberRole === 'cashier') {
      res.json({
        summary: {
          ...summary,
          totalCostOfGoods: 0,
          estimatedProfit: 0,
          todayCostOfGoods: 0,
          todayProfit: 0,
          inventoryValue: 0,
        },
        subscription: ctx.subscription,
      });
      return;
    }
    res.json({ summary, subscription: ctx.subscription });
  } catch (error) {
    console.error('GET /api/dashboard failed:', error);
    res.status(500).json({ error: 'Unable to load dashboard summary.' });
  }
});

// --- Products ---
app.get('/api/products', requireAuth, async (req: AuthRequest, res) => {
  try {
    const ctx = await resolveBusinessContext(req, res);
    if (!ctx) return;
    const items = await listProducts(ctx.business.id);
    const safeItems =
      ctx.memberRole === 'cashier'
        ? items.map((p) => ({ ...p, buyingPriceTzs: 0 }))
        : items;
    res.json({
      products: safeItems,
      limit: ctx.subscription.productLimit,
      planCode: ctx.subscription.planCode,
    });
  } catch (error) {
    console.error('GET /api/products failed:', error);
    res.status(500).json({ error: 'Unable to load products.' });
  }
});

app.get('/api/products/barcode/:code', requireAuth, async (req: AuthRequest, res) => {
  try {
    const ctx = await resolveBusinessContext(req, res);
    if (!ctx) return;
    const rawCode = String(req.params.code ?? '').trim();
    if (!rawCode || rawCode.length > 80) {
      res.status(400).json({ error: 'Invalid barcode.' });
      return;
    }
    const product = await getProductByBarcode(ctx.business.id, rawCode);
    if (!product) {
      res.status(404).json({ error: 'No product found with this barcode.' });
      return;
    }
    res.json({ product });
  } catch (error) {
    console.error('GET /api/products/barcode/:code failed:', error);
    res.status(500).json({ error: 'Unable to look up product barcode.' });
  }
});

app.post('/api/products', requireAuth, async (req: AuthRequest, res) => {
  try {
    const ctx = await resolveBusinessContext(req, res);
    if (!ctx || !requireOwner(ctx, res)) return;
    const parsed = productSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid product details.' });
      return;
    }

    // Enforce active subscription product quota on the server
    const currentCount = await countProducts(ctx.business.id);
    const limit = ctx.subscription.productLimit;
    if (limit !== null && currentCount >= limit) {
      const planName = PLAN_BY_CODE[ctx.subscription.planCode as PlanCode]?.name ?? 'current plan';
      if (ctx.subscription.planCode === 'free') {
        await emitNotification(db, ctx.business.id, {
          type: 'plan_limit',
          severity: 'warning',
          dedupKey: `plan_limit:free:${limit}`,
          titleKey: 'planLimitTitle',
          messageKey: 'planLimitMsg',
          params: { plan: 'free', limit, count: currentCount },
        }).catch(() => undefined);
      }
      res.status(403).json({
        error: `Your ${planName} allows up to ${limit} products. Upgrade your plan in Subscription to add more.`,
        code: 'PLAN_LIMIT_REACHED',
      });
      return;
    }

    const created = await createProduct(ctx.business.id, parsed.data);
    res.status(201).json({ product: created });
  } catch (error) {
    const status = (error as { status?: number })?.status;
    if (status === 409) {
      res.status(409).json({
        error: (error as Error).message,
        code: 'DUPLICATE_BARCODE',
      });
      return;
    }
    console.error('POST /api/products failed:', error);
    res.status(500).json({ error: 'Unable to save product.' });
  }
});

app.put('/api/products/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const ctx = await resolveBusinessContext(req, res);
    if (!ctx || !requireOwner(ctx, res)) return;
    const id = parsePositiveId(String(req.params.id));
    if (!id) {
      res.status(400).json({ error: 'Invalid product ID.' });
      return;
    }
    const parsed = productSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid product details.' });
      return;
    }
    const updated = await updateProduct(ctx.business.id, id, parsed.data);
    if (!updated) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }
    res.json({ product: updated });
  } catch (error) {
    const status = (error as { status?: number })?.status;
    if (status === 409) {
      res.status(409).json({
        error: (error as Error).message,
        code: 'DUPLICATE_BARCODE',
      });
      return;
    }
    console.error('PUT /api/products/:id failed:', error);
    res.status(500).json({ error: 'Unable to update product.' });
  }
});

app.post('/api/products/:id/restock', requireAuth, async (req: AuthRequest, res) => {
  try {
    const ctx = await resolveBusinessContext(req, res);
    if (!ctx || !requireOwner(ctx, res)) return;
    const id = parsePositiveId(String(req.params.id));
    if (!id) {
      res.status(400).json({ error: 'Invalid product ID.' });
      return;
    }
    const parsed = z
      .object({ addQty: z.coerce.number().int().min(1, 'Enter a quantity of at least 1.').max(1_000_000) })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid restock quantity.' });
      return;
    }
    const updated = await restockProductAtomic(ctx.business.id, id, parsed.data.addQty);
    if (!updated) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }
    res.json({ product: updated });
  } catch (error) {
    console.error('POST /api/products/:id/restock failed:', error);
    res.status(500).json({ error: 'Unable to restock product.' });
  }
});

app.post('/api/products/import', requireAuth, async (req: AuthRequest, res) => {
  try {
    const ctx = await resolveBusinessContext(req, res);
    if (!ctx || !requireOwner(ctx, res)) return;
    const parsed = z
      .object({
        items: z.array(productSchema).min(1, 'Provide at least one product row.').max(500),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid CSV product rows.' });
      return;
    }
    const result = await importProductsBatch(
      ctx.business.id,
      parsed.data.items,
      ctx.subscription.productLimit,
    );
    res.status(201).json(result);
  } catch (error) {
    console.error('POST /api/products/import failed:', error);
    res.status(500).json({ error: 'Unable to import products.' });
  }
});

app.delete('/api/products/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const ctx = await resolveBusinessContext(req, res);
    if (!ctx || !requireOwner(ctx, res)) return;
    const id = parsePositiveId(String(req.params.id));
    if (!id) {
      res.status(400).json({ error: 'Invalid product ID.' });
      return;
    }
    const deleted = await deleteProduct(ctx.business.id, id);
    if (!deleted) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }
    res.json({ deletedId: id });
  } catch (error) {
    console.error('DELETE /api/products/:id failed:', error);
    res.status(500).json({ error: 'Unable to delete product.' });
  }
});

// --- Sales ---
app.get('/api/sales', requireAuth, async (req: AuthRequest, res) => {
  try {
    const ctx = await resolveBusinessContext(req, res);
    if (!ctx) return;
    const items = await listSales(ctx.business.id);
    res.json({ sales: items });
  } catch (error) {
    console.error('GET /api/sales failed:', error);
    res.status(500).json({ error: 'Unable to load sales.' });
  }
});

app.post('/api/sales/batch', requireAuth, async (req: AuthRequest, res) => {
  try {
    const ctx = await resolveBusinessContext(req, res);
    if (!ctx) return;
    const parsed = batchSaleSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid sale details.' });
      return;
    }
    if (parsed.data.paymentStatus === 'Credit' && !parsed.data.customerId) {
      res.status(400).json({ error: 'Select a customer when recording a credit sale.' });
      return;
    }
    const result = await createBatchSaleAtomic(ctx.business.id, {
      items: parsed.data.items,
      customerId: parsed.data.customerId,
      paymentMethod: parsed.data.paymentMethod,
      paymentStatus: parsed.data.paymentStatus,
      notes: parsed.data.notes,
      soldAt: parseDateOrNow(parsed.data.soldAt),
      dueDate: parseOptionalDate(parsed.data.dueDate),
    });
    if ('error' in result) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.status(201).json({ sales: result.sales });
  } catch (error) {
    console.error('POST /api/sales/batch failed:', error);
    res.status(500).json({ error: 'Unable to record sale.' });
  }
});

app.post('/api/sales', requireAuth, async (req: AuthRequest, res) => {
  try {
    const ctx = await resolveBusinessContext(req, res);
    if (!ctx) return;
    const parsed = saleSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid sale details.' });
      return;
    }
    if (parsed.data.paymentStatus === 'Credit' && !parsed.data.customerId) {
      res.status(400).json({ error: 'Select a customer when recording a credit sale.' });
      return;
    }
    const result = await createSaleAtomic(ctx.business.id, {
      productId: parsed.data.productId,
      customerId: parsed.data.customerId,
      itemName: parsed.data.itemName,
      quantity: parsed.data.quantity,
      unitPriceTzs: parsed.data.unitPriceTzs,
      paymentMethod: parsed.data.paymentMethod,
      paymentStatus: parsed.data.paymentStatus,
      notes: parsed.data.notes,
      soldAt: parseDateOrNow(parsed.data.soldAt),
      dueDate: parseOptionalDate(parsed.data.dueDate),
    });
    if ('error' in result) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.status(201).json({ sale: result.sale, debt: result.debt ?? null });
  } catch (error) {
    console.error('POST /api/sales failed:', error);
    res.status(500).json({ error: 'Unable to record sale.' });
  }
});

app.delete('/api/sales/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const ctx = await resolveBusinessContext(req, res);
    if (!ctx || !requireOwner(ctx, res)) return;
    const id = parsePositiveId(String(req.params.id));
    if (!id) {
      res.status(400).json({ error: 'Invalid sale ID.' });
      return;
    }
    const result = await deleteSaleAtomic(ctx.business.id, id);
    if ('error' in result) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json({ deletedId: id });
  } catch (error) {
    console.error('DELETE /api/sales/:id failed:', error);
    res.status(500).json({ error: 'Unable to delete sale.' });
  }
});

// --- Expenses ---
app.get('/api/expenses', requireAuth, async (req: AuthRequest, res) => {
  try {
    const ctx = await resolveBusinessContext(req, res);
    if (!ctx) return;
    const items = await listExpenses(ctx.business.id);
    res.json({ expenses: items });
  } catch (error) {
    console.error('GET /api/expenses failed:', error);
    res.status(500).json({ error: 'Unable to load expenses.' });
  }
});

app.post('/api/expenses', requireAuth, async (req: AuthRequest, res) => {
  try {
    const ctx = await resolveBusinessContext(req, res);
    if (!ctx) return;
    const parsed = expenseSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid expense details.' });
      return;
    }
    const created = await createExpense(ctx.business.id, {
      title: parsed.data.title,
      category: parsed.data.category,
      amountTzs: parsed.data.amountTzs,
      paymentMethod: parsed.data.paymentMethod,
      notes: parsed.data.notes,
      incurredAt: parseDateOrNow(parsed.data.incurredAt),
    });
    res.status(201).json({ expense: created });
  } catch (error) {
    console.error('POST /api/expenses failed:', error);
    res.status(500).json({ error: 'Unable to record expense.' });
  }
});

app.delete('/api/expenses/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const ctx = await resolveBusinessContext(req, res);
    if (!ctx || !requireOwner(ctx, res)) return;
    const id = parsePositiveId(String(req.params.id));
    if (!id) {
      res.status(400).json({ error: 'Invalid expense ID.' });
      return;
    }
    const deleted = await deleteExpense(ctx.business.id, id);
    if (!deleted) {
      res.status(404).json({ error: 'Expense not found.' });
      return;
    }
    res.json({ deletedId: id });
  } catch (error) {
    console.error('DELETE /api/expenses/:id failed:', error);
    res.status(500).json({ error: 'Unable to delete expense.' });
  }
});

// --- Customers ---
app.get('/api/customers', requireAuth, async (req: AuthRequest, res) => {
  try {
    const ctx = await resolveBusinessContext(req, res);
    if (!ctx) return;
    const items = await listCustomers(ctx.business.id);
    res.json({ customers: items });
  } catch (error) {
    console.error('GET /api/customers failed:', error);
    res.status(500).json({ error: 'Unable to load customers.' });
  }
});

app.post('/api/customers', requireAuth, async (req: AuthRequest, res) => {
  try {
    const ctx = await resolveBusinessContext(req, res);
    if (!ctx) return;
    const parsed = customerSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid customer details.' });
      return;
    }
    const created = await createCustomer(ctx.business.id, parsed.data);
    res.status(201).json({ customer: created });
  } catch (error) {
    console.error('POST /api/customers failed:', error);
    res.status(500).json({ error: 'Unable to save customer.' });
  }
});

app.put('/api/customers/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const ctx = await resolveBusinessContext(req, res);
    if (!ctx) return;
    const id = parsePositiveId(String(req.params.id));
    if (!id) {
      res.status(400).json({ error: 'Invalid customer ID.' });
      return;
    }
    const parsed = customerSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid customer details.' });
      return;
    }
    const updated = await updateCustomer(ctx.business.id, id, parsed.data);
    if (!updated) {
      res.status(404).json({ error: 'Customer not found.' });
      return;
    }
    res.json({ customer: updated });
  } catch (error) {
    console.error('PUT /api/customers/:id failed:', error);
    res.status(500).json({ error: 'Unable to update customer.' });
  }
});

app.post('/api/customers/:id/pay-debt', requireAuth, async (req: AuthRequest, res) => {
  try {
    const ctx = await resolveBusinessContext(req, res);
    if (!ctx) return;
    const id = parsePositiveId(String(req.params.id));
    if (!id) {
      res.status(400).json({ error: 'Invalid customer ID.' });
      return;
    }
    const parsed = z
      .object({
        amountTzs: z.coerce.number().int().min(1).max(1_000_000_000),
        paymentMethod: z.string().trim().min(1).max(40).optional().default('Cash'),
        reference: z.string().trim().max(120).optional().default(''),
        idempotencyKey: z.string().trim().max(120).nullable().optional().default(null),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Enter a valid payment amount in TZS.' });
      return;
    }
    const updated = await recordCustomerDebtPayment(
      ctx.business.id,
      id,
      parsed.data.amountTzs,
      parsed.data.paymentMethod,
      parsed.data.reference,
      parsed.data.idempotencyKey,
    );
    if (!updated) {
      res.status(404).json({ error: 'Customer not found.' });
      return;
    }
    res.json({ customer: updated });
  } catch (error) {
    if (error && typeof error === 'object' && 'status' in error && (error as { status: number }).status === 400) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'Invalid payment amount.' });
      return;
    }
    console.error('POST /api/customers/:id/pay-debt failed:', error);
    res.status(500).json({ error: 'Unable to record payment.' });
  }
});

app.delete('/api/customers/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const ctx = await resolveBusinessContext(req, res);
    if (!ctx || !requireOwner(ctx, res)) return;
    const id = parsePositiveId(String(req.params.id));
    if (!id) {
      res.status(400).json({ error: 'Invalid customer ID.' });
      return;
    }
    const deleted = await deleteCustomer(ctx.business.id, id);
    if (!deleted) {
      res.status(404).json({ error: 'Customer not found.' });
      return;
    }
    res.json({ deletedId: id });
  } catch (error) {
    console.error('DELETE /api/customers/:id failed:', error);
    res.status(500).json({ error: 'Unable to delete customer.' });
  }
});

// --- Suppliers ---
app.get('/api/suppliers', requireAuth, async (req: AuthRequest, res) => {
  try {
    const ctx = await resolveBusinessContext(req, res);
    if (!ctx) return;
    const items = await listSuppliers(ctx.business.id);
    res.json({ suppliers: items });
  } catch (error) {
    console.error('GET /api/suppliers failed:', error);
    res.status(500).json({ error: 'Unable to load suppliers.' });
  }
});

app.post('/api/suppliers', requireAuth, async (req: AuthRequest, res) => {
  try {
    const ctx = await resolveBusinessContext(req, res);
    if (!ctx) return;
    const parsed = supplierSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid supplier details.' });
      return;
    }
    const created = await createSupplier(ctx.business.id, parsed.data);
    res.status(201).json({ supplier: created });
  } catch (error) {
    console.error('POST /api/suppliers failed:', error);
    res.status(500).json({ error: 'Unable to save supplier.' });
  }
});

app.put('/api/suppliers/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const ctx = await resolveBusinessContext(req, res);
    if (!ctx) return;
    const id = parsePositiveId(String(req.params.id));
    if (!id) {
      res.status(400).json({ error: 'Invalid supplier ID.' });
      return;
    }
    const parsed = supplierSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid supplier details.' });
      return;
    }
    const updated = await updateSupplier(ctx.business.id, id, parsed.data);
    if (!updated) {
      res.status(404).json({ error: 'Supplier not found.' });
      return;
    }
    res.json({ supplier: updated });
  } catch (error) {
    console.error('PUT /api/suppliers/:id failed:', error);
    res.status(500).json({ error: 'Unable to update supplier.' });
  }
});

app.delete('/api/suppliers/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const ctx = await resolveBusinessContext(req, res);
    if (!ctx) return;
    const id = parsePositiveId(String(req.params.id));
    if (!id) {
      res.status(400).json({ error: 'Invalid supplier ID.' });
      return;
    }
    const deleted = await deleteSupplier(ctx.business.id, id);
    if (!deleted) {
      res.status(404).json({ error: 'Supplier not found.' });
      return;
    }
    res.json({ deletedId: id });
  } catch (error) {
    console.error('DELETE /api/suppliers/:id failed:', error);
    res.status(500).json({ error: 'Unable to delete supplier.' });
  }
});

// --- Reports ---
app.get('/api/reports/daily-closing', requireAuth, async (req: AuthRequest, res) => {
  try {
    const ctx = await resolveBusinessContext(req, res);
    if (!ctx || !requireOwner(ctx, res)) return;
    const rawDate = typeof req.query.date === 'string' ? req.query.date.trim() : undefined;
    const closing = await getDailyClosingSummary(ctx.business.id, rawDate);
    res.json({ closing });
  } catch (error) {
    console.error('GET /api/reports/daily-closing failed:', error);
    res.status(500).json({ error: 'Unable to load daily cash closing summary.' });
  }
});

// --- Staff / Cashier Management (Owner Only) ---
app.get('/api/staff', requireAuth, async (req: AuthRequest, res) => {
  try {
    const ctx = await resolveBusinessContext(req, res);
    if (!ctx || !requireOwner(ctx, res)) return;
    const [members, activeStaffCount] = await Promise.all([
      listStaffMembers(ctx.business.id),
      countActiveStaff(ctx.business.id),
    ]);
    res.json({
      members,
      usedSeats: 1 + activeStaffCount,
      userLimit: ctx.subscription.userLimit,
      planCode: ctx.subscription.planCode,
    });
  } catch (error) {
    console.error('GET /api/staff failed:', error);
    res.status(500).json({ error: 'Unable to load staff members.' });
  }
});

app.post('/api/staff', requireAuth, async (req: AuthRequest, res) => {
  try {
    const ctx = await resolveBusinessContext(req, res);
    if (!ctx || !requireOwner(ctx, res)) return;
    const parsed = z
      .object({
        email: z.string().trim().email('Enter a valid email address.').max(180),
        fullName: z.string().trim().min(2, 'Enter the staff member name.').max(120),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid staff details.' });
      return;
    }

    const normalizedEmail = parsed.data.email.toLowerCase();
    if (normalizedEmail === ctx.user.email.trim().toLowerCase()) {
      res.status(400).json({ error: 'You are already the business owner.' });
      return;
    }

    const activeStaffCount = await countActiveStaff(ctx.business.id);
    if (1 + activeStaffCount >= ctx.subscription.userLimit) {
      res.status(403).json({
        error: `Your current plan allows up to ${ctx.subscription.userLimit} user(s). Upgrade your plan to add more staff.`,
        code: 'USER_LIMIT_REACHED',
      });
      return;
    }

    const result = await inviteStaffMember(ctx.business.id, normalizedEmail, parsed.data.fullName);
    res.status(201).json(result);
  } catch (error) {
    console.error('POST /api/staff failed:', error);
    res.status(500).json({ error: 'Unable to add staff member.' });
  }
});

app.patch('/api/staff/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const ctx = await resolveBusinessContext(req, res);
    if (!ctx || !requireOwner(ctx, res)) return;
    const id = parsePositiveId(String(req.params.id));
    if (!id) {
      res.status(400).json({ error: 'Invalid staff member ID.' });
      return;
    }
    const parsed = z
      .object({ status: z.enum(['active', 'disabled']) })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid status.' });
      return;
    }
    if (parsed.data.status === 'active') {
      const activeCount = await countActiveStaff(ctx.business.id);
      if (1 + activeCount >= ctx.subscription.userLimit) {
        res.status(403).json({
          error: `Your current plan allows up to ${ctx.subscription.userLimit} user(s). Upgrade to reactivate this staff member.`,
          code: 'USER_LIMIT_REACHED',
        });
        return;
      }
    }
    const updated = await updateStaffStatus(ctx.business.id, id, parsed.data.status);
    if (!updated) {
      res.status(404).json({ error: 'Staff member not found.' });
      return;
    }
    res.json({ member: updated });
  } catch (error) {
    console.error('PATCH /api/staff/:id failed:', error);
    res.status(500).json({ error: 'Unable to update staff member.' });
  }
});

app.delete('/api/staff/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const ctx = await resolveBusinessContext(req, res);
    if (!ctx || !requireOwner(ctx, res)) return;
    const id = parsePositiveId(String(req.params.id));
    if (!id) {
      res.status(400).json({ error: 'Invalid staff member ID.' });
      return;
    }
    const deleted = await removeStaffMember(ctx.business.id, id);
    if (!deleted) {
      res.status(404).json({ error: 'Staff member not found.' });
      return;
    }
    res.json({ deletedId: id });
  } catch (error) {
    console.error('DELETE /api/staff/:id failed:', error);
    res.status(500).json({ error: 'Unable to remove staff member.' });
  }
});

app.get('/api/reports', requireAuth, async (req: AuthRequest, res) => {
  try {
    const ctx = await resolveBusinessContext(req, res);
    if (!ctx || !requireOwner(ctx, res)) return;
    const [allSales, allExpenses, allProducts, allCustomers, debtPayByMethod] =
      await Promise.all([
        listSales(ctx.business.id),
        listExpenses(ctx.business.id),
        listProducts(ctx.business.id),
        listCustomers(ctx.business.id),
        getTotalDebtPaymentsCollected(ctx.business.id),
      ]);

    const expenseByCategory = new Map<string, number>();
    for (const e of allExpenses) {
      expenseByCategory.set(
        e.category,
        (expenseByCategory.get(e.category) ?? 0) + e.amountTzs,
      );
    }

    // IMPORTANT: Never count unpaid credit sales as collected cash.
    // Collected cash breakdown = Paid sales + actual verified debt payments received.
    const collectedByMethod = new Map<string, number>();
    let totalSales = 0;
    let paidSalesCash = 0;
    let totalCostOfGoods = 0;
    let creditSales = 0;
    for (const s of allSales) {
      totalSales += s.totalTzs;
      totalCostOfGoods += s.unitCostTzs * s.quantity;
      if (s.paymentStatus === 'Credit') {
        creditSales += s.totalTzs;
      } else {
        paidSalesCash += s.totalTzs;
        collectedByMethod.set(
          s.paymentMethod,
          (collectedByMethod.get(s.paymentMethod) ?? 0) + s.totalTzs,
        );
      }
    }

    let debtPaymentsCollected = 0;
    for (const dp of debtPayByMethod) {
      debtPaymentsCollected += dp.amountTzs;
      collectedByMethod.set(
        dp.method,
        (collectedByMethod.get(dp.method) ?? 0) + dp.amountTzs,
      );
    }

    const totalExpenses = allExpenses.reduce((acc, e) => acc + e.amountTzs, 0);
    const inventoryValue = allProducts.reduce(
      (acc, p) => acc + p.stockQty * p.buyingPriceTzs,
      0,
    );
    const retailStockValue = allProducts.reduce(
      (acc, p) => acc + p.stockQty * p.sellingPriceTzs,
      0,
    );
    const totalCustomerDebt = allCustomers.reduce(
      (acc, c) => acc + c.debtBalanceTzs,
      0,
    );

    res.json({
      totals: {
        totalSales,
        paidSalesCash,
        debtPaymentsCollected,
        collectedCashTotal: paidSalesCash + debtPaymentsCollected,
        totalCostOfGoods,
        grossProfit: totalSales - totalCostOfGoods,
        totalExpenses,
        estimatedNetProfit: totalSales - totalCostOfGoods - totalExpenses,
        creditSales,
        inventoryValue,
        retailStockValue,
        totalCustomerDebt,
      },
      expenseBreakdown: Array.from(expenseByCategory.entries())
        .map(([category, amountTzs]) => ({ category, amountTzs }))
        .sort((a, b) => b.amountTzs - a.amountTzs),
      paymentMethodBreakdown: Array.from(collectedByMethod.entries())
        .map(([method, amountTzs]) => ({ method, amountTzs }))
        .sort((a, b) => b.amountTzs - a.amountTzs),
      sales: allSales,
      expenses: allExpenses,
    });
  } catch (error) {
    console.error('GET /api/reports failed:', error);
    res.status(500).json({ error: 'Unable to generate report.' });
  }
});

// --- Debts / Madeni ---
const debtPaymentSchema = z.object({
  amountTzs: z.coerce.number().int().min(1, 'Payment amount must be greater than 0.').max(1_000_000_000),
  paymentMethod: z.string().trim().min(1).max(40).default('Cash'),
  reference: z.string().trim().max(120).optional().default(''),
  idempotencyKey: z.string().trim().min(4).max(120).nullable().optional().default(null),
  notes: z.string().trim().max(400).optional().default(''),
  paidAt: z.string().optional(),
});

app.get('/api/debts', requireAuth, async (req: AuthRequest, res) => {
  try {
    const ctx = await resolveBusinessContext(req, res);
    if (!ctx) return;
    const [data, unlinkedCreditSales] = await Promise.all([
      listDebts(ctx.business.id),
      listUnlinkedCreditSales(ctx.business.id),
    ]);
    res.json({ ...data, unlinkedCreditSales });
  } catch (error) {
    console.error('GET /api/debts failed:', error);
    res.status(500).json({ error: 'Unable to load debts.' });
  }
});

app.post('/api/debts/from-sale', requireAuth, async (req: AuthRequest, res) => {
  try {
    const ctx = await resolveBusinessContext(req, res);
    if (!ctx) return;
    const parsed = z
      .object({
        saleId: z.coerce.number().int().positive(),
        dueDate: z.string().nullable().optional(),
        notes: z.string().trim().max(400).optional().default(''),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Select a valid credit sale.' });
      return;
    }
    const result = await linkExistingCreditSaleToDebtAtomic(ctx.business.id, {
      saleId: parsed.data.saleId,
      dueDate: parseOptionalDate(parsed.data.dueDate),
      notes: parsed.data.notes,
    });
    if ('error' in result) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.status(201).json({ debt: result.debt });
  } catch (error) {
    console.error('POST /api/debts/from-sale failed:', error);
    res.status(500).json({ error: 'Unable to record debt.' });
  }
});

app.get('/api/debts/payments', requireAuth, async (req: AuthRequest, res) => {
  try {
    const ctx = await resolveBusinessContext(req, res);
    if (!ctx) return;
    const rawDebtId = typeof req.query.debtId === 'string' ? req.query.debtId : undefined;
    const debtId = rawDebtId ? parsePositiveId(rawDebtId) : undefined;
    if (rawDebtId && !debtId) {
      res.status(400).json({ error: 'Invalid debt ID.' });
      return;
    }
    const payments = await listDebtPayments(ctx.business.id, debtId ?? undefined);
    res.json({ payments });
  } catch (error) {
    console.error('GET /api/debts/payments failed:', error);
    res.status(500).json({ error: 'Unable to load payment history.' });
  }
});

app.post('/api/debts/:id/payments', requireAuth, async (req: AuthRequest, res) => {
  try {
    const ctx = await resolveBusinessContext(req, res);
    if (!ctx) return;
    const debtId = parsePositiveId(String(req.params.id));
    if (!debtId) {
      res.status(400).json({ error: 'Invalid debt ID.' });
      return;
    }
    const parsed = debtPaymentSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message ?? 'Enter a valid payment amount in TZS.',
      });
      return;
    }
    const result = await recordDebtPaymentAtomic(ctx.business.id, {
      debtId,
      amountTzs: parsed.data.amountTzs,
      paymentMethod: parsed.data.paymentMethod,
      reference: parsed.data.reference,
      idempotencyKey: parsed.data.idempotencyKey,
      notes: parsed.data.notes,
      paidAt: parseDateOrNow(parsed.data.paidAt),
    });
    if ('error' in result) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.status(result.status).json({
      payment: result.payment,
      debt: result.debt,
      duplicate: result.duplicate,
    });
  } catch (error) {
    console.error('POST /api/debts/:id/payments failed:', error);
    res.status(500).json({ error: 'Unable to record debt payment.' });
  }
});

app.get('/api/debts/customers/:customerId/statement', requireAuth, async (req: AuthRequest, res) => {
  try {
    const ctx = await resolveBusinessContext(req, res);
    if (!ctx) return;
    const customerId = parsePositiveId(String(req.params.customerId));
    if (!customerId) {
      res.status(400).json({ error: 'Invalid customer ID.' });
      return;
    }
    const statement = await getCustomerDebtStatement(ctx.business.id, customerId);
    if (!statement) {
      res.status(404).json({ error: 'Customer not found.' });
      return;
    }
    res.json({ statement });
  } catch (error) {
    console.error('GET /api/debts/customers/:customerId/statement failed:', error);
    res.status(500).json({ error: 'Unable to load customer debt statement.' });
  }
});

// --- Notifications ---
app.get('/api/notifications', requireAuth, async (req: AuthRequest, res) => {
  try {
    const ctx = await resolveBusinessContext(req, res);
    if (!ctx) return;
    const data = await listNotifications(ctx.business.id);
    res.json(data);
  } catch (error) {
    console.error('GET /api/notifications failed:', error);
    res.status(500).json({ error: 'Unable to load notifications.' });
  }
});

app.patch('/api/notifications/:id/read', requireAuth, async (req: AuthRequest, res) => {
  try {
    const ctx = await resolveBusinessContext(req, res);
    if (!ctx) return;
    const id = parsePositiveId(String(req.params.id));
    if (!id) {
      res.status(400).json({ error: 'Invalid notification ID.' });
      return;
    }
    const updated = await markNotificationRead(ctx.business.id, id);
    if (!updated) {
      res.status(404).json({ error: 'Notification not found.' });
      return;
    }
    res.json({ notification: updated });
  } catch (error) {
    console.error('PATCH /api/notifications/:id/read failed:', error);
    res.status(500).json({ error: 'Unable to mark notification as read.' });
  }
});

app.post('/api/notifications/mark-all-read', requireAuth, async (req: AuthRequest, res) => {
  try {
    const ctx = await resolveBusinessContext(req, res);
    if (!ctx) return;
    const countMarked = await markAllNotificationsRead(ctx.business.id);
    res.json({ updatedCount: countMarked });
  } catch (error) {
    console.error('POST /api/notifications/mark-all-read failed:', error);
    res.status(500).json({ error: 'Unable to mark notifications as read.' });
  }
});

// --- BIZMASTER AI (Free for all plans · Server-side Gemini · Abuse Protection · Tenant Isolation) ---
const aiBurstWindowMs = 60_000;
const aiHourWindowMs = 3_600_000;
const aiMaxPerMinute = 15;
const aiMaxPerHour = 250;
const aiMinSpacingMs = 1_200;
const aiRateBuckets = new Map<number, number[]>();

function checkAiAbuseRateLimit(businessId: number): { allowed: boolean; error?: string } {
  const now = Date.now();
  const recentHour = (aiRateBuckets.get(businessId) ?? []).filter(
    (ts) => now - ts < aiHourWindowMs,
  );
  const lastTs = recentHour[recentHour.length - 1];
  if (lastTs !== undefined && now - lastTs < aiMinSpacingMs) {
    return {
      allowed: false,
      error: 'Please wait a moment before sending another AI message.',
    };
  }
  const recentMinute = recentHour.filter((ts) => now - ts < aiBurstWindowMs);
  if (recentMinute.length >= aiMaxPerMinute || recentHour.length >= aiMaxPerHour) {
    return {
      allowed: false,
      error: 'Too many AI requests in a short time. Please wait a minute and try again.',
    };
  }
  recentHour.push(now);
  aiRateBuckets.set(businessId, recentHour);
  if (aiRateBuckets.size > 500) {
    for (const [k, list] of aiRateBuckets.entries()) {
      const kept = list.filter((ts) => now - ts < aiHourWindowMs);
      if (kept.length === 0) aiRateBuckets.delete(k);
      else aiRateBuckets.set(k, kept);
    }
  }
  return { allowed: true };
}

const aiChatSchema = z.object({
  conversationId: z.coerce.number().int().positive().nullable().optional(),
  message: z
    .string()
    .trim()
    .min(1, 'Please enter a question for BIZMASTER AI.')
    .max(
      MAX_AI_MESSAGE_CHARS,
      `Message is too long. Please keep it under ${MAX_AI_MESSAGE_CHARS} characters.`,
    ),
});

app.get('/api/ai/status', requireAuth, async (req: AuthRequest, res) => {
  try {
    const ctx = await resolveBusinessContext(req, res);
    if (!ctx) return;
    res.json({
      freeAccess: true,
      provider: AI_PROVIDER,
      model: AI_MODEL,
      maxMessageChars: MAX_AI_MESSAGE_CHARS,
    });
  } catch (error) {
    console.error('GET /api/ai/status failed:', error);
    res.status(500).json({ error: 'Unable to load AI assistant status.' });
  }
});

app.get('/api/ai/conversations', requireAuth, async (req: AuthRequest, res) => {
  try {
    const ctx = await resolveBusinessContext(req, res);
    if (!ctx || !requireOwner(ctx, res)) return;
    const conversations = await listAiConversations(ctx.business.id);
    res.json({ conversations });
  } catch (error) {
    console.error('GET /api/ai/conversations failed:', error);
    res.status(500).json({ error: 'Unable to load AI conversations.' });
  }
});

app.post('/api/ai/conversations', requireAuth, async (req: AuthRequest, res) => {
  try {
    const ctx = await resolveBusinessContext(req, res);
    if (!ctx || !requireOwner(ctx, res)) return;
    const parsed = z
      .object({ title: z.string().trim().max(80).optional() })
      .safeParse(req.body ?? {});
    const title = parsed.success && parsed.data.title ? parsed.data.title : 'New conversation';
    const conversation = await createAiConversation(ctx.business.id, title);
    res.status(201).json({ conversation });
  } catch (error) {
    console.error('POST /api/ai/conversations failed:', error);
    res.status(500).json({ error: 'Unable to start a new AI conversation.' });
  }
});

app.get('/api/ai/conversations/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const ctx = await resolveBusinessContext(req, res);
    if (!ctx || !requireOwner(ctx, res)) return;
    const id = parsePositiveId(String(req.params.id));
    if (!id) {
      res.status(400).json({ error: 'Invalid conversation ID.' });
      return;
    }
    const data = await getAiConversationWithMessages(ctx.business.id, id);
    if (!data) {
      res.status(404).json({ error: 'Conversation not found.' });
      return;
    }
    res.json(data);
  } catch (error) {
    console.error('GET /api/ai/conversations/:id failed:', error);
    res.status(500).json({ error: 'Unable to load conversation.' });
  }
});

app.delete('/api/ai/conversations/:id/messages', requireAuth, async (req: AuthRequest, res) => {
  try {
    const ctx = await resolveBusinessContext(req, res);
    if (!ctx || !requireOwner(ctx, res)) return;
    const id = parsePositiveId(String(req.params.id));
    if (!id) {
      res.status(400).json({ error: 'Invalid conversation ID.' });
      return;
    }
    const cleared = await clearAiConversationMessages(ctx.business.id, id);
    if (!cleared) {
      res.status(404).json({ error: 'Conversation not found.' });
      return;
    }
    res.json({ conversation: cleared });
  } catch (error) {
    console.error('DELETE /api/ai/conversations/:id/messages failed:', error);
    res.status(500).json({ error: 'Unable to clear conversation.' });
  }
});

app.delete('/api/ai/conversations/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const ctx = await resolveBusinessContext(req, res);
    if (!ctx || !requireOwner(ctx, res)) return;
    const id = parsePositiveId(String(req.params.id));
    if (!id) {
      res.status(400).json({ error: 'Invalid conversation ID.' });
      return;
    }
    const deleted = await deleteAiConversation(ctx.business.id, id);
    if (!deleted) {
      res.status(404).json({ error: 'Conversation not found.' });
      return;
    }
    res.json({ deletedId: id });
  } catch (error) {
    console.error('DELETE /api/ai/conversations/:id failed:', error);
    res.status(500).json({ error: 'Unable to delete conversation.' });
  }
});

app.post('/api/ai/chat', requireAuth, async (req: AuthRequest, res) => {
  try {
    const ctx = await resolveBusinessContext(req, res);
    if (!ctx || !requireOwner(ctx, res)) return;

    const parsed = aiChatSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message ?? 'Please enter a valid message.',
      });
      return;
    }

    const rateCheck = checkAiAbuseRateLimit(ctx.business.id);
    if (!rateCheck.allowed) {
      res.status(429).json({
        error: rateCheck.error,
        code: 'AI_RATE_LIMITED',
      });
      return;
    }

    // Verify conversation ownership BEFORE calling Gemini
    let conversationId = parsed.data.conversationId ?? null;
    let history: { role: 'user' | 'assistant'; content: string }[] = [];
    let isFirstMessage = true;

    if (conversationId !== null) {
      const existingConv = await getAiConversationWithMessages(
        ctx.business.id,
        conversationId,
      );
      if (!existingConv) {
        res.status(404).json({ error: 'Conversation not found.' });
        return;
      }
      history = existingConv.messages.map((m) => ({
        role: m.role,
        content: m.content,
      }));
      isFirstMessage = existingConv.messages.length === 0;
    }

    // Build tenant-isolated real database analysis snapshot (completely free on every plan)
    const businessContextJson = await buildBusinessAnalysisContext(ctx.business.id);
    const preferredLanguage = ctx.user.preferredLanguage === 'en' ? 'en' : 'sw';

    const assistantText = await generateBizmasterAiReply({
      history,
      userMessage: parsed.data.message,
      businessContextJson,
      preferredLanguage,
    });

    // Only create a conversation row once we have a successful reply (if none specified)
    if (conversationId === null) {
      const createdConv = await createAiConversation(ctx.business.id, 'New conversation');
      conversationId = createdConv.id;
      isFirstMessage = true;
    }

    const saved = await saveAiExchange({
      businessId: ctx.business.id,
      conversationId,
      userText: parsed.data.message,
      assistantText,
      isFirstMessage,
    });

    // Non-blocking lightweight usage log (no subscription cap)
    void recordAiMessageUsed(ctx.business.id);

    res.status(200).json({
      conversation: saved.conversation,
      userMessage: saved.userMessage,
      assistantMessage: saved.assistantMessage,
      freeAccess: true,
    });
  } catch (error) {
    const status =
      error && typeof error === 'object' && 'status' in error
        ? Number((error as { status: number }).status)
        : 500;
    const code =
      error && typeof error === 'object' && 'code' in error
        ? String((error as { code: string }).code)
        : undefined;
    console.error('POST /api/ai/chat failed:', error);
    res.status(status >= 400 && status < 600 ? status : 500).json({
      error:
        error instanceof Error
          ? error.message
          : 'Unable to generate an AI response right now. Please try again.',
      ...(code ? { code } : {}),
    });
  }
});

// --- Subscription (Manual interest preserved + Stakaba Sandbox Mobile Money Checkout) ---
app.post('/api/subscription/request-upgrade', requireAuth, async (req: AuthRequest, res) => {
  try {
    const ctx = await resolveBusinessContext(req, res);
    if (!ctx || !requireOwner(ctx, res)) return;
    const parsed = z
      .object({ planCode: z.enum(['basic', 'standard', 'premium']).nullable() })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid subscription plan selection.' });
      return;
    }
    if (parsed.data.planCode && parsed.data.planCode === ctx.subscription.planCode) {
      res.status(400).json({ error: 'Your business is already on this subscription plan.' });
      return;
    }
    const currentPlanName =
      PLAN_BY_CODE[ctx.subscription.planCode as PlanCode]?.name ?? 'Free Plan';
    const updated = await setPendingUpgradePlan(ctx.business.id, parsed.data.planCode);
    res.json({
      subscription: updated,
      message: parsed.data.planCode
        ? `Upgrade interest for the ${PLAN_BY_CODE[parsed.data.planCode].name} has been saved. You can also pay immediately using Mobile Money (Sandbox) below.`
        : 'Pending upgrade request cleared.',
    });
  } catch (error) {
    console.error('POST /api/subscription/request-upgrade failed:', error);
    res.status(500).json({ error: 'Unable to save upgrade request.' });
  }
});

const stakabaInitiateSchema = z.object({
  planCode: z.enum(['basic', 'standard', 'premium']),
  durationMonths: z.coerce.number().int().min(1).max(12).default(1),
  network: z.enum(STAKABA_NETWORKS),
  mobileNumber: z.string().trim().min(9, 'Enter a valid Tanzanian mobile number.').max(20),
  idempotencyKey: z.string().trim().min(6).max(120).optional(),
});

app.get('/api/payments/stakaba/status', requireAuth, (_req: AuthRequest, res) => {
  const status = getStakabaConfigStatus();
  const baseUrl = (process.env.APP_URL || '').trim().replace(/\/+$/, '');
  res.json({
    configured: status.configured,
    mode: status.mode,
    supportedNetworks: status.supportedNetworks,
    webhookSignatureConfigured: status.webhookSignatureConfigured,
    webhookUrl: baseUrl ? `${baseUrl}/api/payments/stakaba/webhook` : '/api/payments/stakaba/webhook',
  });
});

app.get('/api/subscription/payments', requireAuth, async (req: AuthRequest, res) => {
  try {
    const ctx = await resolveBusinessContext(req, res);
    if (!ctx || !requireOwner(ctx, res)) return;
    const payments = await listBusinessSubscriptionPayments(ctx.business.id);
    res.json({ payments });
  } catch (error) {
    console.error('GET /api/subscription/payments failed:', error);
    res.status(500).json({ error: 'Unable to load payment history.' });
  }
});

// Direct HaloPesa transfer submission (0616085714 · AHMADI SEIF ATHUMANI)
// Strictly stored as PENDING — never self-activates without verified server confirmation.
const manualHaloPesaSchema = z.object({
  planCode: z.enum(['basic', 'standard', 'premium']),
  durationMonths: z.coerce.number().int().min(1).max(12).default(1),
  senderPhone: z.string().trim().min(9, 'Weka namba ya simu uliyotumia kulipa.').max(25),
  transactionReference: z
    .string()
    .trim()
    .min(4, 'Weka kumbukumbu (Transaction ID) kutoka SMS ya HaloPesa.')
    .max(80),
});

app.post('/api/subscription/manual-halopesa', requireAuth, async (req: AuthRequest, res) => {
  try {
    const ctx = await resolveBusinessContext(req, res);
    if (!ctx || !requireOwner(ctx, res)) return;

    const parsed = manualHaloPesaSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message ?? 'Taarifa za malipo ya HaloPesa si sahihi.',
      });
      return;
    }

    const payment = await createManualHaloPesaPayment({
      businessId: ctx.business.id,
      subscriptionId: ctx.subscription.id,
      userEmail: req.user!.email ?? '',
      planCode: parsed.data.planCode,
      durationMonths: parsed.data.durationMonths,
      senderPhone: parsed.data.senderPhone,
      transactionReference: parsed.data.transactionReference,
    });

    await setPendingUpgradePlan(ctx.business.id, parsed.data.planCode);

    res.status(201).json({
      payment,
      message:
        'Taarifa za malipo ya HaloPesa zimehifadhiwa (Pending). Tuma uthibitisho WhatsApp (+255616085714) kwa uanzishaji wa haraka.',
    });
  } catch (error) {
    const status = error instanceof StakabaError ? error.status : 500;
    console.error('POST /api/subscription/manual-halopesa failed:', error);
    res.status(status).json({
      error:
        error instanceof Error
          ? error.message
          : 'Imeshindikana kuhifadhi taarifa za malipo ya HaloPesa.',
    });
  }
});

app.post('/api/payments/stakaba/initiate', requireAuth, async (req: AuthRequest, res) => {
  try {
    const ctx = await resolveBusinessContext(req, res);
    if (!ctx || !requireOwner(ctx, res)) return;

    const config = getStakabaConfigStatus();
    if (!config.configured) {
      res.status(503).json({
        error: 'Stakaba payment gateway is not configured on the server.',
        code: 'STAKABA_NOT_CONFIGURED',
      });
      return;
    }
    if (config.mode === 'live_blocked') {
      res.status(403).json({
        error:
          'Live Stakaba credentials require STAKABA_ALLOW_LIVE=true in server Secrets (or use a sk_test_ Sandbox key).',
        code: 'STAKABA_LIVE_BLOCKED',
      });
      return;
    }

    const activeEnv: 'sandbox' | 'live' = config.mode === 'live' ? 'live' : 'sandbox';

    const parsed = stakabaInitiateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message ?? 'Invalid payment details.',
      });
      return;
    }

    const normalizedPhone = normalizeTanzanianMsisdn(
      parsed.data.mobileNumber,
      activeEnv === 'sandbox',
    );
    if (!normalizedPhone) {
      res.status(400).json({
        error: 'Enter a valid Tanzanian mobile number (e.g. 0742000331, 0621000001, or 255742000331).',
        code: 'INVALID_PHONE',
      });
      return;
    }

    // Step 1: ALWAYS create a PENDING payment transaction in PostgreSQL BEFORE calling Stakaba
    const pending = await createPendingStakabaPayment({
      businessId: ctx.business.id,
      subscriptionId: ctx.subscription.id,
      userEmail: req.user!.email ?? '',
      planCode: parsed.data.planCode,
      durationMonths: parsed.data.durationMonths,
      network: parsed.data.network,
      mobileNumber: normalizedPhone,
      environment: activeEnv,
      idempotencyKey: parsed.data.idempotencyKey,
    });

    if (pending.reused) {
      res.status(200).json({
        payment: pending.payment,
        reused: true,
        message: 'Existing payment attempt found. Check its status below.',
      });
      return;
    }

    // Step 2: Initiate Stakaba Mobile Money collection (POST /api/v1/payments/collection)
    try {
      const collection = await initiateStakabaCollection({
        grossAmount: pending.payment.amountTzs,
        mobileNumber: normalizedPhone,
        network: parsed.data.network,
        orderId: pending.orderId,
        idempotencyKey: pending.idempotencyKey,
        businessId: ctx.business.id,
        planCode: parsed.data.planCode,
        durationMonths: parsed.data.durationMonths,
      });

      const updatedPayment = await attachStakabaReference(
        pending.payment.id,
        ctx.business.id,
        collection.internalReference,
      );

      res.status(201).json({
        payment: updatedPayment,
        reused: false,
        message:
          activeEnv === 'live'
            ? 'Payment prompt sent to your phone. Enter your Mobile Money PIN to complete — your subscription will activate automatically after server verification.'
            : 'Sandbox payment prompt initiated. Click Check Status to verify — no real money is charged in Sandbox mode.',
      });
    } catch (providerErr) {
      const errMsg =
        providerErr instanceof Error ? providerErr.message : 'Unable to initiate payment with Stakaba.';
      const errCode = providerErr instanceof StakabaError ? providerErr.code : 'STAKABA_ERROR';
      const errStatus = providerErr instanceof StakabaError ? providerErr.status : 502;
      // Only mark failed if we got a definitive error (not timeout, where transaction may still exist at Stakaba)
      if (errCode !== 'STAKABA_TIMEOUT') {
        await markStakabaPaymentFailedLocal(pending.payment.id, ctx.business.id, errMsg, 'failed');
      }
      res.status(errStatus).json({
        error: errMsg,
        code: errCode,
        paymentId: pending.payment.id,
      });
    }
  } catch (error) {
    if (error instanceof StakabaError) {
      res.status(error.status).json({ error: error.message, code: error.code });
      return;
    }
    console.error('POST /api/payments/stakaba/initiate failed:', error);
    res.status(500).json({ error: 'Unable to initiate Stakaba payment.' });
  }
});

app.post('/api/payments/stakaba/:paymentId/verify', requireAuth, async (req: AuthRequest, res) => {
  try {
    const ctx = await resolveBusinessContext(req, res);
    if (!ctx || !requireOwner(ctx, res)) return;

    const paymentId = parsePositiveId(req.params.paymentId);
    if (!paymentId) {
      res.status(400).json({ error: 'Invalid payment ID.' });
      return;
    }

    const result = await verifyAndSettleStakabaPayment({
      paymentId,
      businessId: ctx.business.id,
      source: 'customer_poll',
    });

    res.json({
      payment: result.payment,
      subscription: result.subscription ?? ctx.subscription,
      verifiedStatus: result.verifiedStatus,
      alreadyProcessed: result.alreadyProcessed,
      activated: result.activated,
      message: result.message,
    });
  } catch (error) {
    if (error instanceof StakabaError) {
      res.status(error.status).json({ error: error.message, code: error.code });
      return;
    }
    console.error('POST /api/payments/stakaba/:paymentId/verify failed:', error);
    res.status(500).json({ error: 'Unable to verify payment status right now.' });
  }
});

app.post('/api/payments/stakaba/:paymentId/cancel', requireAuth, async (req: AuthRequest, res) => {
  try {
    const ctx = await resolveBusinessContext(req, res);
    if (!ctx || !requireOwner(ctx, res)) return;

    const paymentId = parsePositiveId(req.params.paymentId);
    if (!paymentId) {
      res.status(400).json({ error: 'Invalid payment ID.' });
      return;
    }

    const result = await cancelPendingStakabaPayment(paymentId, ctx.business.id);
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }

    res.json({
      payment: result.payment,
      message: 'Pending payment cancelled. Your subscription plan was not changed.',
    });
  } catch (error) {
    console.error('POST /api/payments/stakaba/:paymentId/cancel failed:', error);
    res.status(500).json({ error: 'Unable to cancel pending payment.' });
  }
});

// Official Stakaba server-to-server webhook receiver:
// 1. Verifies optional HMAC-SHA256 signature if STAKABA_WEBHOOK_SECRET is configured.
// 2. Deduplicates strictly on (transaction.id, transaction.status) per Stakaba docs.
// 3. NEVER trusts payload status/amount alone — ALWAYS re-verifies via GET /api/v1/transactions/{internalReference}.
app.post('/api/payments/stakaba/webhook', async (req, res) => {
  try {
    const rawBody = (req as express.Request & { rawBody?: Buffer }).rawBody;
    const sigCheck = verifyStakabaWebhookSignature(rawBody, req.headers);

    if (sigCheck.configured && !sigCheck.valid) {
      res.status(401).json({
        error: sigCheck.reason || 'Invalid webhook signature.',
        code: 'INVALID_WEBHOOK_SIGNATURE',
      });
      return;
    }

    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as {
      event?: unknown;
      transaction?: Record<string, unknown>;
    };

    const eventType = typeof body.event === 'string' ? body.event.trim() : '';
    const tx = body.transaction && typeof body.transaction === 'object' ? body.transaction : null;

    if (!eventType || !tx) {
      res.status(400).json({ error: 'Invalid webhook payload structure.' });
      return;
    }

    const txId = typeof tx.id === 'string' ? tx.id.trim() : '';
    const internalReference =
      typeof tx.internalReference === 'string' ? tx.internalReference.trim() : '';
    const status = typeof tx.status === 'string' ? tx.status.trim().toUpperCase() : '';

    if (!internalReference || !isValidStakabaReference(internalReference) || !status) {
      res.status(400).json({ error: 'Webhook missing valid internalReference or status.' });
      return;
    }

    const dedupKey = `stakaba:${txId || internalReference}:${status}`;
    const recorded = await recordWebhookEventIdempotent({
      dedupKey,
      eventType,
      internalReference,
      providerTransactionId: txId || null,
      status,
      signatureVerified: sigCheck.configured ? sigCheck.valid : false,
      payloadJson: JSON.stringify(body),
    });

    if (recorded.isDuplicate) {
      res.status(200).json({ received: true, duplicate: true });
      return;
    }

    if (eventType !== 'transaction.updated') {
      await updateWebhookEventResult(recorded.id, false, `ignored_event:${eventType}`);
      res.status(200).json({ received: true, ignored: true });
      return;
    }

    // Authoritative server-to-server re-verification against Stakaba API
    try {
      const result = await verifyAndSettleStakabaPayment({
        internalReference,
        source: 'webhook',
      });
      await updateWebhookEventResult(
        recorded.id,
        true,
        result.alreadyProcessed
          ? 'already_verified'
          : result.activated
            ? 'activated'
            : `verified_status:${result.verifiedStatus}`,
      );
      res.status(200).json({
        received: true,
        duplicate: false,
        status: result.verifiedStatus,
        activated: result.activated,
      });
    } catch (verifyErr) {
      const reason = verifyErr instanceof StakabaError ? verifyErr.code : 'VERIFY_FAILED';
      await updateWebhookEventResult(recorded.id, false, `error:${reason}`);
      // Unknown internal reference -> return 200 to prevent infinite retries on unrelated merchant events
      if (verifyErr instanceof StakabaError && verifyErr.status === 404) {
        res.status(200).json({ received: true, matched: false });
        return;
      }
      // Amount/currency mismatch -> permanent reject (200 so provider doesn't spam, logged in DB)
      if (
        verifyErr instanceof StakabaError &&
        (verifyErr.code === 'AMOUNT_MISMATCH' ||
          verifyErr.code === 'CURRENCY_MISMATCH' ||
          verifyErr.code === 'REFERENCE_MISMATCH')
      ) {
        res.status(200).json({ received: true, rejected: reason });
        return;
      }
      // Transient provider error -> 502 so Stakaba retries with backoff
      res.status(502).json({ error: 'Unable to verify transaction right now.' });
    }
  } catch (error) {
    console.error('POST /api/payments/stakaba/webhook failed:', error);
    res.status(500).json({ error: 'Webhook processing error.' });
  }
});

// --- Admin Platform Endpoints (Strictly verified via ADMIN_EMAIL on server) ---
app.get('/api/admin/overview', requireAdmin, async (req: AuthRequest, res) => {
  try {
    const overview = await getAdminOverview();
    res.json({
      overview,
      admin: {
        email: req.user!.email ?? '',
        uid: req.user!.uid,
        name: typeof req.user!.name === 'string' ? req.user!.name : '',
        projectId: firebaseConfig.projectId,
      },
    });
  } catch (error) {
    console.error('GET /api/admin/overview failed:', error);
    res.status(500).json({ error: 'Unable to load admin overview.' });
  }
});

app.get('/api/admin/businesses', requireAdmin, async (req: AuthRequest, res) => {
  try {
    const search = typeof req.query.search === 'string' ? req.query.search : '';
    const plan = typeof req.query.plan === 'string' ? req.query.plan : 'all';
    const items = await listAdminBusinesses(search, plan);
    res.json({ businesses: items });
  } catch (error) {
    console.error('GET /api/admin/businesses failed:', error);
    res.status(500).json({ error: 'Unable to load businesses.' });
  }
});

app.get('/api/admin/businesses/:id', requireAdmin, async (req: AuthRequest, res) => {
  try {
    const businessId = parsePositiveId(String(req.params.id));
    if (!businessId) {
      res.status(400).json({ error: 'Invalid business ID.' });
      return;
    }
    const detail = await getAdminBusinessDetail(businessId);
    if (!detail) {
      res.status(404).json({ error: 'Business not found.' });
      return;
    }
    res.json(detail);
  } catch (error) {
    console.error('GET /api/admin/businesses/:id failed:', error);
    res.status(500).json({ error: 'Unable to load business details.' });
  }
});

app.get('/api/admin/users', requireAdmin, async (req: AuthRequest, res) => {
  try {
    const search = typeof req.query.search === 'string' ? req.query.search : '';
    const items = await listAdminUsers(search);
    res.json({ users: items });
  } catch (error) {
    console.error('GET /api/admin/users failed:', error);
    res.status(500).json({ error: 'Unable to load users.' });
  }
});

app.get('/api/admin/subscriptions', requireAdmin, async (_req: AuthRequest, res) => {
  try {
    const data = await listAdminSubscriptionsAndPayments();
    res.json(data);
  } catch (error) {
    console.error('GET /api/admin/subscriptions failed:', error);
    res.status(500).json({ error: 'Unable to load subscriptions.' });
  }
});

const approveUpgradeSchema = z.object({
  paymentConfirmed: z.boolean().refine((v) => v === true, {
    message: 'Confirm that payment has been externally verified before approving.',
  }),
  paymentMethod: z.string().trim().min(2).max(40),
  paymentReference: z
    .string()
    .trim()
    .min(4, 'Enter the verified payment reference/receipt ID (at least 4 characters).')
    .max(120),
  durationMonths: z.coerce.number().int().refine((v) => [1, 3, 6, 12].includes(v), {
    message: 'Duration must be 1, 3, 6, or 12 months.',
  }),
  notes: z.string().trim().max(400).optional().default(''),
});

app.post(
  '/api/admin/subscriptions/:businessId/approve',
  requireAdmin,
  async (req: AuthRequest, res) => {
    try {
      const businessId = parsePositiveId(String(req.params.businessId));
      if (!businessId) {
        res.status(400).json({ error: 'Invalid business ID.' });
        return;
      }
      const parsed = approveUpgradeSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: parsed.error.issues[0]?.message ?? 'Invalid approval payload.',
        });
        return;
      }
      const result = await approvePendingUpgrade({
        businessId,
        adminEmail: req.user!.email ?? '',
        paymentMethod: parsed.data.paymentMethod,
        paymentReference: parsed.data.paymentReference,
        durationMonths: parsed.data.durationMonths,
        notes: parsed.data.notes,
      });
      if ('error' in result) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      res.json({
        subscription: result.subscription,
        payment: result.payment,
        message: 'Verified payment recorded and subscription upgraded.',
      });
    } catch (error) {
      console.error('POST /api/admin/subscriptions/:businessId/approve failed:', error);
      res.status(500).json({ error: 'Unable to approve upgrade request.' });
    }
  },
);

app.post(
  '/api/admin/subscriptions/:businessId/reject',
  requireAdmin,
  async (req: AuthRequest, res) => {
    try {
      const businessId = parsePositiveId(String(req.params.businessId));
      if (!businessId) {
        res.status(400).json({ error: 'Invalid business ID.' });
        return;
      }
      const parsed = z
        .object({ reason: z.string().trim().max(400).optional().default('') })
        .safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid rejection reason.' });
        return;
      }
      const result = await rejectPendingUpgrade({
        businessId,
        adminEmail: req.user!.email ?? '',
        reason: parsed.data.reason,
      });
      if ('error' in result) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      res.json({
        subscription: result.subscription,
        payment: result.payment,
        message: 'Upgrade request rejected. The business remains on its current plan.',
      });
    } catch (error) {
      console.error('POST /api/admin/subscriptions/:businessId/reject failed:', error);
      res.status(500).json({ error: 'Unable to reject upgrade request.' });
    }
  },
);

app.post(
  '/api/admin/payments/:paymentId/verify',
  requireAdmin,
  async (req: AuthRequest, res) => {
    try {
      const paymentId = parsePositiveId(String(req.params.paymentId));
      if (!paymentId) {
        res.status(400).json({ error: 'Kitambulisho cha malipo si sahihi.' });
        return;
      }
      const parsed = z
        .object({
          notes: z.string().trim().max(400).optional().default(''),
        })
        .safeParse(req.body ?? {});
      if (!parsed.success) {
        res.status(400).json({ error: 'Maelezo ya uthibitisho si sahihi.' });
        return;
      }
      const result = await verifyPendingPayment({
        paymentId,
        adminEmail: req.user!.email ?? '',
        notes: parsed.data.notes,
      });
      if ('error' in result) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      res.json({
        subscription: result.subscription,
        payment: result.payment,
        message: 'Malipo yamethibitishwa na mpango wa mteja umewashwa.',
      });
    } catch (error) {
      console.error('POST /api/admin/payments/:paymentId/verify failed:', error);
      res.status(500).json({ error: 'Imeshindikana kuthibitisha malipo.' });
    }
  },
);

app.post(
  '/api/admin/payments/:paymentId/reject',
  requireAdmin,
  async (req: AuthRequest, res) => {
    try {
      const paymentId = parsePositiveId(String(req.params.paymentId));
      if (!paymentId) {
        res.status(400).json({ error: 'Kitambulisho cha malipo si sahihi.' });
        return;
      }
      const parsed = z
        .object({
          reason: z.string().trim().max(400).optional().default(''),
        })
        .safeParse(req.body ?? {});
      if (!parsed.success) {
        res.status(400).json({ error: 'Sababu ya kukataa si sahihi.' });
        return;
      }
      const result = await rejectPendingPayment({
        paymentId,
        adminEmail: req.user!.email ?? '',
        reason: parsed.data.reason,
      });
      if ('error' in result) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      res.json({
        subscription: result.subscription,
        payment: result.payment,
        message: 'Ombi la malipo limekataliwa. Mteja amebaki kwenye mpango wake wa sasa.',
      });
    } catch (error) {
      console.error('POST /api/admin/payments/:paymentId/reject failed:', error);
      res.status(500).json({ error: 'Imeshindikana kukataa ombi la malipo.' });
    }
  },
);

app.get('/api/admin/reports', requireAdmin, async (_req: AuthRequest, res) => {
  try {
    const [overview, platformMetrics, bizRows, userRows, subData] = await Promise.all([
      getAdminOverview(),
      getAdminPlatformMetrics(),
      listAdminBusinesses('', 'all'),
      listAdminUsers(''),
      listAdminSubscriptionsAndPayments(),
    ]);
    res.json({
      overview,
      platformMetrics,
      businesses: bizRows,
      users: userRows,
      payments: subData.payments,
    });
  } catch (error) {
    console.error('GET /api/admin/reports failed:', error);
    res.status(500).json({ error: 'Unable to generate admin reports.' });
  }
});

// --- Full Admin Control Endpoints (Businesses, Subscriptions, Users, Firebase Auth) ---

app.patch('/api/admin/businesses/:id', requireAdmin, async (req: AuthRequest, res) => {
  try {
    const businessId = parsePositiveId(String(req.params.id));
    if (!businessId) {
      res.status(400).json({ error: 'Kitambulisho cha biashara si sahihi.' });
      return;
    }
    const parsed = z
      .object({
        name: z.string().trim().min(2).max(120),
        category: z.string().trim().min(2).max(80),
        phone: z.string().trim().min(5).max(30),
        location: z.string().trim().min(2).max(120),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Taarifa za biashara si sahihi.' });
      return;
    }
    const result = await updateAdminBusiness(businessId, parsed.data);
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json({ business: result.business, message: 'Taarifa za biashara zimehifadhiwa.' });
  } catch (error) {
    console.error('PATCH /api/admin/businesses/:id failed:', error);
    res.status(500).json({ error: 'Imeshindikana kuhariri biashara.' });
  }
});

app.put('/api/admin/businesses/:id/subscription', requireAdmin, async (req: AuthRequest, res) => {
  try {
    const businessId = parsePositiveId(String(req.params.id));
    if (!businessId) {
      res.status(400).json({ error: 'Kitambulisho cha biashara si sahihi.' });
      return;
    }
    const parsed = z
      .object({
        planCode: z.enum(['free', 'basic', 'standard', 'premium']),
        status: z.enum(['active', 'suspended', 'expired']).default('active'),
        durationMonths: z.coerce.number().int().min(0).max(24).default(1),
        clearPending: z.boolean().optional().default(true),
        notes: z.string().trim().max(400).optional().default(''),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Taarifa za mpango si sahihi.' });
      return;
    }
    const result = await updateAdminBusinessSubscription(businessId, {
      planCode: parsed.data.planCode,
      status: parsed.data.status,
      durationMonths: parsed.data.durationMonths,
      clearPending: parsed.data.clearPending,
      notes: parsed.data.notes,
      adminEmail: req.user!.email ?? '',
    });
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json({
      subscription: result.subscription,
      message: 'Mpango wa biashara umesasishwa na mteja amearifiwa.',
    });
  } catch (error) {
    console.error('PUT /api/admin/businesses/:id/subscription failed:', error);
    res.status(500).json({ error: 'Imeshindikana kubadili mpango wa biashara.' });
  }
});

app.delete('/api/admin/businesses/:id', requireAdmin, async (req: AuthRequest, res) => {
  try {
    const businessId = parsePositiveId(String(req.params.id));
    if (!businessId) {
      res.status(400).json({ error: 'Kitambulisho cha biashara si sahihi.' });
      return;
    }
    const result = await deleteAdminBusiness(businessId);
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json({ deleted: result.deleted, message: 'Biashara imefutwa.' });
  } catch (error) {
    console.error('DELETE /api/admin/businesses/:id failed:', error);
    res.status(500).json({ error: 'Imeshindikana kufuta biashara.' });
  }
});

app.patch('/api/admin/users/:id', requireAdmin, async (req: AuthRequest, res) => {
  try {
    const userId = parsePositiveId(String(req.params.id));
    if (!userId) {
      res.status(400).json({ error: 'Kitambulisho cha mtumiaji si sahihi.' });
      return;
    }
    const parsed = z
      .object({
        fullName: z.string().trim().min(1).max(120),
        phone: z.string().trim().max(30).optional().default(''),
        preferredLanguage: z.enum(['sw', 'en']).default('sw'),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Taarifa za mtumiaji si sahihi.' });
      return;
    }
    const result = await updateAdminUser(userId, parsed.data);
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json({ user: result.user, message: 'Taarifa za mtumiaji zimehifadhiwa.' });
  } catch (error) {
    console.error('PATCH /api/admin/users/:id failed:', error);
    res.status(500).json({ error: 'Imeshindikana kuhariri mtumiaji.' });
  }
});

app.delete('/api/admin/users/:id', requireAdmin, async (req: AuthRequest, res) => {
  try {
    const userId = parsePositiveId(String(req.params.id));
    if (!userId) {
      res.status(400).json({ error: 'Kitambulisho cha mtumiaji si sahihi.' });
      return;
    }
    const result = await deleteAdminUser(userId, req.user!.email ?? '');
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json({ deleted: result.deleted, message: 'Akaunti ya mtumiaji imefutwa.' });
  } catch (error) {
    console.error('DELETE /api/admin/users/:id failed:', error);
    res.status(500).json({ error: 'Imeshindikana kufuta akaunti ya mtumiaji.' });
  }
});

app.get('/api/admin/auth-users', requireAdmin, async (_req: AuthRequest, res) => {
  try {
    const items = await listAdminAuthUsers();
    res.json({ authUsers: items });
  } catch (error) {
    console.error('GET /api/admin/auth-users failed:', error);
    res.status(500).json({ error: 'Imeshindikana kupakia akaunti za Firebase Auth.' });
  }
});

app.post('/api/admin/auth-users/sync', requireAdmin, async (_req: AuthRequest, res) => {
  try {
    const result = await syncAdminAuthUsersToDb();
    res.json({
      ...result,
      message:
        result.importedCount > 0
          ? `Watumiaji ${result.importedCount} wapya wameingizwa kutoka Firebase Auth.`
          : 'Akaunti zote za Firebase Auth tayari zipo kwenye database.',
    });
  } catch (error) {
    console.error('POST /api/admin/auth-users/sync failed:', error);
    res.status(500).json({ error: 'Imeshindikana kusawazisha watumiaji.' });
  }
});

app.patch('/api/admin/auth-users/:uid/status', requireAdmin, async (req: AuthRequest, res) => {
  try {
    const uid = String(req.params.uid ?? '').trim();
    if (!uid || uid.length > 128) {
      res.status(400).json({ error: 'UID ya mtumiaji si sahihi.' });
      return;
    }
    const parsed = z.object({ disabled: z.boolean() }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Hali si sahihi.' });
      return;
    }
    const result = await setAdminAuthUserDisabled(uid, parsed.data.disabled, req.user!.uid);
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json({
      uid: result.uid,
      disabled: result.disabled,
      message: result.disabled
        ? 'Akaunti ya Firebase imesimamishwa.'
        : 'Akaunti ya Firebase imewashwa tena.',
    });
  } catch (error) {
    console.error('PATCH /api/admin/auth-users/:uid/status failed:', error);
    res.status(500).json({ error: 'Imeshindikana kubadili hali ya akaunti.' });
  }
});

app.get('/api/admin/settings', requireAdmin, async (req: AuthRequest, res) => {
  try {
    const platformMetrics = await getAdminPlatformMetrics();
    const audioPath = path.resolve(__dirname, 'src/assets/audio/bizmaster-intro-sw.mp3');
    let introAudioAvailable = false;
    let introAudioSizeBytes = 0;
    try {
      const stat = fs.statSync(audioPath);
      if (stat.isFile()) {
        introAudioAvailable = true;
        introAudioSizeBytes = stat.size;
      }
    } catch {
      introAudioAvailable = false;
    }

    res.json({
      adminEmail: req.user!.email ?? '',
      adminConfigured: isAdminConfigured(),
      firebaseProjectId: firebaseConfig.projectId,
      databaseConnected: true,
      introAudio: {
        available: introAudioAvailable,
        sizeBytes: introAudioSizeBytes,
        url: '/src/assets/audio/bizmaster-intro-sw.mp3',
      },
      platformMetrics,
      plans: SUBSCRIPTION_PLANS.map((p) => ({
        code: p.code,
        name: p.name,
        priceTzs: p.priceTzs,
        productLimit: p.productLimit,
        userLimit: p.userLimit,
      })),
    });
  } catch (error) {
    console.error('GET /api/admin/settings failed:', error);
    res.status(500).json({ error: 'Unable to load admin settings.' });
  }
});

// --- Admin Emergency / Broadcast Notifications ---
const adminBroadcastSchema = z.object({
  title: z.string().trim().min(3, 'Enter a short alert title (at least 3 characters).').max(120),
  message: z
    .string()
    .trim()
    .min(5, 'Enter the alert message (at least 5 characters).')
    .max(1000),
  severity: z.enum(['danger', 'warning', 'info', 'success']).default('danger'),
  targetMode: z.enum(['all', 'plan', 'business']).default('all'),
  targetPlan: z.enum(['free', 'basic', 'standard', 'premium']).optional(),
  targetBusinessId: z.coerce.number().int().positive().optional(),
});

app.get('/api/admin/broadcasts', requireAdmin, async (_req: AuthRequest, res) => {
  try {
    const broadcasts = await listAdminBroadcastHistory();
    res.json({ broadcasts });
  } catch (error) {
    console.error('GET /api/admin/broadcasts failed:', error);
    res.status(500).json({ error: 'Unable to load sent announcements.' });
  }
});

app.post('/api/admin/broadcasts', requireAdmin, async (req: AuthRequest, res) => {
  try {
    const parsed = adminBroadcastSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message ?? 'Invalid broadcast message.',
      });
      return;
    }
    const result = await sendAdminBroadcast({
      title: parsed.data.title,
      message: parsed.data.message,
      severity: parsed.data.severity,
      targetMode: parsed.data.targetMode,
      targetPlan: parsed.data.targetPlan,
      targetBusinessId: parsed.data.targetBusinessId,
      adminEmail: req.user!.email ?? '',
    });
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    const broadcasts = await listAdminBroadcastHistory();
    res.status(201).json({
      broadcastId: result.broadcastId,
      recipientCount: result.recipientCount,
      broadcasts,
      message: `Notification sent to ${result.recipientCount} business(es).`,
    });
  } catch (error) {
    console.error('POST /api/admin/broadcasts failed:', error);
    res.status(500).json({ error: 'Unable to send notification.' });
  }
});

app.delete('/api/admin/broadcasts/:broadcastId', requireAdmin, async (req: AuthRequest, res) => {
  try {
    const rawId = String(req.params.broadcastId ?? '').trim();
    if (!/^[a-f0-9]{6,32}$/i.test(rawId)) {
      res.status(400).json({ error: 'Invalid broadcast ID.' });
      return;
    }
    const result = await deleteAdminBroadcast(`broadcast:${rawId}`);
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    const broadcasts = await listAdminBroadcastHistory();
    res.json({
      removedCount: result.removedCount,
      broadcasts,
      message: 'Announcement removed from user notifications.',
    });
  } catch (error) {
    console.error('DELETE /api/admin/broadcasts/:broadcastId failed:', error);
    res.status(500).json({ error: 'Unable to remove announcement.' });
  }
});

// ===== INTERACTIVE VISUAL TUTORIAL CENTER (MAFUNZO) =====

const tutorialStepSchema = z.object({
  title: z.string().trim().min(2).max(160),
  instruction: z.string().trim().min(2).max(1200),
  highlightLabel: z.string().trim().max(80).optional().default(''),
});

const tutorialCategorySchema = z.enum(['mwanzo', 'mauzo', 'fedha', 'ripoti']);
const tutorialVisualKeySchema = z.enum([
  'getting-started',
  'dashboard',
  'products',
  'barcode-scanner',
  'sales',
  'receipts',
  'whatsapp',
  'customers',
  'debts',
  'expenses',
  'suppliers',
  'reports',
  'subscription',
  'halopesa-payments',
  'phone-auth',
  'language-picker',
  'whatsapp-support',
  'ai',
  'settings',
]);
const tutorialTargetSectionSchema = z.enum([
  'dashboard',
  'products',
  'sales',
  'expenses',
  'customers',
  'debts',
  'suppliers',
  'reports',
  'ai',
  'subscription',
  'settings',
]);

const tutorialUpsertSchema = z.object({
  slug: z.string().trim().max(80).optional(),
  title: z.string().trim().min(2).max(180),
  featureTag: z.string().trim().max(60).optional().default(''),
  shortDescription: z.string().trim().min(2).max(400),
  category: tutorialCategorySchema,
  visualKey: tutorialVisualKeySchema,
  targetSection: tutorialTargetSectionSchema,
  targetLabel: z.string().trim().max(80).optional().default('Fungua Sehemu Hii'),
  estimatedMinutes: z.coerce.number().int().min(1).max(60).optional().default(3),
  meaning: z.string().trim().max(1500).optional().default(''),
  importance: z.string().trim().max(1500).optional().default(''),
  steps: z.array(tutorialStepSchema).min(1).max(15),
  exampleScenario: z.string().trim().max(1200).optional().default(''),
  exampleOutcome: z.string().trim().max(1200).optional().default(''),
  tips: z.array(z.string().trim().min(1).max(300)).max(12).optional().default([]),
  mistakes: z.array(z.string().trim().min(1).max(300)).max(12).optional().default([]),
  isPublished: z.boolean().optional().default(true),
  isFeatured: z.boolean().optional().default(false),
});

const tutorialAnnotationPinSchema = z.object({
  number: z.coerce.number().int().min(1).max(20),
  xPercent: z.coerce.number().min(0).max(100),
  yPercent: z.coerce.number().min(0).max(100),
  label: z.string().trim().max(120).optional().default(''),
});

function resolveTutorialUser(user: NonNullable<AuthRequest['user']>) {
  return getOrCreateUser(
    user.uid,
    user.email ?? '',
    typeof user.name === 'string' ? user.name : undefined,
    Boolean(user.email_verified),
  );
}

app.get('/api/tutorials', requireAuth, async (req: AuthRequest, res) => {
  try {
    const userRow = await resolveTutorialUser(req.user!);
    const data = await listTutorialsForUser({
      userId: userRow.id,
      includeUnpublished: false,
    });
    res.json(data);
  } catch (error) {
    console.error('GET /api/tutorials failed:', error);
    res.status(500).json({ error: 'Imeshindikana kupakia mafunzo kwa sasa.' });
  }
});

app.put('/api/tutorials/:id/progress', requireAuth, async (req: AuthRequest, res) => {
  try {
    const tutorialId = parsePositiveId(String(req.params.id));
    if (!tutorialId) {
      res.status(400).json({ error: 'Kitambulisho cha somo si sahihi.' });
      return;
    }
    const parsed = z
      .object({
        completedSteps: z.array(z.number().int().min(0).max(50)).max(50),
        lastStepIndex: z.number().int().min(0).max(50).optional().default(0),
        isCompleted: z.boolean().optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Taarifa za maendeleo ya somo si sahihi.' });
      return;
    }
    const userRow = await resolveTutorialUser(req.user!);
    const result = await saveUserTutorialProgress({
      userId: userRow.id,
      tutorialId,
      completedSteps: parsed.data.completedSteps,
      lastStepIndex: parsed.data.lastStepIndex,
      isCompleted: parsed.data.isCompleted,
    });
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json({ progress: result.progress });
  } catch (error) {
    console.error('PUT /api/tutorials/:id/progress failed:', error);
    res.status(500).json({ error: 'Imeshindikana kuhifadhi maendeleo yako.' });
  }
});

app.get('/api/admin/tutorials', requireAdmin, async (req: AuthRequest, res) => {
  try {
    const userRow = await resolveTutorialUser(req.user!);
    const data = await listTutorialsForUser({
      userId: userRow.id,
      includeUnpublished: true,
    });
    res.json(data);
  } catch (error) {
    console.error('GET /api/admin/tutorials failed:', error);
    res.status(500).json({ error: 'Imeshindikana kupakia orodha ya mafunzo.' });
  }
});

app.put('/api/admin/tutorials/reorder', requireAdmin, async (req: AuthRequest, res) => {
  try {
    const parsed = z
      .object({ orderedIds: z.array(z.number().int().positive()).min(1).max(200) })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Mpangilio wa masomo si sahihi.' });
      return;
    }
    const result = await reorderTutorialsAdmin(parsed.data.orderedIds, req.user!.email ?? '');
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    const userRow = await resolveTutorialUser(req.user!);
    const data = await listTutorialsForUser({ userId: userRow.id, includeUnpublished: true });
    res.json(data);
  } catch (error) {
    console.error('PUT /api/admin/tutorials/reorder failed:', error);
    res.status(500).json({ error: 'Imeshindikana kupanga upya masomo.' });
  }
});

app.post('/api/admin/tutorials', requireAdmin, async (req: AuthRequest, res) => {
  try {
    const parsed = tutorialUpsertSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Tafadhali kamilisha taarifa zote muhimu za somo.' });
      return;
    }
    const created = await createTutorialAdmin({
      ...parsed.data,
      adminEmail: req.user!.email ?? '',
    });
    const userRow = await resolveTutorialUser(req.user!);
    const data = await listTutorialsForUser({ userId: userRow.id, includeUnpublished: true });
    res.status(201).json({ ...data, createdId: created.tutorialId });
  } catch (error) {
    console.error('POST /api/admin/tutorials failed:', error);
    res.status(500).json({ error: 'Imeshindikana kuongeza somo jipya.' });
  }
});

app.put('/api/admin/tutorials/:id', requireAdmin, async (req: AuthRequest, res) => {
  try {
    const tutorialId = parsePositiveId(String(req.params.id));
    if (!tutorialId) {
      res.status(400).json({ error: 'Kitambulisho cha somo si sahihi.' });
      return;
    }
    const parsed = tutorialUpsertSchema.partial().safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Taarifa za kuhariri somo si sahihi.' });
      return;
    }
    const result = await updateTutorialAdmin(tutorialId, {
      ...parsed.data,
      adminEmail: req.user!.email ?? '',
    });
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    const userRow = await resolveTutorialUser(req.user!);
    const data = await listTutorialsForUser({ userId: userRow.id, includeUnpublished: true });
    res.json(data);
  } catch (error) {
    console.error('PUT /api/admin/tutorials/:id failed:', error);
    res.status(500).json({ error: 'Imeshindikana kuhifadhi mabadiliko ya somo.' });
  }
});

app.delete('/api/admin/tutorials/:id', requireAdmin, async (req: AuthRequest, res) => {
  try {
    const tutorialId = parsePositiveId(String(req.params.id));
    if (!tutorialId) {
      res.status(400).json({ error: 'Kitambulisho cha somo si sahihi.' });
      return;
    }
    const result = await deleteTutorialAdmin(tutorialId);
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    const userRow = await resolveTutorialUser(req.user!);
    const data = await listTutorialsForUser({ userId: userRow.id, includeUnpublished: true });
    res.json(data);
  } catch (error) {
    console.error('DELETE /api/admin/tutorials/:id failed:', error);
    res.status(500).json({ error: 'Imeshindikana kufuta somo.' });
  }
});

app.post(
  '/api/admin/tutorials/:id/images',
  requireAdmin,
  express.json({ limit: '5mb' }),
  async (req: AuthRequest, res) => {
    try {
      const tutorialId = parsePositiveId(String(req.params.id));
      if (!tutorialId) {
        res.status(400).json({ error: 'Kitambulisho cha somo si sahihi.' });
        return;
      }
      const parsed = z
        .object({
          imageId: z.number().int().positive().optional(),
          stepIndex: z.number().int().min(0).max(50).nullable().optional().default(null),
          caption: z.string().trim().max(240).optional().default(''),
          annotations: z.array(tutorialAnnotationPinSchema).max(12).optional().default([]),
          imageDataUrl: z.string().min(30).max(3_600_000),
        })
        .safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Taarifa za picha si sahihi (tumia PNG, JPG au WEBP).' });
        return;
      }
      const result = await addOrReplaceTutorialImageAdmin({
        tutorialId,
        imageId: parsed.data.imageId,
        stepIndex: parsed.data.stepIndex,
        caption: parsed.data.caption,
        annotations: parsed.data.annotations,
        imageDataUrl: parsed.data.imageDataUrl,
        adminEmail: req.user!.email ?? '',
      });
      if (!result.ok) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      const userRow = await resolveTutorialUser(req.user!);
      const data = await listTutorialsForUser({ userId: userRow.id, includeUnpublished: true });
      res.status(201).json(data);
    } catch (error) {
      console.error('POST /api/admin/tutorials/:id/images failed:', error);
      res.status(500).json({ error: 'Imeshindikana kupakia picha ya mafunzo.' });
    }
  },
);

app.delete(
  '/api/admin/tutorials/:id/images/:imageId',
  requireAdmin,
  async (req: AuthRequest, res) => {
    try {
      const tutorialId = parsePositiveId(String(req.params.id));
      const imageId = parsePositiveId(String(req.params.imageId));
      if (!tutorialId || !imageId) {
        res.status(400).json({ error: 'Kitambulisho cha picha si sahihi.' });
        return;
      }
      const result = await deleteTutorialImageAdmin(tutorialId, imageId);
      if (!result.ok) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      const userRow = await resolveTutorialUser(req.user!);
      const data = await listTutorialsForUser({ userId: userRow.id, includeUnpublished: true });
      res.json(data);
    } catch (error) {
      console.error('DELETE /api/admin/tutorials/:id/images/:imageId failed:', error);
      res.status(500).json({ error: 'Imeshindikana kuondoa picha.' });
    }
  },
);

// Unknown API routes return clean JSON 404
app.use('/api/*', (_req, res) => {
  res.status(404).json({ error: 'API route not found.' });
});

// Serve Android Digital Asset Links for PWABuilder TWA verification without exposing other dotfiles
app.get('/.well-known/assetlinks.json', (_req, res) => {
  const candidates = [
    path.resolve(__dirname, 'dist', '.well-known', 'assetlinks.json'),
    path.resolve(__dirname, 'public', '.well-known', 'assetlinks.json'),
  ];
  const filePath = candidates.find((candidate) => fs.existsSync(candidate));
  if (!filePath) {
    res.status(404).json({ error: 'Digital Asset Links file not configured yet.' });
    return;
  }
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache');
  res.sendFile(filePath);
});

async function startServer() {
  const port = Number(process.env['PORT'] ?? 3000);
  const isProd = process.env['NODE_ENV'] === 'production';

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(
      express.static(distDir, {
        setHeaders(res, filePath) {
          if (filePath.endsWith('manifest.webmanifest')) {
            res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
            res.setHeader('Cache-Control', 'no-cache');
          } else if (filePath.endsWith('sw.js')) {
            res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
            res.setHeader('Service-Worker-Allowed', '/');
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
          } else if (filePath.endsWith('index.html')) {
            res.setHeader('Cache-Control', 'no-cache');
          }
        },
      }),
    );
    app.get('*', (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`BIZMASTER TZ server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});

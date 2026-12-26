import crypto from 'crypto';
import { and, count, desc, eq, isNotNull, sql } from 'drizzle-orm';
import { db } from './index.ts';
import {
  businesses,
  customers,
  debts,
  expenses,
  notifications,
  products,
  sales,
  subscriptionPayments,
  subscriptions,
  suppliers,
  tutorialImages,
  tutorialProgress,
  tutorials,
  users,
} from './schema.ts';
import { PLAN_BY_CODE, type PlanCode } from '../shared/plans.ts';
import { emitNotification } from './debtAndNotificationService.ts';

function wrapAdminDbError(label: string, error: unknown): never {
  console.error(`Admin DB error (${label}):`, error);
  throw new Error('Unable to complete admin database request.', { cause: error });
}

export async function getAdminOverview() {
  try {
    const [
      businessCountRow,
      userCountRow,
      subsRows,
      verifiedRevRow,
      recentUsers,
      recentBusinesses,
      pendingRequestsRows,
      recentPaymentsRows,
    ] = await Promise.all([
      db.select({ count: count() }).from(businesses),
      db.select({ count: count() }).from(users),
      db
        .select({
          planCode: subscriptions.planCode,
          status: subscriptions.status,
          pendingUpgradePlan: subscriptions.pendingUpgradePlan,
          expiresAt: subscriptions.expiresAt,
        })
        .from(subscriptions),
      db
        .select({
          total: sql<number>`COALESCE(SUM(${subscriptionPayments.amountTzs}), 0)::bigint`,
        })
        .from(subscriptionPayments)
        .where(eq(subscriptionPayments.status, 'verified')),
      db.select({ createdAt: users.createdAt }).from(users).orderBy(desc(users.createdAt)).limit(500),
      db
        .select({ createdAt: businesses.createdAt })
        .from(businesses)
        .orderBy(desc(businesses.createdAt))
        .limit(500),
      db
        .select({
          businessId: businesses.id,
          businessName: businesses.name,
          ownerEmail: users.email,
          ownerName: users.fullName,
          currentPlan: subscriptions.planCode,
          pendingUpgradePlan: subscriptions.pendingUpgradePlan,
          pendingRequestedAt: subscriptions.pendingRequestedAt,
        })
        .from(subscriptions)
        .innerJoin(businesses, eq(subscriptions.businessId, businesses.id))
        .innerJoin(users, eq(businesses.ownerUserId, users.id))
        .where(isNotNull(subscriptions.pendingUpgradePlan))
        .orderBy(desc(subscriptions.pendingRequestedAt))
        .limit(10),
      db
        .select({
          id: subscriptionPayments.id,
          businessName: businesses.name,
          planCode: subscriptionPayments.planCode,
          amountTzs: subscriptionPayments.amountTzs,
          paymentMethod: subscriptionPayments.paymentMethod,
          paymentReference: subscriptionPayments.paymentReference,
          status: subscriptionPayments.status,
          verifiedByEmail: subscriptionPayments.verifiedByEmail,
          verifiedAt: subscriptionPayments.verifiedAt,
        })
        .from(subscriptionPayments)
        .innerJoin(businesses, eq(subscriptionPayments.businessId, businesses.id))
        .orderBy(desc(subscriptionPayments.verifiedAt))
        .limit(8),
    ]);

    const now = Date.now();
    const planCounts: Record<PlanCode, number> = {
      free: 0,
      basic: 0,
      standard: 0,
      premium: 0,
    };
    let activeSubscriptions = 0;
    let activePaidSubscriptions = 0;
    let pendingUpgradeRequests = 0;

    for (const s of subsRows) {
      const code = (s.planCode in planCounts ? s.planCode : 'free') as PlanCode;
      planCounts[code] += 1;
      const notExpired = !s.expiresAt || new Date(s.expiresAt).getTime() >= now;
      if (s.status === 'active' && notExpired) {
        activeSubscriptions += 1;
        if (code !== 'free') activePaidSubscriptions += 1;
      }
      if (s.pendingUpgradePlan) {
        pendingUpgradeRequests += 1;
      }
    }

    // Build real 14-day registration trend
    const trendMap = new Map<string, { label: string; users: number; businesses: number }>();
    for (let i = 13; i >= 0; i -= 1) {
      const d = new Date();
      d.setHours(0, 0, 0, 0);
      d.setDate(d.getDate() - i);
      const key = d.toISOString().slice(0, 10);
      trendMap.set(key, {
        label: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
        users: 0,
        businesses: 0,
      });
    }
    for (const u of recentUsers) {
      const entry = trendMap.get(new Date(u.createdAt).toISOString().slice(0, 10));
      if (entry) entry.users += 1;
    }
    for (const b of recentBusinesses) {
      const entry = trendMap.get(new Date(b.createdAt).toISOString().slice(0, 10));
      if (entry) entry.businesses += 1;
    }

    return {
      totalBusinesses: Number(businessCountRow[0]?.count ?? 0),
      totalUsers: Number(userCountRow[0]?.count ?? 0),
      activeSubscriptions,
      activePaidSubscriptions,
      freePlanBusinesses: planCounts.free,
      pendingUpgradeRequests,
      totalVerifiedRevenueTzs: Number(verifiedRevRow[0]?.total ?? 0),
      planBreakdown: [
        { plan: 'Free', code: 'free' as PlanCode, count: planCounts.free },
        { plan: 'Basic', code: 'basic' as PlanCode, count: planCounts.basic },
        { plan: 'Standard', code: 'standard' as PlanCode, count: planCounts.standard },
        { plan: 'Premium', code: 'premium' as PlanCode, count: planCounts.premium },
      ],
      registrationTrend: Array.from(trendMap.values()),
      pendingRequests: pendingRequestsRows.map((r) => ({
        ...r,
        pendingRequestedAt: r.pendingRequestedAt ? r.pendingRequestedAt.toISOString() : null,
      })),
      recentPayments: recentPaymentsRows.map((p) => ({
        ...p,
        verifiedAt: p.verifiedAt.toISOString(),
      })),
    };
  } catch (error) {
    wrapAdminDbError('getAdminOverview', error);
  }
}

export async function listAdminBusinesses(search?: string, planFilter?: string) {
  try {
    const productCounts = await db
      .select({
        businessId: products.businessId,
        cnt: count(),
      })
      .from(products)
      .groupBy(products.businessId);
    const prodMap = new Map<number, number>();
    for (const row of productCounts) {
      prodMap.set(row.businessId, Number(row.cnt));
    }

    const rows = await db
      .select({
        id: businesses.id,
        name: businesses.name,
        category: businesses.category,
        phone: businesses.phone,
        location: businesses.location,
        currency: businesses.currency,
        createdAt: businesses.createdAt,
        ownerId: users.id,
        ownerName: users.fullName,
        ownerEmail: users.email,
        subscriptionId: subscriptions.id,
        planCode: subscriptions.planCode,
        subscriptionStatus: subscriptions.status,
        priceTzs: subscriptions.priceTzs,
        productLimit: subscriptions.productLimit,
        userLimit: subscriptions.userLimit,
        pendingUpgradePlan: subscriptions.pendingUpgradePlan,
        pendingRequestedAt: subscriptions.pendingRequestedAt,
        expiresAt: subscriptions.expiresAt,
        startedAt: subscriptions.startedAt,
      })
      .from(businesses)
      .innerJoin(users, eq(businesses.ownerUserId, users.id))
      .leftJoin(subscriptions, eq(subscriptions.businessId, businesses.id))
      .orderBy(desc(businesses.createdAt));

    const q = (search ?? '').trim().toLowerCase();
    const plan = (planFilter ?? 'all').trim().toLowerCase();

    return rows
      .map((r) => ({
        ...r,
        planCode: (r.planCode ?? 'free') as PlanCode,
        subscriptionStatus: r.subscriptionStatus ?? 'active',
        priceTzs: r.priceTzs ?? 0,
        productCount: prodMap.get(r.id) ?? 0,
        createdAt: r.createdAt.toISOString(),
        pendingRequestedAt: r.pendingRequestedAt ? r.pendingRequestedAt.toISOString() : null,
        expiresAt: r.expiresAt ? r.expiresAt.toISOString() : null,
        startedAt: r.startedAt ? r.startedAt.toISOString() : null,
      }))
      .filter((r) => {
        if (plan !== 'all' && plan !== 'pending') {
          if (r.planCode !== plan) return false;
        }
        if (plan === 'pending' && !r.pendingUpgradePlan) return false;
        if (!q) return true;
        return (
          r.name.toLowerCase().includes(q) ||
          r.ownerName.toLowerCase().includes(q) ||
          r.ownerEmail.toLowerCase().includes(q) ||
          r.phone.toLowerCase().includes(q) ||
          r.location.toLowerCase().includes(q) ||
          r.category.toLowerCase().includes(q)
        );
      });
  } catch (error) {
    wrapAdminDbError('listAdminBusinesses', error);
  }
}

export async function listAdminUsers(search?: string) {
  try {
    const configuredAdmin = (process.env['ADMIN_EMAIL'] ?? '').trim().toLowerCase();
    const rows = await db
      .select({
        id: users.id,
        uid: users.uid,
        email: users.email,
        fullName: users.fullName,
        preferredLanguage: users.preferredLanguage,
        createdAt: users.createdAt,
        businessId: businesses.id,
        businessName: businesses.name,
        businessCategory: businesses.category,
        businessPhone: businesses.phone,
        businessLocation: businesses.location,
        planCode: subscriptions.planCode,
        subscriptionStatus: subscriptions.status,
      })
      .from(users)
      .leftJoin(businesses, eq(businesses.ownerUserId, users.id))
      .leftJoin(subscriptions, eq(subscriptions.businessId, businesses.id))
      .orderBy(desc(users.createdAt));

    const q = (search ?? '').trim().toLowerCase();
    return rows
      .map((r) => ({
        ...r,
        createdAt: r.createdAt.toISOString(),
        planCode: (r.planCode ?? null) as PlanCode | null,
        isPlatformAdmin: Boolean(configuredAdmin && r.email.trim().toLowerCase() === configuredAdmin),
      }))
      .filter((r) => {
        if (!q) return true;
        return (
          r.email.toLowerCase().includes(q) ||
          r.fullName.toLowerCase().includes(q) ||
          (r.businessName ?? '').toLowerCase().includes(q)
        );
      });
  } catch (error) {
    wrapAdminDbError('listAdminUsers', error);
  }
}

export async function getAdminPlatformMetrics() {
  try {
    const [
      prodRow,
      salesRow,
      custRow,
      debtRow,
      expRow,
      supRow,
      tutRows,
      tutImgRow,
      tutProgRow,
    ] = await Promise.all([
      db.select({ count: count() }).from(products),
      db
        .select({
          count: count(),
          totalTzs: sql<number>`COALESCE(SUM(${sales.totalTzs}), 0)::bigint`,
        })
        .from(sales),
      db.select({ count: count() }).from(customers),
      db
        .select({
          openCount: sql<number>`COALESCE(SUM(CASE WHEN ${debts.balanceTzs} > 0 THEN 1 ELSE 0 END), 0)::int`,
          outstandingTzs: sql<number>`COALESCE(SUM(CASE WHEN ${debts.balanceTzs} > 0 THEN ${debts.balanceTzs} ELSE 0 END), 0)::bigint`,
        })
        .from(debts),
      db
        .select({
          count: count(),
          totalTzs: sql<number>`COALESCE(SUM(${expenses.amountTzs}), 0)::bigint`,
        })
        .from(expenses),
      db.select({ count: count() }).from(suppliers),
      db
        .select({
          isPublished: tutorials.isPublished,
        })
        .from(tutorials),
      db.select({ count: count() }).from(tutorialImages),
      db
        .select({ count: count() })
        .from(tutorialProgress)
        .where(eq(tutorialProgress.isCompleted, true)),
    ]);

    const publishedTutorials = tutRows.filter((t) => t.isPublished).length;
    const hiddenTutorials = tutRows.length - publishedTutorials;

    return {
      totalProducts: Number(prodRow[0]?.count ?? 0),
      totalSalesCount: Number(salesRow[0]?.count ?? 0),
      totalSalesVolumeTzs: Number(salesRow[0]?.totalTzs ?? 0),
      totalCustomers: Number(custRow[0]?.count ?? 0),
      openDebtsCount: Number(debtRow[0]?.openCount ?? 0),
      totalOutstandingDebtTzs: Number(debtRow[0]?.outstandingTzs ?? 0),
      totalExpensesCount: Number(expRow[0]?.count ?? 0),
      totalExpensesTzs: Number(expRow[0]?.totalTzs ?? 0),
      totalSuppliers: Number(supRow[0]?.count ?? 0),
      totalTutorials: tutRows.length,
      publishedTutorials,
      hiddenTutorials,
      tutorialImagesCount: Number(tutImgRow[0]?.count ?? 0),
      completedTutorialLessons: Number(tutProgRow[0]?.count ?? 0),
    };
  } catch (error) {
    wrapAdminDbError('getAdminPlatformMetrics', error);
  }
}

export async function getAdminBusinessDetail(businessId: number) {
  try {
    const [bizRow] = await db
      .select({
        id: businesses.id,
        name: businesses.name,
        category: businesses.category,
        phone: businesses.phone,
        location: businesses.location,
        currency: businesses.currency,
        createdAt: businesses.createdAt,
        ownerId: users.id,
        ownerName: users.fullName,
        ownerEmail: users.email,
        ownerLanguage: users.preferredLanguage,
        planCode: subscriptions.planCode,
        subscriptionStatus: subscriptions.status,
        priceTzs: subscriptions.priceTzs,
        productLimit: subscriptions.productLimit,
        userLimit: subscriptions.userLimit,
        pendingUpgradePlan: subscriptions.pendingUpgradePlan,
        pendingRequestedAt: subscriptions.pendingRequestedAt,
        startedAt: subscriptions.startedAt,
        expiresAt: subscriptions.expiresAt,
      })
      .from(businesses)
      .innerJoin(users, eq(businesses.ownerUserId, users.id))
      .leftJoin(subscriptions, eq(subscriptions.businessId, businesses.id))
      .where(eq(businesses.id, businessId))
      .limit(1);

    if (!bizRow) return null;

    const [prodRow, salesRow, custRow, debtRow, expRow, supRow, paymentRows] =
      await Promise.all([
        db.select({ count: count() }).from(products).where(eq(products.businessId, businessId)),
        db
          .select({
            count: count(),
            totalTzs: sql<number>`COALESCE(SUM(${sales.totalTzs}), 0)::bigint`,
          })
          .from(sales)
          .where(eq(sales.businessId, businessId)),
        db.select({ count: count() }).from(customers).where(eq(customers.businessId, businessId)),
        db
          .select({
            openCount: sql<number>`COALESCE(SUM(CASE WHEN ${debts.balanceTzs} > 0 THEN 1 ELSE 0 END), 0)::int`,
            outstandingTzs: sql<number>`COALESCE(SUM(CASE WHEN ${debts.balanceTzs} > 0 THEN ${debts.balanceTzs} ELSE 0 END), 0)::bigint`,
          })
          .from(debts)
          .where(eq(debts.businessId, businessId)),
        db
          .select({
            count: count(),
            totalTzs: sql<number>`COALESCE(SUM(${expenses.amountTzs}), 0)::bigint`,
          })
          .from(expenses)
          .where(eq(expenses.businessId, businessId)),
        db.select({ count: count() }).from(suppliers).where(eq(suppliers.businessId, businessId)),
        db
          .select({
            id: subscriptionPayments.id,
            planCode: subscriptionPayments.planCode,
            amountTzs: subscriptionPayments.amountTzs,
            paymentMethod: subscriptionPayments.paymentMethod,
            paymentReference: subscriptionPayments.paymentReference,
            durationMonths: subscriptionPayments.durationMonths,
            status: subscriptionPayments.status,
            verifiedByEmail: subscriptionPayments.verifiedByEmail,
            notes: subscriptionPayments.notes,
            verifiedAt: subscriptionPayments.verifiedAt,
          })
          .from(subscriptionPayments)
          .where(eq(subscriptionPayments.businessId, businessId))
          .orderBy(desc(subscriptionPayments.verifiedAt)),
      ]);

    return {
      business: {
        ...bizRow,
        planCode: (bizRow.planCode ?? 'free') as PlanCode,
        subscriptionStatus: bizRow.subscriptionStatus ?? 'active',
        priceTzs: bizRow.priceTzs ?? 0,
        createdAt: bizRow.createdAt.toISOString(),
        pendingRequestedAt: bizRow.pendingRequestedAt
          ? bizRow.pendingRequestedAt.toISOString()
          : null,
        startedAt: bizRow.startedAt ? bizRow.startedAt.toISOString() : null,
        expiresAt: bizRow.expiresAt ? bizRow.expiresAt.toISOString() : null,
      },
      metrics: {
        productCount: Number(prodRow[0]?.count ?? 0),
        salesCount: Number(salesRow[0]?.count ?? 0),
        salesVolumeTzs: Number(salesRow[0]?.totalTzs ?? 0),
        customerCount: Number(custRow[0]?.count ?? 0),
        openDebtsCount: Number(debtRow[0]?.openCount ?? 0),
        outstandingDebtTzs: Number(debtRow[0]?.outstandingTzs ?? 0),
        expenseCount: Number(expRow[0]?.count ?? 0),
        expensesTzs: Number(expRow[0]?.totalTzs ?? 0),
        supplierCount: Number(supRow[0]?.count ?? 0),
      },
      payments: paymentRows.map((p) => ({
        ...p,
        verifiedAt: p.verifiedAt.toISOString(),
      })),
    };
  } catch (error) {
    wrapAdminDbError('getAdminBusinessDetail', error);
  }
}

export async function listAdminSubscriptionsAndPayments() {
  try {
    const [subs, payments] = await Promise.all([
      listAdminBusinesses('', 'all'),
      db
        .select({
          id: subscriptionPayments.id,
          businessId: subscriptionPayments.businessId,
          businessName: businesses.name,
          ownerEmail: users.email,
          planCode: subscriptionPayments.planCode,
          amountTzs: subscriptionPayments.amountTzs,
          paymentMethod: subscriptionPayments.paymentMethod,
          paymentReference: subscriptionPayments.paymentReference,
          durationMonths: subscriptionPayments.durationMonths,
          status: subscriptionPayments.status,
          verifiedByEmail: subscriptionPayments.verifiedByEmail,
          notes: subscriptionPayments.notes,
          verifiedAt: subscriptionPayments.verifiedAt,
        })
        .from(subscriptionPayments)
        .innerJoin(businesses, eq(subscriptionPayments.businessId, businesses.id))
        .innerJoin(users, eq(businesses.ownerUserId, users.id))
        .orderBy(desc(subscriptionPayments.verifiedAt)),
    ]);

    return {
      subscriptions: subs,
      payments: payments.map((p) => ({
        ...p,
        verifiedAt: p.verifiedAt.toISOString(),
      })),
    };
  } catch (error) {
    wrapAdminDbError('listAdminSubscriptionsAndPayments', error);
  }
}

export async function approvePendingUpgrade(input: {
  businessId: number;
  adminEmail: string;
  paymentMethod: string;
  paymentReference: string;
  durationMonths: number;
  notes: string;
}) {
  try {
    return await db.transaction(async (tx) => {
      const subRows = await tx
        .select()
        .from(subscriptions)
        .where(eq(subscriptions.businessId, input.businessId))
        .limit(1);
      const sub = subRows[0];
      if (!sub) {
        return { error: 'Subscription record not found for this business.', status: 404 as const };
      }
      const targetPlanCode = sub.pendingUpgradePlan as PlanCode | null;
      if (!targetPlanCode || !(targetPlanCode in PLAN_BY_CODE) || targetPlanCode === 'free') {
        return {
          error: 'This business does not have a pending paid upgrade request.',
          status: 400 as const,
        };
      }

      const planDef = PLAN_BY_CODE[targetPlanCode];
      const amountTzs = planDef.priceTzs * input.durationMonths;
      const baseTime =
        sub.expiresAt && new Date(sub.expiresAt).getTime() > Date.now()
          ? new Date(sub.expiresAt)
          : new Date();
      const nextExpiry = new Date(baseTime);
      nextExpiry.setMonth(nextExpiry.getMonth() + input.durationMonths);

      const [updatedSub] = await tx
        .update(subscriptions)
        .set({
          planCode: planDef.code,
          status: 'active',
          priceTzs: planDef.priceTzs,
          productLimit: planDef.productLimit,
          userLimit: planDef.userLimit,
          pendingUpgradePlan: null,
          pendingRequestedAt: null,
          expiresAt: nextExpiry,
          updatedAt: new Date(),
        })
        .where(and(eq(subscriptions.id, sub.id), eq(subscriptions.businessId, input.businessId)))
        .returning();

      const [payment] = await tx
        .insert(subscriptionPayments)
        .values({
          businessId: input.businessId,
          subscriptionId: sub.id,
          planCode: planDef.code,
          amountTzs,
          paymentMethod: input.paymentMethod,
          paymentReference: input.paymentReference.trim(),
          durationMonths: input.durationMonths,
          status: 'verified',
          verifiedByEmail: input.adminEmail,
          notes: input.notes.trim(),
        })
        .returning();

      await emitNotification(tx, input.businessId, {
        type: 'payment_confirmed',
        severity: 'success',
        dedupKey: `sub_pay:${payment.id}`,
        titleKey: 'subPaymentTitle',
        messageKey: 'subPaymentMsg',
        params: {
          plan: planDef.code,
          amount: amountTzs,
          reference: input.paymentReference.trim(),
        },
      });

      return { status: 200 as const, subscription: updatedSub, payment };
    });
  } catch (error) {
    wrapAdminDbError('approvePendingUpgrade', error);
  }
}

export async function rejectPendingUpgrade(input: {
  businessId: number;
  adminEmail: string;
  reason: string;
}) {
  try {
    return await db.transaction(async (tx) => {
      const subRows = await tx
        .select()
        .from(subscriptions)
        .where(eq(subscriptions.businessId, input.businessId))
        .limit(1);
      const sub = subRows[0];
      if (!sub) {
        return { error: 'Subscription record not found for this business.', status: 404 as const };
      }
      if (!sub.pendingUpgradePlan) {
        return {
          error: 'This business does not have a pending upgrade request.',
          status: 400 as const,
        };
      }

      const rejectedPlan = sub.pendingUpgradePlan;
      const [updatedSub] = await tx
        .update(subscriptions)
        .set({
          pendingUpgradePlan: null,
          pendingRequestedAt: null,
          updatedAt: new Date(),
        })
        .where(and(eq(subscriptions.id, sub.id), eq(subscriptions.businessId, input.businessId)))
        .returning();

      const [payment] = await tx
        .insert(subscriptionPayments)
        .values({
          businessId: input.businessId,
          subscriptionId: sub.id,
          planCode: rejectedPlan,
          amountTzs: 0,
          paymentMethod: 'Unverified',
          paymentReference: '',
          durationMonths: 0,
          status: 'rejected',
          verifiedByEmail: input.adminEmail,
          notes: input.reason.trim() || 'Request rejected without verified payment.',
        })
        .returning();

      return { status: 200 as const, subscription: updatedSub, payment };
    });
  } catch (error) {
    wrapAdminDbError('rejectPendingUpgrade', error);
  }
}

export type BroadcastTargetMode = 'all' | 'plan' | 'business';

export async function sendAdminBroadcast(input: {
  title: string;
  message: string;
  severity: 'danger' | 'warning' | 'info' | 'success';
  targetMode: BroadcastTargetMode;
  targetPlan?: PlanCode;
  targetBusinessId?: number;
  adminEmail: string;
}) {
  try {
    let targetBusinessIds: number[] = [];
    let audienceLabel = 'all';

    if (input.targetMode === 'all') {
      const rows = await db.select({ id: businesses.id }).from(businesses);
      targetBusinessIds = rows.map((r) => r.id);
      audienceLabel = 'all';
    } else if (input.targetMode === 'plan' && input.targetPlan) {
      const rows = await db
        .select({ businessId: subscriptions.businessId })
        .from(subscriptions)
        .where(eq(subscriptions.planCode, input.targetPlan));
      targetBusinessIds = rows.map((r) => r.businessId);
      audienceLabel = `plan:${input.targetPlan}`;
    } else if (input.targetMode === 'business' && input.targetBusinessId) {
      const rows = await db
        .select({ id: businesses.id, name: businesses.name })
        .from(businesses)
        .where(eq(businesses.id, input.targetBusinessId))
        .limit(1);
      if (!rows[0]) {
        return { ok: false as const, status: 404 as const, error: 'Business not found.' };
      }
      targetBusinessIds = [rows[0].id];
      audienceLabel = `business:${rows[0].name}`;
    } else {
      return { ok: false as const, status: 400 as const, error: 'Select a valid broadcast target.' };
    }

    if (targetBusinessIds.length === 0) {
      return {
        ok: false as const,
        status: 400 as const,
        error: 'No matching businesses found for this target audience.',
      };
    }

    const broadcastId = crypto.randomBytes(6).toString('hex');
    const dedupKey = `broadcast:${broadcastId}`;
    const cleanTitle = input.title.trim();
    const cleanMessage = input.message.trim();
    const paramsJson = JSON.stringify({
      title: cleanTitle,
      message: cleanMessage,
      broadcastId,
      sentBy: input.adminEmail,
      audience: audienceLabel,
    });

    await db.transaction(async (tx) => {
      const values = targetBusinessIds.map((businessId) => ({
        businessId,
        type: 'admin_broadcast',
        severity: input.severity,
        dedupKey,
        titleKey: 'adminBroadcastTitle',
        messageKey: 'adminBroadcastMsg',
        paramsJson,
      }));
      await tx
        .insert(notifications)
        .values(values)
        .onConflictDoNothing({
          target: [notifications.businessId, notifications.dedupKey],
        });
    });

    return {
      ok: true as const,
      broadcastId,
      dedupKey,
      recipientCount: targetBusinessIds.length,
    };
  } catch (error) {
    wrapAdminDbError('sendAdminBroadcast', error);
  }
}

export async function listAdminBroadcastHistory() {
  try {
    const rows = await db
      .select({
        dedupKey: notifications.dedupKey,
        severity: notifications.severity,
        paramsJson: notifications.paramsJson,
        isRead: notifications.isRead,
        createdAt: notifications.createdAt,
      })
      .from(notifications)
      .where(eq(notifications.type, 'admin_broadcast'))
      .orderBy(desc(notifications.createdAt))
      .limit(500);

    const grouped = new Map<
      string,
      {
        dedupKey: string;
        broadcastId: string;
        title: string;
        message: string;
        severity: 'danger' | 'warning' | 'info' | 'success';
        audience: string;
        sentBy: string;
        recipientCount: number;
        readCount: number;
        createdAt: string;
      }
    >();

    for (const row of rows) {
      let parsed: Record<string, string> = {};
      try {
        parsed = JSON.parse(row.paramsJson) as Record<string, string>;
      } catch {
        parsed = {};
      }
      const existing = grouped.get(row.dedupKey);
      if (existing) {
        existing.recipientCount += 1;
        if (row.isRead) existing.readCount += 1;
      } else {
        grouped.set(row.dedupKey, {
          dedupKey: row.dedupKey,
          broadcastId: parsed.broadcastId ?? row.dedupKey.replace(/^broadcast:/, ''),
          title: parsed.title ?? '',
          message: parsed.message ?? '',
          severity: (['danger', 'warning', 'info', 'success'].includes(row.severity)
            ? row.severity
            : 'info') as 'danger' | 'warning' | 'info' | 'success',
          audience: parsed.audience ?? 'all',
          sentBy: parsed.sentBy ?? '',
          recipientCount: 1,
          readCount: row.isRead ? 1 : 0,
          createdAt: row.createdAt.toISOString(),
        });
      }
    }

    return Array.from(grouped.values()).sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );
  } catch (error) {
    wrapAdminDbError('listAdminBroadcastHistory', error);
  }
}

export async function deleteAdminBroadcast(dedupKey: string) {
  try {
    if (!dedupKey.startsWith('broadcast:')) {
      return { ok: false as const, status: 400 as const, error: 'Invalid broadcast ID.' };
    }
    const deleted = await db
      .delete(notifications)
      .where(and(eq(notifications.type, 'admin_broadcast'), eq(notifications.dedupKey, dedupKey)))
      .returning({ id: notifications.id });
    if (deleted.length === 0) {
      return { ok: false as const, status: 404 as const, error: 'Broadcast not found.' };
    }
    return { ok: true as const, removedCount: deleted.length };
  } catch (error) {
    wrapAdminDbError('deleteAdminBroadcast', error);
  }
}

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
import { adminAuth } from '../lib/firebase-admin.ts';
import { getConfiguredAdminEmails } from '../middleware/auth.ts';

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
      pendingPaymentsRows,
      pendingPaymentsCountRow,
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
          businessId: subscriptionPayments.businessId,
          businessName: businesses.name,
          ownerName: users.fullName,
          ownerEmail: users.email,
          planCode: subscriptionPayments.planCode,
          amountTzs: subscriptionPayments.amountTzs,
          provider: subscriptionPayments.provider,
          environment: subscriptionPayments.environment,
          paymentMethod: subscriptionPayments.paymentMethod,
          network: subscriptionPayments.network,
          mobileNumber: subscriptionPayments.mobileNumber,
          paymentReference: subscriptionPayments.paymentReference,
          durationMonths: subscriptionPayments.durationMonths,
          status: subscriptionPayments.status,
          failureReason: subscriptionPayments.failureReason,
          verifiedByEmail: subscriptionPayments.verifiedByEmail,
          notes: subscriptionPayments.notes,
          createdAt: subscriptionPayments.createdAt,
          verifiedAt: subscriptionPayments.verifiedAt,
        })
        .from(subscriptionPayments)
        .innerJoin(businesses, eq(subscriptionPayments.businessId, businesses.id))
        .innerJoin(users, eq(businesses.ownerUserId, users.id))
        .where(eq(subscriptionPayments.status, 'pending'))
        .orderBy(desc(subscriptionPayments.createdAt), desc(subscriptionPayments.id))
        .limit(25),
      db
        .select({ count: count() })
        .from(subscriptionPayments)
        .where(eq(subscriptionPayments.status, 'pending')),
      db
        .select({
          id: subscriptionPayments.id,
          businessId: subscriptionPayments.businessId,
          businessName: businesses.name,
          ownerName: users.fullName,
          ownerEmail: users.email,
          planCode: subscriptionPayments.planCode,
          amountTzs: subscriptionPayments.amountTzs,
          provider: subscriptionPayments.provider,
          environment: subscriptionPayments.environment,
          paymentMethod: subscriptionPayments.paymentMethod,
          network: subscriptionPayments.network,
          mobileNumber: subscriptionPayments.mobileNumber,
          paymentReference: subscriptionPayments.paymentReference,
          durationMonths: subscriptionPayments.durationMonths,
          status: subscriptionPayments.status,
          failureReason: subscriptionPayments.failureReason,
          verifiedByEmail: subscriptionPayments.verifiedByEmail,
          notes: subscriptionPayments.notes,
          createdAt: subscriptionPayments.createdAt,
          verifiedAt: subscriptionPayments.verifiedAt,
        })
        .from(subscriptionPayments)
        .innerJoin(businesses, eq(subscriptionPayments.businessId, businesses.id))
        .innerJoin(users, eq(businesses.ownerUserId, users.id))
        .orderBy(desc(subscriptionPayments.createdAt), desc(subscriptionPayments.id))
        .limit(10),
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
      pendingPaymentsCount: Number(pendingPaymentsCountRow[0]?.count ?? 0),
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
      pendingPayments: pendingPaymentsRows.map((p) => ({
        ...p,
        createdAt: p.createdAt.toISOString(),
        verifiedAt: p.verifiedAt.toISOString(),
      })),
      recentPayments: recentPaymentsRows.map((p) => ({
        ...p,
        createdAt: p.createdAt.toISOString(),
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
    const adminEmails = new Set(getConfiguredAdminEmails());
    const rows = await db
      .select({
        id: users.id,
        uid: users.uid,
        email: users.email,
        phone: users.phone,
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
        phone: r.phone ?? '',
        createdAt: r.createdAt.toISOString(),
        planCode: (r.planCode ?? null) as PlanCode | null,
        isPlatformAdmin: adminEmails.has(r.email.trim().toLowerCase()),
      }))
      .filter((r) => {
        if (!q) return true;
        return (
          r.email.toLowerCase().includes(q) ||
          r.fullName.toLowerCase().includes(q) ||
          (r.phone ?? '').toLowerCase().includes(q) ||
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
            provider: subscriptionPayments.provider,
            environment: subscriptionPayments.environment,
            paymentMethod: subscriptionPayments.paymentMethod,
            network: subscriptionPayments.network,
            mobileNumber: subscriptionPayments.mobileNumber,
            paymentReference: subscriptionPayments.paymentReference,
            durationMonths: subscriptionPayments.durationMonths,
            status: subscriptionPayments.status,
            failureReason: subscriptionPayments.failureReason,
            verifiedByEmail: subscriptionPayments.verifiedByEmail,
            notes: subscriptionPayments.notes,
            createdAt: subscriptionPayments.createdAt,
            verifiedAt: subscriptionPayments.verifiedAt,
          })
          .from(subscriptionPayments)
          .where(eq(subscriptionPayments.businessId, businessId))
          .orderBy(desc(subscriptionPayments.createdAt), desc(subscriptionPayments.id)),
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
        createdAt: p.createdAt.toISOString(),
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
          ownerName: users.fullName,
          ownerEmail: users.email,
          planCode: subscriptionPayments.planCode,
          amountTzs: subscriptionPayments.amountTzs,
          provider: subscriptionPayments.provider,
          environment: subscriptionPayments.environment,
          paymentMethod: subscriptionPayments.paymentMethod,
          network: subscriptionPayments.network,
          mobileNumber: subscriptionPayments.mobileNumber,
          paymentReference: subscriptionPayments.paymentReference,
          durationMonths: subscriptionPayments.durationMonths,
          status: subscriptionPayments.status,
          failureReason: subscriptionPayments.failureReason,
          verifiedByEmail: subscriptionPayments.verifiedByEmail,
          notes: subscriptionPayments.notes,
          createdAt: subscriptionPayments.createdAt,
          verifiedAt: subscriptionPayments.verifiedAt,
        })
        .from(subscriptionPayments)
        .innerJoin(businesses, eq(subscriptionPayments.businessId, businesses.id))
        .innerJoin(users, eq(businesses.ownerUserId, users.id))
        .orderBy(desc(subscriptionPayments.createdAt), desc(subscriptionPayments.id)),
    ]);

    return {
      subscriptions: subs,
      payments: payments.map((p) => ({
        ...p,
        createdAt: p.createdAt.toISOString(),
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
        .for('update')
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

      const now = new Date();
      const planDef = PLAN_BY_CODE[targetPlanCode];
      const months = Math.min(12, Math.max(1, Math.round(input.durationMonths)));
      const amountTzs = planDef.priceTzs * months;
      const baseTime =
        sub.expiresAt && new Date(sub.expiresAt).getTime() > now.getTime()
          ? new Date(sub.expiresAt)
          : now;
      const nextExpiry = new Date(baseTime);
      nextExpiry.setMonth(nextExpiry.getMonth() + months);

      const cleanRef = input.paymentReference.trim();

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
          updatedAt: now,
        })
        .where(and(eq(subscriptions.id, sub.id), eq(subscriptions.businessId, input.businessId)))
        .returning();

      // Reuse an existing pending payment row for this business & plan/reference to avoid duplicates
      const existingPendingRows = await tx
        .select()
        .from(subscriptionPayments)
        .where(
          and(
            eq(subscriptionPayments.businessId, input.businessId),
            eq(subscriptionPayments.status, 'pending'),
          ),
        )
        .orderBy(desc(subscriptionPayments.createdAt), desc(subscriptionPayments.id))
        .for('update');

      const matchingPending =
        existingPendingRows.find(
          (p) => p.paymentReference.toUpperCase() === cleanRef.toUpperCase(),
        ) ?? existingPendingRows.find((p) => p.planCode === planDef.code);

      let payment;
      if (matchingPending) {
        const mergedNotes = [matchingPending.notes, input.notes.trim()]
          .filter((s) => Boolean(s && s.trim()))
          .join(' | ');
        const [updatedPay] = await tx
          .update(subscriptionPayments)
          .set({
            planCode: planDef.code,
            amountTzs,
            paymentMethod: input.paymentMethod,
            paymentReference: cleanRef,
            durationMonths: months,
            status: 'verified',
            failureReason: null,
            verifiedByEmail: input.adminEmail,
            notes: mergedNotes,
            verifiedAt: now,
            updatedAt: now,
          })
          .where(eq(subscriptionPayments.id, matchingPending.id))
          .returning();
        payment = updatedPay;
      } else {
        const [insertedPay] = await tx
          .insert(subscriptionPayments)
          .values({
            businessId: input.businessId,
            subscriptionId: sub.id,
            planCode: planDef.code,
            amountTzs,
            provider: 'manual',
            environment: 'manual',
            paymentMethod: input.paymentMethod,
            network: input.paymentMethod === 'HaloPesa' ? 'HaloPesa' : null,
            paymentReference: cleanRef,
            durationMonths: months,
            status: 'verified',
            verifiedByEmail: input.adminEmail,
            notes: input.notes.trim(),
            createdAt: now,
            updatedAt: now,
            verifiedAt: now,
          })
          .returning();
        payment = insertedPay;
      }

      await emitNotification(tx, input.businessId, {
        type: 'payment_confirmed',
        severity: 'success',
        dedupKey: `sub_pay:${payment.id}`,
        titleKey: 'subPaymentTitle',
        messageKey: 'subPaymentMsg',
        params: {
          plan: planDef.code,
          amount: amountTzs,
          reference: cleanRef,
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
        .for('update')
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

      const now = new Date();
      const rejectedPlan = sub.pendingUpgradePlan;
      const cleanReason =
        input.reason.trim() ||
        'Ombi limekataliwa bila uthibitisho wa malipo. Wasiliana WhatsApp (+255616085714) kwa msaada.';

      const [updatedSub] = await tx
        .update(subscriptions)
        .set({
          pendingUpgradePlan: null,
          pendingRequestedAt: null,
          updatedAt: now,
        })
        .where(and(eq(subscriptions.id, sub.id), eq(subscriptions.businessId, input.businessId)))
        .returning();

      const pendingRows = await tx
        .select()
        .from(subscriptionPayments)
        .where(
          and(
            eq(subscriptionPayments.businessId, input.businessId),
            eq(subscriptionPayments.status, 'pending'),
          ),
        )
        .orderBy(desc(subscriptionPayments.createdAt), desc(subscriptionPayments.id))
        .for('update');

      let payment;
      const matchingPending = pendingRows.find((p) => p.planCode === rejectedPlan);
      if (matchingPending) {
        const [updatedPay] = await tx
          .update(subscriptionPayments)
          .set({
            status: 'rejected',
            failureReason: cleanReason,
            verifiedByEmail: input.adminEmail,
            notes: cleanReason,
            verifiedAt: now,
            updatedAt: now,
          })
          .where(eq(subscriptionPayments.id, matchingPending.id))
          .returning();
        payment = updatedPay;
      } else {
        const [insertedPay] = await tx
          .insert(subscriptionPayments)
          .values({
            businessId: input.businessId,
            subscriptionId: sub.id,
            planCode: rejectedPlan,
            amountTzs: 0,
            provider: 'manual',
            environment: 'manual',
            paymentMethod: 'Unverified',
            paymentReference: '',
            durationMonths: 0,
            status: 'rejected',
            failureReason: cleanReason,
            verifiedByEmail: input.adminEmail,
            notes: cleanReason,
            createdAt: now,
            updatedAt: now,
            verifiedAt: now,
          })
          .returning();
        payment = insertedPay;
      }

      await emitNotification(tx, input.businessId, {
        type: 'subscription_payment_rejected',
        severity: 'warning',
        dedupKey: `sub_pay_rej:${payment.id}`,
        titleKey: 'subPaymentRejectedTitle',
        messageKey: 'subPaymentRejectedMsg',
        params: {
          plan: rejectedPlan,
          reference: payment.paymentReference || 'N/A',
          reason: cleanReason,
        },
      });

      return { status: 200 as const, subscription: updatedSub, payment };
    });
  } catch (error) {
    wrapAdminDbError('rejectPendingUpgrade', error);
  }
}

export async function verifyPendingPayment(input: {
  paymentId: number;
  adminEmail: string;
  notes?: string;
}) {
  try {
    return await db.transaction(async (tx) => {
      const [payRow] = await tx
        .select()
        .from(subscriptionPayments)
        .where(eq(subscriptionPayments.id, input.paymentId))
        .for('update')
        .limit(1);

      if (!payRow) {
        return { error: 'Ombi la malipo halijapatikana.', status: 404 as const };
      }
      if (payRow.status === 'verified') {
        return {
          error: 'Malipo haya tayari yamethibitishwa.',
          status: 409 as const,
        };
      }

      const planCode = payRow.planCode as PlanCode;
      if (!(planCode in PLAN_BY_CODE) || planCode === 'free') {
        return {
          error: 'Mpango kwenye ombi hili si sahihi.',
          status: 400 as const,
        };
      }

      const [sub] = await tx
        .select()
        .from(subscriptions)
        .where(eq(subscriptions.id, payRow.subscriptionId))
        .for('update')
        .limit(1);

      if (!sub) {
        return { error: 'Rekodi ya usajili haijapatikana kwa biashara hii.', status: 404 as const };
      }

      const now = new Date();
      const planDef = PLAN_BY_CODE[planCode];
      const months = Math.min(12, Math.max(1, Math.round(payRow.durationMonths || 1)));
      const authoritativeAmountTzs = Math.round(planDef.priceTzs * months);
      const baseTime =
        sub.expiresAt && new Date(sub.expiresAt).getTime() > now.getTime()
          ? new Date(sub.expiresAt)
          : now;
      const nextExpiry = new Date(baseTime);
      nextExpiry.setMonth(nextExpiry.getMonth() + months);

      const mergedNotes = [payRow.notes, (input.notes ?? '').trim()]
        .filter((s) => Boolean(s && s.trim()))
        .join(' | ');

      const [updatedPayment] = await tx
        .update(subscriptionPayments)
        .set({
          amountTzs: authoritativeAmountTzs,
          durationMonths: months,
          status: 'verified',
          failureReason: null,
          verifiedByEmail: input.adminEmail,
          notes: mergedNotes,
          verifiedAt: now,
          updatedAt: now,
        })
        .where(eq(subscriptionPayments.id, payRow.id))
        .returning();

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
          updatedAt: now,
        })
        .where(eq(subscriptions.id, sub.id))
        .returning();

      await emitNotification(tx, payRow.businessId, {
        type: 'payment_confirmed',
        severity: 'success',
        dedupKey: `sub_pay:${payRow.id}`,
        titleKey: 'subPaymentTitle',
        messageKey: 'subPaymentMsg',
        params: {
          plan: planDef.code,
          amount: authoritativeAmountTzs,
          reference: payRow.paymentReference || String(payRow.id),
        },
      });

      return { status: 200 as const, subscription: updatedSub, payment: updatedPayment };
    });
  } catch (error) {
    wrapAdminDbError('verifyPendingPayment', error);
  }
}

export async function rejectPendingPayment(input: {
  paymentId: number;
  adminEmail: string;
  reason?: string;
}) {
  try {
    return await db.transaction(async (tx) => {
      const [payRow] = await tx
        .select()
        .from(subscriptionPayments)
        .where(eq(subscriptionPayments.id, input.paymentId))
        .for('update')
        .limit(1);

      if (!payRow) {
        return { error: 'Ombi la malipo halijapatikana.', status: 404 as const };
      }
      if (payRow.status === 'verified') {
        return {
          error: 'Huwezi kukataa malipo ambayo tayari yamethibitishwa.',
          status: 400 as const,
        };
      }
      if (payRow.status === 'rejected') {
        return {
          error: 'Malipo haya tayari yamekataliwa.',
          status: 409 as const,
        };
      }

      const now = new Date();
      const cleanReason =
        (input.reason ?? '').trim() ||
        'Malipo hayajathibitishwa. Tafadhali hakiki kumbukumbu ya SMS au wasiliana WhatsApp (+255616085714).';

      const [updatedPayment] = await tx
        .update(subscriptionPayments)
        .set({
          status: 'rejected',
          failureReason: cleanReason,
          notes: cleanReason,
          verifiedByEmail: input.adminEmail,
          verifiedAt: now,
          updatedAt: now,
        })
        .where(eq(subscriptionPayments.id, payRow.id))
        .returning();

      // Clear pendingUpgradePlan on subscription only if no other pending payments exist for this business
      const [sub] = await tx
        .select()
        .from(subscriptions)
        .where(eq(subscriptions.id, payRow.subscriptionId))
        .for('update')
        .limit(1);

      let updatedSub = sub;
      if (sub && sub.pendingUpgradePlan === payRow.planCode) {
        const otherPending = await tx
          .select({ id: subscriptionPayments.id })
          .from(subscriptionPayments)
          .where(
            and(
              eq(subscriptionPayments.businessId, payRow.businessId),
              eq(subscriptionPayments.status, 'pending'),
            ),
          )
          .limit(1);

        if (otherPending.length === 0) {
          const [cleared] = await tx
            .update(subscriptions)
            .set({
              pendingUpgradePlan: null,
              pendingRequestedAt: null,
              updatedAt: now,
            })
            .where(eq(subscriptions.id, sub.id))
            .returning();
          updatedSub = cleared;
        }
      }

      await emitNotification(tx, payRow.businessId, {
        type: 'subscription_payment_rejected',
        severity: 'warning',
        dedupKey: `sub_pay_rej:${payRow.id}`,
        titleKey: 'subPaymentRejectedTitle',
        messageKey: 'subPaymentRejectedMsg',
        params: {
          plan: payRow.planCode,
          reference: payRow.paymentReference || String(payRow.id),
          reason: cleanReason,
        },
      });

      return { status: 200 as const, subscription: updatedSub, payment: updatedPayment };
    });
  } catch (error) {
    wrapAdminDbError('rejectPendingPayment', error);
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

// --- Full Admin Control: Business, Subscription, User & Firebase Auth Management ---

export async function updateAdminBusiness(
  businessId: number,
  input: { name: string; category: string; phone: string; location: string },
) {
  try {
    const [updated] = await db
      .update(businesses)
      .set({
        name: input.name.trim(),
        category: input.category.trim(),
        phone: input.phone.trim(),
        location: input.location.trim(),
        updatedAt: new Date(),
      })
      .where(eq(businesses.id, businessId))
      .returning();

    if (!updated) {
      return { ok: false as const, status: 404 as const, error: 'Biashara haijapatikana.' };
    }
    return { ok: true as const, business: updated };
  } catch (error) {
    wrapAdminDbError('updateAdminBusiness', error);
  }
}

export async function deleteAdminBusiness(businessId: number) {
  try {
    const [deleted] = await db
      .delete(businesses)
      .where(eq(businesses.id, businessId))
      .returning({ id: businesses.id, name: businesses.name });
    if (!deleted) {
      return { ok: false as const, status: 404 as const, error: 'Biashara haijapatikana.' };
    }
    return { ok: true as const, deleted };
  } catch (error) {
    wrapAdminDbError('deleteAdminBusiness', error);
  }
}

export async function updateAdminBusinessSubscription(
  businessId: number,
  input: {
    planCode: PlanCode;
    status: 'active' | 'suspended' | 'expired';
    durationMonths: number; // 0 = no expiry / keep, 1..24 = extend from max(now, expiresAt)
    clearPending?: boolean;
    notes?: string;
    adminEmail: string;
  },
) {
  try {
    return await db.transaction(async (tx) => {
      const [sub] = await tx
        .select()
        .from(subscriptions)
        .where(eq(subscriptions.businessId, businessId))
        .for('update')
        .limit(1);

      if (!sub) {
        return {
          ok: false as const,
          status: 404 as const,
          error: 'Rekodi ya usajili haijapatikana kwa biashara hii.',
        };
      }

      const planDef = PLAN_BY_CODE[input.planCode];
      if (!planDef) {
        return { ok: false as const, status: 400 as const, error: 'Mpango si sahihi.' };
      }

      const now = new Date();
      let nextExpiry: Date | null = sub.expiresAt ? new Date(sub.expiresAt) : null;
      if (input.planCode === 'free') {
        nextExpiry = null;
      } else if (input.durationMonths > 0) {
        const base =
          sub.expiresAt && new Date(sub.expiresAt).getTime() > now.getTime()
            ? new Date(sub.expiresAt)
            : now;
        nextExpiry = new Date(base);
        nextExpiry.setMonth(nextExpiry.getMonth() + Math.min(24, Math.round(input.durationMonths)));
      }

      const [updatedSub] = await tx
        .update(subscriptions)
        .set({
          planCode: planDef.code,
          status: input.status,
          priceTzs: planDef.priceTzs,
          productLimit: planDef.productLimit,
          userLimit: planDef.userLimit,
          pendingUpgradePlan: input.clearPending ? null : sub.pendingUpgradePlan,
          pendingRequestedAt: input.clearPending ? null : sub.pendingRequestedAt,
          expiresAt: nextExpiry,
          updatedAt: now,
        })
        .where(eq(subscriptions.id, sub.id))
        .returning();

      if (input.clearPending && input.planCode !== 'free' && input.status === 'active') {
        const [pendingPay] = await tx
          .select()
          .from(subscriptionPayments)
          .where(
            and(
              eq(subscriptionPayments.businessId, businessId),
              eq(subscriptionPayments.status, 'pending'),
            ),
          )
          .orderBy(desc(subscriptionPayments.createdAt), desc(subscriptionPayments.id))
          .limit(1);

        if (pendingPay) {
          await tx
            .update(subscriptionPayments)
            .set({
              status: 'verified',
              verifiedByEmail: input.adminEmail,
              verifiedAt: now,
              updatedAt: now,
              notes: [pendingPay.notes, (input.notes ?? '').trim() || 'Imethibitishwa na Admin']
                .filter(Boolean)
                .join(' | '),
            })
            .where(eq(subscriptionPayments.id, pendingPay.id));
        }
      }

      await emitNotification(tx, businessId, {
        type: 'payment_confirmed',
        severity: input.status === 'active' ? 'success' : 'warning',
        dedupKey: `admin_sub:${sub.id}:${now.getTime()}`,
        titleKey: 'subPaymentTitle',
        messageKey: 'subPaymentMsg',
        params: {
          plan: planDef.code,
          amount: planDef.priceTzs * Math.max(1, input.durationMonths || 1),
          reference: (input.notes ?? '').trim() || `ADMIN-${input.status.toUpperCase()}`,
        },
      });

      return { ok: true as const, status: 200 as const, subscription: updatedSub };
    });
  } catch (error) {
    wrapAdminDbError('updateAdminBusinessSubscription', error);
  }
}

export async function updateAdminUser(
  userId: number,
  input: { fullName: string; phone: string; preferredLanguage: 'sw' | 'en' },
) {
  try {
    const cleanPhone = input.phone.trim();
    const digits = cleanPhone.replace(/\D+/g, '');
    let phoneNormalized: string | null = null;
    if (digits.length >= 9) {
      if (digits.startsWith('255') && digits.length >= 12) phoneNormalized = digits;
      else if (digits.startsWith('0') && digits.length === 10) phoneNormalized = `255${digits.slice(1)}`;
      else if (digits.length === 9) phoneNormalized = `255${digits}`;
      else phoneNormalized = digits;
    }

    const [updated] = await db
      .update(users)
      .set({
        fullName: input.fullName.trim(),
        phone: cleanPhone,
        phoneNormalized,
        preferredLanguage: input.preferredLanguage,
      })
      .where(eq(users.id, userId))
      .returning();

    if (!updated) {
      return { ok: false as const, status: 404 as const, error: 'Mtumiaji hajapatikana.' };
    }
    return { ok: true as const, user: updated };
  } catch (error) {
    wrapAdminDbError('updateAdminUser', error);
  }
}

export async function deleteAdminUser(userId: number, currentAdminEmail: string) {
  try {
    const [target] = await db
      .select({ id: users.id, email: users.email, uid: users.uid })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);

    if (!target) {
      return { ok: false as const, status: 404 as const, error: 'Mtumiaji hajapatikana.' };
    }
    if (target.email.trim().toLowerCase() === currentAdminEmail.trim().toLowerCase()) {
      return {
        ok: false as const,
        status: 400 as const,
        error: 'Huwezi kufuta akaunti yako mwenyewe ya Admin.',
      };
    }

    const [deleted] = await db
      .delete(users)
      .where(eq(users.id, userId))
      .returning({ id: users.id, email: users.email });

    return { ok: true as const, deleted };
  } catch (error) {
    wrapAdminDbError('deleteAdminUser', error);
  }
}

export async function listAdminAuthUsers() {
  try {
    const adminEmails = new Set(getConfiguredAdminEmails());
    const [authPage, dbUsers] = await Promise.all([
      adminAuth.listUsers(1000),
      db
        .select({
          id: users.id,
          uid: users.uid,
          email: users.email,
          phone: users.phone,
          fullName: users.fullName,
        })
        .from(users),
    ]);

    const dbByUid = new Map(dbUsers.map((u) => [u.uid, u]));
    const dbByEmail = new Map(dbUsers.map((u) => [u.email.trim().toLowerCase(), u]));

    const items = authPage.users.map((u) => {
      const email = (u.email ?? '').trim();
      const dbMatch = dbByUid.get(u.uid) ?? (email ? dbByEmail.get(email.toLowerCase()) : undefined);
      return {
        uid: u.uid,
        email,
        displayName: u.displayName ?? dbMatch?.fullName ?? '',
        phoneNumber: u.phoneNumber ?? dbMatch?.phone ?? '',
        emailVerified: Boolean(u.emailVerified),
        disabled: Boolean(u.disabled),
        createdAt: u.metadata.creationTime ? new Date(u.metadata.creationTime).toISOString() : null,
        lastSignInAt: u.metadata.lastSignInTime
          ? new Date(u.metadata.lastSignInTime).toISOString()
          : null,
        inDatabase: Boolean(dbMatch),
        dbUserId: dbMatch?.id ?? null,
        isPlatformAdmin: Boolean(email && adminEmails.has(email.toLowerCase())),
      };
    });

    items.sort((a, b) => {
      const ta = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const tb = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      return tb - ta;
    });

    return items;
  } catch (error) {
    wrapAdminDbError('listAdminAuthUsers', error);
  }
}

export async function syncAdminAuthUsersToDb() {
  try {
    const authPage = await adminAuth.listUsers(1000);
    let importedCount = 0;

    for (const u of authPage.users) {
      const email = (u.email ?? '').trim().toLowerCase();
      if (!email) continue;
      const inserted = await db
        .insert(users)
        .values({
          uid: u.uid,
          email,
          phone: (u.phoneNumber ?? '').trim(),
          fullName: (u.displayName ?? '').trim(),
          preferredLanguage: 'sw',
        })
        .onConflictDoNothing({ target: users.uid })
        .returning({ id: users.id });
      if (inserted.length > 0) importedCount += 1;
    }

    return {
      ok: true as const,
      importedCount,
      totalAuthUsers: authPage.users.length,
    };
  } catch (error) {
    wrapAdminDbError('syncAdminAuthUsersToDb', error);
  }
}

export async function setAdminAuthUserDisabled(
  uid: string,
  disabled: boolean,
  currentAdminUid: string,
) {
  try {
    if (uid === currentAdminUid && disabled) {
      return {
        ok: false as const,
        status: 400 as const,
        error: 'Huwezi kusimamisha akaunti yako mwenyewe ya Admin.',
      };
    }
    const updated = await adminAuth.updateUser(uid, { disabled });
    return { ok: true as const, uid: updated.uid, disabled: updated.disabled };
  } catch (error) {
    wrapAdminDbError('setAdminAuthUserDisabled', error);
  }
}


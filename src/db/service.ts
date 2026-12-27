import { and, asc, count, desc, eq, gt, gte, lte, ne, sql } from 'drizzle-orm';
import { db } from './index.ts';
import {
  businesses,
  customers,
  debtPayments,
  debts,
  expenses,
  products,
  sales,
  staffMembers,
  subscriptions,
  suppliers,
  users,
} from './schema.ts';
import { PLAN_BY_CODE, type PlanCode } from '../shared/plans.ts';
import {
  computeDebtStatus,
  emitNotification,
  syncProductStockNotification,
} from './debtAndNotificationService.ts';

function wrapDbError(label: string, error: unknown): never {
  console.error(`Database error (${label}):`, error);
  throw new Error('Unable to complete database request. Please try again.', {
    cause: error,
  });
}

export async function getOrCreateUser(
  uid: string,
  email: string,
  fullName?: string,
  emailVerified = false,
) {
  try {
    const cleanEmail = email.trim().toLowerCase();
    const cleanName = (fullName ?? '').trim();
    const existing = await db
      .select()
      .from(users)
      .where(eq(users.uid, uid))
      .limit(1);

    if (existing[0]) {
      const nextName = cleanName && !existing[0].fullName ? cleanName : existing[0].fullName;
      const updated = await db
        .update(users)
        .set({
          email: cleanEmail || existing[0].email,
          fullName: nextName,
        })
        .where(eq(users.id, existing[0].id))
        .returning();
      return updated[0];
    }

    // Preserve existing businesses created before switching to bizmaster-web,
    // strictly only when Firebase confirms the email address is verified.
    if (emailVerified && cleanEmail) {
      const byEmail = await db
        .select()
        .from(users)
        .where(eq(users.email, cleanEmail))
        .limit(1);
      if (byEmail[0]) {
        const relinked = await db
          .update(users)
          .set({
            uid,
            fullName: cleanName && !byEmail[0].fullName ? cleanName : byEmail[0].fullName,
          })
          .where(eq(users.id, byEmail[0].id))
          .returning();
        return relinked[0];
      }
    }

    const inserted = await db
      .insert(users)
      .values({
        uid,
        email: cleanEmail,
        fullName: cleanName,
        preferredLanguage: 'sw',
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: { email: cleanEmail },
      })
      .returning();
    return inserted[0];
  } catch (error) {
    wrapDbError('getOrCreateUser', error);
  }
}

export function normalizeTzPhoneForAuth(input: string): string | null {
  const digits = input.replace(/[^\d]/g, '');
  let normalized = '';
  if (digits.startsWith('255') && digits.length === 12) {
    normalized = digits;
  } else if (digits.startsWith('0') && digits.length === 10) {
    normalized = `255${digits.slice(1)}`;
  } else if ((digits.startsWith('6') || digits.startsWith('7')) && digits.length === 9) {
    normalized = `255${digits}`;
  } else {
    return null;
  }
  return /^255[67]\d{8}$/.test(normalized) ? normalized : null;
}

export async function updateUserFullName(userId: number, fullName: string) {
  try {
    const updated = await db
      .update(users)
      .set({ fullName: fullName.trim() })
      .where(eq(users.id, userId))
      .returning();
    return updated[0] ?? null;
  } catch (error) {
    wrapDbError('updateUserFullName', error);
  }
}

export async function updateUserPhone(userId: number, rawPhone: string) {
  const cleanPhone = rawPhone.trim();
  const normalized = cleanPhone ? normalizeTzPhoneForAuth(cleanPhone) : null;
  if (cleanPhone && !normalized) {
    throw new Error('Weka namba sahihi ya simu ya Tanzania (mf. 0712345678 au +255712345678).');
  }
  if (normalized) {
    const conflict = await db
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.phoneNormalized, normalized), ne(users.id, userId)))
      .limit(1);
    if (conflict[0]) {
      throw new Error('Namba hii ya simu tayari inatumika na akaunti nyingine.');
    }
  }
  const updated = await db
    .update(users)
    .set({ phone: cleanPhone, phoneNormalized: normalized })
    .where(eq(users.id, userId))
    .returning();
  return updated[0] ?? null;
}

export async function getUserByNormalizedPhone(phoneNormalized: string) {
  try {
    const rows = await db
      .select()
      .from(users)
      .where(eq(users.phoneNormalized, phoneNormalized))
      .limit(1);
    return rows[0] ?? null;
  } catch (error) {
    wrapDbError('getUserByNormalizedPhone', error);
  }
}

export async function updateUserLanguage(userId: number, language: 'en' | 'sw') {
  try {
    const updated = await db
      .update(users)
      .set({ preferredLanguage: language })
      .where(eq(users.id, userId))
      .returning();
    return updated[0] ?? null;
  } catch (error) {
    wrapDbError('updateUserLanguage', error);
  }
}

export async function getBusinessContextByUid(uid: string, emailVerified = false) {
  try {
    const userRows = await db
      .select()
      .from(users)
      .where(eq(users.uid, uid))
      .limit(1);
    const user = userRows[0];
    if (!user) return null;

    const bizRows = await db
      .select()
      .from(businesses)
      .where(eq(businesses.ownerUserId, user.id))
      .limit(1);
    let business = bizRows[0] ?? null;
    let memberRole: 'owner' | 'cashier' = 'owner';

    if (!business) {
      const normalizedEmail = user.email.trim().toLowerCase();
      // Check linked userId first, then verified email invite
      const byUserId = await db
        .select()
        .from(staffMembers)
        .where(and(eq(staffMembers.userId, user.id), eq(staffMembers.status, 'active')))
        .limit(1);
      let membership = byUserId[0] ?? null;

      if (!membership && emailVerified && normalizedEmail) {
        const byEmail = await db
          .select()
          .from(staffMembers)
          .where(and(eq(staffMembers.email, normalizedEmail), eq(staffMembers.status, 'active')))
          .limit(1);
        if (byEmail[0]) {
          const [linked] = await db
            .update(staffMembers)
            .set({
              userId: user.id,
              fullName: byEmail[0].fullName || user.fullName || normalizedEmail.split('@')[0],
              updatedAt: new Date(),
            })
            .where(eq(staffMembers.id, byEmail[0].id))
            .returning();
          membership = linked ?? byEmail[0];
        }
      }

      if (membership) {
        const staffBizRows = await db
          .select()
          .from(businesses)
          .where(eq(businesses.id, membership.businessId))
          .limit(1);
        if (staffBizRows[0]) {
          business = staffBizRows[0];
          memberRole = 'cashier';
        }
      }
    }

    let subscription = null;
    if (business) {
      const subRows = await db
        .select()
        .from(subscriptions)
        .where(eq(subscriptions.businessId, business.id))
        .limit(1);
      subscription = subRows[0] ?? null;
    }

    return { user, business, subscription, memberRole };
  } catch (error) {
    wrapDbError('getBusinessContextByUid', error);
  }
}

export async function setupBusinessWithFreePlan(
  userId: number,
  input: {
    name: string;
    category: string;
    phone: string;
    location: string;
    logoDataUrl: string | null;
  },
) {
  try {
    return await db.transaction(async (tx) => {
      const existing = await tx
        .select()
        .from(businesses)
        .where(eq(businesses.ownerUserId, userId))
        .limit(1);

      let business = existing[0];
      if (business) {
        const updated = await tx
          .update(businesses)
          .set({
            name: input.name,
            category: input.category,
            phone: input.phone,
            location: input.location,
            logoDataUrl: input.logoDataUrl,
            updatedAt: new Date(),
          })
          .where(eq(businesses.id, business.id))
          .returning();
        business = updated[0];
      } else {
        const inserted = await tx
          .insert(businesses)
          .values({
            ownerUserId: userId,
            name: input.name,
            category: input.category,
            phone: input.phone,
            location: input.location,
            logoDataUrl: input.logoDataUrl,
            currency: 'TZS',
          })
          .returning();
        business = inserted[0];
      }

      const existingSub = await tx
        .select()
        .from(subscriptions)
        .where(eq(subscriptions.businessId, business.id))
        .limit(1);

      let subscription = existingSub[0];
      if (!subscription) {
        const freePlan = PLAN_BY_CODE.free;
        const createdSub = await tx
          .insert(subscriptions)
          .values({
            businessId: business.id,
            planCode: freePlan.code,
            status: 'active',
            priceTzs: freePlan.priceTzs,
            productLimit: freePlan.productLimit,
            userLimit: freePlan.userLimit,
          })
          .returning();
        subscription = createdSub[0];
      }

      return { business, subscription };
    });
  } catch (error) {
    wrapDbError('setupBusinessWithFreePlan', error);
  }
}

export async function updateBusinessProfile(
  businessId: number,
  input: {
    name: string;
    category: string;
    phone: string;
    location: string;
    logoDataUrl: string | null;
  },
) {
  try {
    const updated = await db
      .update(businesses)
      .set({
        name: input.name,
        category: input.category,
        phone: input.phone,
        location: input.location,
        logoDataUrl: input.logoDataUrl,
        updatedAt: new Date(),
      })
      .where(eq(businesses.id, businessId))
      .returning();
    return updated[0] ?? null;
  } catch (error) {
    wrapDbError('updateBusinessProfile', error);
  }
}

function getTanzaniaDateKey(dateInput: Date | string): string {
  const d = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;
  // Tanzania is East Africa Time (UTC+3, no DST)
  const eat = new Date(d.getTime() + 3 * 60 * 60 * 1000);
  return eat.toISOString().slice(0, 10);
}

export async function getDashboardSummary(businessId: number) {
  try {
    const [
      salesAgg,
      expensesAgg,
      productStatsRow,
      lowStockItems,
      recentSalesRows,
      recentExpensesRows,
      customerDebtAgg,
      allSalesForAnalytics,
      allExpensesForChart,
    ] = await Promise.all([
      db
        .select({
          totalRevenue: sql<number>`COALESCE(SUM(${sales.totalTzs}), 0)::bigint`,
          totalCost: sql<number>`COALESCE(SUM(${sales.unitCostTzs} * ${sales.quantity}), 0)::bigint`,
          paidTotal: sql<number>`COALESCE(SUM(CASE WHEN ${sales.paymentStatus} = 'Paid' THEN ${sales.totalTzs} ELSE 0 END), 0)::bigint`,
          creditTotal: sql<number>`COALESCE(SUM(CASE WHEN ${sales.paymentStatus} = 'Credit' THEN ${sales.totalTzs} ELSE 0 END), 0)::bigint`,
          count: count(),
        })
        .from(sales)
        .where(eq(sales.businessId, businessId)),
      db
        .select({
          totalAmount: sql<number>`COALESCE(SUM(${expenses.amountTzs}), 0)::bigint`,
          count: count(),
        })
        .from(expenses)
        .where(eq(expenses.businessId, businessId)),
      db
        .select({
          count: count(),
          totalUnits: sql<number>`COALESCE(SUM(${products.stockQty}), 0)::bigint`,
          inventoryValue: sql<number>`COALESCE(SUM(${products.buyingPriceTzs} * ${products.stockQty}), 0)::bigint`,
          retailStockValue: sql<number>`COALESCE(SUM(${products.sellingPriceTzs} * ${products.stockQty}), 0)::bigint`,
          outOfStockCount: sql<number>`COALESCE(SUM(CASE WHEN ${products.stockQty} <= 0 THEN 1 ELSE 0 END), 0)::bigint`,
        })
        .from(products)
        .where(eq(products.businessId, businessId)),
      db
        .select({
          id: products.id,
          name: products.name,
          sku: products.sku,
          stockQty: products.stockQty,
          lowStockThreshold: products.lowStockThreshold,
          unit: products.unit,
        })
        .from(products)
        .where(
          and(
            eq(products.businessId, businessId),
            lte(products.stockQty, products.lowStockThreshold),
          ),
        )
        .orderBy(products.stockQty)
        .limit(8),
      db
        .select({
          id: sales.id,
          itemName: sales.itemName,
          quantity: sales.quantity,
          totalTzs: sales.totalTzs,
          paymentMethod: sales.paymentMethod,
          paymentStatus: sales.paymentStatus,
          soldAt: sales.soldAt,
        })
        .from(sales)
        .where(eq(sales.businessId, businessId))
        .orderBy(desc(sales.soldAt))
        .limit(6),
      db
        .select({
          id: expenses.id,
          title: expenses.title,
          category: expenses.category,
          amountTzs: expenses.amountTzs,
          paymentMethod: expenses.paymentMethod,
          incurredAt: expenses.incurredAt,
        })
        .from(expenses)
        .where(eq(expenses.businessId, businessId))
        .orderBy(desc(expenses.incurredAt))
        .limit(6),
      db
        .select({
          totalDebt: sql<number>`COALESCE(SUM(${customers.debtBalanceTzs}), 0)::bigint`,
        })
        .from(customers)
        .where(eq(customers.businessId, businessId)),
      db
        .select({
          itemName: sales.itemName,
          quantity: sales.quantity,
          unitCostTzs: sales.unitCostTzs,
          totalTzs: sales.totalTzs,
          paymentMethod: sales.paymentMethod,
          paymentStatus: sales.paymentStatus,
          soldAt: sales.soldAt,
        })
        .from(sales)
        .where(eq(sales.businessId, businessId))
        .orderBy(desc(sales.soldAt))
        .limit(500),
      db
        .select({
          amountTzs: expenses.amountTzs,
          incurredAt: expenses.incurredAt,
        })
        .from(expenses)
        .where(eq(expenses.businessId, businessId))
        .orderBy(desc(expenses.incurredAt))
        .limit(500),
    ]);

    const totalSales = Number(salesAgg[0]?.totalRevenue ?? 0);
    const totalCostOfGoods = Number(salesAgg[0]?.totalCost ?? 0);
    const paidSalesTotal = Number(salesAgg[0]?.paidTotal ?? 0);
    const creditSalesTotal = Number(salesAgg[0]?.creditTotal ?? 0);
    const totalExpenses = Number(expensesAgg[0]?.totalAmount ?? 0);
    const estimatedProfit = totalSales - totalCostOfGoods - totalExpenses;
    const totalProducts = Number(productStatsRow[0]?.count ?? 0);
    const totalUnitsInStock = Number(productStatsRow[0]?.totalUnits ?? 0);
    const inventoryValue = Number(productStatsRow[0]?.inventoryValue ?? 0);
    const retailStockValue = Number(productStatsRow[0]?.retailStockValue ?? 0);
    const outOfStockCount = Number(productStatsRow[0]?.outOfStockCount ?? 0);
    const totalCustomerDebt = Number(customerDebtAgg[0]?.totalDebt ?? 0);

    const todayKey = getTanzaniaDateKey(new Date());
    let todaySales = 0;
    let todayCostOfGoods = 0;
    let todaySalesCount = 0;
    let todayExpenses = 0;

    // Build 7-day trend, payment breakdown, and top products from real DB rows only
    const trendMap = new Map<string, { dateKey: string; label: string; sales: number; expenses: number }>();
    const now = new Date();
    for (let i = 6; i >= 0; i -= 1) {
      const d = new Date(now.getTime() - i * 24 * 60 * 60 * 1000);
      const key = getTanzaniaDateKey(d);
      const label = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
      trendMap.set(key, { dateKey: key, label, sales: 0, expenses: 0 });
    }

    const paymentMap = new Map<string, number>();
    const productMap = new Map<string, { name: string; qtySold: number; revenueTzs: number }>();

    for (const s of allSalesForAnalytics) {
      const key = getTanzaniaDateKey(s.soldAt);
      const entry = trendMap.get(key);
      if (entry) entry.sales += s.totalTzs;

      if (key === todayKey) {
        todaySales += s.totalTzs;
        todayCostOfGoods += s.unitCostTzs * s.quantity;
        todaySalesCount += 1;
      }

      if (s.paymentStatus === 'Paid') {
        paymentMap.set(s.paymentMethod, (paymentMap.get(s.paymentMethod) ?? 0) + s.totalTzs);
      }

      const existingProd = productMap.get(s.itemName);
      if (existingProd) {
        existingProd.qtySold += s.quantity;
        existingProd.revenueTzs += s.totalTzs;
      } else {
        productMap.set(s.itemName, {
          name: s.itemName,
          qtySold: s.quantity,
          revenueTzs: s.totalTzs,
        });
      }
    }

    for (const e of allExpensesForChart) {
      const key = getTanzaniaDateKey(e.incurredAt);
      const entry = trendMap.get(key);
      if (entry) entry.expenses += e.amountTzs;

      if (key === todayKey) {
        todayExpenses += e.amountTzs;
      }
    }

    const todayProfit = todaySales - todayCostOfGoods - todayExpenses;

    const paymentBreakdown = Array.from(paymentMap.entries())
      .map(([method, amountTzs]) => ({ method, amountTzs }))
      .sort((a, b) => b.amountTzs - a.amountTzs)
      .slice(0, 6);

    const topProducts = Array.from(productMap.values())
      .sort((a, b) => b.revenueTzs - a.revenueTzs)
      .slice(0, 5);

    // Combine recent transactions chronologically
    const recentTransactions = [
      ...recentSalesRows.map((row) => ({
        id: `sale-${row.id}`,
        type: 'sale' as const,
        label: row.itemName,
        detail: `${row.quantity} × unit · ${row.paymentMethod} · ${row.paymentStatus}`,
        amountTzs: row.totalTzs,
        date: row.soldAt.toISOString(),
      })),
      ...recentExpensesRows.map((row) => ({
        id: `expense-${row.id}`,
        type: 'expense' as const,
        label: row.title,
        detail: `${row.category} · ${row.paymentMethod}`,
        amountTzs: row.amountTzs,
        date: row.incurredAt.toISOString(),
      })),
    ]
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
      .slice(0, 8);

    return {
      totalSales,
      totalExpenses,
      totalCostOfGoods,
      estimatedProfit,
      totalProducts,
      totalCustomerDebt,
      salesCount: Number(salesAgg[0]?.count ?? 0),
      expensesCount: Number(expensesAgg[0]?.count ?? 0),
      todaySales,
      todayCostOfGoods,
      todayExpenses,
      todayProfit,
      todaySalesCount,
      paidSalesTotal,
      creditSalesTotal,
      inventoryValue,
      retailStockValue,
      totalUnitsInStock,
      outOfStockCount,
      paymentBreakdown,
      topProducts,
      lowStockAlerts: lowStockItems,
      recentTransactions,
      chartData: Array.from(trendMap.values()),
    };
  } catch (error) {
    wrapDbError('getDashboardSummary', error);
  }
}

export async function listProducts(businessId: number) {
  try {
    return await db
      .select()
      .from(products)
      .where(eq(products.businessId, businessId))
      .orderBy(desc(products.createdAt));
  } catch (error) {
    wrapDbError('listProducts', error);
  }
}

export async function countProducts(businessId: number) {
  try {
    const rows = await db
      .select({ count: count() })
      .from(products)
      .where(eq(products.businessId, businessId));
    return Number(rows[0]?.count ?? 0);
  } catch (error) {
    wrapDbError('countProducts', error);
  }
}

function normalizeBarcode(raw: string | null | undefined): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function isPgUniqueViolation(error: unknown): boolean {
  const err = error as { code?: string; cause?: { code?: string } };
  return err?.code === '23505' || err?.cause?.code === '23505';
}

export async function getProductByBarcode(businessId: number, barcode: string) {
  try {
    const clean = normalizeBarcode(barcode);
    if (!clean) return null;
    const rows = await db
      .select()
      .from(products)
      .where(and(eq(products.businessId, businessId), eq(products.barcode, clean)))
      .limit(1);
    return rows[0] ?? null;
  } catch (error) {
    wrapDbError('getProductByBarcode', error);
  }
}

export async function createProduct(
  businessId: number,
  input: {
    name: string;
    sku: string;
    barcode?: string | null;
    category: string;
    unit: string;
    buyingPriceTzs: number;
    sellingPriceTzs: number;
    stockQty: number;
    lowStockThreshold: number;
  },
) {
  const barcode = normalizeBarcode(input.barcode);
  try {
    if (barcode) {
      const existing = await db
        .select({ id: products.id })
        .from(products)
        .where(and(eq(products.businessId, businessId), eq(products.barcode, barcode)))
        .limit(1);
      if (existing[0]) {
        throw Object.assign(
          new Error('A product with this barcode already exists in your inventory.'),
          { status: 409, code: 'DUPLICATE_BARCODE' },
        );
      }
    }
    const inserted = await db
      .insert(products)
      .values({ businessId, ...input, barcode })
      .returning();
    if (inserted[0]) {
      await syncProductStockNotification(db, businessId, inserted[0]);
    }
    return inserted[0];
  } catch (error) {
    if (error && typeof error === 'object' && 'status' in error && (error as { status: number }).status === 409) {
      throw error;
    }
    if (isPgUniqueViolation(error)) {
      throw Object.assign(
        new Error('A product with this barcode already exists in your inventory.'),
        { status: 409, code: 'DUPLICATE_BARCODE' },
      );
    }
    wrapDbError('createProduct', error);
  }
}

export async function updateProduct(
  businessId: number,
  productId: number,
  input: {
    name: string;
    sku: string;
    barcode?: string | null;
    category: string;
    unit: string;
    buyingPriceTzs: number;
    sellingPriceTzs: number;
    stockQty: number;
    lowStockThreshold: number;
  },
) {
  const barcode = normalizeBarcode(input.barcode);
  try {
    if (barcode) {
      const dup = await db
        .select({ id: products.id })
        .from(products)
        .where(
          and(
            eq(products.businessId, businessId),
            eq(products.barcode, barcode),
            ne(products.id, productId),
          ),
        )
        .limit(1);
      if (dup[0]) {
        throw Object.assign(
          new Error('A product with this barcode already exists in your inventory.'),
          { status: 409, code: 'DUPLICATE_BARCODE' },
        );
      }
    }
    const updated = await db
      .update(products)
      .set({ ...input, barcode, updatedAt: new Date() })
      .where(and(eq(products.id, productId), eq(products.businessId, businessId)))
      .returning();
    if (updated[0]) {
      await syncProductStockNotification(db, businessId, updated[0]);
    }
    return updated[0] ?? null;
  } catch (error) {
    if (error && typeof error === 'object' && 'status' in error && (error as { status: number }).status === 409) {
      throw error;
    }
    if (isPgUniqueViolation(error)) {
      throw Object.assign(
        new Error('A product with this barcode already exists in your inventory.'),
        { status: 409, code: 'DUPLICATE_BARCODE' },
      );
    }
    wrapDbError('updateProduct', error);
  }
}

export async function deleteProduct(businessId: number, productId: number) {
  try {
    const deleted = await db
      .delete(products)
      .where(and(eq(products.id, productId), eq(products.businessId, businessId)))
      .returning();
    return deleted[0] ?? null;
  } catch (error) {
    wrapDbError('deleteProduct', error);
  }
}

export async function listCustomers(businessId: number) {
  try {
    return await db
      .select()
      .from(customers)
      .where(eq(customers.businessId, businessId))
      .orderBy(desc(customers.createdAt));
  } catch (error) {
    wrapDbError('listCustomers', error);
  }
}

export async function createCustomer(
  businessId: number,
  input: {
    name: string;
    phone: string;
    email: string;
    address: string;
    debtBalanceTzs: number;
    notes: string;
  },
) {
  try {
    return await db.transaction(async (tx) => {
      const inserted = await tx
        .insert(customers)
        .values({ businessId, ...input })
        .returning();
      const customer = inserted[0];
      if (customer && input.debtBalanceTzs > 0) {
        await tx.insert(debts).values({
          businessId,
          customerId: customer.id,
          saleId: null,
          description: 'Opening balance',
          originalAmountTzs: input.debtBalanceTzs,
          amountPaidTzs: 0,
          balanceTzs: input.debtBalanceTzs,
          status: 'Pending',
          debtDate: new Date(),
          dueDate: null,
          notes: input.notes,
        });
      }
      return customer;
    });
  } catch (error) {
    wrapDbError('createCustomer', error);
  }
}

export async function updateCustomer(
  businessId: number,
  customerId: number,
  input: {
    name: string;
    phone: string;
    email: string;
    address: string;
    debtBalanceTzs: number;
    notes: string;
  },
) {
  try {
    const updated = await db
      .update(customers)
      .set(input)
      .where(and(eq(customers.id, customerId), eq(customers.businessId, businessId)))
      .returning();
    return updated[0] ?? null;
  } catch (error) {
    wrapDbError('updateCustomer', error);
  }
}

export async function recordCustomerDebtPayment(
  businessId: number,
  customerId: number,
  amountTzs: number,
  paymentMethod = 'Cash',
  reference = '',
  idempotencyKey: string | null = null,
) {
  try {
    return await db.transaction(async (tx) => {
      const [existingCustomer] = await tx
        .select()
        .from(customers)
        .where(and(eq(customers.id, customerId), eq(customers.businessId, businessId)))
        .limit(1);
      if (!existingCustomer) return null;

      if (amountTzs > existingCustomer.debtBalanceTzs) {
        throw Object.assign(
          new Error('Payment amount cannot exceed the outstanding balance.'),
          { status: 400 },
        );
      }

      // Apply FIFO across open debts so Customers & Debts/Madeni stay in sync
      let remaining = amountTzs;
      const openDebts = await tx
        .select()
        .from(debts)
        .where(
          and(
            eq(debts.businessId, businessId),
            eq(debts.customerId, customerId),
            gt(debts.balanceTzs, 0),
          ),
        )
        .orderBy(asc(debts.debtDate), asc(debts.id));

      for (const debt of openDebts) {
        if (remaining <= 0) break;
        const applied = Math.min(remaining, debt.balanceTzs);
        remaining -= applied;
        const payKey = idempotencyKey ? `${idempotencyKey}-d${debt.id}` : null;
        await tx.insert(debtPayments).values({
          businessId,
          debtId: debt.id,
          customerId,
          amountTzs: applied,
          paymentMethod,
          reference,
          idempotencyKey: payKey,
          notes: '',
          paidAt: new Date(),
        });
        const nextPaid = debt.amountPaidTzs + applied;
        const nextBalance = Math.max(0, debt.originalAmountTzs - nextPaid);
        await tx
          .update(debts)
          .set({
            amountPaidTzs: nextPaid,
            balanceTzs: nextBalance,
            status: computeDebtStatus(nextBalance, nextPaid, debt.dueDate),
            updatedAt: new Date(),
          })
          .where(and(eq(debts.id, debt.id), eq(debts.businessId, businessId)));
      }

      const [updated] = await tx
        .update(customers)
        .set({
          debtBalanceTzs: sql`GREATEST(0, ${customers.debtBalanceTzs} - ${amountTzs})`,
        })
        .where(and(eq(customers.id, customerId), eq(customers.businessId, businessId)))
        .returning();

      if (updated) {
        const payDedup = idempotencyKey
          ? `cust_pay:${idempotencyKey}`
          : `cust_pay:${customerId}:${Date.now()}:${amountTzs}`;
        await emitNotification(tx, businessId, {
          type: 'payment_confirmed',
          severity: 'success',
          dedupKey: payDedup,
          titleKey: 'debtPaymentTitle',
          messageKey: updated.debtBalanceTzs === 0 ? 'debtPaidFullMsg' : 'debtPaidPartialMsg',
          params: {
            customer: updated.name,
            amount: amountTzs,
            balance: updated.debtBalanceTzs,
            method: paymentMethod,
          },
        });
      }

      return updated ?? null;
    });
  } catch (error) {
    if (error && typeof error === 'object' && 'status' in error && (error as { status: number }).status === 400) {
      throw error;
    }
    wrapDbError('recordCustomerDebtPayment', error);
  }
}

export async function deleteCustomer(businessId: number, customerId: number) {
  try {
    const deleted = await db
      .delete(customers)
      .where(and(eq(customers.id, customerId), eq(customers.businessId, businessId)))
      .returning();
    return deleted[0] ?? null;
  } catch (error) {
    wrapDbError('deleteCustomer', error);
  }
}

export async function listSuppliers(businessId: number) {
  try {
    return await db
      .select()
      .from(suppliers)
      .where(eq(suppliers.businessId, businessId))
      .orderBy(desc(suppliers.createdAt));
  } catch (error) {
    wrapDbError('listSuppliers', error);
  }
}

export async function createSupplier(
  businessId: number,
  input: {
    name: string;
    contactPerson: string;
    phone: string;
    email: string;
    category: string;
    notes: string;
  },
) {
  try {
    const inserted = await db
      .insert(suppliers)
      .values({ businessId, ...input })
      .returning();
    return inserted[0];
  } catch (error) {
    wrapDbError('createSupplier', error);
  }
}

export async function updateSupplier(
  businessId: number,
  supplierId: number,
  input: {
    name: string;
    contactPerson: string;
    phone: string;
    email: string;
    category: string;
    notes: string;
  },
) {
  try {
    const updated = await db
      .update(suppliers)
      .set(input)
      .where(and(eq(suppliers.id, supplierId), eq(suppliers.businessId, businessId)))
      .returning();
    return updated[0] ?? null;
  } catch (error) {
    wrapDbError('updateSupplier', error);
  }
}

export async function deleteSupplier(businessId: number, supplierId: number) {
  try {
    const deleted = await db
      .delete(suppliers)
      .where(and(eq(suppliers.id, supplierId), eq(suppliers.businessId, businessId)))
      .returning();
    return deleted[0] ?? null;
  } catch (error) {
    wrapDbError('deleteSupplier', error);
  }
}

export async function listSales(businessId: number) {
  try {
    const rows = await db
      .select({
        id: sales.id,
        businessId: sales.businessId,
        customerId: sales.customerId,
        customerName: customers.name,
        customerPhone: customers.phone,
        productId: sales.productId,
        itemName: sales.itemName,
        quantity: sales.quantity,
        unitPriceTzs: sales.unitPriceTzs,
        unitCostTzs: sales.unitCostTzs,
        totalTzs: sales.totalTzs,
        paymentMethod: sales.paymentMethod,
        paymentStatus: sales.paymentStatus,
        notes: sales.notes,
        soldAt: sales.soldAt,
        debtAmountPaidTzs: debts.amountPaidTzs,
        debtBalanceTzs: debts.balanceTzs,
        debtDueDate: debts.dueDate,
      })
      .from(sales)
      .leftJoin(
        customers,
        and(eq(sales.customerId, customers.id), eq(customers.businessId, businessId)),
      )
      .leftJoin(
        debts,
        and(eq(debts.saleId, sales.id), eq(debts.businessId, businessId)),
      )
      .where(eq(sales.businessId, businessId))
      .orderBy(desc(sales.soldAt));

    return rows.map((row) => ({
      id: row.id,
      businessId: row.businessId,
      customerId: row.customerId,
      customerName: row.customerName,
      customerPhone: row.customerPhone ?? null,
      productId: row.productId,
      itemName: row.itemName,
      quantity: row.quantity,
      unitPriceTzs: row.unitPriceTzs,
      unitCostTzs: row.unitCostTzs,
      totalTzs: row.totalTzs,
      paymentMethod: row.paymentMethod,
      paymentStatus: row.paymentStatus,
      notes: row.notes,
      soldAt: row.soldAt,
      amountPaidTzs:
        row.paymentStatus === 'Credit' ? Number(row.debtAmountPaidTzs ?? 0) : row.totalTzs,
      balanceTzs:
        row.paymentStatus === 'Credit'
          ? Number(row.debtBalanceTzs ?? row.totalTzs)
          : 0,
      dueDate: row.debtDueDate ?? null,
    }));
  } catch (error) {
    wrapDbError('listSales', error);
  }
}

export async function createSaleAtomic(
  businessId: number,
  input: {
    productId: number | null;
    customerId: number | null;
    itemName: string;
    quantity: number;
    unitPriceTzs: number;
    paymentMethod: string;
    paymentStatus: 'Paid' | 'Credit';
    notes: string;
    soldAt: Date;
    dueDate?: Date | null;
  },
) {
  try {
    return await db.transaction(async (tx) => {
      let itemName = input.itemName;
      let unitCostTzs = 0;
      let updatedProduct: {
        id: number;
        name: string;
        unit: string;
        stockQty: number;
        lowStockThreshold: number;
      } | null = null;

      if (input.productId !== null) {
        const [decremented] = await tx
          .update(products)
          .set({
            stockQty: sql`${products.stockQty} - ${input.quantity}`,
            updatedAt: new Date(),
          })
          .where(
            and(
              eq(products.id, input.productId),
              eq(products.businessId, businessId),
              gte(products.stockQty, input.quantity),
            ),
          )
          .returning();

        if (!decremented) {
          const prodRows = await tx
            .select({ name: products.name, stockQty: products.stockQty, unit: products.unit })
            .from(products)
            .where(
              and(
                eq(products.id, input.productId),
                eq(products.businessId, businessId),
              ),
            )
            .limit(1);
          const product = prodRows[0];
          if (!product) {
            return { error: 'Selected product was not found in your inventory.', status: 404 as const };
          }
          return {
            error: `Insufficient stock for ${product.name}. Available: ${product.stockQty} ${product.unit}.`,
            status: 400 as const,
          };
        }

        itemName = decremented.name;
        unitCostTzs = decremented.buyingPriceTzs;
        updatedProduct = {
          id: decremented.id,
          name: decremented.name,
          unit: decremented.unit,
          stockQty: decremented.stockQty,
          lowStockThreshold: decremented.lowStockThreshold,
        };
      }

      if (input.customerId !== null) {
        const custRows = await tx
          .select({ id: customers.id })
          .from(customers)
          .where(
            and(
              eq(customers.id, input.customerId),
              eq(customers.businessId, businessId),
            ),
          )
          .limit(1);
        if (!custRows[0]) {
          return { error: 'Selected customer was not found.', status: 404 as const };
        }
      }

      const totalTzs = input.quantity * input.unitPriceTzs;

      const inserted = await tx
        .insert(sales)
        .values({
          businessId,
          productId: input.productId,
          customerId: input.customerId,
          itemName,
          quantity: input.quantity,
          unitPriceTzs: input.unitPriceTzs,
          unitCostTzs,
          totalTzs,
          paymentMethod: input.paymentMethod,
          paymentStatus: input.paymentStatus,
          notes: input.notes,
          soldAt: input.soldAt,
        })
        .returning();

      const sale = inserted[0];
      let createdDebt = null;

      if (input.paymentStatus === 'Credit' && input.customerId !== null) {
        const dueDate = input.dueDate ?? null;
        const [debtRow] = await tx
          .insert(debts)
          .values({
            businessId,
            customerId: input.customerId,
            saleId: sale.id,
            description: itemName,
            originalAmountTzs: totalTzs,
            amountPaidTzs: 0,
            balanceTzs: totalTzs,
            status: computeDebtStatus(totalTzs, 0, dueDate),
            debtDate: input.soldAt,
            dueDate,
            notes: input.notes,
          })
          .returning();
        createdDebt = debtRow;

        await tx
          .update(customers)
          .set({
            debtBalanceTzs: sql`${customers.debtBalanceTzs} + ${totalTzs}`,
          })
          .where(
            and(
              eq(customers.id, input.customerId),
              eq(customers.businessId, businessId),
            ),
          );
      }

      await emitNotification(tx, businessId, {
        type: 'sale_recorded',
        severity: 'success',
        dedupKey: `sale:${sale.id}`,
        titleKey: input.paymentStatus === 'Credit' ? 'creditSaleTitle' : 'saleRecordedTitle',
        messageKey: input.paymentStatus === 'Credit' ? 'creditSaleMsg' : 'saleRecordedMsg',
        params: {
          item: itemName,
          qty: input.quantity,
          amount: totalTzs,
        },
      });

      if (updatedProduct) {
        await syncProductStockNotification(tx, businessId, updatedProduct);
      }

      return { sale, debt: createdDebt, status: 201 as const };
    });
  } catch (error) {
    wrapDbError('createSaleAtomic', error);
  }
}

export async function createBatchSaleAtomic(
  businessId: number,
  input: {
    items: {
      productId: number | null;
      itemName: string;
      quantity: number;
      unitPriceTzs: number;
    }[];
    customerId: number | null;
    paymentMethod: string;
    paymentStatus: 'Paid' | 'Credit';
    notes: string;
    soldAt: Date;
    dueDate?: Date | null;
  },
) {
  try {
    return await db.transaction(async (tx) => {
      let customerName: string | null = null;
      let customerPhone: string | null = null;

      if (input.customerId !== null) {
        const custRows = await tx
          .select({ id: customers.id, name: customers.name, phone: customers.phone })
          .from(customers)
          .where(
            and(
              eq(customers.id, input.customerId),
              eq(customers.businessId, businessId),
            ),
          )
          .limit(1);
        if (!custRows[0]) {
          return { error: 'Selected customer was not found.', status: 404 as const };
        }
        customerName = custRows[0].name;
        customerPhone = custRows[0].phone || null;
      }

      // Validate stock across aggregated product quantities first
      const qtyByProduct = new Map<number, number>();
      for (const line of input.items) {
        if (line.productId !== null) {
          qtyByProduct.set(line.productId, (qtyByProduct.get(line.productId) ?? 0) + line.quantity);
        }
      }

      const productCache = new Map<
        number,
        { id: number; name: string; unit: string; buyingPriceTzs: number; stockQty: number; lowStockThreshold: number }
      >();

      for (const [productId, neededQty] of qtyByProduct.entries()) {
        const [decremented] = await tx
          .update(products)
          .set({
            stockQty: sql`${products.stockQty} - ${neededQty}`,
            updatedAt: new Date(),
          })
          .where(
            and(
              eq(products.id, productId),
              eq(products.businessId, businessId),
              gte(products.stockQty, neededQty),
            ),
          )
          .returning();

        if (!decremented) {
          const [product] = await tx
            .select({ name: products.name, stockQty: products.stockQty, unit: products.unit })
            .from(products)
            .where(and(eq(products.id, productId), eq(products.businessId, businessId)))
            .limit(1);
          if (!product) {
            throw Object.assign(new Error('Selected product was not found in your inventory.'), {
              status: 404,
            });
          }
          throw Object.assign(
            new Error(`Insufficient stock for ${product.name}. Available: ${product.stockQty} ${product.unit}.`),
            { status: 400 },
          );
        }
        productCache.set(productId, decremented);
      }

      const createdSales: {
        id: number;
        businessId: number;
        customerId: number | null;
        customerName: string | null;
        customerPhone: string | null;
        productId: number | null;
        itemName: string;
        quantity: number;
        unitPriceTzs: number;
        unitCostTzs: number;
        totalTzs: number;
        paymentMethod: string;
        paymentStatus: string;
        notes: string;
        soldAt: Date;
        amountPaidTzs: number;
        balanceTzs: number;
        dueDate: Date | null;
      }[] = [];

      const updatedProducts = new Map<
        number,
        { id: number; name: string; unit: string; stockQty: number; lowStockThreshold: number }
      >();

      for (const line of input.items) {
        let itemName = line.itemName;
        let unitCostTzs = 0;

        if (line.productId !== null) {
          const prod = productCache.get(line.productId)!;
          itemName = prod.name;
          unitCostTzs = prod.buyingPriceTzs;
          updatedProducts.set(prod.id, {
            id: prod.id,
            name: prod.name,
            unit: prod.unit,
            stockQty: prod.stockQty,
            lowStockThreshold: prod.lowStockThreshold,
          });
        }

        const totalTzs = line.quantity * line.unitPriceTzs;
        const [sale] = await tx
          .insert(sales)
          .values({
            businessId,
            productId: line.productId,
            customerId: input.customerId,
            itemName,
            quantity: line.quantity,
            unitPriceTzs: line.unitPriceTzs,
            unitCostTzs,
            totalTzs,
            paymentMethod: input.paymentMethod,
            paymentStatus: input.paymentStatus,
            notes: input.notes,
            soldAt: input.soldAt,
          })
          .returning();

        let balanceTzs = 0;
        let amountPaidTzs = totalTzs;
        const dueDate = input.paymentStatus === 'Credit' ? (input.dueDate ?? null) : null;

        if (input.paymentStatus === 'Credit' && input.customerId !== null) {
          amountPaidTzs = 0;
          balanceTzs = totalTzs;
          await tx.insert(debts).values({
            businessId,
            customerId: input.customerId,
            saleId: sale.id,
            description: itemName,
            originalAmountTzs: totalTzs,
            amountPaidTzs: 0,
            balanceTzs: totalTzs,
            status: computeDebtStatus(totalTzs, 0, dueDate),
            debtDate: input.soldAt,
            dueDate,
            notes: input.notes,
          });
          await tx
            .update(customers)
            .set({
              debtBalanceTzs: sql`${customers.debtBalanceTzs} + ${totalTzs}`,
            })
            .where(
              and(
                eq(customers.id, input.customerId),
                eq(customers.businessId, businessId),
              ),
            );
        }

        await emitNotification(tx, businessId, {
          type: 'sale_recorded',
          severity: 'success',
          dedupKey: `sale:${sale.id}`,
          titleKey: input.paymentStatus === 'Credit' ? 'creditSaleTitle' : 'saleRecordedTitle',
          messageKey: input.paymentStatus === 'Credit' ? 'creditSaleMsg' : 'saleRecordedMsg',
          params: { item: itemName, qty: line.quantity, amount: totalTzs },
        });

        createdSales.push({
          ...sale,
          customerName,
          customerPhone,
          amountPaidTzs,
          balanceTzs,
          dueDate,
        });
      }

      for (const prod of updatedProducts.values()) {
        await syncProductStockNotification(tx, businessId, prod);
      }

      return { sales: createdSales, status: 201 as const };
    });
  } catch (error) {
    const typed = error as { status?: number; message?: string };
    if (typed?.status === 400 || typed?.status === 404) {
      return { error: typed.message || 'Stock check failed.', status: typed.status as 400 | 404 };
    }
    wrapDbError('createBatchSaleAtomic', error);
  }
}

export async function deleteSaleAtomic(businessId: number, saleId: number) {
  try {
    return await db.transaction(async (tx) => {
      const rows = await tx
        .select()
        .from(sales)
        .where(and(eq(sales.id, saleId), eq(sales.businessId, businessId)))
        .limit(1);
      const existing = rows[0];
      if (!existing) return { status: 404 as const, error: 'Sale not found.' };

      const linkedDebtRows = await tx
        .select()
        .from(debts)
        .where(and(eq(debts.saleId, saleId), eq(debts.businessId, businessId)))
        .limit(1);
      const linkedDebt = linkedDebtRows[0];

      if (linkedDebt && linkedDebt.amountPaidTzs > 0) {
        return {
          status: 409 as const,
          error: 'Cannot delete a credit sale that already has recorded debt payments.',
        };
      }

      if (linkedDebt) {
        await tx
          .delete(debts)
          .where(and(eq(debts.id, linkedDebt.id), eq(debts.businessId, businessId)));
      }

      await tx
        .delete(sales)
        .where(and(eq(sales.id, saleId), eq(sales.businessId, businessId)));

      if (existing.productId !== null) {
        const [restoredProduct] = await tx
          .update(products)
          .set({
            stockQty: sql`${products.stockQty} + ${existing.quantity}`,
            updatedAt: new Date(),
          })
          .where(
            and(
              eq(products.id, existing.productId),
              eq(products.businessId, businessId),
            ),
          )
          .returning();
        if (restoredProduct) {
          await syncProductStockNotification(tx, businessId, restoredProduct);
        }
      }

      if (existing.paymentStatus === 'Credit' && existing.customerId !== null) {
        await tx
          .update(customers)
          .set({
            debtBalanceTzs: sql`GREATEST(0, ${customers.debtBalanceTzs} - ${existing.totalTzs})`,
          })
          .where(
            and(
              eq(customers.id, existing.customerId),
              eq(customers.businessId, businessId),
            ),
          );
      }

      return { status: 200 as const, sale: existing };
    });
  } catch (error) {
    wrapDbError('deleteSaleAtomic', error);
  }
}

export async function listExpenses(businessId: number) {
  try {
    return await db
      .select()
      .from(expenses)
      .where(eq(expenses.businessId, businessId))
      .orderBy(desc(expenses.incurredAt));
  } catch (error) {
    wrapDbError('listExpenses', error);
  }
}

export async function createExpense(
  businessId: number,
  input: {
    title: string;
    category: string;
    amountTzs: number;
    paymentMethod: string;
    notes: string;
    incurredAt: Date;
  },
) {
  try {
    const inserted = await db
      .insert(expenses)
      .values({ businessId, ...input })
      .returning();
    return inserted[0];
  } catch (error) {
    wrapDbError('createExpense', error);
  }
}

export async function deleteExpense(businessId: number, expenseId: number) {
  try {
    const deleted = await db
      .delete(expenses)
      .where(and(eq(expenses.id, expenseId), eq(expenses.businessId, businessId)))
      .returning();
    return deleted[0] ?? null;
  } catch (error) {
    wrapDbError('deleteExpense', error);
  }
}

export async function setPendingUpgradePlan(
  businessId: number,
  planCode: PlanCode | null,
) {
  try {
    const updated = await db
      .update(subscriptions)
      .set({
        pendingUpgradePlan: planCode,
        pendingRequestedAt: planCode ? new Date() : null,
        updatedAt: new Date(),
      })
      .where(eq(subscriptions.businessId, businessId))
      .returning();
    return updated[0] ?? null;
  } catch (error) {
    wrapDbError('setPendingUpgradePlan', error);
  }
}

export async function restockProductAtomic(
  businessId: number,
  productId: number,
  addQty: number,
) {
  try {
    return await db.transaction(async (tx) => {
      const [updated] = await tx
        .update(products)
        .set({
          stockQty: sql`${products.stockQty} + ${addQty}`,
          updatedAt: new Date(),
        })
        .where(and(eq(products.id, productId), eq(products.businessId, businessId)))
        .returning();
      if (!updated) return null;
      await syncProductStockNotification(tx, businessId, updated);
      return updated;
    });
  } catch (error) {
    wrapDbError('restockProductAtomic', error);
  }
}

export async function importProductsBatch(
  businessId: number,
  items: {
    name: string;
    sku: string;
    barcode?: string | null;
    category: string;
    unit: string;
    buyingPriceTzs: number;
    sellingPriceTzs: number;
    stockQty: number;
    lowStockThreshold: number;
  }[],
  productLimit: number | null,
) {
  try {
    return await db.transaction(async (tx) => {
      const existingRows = await tx
        .select({ id: products.id, barcode: products.barcode })
        .from(products)
        .where(eq(products.businessId, businessId));

      let currentCount = existingRows.length;
      const seenBarcodes = new Set<string>(
        existingRows
          .map((r) => (r.barcode ?? '').trim())
          .filter((b) => b.length > 0),
      );

      let importedCount = 0;
      const skipped: { row: number; name: string; reason: string }[] = [];

      for (let i = 0; i < items.length; i += 1) {
        const raw = items[i];
        const rowNum = i + 1;
        const cleanName = raw.name.trim();
        if (!cleanName) {
          skipped.push({ row: rowNum, name: '-', reason: 'Missing product name.' });
          continue;
        }
        if (productLimit !== null && currentCount >= productLimit) {
          skipped.push({
            row: rowNum,
            name: cleanName,
            reason: `Plan product limit (${productLimit}) reached.`,
          });
          continue;
        }
        const barcode = normalizeBarcode(raw.barcode);
        if (barcode && seenBarcodes.has(barcode)) {
          skipped.push({
            row: rowNum,
            name: cleanName,
            reason: `Duplicate barcode (${barcode}).`,
          });
          continue;
        }

        const [inserted] = await tx
          .insert(products)
          .values({
            businessId,
            name: cleanName,
            sku: raw.sku.trim(),
            barcode,
            category: raw.category.trim() || 'General',
            unit: raw.unit.trim() || 'pcs',
            buyingPriceTzs: Math.max(0, Math.round(raw.buyingPriceTzs || 0)),
            sellingPriceTzs: Math.max(0, Math.round(raw.sellingPriceTzs || 0)),
            stockQty: Math.max(0, Math.round(raw.stockQty || 0)),
            lowStockThreshold: Math.max(0, Math.round(raw.lowStockThreshold || 5)),
          })
          .returning();

        if (inserted) {
          await syncProductStockNotification(tx, businessId, inserted);
          if (barcode) seenBarcodes.add(barcode);
          currentCount += 1;
          importedCount += 1;
        }
      }

      return { importedCount, skipped };
    });
  } catch (error) {
    wrapDbError('importProductsBatch', error);
  }
}

export async function getDailyClosingSummary(businessId: number, requestedDateKey?: string) {
  try {
    const todayKey = getTanzaniaDateKey(new Date());
    const dateKey =
      requestedDateKey && /^\d{4}-\d{2}-\d{2}$/.test(requestedDateKey)
        ? requestedDateKey
        : todayKey;

    const [allSalesRows, allExpensesRows, allDebtPayRows] = await Promise.all([
      db
        .select({
          totalTzs: sales.totalTzs,
          unitCostTzs: sales.unitCostTzs,
          quantity: sales.quantity,
          paymentMethod: sales.paymentMethod,
          paymentStatus: sales.paymentStatus,
          soldAt: sales.soldAt,
        })
        .from(sales)
        .where(eq(sales.businessId, businessId)),
      db
        .select({
          amountTzs: expenses.amountTzs,
          paymentMethod: expenses.paymentMethod,
          incurredAt: expenses.incurredAt,
        })
        .from(expenses)
        .where(eq(expenses.businessId, businessId)),
      db
        .select({
          amountTzs: debtPayments.amountTzs,
          paymentMethod: debtPayments.paymentMethod,
          paidAt: debtPayments.paidAt,
        })
        .from(debtPayments)
        .where(eq(debtPayments.businessId, businessId)),
    ]);

    const mobileMethods = new Set(['M-Pesa', 'Tigo Pesa', 'Airtel Money', 'HaloPesa']);
    let salesCount = 0;
    let totalSales = 0;
    let totalCostOfGoods = 0;
    let cashSales = 0;
    let mobileMoneySales = 0;
    let bankCardSales = 0;
    let creditSales = 0;
    const paymentMap = new Map<string, number>();

    for (const s of allSalesRows) {
      if (getTanzaniaDateKey(s.soldAt) !== dateKey) continue;
      salesCount += 1;
      totalSales += s.totalTzs;
      totalCostOfGoods += s.unitCostTzs * s.quantity;
      if (s.paymentStatus === 'Credit') {
        creditSales += s.totalTzs;
      } else {
        paymentMap.set(s.paymentMethod, (paymentMap.get(s.paymentMethod) ?? 0) + s.totalTzs);
        if (s.paymentMethod === 'Cash') {
          cashSales += s.totalTzs;
        } else if (mobileMethods.has(s.paymentMethod)) {
          mobileMoneySales += s.totalTzs;
        } else {
          bankCardSales += s.totalTzs;
        }
      }
    }

    let debtPaymentsTotal = 0;
    let debtPaymentsCash = 0;
    for (const dp of allDebtPayRows) {
      if (getTanzaniaDateKey(dp.paidAt) !== dateKey) continue;
      debtPaymentsTotal += dp.amountTzs;
      if (dp.paymentMethod === 'Cash') {
        debtPaymentsCash += dp.amountTzs;
      }
    }

    let totalExpenses = 0;
    let cashExpenses = 0;
    let expensesCount = 0;
    for (const e of allExpensesRows) {
      if (getTanzaniaDateKey(e.incurredAt) !== dateKey) continue;
      expensesCount += 1;
      totalExpenses += e.amountTzs;
      if (e.paymentMethod === 'Cash') {
        cashExpenses += e.amountTzs;
      }
    }

    const expectedCashInDrawer = cashSales + debtPaymentsCash - cashExpenses;
    const estimatedProfit = totalSales - totalCostOfGoods - totalExpenses;
    const paymentBreakdown = Array.from(paymentMap.entries())
      .map(([method, amountTzs]) => ({ method, amountTzs }))
      .sort((a, b) => b.amountTzs - a.amountTzs);

    return {
      dateKey,
      salesCount,
      expensesCount,
      totalSales,
      totalCostOfGoods,
      cashSales,
      mobileMoneySales,
      bankCardSales,
      creditSales,
      debtPaymentsTotal,
      debtPaymentsCash,
      totalExpenses,
      cashExpenses,
      expectedCashInDrawer,
      estimatedProfit,
      paymentBreakdown,
    };
  } catch (error) {
    wrapDbError('getDailyClosingSummary', error);
  }
}

export async function listStaffMembers(businessId: number) {
  try {
    return await db
      .select({
        id: staffMembers.id,
        businessId: staffMembers.businessId,
        userId: staffMembers.userId,
        email: staffMembers.email,
        fullName: staffMembers.fullName,
        role: staffMembers.role,
        status: staffMembers.status,
        createdAt: staffMembers.createdAt,
        updatedAt: staffMembers.updatedAt,
      })
      .from(staffMembers)
      .where(eq(staffMembers.businessId, businessId))
      .orderBy(desc(staffMembers.createdAt));
  } catch (error) {
    wrapDbError('listStaffMembers', error);
  }
}

export async function countActiveStaff(businessId: number) {
  try {
    const rows = await db
      .select({ count: count() })
      .from(staffMembers)
      .where(and(eq(staffMembers.businessId, businessId), eq(staffMembers.status, 'active')));
    return Number(rows[0]?.count ?? 0);
  } catch (error) {
    wrapDbError('countActiveStaff', error);
  }
}

export async function inviteStaffMember(
  businessId: number,
  email: string,
  fullName: string,
) {
  try {
    const normalizedEmail = email.trim().toLowerCase();
    const cleanName = fullName.trim();
    const [existing] = await db
      .select()
      .from(staffMembers)
      .where(and(eq(staffMembers.businessId, businessId), eq(staffMembers.email, normalizedEmail)))
      .limit(1);

    if (existing) {
      const [updated] = await db
        .update(staffMembers)
        .set({
          fullName: cleanName || existing.fullName,
          status: 'active',
          updatedAt: new Date(),
        })
        .where(eq(staffMembers.id, existing.id))
        .returning();
      return { member: updated, reactivated: existing.status !== 'active' };
    }

    const [created] = await db
      .insert(staffMembers)
      .values({
        businessId,
        email: normalizedEmail,
        fullName: cleanName,
        role: 'cashier',
        status: 'active',
      })
      .returning();
    return { member: created, reactivated: false };
  } catch (error) {
    wrapDbError('inviteStaffMember', error);
  }
}

export async function updateStaffStatus(
  businessId: number,
  staffId: number,
  status: 'active' | 'disabled',
) {
  try {
    const [updated] = await db
      .update(staffMembers)
      .set({ status, updatedAt: new Date() })
      .where(and(eq(staffMembers.id, staffId), eq(staffMembers.businessId, businessId)))
      .returning();
    return updated ?? null;
  } catch (error) {
    wrapDbError('updateStaffStatus', error);
  }
}

export async function removeStaffMember(businessId: number, staffId: number) {
  try {
    const [deleted] = await db
      .delete(staffMembers)
      .where(and(eq(staffMembers.id, staffId), eq(staffMembers.businessId, businessId)))
      .returning();
    return deleted ?? null;
  } catch (error) {
    wrapDbError('removeStaffMember', error);
  }
}


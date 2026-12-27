import { and, count, desc, eq, inArray, isNull, lte, sql } from 'drizzle-orm';
import { db } from './index.ts';
import {
  customers,
  debtPayments,
  debts,
  notifications,
  products,
  sales,
  subscriptions,
} from './schema.ts';
import { PLAN_BY_CODE, type PlanCode } from '../shared/plans.ts';

export type DebtStatus = 'Pending' | 'Partially Paid' | 'Paid' | 'Overdue';
export type NotificationType =
  | 'low_stock'
  | 'out_of_stock'
  | 'plan_limit'
  | 'subscription_expiry'
  | 'sale_recorded'
  | 'payment_confirmed'
  | 'subscription_payment_rejected'
  | 'admin_broadcast';
export type NotificationSeverity = 'info' | 'warning' | 'danger' | 'success';

type DbExecutor = typeof db | Parameters<Parameters<typeof db.transaction>[0]>[0];

function wrapDbError(label: string, error: unknown): never {
  console.error(`Database error (${label}):`, error);
  throw new Error('Unable to complete database request. Please try again.', {
    cause: error,
  });
}

function startOfTodayUtc(): Date {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

export function computeDebtStatus(
  balanceTzs: number,
  amountPaidTzs: number,
  dueDate: Date | string | null | undefined,
): DebtStatus {
  if (balanceTzs <= 0) return 'Paid';
  if (dueDate) {
    const due = dueDate instanceof Date ? dueDate : new Date(dueDate);
    if (!Number.isNaN(due.getTime())) {
      const dueDay = new Date(Date.UTC(due.getUTCFullYear(), due.getUTCMonth(), due.getUTCDate()));
      if (dueDay.getTime() < startOfTodayUtc().getTime()) {
        return 'Overdue';
      }
    }
  }
  if (amountPaidTzs > 0) return 'Partially Paid';
  return 'Pending';
}

export async function emitNotification(
  executor: DbExecutor,
  businessId: number,
  input: {
    type: NotificationType;
    severity: NotificationSeverity;
    dedupKey: string;
    titleKey: string;
    messageKey: string;
    params?: Record<string, string | number>;
  },
) {
  await executor
    .insert(notifications)
    .values({
      businessId,
      type: input.type,
      severity: input.severity,
      dedupKey: input.dedupKey,
      titleKey: input.titleKey,
      messageKey: input.messageKey,
      paramsJson: JSON.stringify(input.params ?? {}),
    })
    .onConflictDoNothing({
      target: [notifications.businessId, notifications.dedupKey],
    });
}

export async function syncProductStockNotification(
  executor: DbExecutor,
  businessId: number,
  product: {
    id: number;
    name: string;
    unit: string;
    stockQty: number;
    lowStockThreshold: number;
  },
) {
  if (product.stockQty === 0) {
    await emitNotification(executor, businessId, {
      type: 'out_of_stock',
      severity: 'danger',
      dedupKey: `oos:product:${product.id}`,
      titleKey: 'outOfStockTitle',
      messageKey: 'outOfStockMsg',
      params: {
        name: product.name,
        unit: product.unit,
      },
    });
  } else if (product.stockQty <= product.lowStockThreshold) {
    await emitNotification(executor, businessId, {
      type: 'low_stock',
      severity: 'warning',
      dedupKey: `low:product:${product.id}`,
      titleKey: 'lowStockTitle',
      messageKey: 'lowStockMsg',
      params: {
        name: product.name,
        qty: product.stockQty,
        threshold: product.lowStockThreshold,
        unit: product.unit,
      },
    });
  }
}

export async function syncBusinessNotifications(businessId: number) {
  try {
    const [lowProducts, subRows, prodCountRow] = await Promise.all([
      db
        .select({
          id: products.id,
          name: products.name,
          unit: products.unit,
          stockQty: products.stockQty,
          lowStockThreshold: products.lowStockThreshold,
        })
        .from(products)
        .where(
          and(
            eq(products.businessId, businessId),
            lte(products.stockQty, products.lowStockThreshold),
          ),
        ),
      db
        .select()
        .from(subscriptions)
        .where(eq(subscriptions.businessId, businessId))
        .limit(1),
      db
        .select({ cnt: count() })
        .from(products)
        .where(eq(products.businessId, businessId)),
    ]);

    for (const prod of lowProducts) {
      await syncProductStockNotification(db, businessId, prod);
    }

    const sub = subRows[0];
    const prodCount = Number(prodCountRow[0]?.cnt ?? 0);
    if (sub) {
      // Free plan product limit notification
      if (sub.planCode === 'free' && sub.productLimit !== null && prodCount >= sub.productLimit) {
        await emitNotification(db, businessId, {
          type: 'plan_limit',
          severity: 'warning',
          dedupKey: `plan_limit:free:${sub.productLimit}`,
          titleKey: 'planLimitTitle',
          messageKey: 'planLimitMsg',
          params: {
            plan: PLAN_BY_CODE.free.code,
            limit: sub.productLimit,
            count: prodCount,
          },
        });
      }

      // Subscription expiration reminders
      if (sub.expiresAt) {
        const now = Date.now();
        const expiryMs = new Date(sub.expiresAt).getTime();
        const diffDays = Math.ceil((expiryMs - now) / (1000 * 60 * 60 * 24));
        const dateKey = new Date(sub.expiresAt).toISOString().slice(0, 10);
        if (expiryMs <= now) {
          await emitNotification(db, businessId, {
            type: 'subscription_expiry',
            severity: 'danger',
            dedupKey: `sub_expired:${sub.id}:${dateKey}`,
            titleKey: 'subExpiredTitle',
            messageKey: 'subExpiredMsg',
            params: {
              plan: sub.planCode as PlanCode,
              date: dateKey,
            },
          });
        } else if (diffDays <= 7) {
          const bucket = diffDays <= 1 ? '1d' : diffDays <= 3 ? '3d' : '7d';
          await emitNotification(db, businessId, {
            type: 'subscription_expiry',
            severity: 'warning',
            dedupKey: `sub_expiring:${sub.id}:${bucket}:${dateKey}`,
            titleKey: 'subExpiringTitle',
            messageKey: 'subExpiringMsg',
            params: {
              plan: sub.planCode as PlanCode,
              days: Math.max(1, diffDays),
              date: dateKey,
            },
          });
        }
      }
    }
  } catch (error) {
    wrapDbError('syncBusinessNotifications', error);
  }
}

export async function listNotifications(businessId: number) {
  try {
    await syncBusinessNotifications(businessId);
    const [rows, unreadRow] = await Promise.all([
      db
        .select()
        .from(notifications)
        .where(eq(notifications.businessId, businessId))
        .orderBy(desc(notifications.createdAt))
        .limit(50),
      db
        .select({ cnt: count() })
        .from(notifications)
        .where(and(eq(notifications.businessId, businessId), eq(notifications.isRead, false))),
    ]);

    return {
      notifications: rows.map((row) => {
        let params: Record<string, string | number> = {};
        try {
          params = JSON.parse(row.paramsJson) as Record<string, string | number>;
        } catch {
          params = {};
        }
        return {
          id: row.id,
          type: row.type as NotificationType,
          severity: row.severity as NotificationSeverity,
          titleKey: row.titleKey,
          messageKey: row.messageKey,
          params,
          isRead: row.isRead,
          readAt: row.readAt ? row.readAt.toISOString() : null,
          createdAt: row.createdAt.toISOString(),
        };
      }),
      unreadCount: Number(unreadRow[0]?.cnt ?? 0),
    };
  } catch (error) {
    wrapDbError('listNotifications', error);
  }
}

export async function markNotificationRead(businessId: number, notificationId: number) {
  try {
    const updated = await db
      .update(notifications)
      .set({ isRead: true, readAt: new Date() })
      .where(
        and(eq(notifications.id, notificationId), eq(notifications.businessId, businessId)),
      )
      .returning();
    return updated[0] ?? null;
  } catch (error) {
    wrapDbError('markNotificationRead', error);
  }
}

export async function markAllNotificationsRead(businessId: number) {
  try {
    const updated = await db
      .update(notifications)
      .set({ isRead: true, readAt: new Date() })
      .where(and(eq(notifications.businessId, businessId), eq(notifications.isRead, false)))
      .returning({ id: notifications.id });
    return updated.length;
  } catch (error) {
    wrapDbError('markAllNotificationsRead', error);
  }
}

export async function listDebts(businessId: number) {
  try {
    const rows = await db
      .select({
        id: debts.id,
        businessId: debts.businessId,
        customerId: debts.customerId,
        customerName: customers.name,
        customerPhone: customers.phone,
        saleId: debts.saleId,
        saleItemName: sales.itemName,
        saleQuantity: sales.quantity,
        saleSoldAt: sales.soldAt,
        description: debts.description,
        originalAmountTzs: debts.originalAmountTzs,
        amountPaidTzs: debts.amountPaidTzs,
        balanceTzs: debts.balanceTzs,
        storedStatus: debts.status,
        debtDate: debts.debtDate,
        dueDate: debts.dueDate,
        notes: debts.notes,
        createdAt: debts.createdAt,
        updatedAt: debts.updatedAt,
      })
      .from(debts)
      .innerJoin(
        customers,
        and(eq(debts.customerId, customers.id), eq(customers.businessId, businessId)),
      )
      .leftJoin(
        sales,
        and(eq(debts.saleId, sales.id), eq(sales.businessId, businessId)),
      )
      .where(eq(debts.businessId, businessId))
      .orderBy(desc(debts.debtDate), desc(debts.id));

    const debtIds = rows.map((r) => r.id);
    const paymentCounts = new Map<number, number>();
    if (debtIds.length > 0) {
      const cntRows = await db
        .select({
          debtId: debtPayments.debtId,
          cnt: count(),
        })
        .from(debtPayments)
        .where(
          and(
            eq(debtPayments.businessId, businessId),
            inArray(debtPayments.debtId, debtIds),
          ),
        )
        .groupBy(debtPayments.debtId);
      for (const c of cntRows) {
        paymentCounts.set(c.debtId, Number(c.cnt));
      }
    }

    let totalOriginalTzs = 0;
    let totalPaidTzs = 0;
    let totalOutstandingTzs = 0;
    let pendingCount = 0;
    let partiallyPaidCount = 0;
    let paidCount = 0;
    let overdueCount = 0;

    const items = rows.map((r) => {
      const status = computeDebtStatus(r.balanceTzs, r.amountPaidTzs, r.dueDate);
      totalOriginalTzs += r.originalAmountTzs;
      totalPaidTzs += r.amountPaidTzs;
      totalOutstandingTzs += r.balanceTzs;
      if (status === 'Pending') pendingCount += 1;
      else if (status === 'Partially Paid') partiallyPaidCount += 1;
      else if (status === 'Paid') paidCount += 1;
      else if (status === 'Overdue') overdueCount += 1;

      return {
        id: r.id,
        businessId: r.businessId,
        customerId: r.customerId,
        customerName: r.customerName,
        customerPhone: r.customerPhone,
        saleId: r.saleId,
        saleItemName: r.saleItemName,
        saleQuantity: r.saleQuantity,
        saleSoldAt: r.saleSoldAt ? r.saleSoldAt.toISOString() : null,
        description: r.description,
        originalAmountTzs: r.originalAmountTzs,
        amountPaidTzs: r.amountPaidTzs,
        balanceTzs: r.balanceTzs,
        status,
        paymentCount: paymentCounts.get(r.id) ?? 0,
        debtDate: r.debtDate.toISOString(),
        dueDate: r.dueDate ? r.dueDate.toISOString() : null,
        notes: r.notes,
        createdAt: r.createdAt.toISOString(),
        updatedAt: r.updatedAt.toISOString(),
      };
    });

    return {
      debts: items,
      summary: {
        totalOriginalTzs,
        totalPaidTzs,
        totalOutstandingTzs,
        pendingCount,
        partiallyPaidCount,
        paidCount,
        overdueCount,
      },
    };
  } catch (error) {
    wrapDbError('listDebts', error);
  }
}

export async function listUnlinkedCreditSales(businessId: number) {
  try {
    const rows = await db
      .select({
        id: sales.id,
        customerId: sales.customerId,
        customerName: customers.name,
        itemName: sales.itemName,
        quantity: sales.quantity,
        totalTzs: sales.totalTzs,
        soldAt: sales.soldAt,
      })
      .from(sales)
      .innerJoin(
        customers,
        and(eq(sales.customerId, customers.id), eq(customers.businessId, businessId)),
      )
      .leftJoin(debts, eq(debts.saleId, sales.id))
      .where(
        and(
          eq(sales.businessId, businessId),
          eq(sales.paymentStatus, 'Credit'),
          isNull(debts.id),
        ),
      )
      .orderBy(desc(sales.soldAt));

    return rows.map((r) => ({
      ...r,
      soldAt: r.soldAt.toISOString(),
    }));
  } catch (error) {
    wrapDbError('listUnlinkedCreditSales', error);
  }
}

export async function linkExistingCreditSaleToDebtAtomic(
  businessId: number,
  input: {
    saleId: number;
    dueDate: Date | null;
    notes: string;
  },
) {
  try {
    return await db.transaction(async (tx) => {
      const saleRows = await tx
        .select()
        .from(sales)
        .where(and(eq(sales.id, input.saleId), eq(sales.businessId, businessId)))
        .limit(1);
      const sale = saleRows[0];
      if (!sale) {
        return { error: 'Sale not found.', status: 404 as const };
      }
      if (sale.paymentStatus !== 'Credit' || !sale.customerId) {
        return {
          error: 'Only credit sales assigned to a customer can be recorded as a debt.',
          status: 400 as const,
        };
      }

      const existingDebt = await tx
        .select({ id: debts.id })
        .from(debts)
        .where(and(eq(debts.saleId, sale.id), eq(debts.businessId, businessId)))
        .limit(1);
      if (existingDebt[0]) {
        return {
          error: 'A debt record is already linked to this credit sale.',
          status: 409 as const,
        };
      }

      const status = computeDebtStatus(sale.totalTzs, 0, input.dueDate);
      const [inserted] = await tx
        .insert(debts)
        .values({
          businessId,
          customerId: sale.customerId,
          saleId: sale.id,
          description: sale.itemName,
          originalAmountTzs: sale.totalTzs,
          amountPaidTzs: 0,
          balanceTzs: sale.totalTzs,
          status,
          debtDate: sale.soldAt,
          dueDate: input.dueDate,
          notes: input.notes,
        })
        .returning();

      return { status: 201 as const, debt: inserted };
    });
  } catch (error) {
    wrapDbError('linkExistingCreditSaleToDebtAtomic', error);
  }
}

export async function recordDebtPaymentAtomic(
  businessId: number,
  input: {
    debtId: number;
    amountTzs: number;
    paymentMethod: string;
    reference: string;
    idempotencyKey: string | null;
    notes: string;
    paidAt: Date;
  },
) {
  try {
    return await db.transaction(async (tx) => {
      // Idempotency guard: prevent double-counting retried or double-clicked payments
      if (input.idempotencyKey) {
        const existingPay = await tx
          .select()
          .from(debtPayments)
          .where(
            and(
              eq(debtPayments.businessId, businessId),
              eq(debtPayments.idempotencyKey, input.idempotencyKey),
            ),
          )
          .limit(1);
        if (existingPay[0]) {
          const [debtRow] = await tx
            .select()
            .from(debts)
            .where(
              and(eq(debts.id, existingPay[0].debtId), eq(debts.businessId, businessId)),
            )
            .limit(1);
          return {
            status: 200 as const,
            duplicate: true,
            payment: existingPay[0],
            debt: debtRow ?? null,
          };
        }
      }

      const debtRows = await tx
        .select()
        .from(debts)
        .where(and(eq(debts.id, input.debtId), eq(debts.businessId, businessId)))
        .limit(1);
      const debt = debtRows[0];
      if (!debt) {
        return { error: 'Debt record not found.', status: 404 as const };
      }

      if (debt.balanceTzs <= 0) {
        return { error: 'This debt is already fully paid.', status: 400 as const };
      }

      if (input.amountTzs > debt.balanceTzs) {
        return {
          error: 'Payment amount cannot exceed the outstanding balance.',
          status: 400 as const,
        };
      }

      // Fetch customer name for notification context
      const [customer] = await tx
        .select({ id: customers.id, name: customers.name })
        .from(customers)
        .where(and(eq(customers.id, debt.customerId), eq(customers.businessId, businessId)))
        .limit(1);

      const [payment] = await tx
        .insert(debtPayments)
        .values({
          businessId,
          debtId: debt.id,
          customerId: debt.customerId,
          amountTzs: input.amountTzs,
          paymentMethod: input.paymentMethod,
          reference: input.reference,
          idempotencyKey: input.idempotencyKey,
          notes: input.notes,
          paidAt: input.paidAt,
        })
        .returning();

      const nextPaid = debt.amountPaidTzs + input.amountTzs;
      const nextBalance = Math.max(0, debt.originalAmountTzs - nextPaid);
      const nextStatus = computeDebtStatus(nextBalance, nextPaid, debt.dueDate);

      const [updatedDebt] = await tx
        .update(debts)
        .set({
          amountPaidTzs: nextPaid,
          balanceTzs: nextBalance,
          status: nextStatus,
          updatedAt: new Date(),
        })
        .where(and(eq(debts.id, debt.id), eq(debts.businessId, businessId)))
        .returning();

      await tx
        .update(customers)
        .set({
          debtBalanceTzs: sql`GREATEST(0, ${customers.debtBalanceTzs} - ${input.amountTzs})`,
        })
        .where(and(eq(customers.id, debt.customerId), eq(customers.businessId, businessId)));

      await emitNotification(tx, businessId, {
        type: 'payment_confirmed',
        severity: 'success',
        dedupKey: `debt_pay:${payment.id}`,
        titleKey: 'debtPaymentTitle',
        messageKey: nextBalance === 0 ? 'debtPaidFullMsg' : 'debtPaidPartialMsg',
        params: {
          customer: customer?.name ?? '',
          amount: input.amountTzs,
          balance: nextBalance,
          method: input.paymentMethod,
        },
      });

      return {
        status: 201 as const,
        duplicate: false,
        payment,
        debt: updatedDebt,
      };
    });
  } catch (error) {
    wrapDbError('recordDebtPaymentAtomic', error);
  }
}

export async function listDebtPayments(businessId: number, debtId?: number) {
  try {
    const conditions = [eq(debtPayments.businessId, businessId)];
    if (debtId !== undefined) {
      conditions.push(eq(debtPayments.debtId, debtId));
    }

    const rows = await db
      .select({
        id: debtPayments.id,
        debtId: debtPayments.debtId,
        customerId: debtPayments.customerId,
        customerName: customers.name,
        amountTzs: debtPayments.amountTzs,
        paymentMethod: debtPayments.paymentMethod,
        reference: debtPayments.reference,
        notes: debtPayments.notes,
        paidAt: debtPayments.paidAt,
        createdAt: debtPayments.createdAt,
        debtDescription: debts.description,
      })
      .from(debtPayments)
      .innerJoin(
        customers,
        and(eq(debtPayments.customerId, customers.id), eq(customers.businessId, businessId)),
      )
      .innerJoin(
        debts,
        and(eq(debtPayments.debtId, debts.id), eq(debts.businessId, businessId)),
      )
      .where(and(...conditions))
      .orderBy(desc(debtPayments.paidAt), desc(debtPayments.id));

    return rows.map((r) => ({
      ...r,
      paidAt: r.paidAt.toISOString(),
      createdAt: r.createdAt.toISOString(),
    }));
  } catch (error) {
    wrapDbError('listDebtPayments', error);
  }
}

export async function getCustomerDebtStatement(businessId: number, customerId: number) {
  try {
    const [customer] = await db
      .select()
      .from(customers)
      .where(and(eq(customers.id, customerId), eq(customers.businessId, businessId)))
      .limit(1);
    if (!customer) return null;

    const [debtRows, paymentRows] = await Promise.all([
      db
        .select({
          id: debts.id,
          saleId: debts.saleId,
          description: debts.description,
          originalAmountTzs: debts.originalAmountTzs,
          amountPaidTzs: debts.amountPaidTzs,
          balanceTzs: debts.balanceTzs,
          debtDate: debts.debtDate,
          dueDate: debts.dueDate,
          notes: debts.notes,
          saleQuantity: sales.quantity,
        })
        .from(debts)
        .leftJoin(sales, and(eq(debts.saleId, sales.id), eq(sales.businessId, businessId)))
        .where(and(eq(debts.businessId, businessId), eq(debts.customerId, customerId)))
        .orderBy(desc(debts.debtDate), desc(debts.id)),
      db
        .select({
          id: debtPayments.id,
          debtId: debtPayments.debtId,
          amountTzs: debtPayments.amountTzs,
          paymentMethod: debtPayments.paymentMethod,
          reference: debtPayments.reference,
          notes: debtPayments.notes,
          paidAt: debtPayments.paidAt,
          debtDescription: debts.description,
        })
        .from(debtPayments)
        .innerJoin(debts, and(eq(debtPayments.debtId, debts.id), eq(debts.businessId, businessId)))
        .where(
          and(
            eq(debtPayments.businessId, businessId),
            eq(debtPayments.customerId, customerId),
          ),
        )
        .orderBy(desc(debtPayments.paidAt), desc(debtPayments.id)),
    ]);

    let totalDebtTzs = 0;
    let totalPaidTzs = 0;
    let outstandingBalanceTzs = 0;
    let overdueCount = 0;

    const formattedDebts = debtRows.map((d) => {
      const status = computeDebtStatus(d.balanceTzs, d.amountPaidTzs, d.dueDate);
      totalDebtTzs += d.originalAmountTzs;
      totalPaidTzs += d.amountPaidTzs;
      outstandingBalanceTzs += d.balanceTzs;
      if (status === 'Overdue') overdueCount += 1;
      return {
        id: d.id,
        saleId: d.saleId,
        description: d.description,
        saleQuantity: d.saleQuantity,
        originalAmountTzs: d.originalAmountTzs,
        amountPaidTzs: d.amountPaidTzs,
        balanceTzs: d.balanceTzs,
        status,
        debtDate: d.debtDate.toISOString(),
        dueDate: d.dueDate ? d.dueDate.toISOString() : null,
        notes: d.notes,
      };
    });

    return {
      customer: {
        id: customer.id,
        name: customer.name,
        phone: customer.phone,
        email: customer.email,
        address: customer.address,
        debtBalanceTzs: customer.debtBalanceTzs,
      },
      summary: {
        totalDebtTzs,
        totalPaidTzs,
        outstandingBalanceTzs,
        overdueCount,
      },
      debts: formattedDebts,
      payments: paymentRows.map((p) => ({
        ...p,
        paidAt: p.paidAt.toISOString(),
      })),
    };
  } catch (error) {
    wrapDbError('getCustomerDebtStatement', error);
  }
}

export async function getTotalDebtPaymentsCollected(businessId: number) {
  try {
    const rows = await db
      .select({
        paymentMethod: debtPayments.paymentMethod,
        total: sql<number>`COALESCE(SUM(${debtPayments.amountTzs}), 0)::bigint`,
      })
      .from(debtPayments)
      .where(eq(debtPayments.businessId, businessId))
      .groupBy(debtPayments.paymentMethod);

    return rows.map((r) => ({
      method: r.paymentMethod,
      amountTzs: Number(r.total ?? 0),
    }));
  } catch (error) {
    wrapDbError('getTotalDebtPaymentsCollected', error);
  }
}

export async function sumOpenDebtsByBusiness(businessId: number) {
  try {
    const [row] = await db
      .select({
        totalBalance: sql<number>`COALESCE(SUM(${debts.balanceTzs}), 0)::bigint`,
      })
      .from(debts)
      .where(eq(debts.businessId, businessId));
    return Number(row?.totalBalance ?? 0);
  } catch (error) {
    wrapDbError('sumOpenDebtsByBusiness', error);
  }
}

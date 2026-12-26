import { and, asc, desc, eq, sql } from 'drizzle-orm';
import { db } from './index.ts';
import {
  aiConversations,
  aiMessages,
  aiMonthlyUsage,
  businesses,
  customers,
  debtPayments,
  debts,
  expenses,
  products,
  sales,
} from './schema.ts';
import { computeDebtStatus } from './debtAndNotificationService.ts';

function wrapDbError(label: string, error: unknown): never {
  console.error(`Database error (${label}):`, error);
  throw new Error('Unable to complete database request. Please try again.', {
    cause: error,
  });
}

export function getCurrentBillingMonth(date = new Date()): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

export async function recordAiMessageUsed(
  businessId: number,
  billingMonth = getCurrentBillingMonth(),
): Promise<void> {
  try {
    await db
      .insert(aiMonthlyUsage)
      .values({
        businessId,
        billingMonth,
        messagesUsed: 1,
      })
      .onConflictDoUpdate({
        target: [aiMonthlyUsage.businessId, aiMonthlyUsage.billingMonth],
        set: {
          messagesUsed: sql`${aiMonthlyUsage.messagesUsed} + 1`,
          updatedAt: new Date(),
        },
      });
  } catch (error) {
    // Non-blocking telemetry counter; never interrupts free AI access
    console.error('Failed to record AI usage counter:', error);
  }
}

export async function listAiConversations(businessId: number) {
  try {
    const rows = await db
      .select({
        id: aiConversations.id,
        title: aiConversations.title,
        createdAt: aiConversations.createdAt,
        updatedAt: aiConversations.updatedAt,
      })
      .from(aiConversations)
      .where(eq(aiConversations.businessId, businessId))
      .orderBy(desc(aiConversations.updatedAt), desc(aiConversations.id))
      .limit(50);

    return rows.map((r) => ({
      id: r.id,
      title: r.title,
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
    }));
  } catch (error) {
    wrapDbError('listAiConversations', error);
  }
}

export async function createAiConversation(businessId: number, title = 'New conversation') {
  try {
    const cleanTitle = title.trim().slice(0, 80) || 'New conversation';
    const [row] = await db
      .insert(aiConversations)
      .values({ businessId, title: cleanTitle })
      .returning();
    return {
      id: row.id,
      title: row.title,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  } catch (error) {
    wrapDbError('createAiConversation', error);
  }
}

export async function getAiConversationWithMessages(
  businessId: number,
  conversationId: number,
) {
  try {
    const [conv] = await db
      .select()
      .from(aiConversations)
      .where(
        and(
          eq(aiConversations.id, conversationId),
          eq(aiConversations.businessId, businessId),
        ),
      )
      .limit(1);
    if (!conv) return null;

    const msgs = await db
      .select()
      .from(aiMessages)
      .where(
        and(
          eq(aiMessages.conversationId, conv.id),
          eq(aiMessages.businessId, businessId),
        ),
      )
      .orderBy(asc(aiMessages.createdAt), asc(aiMessages.id));

    return {
      conversation: {
        id: conv.id,
        title: conv.title,
        createdAt: conv.createdAt.toISOString(),
        updatedAt: conv.updatedAt.toISOString(),
      },
      messages: msgs.map((m) => ({
        id: m.id,
        conversationId: m.conversationId,
        role: m.role as 'user' | 'assistant',
        content: m.content,
        createdAt: m.createdAt.toISOString(),
      })),
    };
  } catch (error) {
    wrapDbError('getAiConversationWithMessages', error);
  }
}

export async function deleteAiConversation(businessId: number, conversationId: number) {
  try {
    const deleted = await db
      .delete(aiConversations)
      .where(
        and(
          eq(aiConversations.id, conversationId),
          eq(aiConversations.businessId, businessId),
        ),
      )
      .returning({ id: aiConversations.id });
    return deleted[0] ?? null;
  } catch (error) {
    wrapDbError('deleteAiConversation', error);
  }
}

export async function clearAiConversationMessages(businessId: number, conversationId: number) {
  try {
    return await db.transaction(async (tx) => {
      const [conv] = await tx
        .select({ id: aiConversations.id })
        .from(aiConversations)
        .where(
          and(
            eq(aiConversations.id, conversationId),
            eq(aiConversations.businessId, businessId),
          ),
        )
        .limit(1);
      if (!conv) return null;

      await tx
        .delete(aiMessages)
        .where(
          and(
            eq(aiMessages.conversationId, conversationId),
            eq(aiMessages.businessId, businessId),
          ),
        );

      const [updated] = await tx
        .update(aiConversations)
        .set({ updatedAt: new Date() })
        .where(
          and(
            eq(aiConversations.id, conversationId),
            eq(aiConversations.businessId, businessId),
          ),
        )
        .returning();

      return {
        id: updated.id,
        title: updated.title,
        createdAt: updated.createdAt.toISOString(),
        updatedAt: updated.updatedAt.toISOString(),
      };
    });
  } catch (error) {
    wrapDbError('clearAiConversationMessages', error);
  }
}

export async function saveAiExchange(params: {
  businessId: number;
  conversationId: number;
  userText: string;
  assistantText: string;
  isFirstMessage: boolean;
}) {
  try {
    return await db.transaction(async (tx) => {
      const [userMsg] = await tx
        .insert(aiMessages)
        .values({
          conversationId: params.conversationId,
          businessId: params.businessId,
          role: 'user',
          content: params.userText,
        })
        .returning();

      const [assistantMsg] = await tx
        .insert(aiMessages)
        .values({
          conversationId: params.conversationId,
          businessId: params.businessId,
          role: 'assistant',
          content: params.assistantText,
        })
        .returning();

      const updateValues: { updatedAt: Date; title?: string } = {
        updatedAt: new Date(),
      };
      if (params.isFirstMessage) {
        const snippet = params.userText.replace(/\s+/g, ' ').trim().slice(0, 60);
        updateValues.title = snippet.length < params.userText.trim().length ? `${snippet}…` : snippet;
      }

      const [conv] = await tx
        .update(aiConversations)
        .set(updateValues)
        .where(
          and(
            eq(aiConversations.id, params.conversationId),
            eq(aiConversations.businessId, params.businessId),
          ),
        )
        .returning();

      return {
        conversation: {
          id: conv.id,
          title: conv.title,
          createdAt: conv.createdAt.toISOString(),
          updatedAt: conv.updatedAt.toISOString(),
        },
        userMessage: {
          id: userMsg.id,
          conversationId: userMsg.conversationId,
          role: 'user' as const,
          content: userMsg.content,
          createdAt: userMsg.createdAt.toISOString(),
        },
        assistantMessage: {
          id: assistantMsg.id,
          conversationId: assistantMsg.conversationId,
          role: 'assistant' as const,
          content: assistantMsg.content,
          createdAt: assistantMsg.createdAt.toISOString(),
        },
      };
    });
  } catch (error) {
    wrapDbError('saveAiExchange', error);
  }
}

export async function buildBusinessAnalysisContext(businessId: number): Promise<string> {
  try {
    const [
      bizRows,
      prodRows,
      saleRows,
      expRows,
      custRows,
      debtRows,
      debtPayRows,
    ] = await Promise.all([
      db
        .select({
          name: businesses.name,
          category: businesses.category,
          location: businesses.location,
          currency: businesses.currency,
        })
        .from(businesses)
        .where(eq(businesses.id, businessId))
        .limit(1),
      db
        .select({
          name: products.name,
          category: products.category,
          unit: products.unit,
          buyingPriceTzs: products.buyingPriceTzs,
          sellingPriceTzs: products.sellingPriceTzs,
          stockQty: products.stockQty,
          lowStockThreshold: products.lowStockThreshold,
        })
        .from(products)
        .where(eq(products.businessId, businessId)),
      db
        .select({
          itemName: sales.itemName,
          quantity: sales.quantity,
          totalTzs: sales.totalTzs,
          unitCostTzs: sales.unitCostTzs,
          paymentMethod: sales.paymentMethod,
          paymentStatus: sales.paymentStatus,
          soldAt: sales.soldAt,
        })
        .from(sales)
        .where(eq(sales.businessId, businessId))
        .orderBy(desc(sales.soldAt)),
      db
        .select({
          title: expenses.title,
          category: expenses.category,
          amountTzs: expenses.amountTzs,
          incurredAt: expenses.incurredAt,
        })
        .from(expenses)
        .where(eq(expenses.businessId, businessId))
        .orderBy(desc(expenses.incurredAt)),
      db
        .select({
          id: customers.id,
          name: customers.name,
          debtBalanceTzs: customers.debtBalanceTzs,
        })
        .from(customers)
        .where(eq(customers.businessId, businessId)),
      db
        .select({
          customerId: debts.customerId,
          description: debts.description,
          originalAmountTzs: debts.originalAmountTzs,
          amountPaidTzs: debts.amountPaidTzs,
          balanceTzs: debts.balanceTzs,
          dueDate: debts.dueDate,
        })
        .from(debts)
        .where(eq(debts.businessId, businessId)),
      db
        .select({
          amountTzs: debtPayments.amountTzs,
          paymentMethod: debtPayments.paymentMethod,
          paidAt: debtPayments.paidAt,
        })
        .from(debtPayments)
        .where(eq(debtPayments.businessId, businessId)),
    ]);

    const biz = bizRows[0];
    const now = new Date();
    const todayStr = now.toISOString().slice(0, 10);
    const ms7d = now.getTime() - 7 * 86400_000;
    const ms30d = now.getTime() - 30 * 86400_000;
    const thisMonthKey = getCurrentBillingMonth(now);
    const prevMonthDate = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
    const prevMonthKey = getCurrentBillingMonth(prevMonthDate);

    // Sales & trends
    let totalSalesTzs = 0;
    let paidSalesCashTzs = 0;
    let creditSalesTzs = 0;
    let totalCogsTzs = 0;
    let last7dSalesTzs = 0;
    let last30dSalesTzs = 0;
    let thisMonthSalesTzs = 0;
    let prevMonthSalesTzs = 0;

    const itemStats = new Map<string, { qty: number; revenueTzs: number }>();
    const collectedByMethod = new Map<string, number>();

    for (const s of saleRows) {
      totalSalesTzs += s.totalTzs;
      totalCogsTzs += s.unitCostTzs * s.quantity;
      const tMs = s.soldAt.getTime();
      const mKey = getCurrentBillingMonth(s.soldAt);
      if (tMs >= ms7d) last7dSalesTzs += s.totalTzs;
      if (tMs >= ms30d) last30dSalesTzs += s.totalTzs;
      if (mKey === thisMonthKey) thisMonthSalesTzs += s.totalTzs;
      else if (mKey === prevMonthKey) prevMonthSalesTzs += s.totalTzs;

      if (s.paymentStatus === 'Credit') {
        creditSalesTzs += s.totalTzs;
      } else {
        paidSalesCashTzs += s.totalTzs;
        collectedByMethod.set(
          s.paymentMethod,
          (collectedByMethod.get(s.paymentMethod) ?? 0) + s.totalTzs,
        );
      }

      const prev = itemStats.get(s.itemName) ?? { qty: 0, revenueTzs: 0 };
      itemStats.set(s.itemName, {
        qty: prev.qty + s.quantity,
        revenueTzs: prev.revenueTzs + s.totalTzs,
      });
    }

    let debtPaymentsCollectedTzs = 0;
    for (const dp of debtPayRows) {
      debtPaymentsCollectedTzs += dp.amountTzs;
      collectedByMethod.set(
        dp.paymentMethod,
        (collectedByMethod.get(dp.paymentMethod) ?? 0) + dp.amountTzs,
      );
    }

    const bestSellingProducts = Array.from(itemStats.entries())
      .map(([name, st]) => ({ name, quantitySold: st.qty, revenueTzs: st.revenueTzs }))
      .sort((a, b) => b.revenueTzs - a.revenueTzs)
      .slice(0, 5);

    // Expenses
    let totalExpensesTzs = 0;
    let thisMonthExpensesTzs = 0;
    let prevMonthExpensesTzs = 0;
    const expByCat = new Map<string, number>();

    for (const e of expRows) {
      totalExpensesTzs += e.amountTzs;
      const mKey = getCurrentBillingMonth(e.incurredAt);
      if (mKey === thisMonthKey) thisMonthExpensesTzs += e.amountTzs;
      else if (mKey === prevMonthKey) prevMonthExpensesTzs += e.amountTzs;
      expByCat.set(e.category, (expByCat.get(e.category) ?? 0) + e.amountTzs);
    }

    const topExpenseCategories = Array.from(expByCat.entries())
      .map(([category, amountTzs]) => ({ category, amountTzs }))
      .sort((a, b) => b.amountTzs - a.amountTzs)
      .slice(0, 6);

    // Profit & loss
    const grossProfitTzs = totalSalesTzs - totalCogsTzs;
    const estimatedNetProfitTzs = grossProfitTzs - totalExpensesTzs;
    const netMarginPct =
      totalSalesTzs > 0 ? Number(((estimatedNetProfitTzs / totalSalesTzs) * 100).toFixed(1)) : null;

    // Inventory & stock alerts
    let inventoryCostValueTzs = 0;
    let inventoryRetailValueTzs = 0;
    const lowStockProducts: { name: string; stockQty: number; threshold: number; unit: string }[] = [];
    const outOfStockProducts: { name: string; unit: string }[] = [];

    for (const p of prodRows) {
      inventoryCostValueTzs += p.stockQty * p.buyingPriceTzs;
      inventoryRetailValueTzs += p.stockQty * p.sellingPriceTzs;
      if (p.stockQty === 0) {
        outOfStockProducts.push({ name: p.name, unit: p.unit });
      } else if (p.stockQty <= p.lowStockThreshold) {
        lowStockProducts.push({
          name: p.name,
          stockQty: p.stockQty,
          threshold: p.lowStockThreshold,
          unit: p.unit,
        });
      }
    }

    // Customer debts
    const customerNameById = new Map<number, string>();
    for (const c of custRows) {
      customerNameById.set(c.id, c.name);
    }

    let totalOriginalDebtTzs = 0;
    let totalDebtPaidTzs = 0;
    let totalOutstandingDebtTzs = 0;
    let pendingCount = 0;
    let partiallyPaidCount = 0;
    let paidCount = 0;
    let overdueCount = 0;

    const openDebtors = new Map<string, { balanceTzs: number; overdueCount: number }>();

    for (const d of debtRows) {
      const status = computeDebtStatus(d.balanceTzs, d.amountPaidTzs, d.dueDate);
      totalOriginalDebtTzs += d.originalAmountTzs;
      totalDebtPaidTzs += d.amountPaidTzs;
      totalOutstandingDebtTzs += d.balanceTzs;
      if (status === 'Pending') pendingCount += 1;
      else if (status === 'Partially Paid') partiallyPaidCount += 1;
      else if (status === 'Paid') paidCount += 1;
      else if (status === 'Overdue') overdueCount += 1;

      if (d.balanceTzs > 0) {
        const name = customerNameById.get(d.customerId) ?? 'Customer';
        const prev = openDebtors.get(name) ?? { balanceTzs: 0, overdueCount: 0 };
        openDebtors.set(name, {
          balanceTzs: prev.balanceTzs + d.balanceTzs,
          overdueCount: prev.overdueCount + (status === 'Overdue' ? 1 : 0),
        });
      }
    }

    const totalCustomerBalancesTzs = custRows.reduce((acc, c) => acc + c.debtBalanceTzs, 0);

    const topDebtors = Array.from(openDebtors.entries())
      .map(([customerName, info]) => ({
        customerName,
        balanceTzs: info.balanceTzs,
        overdueCount: info.overdueCount,
      }))
      .sort((a, b) => b.balanceTzs - a.balanceTzs)
      .slice(0, 5);

    const revenueTrendPct =
      prevMonthSalesTzs > 0
        ? Number((((thisMonthSalesTzs - prevMonthSalesTzs) / prevMonthSalesTzs) * 100).toFixed(1))
        : null;

    const snapshot = {
      asOfDate: todayStr,
      business: biz ?? { name: 'Business', category: '', location: '', currency: 'TZS' },
      dataAvailability: {
        hasProducts: prodRows.length > 0,
        hasSales: saleRows.length > 0,
        hasExpenses: expRows.length > 0,
        hasCustomers: custRows.length > 0,
        hasDebts: debtRows.length > 0,
      },
      salesSummary: {
        salesCount: saleRows.length,
        totalSalesTzs,
        paidSalesCashTzs,
        debtPaymentsCollectedTzs,
        collectedCashTotalTzs: paidSalesCashTzs + debtPaymentsCollectedTzs,
        creditSalesTzs,
        last7DaysSalesTzs: last7dSalesTzs,
        last30DaysSalesTzs: last30dSalesTzs,
        currentMonthSalesTzs: thisMonthSalesTzs,
        previousMonthSalesTzs: prevMonthSalesTzs,
        monthOverMonthTrendPct: revenueTrendPct,
        collectedCashByMethod: Array.from(collectedByMethod.entries())
          .map(([method, amountTzs]) => ({ method, amountTzs }))
          .sort((a, b) => b.amountTzs - a.amountTzs),
      },
      expensesSummary: {
        expensesCount: expRows.length,
        totalExpensesTzs,
        currentMonthExpensesTzs: thisMonthExpensesTzs,
        previousMonthExpensesTzs: prevMonthExpensesTzs,
        topCategories: topExpenseCategories,
      },
      profitAndLoss: {
        costOfGoodsSoldTzs: totalCogsTzs,
        grossProfitTzs,
        estimatedNetProfitTzs,
        netMarginPct,
      },
      bestSellingProducts,
      inventorySummary: {
        totalProducts: prodRows.length,
        inventoryCostValueTzs,
        inventoryRetailValueTzs,
        outOfStockCount: outOfStockProducts.length,
        outOfStockProducts: outOfStockProducts.slice(0, 10),
        lowStockCount: lowStockProducts.length,
        lowStockProducts: lowStockProducts.slice(0, 10),
      },
      debtsSummary: {
        totalDebtRecords: debtRows.length,
        totalOriginalDebtTzs,
        totalDebtPaidTzs,
        totalOutstandingDebtTzs,
        totalCustomerBalancesTzs,
        pendingCount,
        partiallyPaidCount,
        overdueCount,
        paidCount,
        topDebtors,
      },
    };

    return JSON.stringify(snapshot);
  } catch (error) {
    wrapDbError('buildBusinessAnalysisContext', error);
  }
}

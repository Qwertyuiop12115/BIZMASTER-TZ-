import { auth, authFetch } from './firebase';

const CACHE_PREFIX = 'bizmaster_cache_v1:';
const QUEUE_PREFIX = 'bizmaster_queue_v1:';

export const OFFLINE_QUEUE_EVENT = 'bizmaster:offline-queue-changed';
export const OFFLINE_SYNC_EVENT = 'bizmaster:offline-sync-complete';

const CACHEABLE_GET_PATHS = new Set<string>([
  '/api/me',
  '/api/dashboard',
  '/api/products',
  '/api/sales',
  '/api/expenses',
  '/api/customers',
  '/api/debts',
  '/api/debts/payments',
  '/api/suppliers',
  '/api/reports',
  '/api/tutorials',
  '/api/notifications',
  '/api/subscription/payments',
]);

export type OfflineActionKind =
  | 'sale'
  | 'sale_batch'
  | 'expense'
  | 'product'
  | 'restock'
  | 'customer'
  | 'supplier'
  | 'debt_payment';

export interface CachedEntry<T = unknown> {
  data: T;
  savedAt: string;
}

export interface OfflineQueuedAction {
  id: string;
  kind?: OfflineActionKind;
  path: string;
  method: 'POST';
  payload: unknown;
  tempId?: number;
  createdAt: string;
  summary: string;
  totalTzs: number;
}

export interface OfflineSyncResult {
  synced: number;
  failed: number;
  remaining: number;
}

function getCacheKey(uid: string, path: string): string {
  return `${CACHE_PREFIX}${uid}:${path}`;
}

function getQueueKey(uid: string): string {
  return `${QUEUE_PREFIX}${uid}`;
}

export function isCacheableGetPath(path: string): boolean {
  const cleanPath = path.split('?')[0];
  return CACHEABLE_GET_PATHS.has(cleanPath);
}

export function isOfflineNetworkError(err: unknown): boolean {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return true;
  }
  if (!err || typeof err !== 'object') {
    return false;
  }
  const anyErr = err as { name?: string; code?: string; message?: string };
  if (anyErr.code === 'auth/network-request-failed') {
    return true;
  }
  if (anyErr.name === 'TypeError') {
    return true;
  }
  const msg = String(anyErr.message || '').toLowerCase();
  return (
    msg.includes('failed to fetch') ||
    msg.includes('networkerror') ||
    msg.includes('network request failed') ||
    msg.includes('load failed')
  );
}

export function writeOfflineCache<T>(uid: string | null | undefined, path: string, data: T): void {
  if (!uid || typeof window === 'undefined' || !isCacheableGetPath(path)) {
    return;
  }
  const cleanPath = path.split('?')[0];
  // Never store query-filtered debt payments under the root cache key
  if (path !== cleanPath && cleanPath === '/api/debts/payments') {
    return;
  }
  try {
    const entry: CachedEntry<T> = {
      data,
      savedAt: new Date().toISOString(),
    };
    window.localStorage.setItem(getCacheKey(uid, cleanPath), JSON.stringify(entry));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function readOfflineCache<T>(
  uid: string | null | undefined,
  path: string,
): CachedEntry<T> | null {
  if (!uid || typeof window === 'undefined' || !isCacheableGetPath(path)) {
    return null;
  }
  const cleanPath = path.split('?')[0];
  try {
    const raw = window.localStorage.getItem(getCacheKey(uid, cleanPath));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedEntry<T>;
    if (!parsed || typeof parsed !== 'object' || !('data' in parsed)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function clearUserOfflineCache(uid: string | null | undefined): void {
  if (!uid || typeof window === 'undefined') {
    return;
  }
  try {
    const prefix = `${CACHE_PREFIX}${uid}:`;
    const keysToRemove: string[] = [];
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i);
      if (key && key.startsWith(prefix)) {
        keysToRemove.push(key);
      }
    }
    for (const key of keysToRemove) {
      window.localStorage.removeItem(key);
    }
  } catch {
    // Ignore storage errors
  }
}

export function getOfflineQueue(uid: string | null | undefined): OfflineQueuedAction[] {
  if (!uid || typeof window === 'undefined') {
    return [];
  }
  try {
    const raw = window.localStorage.getItem(getQueueKey(uid));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as OfflineQueuedAction[]) : [];
  } catch {
    return [];
  }
}

function saveOfflineQueue(uid: string, queue: OfflineQueuedAction[]): void {
  if (typeof window === 'undefined') return;
  try {
    if (queue.length === 0) {
      window.localStorage.removeItem(getQueueKey(uid));
    } else {
      window.localStorage.setItem(getQueueKey(uid), JSON.stringify(queue));
    }
    window.dispatchEvent(
      new CustomEvent(OFFLINE_QUEUE_EVENT, { detail: { count: queue.length, uid } }),
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function enqueueOfflineAction(
  uid: string,
  action: Omit<OfflineQueuedAction, 'id' | 'createdAt' | 'method'>,
): OfflineQueuedAction {
  const entry: OfflineQueuedAction = {
    id: `off_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    method: 'POST',
    createdAt: new Date().toISOString(),
    ...action,
  };
  const current = getOfflineQueue(uid);
  saveOfflineQueue(uid, [...current, entry]);
  return entry;
}

export function enqueueOfflineSale(
  uid: string,
  path: '/api/sales' | '/api/sales/batch',
  payload: Record<string, unknown>,
): OfflineQueuedAction {
  let summary = 'Offline sale';
  let totalTzs = 0;

  if (path === '/api/sales') {
    const qty = Number(payload.quantity ?? 1);
    const price = Number(payload.unitPriceTzs ?? 0);
    const name =
      typeof payload.itemName === 'string' && payload.itemName.trim()
        ? payload.itemName.trim()
        : 'Bidhaa';
    summary = `${name} × ${qty}`;
    totalTzs = qty * price;
  } else if (Array.isArray(payload.items)) {
    const items = payload.items as {
      itemName?: string;
      quantity?: number;
      unitPriceTzs?: number;
    }[];
    totalTzs = items.reduce(
      (sum, item) => sum + Number(item.quantity ?? 1) * Number(item.unitPriceTzs ?? 0),
      0,
    );
    summary = `${items.length} item(s)`;
  }

  return enqueueOfflineAction(uid, {
    kind: path === '/api/sales' ? 'sale' : 'sale_batch',
    path,
    payload,
    summary,
    totalTzs,
  });
}

export function appendOptimisticSalesToCache(uid: string, newSales: unknown[]): void {
  const cachedSales = readOfflineCache<{ sales?: unknown[] }>(uid, '/api/sales');
  if (cachedSales && Array.isArray(cachedSales.data?.sales)) {
    writeOfflineCache(uid, '/api/sales', {
      ...cachedSales.data,
      sales: [...newSales, ...cachedSales.data.sales],
    });
  }

  type MinimalSale = {
    id: number;
    productId: number | null;
    customerId: number | null;
    itemName: string;
    quantity: number;
    unitCostTzs: number;
    totalTzs: number;
    paymentMethod: string;
    paymentStatus: string;
    soldAt: string;
  };
  type MinimalProduct = {
    id: number;
    name: string;
    sku: string;
    stockQty: number;
    lowStockThreshold: number;
    unit: string;
    buyingPriceTzs: number;
    sellingPriceTzs: number;
  };
  type MinimalCustomer = {
    id: number;
    debtBalanceTzs: number;
    [key: string]: unknown;
  };

  const typedSales = newSales as MinimalSale[];
  const qtyByProduct = new Map<number, number>();
  const creditByCustomer = new Map<number, number>();
  for (const s of typedSales) {
    if (s.productId !== null && typeof s.productId === 'number') {
      qtyByProduct.set(
        s.productId,
        (qtyByProduct.get(s.productId) ?? 0) + Number(s.quantity || 0),
      );
    }
    if (
      s.paymentStatus === 'Credit' &&
      s.customerId !== null &&
      typeof s.customerId === 'number'
    ) {
      creditByCustomer.set(
        s.customerId,
        (creditByCustomer.get(s.customerId) ?? 0) + Number(s.totalTzs || 0),
      );
    }
  }

  // Update cached product stock levels immediately so offline stock stays accurate
  let updatedProductsList: MinimalProduct[] | null = null;
  if (qtyByProduct.size > 0) {
    const cachedProducts = readOfflineCache<{
      products?: MinimalProduct[];
      limit?: number | null;
      planCode?: string;
    }>(uid, '/api/products');
    if (cachedProducts && Array.isArray(cachedProducts.data?.products)) {
      updatedProductsList = cachedProducts.data.products.map((prod) => {
        const soldQty = qtyByProduct.get(prod.id);
        if (!soldQty) return prod;
        return {
          ...prod,
          stockQty: Math.max(0, Number(prod.stockQty || 0) - soldQty),
        };
      });
      writeOfflineCache(uid, '/api/products', {
        ...cachedProducts.data,
        products: updatedProductsList,
      });
    }
  }

  // Update cached customer debt balances immediately for credit sales recorded offline
  if (creditByCustomer.size > 0) {
    const cachedCustomers = readOfflineCache<{ customers?: MinimalCustomer[] }>(
      uid,
      '/api/customers',
    );
    if (cachedCustomers && Array.isArray(cachedCustomers.data?.customers)) {
      writeOfflineCache(uid, '/api/customers', {
        ...cachedCustomers.data,
        customers: cachedCustomers.data.customers.map((c) => {
          const addedDebt = creditByCustomer.get(c.id);
          if (!addedDebt) return c;
          return {
            ...c,
            debtBalanceTzs: Number(c.debtBalanceTzs || 0) + addedDebt,
          };
        }),
      });
    }
  }

  // Update cached dashboard KPIs & low stock alerts so dashboard stays realistic offline
  const cachedDash = readOfflineCache<{
    summary?: Record<string, unknown>;
    subscription?: unknown;
  }>(uid, '/api/dashboard');
  if (cachedDash && cachedDash.data?.summary) {
    const sum = cachedDash.data.summary;
    const addedRevenue = typedSales.reduce((acc, s) => acc + Number(s.totalTzs || 0), 0);
    const addedCost = typedSales.reduce(
      (acc, s) => acc + Number(s.unitCostTzs || 0) * Number(s.quantity || 0),
      0,
    );
    const addedPaid = typedSales
      .filter((s) => s.paymentStatus === 'Paid')
      .reduce((acc, s) => acc + Number(s.totalTzs || 0), 0);
    const addedCredit = typedSales
      .filter((s) => s.paymentStatus === 'Credit')
      .reduce((acc, s) => acc + Number(s.totalTzs || 0), 0);

    const nextSummary: Record<string, unknown> = {
      ...sum,
      totalSales: Number(sum.totalSales ?? 0) + addedRevenue,
      totalCostOfGoods: Number(sum.totalCostOfGoods ?? 0) + addedCost,
      estimatedProfit: Number(sum.estimatedProfit ?? 0) + (addedRevenue - addedCost),
      salesCount: Number(sum.salesCount ?? 0) + typedSales.length,
      todaySales: Number(sum.todaySales ?? 0) + addedRevenue,
      todayCostOfGoods: Number(sum.todayCostOfGoods ?? 0) + addedCost,
      todayProfit: Number(sum.todayProfit ?? 0) + (addedRevenue - addedCost),
      todaySalesCount: Number(sum.todaySalesCount ?? 0) + typedSales.length,
      paidSalesTotal: Number(sum.paidSalesTotal ?? 0) + addedPaid,
      creditSalesTotal: Number(sum.creditSalesTotal ?? 0) + addedCredit,
      totalCustomerDebt: Number(sum.totalCustomerDebt ?? 0) + addedCredit,
    };

    if (updatedProductsList) {
      nextSummary.inventoryValue = updatedProductsList.reduce(
        (acc, p) => acc + Number(p.buyingPriceTzs || 0) * Number(p.stockQty || 0),
        0,
      );
      nextSummary.retailStockValue = updatedProductsList.reduce(
        (acc, p) => acc + Number(p.sellingPriceTzs || 0) * Number(p.stockQty || 0),
        0,
      );
      nextSummary.totalUnitsInStock = updatedProductsList.reduce(
        (acc, p) => acc + Number(p.stockQty || 0),
        0,
      );
      nextSummary.outOfStockCount = updatedProductsList.filter(
        (p) => Number(p.stockQty || 0) <= 0,
      ).length;
      nextSummary.lowStockAlerts = updatedProductsList
        .filter((p) => Number(p.stockQty || 0) <= Number(p.lowStockThreshold || 0))
        .sort((a, b) => a.stockQty - b.stockQty)
        .slice(0, 8)
        .map((p) => ({
          id: p.id,
          name: p.name,
          sku: p.sku,
          stockQty: p.stockQty,
          lowStockThreshold: p.lowStockThreshold,
          unit: p.unit,
        }));
    }

    if (Array.isArray(sum.recentTransactions)) {
      const addedTx = typedSales.map((s) => ({
        id: `offline-sale-${s.id}`,
        type: 'sale',
        label: s.itemName,
        detail: `${s.quantity} × unit · ${s.paymentMethod} · ${s.paymentStatus}`,
        amountTzs: s.totalTzs,
        date: s.soldAt,
      }));
      nextSummary.recentTransactions = [...addedTx, ...sum.recentTransactions].slice(0, 8);
    }

    writeOfflineCache(uid, '/api/dashboard', {
      ...cachedDash.data,
      summary: nextSummary,
    });
  }
}

export function appendOptimisticExpenseToCache(
  uid: string,
  expense: {
    id: number;
    title: string;
    category: string;
    amountTzs: number;
    paymentMethod: string;
    incurredAt: string;
  },
): void {
  const cached = readOfflineCache<{ expenses?: unknown[] }>(uid, '/api/expenses');
  if (cached && Array.isArray(cached.data?.expenses)) {
    writeOfflineCache(uid, '/api/expenses', {
      ...cached.data,
      expenses: [expense, ...cached.data.expenses],
    });
  }

  const cachedDash = readOfflineCache<{
    summary?: Record<string, unknown>;
    subscription?: unknown;
  }>(uid, '/api/dashboard');
  if (cachedDash && cachedDash.data?.summary) {
    const sum = cachedDash.data.summary;
    const amt = Number(expense.amountTzs || 0);
    const nextSummary: Record<string, unknown> = {
      ...sum,
      totalExpenses: Number(sum.totalExpenses ?? 0) + amt,
      todayExpenses: Number(sum.todayExpenses ?? 0) + amt,
      expensesCount: Number(sum.expensesCount ?? 0) + 1,
      estimatedProfit: Number(sum.estimatedProfit ?? 0) - amt,
      todayProfit: Number(sum.todayProfit ?? 0) - amt,
    };
    if (Array.isArray(sum.recentTransactions)) {
      nextSummary.recentTransactions = [
        {
          id: `offline-exp-${expense.id}`,
          type: 'expense',
          label: expense.title,
          detail: `${expense.category} · ${expense.paymentMethod}`,
          amountTzs: amt,
          date: expense.incurredAt,
        },
        ...sum.recentTransactions,
      ].slice(0, 8);
    }
    writeOfflineCache(uid, '/api/dashboard', {
      ...cachedDash.data,
      summary: nextSummary,
    });
  }
}

export function appendOptimisticProductToCache(
  uid: string,
  product: {
    id: number;
    name: string;
    sku: string;
    stockQty: number;
    lowStockThreshold: number;
    unit: string;
    buyingPriceTzs: number;
    sellingPriceTzs: number;
  },
): void {
  const cached = readOfflineCache<{
    products?: {
      id: number;
      name: string;
      sku: string;
      stockQty: number;
      lowStockThreshold: number;
      unit: string;
      buyingPriceTzs: number;
      sellingPriceTzs: number;
    }[];
    limit?: number | null;
    planCode?: string;
  }>(uid, '/api/products');
  if (cached && Array.isArray(cached.data?.products)) {
    const nextProducts = [product, ...cached.data.products];
    writeOfflineCache(uid, '/api/products', {
      ...cached.data,
      products: nextProducts,
    });

    const cachedDash = readOfflineCache<{
      summary?: Record<string, unknown>;
      subscription?: unknown;
    }>(uid, '/api/dashboard');
    if (cachedDash && cachedDash.data?.summary) {
      writeOfflineCache(uid, '/api/dashboard', {
        ...cachedDash.data,
        summary: {
          ...cachedDash.data.summary,
          totalProducts: nextProducts.length,
          inventoryValue: nextProducts.reduce(
            (acc, p) => acc + Number(p.buyingPriceTzs || 0) * Number(p.stockQty || 0),
            0,
          ),
          retailStockValue: nextProducts.reduce(
            (acc, p) => acc + Number(p.sellingPriceTzs || 0) * Number(p.stockQty || 0),
            0,
          ),
          totalUnitsInStock: nextProducts.reduce((acc, p) => acc + Number(p.stockQty || 0), 0),
        },
      });
    }
  }
}

export function applyOptimisticRestockToCache<T extends { id: number; stockQty: number; buyingPriceTzs: number; sellingPriceTzs: number }>(
  uid: string,
  productId: number,
  addQty: number,
): T | null {
  const cached = readOfflineCache<{ products?: T[]; limit?: number | null; planCode?: string }>(
    uid,
    '/api/products',
  );
  if (!cached || !Array.isArray(cached.data?.products)) return null;
  let updated: T | null = null;
  const nextProducts = cached.data.products.map((p) => {
    if (p.id !== productId) return p;
    updated = { ...p, stockQty: Number(p.stockQty || 0) + Number(addQty || 0) };
    return updated;
  });
  if (!updated) return null;
  writeOfflineCache(uid, '/api/products', {
    ...cached.data,
    products: nextProducts,
  });

  const cachedDash = readOfflineCache<{
    summary?: Record<string, unknown>;
    subscription?: unknown;
  }>(uid, '/api/dashboard');
  if (cachedDash && cachedDash.data?.summary) {
    writeOfflineCache(uid, '/api/dashboard', {
      ...cachedDash.data,
      summary: {
        ...cachedDash.data.summary,
        inventoryValue: nextProducts.reduce(
          (acc, p) => acc + Number(p.buyingPriceTzs || 0) * Number(p.stockQty || 0),
          0,
        ),
        retailStockValue: nextProducts.reduce(
          (acc, p) => acc + Number(p.sellingPriceTzs || 0) * Number(p.stockQty || 0),
          0,
        ),
        totalUnitsInStock: nextProducts.reduce((acc, p) => acc + Number(p.stockQty || 0), 0),
      },
    });
  }
  return updated;
}

export function appendOptimisticCustomerToCache(uid: string, customer: unknown): void {
  const cached = readOfflineCache<{ customers?: unknown[] }>(uid, '/api/customers');
  if (cached && Array.isArray(cached.data?.customers)) {
    writeOfflineCache(uid, '/api/customers', {
      ...cached.data,
      customers: [customer, ...cached.data.customers],
    });
  }
}

export function appendOptimisticSupplierToCache(uid: string, supplier: unknown): void {
  const cached = readOfflineCache<{ suppliers?: unknown[] }>(uid, '/api/suppliers');
  if (cached && Array.isArray(cached.data?.suppliers)) {
    writeOfflineCache(uid, '/api/suppliers', {
      ...cached.data,
      suppliers: [supplier, ...cached.data.suppliers],
    });
  }
}

export function applyOptimisticDebtPaymentToCache(
  uid: string,
  debtId: number,
  amountTzs: number,
): {
  customerId: number | null;
  newBalance: number;
  newPaid: number;
  newStatus: 'Pending' | 'Partially Paid' | 'Paid' | 'Overdue';
} | null {
  type MinimalDebt = {
    id: number;
    customerId: number;
    originalAmountTzs: number;
    amountPaidTzs: number;
    balanceTzs: number;
    status: 'Pending' | 'Partially Paid' | 'Paid' | 'Overdue';
    paymentCount: number;
    [key: string]: unknown;
  };
  const cachedDebts = readOfflineCache<{
    debts?: MinimalDebt[];
    summary?: Record<string, unknown>;
    unlinkedCreditSales?: unknown[];
  }>(uid, '/api/debts');
  if (!cachedDebts || !Array.isArray(cachedDebts.data?.debts)) return null;

  let hit: {
    customerId: number | null;
    newBalance: number;
    newPaid: number;
    newStatus: 'Pending' | 'Partially Paid' | 'Paid' | 'Overdue';
  } | null = null;

  const nextDebts = cachedDebts.data.debts.map((d) => {
    if (d.id !== debtId) return d;
    const paid = Number(d.amountPaidTzs || 0) + amountTzs;
    const balance = Math.max(0, Number(d.originalAmountTzs || 0) - paid);
    const status: 'Pending' | 'Partially Paid' | 'Paid' | 'Overdue' =
      balance <= 0 ? 'Paid' : paid > 0 ? 'Partially Paid' : d.status;
    hit = { customerId: d.customerId, newBalance: balance, newPaid: paid, newStatus: status };
    return {
      ...d,
      amountPaidTzs: paid,
      balanceTzs: balance,
      status,
      paymentCount: Number(d.paymentCount || 0) + 1,
    };
  });

  if (!hit) return null;
  const hitResult = hit as {
    customerId: number | null;
    newBalance: number;
    newPaid: number;
    newStatus: 'Pending' | 'Partially Paid' | 'Paid' | 'Overdue';
  };

  writeOfflineCache(uid, '/api/debts', {
    ...cachedDebts.data,
    debts: nextDebts,
    summary: cachedDebts.data.summary
      ? {
          ...cachedDebts.data.summary,
          totalOutstandingTzs: Math.max(
            0,
            Number(cachedDebts.data.summary.totalOutstandingTzs ?? 0) - amountTzs,
          ),
          totalCollectedTzs:
            Number(cachedDebts.data.summary.totalCollectedTzs ?? 0) + amountTzs,
        }
      : cachedDebts.data.summary,
  });

  if (hitResult.customerId) {
    const cachedCustomers = readOfflineCache<{
      customers?: { id: number; debtBalanceTzs: number; [key: string]: unknown }[];
    }>(uid, '/api/customers');
    if (cachedCustomers && Array.isArray(cachedCustomers.data?.customers)) {
      writeOfflineCache(uid, '/api/customers', {
        ...cachedCustomers.data,
        customers: cachedCustomers.data.customers.map((c) =>
          c.id === hitResult.customerId
            ? { ...c, debtBalanceTzs: Math.max(0, Number(c.debtBalanceTzs || 0) - amountTzs) }
            : c,
        ),
      });
    }
  }

  const cachedDash = readOfflineCache<{
    summary?: Record<string, unknown>;
    subscription?: unknown;
  }>(uid, '/api/dashboard');
  if (cachedDash && cachedDash.data?.summary) {
    writeOfflineCache(uid, '/api/dashboard', {
      ...cachedDash.data,
      summary: {
        ...cachedDash.data.summary,
        totalCustomerDebt: Math.max(
          0,
          Number(cachedDash.data.summary.totalCustomerDebt ?? 0) - amountTzs,
        ),
      },
    });
  }

  return hitResult;
}

function rewriteTempIds(
  item: OfflineQueuedAction,
  productTempMap: Map<number, number>,
  customerTempMap: Map<number, number>,
): { path: string; payload: unknown } {
  let path = item.path;
  const restockMatch = path.match(/^\/api\/products\/(-\d+)\/restock$/);
  if (restockMatch) {
    const tempId = Number(restockMatch[1]);
    const realId = productTempMap.get(tempId);
    if (realId) {
      path = `/api/products/${realId}/restock`;
    }
  }

  if (!item.payload || typeof item.payload !== 'object') {
    return { path, payload: item.payload };
  }

  const payload = { ...(item.payload as Record<string, unknown>) };

  if (typeof payload.productId === 'number' && payload.productId < 0) {
    const realId = productTempMap.get(payload.productId);
    if (realId) payload.productId = realId;
  }
  if (typeof payload.customerId === 'number' && payload.customerId < 0) {
    const realId = customerTempMap.get(payload.customerId);
    if (realId) payload.customerId = realId;
  }
  if (Array.isArray(payload.items)) {
    payload.items = payload.items.map((raw) => {
      if (!raw || typeof raw !== 'object') return raw;
      const line = { ...(raw as Record<string, unknown>) };
      if (typeof line.productId === 'number' && line.productId < 0) {
        const realId = productTempMap.get(line.productId);
        if (realId) line.productId = realId;
      }
      return line;
    });
  }

  return { path, payload };
}

let activeSyncPromise: Promise<OfflineSyncResult> | null = null;

export async function syncOfflineQueue(uidOverride?: string | null): Promise<OfflineSyncResult> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    const uid = uidOverride ?? auth.currentUser?.uid ?? null;
    return { synced: 0, failed: 0, remaining: getOfflineQueue(uid).length };
  }

  if (activeSyncPromise) {
    return activeSyncPromise;
  }

  const run = async (): Promise<OfflineSyncResult> => {
    await auth.authStateReady();
    const uid = uidOverride ?? auth.currentUser?.uid ?? null;
    if (!uid || !auth.currentUser || auth.currentUser.uid !== uid) {
      return { synced: 0, failed: 0, remaining: getOfflineQueue(uid).length };
    }

    const queue = getOfflineQueue(uid);
    if (queue.length === 0) {
      return { synced: 0, failed: 0, remaining: 0 };
    }

    let synced = 0;
    let failed = 0;
    const remaining: OfflineQueuedAction[] = [];
    const productTempMap = new Map<number, number>();
    const customerTempMap = new Map<number, number>();

    for (let i = 0; i < queue.length; i += 1) {
      const item = queue[i];
      const { path, payload } = rewriteTempIds(item, productTempMap, customerTempMap);

      try {
        const res = await authFetch(path, {
          method: item.method,
          body: JSON.stringify(payload),
        });
        if (res.ok) {
          const body = await res.json().catch(() => ({}));
          if (item.tempId && item.kind === 'product' && typeof body?.product?.id === 'number') {
            productTempMap.set(item.tempId, body.product.id);
          }
          if (item.tempId && item.kind === 'customer' && typeof body?.customer?.id === 'number') {
            customerTempMap.set(item.tempId, body.customer.id);
          }
          synced += 1;
        } else if (res.status === 400 || res.status === 422 || res.status === 404) {
          // Non-retryable validation failure: drop so it doesn't stall the queue
          failed += 1;
        } else {
          // Auth or transient server error: keep this and subsequent items queued
          remaining.push(...queue.slice(i));
          break;
        }
      } catch {
        // Network dropped mid-sync: keep remaining items safely
        remaining.push(...queue.slice(i));
        break;
      }
    }

    saveOfflineQueue(uid, remaining);

    const result: OfflineSyncResult = { synced, failed, remaining: remaining.length };
    if (typeof window !== 'undefined' && (synced > 0 || failed > 0)) {
      window.dispatchEvent(new CustomEvent(OFFLINE_SYNC_EVENT, { detail: result }));
    }
    return result;
  };

  activeSyncPromise = run().finally(() => {
    activeSyncPromise = null;
  });

  return activeSyncPromise;
}

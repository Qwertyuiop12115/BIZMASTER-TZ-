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

export interface CachedEntry<T = unknown> {
  data: T;
  savedAt: string;
}

export interface OfflineQueuedAction {
  id: string;
  path: '/api/sales' | '/api/sales/batch';
  method: 'POST';
  payload: unknown;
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

export function readOfflineCache<T>(uid: string | null | undefined, path: string): CachedEntry<T> | null {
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

export function enqueueOfflineSale(
  uid: string,
  path: '/api/sales' | '/api/sales/batch',
  payload: Record<string, unknown>,
): OfflineQueuedAction {
  const createdAt = new Date().toISOString();
  let summary = 'Offline sale';
  let totalTzs = 0;

  if (path === '/api/sales') {
    const qty = Number(payload.quantity ?? 1);
    const price = Number(payload.unitPriceTzs ?? 0);
    const name = typeof payload.itemName === 'string' && payload.itemName.trim() ? payload.itemName.trim() : 'Bidhaa';
    summary = `${name} × ${qty}`;
    totalTzs = qty * price;
  } else if (Array.isArray(payload.items)) {
    const items = payload.items as { itemName?: string; quantity?: number; unitPriceTzs?: number }[];
    totalTzs = items.reduce(
      (sum, item) => sum + Number(item.quantity ?? 1) * Number(item.unitPriceTzs ?? 0),
      0,
    );
    summary = `${items.length} item(s)`;
  }

  const action: OfflineQueuedAction = {
    id: `off_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    path,
    method: 'POST',
    payload,
    createdAt,
    summary,
    totalTzs,
  };

  const current = getOfflineQueue(uid);
  saveOfflineQueue(uid, [...current, action]);
  return action;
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

  const typedSales = newSales as MinimalSale[];
  const qtyByProduct = new Map<number, number>();
  for (const s of typedSales) {
    if (s.productId !== null && typeof s.productId === 'number') {
      qtyByProduct.set(s.productId, (qtyByProduct.get(s.productId) ?? 0) + Number(s.quantity || 0));
    }
  }

  // Update cached product stock levels immediately so offline stock stays accurate
  let updatedProductsList: MinimalProduct[] | null = null;
  if (qtyByProduct.size > 0) {
    const cachedProducts = readOfflineCache<{ products?: MinimalProduct[]; limit?: number | null; planCode?: string }>(
      uid,
      '/api/products',
    );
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
      nextSummary.outOfStockCount = updatedProductsList.filter((p) => Number(p.stockQty || 0) <= 0).length;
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

    for (let i = 0; i < queue.length; i += 1) {
      const item = queue[i];
      try {
        const res = await authFetch(item.path, {
          method: item.method,
          body: JSON.stringify(item.payload),
        });
        if (res.ok) {
          synced += 1;
        } else if (res.status === 400 || res.status === 422) {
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

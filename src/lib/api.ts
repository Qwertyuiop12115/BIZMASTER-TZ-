import { auth, authFetch } from './firebase';
import { apiUrl } from './apiBase';
import {
  appendOptimisticCustomerToCache,
  appendOptimisticExpenseToCache,
  appendOptimisticProductToCache,
  appendOptimisticSalesToCache,
  appendOptimisticSupplierToCache,
  applyOptimisticDebtPaymentToCache,
  applyOptimisticRestockToCache,
  enqueueOfflineAction,
  enqueueOfflineSale,
  isCacheableGetPath,
  isOfflineNetworkError,
  readOfflineCache,
  writeOfflineCache,
} from './offlineCache';
import type { PlanCode } from '../shared/plans';

export interface UserProfile {
  id: number;
  uid: string;
  email: string;
  fullName: string;
  phone?: string;
  preferredLanguage?: 'en' | 'sw';
  createdAt: string;
}

export interface BusinessRecord {
  id: number;
  ownerUserId: number;
  name: string;
  category: string;
  phone: string;
  location: string;
  logoDataUrl: string | null;
  currency: string;
  createdAt: string;
  updatedAt: string;
}

export interface SubscriptionRecord {
  id: number;
  businessId: number;
  planCode: PlanCode;
  status: string;
  priceTzs: number;
  productLimit: number | null;
  userLimit: number;
  pendingUpgradePlan: PlanCode | null;
  pendingRequestedAt: string | null;
  expiresAt?: string | null;
  startedAt: string;
  updatedAt: string;
}

export type StakabaNetworkCode = 'Mpesa' | 'AirtelMoney' | 'TigoPesa' | 'HaloPesa';

export interface SubscriptionPaymentRecord {
  id: number;
  businessId: number;
  subscriptionId: number;
  planCode: string;
  amountTzs: number;
  currency: string;
  provider: string;
  environment: string;
  paymentMethod: string;
  network: string | null;
  mobileNumber: string | null;
  paymentReference: string;
  providerTransactionId: string | null;
  providerReference: string | null;
  feeTzs: number;
  netAmountTzs: number;
  durationMonths: number;
  status: string;
  failureReason: string | null;
  notes: string;
  createdAt: string;
  updatedAt: string;
  verifiedAt: string;
}

export interface SessionPayload {
  user: UserProfile | null;
  business: BusinessRecord | null;
  subscription: SubscriptionRecord | null;
  usage: { productCount: number };
  memberRole?: 'owner' | 'cashier';
  isAdmin?: boolean;
}

export interface DailyClosingSummary {
  dateKey: string;
  salesCount: number;
  expensesCount: number;
  totalSales: number;
  totalCostOfGoods: number;
  cashSales: number;
  mobileMoneySales: number;
  bankCardSales: number;
  creditSales: number;
  debtPaymentsTotal: number;
  debtPaymentsCash: number;
  totalExpenses: number;
  cashExpenses: number;
  expectedCashInDrawer: number;
  estimatedProfit: number;
  paymentBreakdown: { method: string; amountTzs: number }[];
}

export interface StaffMemberRecord {
  id: number;
  businessId: number;
  userId: number | null;
  email: string;
  fullName: string;
  role: 'cashier' | string;
  status: 'active' | 'disabled' | string;
  createdAt: string;
  updatedAt: string;
}

export interface ProductRecord {
  id: number;
  businessId: number;
  name: string;
  sku: string;
  barcode?: string | null;
  category: string;
  unit: string;
  buyingPriceTzs: number;
  sellingPriceTzs: number;
  stockQty: number;
  lowStockThreshold: number;
  createdAt: string;
  updatedAt: string;
}

export interface CustomerRecord {
  id: number;
  businessId: number;
  name: string;
  phone: string;
  email: string;
  address: string;
  debtBalanceTzs: number;
  notes: string;
  createdAt: string;
}

export interface SupplierRecord {
  id: number;
  businessId: number;
  name: string;
  contactPerson: string;
  phone: string;
  email: string;
  category: string;
  notes: string;
  createdAt: string;
}

export interface SaleRecord {
  id: number;
  businessId: number;
  customerId: number | null;
  customerName: string | null;
  customerPhone?: string | null;
  productId: number | null;
  itemName: string;
  quantity: number;
  unitPriceTzs: number;
  unitCostTzs: number;
  totalTzs: number;
  paymentMethod: string;
  paymentStatus: 'Paid' | 'Credit';
  notes: string;
  soldAt: string;
  amountPaidTzs?: number;
  balanceTzs?: number;
  dueDate?: string | null;
}

export interface ExpenseRecord {
  id: number;
  businessId: number;
  title: string;
  category: string;
  amountTzs: number;
  paymentMethod: string;
  notes: string;
  incurredAt: string;
}

export interface DashboardSummary {
  totalSales: number;
  totalExpenses: number;
  totalCostOfGoods: number;
  estimatedProfit: number;
  totalProducts: number;
  totalCustomerDebt: number;
  salesCount: number;
  expensesCount: number;
  todaySales?: number;
  todayCostOfGoods?: number;
  todayExpenses?: number;
  todayProfit?: number;
  todaySalesCount?: number;
  paidSalesTotal?: number;
  creditSalesTotal?: number;
  inventoryValue?: number;
  retailStockValue?: number;
  totalUnitsInStock?: number;
  outOfStockCount?: number;
  paymentBreakdown?: { method: string; amountTzs: number }[];
  topProducts?: { name: string; qtySold: number; revenueTzs: number }[];
  lowStockAlerts: {
    id: number;
    name: string;
    sku: string;
    stockQty: number;
    lowStockThreshold: number;
    unit: string;
  }[];
  recentTransactions: {
    id: string;
    type: 'sale' | 'expense';
    label: string;
    detail: string;
    amountTzs: number;
    date: string;
  }[];
  chartData: {
    dateKey?: string;
    label: string;
    sales: number;
    expenses: number;
  }[];
}

export interface ReportsPayload {
  totals: {
    totalSales: number;
    paidSalesCash: number;
    debtPaymentsCollected: number;
    collectedCashTotal: number;
    totalCostOfGoods: number;
    grossProfit: number;
    totalExpenses: number;
    estimatedNetProfit: number;
    creditSales: number;
    inventoryValue: number;
    retailStockValue: number;
    totalCustomerDebt: number;
  };
  expenseBreakdown: { category: string; amountTzs: number }[];
  paymentMethodBreakdown: { method: string; amountTzs: number }[];
  sales: SaleRecord[];
  expenses: ExpenseRecord[];
}

export type DebtStatus = 'Pending' | 'Partially Paid' | 'Paid' | 'Overdue';

export interface DebtRecord {
  id: number;
  businessId: number;
  customerId: number;
  customerName: string;
  customerPhone: string;
  saleId: number | null;
  saleItemName: string | null;
  saleQuantity: number | null;
  saleSoldAt: string | null;
  description: string;
  originalAmountTzs: number;
  amountPaidTzs: number;
  balanceTzs: number;
  status: DebtStatus;
  paymentCount: number;
  debtDate: string;
  dueDate: string | null;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface DebtsSummary {
  totalOriginalTzs: number;
  totalPaidTzs: number;
  totalOutstandingTzs: number;
  pendingCount: number;
  partiallyPaidCount: number;
  paidCount: number;
  overdueCount: number;
}

export interface UnlinkedCreditSale {
  id: number;
  customerId: number | null;
  customerName: string;
  itemName: string;
  quantity: number;
  totalTzs: number;
  soldAt: string;
}

export interface DebtPaymentRecord {
  id: number;
  debtId: number;
  customerId: number;
  customerName: string;
  amountTzs: number;
  paymentMethod: string;
  reference: string;
  notes: string;
  paidAt: string;
  createdAt: string;
  debtDescription: string;
}

export interface CustomerDebtStatement {
  customer: {
    id: number;
    name: string;
    phone: string;
    email: string;
    address: string;
    debtBalanceTzs: number;
  };
  summary: {
    totalDebtTzs: number;
    totalPaidTzs: number;
    outstandingBalanceTzs: number;
    overdueCount: number;
  };
  debts: {
    id: number;
    saleId: number | null;
    description: string;
    saleQuantity: number | null;
    originalAmountTzs: number;
    amountPaidTzs: number;
    balanceTzs: number;
    status: DebtStatus;
    debtDate: string;
    dueDate: string | null;
    notes: string;
  }[];
  payments: {
    id: number;
    debtId: number;
    amountTzs: number;
    paymentMethod: string;
    reference: string;
    notes: string;
    paidAt: string;
    debtDescription: string;
  }[];
}

export type NotificationType =
  | 'low_stock'
  | 'out_of_stock'
  | 'plan_limit'
  | 'subscription_expiry'
  | 'sale_recorded'
  | 'payment_confirmed'
  | 'admin_broadcast';

export type NotificationSeverity = 'info' | 'warning' | 'danger' | 'success';

export interface NotificationRecord {
  id: number;
  type: NotificationType;
  severity: NotificationSeverity;
  titleKey: string;
  messageKey: string;
  params: Record<string, string | number>;
  isRead: boolean;
  readAt: string | null;
  createdAt: string;
}

export interface NotificationsPayload {
  notifications: NotificationRecord[];
  unreadCount: number;
}

export const NOTIFICATIONS_REFRESH_EVENT = 'bizmaster:notifications-refresh';

export function notifyNotificationsChanged() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(NOTIFICATIONS_REFRESH_EVENT));
  }
}

export interface AiStatusPayload {
  freeAccess: boolean;
  provider: string;
  model: string;
  maxMessageChars: number;
}

export interface AiConversationRecord {
  id: number;
  title: string;
  createdAt: string;
  updatedAt: string;
}

export interface AiMessageRecord {
  id: number;
  conversationId: number;
  role: 'user' | 'assistant';
  content: string;
  createdAt: string;
}

function buildOfflineSaleRecord(
  uid: string,
  payload: {
    productId: number | null;
    customerId: number | null;
    itemName: string;
    quantity: number;
    unitPriceTzs: number;
    paymentMethod: string;
    paymentStatus: 'Paid' | 'Credit';
    notes: string;
    soldAt?: string;
    dueDate?: string | null;
  },
  indexOffset = 0,
): SaleRecord {
  const cachedProducts = readOfflineCache<{ products?: ProductRecord[] }>(uid, '/api/products');
  const cachedCustomers = readOfflineCache<{ customers?: CustomerRecord[] }>(uid, '/api/customers');
  const cachedMe = readOfflineCache<SessionPayload>(uid, '/api/me');

  const product = payload.productId
    ? cachedProducts?.data?.products?.find((p) => p.id === payload.productId)
    : undefined;
  const customer = payload.customerId
    ? cachedCustomers?.data?.customers?.find((c) => c.id === payload.customerId)
    : undefined;

  const qty = Number(payload.quantity || 1);
  const price = Number(payload.unitPriceTzs || 0);
  const totalTzs = qty * price;
  const isCredit = payload.paymentStatus === 'Credit';

  return {
    id: -(Date.now() + indexOffset),
    businessId: cachedMe?.data?.business?.id ?? 0,
    customerId: payload.customerId,
    customerName: customer?.name ?? null,
    customerPhone: customer?.phone ?? null,
    productId: payload.productId,
    itemName: payload.itemName,
    quantity: qty,
    unitPriceTzs: price,
    unitCostTzs: product?.buyingPriceTzs ?? 0,
    totalTzs,
    paymentMethod: payload.paymentMethod,
    paymentStatus: payload.paymentStatus,
    notes: payload.notes ? `${payload.notes} [Offline]` : '[Offline]',
    soldAt: payload.soldAt || new Date().toISOString(),
    amountPaidTzs: isCredit ? 0 : totalTzs,
    balanceTzs: isCredit ? totalTzs : 0,
    dueDate: payload.dueDate ?? null,
  };
}

async function requestJson<T>(path: string, init: RequestInit = {}): Promise<T> {
  const method = (init.method || 'GET').toUpperCase();
  const isCacheableGet = method === 'GET' && isCacheableGetPath(path);

  if (isCacheableGet && typeof navigator !== 'undefined' && !navigator.onLine) {
    await auth.authStateReady();
    const cached = readOfflineCache<T>(auth.currentUser?.uid, path);
    if (cached) {
      return cached.data;
    }
    throw new Error('You are offline and this data has not been saved on this device yet.');
  }

  try {
    const response = await authFetch(path, init);
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const message =
        typeof data?.error === 'string'
          ? data.error
          : `Request failed (${response.status}). Please try again.`;
      throw new Error(message);
    }
    if (isCacheableGet) {
      writeOfflineCache(auth.currentUser?.uid, path, data);
    }
    return data as T;
  } catch (err) {
    if (isCacheableGet && isOfflineNetworkError(err)) {
      const cached = readOfflineCache<T>(auth.currentUser?.uid, path);
      if (cached) {
        return cached.data;
      }
    }
    throw err;
  }
}

let activeWarmPromise: Promise<void> | null = null;

export async function warmOfflineCache(): Promise<void> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return;
  if (activeWarmPromise) return activeWarmPromise;

  activeWarmPromise = (async () => {
    await auth.authStateReady();
    if (!auth.currentUser) return;
    const paths = [
      '/api/dashboard',
      '/api/products',
      '/api/customers',
      '/api/sales',
      '/api/expenses',
      '/api/debts',
      '/api/suppliers',
      '/api/reports',
    ];
    await Promise.allSettled(paths.map((p) => requestJson<unknown>(p)));
  })().finally(() => {
    activeWarmPromise = null;
  });

  return activeWarmPromise;
}

export const api = {
  getMe: () => requestJson<SessionPayload>('/api/me'),
  warmOfflineCache,
  updateProfile: (fullName: string, phone?: string) =>
    requestJson<{ user: UserProfile }>('/api/me/profile', {
      method: 'PATCH',
      body: JSON.stringify(phone !== undefined ? { fullName, phone } : { fullName }),
    }),
  loginWithPhone: async (phone: string, password: string): Promise<{ customToken: string }> => {
    const response = await fetch(apiUrl('/api/auth/login-phone'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone, password }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || typeof data?.customToken !== 'string') {
      throw new Error(
        typeof data?.error === 'string'
          ? data.error
          : 'Namba ya simu au nenosiri si sahihi.',
      );
    }
    return { customToken: data.customToken };
  },
  updateLanguage: (language: 'en' | 'sw') =>
    requestJson<{ user: UserProfile }>('/api/me/language', {
      method: 'PATCH',
      body: JSON.stringify({ language }),
    }),
  setupBusiness: (payload: {
    name: string;
    category: string;
    phone: string;
    location: string;
    logoDataUrl: string | null;
  }) =>
    requestJson<{ business: BusinessRecord; subscription: SubscriptionRecord }>(
      '/api/business/setup',
      { method: 'POST', body: JSON.stringify(payload) },
    ),
  updateBusiness: (payload: {
    name: string;
    category: string;
    phone: string;
    location: string;
    logoDataUrl?: string | null;
  }) =>
    requestJson<{ business: BusinessRecord }>('/api/business', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  getDashboard: () =>
    requestJson<{ summary: DashboardSummary; subscription: SubscriptionRecord }>(
      '/api/dashboard',
    ),
  getProducts: () =>
    requestJson<{
      products: ProductRecord[];
      limit: number | null;
      planCode: PlanCode;
    }>('/api/products'),
  createProduct: async (
    payload: Omit<ProductRecord, 'id' | 'businessId' | 'createdAt' | 'updatedAt'>,
  ) => {
    const queueLocally = () => {
      const uid = auth.currentUser?.uid;
      if (!uid) throw new Error('You must be signed in to add a product.');
      const tempId = -Date.now();
      const now = new Date().toISOString();
      const cachedMe = readOfflineCache<SessionPayload>(uid, '/api/me');
      const product: ProductRecord = {
        ...payload,
        id: tempId,
        businessId: cachedMe?.data?.business?.id ?? 0,
        createdAt: now,
        updatedAt: now,
      };
      enqueueOfflineAction(uid, {
        kind: 'product',
        path: '/api/products',
        payload,
        tempId,
        summary: payload.name,
        totalTzs: Number(payload.sellingPriceTzs || 0) * Math.max(1, Number(payload.stockQty || 1)),
      });
      appendOptimisticProductToCache(uid, product);
      return { product, offlineQueued: true as const };
    };

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      return queueLocally();
    }
    try {
      return await requestJson<{ product: ProductRecord; offlineQueued?: boolean }>(
        '/api/products',
        {
          method: 'POST',
          body: JSON.stringify(payload),
        },
      );
    } catch (err) {
      if (isOfflineNetworkError(err)) return queueLocally();
      throw err;
    }
  },
  updateProduct: (
    id: number,
    payload: Omit<ProductRecord, 'id' | 'businessId' | 'createdAt' | 'updatedAt'>,
  ) =>
    requestJson<{ product: ProductRecord }>(`/api/products/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteProduct: (id: number) =>
    requestJson<{ deletedId: number }>(`/api/products/${id}`, { method: 'DELETE' }),
  restockProduct: async (id: number, addQty: number) => {
    const queueLocally = () => {
      const uid = auth.currentUser?.uid;
      if (!uid) throw new Error('You must be signed in to restock a product.');
      const updated = applyOptimisticRestockToCache<ProductRecord>(uid, id, addQty);
      if (!updated) {
        throw new Error('Bidhaa hii haikupatikana kwenye hifadhi ya offline.');
      }
      enqueueOfflineAction(uid, {
        kind: 'restock',
        path: `/api/products/${id}/restock`,
        payload: { addQty },
        summary: `${updated.name} (+${addQty})`,
        totalTzs: 0,
      });
      return { product: updated, offlineQueued: true as const };
    };

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      return queueLocally();
    }
    try {
      return await requestJson<{ product: ProductRecord; offlineQueued?: boolean }>(
        `/api/products/${id}/restock`,
        {
          method: 'POST',
          body: JSON.stringify({ addQty }),
        },
      );
    } catch (err) {
      if (isOfflineNetworkError(err)) return queueLocally();
      throw err;
    }
  },
  importProducts: (
    items: Omit<ProductRecord, 'id' | 'businessId' | 'createdAt' | 'updatedAt'>[],
  ) =>
    requestJson<{
      importedCount: number;
      skipped: { row: number; name: string; reason: string }[];
    }>('/api/products/import', {
      method: 'POST',
      body: JSON.stringify({ items }),
    }),
  lookupProductByBarcode: async (barcode: string) => {
    const needle = barcode.trim().toLowerCase();
    const lookupOffline = () => {
      const uid = auth.currentUser?.uid;
      const cached = readOfflineCache<{ products?: ProductRecord[] }>(uid, '/api/products');
      const match = cached?.data?.products?.find(
        (p) =>
          (p.barcode && p.barcode.trim().toLowerCase() === needle) ||
          (p.sku && p.sku.trim().toLowerCase() === needle),
      );
      if (!match) {
        throw new Error('Bidhaa yenye barcode hii haikupatikana kwenye data ya offline.');
      }
      return { product: match };
    };

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      await auth.authStateReady();
      return lookupOffline();
    }
    try {
      return await requestJson<{ product: ProductRecord }>(
        `/api/products/barcode/${encodeURIComponent(barcode.trim())}`,
      );
    } catch (err) {
      if (isOfflineNetworkError(err)) return lookupOffline();
      throw err;
    }
  },

  getSales: () => requestJson<{ sales: SaleRecord[] }>('/api/sales'),
  createSale: async (payload: {
    productId: number | null;
    customerId: number | null;
    itemName: string;
    quantity: number;
    unitPriceTzs: number;
    paymentMethod: string;
    paymentStatus: 'Paid' | 'Credit';
    notes: string;
    soldAt?: string;
    dueDate?: string | null;
  }) => {
    const queueLocally = () => {
      const uid = auth.currentUser?.uid;
      if (!uid) {
        throw new Error('You must be signed in to record a sale.');
      }
      enqueueOfflineSale(uid, '/api/sales', payload);
      const sale = buildOfflineSaleRecord(uid, payload);
      appendOptimisticSalesToCache(uid, [sale]);
      return { sale, debt: null, offlineQueued: true as const };
    };

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      return queueLocally();
    }

    try {
      return await requestJson<{ sale: SaleRecord; debt?: DebtRecord | null; offlineQueued?: boolean }>(
        '/api/sales',
        {
          method: 'POST',
          body: JSON.stringify(payload),
        },
      );
    } catch (err) {
      if (isOfflineNetworkError(err)) {
        return queueLocally();
      }
      throw err;
    }
  },
  createBatchSale: async (payload: {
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
    soldAt?: string;
    dueDate?: string | null;
  }) => {
    const queueLocally = () => {
      const uid = auth.currentUser?.uid;
      if (!uid) {
        throw new Error('You must be signed in to record a sale.');
      }
      enqueueOfflineSale(uid, '/api/sales/batch', payload);
      const sales = payload.items.map((item, idx) =>
        buildOfflineSaleRecord(
          uid,
          {
            productId: item.productId,
            customerId: payload.customerId,
            itemName: item.itemName,
            quantity: item.quantity,
            unitPriceTzs: item.unitPriceTzs,
            paymentMethod: payload.paymentMethod,
            paymentStatus: payload.paymentStatus,
            notes: payload.notes,
            soldAt: payload.soldAt,
            dueDate: payload.dueDate,
          },
          idx,
        ),
      );
      appendOptimisticSalesToCache(uid, sales);
      return { sales, offlineQueued: true as const };
    };

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      return queueLocally();
    }

    try {
      return await requestJson<{ sales: SaleRecord[]; offlineQueued?: boolean }>('/api/sales/batch', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    } catch (err) {
      if (isOfflineNetworkError(err)) {
        return queueLocally();
      }
      throw err;
    }
  },
  deleteSale: (id: number) =>
    requestJson<{ deletedId: number }>(`/api/sales/${id}`, { method: 'DELETE' }),

  getExpenses: () => requestJson<{ expenses: ExpenseRecord[] }>('/api/expenses'),
  createExpense: async (payload: {
    title: string;
    category: string;
    amountTzs: number;
    paymentMethod: string;
    notes: string;
    incurredAt?: string;
  }) => {
    const queueLocally = () => {
      const uid = auth.currentUser?.uid;
      if (!uid) throw new Error('You must be signed in to record an expense.');
      const cachedMe = readOfflineCache<SessionPayload>(uid, '/api/me');
      const expense: ExpenseRecord = {
        id: -Date.now(),
        businessId: cachedMe?.data?.business?.id ?? 0,
        title: payload.title,
        category: payload.category,
        amountTzs: Number(payload.amountTzs || 0),
        paymentMethod: payload.paymentMethod,
        notes: payload.notes ? `${payload.notes} [Offline]` : '[Offline]',
        incurredAt: payload.incurredAt || new Date().toISOString(),
      };
      enqueueOfflineAction(uid, {
        kind: 'expense',
        path: '/api/expenses',
        payload,
        summary: payload.title,
        totalTzs: Number(payload.amountTzs || 0),
      });
      appendOptimisticExpenseToCache(uid, expense);
      return { expense, offlineQueued: true as const };
    };

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      return queueLocally();
    }
    try {
      return await requestJson<{ expense: ExpenseRecord; offlineQueued?: boolean }>(
        '/api/expenses',
        {
          method: 'POST',
          body: JSON.stringify(payload),
        },
      );
    } catch (err) {
      if (isOfflineNetworkError(err)) return queueLocally();
      throw err;
    }
  },
  deleteExpense: (id: number) =>
    requestJson<{ deletedId: number }>(`/api/expenses/${id}`, { method: 'DELETE' }),

  getCustomers: () => requestJson<{ customers: CustomerRecord[] }>('/api/customers'),
  createCustomer: async (payload: Omit<CustomerRecord, 'id' | 'businessId' | 'createdAt'>) => {
    const queueLocally = () => {
      const uid = auth.currentUser?.uid;
      if (!uid) throw new Error('You must be signed in to add a customer.');
      const tempId = -Date.now();
      const cachedMe = readOfflineCache<SessionPayload>(uid, '/api/me');
      const customer: CustomerRecord = {
        ...payload,
        id: tempId,
        businessId: cachedMe?.data?.business?.id ?? 0,
        createdAt: new Date().toISOString(),
      };
      enqueueOfflineAction(uid, {
        kind: 'customer',
        path: '/api/customers',
        payload,
        tempId,
        summary: payload.name,
        totalTzs: 0,
      });
      appendOptimisticCustomerToCache(uid, customer);
      return { customer, offlineQueued: true as const };
    };

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      return queueLocally();
    }
    try {
      return await requestJson<{ customer: CustomerRecord; offlineQueued?: boolean }>(
        '/api/customers',
        {
          method: 'POST',
          body: JSON.stringify(payload),
        },
      );
    } catch (err) {
      if (isOfflineNetworkError(err)) return queueLocally();
      throw err;
    }
  },
  updateCustomer: (
    id: number,
    payload: Omit<CustomerRecord, 'id' | 'businessId' | 'createdAt'>,
  ) =>
    requestJson<{ customer: CustomerRecord }>(`/api/customers/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  payCustomerDebt: (
    id: number,
    amountTzs: number,
    options?: { paymentMethod?: string; reference?: string; idempotencyKey?: string | null },
  ) =>
    requestJson<{ customer: CustomerRecord }>(`/api/customers/${id}/pay-debt`, {
      method: 'POST',
      body: JSON.stringify({
        amountTzs,
        ...(options?.paymentMethod ? { paymentMethod: options.paymentMethod } : {}),
        ...(options?.reference ? { reference: options.reference } : {}),
        ...(options?.idempotencyKey ? { idempotencyKey: options.idempotencyKey } : {}),
      }),
    }),
  deleteCustomer: (id: number) =>
    requestJson<{ deletedId: number }>(`/api/customers/${id}`, { method: 'DELETE' }),

  getSuppliers: () => requestJson<{ suppliers: SupplierRecord[] }>('/api/suppliers'),
  createSupplier: async (payload: Omit<SupplierRecord, 'id' | 'businessId' | 'createdAt'>) => {
    const queueLocally = () => {
      const uid = auth.currentUser?.uid;
      if (!uid) throw new Error('You must be signed in to add a supplier.');
      const cachedMe = readOfflineCache<SessionPayload>(uid, '/api/me');
      const supplier: SupplierRecord = {
        ...payload,
        id: -Date.now(),
        businessId: cachedMe?.data?.business?.id ?? 0,
        createdAt: new Date().toISOString(),
      };
      enqueueOfflineAction(uid, {
        kind: 'supplier',
        path: '/api/suppliers',
        payload,
        summary: payload.name,
        totalTzs: 0,
      });
      appendOptimisticSupplierToCache(uid, supplier);
      return { supplier, offlineQueued: true as const };
    };

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      return queueLocally();
    }
    try {
      return await requestJson<{ supplier: SupplierRecord; offlineQueued?: boolean }>(
        '/api/suppliers',
        {
          method: 'POST',
          body: JSON.stringify(payload),
        },
      );
    } catch (err) {
      if (isOfflineNetworkError(err)) return queueLocally();
      throw err;
    }
  },
  updateSupplier: (
    id: number,
    payload: Omit<SupplierRecord, 'id' | 'businessId' | 'createdAt'>,
  ) =>
    requestJson<{ supplier: SupplierRecord }>(`/api/suppliers/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteSupplier: (id: number) =>
    requestJson<{ deletedId: number }>(`/api/suppliers/${id}`, { method: 'DELETE' }),

  getReports: () => requestJson<ReportsPayload>('/api/reports'),
  getDailyClosing: (dateKey?: string) =>
    requestJson<{ closing: DailyClosingSummary }>(
      dateKey ? `/api/reports/daily-closing?date=${encodeURIComponent(dateKey)}` : '/api/reports/daily-closing',
    ),
  getStaff: () =>
    requestJson<{
      members: StaffMemberRecord[];
      usedSeats: number;
      userLimit: number;
      planCode: PlanCode;
    }>('/api/staff'),
  addStaff: (payload: { email: string; fullName: string }) =>
    requestJson<{ member: StaffMemberRecord; reactivated: boolean }>('/api/staff', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateStaffStatus: (id: number, status: 'active' | 'disabled') =>
    requestJson<{ member: StaffMemberRecord }>(`/api/staff/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),
  removeStaff: (id: number) =>
    requestJson<{ deletedId: number }>(`/api/staff/${id}`, {
      method: 'DELETE',
    }),

  getDebts: () =>
    requestJson<{
      debts: DebtRecord[];
      summary: DebtsSummary;
      unlinkedCreditSales: UnlinkedCreditSale[];
    }>('/api/debts'),
  linkDebtFromSale: (payload: {
    saleId: number;
    dueDate?: string | null;
    notes?: string;
  }) =>
    requestJson<{ debt: DebtRecord }>('/api/debts/from-sale', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getDebtPayments: (debtId?: number) =>
    requestJson<{ payments: DebtPaymentRecord[] }>(
      debtId ? `/api/debts/payments?debtId=${encodeURIComponent(String(debtId))}` : '/api/debts/payments',
    ),
  recordDebtPayment: async (
    debtId: number,
    payload: {
      amountTzs: number;
      paymentMethod: string;
      reference?: string;
      idempotencyKey?: string | null;
      notes?: string;
      paidAt?: string;
    },
  ) => {
    const queueLocally = () => {
      const uid = auth.currentUser?.uid;
      if (!uid) throw new Error('You must be signed in to record a debt payment.');
      const res = applyOptimisticDebtPaymentToCache(uid, debtId, Number(payload.amountTzs || 0));
      const cachedDebts = readOfflineCache<{ debts?: DebtRecord[] }>(uid, '/api/debts');
      const debt = cachedDebts?.data?.debts?.find((d) => d.id === debtId) ?? null;
      const now = payload.paidAt || new Date().toISOString();
      const payment: DebtPaymentRecord = {
        id: -Date.now(),
        debtId,
        customerId: res?.customerId ?? debt?.customerId ?? 0,
        customerName: debt?.customerName ?? '',
        debtDescription: debt?.description ?? '',
        amountTzs: Number(payload.amountTzs || 0),
        paymentMethod: payload.paymentMethod,
        reference: payload.reference || '',
        notes: payload.notes ? `${payload.notes} [Offline]` : '[Offline]',
        paidAt: now,
        createdAt: now,
      };
      enqueueOfflineAction(uid, {
        kind: 'debt_payment',
        path: `/api/debts/${debtId}/payments`,
        payload,
        summary: `Malipo ya deni ${debt?.customerName ?? `#${debtId}`}`,
        totalTzs: Number(payload.amountTzs || 0),
      });
      return { payment, debt, duplicate: false, offlineQueued: true as const };
    };

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      return queueLocally();
    }
    try {
      return await requestJson<{
        payment: DebtPaymentRecord;
        debt: DebtRecord | null;
        duplicate: boolean;
        offlineQueued?: boolean;
      }>(`/api/debts/${debtId}/payments`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    } catch (err) {
      if (isOfflineNetworkError(err)) return queueLocally();
      throw err;
    }
  },
  getCustomerDebtStatement: (customerId: number) =>
    requestJson<{ statement: CustomerDebtStatement }>(
      `/api/debts/customers/${customerId}/statement`,
    ),

  getNotifications: () => requestJson<NotificationsPayload>('/api/notifications'),
  markNotificationRead: (id: number) =>
    requestJson<{ notification: NotificationRecord }>(`/api/notifications/${id}/read`, {
      method: 'PATCH',
    }),
  markAllNotificationsRead: () =>
    requestJson<{ updatedCount: number }>('/api/notifications/mark-all-read', {
      method: 'POST',
    }),

  getAiStatus: () => requestJson<AiStatusPayload>('/api/ai/status'),
  getAiConversations: () =>
    requestJson<{ conversations: AiConversationRecord[] }>('/api/ai/conversations'),
  createAiConversation: (title?: string) =>
    requestJson<{ conversation: AiConversationRecord }>('/api/ai/conversations', {
      method: 'POST',
      body: JSON.stringify(title ? { title } : {}),
    }),
  getAiConversation: (id: number) =>
    requestJson<{ conversation: AiConversationRecord; messages: AiMessageRecord[] }>(
      `/api/ai/conversations/${id}`,
    ),
  deleteAiConversation: (id: number) =>
    requestJson<{ deletedId: number }>(`/api/ai/conversations/${id}`, {
      method: 'DELETE',
    }),
  clearAiConversationMessages: (id: number) =>
    requestJson<{ conversation: AiConversationRecord }>(
      `/api/ai/conversations/${id}/messages`,
      { method: 'DELETE' },
    ),
  sendAiMessage: (payload: { conversationId: number | null; message: string }) =>
    requestJson<{
      conversation: AiConversationRecord;
      userMessage: AiMessageRecord;
      assistantMessage: AiMessageRecord;
      freeAccess: boolean;
    }>('/api/ai/chat', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  requestPlanUpgrade: (planCode: 'basic' | 'standard' | 'premium' | null) =>
    requestJson<{ subscription: SubscriptionRecord; message: string }>(
      '/api/subscription/request-upgrade',
      { method: 'POST', body: JSON.stringify({ planCode }) },
    ),

  getStakabaStatus: () =>
    requestJson<{
      configured: boolean;
      mode: 'sandbox' | 'live' | 'live_blocked' | 'unconfigured';
      supportedNetworks: ('Mpesa' | 'AirtelMoney' | 'TigoPesa' | 'HaloPesa')[];
      webhookSignatureConfigured: boolean;
      webhookUrl: string;
    }>('/api/payments/stakaba/status'),

  getSubscriptionPayments: () =>
    requestJson<{ payments: SubscriptionPaymentRecord[] }>('/api/subscription/payments'),

  initiateStakabaPayment: (payload: {
    planCode: 'basic' | 'standard' | 'premium';
    durationMonths: number;
    network: StakabaNetworkCode;
    mobileNumber: string;
    idempotencyKey?: string;
  }) =>
    requestJson<{
      payment: SubscriptionPaymentRecord;
      reused: boolean;
      message: string;
    }>('/api/payments/stakaba/initiate', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  verifyStakabaPayment: (paymentId: number) =>
    requestJson<{
      payment: SubscriptionPaymentRecord;
      subscription: SubscriptionRecord;
      verifiedStatus: 'PENDING' | 'SUCCESS' | 'FAILED' | 'CANCELLED' | 'UNKNOWN';
      alreadyProcessed: boolean;
      activated: boolean;
      message: string;
    }>(`/api/payments/stakaba/${paymentId}/verify`, {
      method: 'POST',
    }),

  cancelStakabaPayment: (paymentId: number) =>
    requestJson<{
      payment: SubscriptionPaymentRecord;
      message: string;
    }>(`/api/payments/stakaba/${paymentId}/cancel`, {
      method: 'POST',
    }),

  submitManualHaloPesaPayment: (payload: {
    planCode: 'basic' | 'standard' | 'premium';
    durationMonths: number;
    senderPhone: string;
    transactionReference: string;
  }) =>
    requestJson<{
      payment: SubscriptionPaymentRecord;
      message: string;
    }>('/api/subscription/manual-halopesa', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getTutorials: () => requestJson<TutorialsPayload>('/api/tutorials'),

  saveTutorialProgress: (
    tutorialId: number,
    payload: { completedSteps: number[]; lastStepIndex: number; isCompleted?: boolean },
  ) =>
    requestJson<{ progress: TutorialProgressRecord }>(
      `/api/tutorials/${tutorialId}/progress`,
      { method: 'PUT', body: JSON.stringify(payload) },
    ),

  getAdminTutorials: () => requestJson<TutorialsPayload>('/api/admin/tutorials'),

  createAdminTutorial: (payload: TutorialUpsertPayload) =>
    requestJson<TutorialsPayload & { createdId: number }>('/api/admin/tutorials', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateAdminTutorial: (id: number, payload: Partial<TutorialUpsertPayload>) =>
    requestJson<TutorialsPayload>(`/api/admin/tutorials/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  deleteAdminTutorial: (id: number) =>
    requestJson<TutorialsPayload>(`/api/admin/tutorials/${id}`, {
      method: 'DELETE',
    }),

  reorderAdminTutorials: (orderedIds: number[]) =>
    requestJson<TutorialsPayload>('/api/admin/tutorials/reorder', {
      method: 'PUT',
      body: JSON.stringify({ orderedIds }),
    }),

  uploadAdminTutorialImage: (
    tutorialId: number,
    payload: {
      imageId?: number;
      stepIndex: number | null;
      caption: string;
      annotations: TutorialAnnotationPinItem[];
      imageDataUrl: string;
    },
  ) =>
    requestJson<TutorialsPayload>(`/api/admin/tutorials/${tutorialId}/images`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  deleteAdminTutorialImage: (tutorialId: number, imageId: number) =>
    requestJson<TutorialsPayload>(
      `/api/admin/tutorials/${tutorialId}/images/${imageId}`,
      { method: 'DELETE' },
    ),
};

export type TutorialCategoryKey = 'mwanzo' | 'mauzo' | 'fedha' | 'ripoti';

export type TutorialVisualKeyType =
  | 'getting-started'
  | 'dashboard'
  | 'products'
  | 'barcode-scanner'
  | 'sales'
  | 'receipts'
  | 'whatsapp'
  | 'customers'
  | 'debts'
  | 'expenses'
  | 'suppliers'
  | 'reports'
  | 'subscription'
  | 'halopesa-payments'
  | 'phone-auth'
  | 'language-picker'
  | 'whatsapp-support'
  | 'ai'
  | 'settings';

export type TutorialTargetSectionType =
  | 'dashboard'
  | 'products'
  | 'sales'
  | 'expenses'
  | 'customers'
  | 'debts'
  | 'suppliers'
  | 'reports'
  | 'ai'
  | 'subscription'
  | 'settings';

export interface TutorialStepItem {
  title: string;
  instruction: string;
  highlightLabel: string;
}

export interface TutorialAnnotationPinItem {
  number: number;
  xPercent: number;
  yPercent: number;
  label: string;
}

export interface TutorialImageRecord {
  id: number;
  tutorialId: number;
  stepIndex: number | null;
  caption: string;
  annotations: TutorialAnnotationPinItem[];
  mimeType: string;
  imageDataUrl: string;
  sortOrder: number;
  updatedAt: string;
}

export interface TutorialProgressRecord {
  completedSteps: number[];
  lastStepIndex: number;
  isCompleted: boolean;
  updatedAt: string | null;
}

export interface TutorialItem {
  id: number;
  slug: string;
  sortOrder: number;
  title: string;
  featureTag: string;
  shortDescription: string;
  category: TutorialCategoryKey;
  visualKey: TutorialVisualKeyType;
  targetSection: TutorialTargetSectionType;
  targetLabel: string;
  estimatedMinutes: number;
  meaning: string;
  importance: string;
  steps: TutorialStepItem[];
  exampleScenario: string;
  exampleOutcome: string;
  tips: string[];
  mistakes: string[];
  isPublished: boolean;
  isFeatured: boolean;
  images: TutorialImageRecord[];
  progress: TutorialProgressRecord;
  updatedAt: string;
}

export interface TutorialUpsertPayload {
  slug?: string;
  title: string;
  featureTag: string;
  shortDescription: string;
  category: TutorialCategoryKey;
  visualKey: TutorialVisualKeyType;
  targetSection: TutorialTargetSectionType;
  targetLabel: string;
  estimatedMinutes: number;
  meaning: string;
  importance: string;
  steps: TutorialStepItem[];
  exampleScenario: string;
  exampleOutcome: string;
  tips: string[];
  mistakes: string[];
  isPublished: boolean;
  isFeatured: boolean;
}

export interface TutorialsPayload {
  tutorials: TutorialItem[];
  summary: {
    total: number;
    publishedCount: number;
    completedCount: number;
  };
}

import { authFetch } from './firebase';
import type { PlanCode } from '../shared/plans';

export interface AdminOverviewPayload {
  overview: {
    totalBusinesses: number;
    totalUsers: number;
    activeSubscriptions: number;
    activePaidSubscriptions: number;
    freePlanBusinesses: number;
    pendingUpgradeRequests: number;
    totalVerifiedRevenueTzs: number;
    planBreakdown: { plan: string; code: PlanCode; count: number }[];
    registrationTrend: { label: string; users: number; businesses: number }[];
    pendingRequests: {
      businessId: number;
      businessName: string;
      ownerEmail: string;
      ownerName: string;
      currentPlan: string;
      pendingUpgradePlan: string | null;
      pendingRequestedAt: string | null;
    }[];
    recentPayments: AdminPaymentRecord[];
  };
  admin: {
    email: string;
    uid: string;
    name: string;
    projectId: string;
  };
}

export interface AdminBusinessRow {
  id: number;
  name: string;
  category: string;
  phone: string;
  location: string;
  currency: string;
  createdAt: string;
  ownerId: number;
  ownerName: string;
  ownerEmail: string;
  subscriptionId: number | null;
  planCode: PlanCode;
  subscriptionStatus: string;
  priceTzs: number;
  productLimit: number | null;
  userLimit: number | null;
  productCount: number;
  pendingUpgradePlan: PlanCode | null;
  pendingRequestedAt: string | null;
  expiresAt: string | null;
  startedAt: string | null;
}

export interface AdminUserRow {
  id: number;
  uid: string;
  email: string;
  fullName: string;
  preferredLanguage?: string;
  isPlatformAdmin?: boolean;
  createdAt: string;
  businessId: number | null;
  businessName: string | null;
  businessCategory: string | null;
  businessPhone: string | null;
  businessLocation: string | null;
  planCode: PlanCode | null;
  subscriptionStatus: string | null;
}

export interface AdminPlatformMetrics {
  totalProducts: number;
  totalSalesCount: number;
  totalSalesVolumeTzs: number;
  totalCustomers: number;
  openDebtsCount: number;
  totalOutstandingDebtTzs: number;
  totalExpensesCount: number;
  totalExpensesTzs: number;
  totalSuppliers: number;
  totalTutorials: number;
  publishedTutorials: number;
  hiddenTutorials: number;
  tutorialImagesCount: number;
  completedTutorialLessons: number;
}

export interface AdminBusinessDetailPayload {
  business: AdminBusinessRow & { ownerLanguage?: string };
  metrics: {
    productCount: number;
    salesCount: number;
    salesVolumeTzs: number;
    customerCount: number;
    openDebtsCount: number;
    outstandingDebtTzs: number;
    expenseCount: number;
    expensesTzs: number;
    supplierCount: number;
  };
  payments: AdminPaymentRecord[];
}

export interface AdminSettingsPayload {
  adminEmail: string;
  adminConfigured: boolean;
  firebaseProjectId: string;
  databaseConnected: boolean;
  introAudio: {
    available: boolean;
    sizeBytes: number;
    url: string;
  };
  platformMetrics: AdminPlatformMetrics;
  plans: {
    code: PlanCode;
    name: string;
    priceTzs: number;
    productLimit: number | null;
    userLimit: number;
  }[];
}

export interface AdminBroadcastRecord {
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

export interface AdminPaymentRecord {
  id: number;
  businessId?: number;
  businessName: string;
  ownerEmail?: string;
  planCode: string;
  amountTzs: number;
  paymentMethod: string;
  paymentReference: string;
  durationMonths?: number;
  status: string;
  verifiedByEmail: string;
  notes?: string;
  verifiedAt: string;
}

async function adminRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await authFetch(path, init);
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const err = new Error(
      typeof data?.error === 'string'
        ? data.error
        : `Admin request failed (${response.status}).`,
    ) as Error & { status?: number; code?: string };
    err.status = response.status;
    err.code = typeof data?.code === 'string' ? data.code : undefined;
    throw err;
  }
  return data as T;
}

export const adminApi = {
  getOverview: () => adminRequest<AdminOverviewPayload>('/api/admin/overview'),
  getBusinesses: (search = '', plan = 'all') => {
    const params = new URLSearchParams();
    if (search.trim()) params.set('search', search.trim());
    if (plan && plan !== 'all') params.set('plan', plan);
    const qs = params.toString();
    return adminRequest<{ businesses: AdminBusinessRow[] }>(
      `/api/admin/businesses${qs ? `?${qs}` : ''}`,
    );
  },
  getUsers: (search = '') => {
    const params = new URLSearchParams();
    if (search.trim()) params.set('search', search.trim());
    const qs = params.toString();
    return adminRequest<{ users: AdminUserRow[] }>(
      `/api/admin/users${qs ? `?${qs}` : ''}`,
    );
  },
  getSubscriptions: () =>
    adminRequest<{ subscriptions: AdminBusinessRow[]; payments: AdminPaymentRecord[] }>(
      '/api/admin/subscriptions',
    ),
  approveUpgrade: (
    businessId: number,
    payload: {
      paymentConfirmed: true;
      paymentMethod: string;
      paymentReference: string;
      durationMonths: number;
      notes: string;
    },
  ) =>
    adminRequest<{ message: string }>(`/api/admin/subscriptions/${businessId}/approve`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  rejectUpgrade: (businessId: number, reason: string) =>
    adminRequest<{ message: string }>(`/api/admin/subscriptions/${businessId}/reject`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }),
  getBusinessDetail: (businessId: number) =>
    adminRequest<AdminBusinessDetailPayload>(`/api/admin/businesses/${businessId}`),
  getReports: () =>
    adminRequest<{
      overview: AdminOverviewPayload['overview'];
      platformMetrics: AdminPlatformMetrics;
      businesses: AdminBusinessRow[];
      users: AdminUserRow[];
      payments: AdminPaymentRecord[];
    }>('/api/admin/reports'),
  getSettings: () => adminRequest<AdminSettingsPayload>('/api/admin/settings'),
  getBroadcasts: () =>
    adminRequest<{ broadcasts: AdminBroadcastRecord[] }>('/api/admin/broadcasts'),
  sendBroadcast: (payload: {
    title: string;
    message: string;
    severity: 'danger' | 'warning' | 'info' | 'success';
    targetMode: 'all' | 'plan' | 'business';
    targetPlan?: PlanCode;
    targetBusinessId?: number;
  }) =>
    adminRequest<{
      broadcastId: string;
      recipientCount: number;
      broadcasts: AdminBroadcastRecord[];
      message: string;
    }>('/api/admin/broadcasts', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  deleteBroadcast: (broadcastId: string) =>
    adminRequest<{
      removedCount: number;
      broadcasts: AdminBroadcastRecord[];
      message: string;
    }>(`/api/admin/broadcasts/${broadcastId}`, {
      method: 'DELETE',
    }),
};

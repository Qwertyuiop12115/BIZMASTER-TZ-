import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  Ban,
  BarChart3,
  Building2,
  CheckCircle2,
  CreditCard,
  Download,
  Eye,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
  Pencil,
  RefreshCw,
  Search,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  UserCheck,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  adminApi,
  type AdminAuthUserRow,
  type AdminBroadcastRecord,
  type AdminBusinessDetailPayload,
  type AdminBusinessRow,
  type AdminOverviewPayload,
  type AdminPaymentRecord,
  type AdminPlatformMetrics,
  type AdminSettingsPayload,
  type AdminUserRow,
} from '../lib/adminApi';
import { useI18n } from '../lib/i18nContext';
import {
  BUSINESS_CATEGORIES,
  formatTZS,
  PAYMENT_METHODS,
  PLAN_BY_CODE,
  SUBSCRIPTION_PLANS,
  type PlanCode,
} from '../shared/plans';
import { LanguageSelector } from './LanguageSelector';
import { BizmasterLogo } from './Logo';
import { TutorialsView } from './TutorialsView';
import { AdminBroadcastView } from './AdminBroadcastView';
import { WhatsAppIcon } from './WhatsAppIcon';
import type { NavSection } from './AppShell';
import { AlertBanner, inputClass, labelClass, Modal, TableSkeleton } from './UiPrimitives';

function toWhatsAppDigits(rawPhone: string | null | undefined): string {
  const digits = String(rawPhone ?? '').replace(/\D+/g, '');
  if (!digits) return '';
  if (digits.startsWith('255') && digits.length >= 11) return digits;
  if (digits.startsWith('0') && digits.length >= 9) return `255${digits.slice(1)}`;
  if (digits.length === 9) return `255${digits}`;
  return digits;
}

type AdminTab =
  | 'overview'
  | 'businesses'
  | 'users'
  | 'subscriptions'
  | 'reports'
  | 'announcements'
  | 'tutorials'
  | 'settings';

const ADMIN_NAV_ITEMS: { id: AdminTab; icon: typeof LayoutDashboard }[] = [
  { id: 'overview', icon: LayoutDashboard },
  { id: 'businesses', icon: Building2 },
  { id: 'users', icon: Users },
  { id: 'subscriptions', icon: CreditCard },
  { id: 'reports', icon: BarChart3 },
  { id: 'announcements', icon: Megaphone },
  { id: 'tutorials', icon: GraduationCap },
  { id: 'settings', icon: Settings },
];

function escapeCsvCell(value: unknown): string {
  const str = String(value ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function downloadCsv(filename: string, rows: unknown[][]) {
  const content = rows.map((row) => row.map(escapeCsvCell).join(',')).join('\r\n');
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

interface AdminDashboardProps {
  onBackToApp: (targetSection?: NavSection) => void;
  onLogout: () => void;
  hasBusiness: boolean;
}

export function AdminDashboard({
  onBackToApp,
  onLogout,
  hasBusiness,
}: AdminDashboardProps) {
  const {
    language,
    t,
    tr,
    formatDate,
    formatPlanName,
    formatPlanShortName,
    formatPaymentMethod,
    formatBusinessCategory,
    formatSubStatus,
    formatAuditStatus,
    formatServerMessage,
  } = useI18n();

  const [tab, setTab] = useState<AdminTab>('overview');
  const [drawerOpen, setDrawerOpen] = useState(false);

  const [overviewData, setOverviewData] = useState<AdminOverviewPayload | null>(null);
  const [businesses, setBusinesses] = useState<AdminBusinessRow[]>([]);
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [subscriptions, setSubscriptions] = useState<AdminBusinessRow[]>([]);
  const [payments, setPayments] = useState<AdminPaymentRecord[]>([]);
  const [platformMetrics, setPlatformMetrics] = useState<AdminPlatformMetrics | null>(null);
  const [settingsData, setSettingsData] = useState<AdminSettingsPayload | null>(null);
  const [broadcasts, setBroadcasts] = useState<AdminBroadcastRecord[]>([]);

  const [loading, setLoading] = useState(true);
  const [accessDenied, setAccessDenied] = useState<string | null>(null);
  const [accessDeniedCode, setAccessDeniedCode] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [bizSearch, setBizSearch] = useState('');
  const [bizPlanFilter, setBizPlanFilter] = useState('all');
  const [userSearch, setUserSearch] = useState('');
  const [subPlanFilter, setSubPlanFilter] = useState('all');

  // Business detail modal state
  const [detailTargetId, setDetailTargetId] = useState<number | null>(null);
  const [detailData, setDetailData] = useState<AdminBusinessDetailPayload | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);

  // Approve modal state
  const [approveTarget, setApproveTarget] = useState<AdminBusinessRow | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<string>(PAYMENT_METHODS[1]); // M-Pesa
  const [paymentRef, setPaymentRef] = useState('');
  const [durationMonths, setDurationMonths] = useState(1);
  const [approveNotes, setApproveNotes] = useState('');
  const [paymentConfirmed, setPaymentConfirmed] = useState(false);
  const [approving, setApproving] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  // Reject modal state
  const [rejectTarget, setRejectTarget] = useState<AdminBusinessRow | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [rejecting, setRejecting] = useState(false);

  // Individual payment verify / reject modal state (HaloPesa & pending rows)
  const [verifyPaymentTarget, setVerifyPaymentTarget] = useState<AdminPaymentRecord | null>(null);
  const [verifyPaymentNotes, setVerifyPaymentNotes] = useState('');
  const [verifyPaymentConfirmed, setVerifyPaymentConfirmed] = useState(false);
  const [verifyingPayment, setVerifyingPayment] = useState(false);

  const [rejectPaymentTarget, setRejectPaymentTarget] = useState<AdminPaymentRecord | null>(null);
  const [rejectPaymentReason, setRejectPaymentReason] = useState('');
  const [rejectingPayment, setRejectingPayment] = useState(false);

  // Firebase Auth users state
  const [userSubTab, setUserSubTab] = useState<'db' | 'auth'>('db');
  const [authUsers, setAuthUsers] = useState<AdminAuthUserRow[]>([]);
  const [authUsersError, setAuthUsersError] = useState<string | null>(null);
  const [syncingAuthUsers, setSyncingAuthUsers] = useState(false);
  const [togglingAuthUid, setTogglingAuthUid] = useState<string | null>(null);

  // Edit business modal state
  const [editBizTarget, setEditBizTarget] = useState<AdminBusinessRow | null>(null);
  const [editBizForm, setEditBizForm] = useState({
    name: '',
    category: BUSINESS_CATEGORIES[0] as string,
    phone: '',
    location: '',
  });
  const [savingBiz, setSavingBiz] = useState(false);

  // Manage subscription modal state
  const [manageSubTarget, setManageSubTarget] = useState<AdminBusinessRow | null>(null);
  const [manageSubForm, setManageSubForm] = useState<{
    planCode: PlanCode;
    status: 'active' | 'suspended' | 'expired';
    durationMonths: number;
    clearPending: boolean;
    notes: string;
  }>({
    planCode: 'free',
    status: 'active',
    durationMonths: 1,
    clearPending: true,
    notes: '',
  });
  const [savingSub, setSavingSub] = useState(false);

  // Delete business modal state
  const [deleteBizTarget, setDeleteBizTarget] = useState<AdminBusinessRow | null>(null);
  const [deletingBiz, setDeletingBiz] = useState(false);

  // Edit user modal state
  const [editUserTarget, setEditUserTarget] = useState<AdminUserRow | null>(null);
  const [editUserForm, setEditUserForm] = useState<{
    fullName: string;
    phone: string;
    preferredLanguage: 'sw' | 'en';
  }>({
    fullName: '',
    phone: '',
    preferredLanguage: 'sw',
  });
  const [savingUser, setSavingUser] = useState(false);

  // Delete user modal state
  const [deleteUserTarget, setDeleteUserTarget] = useState<AdminUserRow | null>(null);
  const [deletingUser, setDeletingUser] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    setAccessDenied(null);
    setAccessDeniedCode(null);
    try {
      const [ov, bizRes, userRes, subRes, repRes, setRes, bcRes, authRes] = await Promise.all([
        adminApi.getOverview(),
        adminApi.getBusinesses(),
        adminApi.getUsers(),
        adminApi.getSubscriptions(),
        adminApi.getReports(),
        adminApi.getSettings(),
        adminApi.getBroadcasts(),
        adminApi.getAuthUsers().catch((authErr: unknown) => {
          setAuthUsersError(
            authErr instanceof Error ? authErr.message : 'Unable to load Firebase Auth accounts.',
          );
          return null;
        }),
      ]);
      setOverviewData(ov);
      setBusinesses(bizRes.businesses);
      setUsers(userRes.users);
      setSubscriptions(subRes.subscriptions);
      setPayments(subRes.payments);
      setPlatformMetrics(repRes.platformMetrics);
      setSettingsData(setRes);
      setBroadcasts(bcRes.broadcasts);
      if (authRes) {
        setAuthUsers(authRes.authUsers);
        setAuthUsersError(null);
      }
    } catch (err) {
      const typedErr = err as { status?: number; code?: string };
      const status = typedErr?.status;
      if (status === 403 || status === 401) {
        setAccessDeniedCode(typedErr?.code ?? null);
        setAccessDenied(
          err instanceof Error
            ? formatServerMessage(err.message)
            : t.admin.accessDeniedDefault,
        );
      } else {
        setError(
          err instanceof Error ? formatServerMessage(err.message) : t.admin.errLoadConsole,
        );
      }
    } finally {
      setLoading(false);
    }
  }, [formatServerMessage, t.admin.accessDeniedDefault, t.admin.errLoadConsole]);

  const openBusinessDetail = async (businessId: number) => {
    setDetailTargetId(businessId);
    setDetailData(null);
    setDetailError(null);
    setDetailLoading(true);
    try {
      const detail = await adminApi.getBusinessDetail(businessId);
      setDetailData(detail);
    } catch (err) {
      setDetailError(
        err instanceof Error ? formatServerMessage(err.message) : t.admin.errLoadConsole,
      );
    } finally {
      setDetailLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const filteredBusinesses = useMemo(() => {
    const q = bizSearch.trim().toLowerCase();
    return businesses.filter((b) => {
      if (bizPlanFilter === 'pending' && !b.pendingUpgradePlan) return false;
      if (bizPlanFilter !== 'all' && bizPlanFilter !== 'pending' && b.planCode !== bizPlanFilter) {
        return false;
      }
      if (!q) return true;
      return (
        b.name.toLowerCase().includes(q) ||
        b.ownerName.toLowerCase().includes(q) ||
        b.ownerEmail.toLowerCase().includes(q) ||
        b.phone.toLowerCase().includes(q) ||
        b.location.toLowerCase().includes(q)
      );
    });
  }, [businesses, bizSearch, bizPlanFilter]);

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) =>
        u.email.toLowerCase().includes(q) ||
        u.fullName.toLowerCase().includes(q) ||
        (u.phone ?? '').toLowerCase().includes(q) ||
        (u.businessName ?? '').toLowerCase().includes(q),
    );
  }, [users, userSearch]);

  const filteredAuthUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return authUsers;
    return authUsers.filter(
      (u) =>
        u.email.toLowerCase().includes(q) ||
        u.displayName.toLowerCase().includes(q) ||
        u.phoneNumber.toLowerCase().includes(q) ||
        u.uid.toLowerCase().includes(q),
    );
  }, [authUsers, userSearch]);

  const pendingPayments = useMemo(
    () => payments.filter((p) => p.status === 'pending'),
    [payments],
  );

  const pendingUpgrades = useMemo(
    () => subscriptions.filter((s) => s.pendingUpgradePlan !== null),
    [subscriptions],
  );

  const pendingUpgradesWithoutPayment = useMemo(() => {
    const bizIdsWithPendingPay = new Set(
      pendingPayments.map((p) => p.businessId).filter((id): id is number => typeof id === 'number'),
    );
    return pendingUpgrades.filter((s) => !bizIdsWithPendingPay.has(s.id));
  }, [pendingPayments, pendingUpgrades]);

  const totalPendingReviewCount = pendingPayments.length + pendingUpgradesWithoutPayment.length;

  const filteredSubscriptions = useMemo(() => {
    if (subPlanFilter === 'pending') return pendingUpgrades;
    if (subPlanFilter === 'all') return subscriptions;
    return subscriptions.filter((s) => s.planCode === subPlanFilter);
  }, [subscriptions, pendingUpgrades, subPlanFilter]);

  const localizedPlanBreakdown = useMemo(() => {
    if (!overviewData) return [];
    return overviewData.overview.planBreakdown.map((item) => {
      const code = String(item.plan).toLowerCase();
      return {
        ...item,
        label: formatPlanShortName(code),
      };
    });
  }, [overviewData, formatPlanShortName]);

  const openApprove = (row: AdminBusinessRow) => {
    setApproveTarget(row);
    setPaymentMethod(PAYMENT_METHODS[1]);
    setPaymentRef('');
    setDurationMonths(1);
    setApproveNotes('');
    setPaymentConfirmed(false);
    setModalError(null);
  };

  const handleApproveSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!approveTarget) return;
    setModalError(null);
    if (!paymentConfirmed) {
      setModalError(t.admin.errConfirmPayment);
      return;
    }
    if (paymentRef.trim().length < 4) {
      setModalError(t.admin.errRefLength);
      return;
    }
    setApproving(true);
    try {
      const res = await adminApi.approveUpgrade(approveTarget.id, {
        paymentConfirmed: true,
        paymentMethod,
        paymentReference: paymentRef.trim(),
        durationMonths,
        notes: approveNotes.trim(),
      });
      setApproveTarget(null);
      setFeedback({ type: 'success', text: formatServerMessage(res.message) });
      await loadAll();
    } catch (err) {
      setModalError(
        err instanceof Error ? formatServerMessage(err.message) : t.admin.errApprove,
      );
    } finally {
      setApproving(false);
    }
  };

  const handleRejectSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!rejectTarget) return;
    setModalError(null);
    setRejecting(true);
    try {
      const res = await adminApi.rejectUpgrade(rejectTarget.id, rejectReason.trim());
      setRejectTarget(null);
      setRejectReason('');
      setFeedback({ type: 'success', text: formatServerMessage(res.message) });
      await loadAll();
    } catch (err) {
      setModalError(
        err instanceof Error ? formatServerMessage(err.message) : t.admin.errReject,
      );
    } finally {
      setRejecting(false);
    }
  };

  const openVerifyPayment = (payment: AdminPaymentRecord) => {
    setVerifyPaymentTarget(payment);
    setVerifyPaymentNotes('');
    setVerifyPaymentConfirmed(false);
    setModalError(null);
  };

  const openRejectPayment = (payment: AdminPaymentRecord) => {
    setRejectPaymentTarget(payment);
    setRejectPaymentReason('');
    setModalError(null);
  };

  const handleVerifyPaymentSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!verifyPaymentTarget) return;
    setModalError(null);
    if (!verifyPaymentConfirmed) {
      setModalError(
        language === 'sw'
          ? 'Tafadhali thibitisha kwanza kuwa pesa imeingia kwenye akaunti yako ya malipo.'
          : 'Please confirm first that the payment has been received in your account.',
      );
      return;
    }
    setVerifyingPayment(true);
    try {
      const res = await adminApi.verifyPayment(verifyPaymentTarget.id, verifyPaymentNotes.trim());
      setVerifyPaymentTarget(null);
      setDetailTargetId(null);
      setFeedback({ type: 'success', text: formatServerMessage(res.message) });
      await loadAll();
    } catch (err) {
      setModalError(
        err instanceof Error ? formatServerMessage(err.message) : t.admin.errApprove,
      );
    } finally {
      setVerifyingPayment(false);
    }
  };

  const handleRejectPaymentSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!rejectPaymentTarget) return;
    setModalError(null);
    setRejectingPayment(true);
    try {
      const res = await adminApi.rejectPayment(rejectPaymentTarget.id, rejectPaymentReason.trim());
      setRejectPaymentTarget(null);
      setDetailTargetId(null);
      setRejectPaymentReason('');
      setFeedback({ type: 'success', text: formatServerMessage(res.message) });
      await loadAll();
    } catch (err) {
      setModalError(
        err instanceof Error ? formatServerMessage(err.message) : t.admin.errReject,
      );
    } finally {
      setRejectingPayment(false);
    }
  };

  const openEditBiz = (row: AdminBusinessRow) => {
    setEditBizTarget(row);
    setEditBizForm({
      name: row.name,
      category: row.category || BUSINESS_CATEGORIES[0],
      phone: row.phone || '',
      location: row.location || '',
    });
    setModalError(null);
  };

  const handleEditBizSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editBizTarget) return;
    setModalError(null);
    setSavingBiz(true);
    try {
      const res = await adminApi.updateBusiness(editBizTarget.id, editBizForm);
      setEditBizTarget(null);
      setDetailTargetId(null);
      setFeedback({ type: 'success', text: formatServerMessage(res.message) });
      await loadAll();
    } catch (err) {
      setModalError(err instanceof Error ? formatServerMessage(err.message) : t.admin.errLoadConsole);
    } finally {
      setSavingBiz(false);
    }
  };

  const openManageSub = (row: AdminBusinessRow) => {
    setManageSubTarget(row);
    setManageSubForm({
      planCode: (row.pendingUpgradePlan || row.planCode || 'free') as PlanCode,
      status:
        row.subscriptionStatus === 'suspended' || row.subscriptionStatus === 'expired'
          ? row.subscriptionStatus
          : 'active',
      durationMonths: row.planCode === 'free' && !row.pendingUpgradePlan ? 0 : 1,
      clearPending: Boolean(row.pendingUpgradePlan),
      notes: '',
    });
    setModalError(null);
  };

  const handleManageSubSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!manageSubTarget) return;
    setModalError(null);
    setSavingSub(true);
    try {
      const res = await adminApi.updateBusinessSubscription(manageSubTarget.id, {
        planCode: manageSubForm.planCode,
        status: manageSubForm.status,
        durationMonths: manageSubForm.planCode === 'free' ? 0 : manageSubForm.durationMonths,
        clearPending: manageSubForm.clearPending,
        notes: manageSubForm.notes.trim(),
      });
      setManageSubTarget(null);
      setDetailTargetId(null);
      setFeedback({ type: 'success', text: formatServerMessage(res.message) });
      await loadAll();
    } catch (err) {
      setModalError(err instanceof Error ? formatServerMessage(err.message) : t.admin.errApprove);
    } finally {
      setSavingSub(false);
    }
  };

  const handleDeleteBizConfirm = async () => {
    if (!deleteBizTarget) return;
    setModalError(null);
    setDeletingBiz(true);
    try {
      const res = await adminApi.deleteBusiness(deleteBizTarget.id);
      setDeleteBizTarget(null);
      setDetailTargetId(null);
      setFeedback({ type: 'success', text: formatServerMessage(res.message) });
      await loadAll();
    } catch (err) {
      setModalError(err instanceof Error ? formatServerMessage(err.message) : t.admin.errLoadConsole);
    } finally {
      setDeletingBiz(false);
    }
  };

  const openEditUser = (u: AdminUserRow) => {
    setEditUserTarget(u);
    setEditUserForm({
      fullName: u.fullName || '',
      phone: u.phone || '',
      preferredLanguage: u.preferredLanguage === 'en' ? 'en' : 'sw',
    });
    setModalError(null);
  };

  const handleEditUserSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editUserTarget) return;
    setModalError(null);
    setSavingUser(true);
    try {
      const res = await adminApi.updateUser(editUserTarget.id, editUserForm);
      setEditUserTarget(null);
      setFeedback({ type: 'success', text: formatServerMessage(res.message) });
      await loadAll();
    } catch (err) {
      setModalError(err instanceof Error ? formatServerMessage(err.message) : t.admin.errLoadConsole);
    } finally {
      setSavingUser(false);
    }
  };

  const handleDeleteUserConfirm = async () => {
    if (!deleteUserTarget) return;
    setModalError(null);
    setDeletingUser(true);
    try {
      const res = await adminApi.deleteUser(deleteUserTarget.id);
      setDeleteUserTarget(null);
      setFeedback({ type: 'success', text: formatServerMessage(res.message) });
      await loadAll();
    } catch (err) {
      setModalError(err instanceof Error ? formatServerMessage(err.message) : t.admin.errLoadConsole);
    } finally {
      setDeletingUser(false);
    }
  };

  const handleSyncAuthUsers = async () => {
    setSyncingAuthUsers(true);
    setError(null);
    try {
      const res = await adminApi.syncAuthUsers();
      setFeedback({ type: 'success', text: formatServerMessage(res.message) });
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? formatServerMessage(err.message) : t.admin.errLoadConsole);
    } finally {
      setSyncingAuthUsers(false);
    }
  };

  const handleToggleAuthUserDisabled = async (u: AdminAuthUserRow) => {
    setTogglingAuthUid(u.uid);
    setError(null);
    try {
      const res = await adminApi.setAuthUserDisabled(u.uid, !u.disabled);
      setFeedback({ type: 'success', text: formatServerMessage(res.message) });
      setAuthUsers((prev) =>
        prev.map((item) => (item.uid === u.uid ? { ...item, disabled: res.disabled } : item)),
      );
    } catch (err) {
      setError(err instanceof Error ? formatServerMessage(err.message) : t.admin.errLoadConsole);
    } finally {
      setTogglingAuthUid(null);
    }
  };

  const exportBusinessesCsv = () => {
    downloadCsv('bizmaster-tz-admin-businesses.csv', [
      t.admin.csvBusinessesHeaders,
      ...businesses.map((b) => [
        b.id,
        b.name,
        formatBusinessCategory(b.category),
        b.ownerName,
        b.ownerEmail,
        b.phone,
        b.location,
        formatPlanName(b.planCode),
        formatSubStatus(b.subscriptionStatus),
        b.productCount,
        formatDate(b.expiresAt),
        formatDate(b.createdAt),
      ]),
    ]);
  };

  const exportUsersCsv = () => {
    downloadCsv('bizmaster-tz-admin-users.csv', [
      t.admin.csvUsersHeaders,
      ...users.map((u) => [
        u.id,
        u.fullName,
        u.email,
        u.businessName ?? t.admin.csvUsersNoBiz,
        u.planCode ? formatPlanName(u.planCode) : t.common.noData,
        formatDate(u.createdAt),
      ]),
    ]);
  };

  const exportSubscriptionsCsv = () => {
    downloadCsv('bizmaster-tz-admin-payments.csv', [
      t.admin.csvPaymentsHeaders,
      ...payments.map((p) => [
        p.id,
        p.businessName,
        p.ownerEmail ?? '',
        formatPlanName(p.planCode),
        p.amountTzs,
        p.durationMonths ?? '',
        formatPaymentMethod(p.paymentMethod),
        p.paymentReference,
        formatAuditStatus(p.status),
        p.verifiedByEmail,
        formatDate(p.verifiedAt),
        p.notes ?? '',
      ]),
    ]);
  };

  const formatDurationOption = (months: number) =>
    months === 1 ? t.common.monthSingular : tr(t.common.monthsPlural, { count: months });

  if (accessDenied) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#061325] px-4 py-10">
        <div className="w-full max-w-md rounded-xl border border-white/10 bg-[#0B1F3A] p-8 text-white">
          <div className="flex items-center justify-between gap-3">
            <BizmasterLogo variant="light" />
            <LanguageSelector variant="dark" compact />
          </div>
          <div className="mt-6 flex items-center gap-2.5 text-red-300">
            <XCircle className="h-5 w-5 shrink-0" />
            <h1 className="font-display text-xl font-bold">{t.admin.accessDeniedTitle}</h1>
          </div>
          <p className="mt-3 text-sm leading-relaxed text-slate-300">
            {formatServerMessage(accessDenied)}
          </p>
          {accessDeniedCode === 'ADMIN_NOT_CONFIGURED' ? (
            <p className="mt-3 rounded-lg border border-amber-400/30 bg-amber-500/10 p-3 text-xs leading-relaxed text-amber-100">
              {t.admin.accessDeniedHintPrefix}{' '}
              <code className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-white">
                ADMIN_EMAIL
              </code>{' '}
              {t.admin.accessDeniedHintSuffix}
            </p>
          ) : (
            <p className="mt-3 text-xs leading-relaxed text-slate-400">
              {t.admin.accessDeniedDefault}
            </p>
          )}
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onBackToApp()}
              className="flex-1 rounded-lg bg-[#059669] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#047857] whitespace-nowrap"
            >
              {hasBusiness ? t.admin.goToDashboard : t.admin.backToHome}
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="rounded-lg border border-white/20 px-4 py-2.5 text-sm font-medium text-white hover:bg-white/10 whitespace-nowrap"
            >
              {t.common.logout}
            </button>
          </div>
        </div>
      </div>
    );
  }

  const activeLabel = t.admin.tabs[tab];

  const SidebarBody = (
    <div className="flex h-full flex-col bg-[#061325] text-slate-200">
      <div className="flex h-16 items-center justify-between border-b border-white/10 px-5">
        <BizmasterLogo variant="light" />
        <button
          type="button"
          onClick={() => setDrawerOpen(false)}
          className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 lg:hidden"
          aria-label={t.admin.closeAdminSidebar}
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="border-b border-white/10 px-5 py-4">
        <div className="flex items-center gap-2 text-xs font-medium text-emerald-400">
          <ShieldCheck className="h-4 w-4 shrink-0" />
          <span>{t.admin.platformAdmin}</span>
        </div>
        <p className="mt-1 truncate text-xs text-slate-400">
          {overviewData?.admin.email || t.admin.verifyingAdmin}
        </p>
      </div>

      <nav aria-label={t.admin.adminNavAria} className="flex-1 overflow-y-auto px-3 py-4">
        <ul className="space-y-1">
          {ADMIN_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => {
                    setTab(item.id);
                    setDrawerOpen(false);
                  }}
                  className={`flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[#047857] text-white'
                      : 'text-slate-300 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <Icon className="h-4 w-4 shrink-0" />
                    {t.admin.tabs[item.id]}
                  </span>
                  {item.id === 'subscriptions' && totalPendingReviewCount > 0 && (
                    <span className="rounded bg-amber-400/20 px-1.5 py-0.5 font-mono text-xs font-bold tabular-nums text-amber-300">
                      {totalPendingReviewCount}
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="space-y-1 border-t border-white/10 p-3">
        {hasBusiness && (
          <button
            type="button"
            onClick={() => onBackToApp()}
            className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-slate-300 transition-colors hover:bg-white/10 hover:text-white whitespace-nowrap"
          >
            <ArrowLeft className="h-4 w-4 shrink-0" />
            <span>{t.admin.businessApp}</span>
          </button>
        )}
        <button
          type="button"
          onClick={onLogout}
          className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-slate-300 transition-colors hover:bg-white/10 hover:text-white whitespace-nowrap"
        >
          <LogOut className="h-4 w-4 shrink-0" />
          <span>{t.common.logout}</span>
        </button>
      </div>
    </div>
  );

  const approvePlanPrice = approveTarget?.pendingUpgradePlan
    ? PLAN_BY_CODE[approveTarget.pendingUpgradePlan as PlanCode]?.priceTzs ?? 0
    : 0;

  return (
    <div className="min-h-screen bg-[#0B1F3A]/[0.03] lg:flex">
      <aside className="hidden w-64 shrink-0 lg:sticky lg:top-0 lg:block lg:h-screen">
        {SidebarBody}
      </aside>

      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden" role="dialog" aria-modal="true">
          <div
            className="fixed inset-0 bg-[#061325]/60"
            onClick={() => setDrawerOpen(false)}
          />
          <aside className="relative z-10 w-64 max-w-[80vw] shrink-0">{SidebarBody}</aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 text-[#0B1F3A] lg:hidden shrink-0"
              aria-label={t.admin.openAdminMenu}
            >
              <Menu className="h-5 w-5" />
            </button>
            <p className="truncate text-sm text-slate-500">
              <span className="hidden sm:inline">{t.admin.consoleTitle} / </span>
              <span className="font-semibold text-[#0B1F3A]">{activeLabel}</span>
            </p>
          </div>
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <LanguageSelector compact />
            <button
              type="button"
              onClick={() => void loadAll()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-[#0B1F3A] hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{t.common.refresh}</span>
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          {feedback && (
            <div className="mb-5">
              <AlertBanner
                type={feedback.type}
                message={feedback.text}
                onDismiss={() => setFeedback(null)}
              />
            </div>
          )}
          {error && (
            <div className="mb-5">
              <AlertBanner type="error" message={error} onDismiss={() => setError(null)} />
            </div>
          )}

          {loading ? (
            <div className="space-y-6">
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {Array.from({ length: 6 }).map((_, i) => (
                  <div
                    key={i}
                    className="h-24 animate-pulse rounded-xl border border-slate-200 bg-white"
                  />
                ))}
              </div>
              <TableSkeleton rows={5} />
            </div>
          ) : (
            <>
              {/* OVERVIEW */}
              {tab === 'overview' && overviewData && (
                <div className="space-y-6">
                  <div>
                    <h1 className="font-display text-2xl font-bold tracking-tight text-[#0B1F3A]">
                      {t.admin.overviewTitle}
                    </h1>
                    <p className="mt-1 text-sm text-slate-600">{t.admin.overviewSubtitle}</p>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                    <div className="rounded-xl border border-slate-200 bg-white p-5">
                      <p className="text-xs font-medium text-slate-500">
                        {t.admin.kpiBusinesses}
                      </p>
                      <p className="mt-2 font-mono text-2xl font-bold text-[#0B1F3A] tabular-nums">
                        {overviewData.overview.totalBusinesses}
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white p-5">
                      <p className="text-xs font-medium text-slate-500">{t.admin.kpiUsers}</p>
                      <p className="mt-2 font-mono text-2xl font-bold text-[#0B1F3A] tabular-nums">
                        {overviewData.overview.totalUsers}
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white p-5">
                      <p className="text-xs font-medium text-slate-500">
                        {t.admin.kpiActiveSubs}
                      </p>
                      <p className="mt-2 font-mono text-2xl font-bold text-[#047857] tabular-nums">
                        {overviewData.overview.activeSubscriptions}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        {tr(t.admin.kpiPaidActive, {
                          count: overviewData.overview.activePaidSubscriptions,
                        })}
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white p-5">
                      <p className="text-xs font-medium text-slate-500">
                        {t.admin.kpiFreePlan}
                      </p>
                      <p className="mt-2 font-mono text-2xl font-bold text-[#0B1F3A] tabular-nums">
                        {overviewData.overview.freePlanBusinesses}
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white p-5">
                      <p className="text-xs font-medium text-slate-500">
                        {language === 'sw' ? 'Maombi & Malipo Yanayosubiri' : t.admin.kpiPendingUpgrades}
                      </p>
                      <p className="mt-2 font-mono text-2xl font-bold text-amber-800 tabular-nums">
                        {totalPendingReviewCount}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        {language === 'sw'
                          ? `Malipo ya kuthibitisha: ${pendingPayments.length}`
                          : `Payments awaiting review: ${pendingPayments.length}`}
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white p-5">
                      <p className="text-xs font-medium text-slate-500">
                        {t.admin.kpiVerifiedRevenue}
                      </p>
                      <p className="mt-2 font-mono text-2xl font-bold text-[#047857] tabular-nums">
                        {formatTZS(overviewData.overview.totalVerifiedRevenueTzs)}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">{t.admin.kpiVerifiedOnly}</p>
                    </div>
                  </div>

                  <div className="grid gap-6 lg:grid-cols-12">
                    <section className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-7">
                      <h2 className="font-display text-base font-semibold text-[#0B1F3A]">
                        {t.admin.registrationsChart}
                      </h2>
                      <div className="mt-4 h-64 w-full">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={overviewData.overview.registrationTrend}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                            <XAxis
                              dataKey="label"
                              tick={{ fontSize: 11, fill: '#64748B' }}
                              tickLine={false}
                            />
                            <YAxis
                              allowDecimals={false}
                              tick={{ fontSize: 11, fill: '#64748B' }}
                              tickLine={false}
                              axisLine={false}
                              width={32}
                            />
                            <Tooltip />
                            <Bar
                              dataKey="users"
                              name={t.admin.chartUsers}
                              fill="#0B1F3A"
                              radius={[4, 4, 0, 0]}
                            />
                            <Bar
                              dataKey="businesses"
                              name={t.admin.chartBusinesses}
                              fill="#047857"
                              radius={[4, 4, 0, 0]}
                            />
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    </section>

                    <section className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-5">
                      <h2 className="font-display text-base font-semibold text-[#0B1F3A]">
                        {t.admin.subscriptionPlansChart}
                      </h2>
                      <div className="mt-4 h-64 w-full">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={localizedPlanBreakdown}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                            <XAxis
                              dataKey="label"
                              tick={{ fontSize: 12, fill: '#334155' }}
                              tickLine={false}
                            />
                            <YAxis
                              allowDecimals={false}
                              tick={{ fontSize: 11, fill: '#64748B' }}
                              tickLine={false}
                              axisLine={false}
                              width={32}
                            />
                            <Tooltip />
                            <Bar
                              dataKey="count"
                              name={t.admin.chartBusinesses}
                              fill="#047857"
                              radius={[4, 4, 0, 0]}
                            />
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    </section>
                  </div>

                  {/* Pending payments & upgrade queue preview */}
                  <section className="rounded-xl border border-slate-200 bg-white">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-4">
                      <div>
                        <h2 className="font-display text-base font-semibold text-[#0B1F3A]">
                          {language === 'sw'
                            ? `Malipo Yanayosubiri Uthibitisho (${pendingPayments.length})`
                            : `Payments Awaiting Verification (${pendingPayments.length})`}
                        </h2>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {language === 'sw'
                            ? 'Kagua kumbukumbu ya SMS (HaloPesa 0616085714) kabla ya kuthibitisha.'
                            : 'Check SMS reference (HaloPesa 0616085714) before verifying.'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setTab('subscriptions')}
                        className="text-xs font-semibold text-[#047857] hover:underline whitespace-nowrap"
                      >
                        {t.admin.manageSubscriptions}
                      </button>
                    </div>

                    {pendingPayments.length === 0 && pendingUpgradesWithoutPayment.length === 0 ? (
                      <p className="px-5 py-8 text-center text-sm text-slate-500">
                        {t.admin.noPendingOverview}
                      </p>
                    ) : (
                      <ul className="divide-y divide-slate-100">
                        {pendingPayments.map((p) => {
                          const waDigits = toWhatsAppDigits(p.mobileNumber);
                          return (
                            <li
                              key={`pay-${p.id}`}
                              className="flex flex-col gap-3 px-5 py-4 text-sm sm:flex-row sm:items-center sm:justify-between"
                            >
                              <div className="min-w-0 space-y-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <p className="font-semibold text-[#0B1F3A]">{p.businessName}</p>
                                  <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-amber-900">
                                    {formatPaymentMethod(p.paymentMethod)}
                                  </span>
                                  <span className="font-mono text-xs font-bold text-[#047857] tabular-nums">
                                    {formatTZS(p.amountTzs)}
                                  </span>
                                </div>
                                <p className="text-xs text-slate-600">
                                  {p.ownerName || p.ownerEmail} · {formatPlanName(p.planCode)} (
                                  {formatDurationOption(p.durationMonths ?? 1)}) ·{' '}
                                  <span className="font-mono font-semibold text-[#0B1F3A]">
                                    SMS: {p.paymentReference || '—'}
                                  </span>
                                </p>
                                <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
                                  <span>{formatDate(p.createdAt || p.verifiedAt)}</span>
                                  {p.mobileNumber && (
                                    <span className="inline-flex items-center gap-1.5 font-mono">
                                      {p.mobileNumber}
                                      {waDigits && (
                                        <a
                                          href={`https://wa.me/${waDigits}`}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className="inline-flex items-center gap-1 rounded bg-[#16A34A]/10 px-1.5 py-0.5 font-sans text-[11px] font-semibold text-[#15803D] hover:bg-[#16A34A]/20"
                                        >
                                          <WhatsAppIcon className="h-3 w-3" />
                                          WhatsApp
                                        </a>
                                      )}
                                    </span>
                                  )}
                                </div>
                              </div>
                              <div className="flex shrink-0 items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => openVerifyPayment(p)}
                                  className="inline-flex items-center gap-1 rounded-lg bg-[#047857] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#065f46]"
                                >
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                  {language === 'sw' ? 'Thibitisha' : 'Verify'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openRejectPayment(p)}
                                  className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-800 hover:bg-red-100"
                                >
                                  <XCircle className="h-3.5 w-3.5" />
                                  {language === 'sw' ? 'Kataa' : 'Reject'}
                                </button>
                              </div>
                            </li>
                          );
                        })}
                        {pendingUpgradesWithoutPayment.map((req) => (
                          <li
                            key={`req-${req.id}`}
                            className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 text-sm"
                          >
                            <div>
                              <p className="font-medium text-[#0B1F3A]">{req.name}</p>
                              <p className="text-xs text-slate-500">
                                {req.ownerName || req.ownerEmail} · {formatPlanName(req.planCode)} →{' '}
                                <span className="font-medium text-[#047857]">
                                  {formatPlanName(req.pendingUpgradePlan)}
                                </span>
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => openApprove(req)}
                              className="text-xs font-semibold text-[#047857] hover:underline"
                            >
                              {t.admin.verifyApproveBtn}
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>
                </div>
              )}

              {/* BUSINESSES */}
              {tab === 'businesses' && (
                <div className="space-y-6">
                  <div>
                    <h1 className="font-display text-2xl font-bold tracking-tight text-[#0B1F3A]">
                      {t.admin.businessesTitle}
                    </h1>
                    <p className="mt-1 text-sm text-slate-600">
                      {tr(t.admin.businessesCount, {
                        shown: filteredBusinesses.length,
                        total: businesses.length,
                      })}
                    </p>
                  </div>

                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="relative max-w-sm flex-1">
                      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        value={bizSearch}
                        onChange={(e) => setBizSearch(e.target.value)}
                        placeholder={t.admin.businessesSearch}
                        className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm focus:border-[#047857] focus:outline-none focus:ring-2 focus:ring-[#047857]/20"
                      />
                    </div>
                    <select
                      value={bizPlanFilter}
                      onChange={(e) => setBizPlanFilter(e.target.value)}
                      aria-label={t.admin.businessesFilterAria}
                      className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#0B1F3A]"
                    >
                      <option value="all">{t.admin.allPlans}</option>
                      <option value="free">{formatPlanShortName('free')}</option>
                      <option value="basic">{formatPlanShortName('basic')}</option>
                      <option value="standard">{formatPlanShortName('standard')}</option>
                      <option value="premium">{formatPlanShortName('premium')}</option>
                      <option value="pending">{t.admin.pendingUpgradeOption}</option>
                    </select>
                  </div>

                  <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
                    <table className="w-full text-left text-sm">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                          <th className="px-5 py-3">{t.admin.colBusiness}</th>
                          <th className="px-5 py-3">{t.admin.colOwner}</th>
                          <th className="px-5 py-3">{t.common.phone}</th>
                          <th className="px-5 py-3">{t.admin.colPlanStatus}</th>
                          <th className="px-5 py-3 text-right">{t.admin.colProducts}</th>
                          <th className="px-5 py-3">{t.admin.colRegistered}</th>
                          <th className="px-5 py-3 text-right">{t.common.actions}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filteredBusinesses.length === 0 ? (
                          <tr>
                            <td colSpan={7} className="px-5 py-10 text-center text-slate-500">
                              {t.admin.noBusinessesMatch}
                            </td>
                          </tr>
                        ) : (
                          filteredBusinesses.map((b) => (
                            <tr key={b.id} className="hover:bg-slate-50/70">
                              <td className="px-5 py-3.5">
                                <p className="font-medium text-[#0B1F3A]">{b.name}</p>
                                <p className="text-xs text-slate-500">
                                  {formatBusinessCategory(b.category)} · {b.location}
                                </p>
                              </td>
                              <td className="px-5 py-3.5">
                                <p className="text-[#0B1F3A]">{b.ownerName || t.common.noData}</p>
                                <p className="text-xs text-slate-500">{b.ownerEmail}</p>
                              </td>
                              <td className="px-5 py-3.5 text-slate-600 whitespace-nowrap">
                                {b.phone}
                              </td>
                              <td className="px-5 py-3.5 text-xs whitespace-nowrap">
                                <span className="font-semibold text-[#0B1F3A]">
                                  {formatPlanName(b.planCode)}
                                </span>{' '}
                                ·{' '}
                                <span className="text-[#047857]">
                                  {formatSubStatus(b.subscriptionStatus)}
                                </span>
                                {b.pendingUpgradePlan && (
                                  <p className="text-amber-800">
                                    {tr(t.admin.pendingPrefix, {
                                      plan: formatPlanName(b.pendingUpgradePlan),
                                    })}
                                  </p>
                                )}
                              </td>
                              <td className="px-5 py-3.5 text-right font-mono tabular-nums">
                                {b.productCount}
                                {b.productLimit !== null ? ` / ${b.productLimit}` : ''}
                              </td>
                              <td className="px-5 py-3.5 text-xs text-slate-500 whitespace-nowrap tabular-nums">
                                {formatDate(b.createdAt)}
                              </td>
                              <td className="px-5 py-3.5 text-right whitespace-nowrap">
                                <div className="inline-flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => void openBusinessDetail(b.id)}
                                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-[#0B1F3A] hover:bg-slate-50"
                                    title={language === 'sw' ? 'Tazama' : 'View'}
                                  >
                                    <Eye className="h-3.5 w-3.5" />
                                    <span className="hidden sm:inline">{language === 'sw' ? 'Tazama' : 'View'}</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => openManageSub(b)}
                                    className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-[#047857] hover:bg-emerald-100"
                                    title={language === 'sw' ? 'Badili Mpango' : 'Manage Plan'}
                                  >
                                    <SlidersHorizontal className="h-3.5 w-3.5" />
                                    <span className="hidden md:inline">{language === 'sw' ? 'Mpango' : 'Plan'}</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => openEditBiz(b)}
                                    className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-50 hover:text-[#0B1F3A]"
                                    title={language === 'sw' ? 'Hariri' : 'Edit'}
                                    aria-label={language === 'sw' ? 'Hariri biashara' : 'Edit business'}
                                  >
                                    <Pencil className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setDeleteBizTarget(b);
                                      setModalError(null);
                                    }}
                                    className="inline-flex items-center justify-center rounded-lg border border-red-200 bg-red-50 p-1.5 text-red-700 hover:bg-red-100"
                                    title={language === 'sw' ? 'Futa' : 'Delete'}
                                    aria-label={language === 'sw' ? 'Futa biashara' : 'Delete business'}
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* USERS */}
              {tab === 'users' && (
                <div className="space-y-6">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                    <div>
                      <h1 className="font-display text-2xl font-bold tracking-tight text-[#0B1F3A]">
                        {t.admin.usersTitle}
                      </h1>
                      <p className="mt-1 text-sm text-slate-600">
                        {userSubTab === 'db'
                          ? tr(t.admin.usersCount, {
                              shown: filteredUsers.length,
                              total: users.length,
                            })
                          : language === 'sw'
                            ? `Inaonyesha akaunti ${filteredAuthUsers.length} kati ya ${authUsers.length} kwenye Firebase Auth.`
                            : `Showing ${filteredAuthUsers.length} of ${authUsers.length} Firebase Auth accounts.`}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleSyncAuthUsers()}
                      disabled={syncingAuthUsers}
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#051328] px-3.5 py-2 text-xs font-semibold text-[#84CC16] hover:bg-[#0B1F3A] disabled:opacity-60 whitespace-nowrap"
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${syncingAuthUsers ? 'animate-spin' : ''}`} />
                      {syncingAuthUsers
                        ? language === 'sw'
                          ? 'Inasawazisha...'
                          : 'Syncing...'
                        : language === 'sw'
                          ? 'Sawazisha Kutoka Firebase'
                          : 'Sync from Firebase Auth'}
                    </button>
                  </div>

                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex w-full overflow-x-auto flex-nowrap rounded-lg border border-slate-200 bg-slate-100 p-1 sm:w-auto">
                      <button
                        type="button"
                        onClick={() => setUserSubTab('db')}
                        className={`shrink-0 rounded-md px-3 py-1.5 text-xs font-semibold whitespace-nowrap ${
                          userSubTab === 'db'
                            ? 'bg-white text-[#0B1F3A] shadow-sm'
                            : 'text-slate-600 hover:text-[#0B1F3A]'
                        }`}
                      >
                        {language === 'sw'
                          ? `Watumiaji wa Database (${users.length})`
                          : `Database Users (${users.length})`}
                      </button>
                      <button
                        type="button"
                        onClick={() => setUserSubTab('auth')}
                        className={`shrink-0 rounded-md px-3 py-1.5 text-xs font-semibold whitespace-nowrap ${
                          userSubTab === 'auth'
                            ? 'bg-white text-[#0B1F3A] shadow-sm'
                            : 'text-slate-600 hover:text-[#0B1F3A]'
                        }`}
                      >
                        {language === 'sw'
                          ? `Firebase Auth zote (${authUsers.length})`
                          : `All Firebase Auth (${authUsers.length})`}
                      </button>
                    </div>

                    <div className="relative w-full max-w-sm">
                      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        value={userSearch}
                        onChange={(e) => setUserSearch(e.target.value)}
                        placeholder={t.admin.usersSearch}
                        className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm focus:border-[#047857] focus:outline-none focus:ring-2 focus:ring-[#047857]/20"
                      />
                    </div>
                  </div>

                  {authUsersError && userSubTab === 'auth' && (
                    <AlertBanner type="error" message={authUsersError} />
                  )}

                  {userSubTab === 'db' ? (
                    <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
                      <table className="w-full text-left text-sm">
                        <thead>
                          <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                            <th className="px-5 py-3">{t.admin.colUser}</th>
                            <th className="px-5 py-3">{t.common.phone}</th>
                            <th className="px-5 py-3">{t.admin.colAssociatedBiz}</th>
                            <th className="px-5 py-3">{t.admin.colPlan}</th>
                            <th className="px-5 py-3">Lang</th>
                            <th className="px-5 py-3">{t.admin.colRegistered}</th>
                            <th className="px-5 py-3 text-right">{t.common.actions}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {filteredUsers.length === 0 ? (
                            <tr>
                              <td colSpan={7} className="px-5 py-10 text-center text-slate-500">
                                {t.admin.noUsersMatch}
                              </td>
                            </tr>
                          ) : (
                            filteredUsers.map((u) => {
                              const waDigits = toWhatsAppDigits(u.phone || u.businessPhone);
                              const phoneDisplay = u.phone || u.businessPhone || '';
                              return (
                                <tr key={u.id} className="hover:bg-slate-50/70">
                                  <td className="px-5 py-3.5">
                                    <div className="flex flex-wrap items-center gap-2">
                                      <p className="font-medium text-[#0B1F3A]">
                                        {u.fullName || t.admin.unnamedUser}
                                      </p>
                                      {u.isPlatformAdmin && (
                                        <span className="inline-flex items-center gap-1 rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-[#047857]">
                                          <ShieldCheck className="h-3 w-3" />
                                          Admin
                                        </span>
                                      )}
                                    </div>
                                    <p className="text-xs text-slate-500">{u.email}</p>
                                  </td>
                                  <td className="px-5 py-3.5 whitespace-nowrap">
                                    {phoneDisplay ? (
                                      <div className="inline-flex items-center gap-1.5 font-mono text-xs text-slate-700">
                                        <span>{phoneDisplay}</span>
                                        {waDigits && (
                                          <a
                                            href={`https://wa.me/${waDigits}`}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="inline-flex items-center text-[#16A34A] hover:text-[#15803D]"
                                            title="WhatsApp"
                                          >
                                            <WhatsAppIcon className="h-3.5 w-3.5" />
                                          </a>
                                        )}
                                      </div>
                                    ) : (
                                      <span className="text-xs text-slate-400">—</span>
                                    )}
                                  </td>
                                  <td className="px-5 py-3.5">
                                    {u.businessName ? (
                                      <>
                                        <p className="text-[#0B1F3A]">{u.businessName}</p>
                                        <p className="text-xs text-slate-500">
                                          {u.businessCategory
                                            ? formatBusinessCategory(u.businessCategory)
                                            : t.common.noData}{' '}
                                          · {u.businessLocation}
                                        </p>
                                      </>
                                    ) : (
                                      <span className="text-xs text-slate-400">
                                        {t.admin.bizSetupPending}
                                      </span>
                                    )}
                                  </td>
                                  <td className="px-5 py-3.5 text-xs font-medium text-[#0B1F3A]">
                                    {u.planCode ? formatPlanName(u.planCode) : t.common.noData}
                                  </td>
                                  <td className="px-5 py-3.5 font-mono text-xs uppercase text-slate-600">
                                    {u.preferredLanguage || 'sw'}
                                  </td>
                                  <td className="px-5 py-3.5 text-xs text-slate-500 whitespace-nowrap tabular-nums">
                                    {formatDate(u.createdAt)}
                                  </td>
                                  <td className="px-5 py-3.5 text-right whitespace-nowrap">
                                    <div className="inline-flex items-center gap-1.5">
                                      <button
                                        type="button"
                                        onClick={() => openEditUser(u)}
                                        className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-50 hover:text-[#0B1F3A]"
                                        title={language === 'sw' ? 'Hariri' : 'Edit'}
                                        aria-label={language === 'sw' ? 'Hariri mtumiaji' : 'Edit user'}
                                      >
                                        <Pencil className="h-3.5 w-3.5" />
                                      </button>
                                      <button
                                        type="button"
                                        disabled={
                                          Boolean(u.isPlatformAdmin) &&
                                          u.email.toLowerCase() ===
                                            (overviewData?.admin.email || '').toLowerCase()
                                        }
                                        onClick={() => {
                                          setDeleteUserTarget(u);
                                          setModalError(null);
                                        }}
                                        className="inline-flex items-center justify-center rounded-lg border border-red-200 bg-red-50 p-1.5 text-red-700 hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-40"
                                        title={language === 'sw' ? 'Futa' : 'Delete'}
                                        aria-label={language === 'sw' ? 'Futa mtumiaji' : 'Delete user'}
                                      >
                                        <Trash2 className="h-3.5 w-3.5" />
                                      </button>
                                    </div>
                                  </td>
                                </tr>
                              );
                            })
                          )}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
                      <table className="w-full text-left text-sm">
                        <thead>
                          <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                            <th className="px-5 py-3">{t.admin.colUser}</th>
                            <th className="px-5 py-3">{t.common.phone}</th>
                            <th className="px-5 py-3">{t.common.status}</th>
                            <th className="px-5 py-3">{language === 'sw' ? 'Katika DB' : 'In DB'}</th>
                            <th className="px-5 py-3">{language === 'sw' ? 'Mwisho Kuingia' : 'Last Sign-In'}</th>
                            <th className="px-5 py-3 text-right">{t.common.actions}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {filteredAuthUsers.length === 0 ? (
                            <tr>
                              <td colSpan={6} className="px-5 py-10 text-center text-slate-500">
                                {language === 'sw'
                                  ? 'Hakuna akaunti za Firebase Auth zilizopatikana.'
                                  : 'No Firebase Auth accounts found.'}
                              </td>
                            </tr>
                          ) : (
                            filteredAuthUsers.map((u) => {
                              const isSelf = u.uid === overviewData?.admin.uid;
                              const waDigits = toWhatsAppDigits(u.phoneNumber);
                              return (
                                <tr key={u.uid} className="hover:bg-slate-50/70">
                                  <td className="px-5 py-3.5">
                                    <div className="flex flex-wrap items-center gap-2">
                                      <p className="font-medium text-[#0B1F3A]">
                                        {u.displayName || t.admin.unnamedUser}
                                      </p>
                                      {u.isPlatformAdmin && (
                                        <span className="inline-flex items-center gap-1 rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-[#047857]">
                                          <ShieldCheck className="h-3 w-3" />
                                          Admin
                                        </span>
                                      )}
                                    </div>
                                    <p className="text-xs text-slate-500">{u.email || u.uid}</p>
                                  </td>
                                  <td className="px-5 py-3.5 whitespace-nowrap">
                                    {u.phoneNumber ? (
                                      <div className="inline-flex items-center gap-1.5 font-mono text-xs text-slate-700">
                                        <span>{u.phoneNumber}</span>
                                        {waDigits && (
                                          <a
                                            href={`https://wa.me/${waDigits}`}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="inline-flex items-center text-[#16A34A] hover:text-[#15803D]"
                                            title="WhatsApp"
                                          >
                                            <WhatsAppIcon className="h-3.5 w-3.5" />
                                          </a>
                                        )}
                                      </div>
                                    ) : (
                                      <span className="text-xs text-slate-400">—</span>
                                    )}
                                  </td>
                                  <td className="px-5 py-3.5 text-xs whitespace-nowrap">
                                    {u.disabled ? (
                                      <span className="rounded bg-red-100 px-2 py-0.5 font-semibold text-red-800">
                                        {language === 'sw' ? 'Imesimamishwa' : 'Disabled'}
                                      </span>
                                    ) : (
                                      <span className="rounded bg-emerald-50 px-2 py-0.5 font-semibold text-[#047857]">
                                        {language === 'sw' ? 'Hai' : 'Active'}
                                      </span>
                                    )}
                                    {u.emailVerified && (
                                      <span className="ml-1.5 text-[11px] text-slate-500">
                                        · {language === 'sw' ? 'Imethibitishwa' : 'Verified'}
                                      </span>
                                    )}
                                  </td>
                                  <td className="px-5 py-3.5 text-xs whitespace-nowrap">
                                    {u.inDatabase ? (
                                      <span className="font-semibold text-[#047857]">
                                        {language === 'sw' ? 'Ndiyo' : 'Yes'}
                                      </span>
                                    ) : (
                                      <span className="rounded bg-amber-100 px-2 py-0.5 font-semibold text-amber-900">
                                        {language === 'sw' ? 'Hapana' : 'Missing'}
                                      </span>
                                    )}
                                  </td>
                                  <td className="px-5 py-3.5 text-xs text-slate-500 whitespace-nowrap tabular-nums">
                                    {u.lastSignInAt ? formatDate(u.lastSignInAt) : '—'}
                                  </td>
                                  <td className="px-5 py-3.5 text-right whitespace-nowrap">
                                    <button
                                      type="button"
                                      disabled={isSelf || togglingAuthUid === u.uid}
                                      onClick={() => void handleToggleAuthUserDisabled(u)}
                                      className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-40 ${
                                        u.disabled
                                          ? 'bg-[#047857] text-white hover:bg-[#065f46]'
                                          : 'border border-red-200 bg-red-50 text-red-800 hover:bg-red-100'
                                      }`}
                                    >
                                      {u.disabled ? (
                                        <>
                                          <UserCheck className="h-3.5 w-3.5" />
                                          {language === 'sw' ? 'Washa' : 'Enable'}
                                        </>
                                      ) : (
                                        <>
                                          <Ban className="h-3.5 w-3.5" />
                                          {language === 'sw' ? 'Simamisha' : 'Disable'}
                                        </>
                                      )}
                                    </button>
                                  </td>
                                </tr>
                              );
                            })
                          )}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              {/* SUBSCRIPTIONS */}
              {tab === 'subscriptions' && (
                <div className="space-y-6">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <h1 className="font-display text-2xl font-bold tracking-tight text-[#0B1F3A]">
                        {t.admin.subscriptionsTitle}
                      </h1>
                      <p className="mt-1 text-sm text-slate-600">
                        {t.admin.subscriptionsSubtitle}
                      </p>
                    </div>
                  </div>

                  {/* Pending HaloPesa / submitted payment verification queue */}
                  <section className="rounded-xl border border-amber-200 bg-white">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-200 bg-amber-50/70 px-5 py-4">
                      <div>
                        <h2 className="font-display text-base font-semibold text-[#0B1F3A]">
                          {language === 'sw'
                            ? `Maombi ya Malipo Yanayosubiri (${pendingPayments.length})`
                            : `Submitted Payments Awaiting Verification (${pendingPayments.length})`}
                        </h2>
                        <p className="mt-0.5 text-xs text-amber-900/80">
                          {language === 'sw'
                            ? 'Hakiki SMS ya HaloPesa (0616085714) kisha bonyeza Thibitisha kuwasha mpango wa mteja au Kataa.'
                            : 'Check HaloPesa SMS (0616085714) then press Verify to activate the plan or Reject.'}
                        </p>
                      </div>
                    </div>
                    {pendingPayments.length === 0 ? (
                      <p className="px-5 py-8 text-center text-sm text-slate-500">
                        {language === 'sw'
                          ? 'Hakuna malipo yanayosubiri uthibitisho kwa sasa.'
                          : 'No submitted payments awaiting verification right now.'}
                      </p>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm">
                          <thead>
                            <tr className="border-b border-slate-100 bg-slate-50 text-xs font-medium text-slate-500">
                              <th className="px-5 py-3">{t.common.date}</th>
                              <th className="px-5 py-3">{t.admin.colBusiness}</th>
                              <th className="px-5 py-3">{language === 'sw' ? 'Simu & Njia' : 'Phone & Method'}</th>
                              <th className="px-5 py-3">{language === 'sw' ? 'Kumbukumbu ya SMS' : 'SMS Reference'}</th>
                              <th className="px-5 py-3">{language === 'sw' ? 'Mpango & Muda' : 'Plan & Duration'}</th>
                              <th className="px-5 py-3 text-right">{t.common.amountTzs}</th>
                              <th className="px-5 py-3 text-right">{t.common.actions}</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {pendingPayments.map((p) => {
                              const waDigits = toWhatsAppDigits(p.mobileNumber);
                              return (
                                <tr key={p.id} className="hover:bg-amber-50/30">
                                  <td className="px-5 py-3.5 text-xs text-slate-500 whitespace-nowrap tabular-nums">
                                    {formatDate(p.createdAt || p.verifiedAt)}
                                  </td>
                                  <td className="px-5 py-3.5">
                                    <p className="font-semibold text-[#0B1F3A]">{p.businessName}</p>
                                    <p className="text-xs text-slate-500">
                                      {p.ownerName ? `${p.ownerName} · ` : ''}
                                      {p.ownerEmail}
                                    </p>
                                  </td>
                                  <td className="px-5 py-3.5 text-xs">
                                    <p className="font-semibold text-[#0B1F3A]">
                                      {formatPaymentMethod(p.paymentMethod)}
                                    </p>
                                    {p.mobileNumber ? (
                                      <div className="mt-0.5 flex items-center gap-1.5 font-mono text-slate-600">
                                        <span>{p.mobileNumber}</span>
                                        {waDigits && (
                                          <a
                                            href={`https://wa.me/${waDigits}`}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="inline-flex items-center text-[#16A34A] hover:text-[#15803D]"
                                            title="WhatsApp"
                                          >
                                            <WhatsAppIcon className="h-3.5 w-3.5" />
                                          </a>
                                        )}
                                      </div>
                                    ) : (
                                      <span className="text-slate-400">—</span>
                                    )}
                                  </td>
                                  <td className="px-5 py-3.5 font-mono text-xs font-semibold text-[#0B1F3A]">
                                    {p.paymentReference || t.common.noData}
                                  </td>
                                  <td className="px-5 py-3.5 text-xs whitespace-nowrap">
                                    <span className="font-semibold text-[#047857]">
                                      {formatPlanName(p.planCode)}
                                    </span>
                                    <p className="text-slate-500">
                                      {formatDurationOption(p.durationMonths ?? 1)}
                                    </p>
                                  </td>
                                  <td className="px-5 py-3.5 text-right font-mono font-bold text-[#0B1F3A] whitespace-nowrap tabular-nums">
                                    {formatTZS(p.amountTzs)}
                                  </td>
                                  <td className="px-5 py-3.5 text-right whitespace-nowrap">
                                    <div className="inline-flex items-center gap-2">
                                      <button
                                        type="button"
                                        onClick={() => openVerifyPayment(p)}
                                        className="inline-flex items-center gap-1 rounded-lg bg-[#047857] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#065f46]"
                                      >
                                        <CheckCircle2 className="h-3.5 w-3.5" />
                                        {language === 'sw' ? 'Thibitisha' : 'Verify'}
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => openRejectPayment(p)}
                                        className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-800 hover:bg-red-100"
                                      >
                                        <XCircle className="h-3.5 w-3.5" />
                                        {language === 'sw' ? 'Kataa' : 'Reject'}
                                      </button>
                                    </div>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </section>

                  {/* Pending upgrade requests without a submitted payment row */}
                  {pendingUpgradesWithoutPayment.length > 0 && (
                    <section className="rounded-xl border border-slate-200 bg-white">
                      <div className="border-b border-slate-200 px-5 py-4">
                        <h2 className="font-display text-base font-semibold text-[#0B1F3A]">
                          {tr(t.admin.pendingQueueTitle, { count: pendingUpgradesWithoutPayment.length })}
                        </h2>
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm">
                          <thead>
                            <tr className="border-b border-slate-100 bg-slate-50 text-xs font-medium text-slate-500">
                              <th className="px-5 py-3">{t.admin.colBusiness}</th>
                              <th className="px-5 py-3">{t.admin.colCurrentRequested}</th>
                              <th className="px-5 py-3">{t.admin.colRequestedDate}</th>
                              <th className="px-5 py-3 text-right">{t.common.actions}</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {pendingUpgradesWithoutPayment.map((row) => (
                              <tr key={row.id}>
                                <td className="px-5 py-3.5">
                                  <p className="font-medium text-[#0B1F3A]">{row.name}</p>
                                  <p className="text-xs text-slate-500">{row.ownerEmail}</p>
                                </td>
                                <td className="px-5 py-3.5 text-sm">
                                  {formatPlanName(row.planCode)} →{' '}
                                  <span className="font-semibold text-[#047857]">
                                    {row.pendingUpgradePlan
                                      ? formatPlanName(row.pendingUpgradePlan)
                                      : ''}
                                  </span>
                                </td>
                                <td className="px-5 py-3.5 text-xs text-slate-500 tabular-nums">
                                  {formatDate(row.pendingRequestedAt)}
                                </td>
                                <td className="px-5 py-3.5 text-right whitespace-nowrap">
                                  <div className="inline-flex items-center gap-2">
                                    <button
                                      type="button"
                                      onClick={() => openApprove(row)}
                                      className="inline-flex items-center gap-1 rounded-lg bg-[#047857] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#065f46]"
                                    >
                                      <CheckCircle2 className="h-3.5 w-3.5" />
                                      {t.admin.verifyApproveBtn}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setRejectTarget(row);
                                        setRejectReason('');
                                        setModalError(null);
                                      }}
                                      className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-800 hover:bg-red-100"
                                    >
                                      <XCircle className="h-3.5 w-3.5" />
                                      {t.admin.rejectBtn}
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </section>
                  )}

                  {/* Filter tabs + all subscribers */}
                  <section className="rounded-xl border border-slate-200 bg-white">
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
                      <h2 className="font-display text-base font-semibold text-[#0B1F3A]">
                        {tr(t.admin.allSubscribersTitle, {
                          count: filteredSubscriptions.length,
                        })}
                      </h2>
                      <div className="flex w-full flex-nowrap items-center gap-1 overflow-x-auto rounded-lg border border-slate-200 bg-slate-100 p-1 sm:w-auto">
                        {(['all', 'free', 'basic', 'standard', 'premium', 'pending'] as const).map(
                          (code) => {
                            const label =
                              code === 'all'
                                ? t.admin.filterAll
                                : code === 'pending'
                                  ? t.admin.filterPending
                                  : formatPlanShortName(code);
                            return (
                              <button
                                key={code}
                                type="button"
                                onClick={() => setSubPlanFilter(code)}
                                className={`shrink-0 whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium ${
                                  subPlanFilter === code
                                    ? 'bg-white text-[#0B1F3A] shadow-sm'
                                    : 'text-slate-600 hover:text-[#0B1F3A]'
                                }`}
                              >
                                {label}
                              </button>
                            );
                          },
                        )}
                      </div>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-sm">
                        <thead>
                          <tr className="border-b border-slate-100 bg-slate-50 text-xs font-medium text-slate-500">
                            <th className="px-5 py-3">{t.admin.colBusiness}</th>
                            <th className="px-5 py-3">{t.admin.colPlan}</th>
                            <th className="px-5 py-3">{t.common.status}</th>
                            <th className="px-5 py-3">{t.admin.colMonthlyPrice}</th>
                            <th className="px-5 py-3">{t.admin.colStarted}</th>
                            <th className="px-5 py-3">{t.admin.colExpires}</th>
                            <th className="px-5 py-3 text-right">{t.common.actions}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {filteredSubscriptions.length === 0 ? (
                            <tr>
                              <td colSpan={7} className="px-5 py-8 text-center text-sm text-slate-500">
                                {language === 'sw'
                                  ? 'Hakuna biashara kwenye kichujio hiki.'
                                  : 'No businesses match this filter.'}
                              </td>
                            </tr>
                          ) : (
                            filteredSubscriptions.map((s) => (
                              <tr key={s.id} className="hover:bg-slate-50/70">
                                <td className="px-5 py-3.5">
                                  <p className="font-medium text-[#0B1F3A]">{s.name}</p>
                                  <p className="text-xs text-slate-500">{s.ownerEmail}</p>
                                </td>
                                <td className="px-5 py-3.5 font-medium text-[#0B1F3A]">
                                  {formatPlanName(s.planCode)}
                                  {s.pendingUpgradePlan && (
                                    <p className="text-[11px] font-semibold text-amber-800">
                                      → {formatPlanShortName(s.pendingUpgradePlan)}
                                    </p>
                                  )}
                                </td>
                                <td className="px-5 py-3.5 text-xs">
                                  <span
                                    className={
                                      s.subscriptionStatus === 'suspended'
                                        ? 'font-semibold text-red-700'
                                        : s.subscriptionStatus === 'expired'
                                          ? 'font-semibold text-amber-800'
                                          : 'font-semibold text-[#047857]'
                                    }
                                  >
                                    {formatSubStatus(s.subscriptionStatus)}
                                  </span>
                                </td>
                                <td className="px-5 py-3.5 font-mono tabular-nums">
                                  {formatTZS(s.priceTzs)}
                                </td>
                                <td className="px-5 py-3.5 text-xs text-slate-500 whitespace-nowrap tabular-nums">
                                  {formatDate(s.startedAt)}
                                </td>
                                <td className="px-5 py-3.5 text-xs text-slate-500 whitespace-nowrap tabular-nums">
                                  {s.expiresAt ? formatDate(s.expiresAt) : t.common.noExpiry}
                                </td>
                                <td className="px-5 py-3.5 text-right whitespace-nowrap">
                                  <button
                                    type="button"
                                    onClick={() => openManageSub(s)}
                                    className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-[#047857] hover:bg-emerald-100"
                                  >
                                    <SlidersHorizontal className="h-3.5 w-3.5" />
                                    {language === 'sw' ? 'Badili Mpango' : 'Manage Plan'}
                                  </button>
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </section>

                  {/* Audit log */}
                  <section className="rounded-xl border border-slate-200 bg-white">
                    <div className="border-b border-slate-200 px-5 py-4">
                      <h2 className="font-display text-base font-semibold text-[#0B1F3A]">
                        {t.admin.auditLogTitle}
                      </h2>
                    </div>
                    {payments.length === 0 ? (
                      <p className="px-5 py-8 text-center text-sm text-slate-500">
                        {t.admin.noAuditLogs}
                      </p>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm">
                          <thead>
                            <tr className="border-b border-slate-100 bg-slate-50 text-xs font-medium text-slate-500">
                              <th className="px-5 py-3">{t.common.date}</th>
                              <th className="px-5 py-3">{t.admin.colBusiness}</th>
                              <th className="px-5 py-3">{t.admin.colPlanAuditStatus}</th>
                              <th className="px-5 py-3">{language === 'sw' ? 'Njia & Simu' : 'Method & Phone'}</th>
                              <th className="px-5 py-3">{t.admin.colReference}</th>
                              <th className="px-5 py-3 text-right">{t.common.amountTzs}</th>
                              <th className="px-5 py-3">{t.admin.colReviewedBy}</th>
                              <th className="px-5 py-3 text-right">{t.common.actions}</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {payments.map((p) => (
                              <tr key={p.id}>
                                <td className="px-5 py-3 text-xs text-slate-500 whitespace-nowrap tabular-nums">
                                  {formatDate(p.createdAt || p.verifiedAt)}
                                </td>
                                <td className="px-5 py-3 font-medium text-[#0B1F3A]">
                                  {p.businessName}
                                </td>
                                <td className="px-5 py-3 text-xs whitespace-nowrap">
                                  <span className="font-medium">
                                    {formatPlanShortName(p.planCode)}
                                  </span>{' '}
                                  ·{' '}
                                  <span
                                    className={
                                      p.status === 'verified'
                                        ? 'font-semibold text-[#047857]'
                                        : p.status === 'pending'
                                          ? 'font-semibold text-amber-700'
                                          : p.status === 'cancelled'
                                            ? 'text-slate-600'
                                            : 'font-semibold text-red-700'
                                    }
                                  >
                                    {formatAuditStatus(p.status)}
                                  </span>
                                </td>
                                <td className="px-5 py-3 text-xs text-slate-600 whitespace-nowrap">
                                  <span>{formatPaymentMethod(p.paymentMethod)}</span>
                                  {p.mobileNumber && (
                                    <p className="font-mono text-[11px] text-slate-500">
                                      {p.mobileNumber}
                                    </p>
                                  )}
                                </td>
                                <td className="px-5 py-3 font-mono text-xs text-slate-600">
                                  {p.paymentReference || t.common.noData}
                                </td>
                                <td className="px-5 py-3 text-right font-mono font-medium whitespace-nowrap tabular-nums">
                                  {formatTZS(p.amountTzs)}
                                </td>
                                <td className="px-5 py-3 text-xs text-slate-500">
                                  {p.verifiedByEmail}
                                </td>
                                <td className="px-5 py-3 text-right whitespace-nowrap">
                                  {p.status === 'pending' ? (
                                    <div className="inline-flex items-center gap-1.5">
                                      <button
                                        type="button"
                                        onClick={() => openVerifyPayment(p)}
                                        className="rounded bg-[#047857] px-2 py-1 text-[11px] font-semibold text-white hover:bg-[#065f46]"
                                      >
                                        {language === 'sw' ? 'Thibitisha' : 'Verify'}
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => openRejectPayment(p)}
                                        className="rounded border border-red-200 bg-red-50 px-2 py-1 text-[11px] font-semibold text-red-800 hover:bg-red-100"
                                      >
                                        {language === 'sw' ? 'Kataa' : 'Reject'}
                                      </button>
                                    </div>
                                  ) : (
                                    <span className="text-[11px] text-slate-400">—</span>
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </section>
                </div>
              )}

              {/* REPORTS */}
              {tab === 'reports' && overviewData && (
                <div className="space-y-6">
                  <div>
                    <h1 className="font-display text-2xl font-bold tracking-tight text-[#0B1F3A]">
                      {t.admin.reportsTitle}
                    </h1>
                    <p className="mt-1 text-sm text-slate-600">{t.admin.reportsSubtitle}</p>
                  </div>

                  {platformMetrics && (
                    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                      <div className="rounded-xl border border-slate-200 bg-white p-4">
                        <p className="text-xs font-medium text-slate-500">Sales Recorded</p>
                        <p className="mt-1.5 font-mono text-xl font-bold text-[#0B1F3A] tabular-nums">
                          {platformMetrics.totalSalesCount}
                        </p>
                        <p className="mt-0.5 font-mono text-xs text-[#047857] tabular-nums">
                          {formatTZS(platformMetrics.totalSalesVolumeTzs)}
                        </p>
                      </div>
                      <div className="rounded-xl border border-slate-200 bg-white p-4">
                        <p className="text-xs font-medium text-slate-500">Products & Suppliers</p>
                        <p className="mt-1.5 font-mono text-xl font-bold text-[#0B1F3A] tabular-nums">
                          {platformMetrics.totalProducts}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500">
                          Suppliers: {platformMetrics.totalSuppliers}
                        </p>
                      </div>
                      <div className="rounded-xl border border-slate-200 bg-white p-4">
                        <p className="text-xs font-medium text-slate-500">Customers & Open Debts</p>
                        <p className="mt-1.5 font-mono text-xl font-bold text-[#0B1F3A] tabular-nums">
                          {platformMetrics.totalCustomers}
                        </p>
                        <p className="mt-0.5 font-mono text-xs text-amber-800 tabular-nums">
                          {platformMetrics.openDebtsCount} · {formatTZS(platformMetrics.totalOutstandingDebtTzs)}
                        </p>
                      </div>
                      <div className="rounded-xl border border-slate-200 bg-white p-4">
                        <p className="text-xs font-medium text-slate-500">Mafunzo & Expenses</p>
                        <p className="mt-1.5 font-mono text-xl font-bold text-[#047857] tabular-nums">
                          {platformMetrics.publishedTutorials}/{platformMetrics.totalTutorials}
                        </p>
                        <p className="mt-0.5 font-mono text-xs text-slate-500 tabular-nums">
                          Completed: {platformMetrics.completedTutorialLessons} · {formatTZS(platformMetrics.totalExpensesTzs)}
                        </p>
                      </div>
                    </div>
                  )}

                  <div className="grid gap-4 sm:grid-cols-3">
                    <div className="rounded-xl border border-slate-200 bg-white p-5">
                      <h2 className="font-display text-base font-semibold text-[#0B1F3A]">
                        {t.admin.businessesReportTitle}
                      </h2>
                      <p className="mt-1 text-xs text-slate-500">
                        {tr(t.admin.businessesReportDesc, { count: businesses.length })}
                      </p>
                      <button
                        type="button"
                        onClick={exportBusinessesCsv}
                        className="mt-4 inline-flex items-center gap-2 rounded-lg bg-[#0B1F3A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#132C50]"
                      >
                        <Download className="h-3.5 w-3.5" />
                        {t.admin.exportBusinessesCsv}
                      </button>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white p-5">
                      <h2 className="font-display text-base font-semibold text-[#0B1F3A]">
                        {t.admin.usersReportTitle}
                      </h2>
                      <p className="mt-1 text-xs text-slate-500">
                        {tr(t.admin.usersReportDesc, { count: users.length })}
                      </p>
                      <button
                        type="button"
                        onClick={exportUsersCsv}
                        className="mt-4 inline-flex items-center gap-2 rounded-lg bg-[#0B1F3A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#132C50]"
                      >
                        <Download className="h-3.5 w-3.5" />
                        {t.admin.exportUsersCsv}
                      </button>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white p-5">
                      <h2 className="font-display text-base font-semibold text-[#0B1F3A]">
                        {t.admin.paymentsReportTitle}
                      </h2>
                      <p className="mt-1 text-xs text-slate-500">
                        {tr(t.admin.paymentsReportDesc, {
                          count: payments.length,
                          revenue: formatTZS(overviewData.overview.totalVerifiedRevenueTzs),
                        })}
                      </p>
                      <button
                        type="button"
                        onClick={exportSubscriptionsCsv}
                        className="mt-4 inline-flex items-center gap-2 rounded-lg bg-[#047857] px-4 py-2 text-xs font-semibold text-white hover:bg-[#065f46]"
                      >
                        <Download className="h-3.5 w-3.5" />
                        {t.admin.exportPaymentsCsv}
                      </button>
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-white p-5">
                    <h2 className="font-display text-base font-semibold text-[#0B1F3A]">
                      {t.admin.tierDistribution}
                    </h2>
                    <div className="mt-4 h-72 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={localizedPlanBreakdown}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                          <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#334155' }} />
                          <YAxis
                            allowDecimals={false}
                            tick={{ fontSize: 11, fill: '#64748B' }}
                            axisLine={false}
                            tickLine={false}
                            width={36}
                          />
                          <Tooltip />
                          <Bar
                            dataKey="count"
                            name={t.admin.chartBusinesses}
                            fill="#0B1F3A"
                            radius={[4, 4, 0, 0]}
                          />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                </div>
              )}

              {/* EMERGENCY BROADCAST ALERTS */}
              {tab === 'announcements' && overviewData && (
                <AdminBroadcastView
                  businesses={businesses}
                  broadcasts={broadcasts}
                  onBroadcastsUpdated={(items) => setBroadcasts(items)}
                />
              )}

              {/* TUTORIAL CENTER (MAFUNZO) */}
              {tab === 'tutorials' && overviewData && (
                <TutorialsView
                  isAdmin={true}
                  defaultAdminMode={true}
                  onNavigate={(section) => {
                    if (hasBusiness) {
                      onBackToApp(section);
                    } else {
                      setTab('overview');
                    }
                  }}
                />
              )}

              {/* ADMIN SETTINGS */}
              {tab === 'settings' && overviewData && (
                <div className="max-w-3xl space-y-6">
                  <div>
                    <h1 className="font-display text-2xl font-bold tracking-tight text-[#0B1F3A]">
                      {t.admin.settingsTitle}
                    </h1>
                    <p className="mt-1 text-sm text-slate-600">{t.admin.settingsSubtitle}</p>
                  </div>

                  <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-6">
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div>
                        <p className="text-xs font-medium text-slate-500">
                          {t.admin.verifiedAdminEmail}
                        </p>
                        <p className="mt-1 font-medium text-[#0B1F3A]">
                          {settingsData?.adminEmail || overviewData.admin.email}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs font-medium text-slate-500">
                          {t.admin.firebaseProject}
                        </p>
                        <p className="mt-1 font-mono text-sm text-[#0B1F3A]">
                          {settingsData?.firebaseProjectId || overviewData.admin.projectId}
                        </p>
                      </div>
                      {settingsData && (
                        <>
                          <div>
                            <p className="text-xs font-medium text-slate-500">
                              {language === 'sw' ? 'Uhifadhi wa Data' : 'Data Storage'}
                            </p>
                            <p className="mt-1 text-sm font-semibold text-[#047857]">
                              {settingsData.databaseConnected ? 'Connected' : 'Offline'}
                            </p>
                          </div>
                          <div>
                            <p className="text-xs font-medium text-slate-500">Intro Audio (Kiswahili)</p>
                            <p className="mt-1 text-sm font-medium text-[#0B1F3A]">
                              {settingsData.introAudio.available
                                ? `Active (${Math.round(settingsData.introAudio.sizeBytes / 1024)} KB)`
                                : 'Missing'}
                            </p>
                          </div>
                        </>
                      )}
                      <div className="sm:col-span-2">
                        <p className="text-xs font-medium text-slate-500">
                          {t.admin.authRuleLabel}
                        </p>
                        <p className="mt-1 text-sm text-slate-600">
                          {t.admin.authRuleTextStart}{' '}
                          <code className="font-mono text-xs">/api/admin/*</code>{' '}
                          {t.admin.authRuleTextMid}{' '}
                          <code className="font-mono text-xs">ADMIN_EMAIL</code>{' '}
                          {t.admin.authRuleTextEnd}
                        </p>
                        <p className="mt-2 rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-xs text-sky-900">
                          {language === 'sw'
                            ? 'Uwezo wa Admin wengi: unaweza kuweka barua pepe zaidi ya moja kwenye ADMIN_EMAIL zikitenganishwa na koma (mf. ahmadipacitor@gmail.com,ahmadiseif12@gmail.com).'
                            : 'Multiple admins supported: you can set comma-separated emails in ADMIN_EMAIL (e.g. ahmadipacitor@gmail.com,ahmadiseif12@gmail.com).'}
                        </p>
                        {businesses.length === 0 && (
                          <p className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-950">
                            {language === 'sw'
                              ? 'Kumbuka: Database hii haina biashara kwa sasa (0). Kama unatafuta maombi ya wateja wa APK iliyochapishwa, fungua /admin kwenye link ya Published App (ais-pre-...), sio link ya majaribio (ais-dev-...).'
                              : 'Note: This database currently has 0 businesses. If you are looking for live customer requests from the published APK, open /admin on your Published App URL (ais-pre-...), not the Dev Preview URL (ais-dev-...).'}
                          </p>
                        )}
                      </div>
                    </div>

                    {settingsData && settingsData.plans.length > 0 && (
                      <div className="border-t border-slate-100 pt-5">
                        <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-500">
                          Subscription Plans (Read-Only)
                        </p>
                        <div className="grid gap-2 sm:grid-cols-2">
                          {settingsData.plans.map((p) => (
                            <div
                              key={p.code}
                              className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
                            >
                              <div>
                                <p className="font-semibold text-[#0B1F3A]">{formatPlanName(p.code)}</p>
                                <p className="text-slate-500">
                                  Products: {p.productLimit ?? 'Unlimited'} · Users: {p.userLimit}
                                </p>
                              </div>
                              <span className="font-mono font-semibold text-[#047857] tabular-nums">
                                {formatTZS(p.priceTzs)}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-3 border-t border-slate-100 pt-5">
                      {hasBusiness && (
                        <button
                          type="button"
                          onClick={() => onBackToApp()}
                          className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-[#0B1F3A] hover:bg-slate-50"
                        >
                          {t.admin.openBusinessDashboard}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={onLogout}
                        className="inline-flex items-center gap-2 rounded-lg bg-[#0B1F3A] px-4 py-2 text-sm font-semibold text-white hover:bg-[#132C50]"
                      >
                        <LogOut className="h-4 w-4" />
                        {t.admin.secureLogout}
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </main>
      </div>

      {/* Business Detail Modal */}
      <Modal
        open={detailTargetId !== null}
        title={detailData?.business.name ?? 'Business Details'}
        subtitle={
          detailData
            ? `${detailData.business.ownerName || detailData.business.ownerEmail} · ${detailData.business.ownerEmail}`
            : ''
        }
        onClose={() => {
          setDetailTargetId(null);
          setDetailData(null);
          setDetailError(null);
        }}
        maxWidth="max-w-2xl"
      >
        {detailLoading ? (
          <p className="py-8 text-center text-sm text-slate-500">Loading business details...</p>
        ) : detailError ? (
          <AlertBanner type="error" message={detailError} />
        ) : detailData ? (
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                <p className="text-[11px] font-medium text-slate-500">Plan & Status</p>
                <p className="mt-1 text-sm font-bold text-[#0B1F3A]">
                  {formatPlanName(detailData.business.planCode)}
                </p>
                <p className="text-xs text-[#047857]">
                  {formatSubStatus(detailData.business.subscriptionStatus)}
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                <p className="text-[11px] font-medium text-slate-500">Sales Volume</p>
                <p className="mt-1 font-mono text-sm font-bold text-[#047857] tabular-nums">
                  {formatTZS(detailData.metrics.salesVolumeTzs)}
                </p>
                <p className="text-xs text-slate-500">{detailData.metrics.salesCount} sales</p>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                <p className="text-[11px] font-medium text-slate-500">Open Debts</p>
                <p className="mt-1 font-mono text-sm font-bold text-amber-800 tabular-nums">
                  {formatTZS(detailData.metrics.outstandingDebtTzs)}
                </p>
                <p className="text-xs text-slate-500">{detailData.metrics.openDebtsCount} open</p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
              <div className="rounded-lg border border-slate-200 p-2.5">
                <span className="text-slate-500">Products</span>
                <p className="mt-0.5 font-mono font-semibold text-[#0B1F3A]">
                  {detailData.metrics.productCount}
                  {detailData.business.productLimit !== null
                    ? ` / ${detailData.business.productLimit}`
                    : ''}
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 p-2.5">
                <span className="text-slate-500">Customers</span>
                <p className="mt-0.5 font-mono font-semibold text-[#0B1F3A]">
                  {detailData.metrics.customerCount}
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 p-2.5">
                <span className="text-slate-500">Suppliers</span>
                <p className="mt-0.5 font-mono font-semibold text-[#0B1F3A]">
                  {detailData.metrics.supplierCount}
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 p-2.5">
                <span className="text-slate-500">Expenses</span>
                <p className="mt-0.5 font-mono font-semibold text-[#0B1F3A]">
                  {formatTZS(detailData.metrics.expensesTzs)}
                </p>
              </div>
            </div>

            {detailData.business.pendingUpgradePlan && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-950">
                <span>
                  Pending upgrade request:{' '}
                  <strong>{formatPlanName(detailData.business.pendingUpgradePlan)}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const row = detailData.business;
                    setDetailTargetId(null);
                    setTab('subscriptions');
                    openApprove(row);
                  }}
                  className="rounded-lg bg-[#047857] px-3 py-1.5 font-semibold text-white hover:bg-[#065f46]"
                >
                  {t.admin.verifyApproveBtn}
                </button>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
              <button
                type="button"
                onClick={() => openManageSub(detailData.business)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#047857] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#065f46]"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                {language === 'sw' ? 'Badili Mpango' : 'Manage Plan'}
              </button>
              <button
                type="button"
                onClick={() => openEditBiz(detailData.business)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-[#0B1F3A] hover:bg-slate-50"
              >
                <Pencil className="h-3.5 w-3.5" />
                {language === 'sw' ? 'Hariri Biashara' : 'Edit Business'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setDeleteBizTarget(detailData.business);
                  setModalError(null);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-800 hover:bg-red-100"
              >
                <Trash2 className="h-3.5 w-3.5" />
                {language === 'sw' ? 'Futa' : 'Delete'}
              </button>
            </div>

            <div className="border-t border-slate-100 pt-3">
              <p className="mb-2 text-xs font-semibold text-[#0B1F3A]">Payment Audit History</p>
              {detailData.payments.length === 0 ? (
                <p className="text-xs text-slate-500">{t.admin.noAuditLogs}</p>
              ) : (
                <ul className="divide-y divide-slate-100 text-xs">
                  {detailData.payments.map((p) => (
                    <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                      <div>
                        <span className="font-semibold text-[#0B1F3A]">
                          {formatPlanName(p.planCode)}
                        </span>{' '}
                        ·{' '}
                        <span
                          className={
                            p.status === 'verified'
                              ? 'font-semibold text-[#047857]'
                              : p.status === 'pending'
                                ? 'font-semibold text-amber-700'
                                : p.status === 'cancelled'
                                  ? 'text-slate-600'
                                  : 'font-semibold text-red-700'
                          }
                        >
                          {formatAuditStatus(p.status)}
                        </span>
                        {p.paymentReference ? ` · ${p.paymentReference}` : ''}
                        {p.mobileNumber ? ` · ${p.mobileNumber}` : ''}
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-slate-600 tabular-nums">
                          {formatTZS(p.amountTzs)} · {formatDate(p.createdAt || p.verifiedAt)}
                        </span>
                        {p.status === 'pending' && (
                          <>
                            <button
                              type="button"
                              onClick={() => openVerifyPayment(p)}
                              className="rounded bg-[#047857] px-2 py-1 text-[11px] font-semibold text-white hover:bg-[#065f46]"
                            >
                              {language === 'sw' ? 'Thibitisha' : 'Verify'}
                            </button>
                            <button
                              type="button"
                              onClick={() => openRejectPayment(p)}
                              className="rounded border border-red-200 bg-red-50 px-2 py-1 text-[11px] font-semibold text-red-800 hover:bg-red-100"
                            >
                              {language === 'sw' ? 'Kataa' : 'Reject'}
                            </button>
                          </>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        ) : null}
      </Modal>

      {/* Approve Modal */}
      <Modal
        open={Boolean(approveTarget)}
        title={t.admin.approveModalTitle}
        subtitle={
          approveTarget
            ? `${approveTarget.name} → ${
                approveTarget.pendingUpgradePlan
                  ? formatPlanName(approveTarget.pendingUpgradePlan)
                  : ''
              }`
            : ''
        }
        onClose={() => setApproveTarget(null)}
      >
        <form onSubmit={handleApproveSubmit} className="space-y-4">
          {modalError && <AlertBanner type="error" message={modalError} />}

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="adm-pay-method" className={labelClass}>
                {t.common.paymentMethod}
              </label>
              <select
                id="adm-pay-method"
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
                className={inputClass}
              >
                {PAYMENT_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {formatPaymentMethod(m)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="adm-duration" className={labelClass}>
                {t.admin.billingPeriod}
              </label>
              <select
                id="adm-duration"
                value={durationMonths}
                onChange={(e) => setDurationMonths(Number(e.target.value))}
                className={inputClass}
              >
                {[1, 3, 6, 12].map((m) => (
                  <option key={m} value={m}>
                    {formatDurationOption(m)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-4 py-3">
            <span className="text-sm text-slate-600">{t.admin.verifiedAmount}</span>
            <span className="font-mono text-lg font-bold text-[#0B1F3A] tabular-nums">
              {formatTZS(approvePlanPrice * durationMonths)}
            </span>
          </div>

          <div>
            <label htmlFor="adm-ref" className={labelClass}>
              {t.admin.referenceLabel}
            </label>
            <input
              id="adm-ref"
              type="text"
              required
              minLength={4}
              value={paymentRef}
              onChange={(e) => setPaymentRef(e.target.value)}
              placeholder={t.admin.referencePlaceholder}
              className={`${inputClass} font-mono`}
            />
          </div>

          <div>
            <label htmlFor="adm-notes" className={labelClass}>
              {t.admin.verificationNotes}{' '}
              <span className="font-normal text-slate-500">{t.common.optional}</span>
            </label>
            <input
              id="adm-notes"
              type="text"
              value={approveNotes}
              onChange={(e) => setApproveNotes(e.target.value)}
              placeholder={t.admin.verificationNotesPlaceholder}
              className={inputClass}
            />
          </div>

          <label className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-amber-950">
            <input
              type="checkbox"
              checked={paymentConfirmed}
              onChange={(e) => setPaymentConfirmed(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#047857]"
            />
            <span>
              {tr(t.admin.confirmCheckboxText, {
                amount: formatTZS(approvePlanPrice * durationMonths),
              })}
            </span>
          </label>

          <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={() => setApproveTarget(null)}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700"
            >
              {t.common.cancel}
            </button>
            <button
              type="submit"
              disabled={approving || !paymentConfirmed}
              className="rounded-lg bg-[#047857] px-5 py-2 text-sm font-semibold text-white hover:bg-[#065f46] disabled:opacity-60"
            >
              {approving ? t.common.approving : t.admin.approveActivateBtn}
            </button>
          </div>
        </form>
      </Modal>

      {/* Reject Modal */}
      <Modal
        open={Boolean(rejectTarget)}
        title={t.admin.rejectModalTitle}
        subtitle={rejectTarget ? `${rejectTarget.name} (${rejectTarget.ownerEmail})` : ''}
        onClose={() => setRejectTarget(null)}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleRejectSubmit} className="space-y-4">
          {modalError && <AlertBanner type="error" message={modalError} />}
          <p className="text-sm text-slate-600">{t.admin.rejectModalDesc}</p>
          <div>
            <label htmlFor="adm-reject-reason" className={labelClass}>
              {t.admin.rejectReasonLabel}{' '}
              <span className="font-normal text-slate-500">{t.common.optional}</span>
            </label>
            <input
              id="adm-reject-reason"
              type="text"
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder={t.admin.rejectReasonPlaceholder}
              className={inputClass}
            />
          </div>
          <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={() => setRejectTarget(null)}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700"
            >
              {t.common.cancel}
            </button>
            <button
              type="submit"
              disabled={rejecting}
              className="rounded-lg bg-red-700 px-5 py-2 text-sm font-semibold text-white hover:bg-red-800 disabled:opacity-60"
            >
              {rejecting ? t.common.rejecting : t.admin.rejectRequestBtn}
            </button>
          </div>
        </form>
      </Modal>

      {/* Verify Submitted Payment Modal (HaloPesa / Pending row) */}
      <Modal
        open={Boolean(verifyPaymentTarget)}
        title={language === 'sw' ? 'Thibitisha Malipo ya Mteja' : 'Verify Customer Payment'}
        subtitle={
          verifyPaymentTarget
            ? `${verifyPaymentTarget.businessName} · ${formatPlanName(verifyPaymentTarget.planCode)}`
            : ''
        }
        onClose={() => setVerifyPaymentTarget(null)}
        maxWidth="max-w-lg"
      >
        {verifyPaymentTarget && (
          <form onSubmit={handleVerifyPaymentSubmit} className="space-y-4">
            {modalError && <AlertBanner type="error" message={modalError} />}

            <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500">{language === 'sw' ? 'Mmiliki' : 'Owner'}</span>
                <span className="font-semibold text-[#0B1F3A]">
                  {verifyPaymentTarget.ownerName || verifyPaymentTarget.ownerEmail}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500">{language === 'sw' ? 'Njia & Simu' : 'Method & Phone'}</span>
                <span className="font-mono font-semibold text-[#0B1F3A]">
                  {formatPaymentMethod(verifyPaymentTarget.paymentMethod)}
                  {verifyPaymentTarget.mobileNumber ? ` · ${verifyPaymentTarget.mobileNumber}` : ''}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500">{language === 'sw' ? 'Kumbukumbu ya SMS' : 'SMS Reference'}</span>
                <span className="font-mono font-bold text-[#0B1F3A]">
                  {verifyPaymentTarget.paymentReference || '—'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500">{language === 'sw' ? 'Mpango & Muda' : 'Plan & Duration'}</span>
                <span className="font-semibold text-[#047857]">
                  {formatPlanName(verifyPaymentTarget.planCode)} ·{' '}
                  {formatDurationOption(verifyPaymentTarget.durationMonths ?? 1)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 border-t border-slate-200 pt-2">
                <span className="text-sm font-medium text-slate-600">{t.admin.verifiedAmount}</span>
                <span className="font-mono text-lg font-bold text-[#0B1F3A] tabular-nums">
                  {formatTZS(verifyPaymentTarget.amountTzs)}
                </span>
              </div>
            </div>

            <div>
              <label htmlFor="adm-verify-pay-notes" className={labelClass}>
                {t.admin.verificationNotes}{' '}
                <span className="font-normal text-slate-500">{t.common.optional}</span>
              </label>
              <input
                id="adm-verify-pay-notes"
                type="text"
                value={verifyPaymentNotes}
                onChange={(e) => setVerifyPaymentNotes(e.target.value)}
                placeholder={
                  language === 'sw'
                    ? 'mf. Imeonekana kwenye SMS ya HaloPesa 0616085714'
                    : 'e.g. Confirmed in HaloPesa SMS 0616085714'
                }
                className={inputClass}
              />
            </div>

            <label className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-amber-950">
              <input
                type="checkbox"
                checked={verifyPaymentConfirmed}
                onChange={(e) => setVerifyPaymentConfirmed(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#047857]"
              />
              <span>
                {language === 'sw'
                  ? `Ninathibitisha kuwa nimepokea ${formatTZS(verifyPaymentTarget.amountTzs)} yenye kumbukumbu "${verifyPaymentTarget.paymentReference}" kwenye HaloPesa (0616085714) na mpango wa mteja uwashwe sasa.`
                  : `I confirm I have received ${formatTZS(verifyPaymentTarget.amountTzs)} with reference "${verifyPaymentTarget.paymentReference}" and authorize activating the customer plan now.`}
              </span>
            </label>

            <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={() => setVerifyPaymentTarget(null)}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700"
              >
                {t.common.cancel}
              </button>
              <button
                type="submit"
                disabled={verifyingPayment || !verifyPaymentConfirmed}
                className="rounded-lg bg-[#047857] px-5 py-2 text-sm font-semibold text-white hover:bg-[#065f46] disabled:opacity-60"
              >
                {verifyingPayment
                  ? t.common.approving
                  : language === 'sw'
                    ? 'Thibitisha & Washa Mpango'
                    : 'Verify & Activate Plan'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Reject Submitted Payment Modal */}
      <Modal
        open={Boolean(rejectPaymentTarget)}
        title={language === 'sw' ? 'Kataa Ombi la Malipo' : 'Reject Payment Request'}
        subtitle={
          rejectPaymentTarget
            ? `${rejectPaymentTarget.businessName} · SMS: ${rejectPaymentTarget.paymentReference || '—'}`
            : ''
        }
        onClose={() => setRejectPaymentTarget(null)}
        maxWidth="max-w-md"
      >
        {rejectPaymentTarget && (
          <form onSubmit={handleRejectPaymentSubmit} className="space-y-4">
            {modalError && <AlertBanner type="error" message={modalError} />}
            <p className="text-sm text-slate-600">
              {language === 'sw'
                ? 'Mteja atapata taarifa kwenye kengele ya arifa na atabaki kwenye mpango wake wa sasa bila mabadiliko.'
                : 'The customer will receive an alert notification and remain on their current plan.'}
            </p>
            <div>
              <label htmlFor="adm-reject-pay-reason" className={labelClass}>
                {t.admin.rejectReasonLabel}{' '}
                <span className="font-normal text-slate-500">{t.common.optional}</span>
              </label>
              <input
                id="adm-reject-pay-reason"
                type="text"
                value={rejectPaymentReason}
                onChange={(e) => setRejectPaymentReason(e.target.value)}
                placeholder={
                  language === 'sw'
                    ? 'mf. Kumbukumbu ya SMS haijaonekana kwenye HaloPesa'
                    : 'e.g. SMS reference not found in HaloPesa statement'
                }
                className={inputClass}
              />
            </div>
            <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={() => setRejectPaymentTarget(null)}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700"
              >
                {t.common.cancel}
              </button>
              <button
                type="submit"
                disabled={rejectingPayment}
                className="rounded-lg bg-red-700 px-5 py-2 text-sm font-semibold text-white hover:bg-red-800 disabled:opacity-60"
              >
                {rejectingPayment
                  ? t.common.rejecting
                  : language === 'sw'
                    ? 'Kataa Malipo'
                    : 'Reject Payment'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Edit Business Modal */}
      <Modal
        open={Boolean(editBizTarget)}
        title={language === 'sw' ? 'Hariri Taarifa za Biashara' : 'Edit Business Details'}
        subtitle={editBizTarget ? `${editBizTarget.name} (${editBizTarget.ownerEmail})` : ''}
        onClose={() => setEditBizTarget(null)}
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleEditBizSubmit} className="space-y-4">
          {modalError && <AlertBanner type="error" message={modalError} />}
          <div>
            <label htmlFor="adm-biz-name" className={labelClass}>
              {language === 'sw' ? 'Jina la Biashara' : 'Business Name'}
            </label>
            <input
              id="adm-biz-name"
              type="text"
              required
              value={editBizForm.name}
              onChange={(e) => setEditBizForm((f) => ({ ...f, name: e.target.value }))}
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="adm-biz-category" className={labelClass}>
              {language === 'sw' ? 'Aina ya Biashara' : 'Category'}
            </label>
            <select
              id="adm-biz-category"
              value={editBizForm.category}
              onChange={(e) => setEditBizForm((f) => ({ ...f, category: e.target.value }))}
              className={inputClass}
            >
              {BUSINESS_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {formatBusinessCategory(cat)}
                </option>
              ))}
            </select>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="adm-biz-phone" className={labelClass}>
                {t.common.phone}
              </label>
              <input
                id="adm-biz-phone"
                type="text"
                value={editBizForm.phone}
                onChange={(e) => setEditBizForm((f) => ({ ...f, phone: e.target.value }))}
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="adm-biz-location" className={labelClass}>
                {language === 'sw' ? 'Mahali / Mkoa' : 'Location'}
              </label>
              <input
                id="adm-biz-location"
                type="text"
                value={editBizForm.location}
                onChange={(e) => setEditBizForm((f) => ({ ...f, location: e.target.value }))}
                className={inputClass}
              />
            </div>
          </div>
          <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={() => setEditBizTarget(null)}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700"
            >
              {t.common.cancel}
            </button>
            <button
              type="submit"
              disabled={savingBiz}
              className="rounded-lg bg-[#051328] px-5 py-2 text-sm font-semibold text-[#84CC16] hover:bg-[#0B1F3A] disabled:opacity-60"
            >
              {savingBiz
                ? language === 'sw'
                  ? 'Inahifadhi...'
                  : 'Saving...'
                : language === 'sw'
                  ? 'Hifadhi Mabadiliko'
                  : 'Save Changes'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Manage Business Subscription Modal */}
      <Modal
        open={Boolean(manageSubTarget)}
        title={language === 'sw' ? 'Dhibiti Mpango wa Biashara' : 'Manage Business Subscription'}
        subtitle={
          manageSubTarget ? `${manageSubTarget.name} · ${manageSubTarget.ownerEmail}` : ''
        }
        onClose={() => setManageSubTarget(null)}
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleManageSubSubmit} className="space-y-4">
          {modalError && <AlertBanner type="error" message={modalError} />}
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="adm-sub-plan" className={labelClass}>
                {t.admin.colPlan}
              </label>
              <select
                id="adm-sub-plan"
                value={manageSubForm.planCode}
                onChange={(e) => {
                  const nextPlan = e.target.value as PlanCode;
                  setManageSubForm((f) => ({
                    ...f,
                    planCode: nextPlan,
                    durationMonths: nextPlan === 'free' ? 0 : f.durationMonths || 1,
                  }));
                }}
                className={inputClass}
              >
                {SUBSCRIPTION_PLANS.map((plan) => (
                  <option key={plan.code} value={plan.code}>
                    {formatPlanName(plan.code)} ({formatTZS(plan.priceTzs)})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="adm-sub-status" className={labelClass}>
                {t.common.status}
              </label>
              <select
                id="adm-sub-status"
                value={manageSubForm.status}
                onChange={(e) =>
                  setManageSubForm((f) => ({
                    ...f,
                    status: e.target.value as 'active' | 'suspended' | 'expired',
                  }))
                }
                className={inputClass}
              >
                <option value="active">{formatSubStatus('active')}</option>
                <option value="suspended">{formatSubStatus('suspended')}</option>
                <option value="expired">{formatSubStatus('expired')}</option>
              </select>
            </div>
          </div>

          {manageSubForm.planCode !== 'free' && (
            <div>
              <label htmlFor="adm-sub-months" className={labelClass}>
                {t.admin.billingPeriod}
              </label>
              <select
                id="adm-sub-months"
                value={manageSubForm.durationMonths}
                onChange={(e) =>
                  setManageSubForm((f) => ({ ...f, durationMonths: Number(e.target.value) }))
                }
                className={inputClass}
              >
                <option value={0}>
                  {language === 'sw' ? 'Usibadili tarehe ya mwisho' : 'Keep current expiry'}
                </option>
                {[1, 3, 6, 12].map((m) => (
                  <option key={m} value={m}>
                    {formatDurationOption(m)}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label htmlFor="adm-sub-notes" className={labelClass}>
              {language === 'sw' ? 'Maelezo ya mabadiliko' : 'Change notes'}{' '}
              <span className="font-normal text-slate-500">{t.common.optional}</span>
            </label>
            <input
              id="adm-sub-notes"
              type="text"
              value={manageSubForm.notes}
              onChange={(e) => setManageSubForm((f) => ({ ...f, notes: e.target.value }))}
              placeholder={
                language === 'sw'
                  ? 'mf. Imewashwa moja kwa moja na Admin'
                  : 'e.g. Manually updated by Admin'
              }
              className={inputClass}
            />
          </div>

          <label className="flex items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
            <input
              type="checkbox"
              checked={manageSubForm.clearPending}
              onChange={(e) =>
                setManageSubForm((f) => ({ ...f, clearPending: e.target.checked }))
              }
              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#047857]"
            />
            <span>
              {language === 'sw'
                ? 'Futa ombi la mpango linalosubiri (na uweke malipo ya mwisho yanayosubiri kuwa Yamethibitishwa ikiwa mpango ni wa kulipia).'
                : 'Clear any pending upgrade request (and mark the latest pending payment as verified if activating a paid plan).'}
            </span>
          </label>

          <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={() => setManageSubTarget(null)}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700"
            >
              {t.common.cancel}
            </button>
            <button
              type="submit"
              disabled={savingSub}
              className="rounded-lg bg-[#047857] px-5 py-2 text-sm font-semibold text-white hover:bg-[#065f46] disabled:opacity-60"
            >
              {savingSub
                ? language === 'sw'
                  ? 'Inahifadhi...'
                  : 'Saving...'
                : language === 'sw'
                  ? 'Hifadhi Mpango'
                  : 'Save Plan'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Business Confirm Modal */}
      <Modal
        open={Boolean(deleteBizTarget)}
        title={language === 'sw' ? 'Futa Biashara' : 'Delete Business'}
        subtitle={deleteBizTarget ? `${deleteBizTarget.name} (${deleteBizTarget.ownerEmail})` : ''}
        onClose={() => setDeleteBizTarget(null)}
        maxWidth="max-w-md"
      >
        <div className="space-y-4">
          {modalError && <AlertBanner type="error" message={modalError} />}
          <p className="text-sm text-slate-600">
            {language === 'sw'
              ? 'Je, una uhakika unataka kufuta biashara hii pamoja na bidhaa, mauzo, wateja, madeni na malipo yake yote? Hatua hii haiwezi kurudishwa.'
              : 'Are you sure you want to permanently delete this business along with all its products, sales, customers, debts, and payment history? This cannot be undone.'}
          </p>
          <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={() => setDeleteBizTarget(null)}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700"
            >
              {t.common.cancel}
            </button>
            <button
              type="button"
              disabled={deletingBiz}
              onClick={() => void handleDeleteBizConfirm()}
              className="rounded-lg bg-red-700 px-5 py-2 text-sm font-semibold text-white hover:bg-red-800 disabled:opacity-60"
            >
              {deletingBiz
                ? language === 'sw'
                  ? 'Inafuta...'
                  : 'Deleting...'
                : language === 'sw'
                  ? 'Futa Kabisa'
                  : 'Delete Permanently'}
            </button>
          </div>
        </div>
      </Modal>

      {/* Edit User Modal */}
      <Modal
        open={Boolean(editUserTarget)}
        title={language === 'sw' ? 'Hariri Mtumiaji' : 'Edit User'}
        subtitle={editUserTarget?.email ?? ''}
        onClose={() => setEditUserTarget(null)}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleEditUserSubmit} className="space-y-4">
          {modalError && <AlertBanner type="error" message={modalError} />}
          <div>
            <label htmlFor="adm-user-name" className={labelClass}>
              {language === 'sw' ? 'Jina Kamili' : 'Full Name'}
            </label>
            <input
              id="adm-user-name"
              type="text"
              value={editUserForm.fullName}
              onChange={(e) => setEditUserForm((f) => ({ ...f, fullName: e.target.value }))}
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="adm-user-phone" className={labelClass}>
              {t.common.phone}
            </label>
            <input
              id="adm-user-phone"
              type="text"
              value={editUserForm.phone}
              onChange={(e) => setEditUserForm((f) => ({ ...f, phone: e.target.value }))}
              placeholder="07xx xxx xxx"
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="adm-user-lang" className={labelClass}>
              {language === 'sw' ? 'Lugha' : 'Preferred Language'}
            </label>
            <select
              id="adm-user-lang"
              value={editUserForm.preferredLanguage}
              onChange={(e) =>
                setEditUserForm((f) => ({
                  ...f,
                  preferredLanguage: e.target.value === 'en' ? 'en' : 'sw',
                }))
              }
              className={inputClass}
            >
              <option value="sw">Kiswahili (SW)</option>
              <option value="en">English (EN)</option>
            </select>
          </div>
          <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={() => setEditUserTarget(null)}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700"
            >
              {t.common.cancel}
            </button>
            <button
              type="submit"
              disabled={savingUser}
              className="rounded-lg bg-[#051328] px-5 py-2 text-sm font-semibold text-[#84CC16] hover:bg-[#0B1F3A] disabled:opacity-60"
            >
              {savingUser
                ? language === 'sw'
                  ? 'Inahifadhi...'
                  : 'Saving...'
                : language === 'sw'
                  ? 'Hifadhi'
                  : 'Save'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete User Confirm Modal */}
      <Modal
        open={Boolean(deleteUserTarget)}
        title={language === 'sw' ? 'Futa Mtumiaji' : 'Delete User'}
        subtitle={
          deleteUserTarget
            ? `${deleteUserTarget.fullName || deleteUserTarget.email} (${deleteUserTarget.email})`
            : ''
        }
        onClose={() => setDeleteUserTarget(null)}
        maxWidth="max-w-md"
      >
        <div className="space-y-4">
          {modalError && <AlertBanner type="error" message={modalError} />}
          <p className="text-sm text-slate-600">
            {language === 'sw'
              ? 'Je, una uhakika unataka kufuta akaunti hii ya mtumiaji kwenye database (pamoja na biashara zake zote ikiwa anamiliki biashara)?'
              : 'Are you sure you want to delete this user record from the database (along with any business they own)?'}
          </p>
          <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={() => setDeleteUserTarget(null)}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700"
            >
              {t.common.cancel}
            </button>
            <button
              type="button"
              disabled={deletingUser}
              onClick={() => void handleDeleteUserConfirm()}
              className="rounded-lg bg-red-700 px-5 py-2 text-sm font-semibold text-white hover:bg-red-800 disabled:opacity-60"
            >
              {deletingUser
                ? language === 'sw'
                  ? 'Inafuta...'
                  : 'Deleting...'
                : language === 'sw'
                  ? 'Futa Kabisa'
                  : 'Delete Permanently'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

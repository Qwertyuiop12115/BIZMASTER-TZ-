/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import { auth, logOut } from './lib/firebase';
import {
  api,
  notifyNotificationsChanged,
  type BusinessRecord,
  type SubscriptionRecord,
  type UserProfile,
} from './lib/api';
import {
  clearUserOfflineCache,
  OFFLINE_SYNC_EVENT,
  syncOfflineQueue,
  type OfflineSyncResult,
} from './lib/offlineCache';
import { LandingPage } from './components/LandingPage';
import { AuthPage } from './components/AuthPage';
import { BusinessSetupPage } from './components/BusinessSetupPage';
import { AppShell, type NavSection } from './components/AppShell';
import { DashboardView } from './components/DashboardView';
import { ProductsView } from './components/ProductsView';
import { SalesView } from './components/SalesView';
import { ExpensesView } from './components/ExpensesView';
import { CustomersView } from './components/CustomersView';
import { DebtsView } from './components/DebtsView';
import { SuppliersView } from './components/SuppliersView';
import { ReportsView } from './components/ReportsView';
import { BizmasterAiView } from './components/BizmasterAiView';
import { TutorialsView } from './components/TutorialsView';
import { SubscriptionView } from './components/SubscriptionView';
import { SettingsView } from './components/SettingsView';
import { AdminDashboard } from './components/AdminDashboard';
import { PrivacyPolicyPage } from './components/PrivacyPolicyPage';
import { AlertBanner } from './components/UiPrimitives';
import { BizmasterLogo } from './components/Logo';
import { OfflineIndicator } from './components/OfflineIndicator';
import { LanguageWelcomeModal } from './components/LanguageWelcomeModal';
import { useI18n } from './lib/i18nContext';

type PublicView = 'landing' | 'login' | 'register';

export default function App() {
  const { t, syncUserLanguage, formatServerMessage } = useI18n();
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [publicView, setPublicView] = useState<PublicView>('landing');

  const [sessionLoading, setSessionLoading] = useState(false);
  const [sessionError, setSessionError] = useState<string | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [business, setBusiness] = useState<BusinessRecord | null>(null);
  const [subscription, setSubscription] = useState<SubscriptionRecord | null>(null);
  const [productCount, setProductCount] = useState(0);

  const [activeSection, setActiveSection] = useState<NavSection>(() => {
    if (typeof window === 'undefined') return 'dashboard';
    const param = new URLSearchParams(window.location.search).get('section');
    const allowed: NavSection[] = [
      'dashboard',
      'products',
      'sales',
      'expenses',
      'customers',
      'debts',
      'suppliers',
      'reports',
      'ai',
      'tutorials',
      'subscription',
      'settings',
    ];
    return param && (allowed as string[]).includes(param) ? (param as NavSection) : 'dashboard';
  });
  const [memberRole, setMemberRole] = useState<'owner' | 'cashier'>('owner');
  const isAdminUrl = () => {
    if (typeof window === 'undefined') return false;
    const p = window.location.pathname;
    if (p === '/admin' || p.startsWith('/admin/')) return true;
    const params = new URLSearchParams(window.location.search);
    if (params.get('admin') === '1' || params.get('admin') === 'true') return true;
    return window.location.hash === '#admin' || window.location.hash.startsWith('#admin/');
  };

  const [isAdmin, setIsAdmin] = useState(false);
  const [adminViewOpen, setAdminViewOpen] = useState<boolean>(() => isAdminUrl());
  const [pathname, setPathname] = useState<string>(() =>
    typeof window !== 'undefined' ? window.location.pathname : '/',
  );

  const navigatePath = useCallback((nextPath: string) => {
    if (typeof window !== 'undefined' && window.location.pathname !== nextPath) {
      window.history.pushState({}, '', nextPath);
    }
    setPathname(nextPath);
  }, []);

  const openAdminConsole = useCallback(() => {
    setAdminViewOpen(true);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.set('admin', '1');
      window.history.pushState({}, '', `${url.pathname}${url.search}${url.hash}`);
    }
  }, []);

  const closeAdminConsole = useCallback(() => {
    setAdminViewOpen(false);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.delete('admin');
      if (url.hash === '#admin' || url.hash.startsWith('#admin/')) {
        url.hash = '';
      }
      const nextPath =
        url.pathname === '/admin' || url.pathname.startsWith('/admin/') ? '/' : url.pathname;
      window.history.pushState({}, '', `${nextPath}${url.search}${url.hash}`);
      setPathname(nextPath);
    }
  }, []);

  useEffect(() => {
    const onLocationChange = () => {
      setPathname(window.location.pathname);
      setAdminViewOpen(isAdminUrl());
    };
    window.addEventListener('popstate', onLocationChange);
    window.addEventListener('hashchange', onLocationChange);
    return () => {
      window.removeEventListener('popstate', onLocationChange);
      window.removeEventListener('hashchange', onLocationChange);
    };
  }, []);

  const isAdminRoute = adminViewOpen || pathname === '/admin' || pathname.startsWith('/admin/');
  const isPrivacyRoute = pathname === '/privacy' || pathname.startsWith('/privacy/');

  const loadSession = useCallback(async (pendingFullName?: string, pendingPhone?: string) => {
    setSessionLoading(true);
    setSessionError(null);
    try {
      if (pendingFullName && pendingFullName.trim().length >= 2) {
        await api
          .updateProfile(pendingFullName.trim(), pendingPhone?.trim() || undefined)
          .catch(() => undefined);
      }
      const data = await api.getMe();
      setUserProfile(data.user);
      setBusiness(data.business);
      setSubscription(data.subscription);
      setProductCount(data.usage?.productCount ?? 0);
      setMemberRole(data.memberRole === 'cashier' ? 'cashier' : 'owner');
      const adminFlag = Boolean(data.isAdmin);
      setIsAdmin(adminFlag);
      if (adminFlag && !data.business) {
        setAdminViewOpen(true);
      }
      if (data.user?.preferredLanguage) {
        syncUserLanguage(data.user.preferredLanguage);
      }
      if (data.business && (typeof navigator === 'undefined' || navigator.onLine)) {
        void api.warmOfflineCache();
      }
    } catch (err) {
      setSessionError(
        err instanceof Error ? formatServerMessage(err.message) : t.common.unableToConnect,
      );
    } finally {
      setSessionLoading(false);
    }
  }, [syncUserLanguage, formatServerMessage, t.common.unableToConnect]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (user) {
        void loadSession();
        if (typeof navigator === 'undefined' || navigator.onLine) {
          void syncOfflineQueue(user.uid);
        }
      } else {
        setUserProfile(null);
        setBusiness(null);
        setSubscription(null);
        setProductCount(0);
        setMemberRole('owner');
        setIsAdmin(false);
        setActiveSection('dashboard');
      }
    });
    return () => unsubscribe();
  }, [loadSession]);

  useEffect(() => {
    const uid = firebaseUser?.uid;
    if (!uid) return;

    const handleOnline = async () => {
      await syncOfflineQueue(uid);
      void loadSession();
    };
    const handleSyncDone = (event: Event) => {
      const detail = (event as CustomEvent<OfflineSyncResult>).detail;
      if (detail && detail.synced > 0) {
        notifyNotificationsChanged();
      }
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener(OFFLINE_SYNC_EVENT, handleSyncDone);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener(OFFLINE_SYNC_EVENT, handleSyncDone);
    };
  }, [firebaseUser?.uid, loadSession]);

  const handleLogout = async () => {
    const uid = firebaseUser?.uid;
    clearUserOfflineCache(uid);
    await logOut();
    setPublicView('landing');
    setActiveSection('dashboard');
    setMemberRole('owner');
    setIsAdmin(false);
    setAdminViewOpen(false);
    if (isAdminRoute) {
      navigatePath('/');
    }
  };

  // Public Privacy Policy route (always accessible for Google Play Store review)
  if (isPrivacyRoute) {
    return <PrivacyPolicyPage onBack={() => navigatePath('/')} />;
  }

  if (!authReady || (firebaseUser && sessionLoading && !userProfile && !sessionError)) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-white px-4">
        <BizmasterLogo />
        <p className="mt-4 text-sm text-slate-600">{t.common.loadingWorkspace}</p>
      </div>
    );
  }

  // Signed out -> /admin prompts login; otherwise Landing or Auth views
  if (!firebaseUser) {
    if (isAdminRoute) {
      return (
        <AuthPage
          mode="login"
          onSwitchMode={() => undefined}
          onBackHome={() => {
            navigatePath('/');
            setPublicView('landing');
          }}
          onAuthComplete={async (fullName, phone) => {
            await loadSession(fullName, phone);
          }}
        />
      );
    }
    if (publicView === 'login' || publicView === 'register') {
      return (
        <>
          <AuthPage
            mode={publicView}
            onSwitchMode={(next) => setPublicView(next)}
            onBackHome={() => setPublicView('landing')}
            onAuthComplete={async (fullName, phone) => {
              await loadSession(fullName, phone);
            }}
          />
          <LanguageWelcomeModal />
        </>
      );
    }
    return (
      <>
        <LandingPage
          onNavigateAuth={(mode) => {
            setPublicView(mode);
            window.scrollTo({ top: 0, behavior: 'auto' });
          }}
        />
        <LanguageWelcomeModal />
      </>
    );
  }

  // Dedicated server-authorized /admin route (works even if admin has no shop profile)
  if (isAdminRoute) {
    return (
      <AdminDashboard
        hasBusiness={Boolean(business && subscription)}
        onBackToApp={(targetSection) => {
          if (targetSection) {
            setActiveSection(targetSection);
          }
          closeAdminConsole();
        }}
        onLogout={() => void handleLogout()}
      />
    );
  }

  // Error loading workspace session
  if (sessionError && !userProfile) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
        <div className="w-full max-w-md space-y-4 rounded-xl border border-slate-200 bg-white p-6">
          <BizmasterLogo />
          <AlertBanner type="error" message={sessionError} />
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => void loadSession()}
              className="flex-1 rounded-lg bg-[#047857] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#065f46]"
            >
              {t.common.retry}
            </button>
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              {t.common.logout}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Signed in, no business set up yet -> Business Setup flow
  if (!business || !subscription) {
    return (
      <BusinessSetupPage
        userEmail={userProfile?.email || firebaseUser.email || ''}
        userName={userProfile?.fullName || firebaseUser.displayName || ''}
        userPhone={userProfile?.phone || ''}
        isAdmin={isAdmin}
        onOpenAdmin={openAdminConsole}
        onComplete={(newBiz, newSub) => {
          setBusiness(newBiz);
          setSubscription(newSub);
          setActiveSection('dashboard');
        }}
        onLogout={() => void handleLogout()}
      />
    );
  }

  const safeUser: UserProfile = userProfile ?? {
    id: 0,
    uid: firebaseUser.uid,
    email: firebaseUser.email ?? '',
    fullName: firebaseUser.displayName ?? '',
    createdAt: new Date().toISOString(),
  };

  const isCashier = memberRole === 'cashier';
  const ownerOnlySections = new Set<NavSection>([
    'reports',
    'ai',
    'subscription',
    'settings',
  ]);
  const safeSelectSection = (sec: NavSection) => {
    if (isCashier && ownerOnlySections.has(sec)) {
      setActiveSection('dashboard');
      return;
    }
    setActiveSection(sec);
    if (sec === 'subscription') {
      void loadSession();
    }
  };
  const effectiveSection: NavSection =
    isCashier && ownerOnlySections.has(activeSection) ? 'dashboard' : activeSection;

  return (
    <AppShell
      activeSection={effectiveSection}
      onSelectSection={safeSelectSection}
      user={safeUser}
      business={business}
      subscription={subscription}
      memberRole={memberRole}
      isAdmin={isAdmin}
      onOpenAdmin={openAdminConsole}
      onLogout={() => void handleLogout()}
    >
      {effectiveSection === 'dashboard' && (
        <DashboardView
          onNavigate={safeSelectSection}
          businessName={business.name}
          businessPhone={business.phone}
          memberRole={memberRole}
        />
      )}
      {effectiveSection === 'products' && (
        <ProductsView
          memberRole={memberRole}
          onOpenSubscription={() => safeSelectSection('subscription')}
        />
      )}
      {effectiveSection === 'sales' && (
        <SalesView business={business} memberRole={memberRole} />
      )}
      {effectiveSection === 'expenses' && <ExpensesView />}
      {effectiveSection === 'customers' && <CustomersView />}
      {effectiveSection === 'debts' && <DebtsView business={business} />}
      {effectiveSection === 'suppliers' && <SuppliersView />}
      {!isCashier && effectiveSection === 'reports' && (
        <ReportsView business={business} />
      )}
      {!isCashier && effectiveSection === 'ai' && <BizmasterAiView />}
      {effectiveSection === 'tutorials' && (
        <TutorialsView
          isAdmin={isAdmin}
          onNavigate={safeSelectSection}
        />
      )}
      {!isCashier && effectiveSection === 'subscription' && (
        <SubscriptionView
          subscription={subscription}
          productCount={productCount}
          onSubscriptionUpdated={(sub) => setSubscription(sub)}
        />
      )}
      {!isCashier && effectiveSection === 'settings' && (
        <SettingsView
          user={safeUser}
          business={business}
          onUpdated={(nextUser, nextBiz) => {
            setUserProfile(nextUser);
            setBusiness(nextBiz);
          }}
        />
      )}
      <OfflineIndicator uid={firebaseUser?.uid} />
    </AppShell>
  );
}

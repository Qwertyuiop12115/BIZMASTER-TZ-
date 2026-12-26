import { useState, type ReactNode } from 'react';
import {
  BarChart3,
  CreditCard,
  GraduationCap,
  HandCoins,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  Receipt,
  Settings,
  ShieldCheck,
  Sparkles,
  Truck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { BizmasterLogo } from './Logo';
import { LanguageSelector } from './LanguageSelector';
import { NotificationBell } from './NotificationBell';
import { PWAInstallButton } from './PWAInstallButton';
import type { BusinessRecord, SubscriptionRecord, UserProfile } from '../lib/api';
import { type PlanCode } from '../shared/plans';
import { useI18n } from '../lib/i18nContext';

export type NavSection =
  | 'dashboard'
  | 'products'
  | 'sales'
  | 'expenses'
  | 'customers'
  | 'debts'
  | 'suppliers'
  | 'reports'
  | 'ai'
  | 'tutorials'
  | 'subscription'
  | 'settings';

const NAV_ITEMS: { id: NavSection; icon: typeof LayoutDashboard }[] = [
  { id: 'dashboard', icon: LayoutDashboard },
  { id: 'products', icon: Package },
  { id: 'sales', icon: Receipt },
  { id: 'expenses', icon: Wallet },
  { id: 'customers', icon: Users },
  { id: 'debts', icon: HandCoins },
  { id: 'suppliers', icon: Truck },
  { id: 'reports', icon: BarChart3 },
  { id: 'ai', icon: Sparkles },
  { id: 'tutorials', icon: GraduationCap },
  { id: 'subscription', icon: CreditCard },
  { id: 'settings', icon: Settings },
];

interface AppShellProps {
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
  user: UserProfile;
  business: BusinessRecord;
  subscription: SubscriptionRecord;
  memberRole?: 'owner' | 'cashier';
  isAdmin?: boolean;
  onOpenAdmin?: () => void;
  onLogout: () => void;
  children: ReactNode;
}

const OWNER_ONLY_SECTIONS = new Set<NavSection>([
  'reports',
  'ai',
  'subscription',
  'settings',
]);

export function AppShell({
  activeSection,
  onSelectSection,
  user,
  business,
  subscription,
  memberRole = 'owner',
  isAdmin = false,
  onOpenAdmin,
  onLogout,
  children,
}: AppShellProps) {
  const { language, t, tr, formatPlanName } = useI18n();
  const isSw = language === 'sw';
  const isCashier = memberRole === 'cashier';
  const visibleNavItems = isCashier
    ? NAV_ITEMS.filter((item) => !OWNER_ONLY_SECTIONS.has(item.id))
    : NAV_ITEMS;
  const [drawerOpen, setDrawerOpen] = useState(false);
  const currentPlanName = formatPlanName(subscription.planCode as PlanCode);
  const navLabelMap: Record<NavSection, string> = {
    dashboard: t.nav.dashboard,
    products: t.nav.products,
    sales: t.nav.sales,
    expenses: t.nav.expenses,
    customers: t.nav.customers,
    debts: t.nav.debts,
    suppliers: t.nav.suppliers,
    reports: t.nav.reports,
    ai: t.nav.ai,
    tutorials: t.nav.tutorials,
    subscription: t.nav.subscription,
    settings: t.nav.settings,
  };
  const activeLabel = navLabelMap[activeSection] ?? t.nav.dashboard;

  const handleNav = (id: NavSection) => {
    onSelectSection(id);
    setDrawerOpen(false);
  };

  const SidebarContent = (
    <div className="flex h-full flex-col bg-[#0B1F3A] text-slate-200">
      <div className="flex h-16 items-center justify-between border-b border-white/10 px-5">
        <BizmasterLogo variant="light" />
        <button
          type="button"
          onClick={() => setDrawerOpen(false)}
          className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 lg:hidden"
          aria-label={t.nav.closeSidebar}
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Business summary */}
      <div className="border-b border-white/10 px-5 py-4">
        <div className="flex items-center gap-3">
          {business.logoDataUrl ? (
            <img
              src={business.logoDataUrl}
              alt={tr(t.nav.businessLogoAlt, { name: business.name })}
              className="h-9 w-9 shrink-0 rounded-lg border border-white/15 object-cover"
            />
          ) : (
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#059669] font-display text-sm font-bold text-white">
              {business.name.slice(0, 2).toUpperCase()}
            </div>
          )}
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-white">{business.name}</p>
            <p className="truncate text-xs text-slate-400">
              {isCashier
                ? isSw
                  ? 'Muuzaji / Cashier'
                  : 'Cashier'
                : `${currentPlanName} · ${t.common.currency}`}
            </p>
          </div>
        </div>
      </div>

      {/* 9 Main Navigation Items */}
      <nav aria-label={t.nav.workspaceNav} className="flex-1 overflow-y-auto px-3 py-4">
        <ul className="space-y-1">
          {visibleNavItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeSection === item.id;
            return (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => handleNav(item.id)}
                  className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                    isActive
                      ? 'bg-[#047857] text-white'
                      : 'text-slate-300 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{navLabelMap[item.id]}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </nav>

      {/* Item 10: Install App, optional Admin shortcut, and Logout */}
      <div className="space-y-1 border-t border-white/10 p-3">
        <PWAInstallButton variant="sidebar" onAction={() => setDrawerOpen(false)} />
        {!isCashier && isAdmin && onOpenAdmin && (
          <button
            type="button"
            onClick={() => {
              setDrawerOpen(false);
              onOpenAdmin();
            }}
            className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-emerald-300 transition-colors hover:bg-white/10 hover:text-emerald-200 whitespace-nowrap"
          >
            <ShieldCheck className="h-4 w-4 shrink-0" />
            <span>{t.nav.adminDashboard}</span>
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

  return (
    <div className="min-h-screen bg-slate-50 lg:flex">
      {/* Desktop sidebar */}
      <aside className="hidden w-64 shrink-0 lg:sticky lg:top-0 lg:block lg:h-screen print:hidden">
        {SidebarContent}
      </aside>

      {/* Mobile drawer */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden"
          role="dialog"
          aria-modal="true"
        >
          <div
            className="fixed inset-0 bg-[#061325]/60"
            onClick={() => setDrawerOpen(false)}
          />
          <aside className="relative z-10 w-64 max-w-[80vw] shrink-0">
            {SidebarContent}
          </aside>
        </div>
      )}

      {/* Main area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-2 sm:gap-4 border-b border-slate-200 bg-white px-3 sm:px-6 lg:px-8 print:hidden">
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-[#0B1F3A] lg:hidden"
              aria-label={t.nav.openMenu}
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-slate-500">
                <span className="hidden sm:inline">{business.name} / </span>
                <span className="font-semibold text-[#0B1F3A]">{activeLabel}</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <span className="hidden text-xs text-slate-500 lg:inline whitespace-nowrap">
              {user.fullName || user.email}
            </span>
            <NotificationBell />
            <LanguageSelector compact />
            {!isCashier && (
              <button
                type="button"
                onClick={() => onSelectSection('subscription')}
                className="hidden sm:inline-flex rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-[#0B1F3A] transition-colors hover:bg-slate-100 whitespace-nowrap shrink-0"
              >
                {currentPlanName}
              </button>
            )}
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 pb-24 sm:px-6 lg:px-8 lg:py-8 lg:pb-8 print:pb-6">
          {children}
        </main>

        {/* App-like mobile bottom navigation bar */}
        <nav
          aria-label={isSw ? 'Menyu ya chini ya haraka' : 'Quick mobile navigation'}
          className="fixed bottom-0 left-0 right-0 z-30 border-t border-slate-200 bg-white/95 backdrop-blur-sm lg:hidden print:hidden"
        >
          <div className="grid grid-cols-5">
            {[
              { id: 'dashboard' as NavSection, label: isSw ? 'Nyumbani' : 'Home', icon: LayoutDashboard },
              { id: 'sales' as NavSection, label: isSw ? 'Mauzo' : 'Sales', icon: Receipt },
              { id: 'products' as NavSection, label: isSw ? 'Bidhaa' : 'Stock', icon: Package },
              { id: 'debts' as NavSection, label: isSw ? 'Madeni' : 'Debts', icon: HandCoins },
            ].map((item) => {
              const Icon = item.icon;
              const isActive = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNav(item.id)}
                  className={`flex min-h-[60px] flex-col items-center justify-center gap-1 px-1 py-2 text-[11px] font-medium transition-colors ${
                    isActive ? 'text-[#047857]' : 'text-slate-500 hover:text-[#0B1F3A]'
                  }`}
                >
                  <Icon className={`h-5 w-5 ${isActive ? 'stroke-[2.25]' : ''}`} />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="flex min-h-[60px] flex-col items-center justify-center gap-1 px-1 py-2 text-[11px] font-medium text-slate-500 transition-colors hover:text-[#0B1F3A]"
            >
              <Menu className="h-5 w-5" />
              <span className="truncate">{isSw ? 'Zaidi' : 'More'}</span>
            </button>
          </div>
        </nav>
      </div>
    </div>
  );
}

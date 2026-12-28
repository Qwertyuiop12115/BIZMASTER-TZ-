import { useState, type ReactNode } from 'react';
import {
  BarChart3,
  CreditCard,
  GraduationCap,
  HandCoins,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageCircle,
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

  const supportWhatsappUrl = `https://wa.me/255616085714?text=${encodeURIComponent(
    `Habari BIZMASTER TZ, nahitaji msaada kuhusu akaunti yangu ya biashara "${business.name}".`,
  )}`;

  const SidebarContent = (
    <div className="flex h-full flex-col bg-[#051328] text-slate-200">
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
              className="h-10 w-10 shrink-0 rounded-xl border border-[#84CC16]/30 object-cover"
            />
          ) : (
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#84CC16] font-display text-sm font-extrabold text-[#051328]">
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

      {/* Main Navigation Items */}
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
                  className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition-colors whitespace-nowrap ${
                    isActive
                      ? 'bg-[#84CC16] text-[#051328] shadow-sm'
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

      {/* Bottom utilities: WhatsApp Support, Install App, Admin shortcut, and Logout */}
      <div className="space-y-1 border-t border-white/10 p-3">
        <a
          href={supportWhatsappUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium text-[#84CC16] transition-colors hover:bg-white/10 whitespace-nowrap"
        >
          <MessageCircle className="h-4 w-4 shrink-0" />
          <span>{isSw ? 'Msaada (WhatsApp)' : 'WhatsApp Support'}</span>
        </a>
        <PWAInstallButton variant="sidebar" onAction={() => setDrawerOpen(false)} />
        {!isCashier && isAdmin && onOpenAdmin && (
          <button
            type="button"
            onClick={() => {
              setDrawerOpen(false);
              onOpenAdmin();
            }}
            className="flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium text-emerald-300 transition-colors hover:bg-white/10 hover:text-emerald-200 whitespace-nowrap"
          >
            <ShieldCheck className="h-4 w-4 shrink-0" />
            <span>{t.nav.adminDashboard}</span>
          </button>
        )}
        <button
          type="button"
          onClick={onLogout}
          className="flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium text-slate-300 transition-colors hover:bg-white/10 hover:text-white whitespace-nowrap"
        >
          <LogOut className="h-4 w-4 shrink-0" />
          <span>{t.common.logout}</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F4F6FA] lg:flex">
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
            className="app-drawer-scrim fixed inset-0 bg-[#051328]/55 backdrop-blur-[2px]"
            onClick={() => setDrawerOpen(false)}
          />
          <aside className="app-drawer-panel pt-safe pb-safe relative z-10 w-72 max-w-[82vw] shrink-0 bg-[#051328] shadow-2xl">
            {SidebarContent}
          </aside>
        </div>
      )}

      {/* Main area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="pt-safe sticky top-0 z-30 border-b border-slate-200/70 bg-white/95 backdrop-blur-lg lg:bg-white/90 print:hidden">
          <div className="flex h-14 items-center justify-between gap-2 px-3 sm:h-16 sm:gap-4 sm:px-6 lg:px-8">
            <div className="flex min-w-0 items-center gap-2 sm:gap-3">
              <button
                type="button"
                onClick={() => setDrawerOpen(true)}
                className="app-press flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[#051328] hover:bg-slate-100 lg:hidden"
                aria-label={t.nav.openMenu}
              >
                <Menu className="h-5 w-5" />
              </button>
              <div className="min-w-0">
                <p className="truncate text-[17px] font-bold tracking-tight text-[#051328] sm:text-sm sm:font-medium sm:text-slate-500">
                  <span className="hidden sm:inline">{business.name} / </span>
                  <span className="font-bold text-[#051328]">{activeLabel}</span>
                </p>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1 sm:gap-2.5">
              <span className="hidden whitespace-nowrap text-xs font-medium text-slate-500 lg:inline">
                {user.fullName || user.email}
              </span>
              <a
                href={supportWhatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                title={isSw ? 'Msaada WhatsApp (+255616085714)' : 'WhatsApp Support (+255616085714)'}
                aria-label={isSw ? 'Msaada WhatsApp' : 'WhatsApp Support'}
                className="app-press flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[#15803D] transition-colors hover:bg-emerald-50 sm:h-9 sm:w-9 sm:rounded-xl sm:border sm:border-emerald-200 sm:bg-emerald-50 sm:hover:bg-emerald-100"
              >
                <MessageCircle className="h-[19px] w-[19px] sm:h-4 sm:w-4" />
              </a>
              {!isCashier && isAdmin && onOpenAdmin && (
                <button
                  type="button"
                  onClick={onOpenAdmin}
                  title={t.nav.adminDashboard}
                  aria-label={t.nav.adminDashboard}
                  className="app-press inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-[#051328] px-2.5 text-xs font-semibold text-[#84CC16] transition-colors hover:bg-[#0B1F3A] sm:rounded-xl sm:border sm:border-emerald-300"
                >
                  <ShieldCheck className="h-4 w-4 shrink-0" />
                  <span className="hidden sm:inline">Admin</span>
                </button>
              )}
              <NotificationBell />
              <LanguageSelector compact />
              {!isCashier && (
                <button
                  type="button"
                  onClick={() => onSelectSection('subscription')}
                  className="app-press hidden shrink-0 whitespace-nowrap rounded-xl border border-[#051328]/15 bg-[#051328] px-3 py-1.5 text-xs font-semibold text-[#84CC16] transition-colors hover:bg-[#0B1F3A] sm:inline-flex"
                >
                  {currentPlanName}
                </button>
              )}
            </div>
          </div>
        </header>

        <main
          key={activeSection}
          className="app-page-enter mx-auto w-full max-w-7xl flex-1 px-3.5 py-4 pb-[calc(5.25rem+env(safe-area-inset-bottom,0px))] sm:px-6 sm:py-6 lg:px-8 lg:py-8 lg:pb-8 print:pb-6"
        >
          {children}
        </main>

        {/* Native-style mobile bottom navigation bar */}
        <nav
          aria-label={isSw ? 'Menyu ya chini ya haraka' : 'Quick mobile navigation'}
          className="pb-safe fixed bottom-0 left-0 right-0 z-30 border-t border-slate-200/80 bg-white/95 backdrop-blur-lg lg:hidden print:hidden shadow-[0_-2px_16px_rgba(5,19,40,0.05)]"
        >
          <div className="grid grid-cols-5 px-1">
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
                  className={`app-press flex min-h-[60px] flex-col items-center justify-center gap-0.5 px-0.5 py-1.5 text-[11px] transition-colors ${
                    isActive ? 'font-bold text-[#051328]' : 'font-medium text-slate-500'
                  }`}
                >
                  <span
                    className={`flex h-7 w-12 items-center justify-center rounded-full transition-colors duration-150 ${
                      isActive ? 'bg-[#ECFCCB] text-[#3F6212]' : 'text-slate-500'
                    }`}
                  >
                    <Icon className={`h-[19px] w-[19px] ${isActive ? 'stroke-[2.4]' : 'stroke-[1.9]'}`} />
                  </span>
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="app-press flex min-h-[60px] flex-col items-center justify-center gap-0.5 px-0.5 py-1.5 text-[11px] font-medium text-slate-500 transition-colors hover:text-[#051328]"
            >
              <span className="flex h-7 w-12 items-center justify-center rounded-full">
                <Menu className="h-[19px] w-[19px] stroke-[1.9]" />
              </span>
              <span className="truncate">{isSw ? 'Zaidi' : 'More'}</span>
            </button>
          </div>
        </nav>
      </div>
    </div>
  );
}

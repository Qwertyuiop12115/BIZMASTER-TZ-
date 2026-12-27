import { useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  Check,
  ChevronDown,
  Menu,
  MessageCircle,
  Package,
  Receipt,
  ShieldCheck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { BizmasterLogo } from './Logo';
import { LanguageSelector } from './LanguageSelector';
import { IntroAudioPlayer } from './IntroAudioPlayer';
import { PWAInstallButton } from './PWAInstallButton';
import { SUBSCRIPTION_PLANS, type PlanCode } from '../shared/plans';
import { useI18n } from '../lib/i18nContext';

interface LandingPageProps {
  onNavigateAuth: (mode: 'login' | 'register', preselectedPlan?: PlanCode) => void;
}

const HERO_IMG = '/src/assets/images/hero_dar_business_1797928569873.jpg';
const POS_IMG = '/src/assets/images/feature_retail_pos_1797928570213.jpg';
const STOCK_IMG = '/src/assets/images/feature_warehouse_stock_1797928571624.jpg';

export function LandingPage({ onNavigateAuth }: LandingPageProps) {
  const {
    language,
    t,
    tr,
    formatPlanName,
    formatPlanAudience,
    formatPlanCadence,
    formatPlanFeatures,
  } = useI18n();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [posImgFailed, setPosImgFailed] = useState(false);
  const [stockImgFailed, setStockImgFailed] = useState(false);

  return (
    <div className="min-h-screen bg-white text-[#0B1F3A]">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-40 border-b border-slate-200/90 bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:gap-8 lg:px-8">
          {/* Zone 1: Brand wordmark only */}
          <a
            href="#top"
            className="focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#047857]"
          >
            <BizmasterLogo />
          </a>

          {/* Zone 2: 4 concise single-line nav links */}
          <nav
            aria-label={t.landing.primaryNav}
            className="hidden items-center gap-7 text-sm font-medium text-slate-600 md:flex"
          >
            <a
              href="#features"
              className="whitespace-nowrap shrink-0 transition-colors hover:text-[#0B1F3A] hover:underline hover:underline-offset-4"
            >
              {t.landing.features}
            </a>
            <a
              href="#how-it-works"
              className="whitespace-nowrap shrink-0 transition-colors hover:text-[#0B1F3A] hover:underline hover:underline-offset-4"
            >
              {t.landing.howItWorks}
            </a>
            <a
              href="#pricing"
              className="whitespace-nowrap shrink-0 transition-colors hover:text-[#0B1F3A] hover:underline hover:underline-offset-4"
            >
              {t.landing.pricing}
            </a>
            <a
              href="#faq"
              className="whitespace-nowrap shrink-0 transition-colors hover:text-[#0B1F3A] hover:underline hover:underline-offset-4"
            >
              {t.landing.faq}
            </a>
          </nav>

          {/* Zone 3: Install App + Language selector + Primary action zone */}
          <div className="hidden items-center gap-3 shrink-0 md:flex">
            <PWAInstallButton variant="header" />
            <LanguageSelector compact />
            <button
              type="button"
              onClick={() => onNavigateAuth('login')}
              className="whitespace-nowrap shrink-0 text-sm font-medium text-[#0B1F3A] transition-colors hover:text-[#047857]"
            >
              {t.landing.login}
            </button>
            <button
              type="button"
              onClick={() => onNavigateAuth('register')}
              className="whitespace-nowrap shrink-0 rounded-xl bg-[#051328] px-4 py-2 text-sm font-bold text-[#84CC16] transition-colors hover:bg-[#0B1F3A]"
            >
              {t.landing.register}
            </button>
          </div>

          <div className="flex items-center gap-2 md:hidden">
            <LanguageSelector compact />
            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 text-[#0B1F3A]"
              aria-label={t.landing.toggleMenu}
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <div className="border-t border-slate-200 bg-white px-4 py-4 md:hidden">
            <nav className="flex flex-col gap-3 text-sm font-medium text-slate-700">
              <a
                href="#features"
                onClick={() => setMobileMenuOpen(false)}
                className="py-1.5 hover:text-[#0B1F3A]"
              >
                {t.landing.features}
              </a>
              <a
                href="#how-it-works"
                onClick={() => setMobileMenuOpen(false)}
                className="py-1.5 hover:text-[#0B1F3A]"
              >
                {t.landing.howItWorks}
              </a>
              <a
                href="#pricing"
                onClick={() => setMobileMenuOpen(false)}
                className="py-1.5 hover:text-[#0B1F3A]"
              >
                {t.landing.pricing}
              </a>
              <a
                href="#faq"
                onClick={() => setMobileMenuOpen(false)}
                className="py-1.5 hover:text-[#0B1F3A]"
              >
                {t.landing.faq}
              </a>
              <div className="mt-2 flex flex-col gap-2 border-t border-slate-100 pt-3">
                <PWAInstallButton
                  variant="mobile-menu"
                  onAction={() => setMobileMenuOpen(false)}
                />
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onNavigateAuth('login');
                  }}
                  className="w-full rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-medium text-[#0B1F3A]"
                >
                  {t.landing.login}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onNavigateAuth('register');
                  }}
                  className="w-full rounded-lg bg-[#047857] px-4 py-2.5 text-sm font-medium text-white"
                >
                  {t.landing.registerFree}
                </button>
              </div>
            </nav>
          </div>
        )}
      </header>

      <main id="top">
        {/* Hero Section */}
        <section className="border-b border-slate-200 bg-white">
          <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8 lg:py-20">
            <div className="grid items-stretch gap-10 lg:grid-cols-12 lg:gap-12">
              <div className="flex flex-col justify-center lg:col-span-6">
                <p className="text-sm font-medium text-[#047857]">{t.landing.eyebrow}</p>
                <h1
                  className="mt-4 font-display text-[clamp(2.25rem,4vw,3.5rem)] font-bold leading-[1.08] tracking-tight text-[#0B1F3A]"
                  style={{ textWrap: 'balance' }}
                >
                  {t.landing.heroTitle}
                </h1>
                <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-600 sm:text-lg">
                  {t.landing.heroSubtitle}
                </p>

                <div className="mt-8 flex flex-wrap items-center gap-4">
                  <button
                    type="button"
                    onClick={() => onNavigateAuth('register')}
                    className="inline-flex items-center gap-2 rounded-xl bg-[#051328] px-6 py-3 text-sm font-bold text-[#84CC16] transition-colors hover:bg-[#0B1F3A] whitespace-nowrap shrink-0 shadow-sm"
                  >
                    {t.landing.startFreeAccount}
                    <ArrowRight className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigateAuth('login')}
                    className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-6 py-3 text-sm font-semibold text-[#051328] transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
                  >
                    {t.landing.signInDashboard}
                  </button>
                </div>

                <p className="mt-6 text-xs text-slate-500">{t.landing.heroFootnote}</p>
              </div>

              <div className="lg:col-span-6">
                <div className="relative h-full min-h-[280px] overflow-hidden rounded-2xl border border-slate-200 bg-slate-100">
                  {!heroImgFailed ? (
                    <img
                      src={HERO_IMG}
                      alt={t.landing.heroImageAlt}
                      referrerPolicy="no-referrer"
                      onError={() => setHeroImgFailed(true)}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full min-h-[320px] flex-col items-center justify-center bg-gradient-to-br from-[#0B1F3A] to-[#047857] p-8 text-center text-white">
                      <BarChart3 className="mb-3 h-10 w-10 opacity-90" />
                      <p className="font-display text-lg font-semibold">
                        {t.landing.heroFallbackTitle}
                      </p>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Free Swahili Audio Overview */}
            <IntroAudioPlayer uiLanguage={language} className="mt-10" />

            {/* Full-width capability strip below hero split */}
            <div className="mt-10 grid grid-cols-2 gap-6 border-t border-slate-200 pt-8 md:grid-cols-4">
              {t.landing.pillars.map((pillar) => (
                <div key={pillar.title}>
                  <p className="font-display text-base font-semibold text-[#0B1F3A]">
                    {pillar.title}
                  </p>
                  <p className="mt-1 text-sm text-slate-600">{pillar.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Features Section — Asymmetric Editorial Bento */}
        <section id="features" className="border-b border-slate-200 bg-slate-50/70">
          <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8 lg:py-24">
            <div className="max-w-2xl">
              <p className="text-sm font-medium text-[#047857]">{t.landing.featuresEyebrow}</p>
              <h2
                className="mt-2 font-display text-3xl font-bold tracking-tight text-[#0B1F3A] sm:text-4xl"
                style={{ textWrap: 'balance' }}
              >
                {t.landing.featuresTitle}
              </h2>
              <p className="mt-3 text-base text-slate-600">{t.landing.featuresSubtitle}</p>
            </div>

            <div className="mt-12 grid gap-6 lg:grid-cols-12">
              {/* Large visual card 1 */}
              <div className="overflow-hidden rounded-xl border border-slate-200 bg-white lg:col-span-7">
                <div className="aspect-[16/9] w-full overflow-hidden border-b border-slate-200 bg-slate-100">
                  {!posImgFailed ? (
                    <img
                      src={POS_IMG}
                      alt={t.landing.posImageAlt}
                      referrerPolicy="no-referrer"
                      onError={() => setPosImgFailed(true)}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full items-center justify-center bg-[#0B1F3A] text-white">
                      <Receipt className="h-10 w-10" />
                    </div>
                  )}
                </div>
                <div className="p-6 sm:p-8">
                  <h3 className="font-display text-xl font-semibold text-[#0B1F3A]">
                    {t.landing.featureCards.salesTitle}
                  </h3>
                  <p className="mt-2 max-w-xl text-sm leading-relaxed text-slate-600">
                    {t.landing.featureCards.salesDesc}
                  </p>
                </div>
              </div>

              {/* Right vertical stacked typographic feature rows */}
              <div className="flex flex-col gap-6 lg:col-span-5">
                <div className="flex-1 rounded-xl border border-slate-200 bg-white p-6">
                  <Wallet className="h-5 w-5 text-[#047857]" />
                  <h3 className="mt-4 font-display text-lg font-semibold text-[#0B1F3A]">
                    {t.landing.featureCards.expensesTitle}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">
                    {t.landing.featureCards.expensesDesc}
                  </p>
                </div>

                <div className="flex-1 rounded-xl border border-slate-200 bg-white p-6">
                  <Users className="h-5 w-5 text-[#047857]" />
                  <h3 className="mt-4 font-display text-lg font-semibold text-[#0B1F3A]">
                    {t.landing.featureCards.debtsTitle}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">
                    {t.landing.featureCards.debtsDesc}
                  </p>
                </div>
              </div>

              {/* Bottom row inverted split */}
              <div className="flex flex-col gap-6 lg:col-span-5">
                <div className="flex-1 rounded-xl border border-slate-200 bg-white p-6">
                  <Package className="h-5 w-5 text-[#047857]" />
                  <h3 className="mt-4 font-display text-lg font-semibold text-[#0B1F3A]">
                    {t.landing.featureCards.alertsTitle}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">
                    {t.landing.featureCards.alertsDesc}
                  </p>
                </div>

                <div className="flex-1 rounded-xl border border-slate-200 bg-white p-6">
                  <ShieldCheck className="h-5 w-5 text-[#047857]" />
                  <h3 className="mt-4 font-display text-lg font-semibold text-[#0B1F3A]">
                    {t.landing.featureCards.reportsTitle}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">
                    {t.landing.featureCards.reportsDesc}
                  </p>
                </div>
              </div>

              <div className="overflow-hidden rounded-xl border border-slate-200 bg-white lg:col-span-7">
                <div className="aspect-[16/9] w-full overflow-hidden border-b border-slate-200 bg-slate-100">
                  {!stockImgFailed ? (
                    <img
                      src={STOCK_IMG}
                      alt={t.landing.stockImageAlt}
                      referrerPolicy="no-referrer"
                      onError={() => setStockImgFailed(true)}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full items-center justify-center bg-[#0B1F3A] text-white">
                      <Package className="h-10 w-10" />
                    </div>
                  )}
                </div>
                <div className="p-6 sm:p-8">
                  <h3 className="font-display text-xl font-semibold text-[#0B1F3A]">
                    {t.landing.featureCards.inventoryTitle}
                  </h3>
                  <p className="mt-2 max-w-xl text-sm leading-relaxed text-slate-600">
                    {t.landing.featureCards.inventoryDesc}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* How it works */}
        <section id="how-it-works" className="border-b border-slate-200 bg-white">
          <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8 lg:py-24">
            <div className="max-w-2xl">
              <p className="text-sm font-medium text-[#047857]">{t.landing.howEyebrow}</p>
              <h2
                className="mt-2 font-display text-3xl font-bold tracking-tight text-[#0B1F3A] sm:text-4xl"
                style={{ textWrap: 'balance' }}
              >
                {t.landing.howTitle}
              </h2>
            </div>

            <div className="mt-12 grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
              {t.landing.steps.map((item) => (
                <div key={item.step} className="border-t border-slate-200 pt-6">
                  <p className="font-mono text-sm font-medium text-[#047857] tabular-nums">
                    {item.step}.
                  </p>
                  <h3 className="mt-3 font-display text-lg font-semibold text-[#0B1F3A]">
                    {item.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">
                    {item.description}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Pricing Section */}
        <section id="pricing" className="border-b border-slate-200 bg-slate-50/70">
          <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8 lg:py-24">
            <div className="max-w-2xl">
              <p className="text-sm font-medium text-[#047857]">{t.landing.pricingEyebrow}</p>
              <h2
                className="mt-2 font-display text-3xl font-bold tracking-tight text-[#0B1F3A] sm:text-4xl"
                style={{ textWrap: 'balance' }}
              >
                {t.landing.pricingTitle}
              </h2>
              <p className="mt-3 text-base text-slate-600">{t.landing.pricingSubtitle}</p>
            </div>

            <div className="mt-12 grid gap-6 md:grid-cols-2 xl:grid-cols-4">
              {SUBSCRIPTION_PLANS.map((plan) => (
                <div
                  key={plan.code}
                  className={`flex flex-col rounded-xl border bg-white p-6 ${
                    plan.highlighted
                      ? 'border-[#0B1F3A] ring-1 ring-[#0B1F3A]'
                      : 'border-slate-200'
                  }`}
                >
                  <div>
                    <p className="text-xs font-medium text-slate-500">
                      {formatPlanAudience(plan.code)}
                    </p>
                    <h3 className="mt-1 font-display text-xl font-bold text-[#0B1F3A]">
                      {formatPlanName(plan.code)}
                    </h3>
                    <div className="mt-4 flex items-baseline gap-2">
                      <span className="font-mono text-2xl font-semibold text-[#0B1F3A] tabular-nums">
                        {plan.priceLabel}
                      </span>
                      <span className="text-sm text-slate-500">
                        {formatPlanCadence(plan.code)}
                      </span>
                    </div>
                  </div>

                  <div className="my-5 border-t border-slate-100" />

                  <ul className="flex-1 space-y-3 text-sm text-slate-700">
                    {formatPlanFeatures(plan.code).map((feat) => (
                      <li key={feat} className="flex items-start gap-2.5">
                        <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#047857]" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>

                  <button
                    type="button"
                    onClick={() => onNavigateAuth('register', plan.code)}
                    className={`mt-7 w-full rounded-lg px-4 py-2.5 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      plan.highlighted
                        ? 'bg-[#0B1F3A] text-white hover:bg-[#132C50]'
                        : plan.code === 'free'
                          ? 'bg-[#047857] text-white hover:bg-[#065f46]'
                          : 'border border-slate-300 bg-white text-[#0B1F3A] hover:bg-slate-50'
                    }`}
                  >
                    {plan.code === 'free'
                      ? t.landing.startFreeBtn
                      : t.landing.registerUpgradeBtn}
                  </button>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* FAQ Section */}
        <section id="faq" className="border-b border-slate-200 bg-white">
          <div className="mx-auto max-w-4xl px-4 py-16 sm:px-6 lg:px-8 lg:py-24">
            <div className="max-w-2xl">
              <p className="text-sm font-medium text-[#047857]">{t.landing.faqEyebrow}</p>
              <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-[#0B1F3A] sm:text-4xl">
                {t.landing.faqTitle}
              </h2>
            </div>

            <div className="mt-10 divide-y divide-slate-200 border-y border-slate-200">
              {t.landing.faqs.map((item, idx) => {
                const isOpen = openFaq === idx;
                return (
                  <div key={item.q}>
                    <button
                      type="button"
                      onClick={() => setOpenFaq(isOpen ? null : idx)}
                      aria-expanded={isOpen}
                      className="flex w-full items-center justify-between gap-4 py-5 text-left"
                    >
                      <span className="font-display text-base font-semibold text-[#0B1F3A]">
                        {item.q}
                      </span>
                      <ChevronDown
                        className={`h-5 w-5 shrink-0 text-slate-500 transition-transform duration-150 ${
                          isOpen ? 'rotate-180 text-[#047857]' : ''
                        }`}
                      />
                    </button>
                    {isOpen && (
                      <p className="pb-5 pr-8 text-sm leading-relaxed text-slate-600">
                        {item.a}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Bottom CTA */}
        <section className="bg-[#051328] text-white">
          <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-6 px-4 py-14 sm:px-6 md:flex-row md:items-center lg:px-8">
            <div>
              <h2 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">
                {t.landing.ctaTitle}
              </h2>
              <p className="mt-2 text-sm text-slate-300">{t.landing.ctaSubtitle}</p>
            </div>
            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <a
                href={`https://wa.me/255616085714?text=${encodeURIComponent(
                  'Habari BIZMASTER TZ, nahitaji maelezo zaidi kuhusu mfumo.',
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-xl border border-[#84CC16]/40 bg-white/5 px-5 py-2.5 text-sm font-semibold text-[#84CC16] transition-colors hover:bg-white/10 whitespace-nowrap shrink-0"
              >
                <MessageCircle className="h-4 w-4" />
                {language === 'sw' ? 'WhatsApp Msaada' : 'WhatsApp Support'}
              </a>
              <button
                type="button"
                onClick={() => onNavigateAuth('login')}
                className="rounded-xl border border-white/25 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-white/10 whitespace-nowrap shrink-0"
              >
                {t.landing.login}
              </button>
              <button
                type="button"
                onClick={() => onNavigateAuth('register')}
                className="rounded-xl bg-[#84CC16] px-5 py-2.5 text-sm font-extrabold text-[#051328] transition-colors hover:bg-[#9BE02C] whitespace-nowrap shrink-0"
              >
                {t.landing.createFreeAccount}
              </button>
            </div>
          </div>
        </section>
      </main>

      {/* Quiet Footer */}
      <footer className="bg-[#030C1A] text-slate-400">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-6 px-4 py-10 sm:flex-row sm:items-center sm:px-6 lg:px-8">
          <BizmasterLogo variant="light" />
          <div className="flex flex-wrap items-center gap-6 text-sm">
            <a href="#features" className="hover:text-white">
              {t.landing.features}
            </a>
            <a href="#how-it-works" className="hover:text-white">
              {t.landing.howItWorks}
            </a>
            <a href="#pricing" className="hover:text-white">
              {t.landing.pricing}
            </a>
            <a href="#faq" className="hover:text-white">
              {t.landing.faq}
            </a>
            <a
              href="https://wa.me/255616085714"
              target="_blank"
              rel="noopener noreferrer"
              className="text-[#84CC16] hover:underline"
            >
              WhatsApp: +255 616 085 714
            </a>
            <a href="/privacy" className="hover:text-white">
              {language === 'sw' ? 'Sera ya Faragha' : 'Privacy Policy'}
            </a>
          </div>
          <p className="text-xs text-slate-500">
            {tr(t.landing.footerCopyright, { year: new Date().getFullYear() })}
          </p>
        </div>
      </footer>
    </div>
  );
}

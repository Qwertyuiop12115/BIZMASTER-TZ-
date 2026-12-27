import { useState, type FormEvent } from 'react';
import { ArrowLeft, Eye, EyeOff, MessageCircle, Phone } from 'lucide-react';
import { BizmasterLogo } from './Logo';
import { LanguageSelector } from './LanguageSelector';
import { AlertBanner, inputClass, labelClass } from './UiPrimitives';
import { api } from '../lib/api';
import {
  loginWithCustomToken,
  loginWithEmail,
  registerWithEmail,
  resetPasswordByEmail,
} from '../lib/firebase';
import { useI18n } from '../lib/i18nContext';
import type { TranslationDictionary } from '../shared/i18n';

interface AuthPageProps {
  mode: 'login' | 'register';
  onSwitchMode: (mode: 'login' | 'register') => void;
  onBackHome: () => void;
  onAuthComplete: (fullName?: string, phone?: string) => Promise<void>;
}

const SETUP_IMG = '/src/assets/images/business_setup_workspace_1797928571422.jpg';

function mapFirebaseAuthError(
  error: unknown,
  authT: TranslationDictionary['auth'],
  tr: (template: string, vars: Record<string, string | number>) => string,
  formatServerMessage: (message: string) => string,
): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code)
      : '';
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return authT.errInvalidCredential;
    case 'auth/email-already-in-use':
      return authT.errEmailInUse;
    case 'auth/weak-password':
      return authT.errWeakPassword;
    case 'auth/invalid-email':
      return authT.errInvalidEmail;
    case 'auth/operation-not-allowed':
      return authT.errOperationNotAllowed;
    case 'auth/unauthorized-domain': {
      const host =
        typeof window !== 'undefined' ? window.location.hostname : 'this domain';
      return tr(authT.errUnauthorizedDomain, { host });
    }
    case 'auth/too-many-requests':
      return authT.errTooManyRequests;
    default:
      return error instanceof Error
        ? formatServerMessage(error.message)
        : authT.errGeneric;
  }
}

export function AuthPage({
  mode,
  onSwitchMode,
  onBackHome,
  onAuthComplete,
}: AuthPageProps) {
  const { language, t, tr, formatServerMessage } = useI18n();
  const isSw = language === 'sw';

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [identifier, setIdentifier] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [loading, setLoading] = useState(false);
  const [resetLoading, setResetLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [imgFailed, setImgFailed] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    if (mode === 'register') {
      const cleanName = fullName.trim();
      const cleanPhone = phone.trim();
      const cleanEmail = email.trim();

      if (cleanName.length < 2) {
        setError(t.auth.validationFullName);
        return;
      }
      if (cleanPhone.replace(/\D/g, '').length < 9) {
        setError(
          isSw
            ? 'Weka namba sahihi ya simu ya Tanzania (mf. 0712345678 au 0616085714).'
            : 'Enter a valid Tanzanian phone number (e.g. 0712345678).',
        );
        return;
      }
      if (!cleanEmail || !cleanEmail.includes('@')) {
        setError(t.auth.validationEmail);
        return;
      }
      if (password.length < 6) {
        setError(t.auth.validationPassword);
        return;
      }

      setLoading(true);
      try {
        await registerWithEmail(cleanName, cleanEmail, password);
        await onAuthComplete(cleanName, cleanPhone);
      } catch (err) {
        setError(mapFirebaseAuthError(err, t.auth, tr, formatServerMessage));
      } finally {
        setLoading(false);
      }
      return;
    }

    // Login mode: supports Email OR Phone Number + Password
    const cleanId = identifier.trim();
    if (!cleanId) {
      setError(
        isSw
          ? 'Weka barua pepe yako au namba ya simu.'
          : 'Enter your email address or phone number.',
      );
      return;
    }
    if (password.length < 6) {
      setError(t.auth.validationPassword);
      return;
    }

    setLoading(true);
    try {
      if (cleanId.includes('@')) {
        await loginWithEmail(cleanId, password);
      } else {
        const { customToken } = await api.loginWithPhone(cleanId, password);
        await loginWithCustomToken(customToken);
      }
      await onAuthComplete();
    } catch (err) {
      setError(mapFirebaseAuthError(err, t.auth, tr, formatServerMessage));
    } finally {
      setLoading(false);
    }
  };

  const handlePasswordReset = async () => {
    setError(null);
    setNotice(null);
    const cleanId = identifier.trim();
    if (!cleanId || !cleanId.includes('@')) {
      setError(
        isSw
          ? 'Andika kwanza barua pepe yako hapo juu kisha bonyeza "Umesahau nenosiri?".'
          : 'Enter your email address above first, then tap "Forgot password?".',
      );
      return;
    }
    setResetLoading(true);
    try {
      await resetPasswordByEmail(cleanId);
      setNotice(
        isSw
          ? `Tumekutumia link ya kubadilisha nenosiri kwenye ${cleanId}. Angalia inbox (au Spam) yako.`
          : `Password reset link sent to ${cleanId}. Check your inbox (or Spam folder).`,
      );
    } catch (err) {
      setError(mapFirebaseAuthError(err, t.auth, tr, formatServerMessage));
    } finally {
      setResetLoading(false);
    }
  };

  const supportUrl = `https://wa.me/255616085714?text=${encodeURIComponent(
    'Habari BIZMASTER TZ, nahitaji msaada wa kuingia au kujisajili kwenye app.',
  )}`;

  return (
    <div className="grid min-h-screen bg-[#F4F6FA] lg:grid-cols-12">
      {/* Left auth form */}
      <div className="flex flex-col justify-between bg-white px-4 py-7 sm:px-8 lg:col-span-6 lg:px-14">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 transition-colors hover:text-[#051328]"
          >
            <ArrowLeft className="h-4 w-4" />
            {t.auth.backToHome}
          </button>
          <LanguageSelector compact />
        </div>

        <div className="mx-auto my-8 w-full max-w-md">
          <div className="mb-6 flex flex-col items-start gap-4">
            <div className="flex items-center gap-3.5">
              <img
                src="/pwa-192x192.png"
                alt="BIZMASTER TZ"
                className="h-14 w-14 rounded-full object-cover shadow-md ring-2 ring-[#84CC16]/40"
              />
              <div>
                <p className="font-display text-lg font-extrabold tracking-tight text-[#051328]">
                  BIZ<span className="text-[#4D7C0F]">MASTER</span> TZ
                </p>
                <p className="text-xs font-medium text-slate-500">
                  {isSw ? 'Mfumo wa Kisasa wa Biashara' : 'Modern Business Manager'}
                </p>
              </div>
            </div>
            <div>
              <h1 className="font-display text-3xl font-extrabold tracking-tight text-[#051328]">
                {mode === 'register'
                  ? isSw
                    ? 'Fungua Akaunti Mpya'
                    : 'Create Your Account'
                  : isSw
                    ? 'Karibu Tena'
                    : 'Welcome Back'}
              </h1>
              <p className="mt-1.5 text-sm text-slate-600">
                {mode === 'register'
                  ? isSw
                    ? 'Jisajili kwa jina, namba ya simu, barua pepe na nenosiri. Mpango wa Bure unaanza mara moja.'
                    : 'Register with your name, phone number, email, and password. Start free instantly.'
                  : isSw
                    ? 'Ingia kwa barua pepe au namba yako ya simu pamoja na nenosiri.'
                    : 'Sign in with your email address or phone number and password.'}
              </p>
            </div>
          </div>

          {error && (
            <div className="mb-4">
              <AlertBanner type="error" message={error} onDismiss={() => setError(null)} />
            </div>
          )}

          {notice && (
            <div className="mb-4">
              <AlertBanner type="success" message={notice} onDismiss={() => setNotice(null)} />
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' ? (
              <>
                <div>
                  <label htmlFor="auth-fullname" className={labelClass}>
                    {t.auth.fullName}
                  </label>
                  <input
                    id="auth-fullname"
                    type="text"
                    autoComplete="name"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder={t.auth.fullNamePlaceholder}
                    className={inputClass}
                  />
                </div>

                <div>
                  <label htmlFor="auth-phone" className={labelClass}>
                    {isSw ? 'Namba ya simu' : 'Phone number'}
                  </label>
                  <div className="relative">
                    <Phone className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      id="auth-phone"
                      type="tel"
                      autoComplete="tel"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="mf. 0616085714 au 0712345678"
                      className={`${inputClass} pl-10`}
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="auth-email" className={labelClass}>
                    {t.auth.emailAddress}
                  </label>
                  <input
                    id="auth-email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder={t.auth.emailPlaceholder}
                    className={inputClass}
                  />
                </div>
              </>
            ) : (
              <div>
                <label htmlFor="auth-identifier" className={labelClass}>
                  {isSw ? 'Barua pepe au Namba ya simu' : 'Email or Phone number'}
                </label>
                <input
                  id="auth-identifier"
                  type="text"
                  autoComplete="username"
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder={isSw ? 'mf. jina@gmail.com au 0712345678' : 'e.g. name@gmail.com or 0712345678'}
                  className={inputClass}
                />
              </div>
            )}

            <div>
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="auth-password" className={labelClass}>
                  {t.auth.password}
                </label>
                {mode === 'login' && (
                  <button
                    type="button"
                    disabled={resetLoading}
                    onClick={() => void handlePasswordReset()}
                    className="mb-1.5 text-xs font-semibold text-[#4D7C0F] hover:underline disabled:opacity-50"
                  >
                    {resetLoading
                      ? isSw
                        ? 'Inatuma...'
                        : 'Sending...'
                      : isSw
                        ? 'Umesahau nenosiri?'
                        : 'Forgot password?'}
                  </button>
                )}
              </div>
              <div className="relative">
                <input
                  id="auth-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={
                    mode === 'register'
                      ? t.auth.passwordPlaceholderRegister
                      : t.auth.passwordPlaceholderLogin
                  }
                  className={`${inputClass} pr-11`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-500 hover:text-[#051328]"
                  aria-label={showPassword ? t.auth.hidePassword : t.auth.showPassword}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="mt-2 w-full rounded-xl bg-[#051328] px-4 py-3 text-sm font-extrabold text-[#84CC16] shadow-sm transition-colors hover:bg-[#0B1F3A] disabled:opacity-60"
            >
              {loading
                ? mode === 'register'
                  ? t.auth.creatingAccount
                  : t.auth.signingIn
                : mode === 'register'
                  ? t.auth.registerButton
                  : t.auth.loginButton}
            </button>
          </form>

          <p className="mt-6 text-center text-sm text-slate-600">
            {mode === 'register' ? t.auth.alreadyHaveAccount : t.auth.noAccountYet}{' '}
            <button
              type="button"
              onClick={() => {
                setError(null);
                setNotice(null);
                onSwitchMode(mode === 'register' ? 'login' : 'register');
              }}
              className="font-bold text-[#4D7C0F] hover:underline"
            >
              {mode === 'register' ? t.auth.switchToLogin : t.auth.switchToRegister}
            </button>
          </p>

          <div className="mt-6 rounded-xl border border-slate-200 bg-[#F4F6FA] p-3.5 text-center">
            <a
              href={supportUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 text-xs font-semibold text-[#16A34A] hover:underline"
            >
              <MessageCircle className="h-4 w-4" />
              {isSw
                ? 'Unahitaji msaada? Ongea nasi WhatsApp: +255 616 085 714'
                : 'Need help? Chat on WhatsApp: +255 616 085 714'}
            </a>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
          <p>{t.auth.securityNote}</p>
          <a href="/privacy" className="font-semibold text-[#4D7C0F] hover:underline whitespace-nowrap">
            {isSw ? 'Sera ya Faragha' : 'Privacy Policy'}
          </a>
        </div>
      </div>

      {/* Right editorial dark navy brand panel */}
      <div className="relative hidden overflow-hidden bg-[#051328] lg:col-span-6 lg:block">
        {!imgFailed && (
          <img
            src={SETUP_IMG}
            alt={t.auth.sideImageAlt}
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="h-full w-full object-cover opacity-75"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-[#051328] via-[#051328]/60 to-[#051328]/20" />
        <div className="absolute top-10 left-12">
          <BizmasterLogo variant="light" size="lg" />
        </div>
        <div className="absolute bottom-12 left-12 right-12 text-white">
          <p className="text-sm font-bold text-[#84CC16]">{t.common.brandName}</p>
          <h2 className="mt-2 font-display text-3xl font-extrabold leading-tight">
            {t.auth.sideHeadline}
          </h2>
          <p className="mt-3 max-w-md text-sm leading-relaxed text-slate-200">
            {t.auth.sideDescription}
          </p>
        </div>
      </div>
    </div>
  );
}

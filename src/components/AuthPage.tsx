import { useState, type FormEvent } from 'react';
import { ArrowLeft, Eye, EyeOff } from 'lucide-react';
import { BizmasterLogo } from './Logo';
import { LanguageSelector } from './LanguageSelector';
import { AlertBanner, inputClass, labelClass } from './UiPrimitives';
import {
  hasNativeGoogleSignIn,
  isNativeAndroidWebView,
  loginWithEmail,
  registerWithEmail,
  resetPasswordByEmail,
  signInWithGoogle,
} from '../lib/firebase';
import { useI18n } from '../lib/i18nContext';
import type { TranslationDictionary } from '../shared/i18n';

interface AuthPageProps {
  mode: 'login' | 'register';
  onSwitchMode: (mode: 'login' | 'register') => void;
  onBackHome: () => void;
  onAuthComplete: (fullName?: string) => Promise<void>;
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
    case 'auth/popup-closed-by-user':
      return authT.errPopupClosed;
    case 'auth/popup-blocked':
      return authT.errPopupBlocked;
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
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const isSw = language === 'sw';
  const inNativeWebView = isNativeAndroidWebView();
  const canUseGoogleSignIn = !inNativeWebView || hasNativeGoogleSignIn();
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [resetLoading, setResetLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [imgFailed, setImgFailed] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (mode === 'register' && fullName.trim().length < 2) {
      setError(t.auth.validationFullName);
      return;
    }
    if (!email.trim() || !email.includes('@')) {
      setError(t.auth.validationEmail);
      return;
    }
    if (password.length < 6) {
      setError(t.auth.validationPassword);
      return;
    }

    setLoading(true);
    try {
      if (mode === 'register') {
        const cleanName = fullName.trim();
        await registerWithEmail(cleanName, email.trim(), password);
        await onAuthComplete(cleanName);
      } else {
        await loginWithEmail(email.trim(), password);
        await onAuthComplete();
      }
    } catch (err) {
      setError(mapFirebaseAuthError(err, t.auth, tr, formatServerMessage));
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError(null);
    setNotice(null);
    setGoogleLoading(true);
    try {
      await signInWithGoogle();
      await onAuthComplete();
    } catch (err) {
      setError(mapFirebaseAuthError(err, t.auth, tr, formatServerMessage));
    } finally {
      setGoogleLoading(false);
    }
  };

  const handlePasswordReset = async () => {
    setError(null);
    setNotice(null);
    if (!email.trim() || !email.includes('@')) {
      setError(
        isSw
          ? 'Andika kwanza barua pepe yako hapo juu kisha bonyeza "Umesahau nenosiri?".'
          : 'Enter your email address above first, then tap "Forgot password?".',
      );
      return;
    }
    setResetLoading(true);
    try {
      await resetPasswordByEmail(email.trim());
      setNotice(
        isSw
          ? `Tumekutumia link ya kuweka au kubadilisha nenosiri kwenye ${email.trim()}. Angalia inbox (au Spam) yako.`
          : `Password reset link sent to ${email.trim()}. Check your inbox (or Spam folder).`,
      );
    } catch (err) {
      setError(mapFirebaseAuthError(err, t.auth, tr, formatServerMessage));
    } finally {
      setResetLoading(false);
    }
  };

  return (
    <div className="grid min-h-screen bg-white lg:grid-cols-12">
      {/* Left auth form */}
      <div className="flex flex-col justify-between px-4 py-8 sm:px-8 lg:col-span-6 lg:px-14">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 transition-colors hover:text-[#0B1F3A]"
          >
            <ArrowLeft className="h-4 w-4" />
            {t.auth.backToHome}
          </button>
          <div className="flex items-center gap-3">
            <LanguageSelector compact />
            <BizmasterLogo showMark />
          </div>
        </div>

        <div className="mx-auto my-10 w-full max-w-md">
          <h1 className="font-display text-3xl font-bold tracking-tight text-[#0B1F3A]">
            {mode === 'register' ? t.auth.registerTitle : t.auth.loginTitle}
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            {mode === 'register' ? t.auth.registerSubtitle : t.auth.loginSubtitle}
          </p>

          {error && (
            <div className="mt-5">
              <AlertBanner type="error" message={error} onDismiss={() => setError(null)} />
            </div>
          )}

          {notice && (
            <div className="mt-5">
              <AlertBanner type="success" message={notice} onDismiss={() => setNotice(null)} />
            </div>
          )}

          {!canUseGoogleSignIn ? (
            <div className="mt-6 rounded-xl border border-emerald-200 bg-emerald-50/80 px-4 py-3 text-xs leading-relaxed text-emerald-950">
              {isSw
                ? 'Kwenye toleo hili la app ya Android, ingia kwa Barua Pepe & Nenosiri hapa chini (au pakua toleo jipya la APK lenye Google Sign-In).'
                : 'In this version of the Android app, sign in with Email & Password below (or install the updated APK with native Google Sign-In).'}
            </div>
          ) : (
            <>
              {/* Google Sign-In button (web / PWA / Capacitor native plugin) */}
              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={googleLoading || loading}
                className="mt-6 flex w-full items-center justify-center gap-3 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-[#0B1F3A] transition-colors hover:bg-slate-50 disabled:opacity-60"
              >
                <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82Z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24Z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09Z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96Z"
                  />
                </svg>
                {googleLoading ? t.auth.connectingGoogle : t.auth.continueWithGoogle}
              </button>

              <div className="my-6 flex items-center gap-3 text-xs text-slate-400">
                <span className="h-px flex-1 bg-slate-200" />
                <span>{t.auth.orEmailPassword}</span>
                <span className="h-px flex-1 bg-slate-200" />
              </div>
            </>
          )}

          <form
            onSubmit={handleSubmit}
            className={`space-y-4 ${!canUseGoogleSignIn ? 'mt-5' : ''}`}
          >
            {mode === 'register' && (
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
            )}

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
                    className="mb-1.5 text-xs font-medium text-[#047857] hover:underline disabled:opacity-50"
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
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-500 hover:text-[#0B1F3A]"
                  aria-label={showPassword ? t.auth.hidePassword : t.auth.showPassword}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading || googleLoading}
              className="mt-2 w-full rounded-lg bg-[#047857] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#065f46] disabled:opacity-60"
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
                onSwitchMode(mode === 'register' ? 'login' : 'register');
              }}
              className="font-semibold text-[#047857] hover:underline"
            >
              {mode === 'register' ? t.auth.switchToLogin : t.auth.switchToRegister}
            </button>
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
          <p>{t.auth.securityNote}</p>
          <a href="/privacy" className="font-medium text-[#047857] hover:underline whitespace-nowrap">
            {language === 'sw' ? 'Sera ya Faragha' : 'Privacy Policy'}
          </a>
        </div>
      </div>

      {/* Right editorial image panel */}
      <div className="relative hidden overflow-hidden bg-[#0B1F3A] lg:col-span-6 lg:block">
        {!imgFailed && (
          <img
            src={SETUP_IMG}
            alt={t.auth.sideImageAlt}
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="h-full w-full object-cover opacity-90"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-[#061325]/90 via-[#0B1F3A]/40 to-transparent" />
        <div className="absolute bottom-12 left-12 right-12 text-white">
          <p className="text-sm font-medium text-emerald-300">{t.common.brandName}</p>
          <h2 className="mt-2 font-display text-3xl font-bold leading-tight">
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

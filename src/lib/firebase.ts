import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithCredential,
  signInWithCustomToken,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  updateProfile,
  signOut,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';
import { apiUrl } from './apiBase';

interface NativeFirebaseAuthPlugin {
  signInWithGoogle?: (options?: { skipNativeAuth?: boolean }) => Promise<{
    credential?: {
      idToken?: string | null;
      accessToken?: string | null;
    } | null;
  }>;
}

function getNativeFirebaseAuthPlugin(): NativeFirebaseAuthPlugin | null {
  if (typeof window === 'undefined') return null;
  const cap = (
    window as unknown as {
      Capacitor?: {
        isNativePlatform?: () => boolean;
        Plugins?: { FirebaseAuthentication?: NativeFirebaseAuthPlugin };
      };
    }
  ).Capacitor;
  if (!cap?.isNativePlatform?.()) return null;
  const plugin = cap.Plugins?.FirebaseAuthentication;
  return plugin && typeof plugin.signInWithGoogle === 'function' ? plugin : null;
}

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const googleAuthProvider = new GoogleAuthProvider();
googleAuthProvider.setCustomParameters({ prompt: 'select_account' });

export function isNativeAndroidWebView(): boolean {
  if (typeof window === 'undefined') return false;
  const cap = (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } })
    .Capacitor;
  if (cap?.isNativePlatform?.()) return true;
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  return /Android/i.test(ua) && /;\s*wv\)/i.test(ua);
}

export function hasNativeGoogleSignIn(): boolean {
  return Boolean(getNativeFirebaseAuthPlugin());
}

export async function signInWithGoogle() {
  const nativePlugin = getNativeFirebaseAuthPlugin();
  if (nativePlugin?.signInWithGoogle) {
    const result = await nativePlugin.signInWithGoogle({ skipNativeAuth: true });
    const idToken = result?.credential?.idToken;
    if (!idToken) {
      throw new Error(
        'Imeshindikana kupata ruhusa ya Google (idToken). Hakikisha google-services.json na SHA-1 vimewekwa kwenye Firebase Console.',
      );
    }
    const credential = GoogleAuthProvider.credential(idToken);
    return signInWithCredential(auth, credential);
  }
  return signInWithPopup(auth, googleAuthProvider);
}

export async function resetPasswordByEmail(email: string) {
  await sendPasswordResetEmail(auth, email.trim());
}

export async function registerWithEmail(
  fullName: string,
  email: string,
  password: string,
) {
  const credential = await createUserWithEmailAndPassword(auth, email.trim(), password);
  if (fullName.trim()) {
    await updateProfile(credential.user, { displayName: fullName.trim() });
  }
  await credential.user.getIdToken(true);
  return credential.user;
}

export async function loginWithEmail(email: string, password: string) {
  const credential = await signInWithEmailAndPassword(auth, email.trim(), password);
  return credential.user;
}

export async function loginWithCustomToken(customToken: string) {
  const credential = await signInWithCustomToken(auth, customToken);
  return credential.user;
}

export const logOut = () => signOut(auth);

export async function authFetch(input: string, init: RequestInit = {}): Promise<Response> {
  await auth.authStateReady();
  const user = auth.currentUser;
  if (!user) {
    throw new Error('You must be signed in to perform this action.');
  }
  const token = await user.getIdToken();
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${token}`);
  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  return fetch(apiUrl(input), { ...init, headers });
}

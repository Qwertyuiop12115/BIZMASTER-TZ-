const RAW_API_BASE =
  typeof import.meta !== 'undefined' && import.meta.env?.VITE_API_BASE_URL
    ? String(import.meta.env.VITE_API_BASE_URL).trim().replace(/\/+$/, '')
    : '';

/**
 * Resolves relative API/asset paths against VITE_API_BASE_URL when the frontend
 * is bundled directly inside the offline-first Android Capacitor APK.
 * On web/PWA deployments, returns the relative path unchanged.
 */
export function apiUrl(path: string): string {
  if (!RAW_API_BASE || /^https?:\/\//i.test(path)) {
    return path;
  }
  return `${RAW_API_BASE}${path.startsWith('/') ? path : `/${path}`}`;
}

export function isBundledOfflineApk(): boolean {
  return Boolean(RAW_API_BASE);
}

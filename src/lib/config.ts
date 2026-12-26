/* Server default = server web GadgetCare (gadgetcare.vercel.app).
   Semua data aplikasi (akun, servis, kas, gudang, pelanggan) hidup di
   server yang sama dengan web, memakai akun yang sama pula.
   Dapat diganti di Pengaturan bila nanti memakai server sendiri. */

const STORAGE_KEY = "gadgetcare.serverUrl";

export const DEFAULT_SERVER_URL = "https://gadgetcare.vercel.app";

/** Optional build-time default, e.g. VITE_SERVER_URL=https://gadgetcare.vercel.app */
const ENV_URL: string = (import.meta.env.VITE_SERVER_URL as string | undefined) ?? "";

export function normalizeServerUrl(raw: string): string {
  let url = raw.trim();
  if (!url) return "";
  if (!/^https?:\/\//i.test(url)) url = `https://${url}`;
  return url.replace(/\/+$/, "");
}

/** Stored override (set in Settings) wins over the build-time default. */
export function getServerUrl(): string {
  try {
    return normalizeServerUrl(localStorage.getItem(STORAGE_KEY) || ENV_URL || DEFAULT_SERVER_URL);
  } catch {
    return normalizeServerUrl(ENV_URL || DEFAULT_SERVER_URL);
  }
}

export function setServerUrl(raw: string): string {
  const url = normalizeServerUrl(raw);
  try {
    localStorage.setItem(STORAGE_KEY, url);
  } catch {
    /* storage unavailable - keep session in memory only */
  }
  return url;
}

export function clearServerUrl(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* ignore */
  }
}

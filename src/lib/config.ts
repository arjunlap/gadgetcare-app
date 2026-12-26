const STORAGE_KEY = "gadgetcare.serverUrl";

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
    return normalizeServerUrl(localStorage.getItem(STORAGE_KEY) || ENV_URL);
  } catch {
    return normalizeServerUrl(ENV_URL);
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

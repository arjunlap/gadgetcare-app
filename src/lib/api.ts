/* ============================================================
   Klien API GadgetCare — MODE FULL ONLINE via SERVER WEB (v0.1.5).
   Server = server yang sama dengan web GadgetCare
   (default: https://gadgetcare.vercel.app) — akun & data yang sama.

   Autentikasi memakai cookie sesi server (mis. rbm_session):
   - Cookie ditangkap dari header Set-Cookie respons, disimpan di
     localStorage, dan dikirim kembali pada setiap permintaan.
   - Permintaan dikirim lewat jembatan HTTP native (command Rust
     `api_fetch`, reqwest) sehingga tidak terkena CORS webview dan
     berperilaku sama di Windows/macOS/Linux/Android.
   - Di browser (vite dev) memakai fetch biasa sebagai fallback.
   ============================================================ */

import { useEffect, useState } from "react";
import { getServerUrl } from "./config";

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  role: string;
  storeName?: string;
  username?: string;
}

export interface RegisterPayload {
  username: string;
  storeName?: string;
  email: string;
  password: string;
}

export class ApiError extends Error {
  status: number;
  kind: "network" | "auth" | "config" | "server";

  constructor(kind: ApiError["kind"], status: number, message: string) {
    super(message);
    this.kind = kind;
    this.status = status;
  }
}

/* ============ jembatan HTTP native (Rust) ============ */

interface BridgeResponse {
  status: number;
  body: string;
  set_cookies: string[];
}

type BridgeInvoke = (cmd: string, args: Record<string, unknown>) => Promise<unknown>;

declare global {
  interface Window {
    __TAURI_INTERNALS__?: { invoke: BridgeInvoke };
  }
}

export function hasNativeBridge(): boolean {
  return typeof window !== "undefined" && !!window.__TAURI_INTERNALS__;
}

async function bridgeFetch(
  url: string,
  init?: { method?: string; body?: string; cookie?: string },
): Promise<BridgeResponse> {
  if (hasNativeBridge()) {
    const res = (await window.__TAURI_INTERNALS__!.invoke("api_fetch", {
      method: init?.method ?? "GET",
      url,
      body: init?.body ?? null,
      cookie: init?.cookie ?? null,
    })) as BridgeResponse;
    return {
      status: res.status,
      body: res.body ?? "",
      set_cookies: Array.isArray(res.set_cookies) ? res.set_cookies : [],
    };
  }
  /* fallback browser (mode dev) — cookie dikelola browser sendiri */
  const res = await fetch(url, {
    method: init?.method ?? "GET",
    credentials: "include",
    headers: init?.body ? { "Content-Type": "application/json" } : undefined,
    body: init?.body,
  });
  const text = await res.text();
  return { status: res.status, body: text, set_cookies: [] };
}

/* ============ cookie sesi (localStorage) ============ */

const COOKIE_KEY = "gc.server.cookie";
const USER_KEY = "gc.server.user";

function readJar(): Record<string, string> {
  try {
    const raw = localStorage.getItem(COOKIE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, string>) : {};
  } catch {
    return {};
  }
}

function writeJar(jar: Record<string, string>): void {
  try {
    if (Object.keys(jar).length === 0) localStorage.removeItem(COOKIE_KEY);
    else localStorage.setItem(COOKIE_KEY, JSON.stringify(jar));
  } catch {
    /* storage penuh / tidak tersedia */
  }
}

/** Menyerap header Set-Cookie dari respons ke dalam jar sesi. */
function absorbSetCookies(setCookies: string[]): void {
  if (!setCookies?.length) return;
  const jar = readJar();
  for (const sc of setCookies) {
    const first = sc.split(";", 1)[0] ?? "";
    const eq = first.indexOf("=");
    if (eq <= 0) continue;
    const name = first.slice(0, eq).trim();
    const value = first.slice(eq + 1).trim();
    if (!name) continue;
    /* Set-Cookie dengan masa berlaku habis / hapus */
    if (/expires=Thu,\s*01\s+Jan\s+1970/i.test(sc) || value === "") delete jar[name];
    else jar[name] = value;
  }
  writeJar(jar);
}

export function getCookieHeader(): string {
  const jar = readJar();
  return Object.entries(jar)
    .map(([k, v]) => `${k}=${v}`)
    .join("; ");
}

export function getCachedUser(): SessionUser | null {
  try {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? (JSON.parse(raw) as SessionUser) : null;
  } catch {
    return null;
  }
}

export function setCachedUser(user: SessionUser | null): void {
  try {
    if (user) localStorage.setItem(USER_KEY, JSON.stringify(user));
    else localStorage.removeItem(USER_KEY);
  } catch {
    /* ignore */
  }
}

/** Bersihkan sesi (cookie + user cache). */
export function clearSession(): void {
  writeJar({});
  setCachedUser(null);
}

/* ============ status koneksi (dipakai chip topbar) ============ */

export type ConnStatus = "ok" | "offline" | "checking";

export interface ConnState {
  status: ConnStatus;
  pending: number;
  lastOkAt: string | null;
  message: string;
}

let conn: ConnState = { status: "checking", pending: 0, lastOkAt: null, message: "" };
const connListeners = new Set<() => void>();

export function getConnState(): ConnState {
  return { ...conn };
}

export function subscribeConn(fn: () => void): () => void {
  connListeners.add(fn);
  return () => {
    connListeners.delete(fn);
  };
}

/** Hook React: langganan status koneksi (dipakai chip topbar & Settings). */
export function useConnState(): ConnState {
  const [s, setS] = useState<ConnState>(getConnState());
  useEffect(() => subscribeConn(() => setS(getConnState())), []);
  return s;
}

export function setConnPending(pending: number): void {
  conn = { ...conn, pending };
  connListeners.forEach((f) => f());
}

function setConn(patch: Partial<ConnState>): void {
  conn = { ...conn, ...patch };
  connListeners.forEach((f) => f());
}

export function markConnOk(): void {
  setConn({ status: "ok", lastOkAt: new Date().toISOString(), message: "" });
}

export function markConnOffline(message: string): void {
  setConn({ status: "offline", message });
}

export function markConnChecking(): void {
  setConn({ status: "checking" });
}

/* ============ request dasar ============ */

function safeJson(text: string): unknown {
  try {
    return text ? JSON.parse(text) : null;
  } catch {
    return null;
  }
}

function errorOf(data: unknown, fallback: string): string {
  if (data && typeof data === "object" && "error" in data) {
    const e = (data as { error?: unknown }).error;
    if (typeof e === "string" && e) return e;
  }
  return fallback;
}

interface RawResult<T> {
  status: number;
  data: T;
}

async function request<T>(path: string, init?: { method?: string; body?: unknown }): Promise<RawResult<T>> {
  const base = getServerUrl();
  if (!base) {
    throw new ApiError("config", 0, "Server belum dikonfigurasi. Isi alamat server terlebih dahulu.");
  }
  let res: BridgeResponse;
  try {
    res = await bridgeFetch(`${base}${path}`, {
      method: init?.method ?? "GET",
      body: init?.body !== undefined ? JSON.stringify(init.body) : undefined,
      cookie: getCookieHeader(),
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    markConnOffline("Tidak bisa menghubungi server.");
    throw new ApiError("network", 0, `Tidak bisa menghubungi ${base}. Periksa koneksi internet atau alamat server. (${msg})`);
  }
  const data = safeJson(res.body) as T;
  absorbSetCookies(res.set_cookies ?? []);
  if (res.status !== 0) markConnOk();
  if (res.status === 401) {
    clearSession();
    throw new ApiError("auth", 401, errorOf(data, "Sesi berakhir. Silakan masuk kembali."));
  }
  if (res.status < 200 || res.status >= 300) {
    throw new ApiError("server", res.status, errorOf(data, `Permintaan gagal (HTTP ${res.status}).`));
  }
  return { status: res.status, data };
}

/** Helper umum untuk data layer (remote-store). */
export async function apiGet<T>(path: string): Promise<T> {
  return (await request<T>(path)).data;
}

export async function apiSend<T = unknown>(method: string, path: string, body?: unknown): Promise<T> {
  return (await request<T>(path, { method: method.toUpperCase(), body })).data;
}

/* ============ endpoint auth ============ */

function normalizeUser(u: Partial<SessionUser> & Record<string, unknown>): SessionUser {
  const email = String(u.email ?? "");
  const name = String(u.name ?? u.username ?? (email ? email.split("@")[0] : "Pengguna")) || "Pengguna";
  return {
    id: String(u.id ?? ""),
    email,
    name,
    role: String(u.role ?? "OWNER").toUpperCase(),
    storeName: u.storeName ? String(u.storeName) : undefined,
    username: u.username ? String(u.username) : undefined,
  };
}

export async function login(email: string, password: string): Promise<SessionUser> {
  await request("/api/auth/login", { method: "POST", body: { email, password } });
  const u = await me();
  if (!u) throw new ApiError("auth", 401, "Login berhasil tetapi sesi tidak dapat dibaca. Coba lagi.");
  return u;
}

export async function registerStore(payload: RegisterPayload): Promise<SessionUser> {
  await request("/api/auth/register", {
    method: "POST",
    body: {
      username: payload.username,
      storeName: payload.storeName || payload.username,
      email: payload.email,
      password: payload.password,
    },
  });
  let u: SessionUser | null = null;
  try {
    u = await me();
  } catch {
    u = null;
  }
  if (!u) {
    throw new ApiError(
      "auth",
      401,
      "Registrasi berhasil. Silakan masuk dengan akun baru Anda.",
    );
  }
  return u;
}

export async function me(): Promise<SessionUser | null> {
  const res = await request<{ user: unknown }>("/api/auth/me");
  const raw = (res.data && typeof res.data === "object" ? (res.data as { user?: unknown }).user : null) as
    | Partial<SessionUser>
    & Record<string, unknown>
    | null;
  if (!raw || typeof raw !== "object") return null;
  const user = normalizeUser(raw);
  setCachedUser(user);
  return user;
}

export async function logout(): Promise<void> {
  try {
    await request("/api/auth/logout", { method: "POST", body: {} });
  } catch {
    /* best effort */
  }
  clearSession();
}

/** Uji koneksi: respons apa pun (termasuk 401) berarti server hidup. */
export async function health(): Promise<{ ok: boolean; serverTime: string }> {
  const base = getServerUrl();
  if (!base) throw new ApiError("config", 0, "Server belum dikonfigurasi.");
  const res = await bridgeFetch(`${base}/api/auth/me`, { cookie: getCookieHeader() });
  if (res.status === 0) throw new ApiError("network", 0, "Tidak ada respons dari server.");
  markConnOk();
  return { ok: true, serverTime: new Date().toISOString() };
}

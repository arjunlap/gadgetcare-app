/* ============================================================
   Klien API GadgetCare — MODE FULL ONLINE (v0.1.4).
   Server adalah sumber kebenaran data. Semua request memakai
   Authorization: Bearer <token> (token disimpan di localStorage),
   sehingga tidak tergantung cookie/SameSite dan aman di semua
   platform webview (Windows/macOS/Linux/Android).

   Kontrak server: lihat server/README.md di repo.
   ============================================================ */

import { useEffect, useState } from "react";
import { getServerUrl } from "./config";

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  role: string;
  storeName?: string;
}

export interface RegisterPayload {
  storeName: string;
  email: string;
  password: string;
}

export type SyncEntity = "service" | "customer" | "item" | "kas" | "movement";

export interface BootstrapData {
  service: Record<string, unknown>[];
  customer: Record<string, unknown>[];
  item: Record<string, unknown>[];
  kas: Record<string, unknown>[];
  movement: Record<string, unknown>[];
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

/* ============ token & sesi (localStorage) ============ */

const TOKEN_KEY = "gc.server.token";
const USER_KEY = "gc.server.user";

export function getToken(): string {
  try {
    return localStorage.getItem(TOKEN_KEY) ?? "";
  } catch {
    return "";
  }
}

export function setToken(token: string): void {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* storage penuh / tidak tersedia */
  }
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

interface ApiResponse<T> {
  status: number;
  data: T;
}

async function request<T>(path: string, init?: { method?: string; body?: unknown }): Promise<ApiResponse<T>> {
  const base = getServerUrl();
  if (!base) {
    throw new ApiError("config", 0, "Server belum dikonfigurasi. Isi alamat server terlebih dahulu.");
  }
  const token = getToken();
  let res: Response;
  try {
    res = await fetch(`${base}${path}`, {
      method: init?.method ?? "GET",
      credentials: "omit",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: init?.body !== undefined ? JSON.stringify(init.body) : undefined,
    });
  } catch {
    markConnOffline("Tidak bisa menghubungi server.");
    throw new ApiError("network", 0, `Tidak bisa menghubungi ${base}. Periksa koneksi internet atau alamat server.`);
  }
  const data = (await res.json().catch(() => null)) as unknown;
  if (!res.ok) {
    const message =
      data && typeof data === "object" && "error" in data && typeof (data as { error?: unknown }).error === "string"
        ? (data as { error: string }).error
        : `Permintaan gagal (HTTP ${res.status}).`;
    if (res.status === 401) {
      /* sesi kedaluwarsa/invalid di mana pun -> anggap harus login ulang */
      setToken("");
      setCachedUser(null);
      throw new ApiError("auth", 401, message);
    }
    throw new ApiError("server", res.status, message);
  }
  markConnOk();
  return { status: res.status, data: data as T };
}

/* ============ endpoint auth ============ */

interface AuthResponse {
  token: string;
  user: SessionUser;
}

function rememberSession(res: AuthResponse): SessionUser {
  setToken(res.token);
  setCachedUser(res.user);
  return res.user;
}

export async function registerStore(payload: RegisterPayload): Promise<SessionUser> {
  const res = await request<AuthResponse>("/api/auth/register", { method: "POST", body: payload });
  return rememberSession(res.data);
}

export async function login(email: string, password: string): Promise<SessionUser> {
  const res = await request<AuthResponse>("/api/auth/login", {
    method: "POST",
    body: { email, password },
  });
  return rememberSession(res.data);
}

export async function me(): Promise<SessionUser | null> {
  const res = await request<{ user: SessionUser }>("/api/auth/me");
  setCachedUser(res.data.user);
  return res.data.user;
}

export async function logout(): Promise<void> {
  try {
    await request("/api/auth/logout", { method: "POST", body: {} });
  } catch {
    /* best effort */
  }
  setToken("");
  setCachedUser(null);
}

export async function health(): Promise<{ ok: boolean; serverTime: string }> {
  const res = await request<{ ok: boolean; serverTime: string }>("/api/health");
  return res.data;
}

/* ============ endpoint data ============ */

export async function bootstrap(): Promise<{ user: SessionUser; data: BootstrapData; serverTime: string }> {
  const res = await request<{ user: SessionUser; data: BootstrapData; serverTime: string }>("/api/bootstrap");
  return res.data;
}

export async function putRecord(entity: SyncEntity, record: Record<string, unknown>): Promise<void> {
  const id = String(record.id ?? "");
  await request(`/api/data/${entity}/${encodeURIComponent(id)}`, { method: "PUT", body: record });
}

export async function deleteRecord(entity: SyncEntity, id: string): Promise<void> {
  await request(`/api/data/${entity}/${encodeURIComponent(id)}`, { method: "DELETE" });
}

export async function importData(data: BootstrapData): Promise<number> {
  const res = await request<{ ok: boolean; imported: number }>("/api/import", { method: "POST", body: { data } });
  return res.data.imported ?? 0;
}

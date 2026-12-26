import { getServerUrl } from "./config";

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  role: string;
  storeId: string | null;
}

export interface DashboardRow {
  key: string;
  name: string;
  laba: number | null;
  pengeluaran: number | null;
}

export interface DashboardData {
  monthISO: string;
  rows: DashboardRow[];
  totalLaba: number;
  totalPengeluaran: number;
  profit: number;
  asset: {
    product: number;
    sparepart: number;
    perangkat: number;
    capex: number;
    total: number;
  };
  noteService: { invoice: string; customerName: string; description: string }[];
  lowStock: {
    count: number;
    items: {
      id: string;
      name: string;
      itemType: string;
      code: string;
      stock: number;
      minStock: number;
      unit: string;
      storage: string;
      storageSub: string;
    }[];
  };
}

export interface RegisterPayload {
  username: string;
  email: string;
  password: string;
  confirmPassword: string;
  storeName: string;
  storeAddress: string;
  phoneCode: string;
  phone: string;
  token: string;
}

export interface RegisterResult {
  ok: boolean;
  user: SessionUser;
  storeUrl: string;
  expiry: string;
  trial: boolean;
}

export class ApiError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const base = getServerUrl();
  if (!base) {
    throw new ApiError(
      0,
      "Server belum dikonfigurasi. Buka Settings untuk mengisi alamat server GadgetCare."
    );
  }
  let res: Response;
  try {
    res = await fetch(`${base}${path}`, {
      ...init,
      credentials: "include",
      headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
    });
  } catch {
    throw new ApiError(
      0,
      `Tidak bisa menghubungi ${base}. Periksa koneksi internet atau alamat server di Settings.`
    );
  }
  const data = (await res.json().catch(() => null)) as unknown;
  if (!res.ok) {
    const message =
      data &&
      typeof data === "object" &&
      "error" in data &&
      typeof (data as { error?: unknown }).error === "string"
        ? (data as { error: string }).error
        : `Permintaan gagal (HTTP ${res.status}).`;
    throw new ApiError(res.status, message);
  }
  return data as T;
}

export function login(email: string, password: string): Promise<{ user: SessionUser }> {
  return request("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password, role: "OWNER" }),
  });
}

export function register(payload: RegisterPayload): Promise<RegisterResult> {
  return request("/api/auth/register", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function me(): Promise<SessionUser | null> {
  // 401 simply means "not logged in", not a hard failure.
  try {
    const data = await request<{ user: SessionUser | null }>("/api/auth/me");
    return data.user;
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) return null;
    throw err;
  }
}

export async function logout(): Promise<void> {
  try {
    await request("/api/auth/logout", { method: "POST", body: JSON.stringify({}) });
  } catch {
    /* best effort - cookie will expire on its own */
  }
}

export function dashboard(monthOffset: number): Promise<DashboardData> {
  return request(`/api/dashboard?monthOffset=${monthOffset}`);
}

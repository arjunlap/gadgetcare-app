/* ============================================================
   Penyimpanan lokal (offline-first) — replika API web asli.
   Semua data disimpan di localStorage perangkat sehingga
   aplikasi native berjalan penuh TANPA server/internet.
   ============================================================ */

export type Role = "OWNER" | "CASHIER" | "TECHNICIAN" | "WAREHOUSE";

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  role: Role;
}

export type ServiceStatus = "ANTRI" | "PROSES" | "SELESAI" | "BATAL" | "DIAMBIL" | "REFUND";

export interface Service {
  id: string;
  invoice: string;
  customerName: string;
  phone: string;
  device: string;
  complaint: string;
  cost: number;
  status: ServiceStatus;
  cashier: string;
  technician: string;
  createdAt: string;
  updatedAt: string;
}

export interface Customer {
  id: string;
  name: string;
  phone: string;
  address: string;
  note: string;
  createdAt: string;
}

export type ItemType = "DEVICE" | "SPAREPART" | "PRODUCT";

export interface Item {
  id: string;
  type: ItemType;
  name: string;
  sku: string;
  stock: number;
  price: number;
  createdAt: string;
}

export interface KasEntry {
  id: string;
  kind: "IN" | "OUT";
  amount: number;
  note: string;
  createdAt: string;
}

const K = {
  accounts: "gc.local.accounts",
  session: "gc.local.session",
  services: "gc.local.services",
  customers: "gc.local.customers",
  items: "gc.local.items",
  kas: "gc.local.kas",
};

interface Account extends SessionUser {
  password: string;
}

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage penuh / tidak tersedia */
  }
}

function uid(): string {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

function nextInvoice(services: Service[]): string {
  const n = services.length + 1;
  return `INV-${new Date().getFullYear()}${String(new Date().getMonth() + 1).padStart(2, "0")}-${String(n).padStart(4, "0")}`;
}

/* =================== AUTH (offline lokal) =================== */

export function hasAccounts(): boolean {
  return read<Account[]>(K.accounts, []).length > 0;
}

export function registerStore(input: {
  storeName: string;
  email: string;
  password: string;
}): { user: SessionUser } | { error: string } {
  const accounts = read<Account[]>(K.accounts, []);
  if (accounts.some((a) => a.email.toLowerCase() === input.email.trim().toLowerCase())) {
    return { error: "Email sudah terdaftar." };
  }
  const acc: Account = {
    id: uid(),
    email: input.email.trim(),
    name: input.storeName.trim() || "Owner",
    password: input.password,
    role: "OWNER",
  };
  accounts.push(acc);
  write(K.accounts, accounts);
  const user: SessionUser = { id: acc.id, email: acc.email, name: acc.name, role: acc.role };
  write(K.session, user);
  return { user };
}

export function login(email: string, password: string): { user: SessionUser } | { error: string } {
  const accounts = read<Account[]>(K.accounts, []);
  const acc = accounts.find(
    (a) => a.email.toLowerCase() === email.trim().toLowerCase() && a.password === password,
  );
  if (!acc) return { error: "Email atau kata sandi salah." };
  const user: SessionUser = { id: acc.id, email: acc.email, name: acc.name, role: acc.role };
  write(K.session, user);
  return { user };
}

export function getSession(): SessionUser | null {
  return read<SessionUser | null>(K.session, null);
}

export function logout(): void {
  try {
    localStorage.removeItem(K.session);
  } catch {
    /* ignore */
  }
}

/* =================== SERVICE =================== */

export function listServices(status?: ServiceStatus | "ALL"): Service[] {
  const all = read<Service[]>(K.services, []);
  const sorted = [...all].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  if (!status || status === "ALL") return sorted;
  return sorted.filter((s) => s.status === status);
}

export function addService(input: {
  customerName: string;
  phone: string;
  device: string;
  complaint: string;
  cost: number;
  cashier: string;
  technician?: string;
}): Service {
  const services = read<Service[]>(K.services, []);
  const now = new Date().toISOString();
  const svc: Service = {
    id: uid(),
    invoice: nextInvoice(services),
    customerName: input.customerName.trim(),
    phone: input.phone.trim(),
    device: input.device.trim(),
    complaint: input.complaint.trim(),
    cost: Math.max(0, Math.round(input.cost || 0)),
    status: "ANTRI",
    cashier: input.cashier,
    technician: input.technician?.trim() || "",
    createdAt: now,
    updatedAt: now,
  };
  services.push(svc);
  write(K.services, services);
  return svc;
}

export function updateServiceStatus(id: string, status: ServiceStatus): void {
  const services = read<Service[]>(K.services, []);
  const idx = services.findIndex((s) => s.id === id);
  if (idx < 0) return;
  services[idx] = { ...services[idx], status, updatedAt: new Date().toISOString() };
  write(K.services, services);

  /* SELESAI/DIAMBIL otomatis tercatat sebagai pemasukan kas (seperti alur web) */
  if (status === "DIAMBIL" && services[idx].cost > 0) {
    const kas = read<KasEntry[]>(K.kas, []);
    const already = kas.some((k) => k.note.includes(services[idx].invoice));
    if (!already) {
      kas.push({
        id: uid(),
        kind: "IN",
        amount: services[idx].cost,
        note: `Servis ${services[idx].invoice} - ${services[idx].customerName}`,
        createdAt: new Date().toISOString(),
      });
      write(K.kas, kas);
    }
  }
}

export function serviceSummary(): Record<ServiceStatus, number> {
  const all = read<Service[]>(K.services, []);
  const sum: Record<ServiceStatus, number> = {
    ANTRI: 0, PROSES: 0, SELESAI: 0, BATAL: 0, DIAMBIL: 0, REFUND: 0,
  };
  for (const s of all) sum[s.status] += 1;
  return sum;
}

/* =================== CUSTOMER =================== */

export function listCustomers(): Customer[] {
  return read<Customer[]>(K.customers, []).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function addCustomer(input: { name: string; phone: string; address: string; note: string }): Customer {
  const list = read<Customer[]>(K.customers, []);
  const c: Customer = {
    id: uid(),
    name: input.name.trim(),
    phone: input.phone.trim(),
    address: input.address.trim(),
    note: input.note.trim(),
    createdAt: new Date().toISOString(),
  };
  list.push(c);
  write(K.customers, list);
  return c;
}

export function removeCustomer(id: string): void {
  write(K.customers, read<Customer[]>(K.customers, []).filter((c) => c.id !== id));
}

/* =================== ITEMS (device/sparepart/produk) =================== */

export function listItems(type?: ItemType): Item[] {
  const all = read<Item[]>(K.items, []);
  const sorted = [...all].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return type ? sorted.filter((i) => i.type === type) : sorted;
}

export function addItem(input: { type: ItemType; name: string; sku: string; stock: number; price: number }): Item {
  const list = read<Item[]>(K.items, []);
  const it: Item = {
    id: uid(),
    type: input.type,
    name: input.name.trim(),
    sku: input.sku.trim(),
    stock: Math.max(0, Math.round(input.stock || 0)),
    price: Math.max(0, Math.round(input.price || 0)),
    createdAt: new Date().toISOString(),
  };
  list.push(it);
  write(K.items, list);
  return it;
}

export function removeItem(id: string): void {
  write(K.items, read<Item[]>(K.items, []).filter((i) => i.id !== id));
}

/* =================== KAS =================== */

export function listKas(): KasEntry[] {
  return read<KasEntry[]>(K.kas, []).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function addKas(kind: "IN" | "OUT", amount: number, note: string): KasEntry {
  const list = read<KasEntry[]>(K.kas, []);
  const e: KasEntry = {
    id: uid(),
    kind,
    amount: Math.max(0, Math.round(amount || 0)),
    note: note.trim(),
    createdAt: new Date().toISOString(),
  };
  list.push(e);
  write(K.kas, list);
  return e;
}

export function kasBalance(): { in: number; out: number; balance: number } {
  const list = read<KasEntry[]>(K.kas, []);
  const inTotal = list.filter((k) => k.kind === "IN").reduce((a, k) => a + k.amount, 0);
  const outTotal = list.filter((k) => k.kind === "OUT").reduce((a, k) => a + k.amount, 0);
  return { in: inTotal, out: outTotal, balance: inTotal - outTotal };
}

/* =================== RESET =================== */

export function factoryReset(): void {
  for (const key of [K.services, K.customers, K.items, K.kas]) {
    try {
      localStorage.removeItem(key);
    } catch {
      /* ignore */
    }
  }
}

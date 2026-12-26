/* ============================================================
   Penyimpanan lokal (offline-first) v2 — GadgetCare Native.
   Semua data tersimpan di localStorage perangkat sehingga
   aplikasi berjalan penuh TANPA server/internet.

   v2: skema lengkap (edit/hapus semua modul, riwayat stok,
   status bayar, kategori kas, stok minimum) + antrian outbox
   untuk sinkronisasi server (dipakai oleh lib/sync.ts).

   Konvensi sync-friendly:
   - Setiap record punya `updatedAt` (ISO) dan flag `deleted`.
   - Hapus = tombstone (deleted=true), bukan hapus fisik,
     agar perubahan bisa disinkronkan ke server.
   - Setiap mutasi lokal masuk ke outbox (gc.local.outbox).
   ============================================================ */

export type Role = "OWNER" | "CASHIER" | "TECHNICIAN" | "WAREHOUSE";

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  role: Role;
}

export type ServiceStatus = "ANTRI" | "PROSES" | "SELESAI" | "BATAL" | "DIAMBIL" | "REFUND";
export type PaymentMethod = "CASH" | "TRANSFER" | "QRIS" | "TEMPO";

export interface Service {
  id: string;
  invoice: string;
  customerId: string;
  customerName: string;
  phone: string;
  device: string;
  complaint: string;
  note: string;
  cost: number;
  downPayment: number;
  paid: boolean;
  paymentMethod: PaymentMethod;
  status: ServiceStatus;
  cashier: string;
  technician: string;
  deleted: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Customer {
  id: string;
  name: string;
  phone: string;
  address: string;
  note: string;
  deleted: boolean;
  createdAt: string;
  updatedAt: string;
}

export type ItemType = "DEVICE" | "SPAREPART" | "PRODUCT";

export interface Item {
  id: string;
  type: ItemType;
  name: string;
  sku: string;
  unit: string;
  storage: string;
  storageSub: string;
  stock: number;
  minStock: number;
  price: number;
  deleted: boolean;
  createdAt: string;
  updatedAt: string;
}

export type StockKind = "IN" | "OUT";

export interface StockMovement {
  id: string;
  itemId: string;
  itemName: string;
  kind: StockKind;
  qty: number;
  note: string;
  createdAt: string;
  updatedAt: string;
}

export type KasKind = "IN" | "OUT";

export const KAS_CATEGORIES: Record<KasKind, string[]> = {
  IN: ["SERVIS", "PENJUALAN", "MODAL", "LAIN"],
  OUT: ["SUPPLIER", "GAJI", "SEWA", "CAPEX", "LAIN"],
};

export interface KasEntry {
  id: string;
  kind: KasKind;
  category: string;
  amount: number;
  note: string;
  refService: string;
  deleted: boolean;
  createdAt: string;
  updatedAt: string;
}

/* ============ entitas sinkron ============ */

export type SyncEntity = "service" | "customer" | "item" | "kas" | "movement";

export interface OutboxEntry {
  id: string;
  entity: SyncEntity;
  op: "put" | "del";
  record: unknown;
  at: string;
}

export interface SyncMeta {
  lastPullAt: string | null;
  lastSyncOkAt: string | null;
  lastError: string;
  deviceId: string;
}

const K = {
  accounts: "gc.local.accounts",
  session: "gc.local.session",
  services: "gc.local.services",
  customers: "gc.local.customers",
  items: "gc.local.items",
  movements: "gc.local.movements",
  kas: "gc.local.kas",
  outbox: "gc.local.outbox",
  syncMeta: "gc.local.syncMeta",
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

function nowISO(): string {
  return new Date().toISOString();
}

/* ============ outbox (antrian perubahan utk server) ============ */

const dataListeners = new Set<() => void>();

/** Berlangganan notifikasi perubahan data lokal (dipakai mesin sync). */
export function onDataChanged(fn: () => void): () => void {
  dataListeners.add(fn);
  return () => {
    dataListeners.delete(fn);
  };
}

function notifyChange(): void {
  dataListeners.forEach((f) => f());
}

function enqueue(entity: SyncEntity, op: "put" | "del", record: unknown): void {
  const q = read<OutboxEntry[]>(K.outbox, []);
  /* gabungkan: jika record yang sama sudah menunggu, timpa (hemat kuota) */
  const rid = (record as { id?: string }).id ?? "";
  const idx = q.findIndex((e) => e.entity === entity && e.op === op && (e.record as { id?: string }).id === rid);
  const entry: OutboxEntry = { id: uid(), entity, op, record, at: nowISO() };
  if (idx >= 0) q[idx] = entry;
  else q.push(entry);
  write(K.outbox, q);
  notifyChange();
}

export function takeOutbox(): OutboxEntry[] {
  return read<OutboxEntry[]>(K.outbox, []);
}

export function clearOutbox(ids: string[]): void {
  const idsSet = new Set(ids);
  write(K.outbox, read<OutboxEntry[]>(K.outbox, []).filter((e) => !idsSet.has(e.id)));
}

export function pendingCount(): number {
  return read<OutboxEntry[]>(K.outbox, []).length;
}

export function getSyncMeta(): SyncMeta {
  const raw = read<Partial<SyncMeta>>(K.syncMeta, {});
  let deviceId = raw.deviceId;
  if (!deviceId) {
    deviceId = uid() + uid();
    write(K.syncMeta, { ...raw, deviceId });
  }
  return {
    lastPullAt: raw.lastPullAt ?? null,
    lastSyncOkAt: raw.lastSyncOkAt ?? null,
    lastError: raw.lastError ?? "",
    deviceId,
  };
}

export function patchSyncMeta(patch: Partial<SyncMeta>): void {
  write(K.syncMeta, { ...getSyncMeta(), ...patch });
}

/* ============ merge perubahan dari server (LWW) ============ */

/** Terapkan perubahan dari server. Menang yang lebih baru (updatedAt).
 *  Jika lokal lebih baru, lokal tetap dan dikembalikan ke outbox agar
 *  server ikut menerima versi terbaru itu. */
export function applyRemoteChanges(changes: { entity: SyncEntity; op: "put" | "del"; record: Record<string, unknown> }[]): { applied: number; kept: number } {
  let applied = 0;
  let kept = 0;
  const buckets: Record<SyncEntity, Record<string, unknown>[]> = {
    service: read<Record<string, unknown>[]>(K.services, []),
    customer: read<Record<string, unknown>[]>(K.customers, []),
    item: read<Record<string, unknown>[]>(K.items, []),
    kas: read<Record<string, unknown>[]>(K.kas, []),
    movement: read<Record<string, unknown>[]>(K.movements, []),
  };
  const keyOf: Record<SyncEntity, string> = {
    service: K.services,
    customer: K.customers,
    item: K.items,
    kas: K.kas,
    movement: K.movements,
  };

  for (const ch of changes) {
    const rec = (ch.record ?? {}) as Record<string, unknown>;
    const rid = String(rec.id ?? "");
    if (!rid) continue;
    const list = buckets[ch.entity];
    const idx = list.findIndex((r) => String(r.id ?? "") === rid);
    const remoteAt = String(rec.updatedAt ?? rec.createdAt ?? "");
    if (idx >= 0) {
      const localAt = String(list[idx].updatedAt ?? list[idx].createdAt ?? "");
      if (localAt > remoteAt) {
        /* lokal lebih baru -> kirim balik ke server */
        enqueue(ch.entity, "put", list[idx]);
        kept += 1;
        continue;
      }
    }
    if (ch.op === "del") {
      const tomb = { ...(idx >= 0 ? list[idx] : rec), deleted: true, updatedAt: remoteAt || nowISO() };
      if (idx >= 0) list[idx] = tomb;
      else list.push(tomb);
    } else {
      if (idx >= 0) list[idx] = rec;
      else list.push(rec);
    }
    applied += 1;
  }

  for (const ent of Object.keys(buckets) as SyncEntity[]) {
    write(keyOf[ent], buckets[ent]);
  }
  return { applied, kept };
}

/* ============ normalisasi (kompatibel data lama v1) ============ */

function normService(s: Partial<Service> & { id: string }): Service {
  return {
    invoice: "",
    customerId: "",
    customerName: "",
    phone: "",
    device: "",
    complaint: "",
    note: "",
    cost: 0,
    downPayment: 0,
    paid: false,
    paymentMethod: "CASH",
    status: "ANTRI",
    cashier: "",
    technician: "",
    deleted: false,
    createdAt: nowISO(),
    updatedAt: nowISO(),
    ...s,
  };
}
function normCustomer(c: Partial<Customer> & { id: string }): Customer {
  return { name: "", phone: "", address: "", note: "", deleted: false, createdAt: nowISO(), updatedAt: nowISO(), ...c };
}
function normItem(i: Partial<Item> & { id: string }): Item {
  return {
    type: "SPAREPART", name: "", sku: "", unit: "pcs", storage: "", storageSub: "",
    stock: 0, minStock: 0, price: 0, deleted: false, createdAt: nowISO(), updatedAt: nowISO(), ...i,
  };
}
function normKas(k: Partial<KasEntry> & { id: string }): KasEntry {
  return {
    kind: "IN", category: "LAIN", amount: 0, note: "", refService: "",
    deleted: false, createdAt: nowISO(), updatedAt: nowISO(), ...k,
  };
}
function normMov(m: Partial<StockMovement> & { id: string }): StockMovement {
  return { itemId: "", itemName: "", kind: "IN", qty: 0, note: "", createdAt: nowISO(), updatedAt: nowISO(), ...m };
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

export function listServices(opts?: { status?: ServiceStatus | "ALL"; search?: string; activeOnly?: boolean }): Service[] {
  let all = read<Partial<Service>[]>(K.services, []).map((s) => normService(s as Service));
  if (opts?.activeOnly !== false) all = all.filter((s) => !s.deleted);
  if (opts?.status && opts.status !== "ALL") all = all.filter((s) => s.status === opts.status);
  if (opts?.search) {
    const q = opts.search.toLowerCase();
    all = all.filter((s) =>
      [s.invoice, s.customerName, s.phone, s.device, s.complaint, s.technician]
        .join(" ")
        .toLowerCase()
        .includes(q),
    );
  }
  return all.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function getService(id: string): Service | null {
  const found = read<Partial<Service>[]>(K.services, []).find((s) => s.id === id);
  return found ? normService(found as Service) : null;
}

function nextInvoice(services: Service[]): string {
  const n = services.length + 1;
  return `INV-${new Date().getFullYear()}${String(new Date().getMonth() + 1).padStart(2, "0")}-${String(n).padStart(4, "0")}`;
}

export function addService(input: {
  customerName: string;
  phone: string;
  device: string;
  complaint: string;
  cost: number;
  downPayment?: number;
  technician?: string;
  customerId?: string;
  cashier: string;
}): Service {
  const list = read<Partial<Service>[]>(K.services, []).map((s) => normService(s as Service));
  const now = nowISO();
  const svc = normService({
    id: uid(),
    invoice: nextInvoice(list),
    customerId: input.customerId ?? "",
    customerName: input.customerName.trim(),
    phone: input.phone.trim(),
    device: input.device.trim(),
    complaint: input.complaint.trim(),
    cost: Math.max(0, Math.round(input.cost || 0)),
    downPayment: Math.max(0, Math.round(input.downPayment || 0)),
    cashier: input.cashier,
    technician: input.technician?.trim() || "",
    status: "ANTRI",
    createdAt: now,
    updatedAt: now,
  });
  list.push(svc);
  write(K.services, list);
  enqueue("service", "put", svc);
  return svc;
}

export function updateService(id: string, patch: Partial<Omit<Service, "id" | "createdAt">>): Service | null {
  const list = read<Partial<Service>[]>(K.services, []).map((s) => normService(s as Service));
  const idx = list.findIndex((s) => s.id === id);
  if (idx < 0) return null;
  const updated: Service = { ...list[idx], ...patch, id, updatedAt: nowISO() };
  list[idx] = updated;
  write(K.services, list);
  enqueue("service", "put", updated);
  return updated;
}

/** Hapus servis (tombstone). */
export function deleteService(id: string): void {
  const list = read<Partial<Service>[]>(K.services, []).map((s) => normService(s as Service));
  const idx = list.findIndex((s) => s.id === id);
  if (idx < 0) return;
  list[idx] = { ...list[idx], deleted: true, updatedAt: nowISO() };
  write(K.services, list);
  enqueue("service", "del", list[idx]);
}

/** Ubah status + efek otomatis: kas masuk saat DIAMBIL, kas keluar saat REFUND. */
export function setServiceStatus(id: string, status: ServiceStatus): Service | null {
  const cur = getService(id);
  if (!cur) return null;
  const updated = updateService(id, { status });
  if (!updated) return null;

  if (status === "DIAMBIL") {
    /* tandai lunas saat pelanggan mengambil perangkat */
    if (!updated.paid && updated.cost > 0) {
      const paid = updateService(id, { paid: true });
      recordServicePayment(paid ?? updated, true);
    } else if (updated.cost > updated.downPayment) {
      /* masih ada sisa tagihan yang belum dicatat */
      recordServicePayment(updated, true);
    }
  }
  if (status === "REFUND" && updated.cost > 0) {
    const kas = read<Partial<KasEntry>[]>(K.kas, []).map((k) => normKas(k as KasEntry));
    const already = kas.some((k) => !k.deleted && k.refService === updated.invoice && k.kind === "OUT" && k.category === "REFUND");
    if (!already) {
      addKas("OUT", updated.cost, `Refund ${updated.invoice} — ${updated.customerName}`, {
        category: "REFUND",
        refService: updated.invoice,
      });
    }
  }
  return getService(id);
}

/** Catat pemasukan kas otomatis untuk sisa tagihan servis. */
function recordServicePayment(svc: Service, auto: boolean): void {
  const sisa = svc.cost - svc.downPayment;
  if (sisa <= 0) return;
  const kas = read<Partial<KasEntry>[]>(K.kas, []).map((k) => normKas(k as KasEntry));
  const already = kas.some((k) => !k.deleted && k.refService === svc.invoice && k.kind === "IN");
  if (already) return;
  addKas("IN", sisa, `${auto ? "Servis" : "Pembayaran"} ${svc.invoice} — ${svc.customerName}`, {
    category: "SERVIS",
    refService: svc.invoice,
  });
}

/** Tandai lunas manual dengan metode pembayaran. */
export function markServicePaid(id: string, method: PaymentMethod): Service | null {
  const cur = getService(id);
  if (!cur) return null;
  const updated = updateService(id, { paid: true, paymentMethod: method });
  if (updated) recordServicePayment(updated, false);
  return getService(id);
}

export function serviceSummary(): Record<ServiceStatus, number> {
  const sum: Record<ServiceStatus, number> = {
    ANTRI: 0, PROSES: 0, SELESAI: 0, BATAL: 0, DIAMBIL: 0, REFUND: 0,
  };
  for (const s of listServices()) sum[s.status] += 1;
  return sum;
}

/* =================== CUSTOMER =================== */

export function listCustomers(search?: string): Customer[] {
  let all = read<Partial<Customer>[]>(K.customers, []).map((c) => normCustomer(c as Customer)).filter((c) => !c.deleted);
  if (search) {
    const q = search.toLowerCase();
    all = all.filter((c) => [c.name, c.phone, c.address, c.note].join(" ").toLowerCase().includes(q));
  }
  return all.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function addCustomer(input: { name: string; phone: string; address: string; note: string }): Customer {
  const now = nowISO();
  const c = normCustomer({
    id: uid(),
    name: input.name.trim(),
    phone: input.phone.trim(),
    address: input.address.trim(),
    note: input.note.trim(),
    createdAt: now,
    updatedAt: now,
  });
  const list = read<Partial<Customer>[]>(K.customers, []);
  list.push(c);
  write(K.customers, list);
  enqueue("customer", "put", c);
  return c;
}

export function updateCustomer(id: string, patch: Partial<Omit<Customer, "id" | "createdAt">>): Customer | null {
  const list = read<Partial<Customer>[]>(K.customers, []).map((c) => normCustomer(c as Customer));
  const idx = list.findIndex((c) => c.id === id);
  if (idx < 0) return null;
  const updated = { ...list[idx], ...patch, id, updatedAt: nowISO() };
  list[idx] = updated;
  write(K.customers, list);
  enqueue("customer", "put", updated);
  return updated;
}

export function deleteCustomer(id: string): void {
  const list = read<Partial<Customer>[]>(K.customers, []).map((c) => normCustomer(c as Customer));
  const idx = list.findIndex((c) => c.id === id);
  if (idx < 0) return;
  list[idx] = { ...list[idx], deleted: true, updatedAt: nowISO() };
  write(K.customers, list);
  enqueue("customer", "del", list[idx]);
}

/** Riwayat servis pelanggan (berdasar customerId / nomor HP / nama). */
export function customerHistory(c: Customer): Service[] {
  return listServices().filter(
    (s) => s.customerId === c.id || (c.phone && s.phone === c.phone) || s.customerName === c.name,
  );
}

/* =================== ITEMS (gudang) =================== */

export function listItems(opts?: { type?: ItemType | "ALL"; search?: string; lowOnly?: boolean }): Item[] {
  let all = read<Partial<Item>[]>(K.items, []).map((i) => normItem(i as Item)).filter((i) => !i.deleted);
  if (opts?.type && opts.type !== "ALL") all = all.filter((i) => i.type === opts.type);
  if (opts?.search) {
    const q = opts.search.toLowerCase();
    all = all.filter((i) => [i.name, i.sku, i.storage, i.storageSub].join(" ").toLowerCase().includes(q));
  }
  if (opts?.lowOnly) all = all.filter((i) => i.minStock > 0 && i.stock <= i.minStock);
  return all.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function addItem(input: {
  type: ItemType; name: string; sku: string; unit?: string; storage?: string; storageSub?: string;
  stock: number; minStock?: number; price: number;
}): Item {
  const now = nowISO();
  const it = normItem({
    id: uid(),
    type: input.type,
    name: input.name.trim(),
    sku: input.sku.trim(),
    unit: input.unit?.trim() || "pcs",
    storage: input.storage?.trim() || "",
    storageSub: input.storageSub?.trim() || "",
    stock: Math.max(0, Math.round(input.stock || 0)),
    minStock: Math.max(0, Math.round(input.minStock || 0)),
    price: Math.max(0, Math.round(input.price || 0)),
    createdAt: now,
    updatedAt: now,
  });
  const list = read<Partial<Item>[]>(K.items, []);
  list.push(it);
  write(K.items, list);
  enqueue("item", "put", it);
  return it;
}

export function updateItem(id: string, patch: Partial<Omit<Item, "id" | "createdAt">>): Item | null {
  const list = read<Partial<Item>[]>(K.items, []).map((i) => normItem(i as Item));
  const idx = list.findIndex((i) => i.id === id);
  if (idx < 0) return null;
  const updated = { ...list[idx], ...patch, id, updatedAt: nowISO() };
  list[idx] = updated;
  write(K.items, list);
  enqueue("item", "put", updated);
  return updated;
}

export function deleteItem(id: string): void {
  const list = read<Partial<Item>[]>(K.items, []).map((i) => normItem(i as Item));
  const idx = list.findIndex((i) => i.id === id);
  if (idx < 0) return;
  list[idx] = { ...list[idx], deleted: true, updatedAt: nowISO() };
  write(K.items, list);
  enqueue("item", "del", list[idx]);
}

/** Stok masuk/keluar + riwayat pergerakan. */
export function adjustStock(id: string, kind: StockKind, qty: number, note: string): { ok: boolean; error?: string; item?: Item } {
  const list = read<Partial<Item>[]>(K.items, []).map((i) => normItem(i as Item));
  const idx = list.findIndex((i) => i.id === id);
  if (idx < 0) return { ok: false, error: "Item tidak ditemukan." };
  const q = Math.round(qty || 0);
  if (q <= 0) return { ok: false, error: "Jumlah harus lebih dari 0." };
  if (kind === "OUT" && list[idx].stock < q) {
    return { ok: false, error: `Stok tidak cukup (tersisa ${list[idx].stock}).` };
  }
  const now = nowISO();
  const updated: Item = {
    ...list[idx],
    stock: kind === "IN" ? list[idx].stock + q : list[idx].stock - q,
    updatedAt: now,
  };
  list[idx] = updated;
  write(K.items, list);

  const mov = normMov({
    id: uid(),
    itemId: id,
    itemName: updated.name,
    kind,
    qty: q,
    note: note.trim(),
    createdAt: now,
    updatedAt: now,
  });
  const movs = read<Partial<StockMovement>[]>(K.movements, []);
  movs.push(mov);
  write(K.movements, movs);

  enqueue("item", "put", updated);
  enqueue("movement", "put", mov);
  return { ok: true, item: updated };
}

export function listMovements(itemId?: string): StockMovement[] {
  let all = read<Partial<StockMovement>[]>(K.movements, []).map((m) => normMov(m as StockMovement));
  if (itemId) all = all.filter((m) => m.itemId === itemId);
  return all.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/* =================== KAS =================== */

export function listKas(opts?: { kind?: KasKind | "ALL"; search?: string }): KasEntry[] {
  let all = read<Partial<KasEntry>[]>(K.kas, []).map((k) => normKas(k as KasEntry)).filter((k) => !k.deleted);
  if (opts?.kind && opts.kind !== "ALL") all = all.filter((k) => k.kind === opts.kind);
  if (opts?.search) {
    const q = opts.search.toLowerCase();
    all = all.filter((k) => [k.note, k.category, k.refService].join(" ").toLowerCase().includes(q));
  }
  return all.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function addKas(kind: KasKind, amount: number, note: string, opts?: { category?: string; refService?: string }): KasEntry {
  const now = nowISO();
  const e = normKas({
    id: uid(),
    kind,
    category: opts?.category ?? (kind === "IN" ? "LAIN" : "LAIN"),
    amount: Math.max(0, Math.round(amount || 0)),
    note: note.trim(),
    refService: opts?.refService ?? "",
    createdAt: now,
    updatedAt: now,
  });
  const list = read<Partial<KasEntry>[]>(K.kas, []);
  list.push(e);
  write(K.kas, list);
  enqueue("kas", "put", e);
  return e;
}

export function updateKas(id: string, patch: Partial<Omit<KasEntry, "id" | "createdAt">>): KasEntry | null {
  const list = read<Partial<KasEntry>[]>(K.kas, []).map((k) => normKas(k as KasEntry));
  const idx = list.findIndex((k) => k.id === id);
  if (idx < 0) return null;
  const updated = { ...list[idx], ...patch, id, updatedAt: nowISO() };
  list[idx] = updated;
  write(K.kas, list);
  enqueue("kas", "put", updated);
  return updated;
}

export function deleteKas(id: string): void {
  const list = read<Partial<KasEntry>[]>(K.kas, []).map((k) => normKas(k as KasEntry));
  const idx = list.findIndex((k) => k.id === id);
  if (idx < 0) return;
  list[idx] = { ...list[idx], deleted: true, updatedAt: nowISO() };
  write(K.kas, list);
  enqueue("kas", "del", list[idx]);
}

export function kasBalance(): { in: number; out: number; balance: number } {
  const list = listKas();
  const inTotal = list.filter((k) => k.kind === "IN").reduce((a, k) => a + k.amount, 0);
  const outTotal = list.filter((k) => k.kind === "OUT").reduce((a, k) => a + k.amount, 0);
  return { in: inTotal, out: outTotal, balance: inTotal - outTotal };
}

/* =================== RESET =================== */

export function factoryReset(): void {
  for (const key of [K.services, K.customers, K.items, K.movements, K.kas, K.outbox]) {
    try {
      localStorage.removeItem(key);
    } catch {
      /* ignore */
    }
  }
  patchSyncMeta({ lastPullAt: null, lastSyncOkAt: null, lastError: "" });
}

/* =================== migrasi ke server (dipakai remote-store) ===================
   v0.1.4 pindah ke mode FULL ONLINE: data lama v0.1.3 di perangkat
   diunggah sekali ke server lewat /api/import, lalu cermin lokal
   dibersihkan. Fungsi di bawah hanya membantu proses itu. */

export function readBuckets(): Record<string, Record<string, unknown>[]> {
  return {
    service: read<Record<string, unknown>[]>(K.services, []),
    customer: read<Record<string, unknown>[]>(K.customers, []),
    item: read<Record<string, unknown>[]>(K.items, []),
    kas: read<Record<string, unknown>[]>(K.kas, []),
    movement: read<Record<string, unknown>[]>(K.movements, []),
  };
}

export function hasLocalData(): boolean {
  const b = readBuckets();
  return Object.values(b).some((list) => list.some((r) => r && r.deleted !== true));
}

export interface LocalExport {
  service: Record<string, unknown>[];
  customer: Record<string, unknown>[];
  item: Record<string, unknown>[];
  kas: Record<string, unknown>[];
  movement: Record<string, unknown>[];
}

export function exportAllForImport(): LocalExport {
  const b = readBuckets();
  return {
    service: b.service.filter((r) => r && r.deleted !== true),
    customer: b.customer.filter((r) => r && r.deleted !== true),
    item: b.item.filter((r) => r && r.deleted !== true),
    kas: b.kas.filter((r) => r && r.deleted !== true),
    movement: b.movement.filter((r) => r && r.deleted !== true),
  };
}

/** Bersihkan cermin data lokal + outbox (akun & sesi tidak disentuh). */
export function wipeLocalMirror(): void {
  for (const key of [K.services, K.customers, K.items, K.movements, K.kas, K.outbox]) {
    try {
      localStorage.removeItem(key);
    } catch {
      /* ignore */
    }
  }
}

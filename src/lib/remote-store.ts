/* ============================================================
   GadgetCare Native v0.1.4 — DATA LAYER FULL ONLINE.
   Server adalah sumber kebenaran. Seluruh data diambil sekali
   lewat GET /api/bootstrap ke memori aplikasi, lalu:
   - Baca  : instan dari memori (UI tetap responsif).
   - Tulis : langsung dikirim ke server (PUT/DELETE). Perubahan
             diaplikasikan optimistis ke memori lebih dulu, dan
             bila kirim gagal, masuk antrean ulang otomatis.
   Data dari perangkat lain diperbarui otomatis (reload berkala,
   saat kembali online, dan setelah operasi tulis).

   API fungsi identik dengan lib/local-db.ts versi offline,
   sehingga semua view cukup berganti import.
   ============================================================ */

import { useEffect, useState } from "react";
import {
  bootstrap,
  deleteRecord,
  getCachedUser,
  importData,
  markConnOffline,
  markConnOk,
  putRecord,
  subscribeConn,
  type SessionUser,
  type SyncEntity,
} from "./api";
import { exportAllForImport, hasLocalData as localHasData, readBuckets, wipeLocalMirror, type Customer, type Item, type ItemType, type KasEntry, type KasKind, type PaymentMethod, type Service, type ServiceStatus, type StockKind, type StockMovement } from "./local-db";

export type Role = "OWNER" | "CASHIER" | "TECHNICIAN" | "WAREHOUSE";
export type { Customer, Item, ItemType, KasEntry, KasKind, PaymentMethod, Service, ServiceStatus, StockKind, StockMovement };

export const KAS_CATEGORIES: Record<KasKind, string[]> = {
  IN: ["SERVIS", "PENJUALAN", "MODAL", "LAIN"],
  OUT: ["SUPPLIER", "GAJI", "SEWA", "CAPEX", "LAIN"],
};

/* ============ state memori ============ */

interface Memory {
  services: Service[];
  customers: Customer[];
  items: Item[];
  kas: KasEntry[];
  movements: StockMovement[];
  user: SessionUser | null;
  loaded: boolean;
}

let mem: Memory = {
  services: [],
  customers: [],
  items: [],
  kas: [],
  movements: [],
  user: getCachedUser(),
  loaded: false,
};

let version = 0;
const listeners = new Set<() => void>();

function bump(): void {
  version += 1;
  listeners.forEach((f) => f());
}

export function subscribeStore(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/** Hook: langganan versi store — view memakai ini agar ikut ter-render
 *  ulang saat data dari server tiba. */
export function useStoreVersion(): number {
  const [v, setV] = useState(version);
  useEffect(() => {
    const fn = () => setV(version);
    const un = subscribeStore(fn);
    const un2 = subscribeConn(fn);
    return () => {
      un();
      un2();
    };
  }, []);
  return v;
}

/* ============ antrean kirim-ulang (jaringan gagal) ============ */

const RETRY_KEY = "gc.server.retry";

interface RetryEntry {
  entity: SyncEntity;
  op: "put" | "del";
  record: Record<string, unknown>;
  at: string;
}

function readRetry(): RetryEntry[] {
  try {
    const raw = localStorage.getItem(RETRY_KEY);
    return raw ? (JSON.parse(raw) as RetryEntry[]) : [];
  } catch {
    return [];
  }
}

function writeRetry(q: RetryEntry[]): void {
  try {
    localStorage.setItem(RETRY_KEY, JSON.stringify(q));
  } catch {
    /* ignore */
  }
  bump();
}

export function pendingCount(): number {
  return readRetry().length;
}

function enqueueRetry(entity: SyncEntity, op: "put" | "del", record: Record<string, unknown>): void {
  const q = readRetry();
  const rid = String(record.id ?? "");
  const idx = q.findIndex((e) => e.entity === entity && e.op === op && String(e.record.id ?? "") === rid);
  const entry: RetryEntry = { entity, op, record, at: new Date().toISOString() };
  if (idx >= 0) q[idx] = entry;
  else q.push(entry);
  writeRetry(q);
}

let flushing = false;

export async function flushQueue(): Promise<void> {
  if (flushing) return;
  const q = readRetry();
  if (q.length === 0) return;
  flushing = true;
  try {
    const remaining = [...q];
    for (const e of remaining) {
      try {
        if (e.op === "put") await putRecord(e.entity, e.record);
        else await deleteRecord(e.entity, String(e.record.id ?? ""));
        const cur = readRetry();
        writeRetry(cur.filter((x) => !(x.entity === e.entity && x.op === e.op && String(x.record.id ?? "") === String(e.record.id ?? ""))));
      } catch (err) {
        const kind = (err as { kind?: string }).kind;
        if (kind === "auth") return; // sesi habis -> berhenti, minta login ulang
        return; // masih gagal (offline) -> coba lagi nanti
      }
    }
  } finally {
    flushing = false;
    bump();
  }
}

/* ============ kirim ke server ============ */

function serverPut(entity: SyncEntity, record: Record<string, unknown>): void {
  void putRecord(entity, record).catch(() => enqueueRetry(entity, "put", record));
}

function serverDelete(entity: SyncEntity, id: string): void {
  void deleteRecord(entity, id).catch(() => enqueueRetry(entity, "del", { id }));
}

/* ============ memuat data dari server ============ */

let reloading = false;

export async function reload(silent = true): Promise<void> {
  if (reloading) return;
  reloading = true;
  try {
    const res = await bootstrap();
    mem = {
      services: (res.data.service ?? []).filter((r) => r.deleted !== true) as unknown as Service[],
      customers: (res.data.customer ?? []).filter((r) => r.deleted !== true) as unknown as Customer[],
      items: (res.data.item ?? []).filter((r) => r.deleted !== true) as unknown as Item[],
      kas: (res.data.kas ?? []).filter((r) => r.deleted !== true) as unknown as KasEntry[],
      movements: (res.data.movement ?? []).filter((r) => r.deleted !== true) as unknown as StockMovement[],
      user: res.user,
      loaded: true,
    };
    markConnOk();
    /* perubahan lokal yang belum sampai ke server tetap ditampilkan */
    for (const e of readRetry()) {
      if (e.op !== "put") continue;
      const list = (e.entity === "service" ? mem.services : e.entity === "customer" ? mem.customers : e.entity === "item" ? mem.items : e.entity === "kas" ? mem.kas : mem.movements) as { id: string }[];
      const rec = e.record as { id: string };
      const idx = list.findIndex((r) => r.id === rec.id);
      if (idx >= 0) (list as unknown[])[idx] = rec;
      else list.push(rec);
    }
    bump();
  } catch (err) {
    const kind = (err as { kind?: string }).kind;
    if (kind === "network") {
      if (!silent) markConnOffline("Tidak bisa menghubungi server.");
      else markConnOffline("");
      throw err;
    }
    if (kind === "auth") throw err;
    throw err;
  } finally {
    reloading = false;
  }
}

export async function loadAll(): Promise<void> {
  await reload(false);
}

export function isLoaded(): boolean {
  return mem.loaded;
}

export function getUser(): SessionUser | null {
  return mem.user ?? getCachedUser();
}

/** Kosongkan memori setelah logout (server tidak disentuh). */
export function resetStoreMemory(): void {
  mem = {
    services: [],
    customers: [],
    items: [],
    kas: [],
    movements: [],
    user: null,
    loaded: false,
  };
  bump();
}

/* ============ init: sinkron berkala & event jaringan ============ */

let initialized = false;

export function initRemote(): void {
  if (initialized) return;
  initialized = true;
  window.addEventListener("online", () => {
    markConnOk();
    void flushQueue().then(() => reload().catch(() => undefined));
  });
  window.addEventListener("offline", () => markConnOffline("Perangkat sedang offline."));
  /* perubahan dari perangkat lain masuk otomatis */
  window.setInterval(() => {
    if (!getUser()) return;
    void reload().catch(() => undefined);
  }, 30_000);
  /* antrean gagal kirim dicoba lagi berkala */
  window.setInterval(() => {
    if (!getUser()) return;
    if (pendingCount() > 0) void flushQueue();
  }, 12_000);
}

/* =================== helper umum =================== */

function uid(): string {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

function nowISO(): string {
  return new Date().toISOString();
}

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

/* =================== SERVICE =================== */

export function listServices(opts?: { status?: ServiceStatus | "ALL"; search?: string; activeOnly?: boolean }): Service[] {
  let all = mem.services.map((s) => normService(s));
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
  const found = mem.services.find((s) => s.id === id);
  return found ? normService(found) : null;
}

function nextInvoice(): string {
  const n = mem.services.length + 1;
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
  note?: string;
  paymentMethod?: PaymentMethod;
}): Service {
  const now = nowISO();
  const svc = normService({
    id: uid(),
    invoice: nextInvoice(),
    customerId: input.customerId ?? "",
    customerName: input.customerName.trim(),
    phone: input.phone.trim(),
    device: input.device.trim(),
    complaint: input.complaint.trim(),
    note: input.note?.trim() ?? "",
    cost: Math.max(0, Math.round(input.cost || 0)),
    downPayment: Math.max(0, Math.round(input.downPayment || 0)),
    paymentMethod: input.paymentMethod ?? "CASH",
    cashier: input.cashier,
    technician: input.technician?.trim() || "",
    status: "ANTRI",
    createdAt: now,
    updatedAt: now,
  });
  mem.services.push(svc);
  serverPut("service", svc as unknown as Record<string, unknown>);
  bump();
  return svc;
}

export function updateService(id: string, patch: Partial<Omit<Service, "id" | "createdAt">>): Service | null {
  const idx = mem.services.findIndex((s) => s.id === id);
  if (idx < 0) return null;
  const updated: Service = { ...mem.services[idx], ...patch, id, updatedAt: nowISO() };
  mem.services[idx] = updated;
  serverPut("service", updated as unknown as Record<string, unknown>);
  bump();
  return updated;
}

export function deleteService(id: string): void {
  const idx = mem.services.findIndex((s) => s.id === id);
  if (idx < 0) return;
  mem.services[idx] = { ...mem.services[idx], deleted: true, updatedAt: nowISO() };
  serverDelete("service", id);
  bump();
}

/** Catat pemasukan kas otomatis untuk sisa tagihan servis. */
function recordServicePayment(svc: Service, auto: boolean): void {
  const sisa = svc.cost - svc.downPayment;
  if (sisa <= 0) return;
  const already = mem.kas.some((k) => !k.deleted && k.refService === svc.invoice && k.kind === "IN");
  if (already) return;
  addKas("IN", sisa, `${auto ? "Servis" : "Pembayaran"} ${svc.invoice} — ${svc.customerName}`, {
    category: "SERVIS",
    refService: svc.invoice,
  });
}

/** Ubah status + efek otomatis: kas masuk saat DIAMBIL, kas keluar saat REFUND. */
export function setServiceStatus(id: string, status: ServiceStatus): Service | null {
  const cur = getService(id);
  if (!cur) return null;
  const updated = updateService(id, { status });
  if (!updated) return null;

  if (status === "DIAMBIL") {
    if (!updated.paid && updated.cost > 0) {
      const paid = updateService(id, { paid: true });
      recordServicePayment(paid ?? updated, true);
    } else if (updated.cost > updated.downPayment) {
      recordServicePayment(updated, true);
    }
  }
  if (status === "REFUND" && updated.cost > 0) {
    const already = mem.kas.some((k) => !k.deleted && k.refService === updated.invoice && k.kind === "OUT" && k.category === "REFUND");
    if (!already) {
      addKas("OUT", updated.cost, `Refund ${updated.invoice} — ${updated.customerName}`, {
        category: "REFUND",
        refService: updated.invoice,
      });
    }
  }
  return getService(id);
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
  let all = mem.customers.map((c) => normCustomer(c)).filter((c) => !c.deleted);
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
  mem.customers.push(c);
  serverPut("customer", c as unknown as Record<string, unknown>);
  bump();
  return c;
}

export function updateCustomer(id: string, patch: Partial<Omit<Customer, "id" | "createdAt">>): Customer | null {
  const idx = mem.customers.findIndex((c) => c.id === id);
  if (idx < 0) return null;
  const updated: Customer = { ...mem.customers[idx], ...patch, id, updatedAt: nowISO() };
  mem.customers[idx] = updated;
  serverPut("customer", updated as unknown as Record<string, unknown>);
  bump();
  return updated;
}

export function deleteCustomer(id: string): void {
  const idx = mem.customers.findIndex((c) => c.id === id);
  if (idx < 0) return;
  mem.customers[idx] = { ...mem.customers[idx], deleted: true, updatedAt: nowISO() };
  serverDelete("customer", id);
  bump();
}

/** Riwayat servis pelanggan (berdasar customerId / nomor HP / nama). */
export function customerHistory(c: Customer): Service[] {
  return listServices().filter(
    (s) => s.customerId === c.id || (c.phone && s.phone === c.phone) || s.customerName === c.name,
  );
}

/* =================== ITEMS (gudang) =================== */

export function listItems(opts?: { type?: ItemType | "ALL"; search?: string; lowOnly?: boolean }): Item[] {
  let all = mem.items.map((i) => normItem(i)).filter((i) => !i.deleted);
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
  mem.items.push(it);
  serverPut("item", it as unknown as Record<string, unknown>);
  bump();
  return it;
}

export function updateItem(id: string, patch: Partial<Omit<Item, "id" | "createdAt">>): Item | null {
  const idx = mem.items.findIndex((i) => i.id === id);
  if (idx < 0) return null;
  const updated: Item = { ...mem.items[idx], ...patch, id, updatedAt: nowISO() };
  mem.items[idx] = updated;
  serverPut("item", updated as unknown as Record<string, unknown>);
  bump();
  return updated;
}

export function deleteItem(id: string): void {
  const idx = mem.items.findIndex((i) => i.id === id);
  if (idx < 0) return;
  mem.items[idx] = { ...mem.items[idx], deleted: true, updatedAt: nowISO() };
  serverDelete("item", id);
  bump();
}

/** Stok masuk/keluar + riwayat pergerakan. */
export function adjustStock(id: string, kind: StockKind, qty: number, note: string): { ok: boolean; error?: string; item?: Item } {
  const idx = mem.items.findIndex((i) => i.id === id);
  if (idx < 0) return { ok: false, error: "Item tidak ditemukan." };
  const q = Math.round(qty || 0);
  if (q <= 0) return { ok: false, error: "Jumlah harus lebih dari 0." };
  if (kind === "OUT" && mem.items[idx].stock < q) {
    return { ok: false, error: `Stok tidak cukup (tersisa ${mem.items[idx].stock}).` };
  }
  const now = nowISO();
  const updated: Item = {
    ...mem.items[idx],
    stock: kind === "IN" ? mem.items[idx].stock + q : mem.items[idx].stock - q,
    updatedAt: now,
  };
  mem.items[idx] = updated;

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
  mem.movements.push(mov);

  serverPut("item", updated as unknown as Record<string, unknown>);
  serverPut("movement", mov as unknown as Record<string, unknown>);
  bump();
  return { ok: true, item: updated };
}

export function listMovements(itemId?: string): StockMovement[] {
  let all = mem.movements.map((m) => normMov(m));
  if (itemId) all = all.filter((m) => m.itemId === itemId);
  return all.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/* =================== KAS =================== */

export function listKas(opts?: { kind?: KasKind | "ALL"; search?: string }): KasEntry[] {
  let all = mem.kas.map((k) => normKas(k)).filter((k) => !k.deleted);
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
    category: opts?.category ?? "LAIN",
    amount: Math.max(0, Math.round(amount || 0)),
    note: note.trim(),
    refService: opts?.refService ?? "",
    createdAt: now,
    updatedAt: now,
  });
  mem.kas.push(e);
  serverPut("kas", e as unknown as Record<string, unknown>);
  bump();
  return e;
}

export function updateKas(id: string, patch: Partial<Omit<KasEntry, "id" | "createdAt">>): KasEntry | null {
  const idx = mem.kas.findIndex((k) => k.id === id);
  if (idx < 0) return null;
  const updated: KasEntry = { ...mem.kas[idx], ...patch, id, updatedAt: nowISO() };
  mem.kas[idx] = updated;
  serverPut("kas", updated as unknown as Record<string, unknown>);
  bump();
  return updated;
}

export function deleteKas(id: string): void {
  const idx = mem.kas.findIndex((k) => k.id === id);
  if (idx < 0) return;
  mem.kas[idx] = { ...mem.kas[idx], deleted: true, updatedAt: nowISO() };
  serverDelete("kas", id);
  bump();
}

export function kasBalance(): { in: number; out: number; balance: number } {
  const list = listKas();
  const inTotal = list.filter((k) => k.kind === "IN").reduce((a, k) => a + k.amount, 0);
  const outTotal = list.filter((k) => k.kind === "OUT").reduce((a, k) => a + k.amount, 0);
  return { in: inTotal, out: outTotal, balance: inTotal - outTotal };
}

/* =================== RESET LOKAL (cache & antrean saja) =================== */

export function factoryReset(): void {
  wipeLocalMirror();
  writeRetry([]);
  bump();
}

/* =================== migrasi data lama (v0.1.3) -> server =================== */

export function hasLocalData(): boolean {
  return localHasData();
}

/** Kirim seluruh data lama di perangkat ke server, lalu bersihkan lokal. */
export async function migrateLocalToServer(): Promise<number> {
  const payload = exportAllForImport();
  const total = Object.values(payload).reduce((a, l) => a + (l?.length ?? 0), 0);
  if (total === 0) return 0;
  const imported = await importData(payload);
  await reload();
  /* record yang berhasil masuk ke server tak perlu lagi di antrean lokal */
  wipeLocalMirror();
  writeRetry([]);
  bump();
  return imported;
}

/** Baca mentah bucket lokal (dipakai untuk pemulihan/diagnostik). */
export function readLocalBuckets() {
  return readBuckets();
}

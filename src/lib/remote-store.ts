/* ============================================================
   GadgetCare Native v0.1.5 — DATA LAYER FULL ONLINE (SERVER WEB).
   Server = server web GadgetCare (gadgetcare.vercel.app) — sumber
   kebenaran data yang sama dengan web. Cara kerja:
   - Baca : GET /api/services, /api/customers, /api/items, /api/kas,
            /api/sparepart-usages -> dipetakan ke memori aplikasi.
   - Tulis: langsung ke endpoint server web (POST/PUT/DELETE).
            Perubahan diaplikasikan optimistis ke memori lebih dulu;
            bila jaringan gagal, operasi masuk antrean ulang otomatis.
   - Data dari perangkat lain masuk otomatis (reload berkala, saat
     kembali online, dan setelah setiap operasi tulis).

   API fungsi identik dengan versi sebelumnya sehingga semua view
   tidak perlu diubah.
   ============================================================ */

import { useEffect, useState } from "react";
import {
  apiGet,
  apiSend,
  getCachedUser,
  markConnOffline,
  markConnOk,
  setConnPending,
  subscribeConn,
  type SessionUser,
} from "./api";
import {
  hasLocalData as localHasData,
  readBuckets,
  wipeLocalMirror,
  type Customer,
  type Item,
  type ItemType,
  type KasEntry,
  type KasKind,
  type PaymentMethod,
  type Service,
  type ServiceStatus,
  type StockKind,
  type StockMovement,
} from "./local-db";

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
  invoicePrefix: string;
}

let mem: Memory = {
  services: [],
  customers: [],
  items: [],
  kas: [],
  movements: [],
  user: getCachedUser(),
  loaded: false,
  invoicePrefix: "INV",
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
  id: string;
  label: string;
  method: string;
  path: string;
  body?: unknown;
  /** salinan record optimistis agar tetap tampil saat reload */
  mirror?: { entity: SyncEntity; record: Record<string, unknown> };
  at: string;
}

type SyncEntity = "service" | "customer" | "item" | "kas";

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
  setConnPending(q.length);
  bump();
}

export function pendingCount(): number {
  return readRetry().length;
}

function enqueueRetry(
  label: string,
  method: string,
  path: string,
  body?: unknown,
  mirror?: RetryEntry["mirror"],
): void {
  const q = readRetry();
  q.push({ id: uid(), label, method, path, body, mirror, at: new Date().toISOString() });
  writeRetry(q);
}

let flushing = false;

export async function flushQueue(): Promise<void> {
  if (flushing) return;
  const q = readRetry();
  if (q.length === 0) return;
  flushing = true;
  const removeEntry = (id: string): boolean => {
    const cur = readRetry();
    const idx = cur.findIndex((x) => x.id === id);
    if (idx < 0) return false;
    cur.splice(idx, 1);
    writeRetry(cur);
    return true;
  };
  try {
    let dirty = false;
    for (const e of q) {
      try {
        await apiSend(e.method, e.path, e.body);
        removeEntry(e.id);
        dirty = true;
      } catch (err) {
        const kind = (err as { kind?: string }).kind;
        if (kind === "auth") return; // sesi habis -> berhenti, minta login ulang
        if (kind === "network") return; // masih offline -> entri tetap di antrean
        /* kesalahan server (4xx/5xx): operasi tidak akan pernah berhasil,
           buang dari antrean dan ambil keadaan sebenarnya dari server */
        removeEntry(e.id);
        dirty = true;
      }
    }
    if (dirty) scheduleReload(200);
  } finally {
    flushing = false;
    bump();
  }
}

/* ============ memuat data dari server ============ */

function asRec(v: unknown): Record<string, unknown> {
  return v && typeof v === "object" ? (v as Record<string, unknown>) : {};
}

function s(v: unknown): string {
  return v == null ? "" : String(v);
}

function n(v: unknown): number {
  const x = parseFloat(String(v ?? ""));
  return Number.isFinite(x) ? x : 0;
}

/* ---------- mapping server (web) -> model aplikasi ---------- */

function mapService(o: Record<string, unknown>): Service {
  const status = s(o.status).toUpperCase() as ServiceStatus;
  const created = s(o.createdAt) || s(o.date) || nowISO();
  const pay = s(o.payment).toUpperCase();
  const paymentMethod: PaymentMethod =
    pay === "TRANSFER" ? "TRANSFER" : pay === "CREDIT" ? "TEMPO" : pay === "QRIS" ? "QRIS" : "CASH";
  const device = [s(o.brand), s(o.model)].filter(Boolean).join(" ");
  return {
    id: s(o.id) || uid(),
    invoice: s(o.invoice),
    customerId: s(o.customerId),
    customerName: s(o.customerName),
    phone: s(o.phone),
    device,
    complaint: s(o.damage),
    note: s(o.description),
    cost: n(o.subtotal),
    downPayment: 0,
    paid: status === "DIAMBIL" || status === "SELESAI",
    paymentMethod,
    status: status || "ANTRI",
    cashier: s(o.cashier),
    technician: s(o.technician),
    deleted: false,
    createdAt: created,
    updatedAt: s(o.updatedAt) || created,
  };
}

function mapCustomer(c: Record<string, unknown>): Customer {
  const code = s(c.phoneCode) || "+62";
  let phone = s(c.phone);
  if (phone && code && !phone.startsWith("+") && !phone.startsWith(code)) phone = `${code}${phone}`;
  const created = s(c.createdAt) || nowISO();
  return {
    id: s(c.id) || uid(),
    name: s(c.name),
    phone,
    address: s(c.address),
    note: "",
    deleted: false,
    createdAt: created,
    updatedAt: s(c.updatedAt) || created,
  };
}

function mapItem(i: Record<string, unknown>): Item {
  const created = s(i.createdAt) || nowISO();
  const type = (s(i.itemType).toUpperCase() || "SPAREPART") as ItemType;
  return {
    id: s(i.id) || uid(),
    type: type === "DEVICE" || type === "PRODUCT" ? type : "SPAREPART",
    name: s(i.name),
    sku: s(i.code) || s(i.sku),
    unit: "pcs",
    storage: s(i.storage),
    storageSub: s(i.storageSub),
    stock: n(i.stock),
    minStock: n(i.minStock),
    price: n(i.sellPrice) || n(i.userPrice) || n(i.price),
    deleted: false,
    createdAt: created,
    updatedAt: s(i.updatedAt) || created,
  };
}

function mapKas(k: Record<string, unknown>): KasEntry {
  const created = s(k.createdAt) || s(k.date) || nowISO();
  const kind = (s(k.type).toUpperCase() || "IN") as KasKind;
  return {
    id: s(k.id) || uid(),
    kind: kind === "OUT" ? "OUT" : "IN",
    category: s(k.category) || "LAIN",
    amount: n(k.amount),
    note: s(k.note),
    refService: s(k.refService) || s(k.refInvoice) || s(k.invoice),
    deleted: false,
    createdAt: created,
    updatedAt: s(k.updatedAt) || created,
  };
}

function mapMovement(u: Record<string, unknown>): StockMovement {
  const created = s(u.date) || s(u.createdAt) || nowISO();
  const qty = n(u.qty) || 1;
  const note = [s(u.invoice), s(u.customerName), s(u.technician)].filter(Boolean).join(" · ");
  return {
    id: s(u.id) || uid(),
    itemId: "",
    itemName: s(u.name) || s(u.itemName),
    kind: "OUT",
    qty,
    note,
    createdAt: created,
    updatedAt: created,
  };
}

/* ---------- mapping model aplikasi -> server (web) ---------- */

function todayISO(): string {
  return new Date().toISOString().slice(0, 10);
}

function paymentToServer(pm: PaymentMethod): string {
  /* server web: CASH | TRANSFER | CREDIT */
  return pm === "TEMPO" ? "CREDIT" : pm === "QRIS" ? "TRANSFER" : pm;
}

function splitPhone(phone: string): { phoneCode: string; phone: string } {
  const m = /^\+(\d{1,4})(.*)$/.exec(phone.trim());
  if (m) return { phoneCode: `+${m[1]}`, phone: m[2] };
  return { phoneCode: "+62", phone: phone.replace(/^0+/, "") };
}

function customerBody(c: Customer): Record<string, unknown> {
  const { phoneCode, phone } = splitPhone(c.phone);
  return { name: c.name, phoneCode, phone, address: c.address, type: "PERSONAL" };
}

function itemBody(i: Item): Record<string, unknown> {
  return {
    itemType: i.type,
    name: i.name,
    code: i.sku,
    storage: i.storage,
    storageSub: i.storageSub,
    buyPrice: 0,
    sellPrice: i.price,
    userPrice: 0,
    stock: i.stock,
    minStock: i.minStock,
  };
}

function kasBody(k: KasEntry): Record<string, unknown> {
  return { type: k.kind, category: k.category, amount: k.amount, note: k.note, date: k.createdAt.slice(0, 10) || todayISO() };
}

function serviceBody(svc: Service, withInvoice = true): Record<string, unknown> {
  const body: Record<string, unknown> = {
    date: svc.createdAt.slice(0, 10) || todayISO(),
    cashier: svc.cashier || getUser()?.name || "Owner",
    customerId: svc.customerId || null,
    customerName: svc.customerName,
    address: "",
    phone: svc.phone,
    brand: svc.device,
    model: "",
    imei1: "",
    imei2: "",
    damage: svc.complaint,
    damageCategory: "",
    completeness: "",
    technician: svc.technician,
    warrantyClaim: false,
    description: svc.note,
    patternLock: "",
    warranty: 0,
    warrantyUnit: "Day",
    subtotal: svc.cost,
    payment: paymentToServer(svc.paymentMethod),
    status: svc.status,
  };
  if (withInvoice && svc.invoice) body.invoice = svc.invoice;
  return body;
}

/* ============ reload ============ */

let reloading = false;
let reloadTimer: number | null = null;

function scheduleReload(delay = 900): void {
  if (reloadTimer !== null) window.clearTimeout(reloadTimer);
  reloadTimer = window.setTimeout(() => {
    reloadTimer = null;
    void reload().catch(() => undefined);
  }, delay);
}

async function fetchAll(): Promise<{
  services: Service[];
  customers: Customer[];
  items: Item[];
  kas: KasEntry[];
  movements: StockMovement[];
  invoicePrefix: string;
}> {
  const [svc, cus, itms, kas, spu, store] = await Promise.all([
    apiGet<{ orders?: unknown[] }>("/api/services"),
    apiGet<{ customers?: unknown[] }>("/api/customers"),
    apiGet<{ items?: unknown[] }>("/api/items"),
    apiGet<{ transactions?: unknown[] }>("/api/kas"),
    apiGet<{ usages?: unknown[] }>("/api/sparepart-usages"),
    apiGet<{ store?: { invoicePrefix?: string } }>("/api/store"),
  ]);
  return {
    services: (svc.orders ?? []).map(asRec).map(mapService),
    customers: (cus.customers ?? []).map(asRec).map(mapCustomer),
    items: (itms.items ?? []).map(asRec).map(mapItem),
    kas: (kas.transactions ?? []).map(asRec).map(mapKas),
    movements: (spu.usages ?? []).map(asRec).map(mapMovement),
    invoicePrefix: (store.store?.invoicePrefix || "INV").trim() || "INV",
  };
}

export async function reload(silent = true): Promise<void> {
  if (reloading) return;
  reloading = true;
  try {
    const data = await fetchAll();
    mem = {
      ...data,
      user: getUser(),
      loaded: true,
    };
    markConnOk();
    /* record yang gagal terkirim (masih di antrean) tetap ditampilkan */
    for (const e of readRetry()) {
      if (!e.mirror) continue;
      const rec = e.mirror.record as { id: string };
      const list = (
        e.mirror.entity === "service"
          ? mem.services
          : e.mirror.entity === "customer"
            ? mem.customers
            : e.mirror.entity === "item"
              ? mem.items
              : mem.kas
      ) as unknown as { id: string }[];
      const idx = list.findIndex((r) => r.id === rec.id);
      if (idx >= 0) (list as unknown[])[idx] = rec;
      else list.push(rec);
    }
    bump();
  } catch (err) {
    const kind = (err as { kind?: string }).kind;
    if (kind === "network") {
      markConnOffline(silent ? "" : "Tidak bisa menghubungi server.");
    }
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
    invoicePrefix: "INV",
  };
  bump();
}

/** True bila akun server masih kosong (untuk tawaran migrasi data lama). */
export async function serverLooksEmpty(): Promise<boolean> {
  try {
    const [svc, cus] = await Promise.all([
      apiGet<{ orders?: unknown[] }>("/api/services"),
      apiGet<{ customers?: unknown[] }>("/api/customers"),
    ]);
    return (svc.orders ?? []).length === 0 && (cus.customers ?? []).length === 0;
  } catch (err) {
    const kind = (err as { kind?: string }).kind;
    if (kind === "auth") throw err;
    return false;
  }
}

/* ============ init: sinkron berkala & event jaringan ============ */

let initialized = false;

export function initRemote(): void {
  if (initialized) return;
  initialized = true;
  window.addEventListener("online", () => {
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

function normService(sv: Partial<Service> & { id: string }): Service {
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
    ...sv,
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
  return { itemId: "", itemName: "", kind: "OUT", qty: 0, note: "", createdAt: nowISO(), updatedAt: nowISO(), ...m };
}

/** Kirim operasi ke server; gagal jaringan -> masuk antrean ulang. */
function serverOp(
  label: string,
  method: string,
  path: string,
  body?: unknown,
  mirror?: RetryEntry["mirror"],
): void {
  void apiSend(method, path, body)
    .then(() => scheduleReload())
    .catch((err: unknown) => {
      const kind = (err as { kind?: string }).kind;
      if (kind === "network") enqueueRetry(label, method, path, body, mirror);
      else if (kind === "auth") markConnOffline("Sesi berakhir — silakan masuk kembali.");
      else scheduleReload(300); /* 4xx: ambil keadaan sebenarnya dari server */
      bump();
    });
}

/* =================== SERVICE =================== */

export function listServices(opts?: { status?: ServiceStatus | "ALL"; search?: string; activeOnly?: boolean }): Service[] {
  let all = mem.services.map((x) => normService(x));
  if (opts?.activeOnly !== false) all = all.filter((x) => !x.deleted);
  if (opts?.status && opts.status !== "ALL") all = all.filter((x) => x.status === opts.status);
  if (opts?.search) {
    const q = opts.search.toLowerCase();
    all = all.filter((x) =>
      [x.invoice, x.customerName, x.phone, x.device, x.complaint, x.technician]
        .join(" ")
        .toLowerCase()
        .includes(q),
    );
  }
  return all.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function getService(id: string): Service | null {
  const found = mem.services.find((x) => x.id === id);
  return found ? normService(found) : null;
}

function nextInvoice(): string {
  const prefix = mem.invoicePrefix || "INV";
  const count = mem.services.length + 1;
  const d = new Date();
  const ym = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}`;
  return `${prefix}-${ym}-${String(count).padStart(4, "0")}`;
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
    downPayment: 0,
    paymentMethod: input.paymentMethod ?? "CASH",
    cashier: input.cashier,
    technician: input.technician?.trim() || "",
    status: "ANTRI",
    createdAt: now,
    updatedAt: now,
  });
  mem.services.push(svc);
  serverOp("service", "POST", "/api/services", serviceBody(svc), {
    entity: "service",
    record: svc as unknown as Record<string, unknown>,
  });
  bump();
  return svc;
}

function replaceService(updated: Service): void {
  const idx = mem.services.findIndex((x) => x.id === updated.id);
  if (idx >= 0) mem.services[idx] = updated;
}

export function updateService(id: string, patch: Partial<Omit<Service, "id" | "createdAt">>): Service | null {
  const idx = mem.services.findIndex((x) => x.id === id);
  if (idx < 0) return null;
  const updated: Service = { ...mem.services[idx], ...patch, id, updatedAt: nowISO() };
  mem.services[idx] = updated;
  serverOp("service", "PUT", `/api/services/${encodeURIComponent(id)}`, serviceBody(updated), {
    entity: "service",
    record: updated as unknown as Record<string, unknown>,
  });
  bump();
  return updated;
}

export function deleteService(id: string): void {
  const idx = mem.services.findIndex((x) => x.id === id);
  if (idx < 0) return;
  mem.services[idx] = { ...mem.services[idx], deleted: true, updatedAt: nowISO() };
  serverOp("service", "DELETE", `/api/services/${encodeURIComponent(id)}`);
  bump();
}

/** Kirim perubahan status memakai endpoint alur web (finish/taken/refund). */
function sendServiceTransition(svc: Service): void {
  const id = encodeURIComponent(svc.id);
  let method = "PUT";
  let path = `/api/services/${id}`;
  let body: unknown = serviceBody(svc);
  switch (svc.status) {
    case "PROSES":
      method = "PUT";
      path = `/api/services/${id}`;
      body = { status: "PROSES", prosesNote: "" };
      break;
    case "SELESAI":
      method = "POST";
      path = `/api/services/${id}/finish`;
      body = { technician: svc.technician || "-", noSparepart: true, inStore: [], outStore: [] };
      break;
    case "DIAMBIL":
      method = "POST";
      path = `/api/services/${id}/taken`;
      body = {
        dateReceived: todayISO(),
        warranty: 0,
        warrantyUnit: "Day",
        qcAfterRepaired: false,
        subtotal: svc.cost,
        voucher: "",
        voucherValue: 0,
        payment: paymentToServer(svc.paymentMethod),
        paymentBank: "",
      };
      break;
    case "BATAL":
      method = "PUT";
      path = `/api/services/${id}`;
      body = { status: "BATAL", description: svc.note || svc.complaint || "-" };
      break;
    case "REFUND":
      method = "GET";
      path = `/api/services/${id}/refund`;
      body = undefined;
      break;
    default:
      break;
  }
  serverOp("service", method, path, body, {
    entity: "service",
    record: svc as unknown as Record<string, unknown>,
  });
}

/** Ubah status servis; server web menangani efek samping (kas, garansi). */
export function setServiceStatus(id: string, status: ServiceStatus): Service | null {
  const cur = getService(id);
  if (!cur) return null;
  const updated: Service = {
    ...cur,
    status,
    paid: status === "DIAMBIL" || status === "SELESAI" ? true : cur.paid,
    updatedAt: nowISO(),
  };
  replaceService(updated);
  sendServiceTransition(updated);
  bump();
  return getService(id);
}

/** Tandai lunas manual dengan metode pembayaran. */
export function markServicePaid(id: string, method: PaymentMethod): Service | null {
  const cur = getService(id);
  if (!cur) return null;
  const updated: Service = { ...cur, paid: true, paymentMethod: method, updatedAt: nowISO() };
  replaceService(updated);
  serverOp("service", "PUT", `/api/services/${encodeURIComponent(id)}`, serviceBody(updated), {
    entity: "service",
    record: updated as unknown as Record<string, unknown>,
  });
  bump();
  return getService(id);
}

export function serviceSummary(): Record<ServiceStatus, number> {
  const sum: Record<ServiceStatus, number> = {
    ANTRI: 0, PROSES: 0, SELESAI: 0, BATAL: 0, DIAMBIL: 0, REFUND: 0,
  };
  for (const x of listServices()) sum[x.status] += 1;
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
  serverOp("customer", "POST", "/api/customers", customerBody(c), {
    entity: "customer",
    record: c as unknown as Record<string, unknown>,
  });
  bump();
  return c;
}

export function updateCustomer(id: string, patch: Partial<Omit<Customer, "id" | "createdAt">>): Customer | null {
  const idx = mem.customers.findIndex((c) => c.id === id);
  if (idx < 0) return null;
  const updated: Customer = { ...mem.customers[idx], ...patch, id, updatedAt: nowISO() };
  mem.customers[idx] = updated;
  serverOp("customer", "PUT", `/api/customers/${encodeURIComponent(id)}`, customerBody(updated), {
    entity: "customer",
    record: updated as unknown as Record<string, unknown>,
  });
  bump();
  return updated;
}

export function deleteCustomer(id: string): void {
  const idx = mem.customers.findIndex((c) => c.id === id);
  if (idx < 0) return;
  mem.customers[idx] = { ...mem.customers[idx], deleted: true, updatedAt: nowISO() };
  serverOp("customer", "DELETE", `/api/customers/${encodeURIComponent(id)}`);
  bump();
}

/** Riwayat servis pelanggan (berdasar customerId / nomor HP / nama). */
export function customerHistory(c: Customer): Service[] {
  return listServices().filter(
    (x) => x.customerId === c.id || (c.phone && x.phone === c.phone) || x.customerName === c.name,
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
  serverOp("item", "POST", "/api/items", itemBody(it), {
    entity: "item",
    record: it as unknown as Record<string, unknown>,
  });
  bump();
  return it;
}

export function updateItem(id: string, patch: Partial<Omit<Item, "id" | "createdAt">>): Item | null {
  const idx = mem.items.findIndex((i) => i.id === id);
  if (idx < 0) return null;
  const updated: Item = { ...mem.items[idx], ...patch, id, updatedAt: nowISO() };
  mem.items[idx] = updated;
  serverOp("item", "PUT", `/api/items/${encodeURIComponent(id)}`, itemBody(updated), {
    entity: "item",
    record: updated as unknown as Record<string, unknown>,
  });
  bump();
  return updated;
}

export function deleteItem(id: string): void {
  const idx = mem.items.findIndex((i) => i.id === id);
  if (idx < 0) return;
  mem.items[idx] = { ...mem.items[idx], deleted: true, updatedAt: nowISO() };
  serverOp("item", "DELETE", `/api/items/${encodeURIComponent(id)}`);
  bump();
}

/** Stok masuk/keluar + riwayat pergerakan (riwayat lokal). */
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

  serverOp("item", "PUT", `/api/items/${encodeURIComponent(id)}`, itemBody(updated), {
    entity: "item",
    record: updated as unknown as Record<string, unknown>,
  });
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
  serverOp("kas", "POST", "/api/kas", kasBody(e), {
    entity: "kas",
    record: e as unknown as Record<string, unknown>,
  });
  bump();
  return e;
}

export function updateKas(id: string, patch: Partial<Omit<KasEntry, "id" | "createdAt">>): KasEntry | null {
  const idx = mem.kas.findIndex((k) => k.id === id);
  if (idx < 0) return null;
  const updated: KasEntry = { ...mem.kas[idx], ...patch, id, updatedAt: nowISO() };
  mem.kas[idx] = updated;
  const path = `/api/kas/${encodeURIComponent(id)}`;
  /* web hanya menyediakan POST (buat) & DELETE; coba PUT, bila tidak ada
     terapkan sebagai hapus + buat baru */
  void (async () => {
    try {
      await apiSend("PUT", path, kasBody(updated));
      scheduleReload();
    } catch (err) {
      const e = err as { kind?: string; status?: number };
      if (e.kind === "network") {
        enqueueRetry("kas", "PUT", path, kasBody(updated), {
          entity: "kas",
          record: updated as unknown as Record<string, unknown>,
        });
        return;
      }
      if (e.kind === "auth") return;
      try {
        await apiSend("DELETE", path);
        await apiSend("POST", "/api/kas", kasBody(updated));
        scheduleReload();
      } catch (err2) {
        const e2 = err2 as { kind?: string };
        if (e2.kind === "network") enqueueRetry("kas", "POST", "/api/kas", kasBody(updated));
      }
    }
  })();
  bump();
  return updated;
}

export function deleteKas(id: string): void {
  const idx = mem.kas.findIndex((k) => k.id === id);
  if (idx < 0) return;
  mem.kas[idx] = { ...mem.kas[idx], deleted: true, updatedAt: nowISO() };
  serverOp("kas", "DELETE", `/api/kas/${encodeURIComponent(id)}`);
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

/* ============ migrasi data lama (v0.1.3) -> server web ============ */

export function hasLocalData(): boolean {
  return localHasData();
}

/** Kirim seluruh data lama di perangkat ke server, lalu bersihkan lokal. */
export async function migrateLocalToServer(): Promise<number> {
  const b = readBuckets();
  const alive = (list: Record<string, unknown>[]) => list.filter((r) => r && r.deleted !== true);
  let imported = 0;
  for (const r of alive(b.customer)) {
    try {
      await apiSend("POST", "/api/customers", customerBody(mapCustomer(r)));
      imported += 1;
    } catch (err) {
      if ((err as { kind?: string }).kind === "auth") throw err;
    }
  }
  for (const r of alive(b.item)) {
    try {
      await apiSend("POST", "/api/items", itemBody(mapItem(r)));
      imported += 1;
    } catch (err) {
      if ((err as { kind?: string }).kind === "auth") throw err;
    }
  }
  for (const r of alive(b.kas)) {
    try {
      await apiSend("POST", "/api/kas", kasBody(mapKas(r)));
      imported += 1;
    } catch (err) {
      if ((err as { kind?: string }).kind === "auth") throw err;
    }
  }
  for (const r of alive(b.service)) {
    try {
      await apiSend("POST", "/api/services", serviceBody(mapService(r)));
      imported += 1;
    } catch (err) {
      if ((err as { kind?: string }).kind === "auth") throw err;
    }
  }
  wipeLocalMirror();
  writeRetry([]);
  await reload().catch(() => undefined);
  bump();
  return imported;
}

/** Baca mentah bucket lokal (dipakai untuk pemulihan/diagnostik). */
export function readLocalBuckets() {
  return readBuckets();
}

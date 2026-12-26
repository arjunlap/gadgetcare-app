/* ============================================================
   Mesin sinkronisasi server — offline-first.
   Aplikasi SELALU menulis ke perangkat (lib/local-db.ts).
   Perubahan dikumpulkan di outbox lalu dikirim (push) ke server
   begitu online; data dari server lain diambil (pull) dan
   digabung dengan aturan last-write-wins (updatedAt).

   Kontrak server (lihat server-sync/README.md di repo):
   - POST {base}/api/sync/push  { deviceId, changes: [{entity, op, record}] }
       -> 200 { ok: true, serverTime }
   - GET  {base}/api/sync/pull?since=<ISO>
       -> 200 { changes: [{entity, op, record}], serverTime }
   Autentikasi mengikuti sesi web (cookie rbm_session, credentials:include).
   ============================================================ */

import { useEffect, useState } from "react";
import { getServerUrl } from "./config";
import {
  applyRemoteChanges,
  clearOutbox,
  getSyncMeta,
  onDataChanged,
  patchSyncMeta,
  pendingCount,
  takeOutbox,
  type SyncEntity,
} from "./local-db";

export type SyncStatus = "unconfigured" | "offline" | "idle" | "syncing" | "ok" | "error";

export interface SyncState {
  status: SyncStatus;
  pending: number;
  lastSyncAt: string | null;
  message: string;
  auto: boolean;
}

const AUTO_KEY = "gc.sync.auto";
let autoEnabled = true;
try {
  autoEnabled = localStorage.getItem(AUTO_KEY) !== "0";
} catch {
  /* ignore */
}

let state: SyncState = {
  status: getServerUrl() ? "idle" : "unconfigured",
  pending: 0,
  lastSyncAt: getSyncMeta().lastSyncOkAt,
  message: "",
  auto: autoEnabled,
};

const listeners = new Set<() => void>();

function setState(patch: Partial<SyncState>): void {
  state = { ...state, ...patch, pending: pendingCount() };
  listeners.forEach((f) => f());
}

export function getSyncState(): SyncState {
  return { ...state, pending: pendingCount() };
}

export function subscribeSync(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/** Hook React: gunakan di komponen untuk menampilkan status sinkron. */
export function useSyncState(): SyncState {
  const [s, setS] = useState<SyncState>(getSyncState());
  useEffect(() => {
    const l = () => setS(getSyncState());
    const un = subscribeSync(l);
    const iv = window.setInterval(l, 2000);
    return () => {
      un();
      window.clearInterval(iv);
    };
  }, []);
  return s;
}

export function setAutoSync(on: boolean): void {
  autoEnabled = on;
  try {
    localStorage.setItem(AUTO_KEY, on ? "1" : "0");
  } catch {
    /* ignore */
  }
  setState({ auto: on });
  if (on) void syncNow(false);
}

let syncing = false;

export async function syncNow(manual = true): Promise<SyncState> {
  if (syncing) return getSyncState();
  const base = getServerUrl();
  if (!base) {
    setState({ status: "unconfigured", message: manual ? "Server belum dikonfigurasi di Pengaturan." : "" });
    return getSyncState();
  }
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    setState({ status: "offline", message: manual ? "Perangkat sedang offline — perubahan tetap tersimpan lokal." : "" });
    return getSyncState();
  }

  syncing = true;
  setState({ status: "syncing", message: "Menyinkronkan..." });
  try {
    /* ===== 1. PUSH: kirim perubahan lokal ===== */
    const outbox = takeOutbox();
    if (outbox.length > 0) {
      const res = await fetch(`${base}/api/sync/push`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          deviceId: getSyncMeta().deviceId,
          changes: outbox.map((e) => ({ entity: e.entity, op: e.op, record: e.record })),
        }),
      });
      if (res.status === 404) throw new SyncError("notsupported");
      if (res.status === 401) throw new SyncError("unauthorized");
      if (!res.ok) throw new SyncError("server", `HTTP ${res.status}`);
      const data = (await res.json().catch(() => null)) as { ok?: boolean; serverTime?: string } | null;
      if (!data || data.ok !== true) throw new SyncError("server", "Respon push tidak valid");
      clearOutbox(outbox.map((e) => e.id));
    }

    /* ===== 2. PULL: ambil perubahan dari server ===== */
    const meta = getSyncMeta();
    const since = meta.lastPullAt ?? "";
    const res2 = await fetch(`${base}/api/sync/pull?since=${encodeURIComponent(since)}`, {
      credentials: "include",
      headers: { "Content-Type": "application/json" },
    });
    if (res2.status === 404) throw new SyncError("notsupported");
    if (res2.status === 401) throw new SyncError("unauthorized");
    if (!res2.ok) throw new SyncError("server", `HTTP ${res2.status}`);
    const data2 = (await res2.json().catch(() => null)) as {
      changes?: { entity: SyncEntity; op: "put" | "del"; record: Record<string, unknown> }[];
      serverTime?: string;
    } | null;
    if (!data2) throw new SyncError("server", "Respon pull tidak valid");

    const changes = data2.changes ?? [];
    const { applied } = applyRemoteChanges(changes);
    const serverTime = data2.serverTime ?? new Date().toISOString();
    patchSyncMeta({ lastPullAt: serverTime, lastSyncOkAt: serverTime, lastError: "" });

    setState({
      status: "ok",
      lastSyncAt: serverTime,
      message: applied > 0 ? `Sinkron berhasil — ${applied} data diperbarui dari server.` : "Sinkron berhasil.",
    });
  } catch (err) {
    const msg = describeError(err);
    patchSyncMeta({ lastError: msg });
    setState({ status: "error", message: msg });
  } finally {
    syncing = false;
    setState({});
  }
  return getSyncState();
}

class SyncError extends Error {
  kind: string;
  constructor(kind: string, detail = "") {
    super(kind);
    this.kind = kind;
    this.detail = detail;
  }
  detail: string;
}

function describeError(err: unknown): string {
  if (err instanceof SyncError) {
    switch (err.kind) {
      case "notsupported":
        return "Server belum mendukung sinkronisasi (butuh endpoint /api/sync/push dan /api/sync/pull). Lihat panduan server-sync di repo.";
      case "unauthorized":
        return "Sesi server tidak valid — masuk ke akun server melalui Pengaturan > Server & Sinkronisasi.";
      default:
        return `Server menolak permintaan (${err.detail}).`;
    }
  }
  return "Tidak bisa menghubungi server. Periksa koneksi internet atau alamat server di Pengaturan.";
}

/* ============ sinkron otomatis ============ */

let timer: number | null = null;
let debounce: number | null = null;

/** Tertunda 4 detik setelah tiap perubahan data, lalu sinkron senyap. */
function scheduleSilentSync(): void {
  if (debounce !== null) window.clearTimeout(debounce);
  debounce = window.setTimeout(() => {
    debounce = null;
    if (autoEnabled && navigator.onLine && getServerUrl()) void syncNow(false);
  }, 4000);
}

export function initSync(): void {
  if (timer !== null) return; // sudah init
  /* saat aplikasi dibuka */
  window.setTimeout(() => void syncNow(false), 2500);
  /* saat koneksi kembali / terputus */
  window.addEventListener("online", () => void syncNow(false));
  window.addEventListener("offline", () => setState({ status: "offline", message: "" }));
  /* setiap ada perubahan data lokal */
  onDataChanged(scheduleSilentSync);
  /* periodik (jaringan lambat, perubahan dari perangkat lain) */
  timer = window.setInterval(() => {
    if (autoEnabled && navigator.onLine && getServerUrl()) void syncNow(false);
  }, 120_000);
}

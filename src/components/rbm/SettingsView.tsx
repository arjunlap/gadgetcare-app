import { useState } from "react";
import { CloudDownload, LogIn, RefreshCw, Trash2, Wifi } from "lucide-react";
import { useLang } from "../../lib/i18n";
import { factoryReset, getSession, hasAccounts } from "../../lib/local-db";
import { login as serverLogin, me } from "../../lib/api";
import { getServerUrl, setServerUrl } from "../../lib/config";
import { setAutoSync, syncNow, useSyncState } from "../../lib/sync";
import { formatDateTime } from "../../lib/format";
import { GCMark } from "./GCMark";

const APP_VERSION = "0.1.3";

/**
 * Pengaturan — replika gaya halaman auth web asli (t-auth-shell / t-auth-card):
 * akun, Server & Sinkronisasi (URL server, login server, sinkron manual /
 * otomatis), bahasa, tema, kelola data lokal, dan informasi aplikasi.
 */
export default function SettingsView({ onLogout }: { onLogout: () => void }) {
  const { t, lang, setLang } = useLang();
  const sync = useSyncState();
  const [theme, setTheme] = useState<"dark" | "light">(
    document.documentElement.classList.contains("dark") ? "dark" : "light",
  );
  const [resetDone, setResetDone] = useState(false);
  const [url, setUrl] = useState(getServerUrl());
  const [urlSaved, setUrlSaved] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState("");
  const [svEmail, setSvEmail] = useState("");
  const [svPass, setSvPass] = useState("");
  const [svMsg, setSvMsg] = useState("");
  const [svBusy, setSvBusy] = useState(false);

  const toggleTheme = (next: "dark" | "light") => {
    setTheme(next);
    document.documentElement.classList.toggle("dark", next === "dark");
  };

  const user = getSession();

  const saveUrl = () => {
    const v = setServerUrl(url);
    setUrl(v);
    setUrlSaved(true);
    setTestResult("");
    window.setTimeout(() => setUrlSaved(false), 2500);
    void syncNow(false);
  };

  const testConn = async () => {
    const base = getServerUrl();
    if (!base) {
      setTestResult(t("Isi alamat server dulu.", "Fill the server address first."));
      return;
    }
    setTesting(true);
    setTestResult("");
    try {
      const u = await me();
      setTestResult(
        u
          ? t(`Terhubung — masuk sebagai ${u.name || u.email}`, `Connected — signed in as ${u.name || u.email}`)
          : t("Server terjangkau — belum masuk (login di bawah).", "Server reachable — not signed in (login below)."),
      );
    } catch {
      setTestResult(t("Server tidak bisa dihubungi.", "Server could not be reached."));
    } finally {
      setTesting(false);
    }
  };

  const doServerLogin = async () => {
    setSvMsg("");
    setSvBusy(true);
    try {
      const { user: u } = await serverLogin(svEmail, svPass);
      setSvMsg(t(`Masuk server sebagai ${u.name || u.email}. Sesi sinkron aktif.`, `Signed in to server as ${u.name || u.email}. Sync session active.`));
      void syncNow(false);
    } catch (err) {
      setSvMsg(err instanceof Error ? err.message : t("Gagal masuk ke server.", "Failed to sign in to server."));
    } finally {
      setSvBusy(false);
    }
  };

  const reset = () => {
    if (!window.confirm(t("Hapus semua data lokal (servis, kas, gudang, pelanggan)? Akun tidak terhapus.", "Delete all local data (service, cash, warehouse, customers)? Accounts are kept."))) {
      return;
    }
    factoryReset();
    setResetDone(true);
    window.setTimeout(() => setResetDone(false), 3000);
  };

  const statusLine = () => {
    switch (sync.status) {
      case "unconfigured":
        return t("Mode lokal — data hanya di perangkat ini.", "Local mode — data stays on this device only.");
      case "offline":
        return t("Perangkat offline — perubahan menunggu di antrean.", "Device offline — changes queued.");
      case "syncing":
        return t("Menyinkronkan...", "Syncing...");
      case "ok":
        return sync.lastSyncAt
          ? `${t("Terakhir sinkron", "Last sync")}: ${formatDateTime(sync.lastSyncAt)}`
          : t("Sinkron berhasil.", "Sync succeeded.");
      case "error":
        return sync.message;
      default:
        return sync.pending > 0
          ? `${sync.pending} ${t("perubahan menunggu sinkron", "changes waiting to sync")}`
          : t("Siap sinkron.", "Ready to sync.");
    }
  };

  return (
    <div className="t-auth-shell !min-h-0 flex !p-0">
      <div className="t-auth-card">
        <div className="px-6 py-6">
          <div className="mb-1 flex items-center gap-3">
            <GCMark size={36} />
            <div>
              <h1 className="text-[18px] font-bold">{t("Pengaturan", "Settings")}</h1>
              <p className="text-[12px]" style={{ color: "var(--rbm-muted)" }}>
                GadgetCare Native v{APP_VERSION}
              </p>
            </div>
          </div>

          {/* Akun */}
          <div className="t-card mt-5 p-4">
            <div className="t-card-title mb-3">{t("Akun", "Account")}</div>
            <div className="text-[13.5px]">
              <div className="font-semibold">{user?.name ?? "-"}</div>
              <div className="text-[12.5px]" style={{ color: "var(--rbm-muted)" }}>
                {user?.email ?? "-"}
              </div>
            </div>
            <button className="t-btn t-btn-outline mt-3 w-full" style={{ justifyContent: "center" }} onClick={onLogout}>
              {t("Keluar dari akun", "Sign out")}
            </button>
          </div>

          {/* Server & Sinkronisasi */}
          <div className="t-card mt-4 p-4">
            <div className="t-card-title mb-1">{t("Server & Sinkronisasi", "Server & Sync")}</div>
            <p className="mb-3 text-[12.5px]" style={{ color: "var(--rbm-muted)" }}>
              {t(
                "Data selalu tersimpan di perangkat (aman offline). Saat online, perubahan dikirim otomatis ke server dan data dari perangkat lain ditarik. Butuh endpoint /api/sync/push & /api/sync/pull — panduan ada di folder server-sync/ repo.",
                "Data always stays on the device (safe offline). When online, changes are pushed to the server automatically and data from other devices is pulled. Requires /api/sync/push & /api/sync/pull endpoints — see server-sync/ in the repo.",
              )}
            </p>

            <label className="t-label" htmlFor="srv-url">
              {t("Alamat server", "Server address")}
            </label>
            <input
              id="srv-url"
              className="t-input mb-2"
              placeholder="https://gadgetcare.example.com"
              inputMode="url"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
            />
            <div className="mb-3 flex gap-2">
              <button className="t-btn t-btn-blue flex-1" style={{ justifyContent: "center" }} onClick={saveUrl}>
                {t("Simpan", "Save")}
              </button>
              <button
                className="t-btn t-btn-outline flex-1"
                style={{ justifyContent: "center" }}
                onClick={() => void testConn()}
                disabled={testing}
              >
                <Wifi size={15} />
                {testing ? t("Menguji...", "Testing...") : t("Uji koneksi", "Test")}
              </button>
            </div>
            {urlSaved ? (
              <p className="mb-2 text-[12.5px]" style={{ color: "var(--c-pos)" }}>
                {t("Alamat server disimpan.", "Server address saved.")}
              </p>
            ) : null}
            {testResult ? (
              <p className="mb-3 text-[12.5px]" style={{ color: "var(--rbm-muted)" }}>
                {testResult}
              </p>
            ) : null}

            {/* Status sinkron */}
            <div className="mb-3 rounded border px-3 py-2 text-[13px]" style={{ borderColor: "var(--rbm-border)" }}>
              <div className="flex items-center justify-between gap-2">
                <span>{statusLine()}</span>
                {sync.pending > 0 ? (
                  <span className="t-num text-[12px]" style={{ color: "#e8590c" }}>
                    {sync.pending} {t("tertunda", "pending")}
                  </span>
                ) : null}
              </div>
            </div>

            <div className="flex gap-2">
              <button
                className="t-btn t-btn-blue flex-1"
                style={{ justifyContent: "center" }}
                onClick={() => void syncNow(true)}
                disabled={sync.status === "syncing"}
              >
                <RefreshCw size={15} className={sync.status === "syncing" ? "animate-spin" : undefined} />
                {t("Sinkronkan sekarang", "Sync now")}
              </button>
              <button
                className={`t-btn flex-1 ${sync.auto ? "t-btn-teal" : "t-btn-outline"}`}
                style={{ justifyContent: "center" }}
                onClick={() => setAutoSync(!sync.auto)}
                title={t("Sinkron otomatis saat online", "Auto sync when online")}
              >
                <CloudDownload size={15} />
                {sync.auto ? t("Otomatis: ON", "Auto: ON") : t("Otomatis: OFF", "Auto: OFF")}
              </button>
            </div>

            {/* Login ke server (sesi cookie utk sinkron) */}
            <div className="mt-4 border-t pt-3" style={{ borderColor: "var(--rbm-border)" }}>
              <div className="t-card-title mb-2">{t("Masuk ke server", "Sign in to server")}</div>
              <p className="mb-2 text-[12px]" style={{ color: "var(--rbm-muted)" }}>
                {t(
                  "Gunakan akun OWNER di web GadgetCare agar sinkron berjalan dengan sesi Anda.",
                  "Use your OWNER account from the GadgetCare web so sync runs with your session.",
                )}
              </p>
              <input
                className="t-input mb-2"
                placeholder={t("Email", "Email")}
                inputMode="email"
                value={svEmail}
                onChange={(e) => setSvEmail(e.target.value)}
              />
              <input
                className="t-input mb-2"
                type="password"
                placeholder={t("Kata sandi", "Password")}
                value={svPass}
                onChange={(e) => setSvPass(e.target.value)}
              />
              <button
                className="t-btn t-btn-outline w-full"
                style={{ justifyContent: "center" }}
                onClick={() => void doServerLogin()}
                disabled={svBusy || !svEmail || !svPass || !getServerUrl()}
              >
                <LogIn size={15} />
                {svBusy ? t("Memproses...", "Working...") : t("Masuk Server", "Sign in to server")}
              </button>
              {svMsg ? (
                <p className="mt-2 text-[12.5px]" style={{ color: "var(--rbm-muted)" }}>
                  {svMsg}
                </p>
              ) : null}
            </div>
          </div>

          {/* Bahasa & tema */}
          <div className="t-card mt-4 p-4">
            <div className="t-card-title mb-3">{t("Tampilan", "Appearance")}</div>
            <label className="t-label">{t("Bahasa", "Language")}</label>
            <div className="rbm-btn-group mb-4">
              <button
                type="button"
                className={`rbm-btn ${lang === "id" ? "rbm-primary" : "rbm-dots"}`}
                onClick={() => setLang("id")}
              >
                Bahasa Indonesia
              </button>
              <button
                type="button"
                className={`rbm-btn ${lang === "en" ? "rbm-primary" : "rbm-dots"}`}
                onClick={() => setLang("en")}
              >
                English
              </button>
            </div>

            <label className="t-label">{t("Tema", "Theme")}</label>
            <div className="rbm-btn-group">
              <button
                type="button"
                className={`rbm-btn ${theme === "dark" ? "rbm-primary" : "rbm-dots"}`}
                onClick={() => toggleTheme("dark")}
              >
                {t("Gelap", "Dark")}
              </button>
              <button
                type="button"
                className={`rbm-btn ${theme === "light" ? "rbm-primary" : "rbm-dots"}`}
                onClick={() => toggleTheme("light")}
              >
                {t("Terang", "Light")}
              </button>
            </div>
          </div>

          {/* Data lokal */}
          <div className="t-card mt-4 p-4">
            <div className="t-card-title mb-3">{t("Data & Penyimpanan", "Data & Storage")}</div>
            <p className="mb-3 text-[13px]" style={{ color: "var(--rbm-muted)" }}>
              {t(
                "Semua data (akun, servis, kas, gudang, pelanggan) tersimpan di perangkat ini dan bekerja tanpa internet. Reset menghapus data lokal di perangkat ini saja — data yang sudah tersinkron ke server tetap ada di server.",
                "All data (accounts, service, cash, warehouse, customers) is stored on this device and works without internet. Reset only clears data on this device — data already synced to the server remains there.",
              )}
            </p>
            <button
              className="t-btn t-btn-red w-full"
              style={{ justifyContent: "center" }}
              onClick={reset}
              disabled={!hasAccounts()}
            >
              <Trash2 size={15} />
              {t("Hapus Data Lokal", "Reset Local Data")}
            </button>
            {resetDone ? (
              <p className="mt-2 text-[12.5px]" style={{ color: "var(--c-pos)" }}>
                {t("Data lokal berhasil dihapus.", "Local data has been reset.")}
              </p>
            ) : null}
          </div>

          {/* Tentang */}
          <div className="t-card mt-4 p-4">
            <div className="t-card-title mb-3">{t("Tentang", "About")}</div>
            <div className="grid grid-cols-1 gap-1.5 text-[13px]">
              <div className="flex justify-between gap-3">
                <span style={{ color: "var(--rbm-muted)" }}>{t("Aplikasi", "App")}</span>
                <span className="font-medium">GadgetCare Native</span>
              </div>
              <div className="flex justify-between gap-3">
                <span style={{ color: "var(--rbm-muted)" }}>{t("Versi", "Version")}</span>
                <span className="t-num font-medium">{APP_VERSION}</span>
              </div>
              <div className="flex justify-between gap-3">
                <span style={{ color: "var(--rbm-muted)" }}>{t("Mesin", "Engine")}</span>
                <span className="font-medium">Tauri v2 (Rust)</span>
              </div>
              <div className="flex justify-between gap-3">
                <span style={{ color: "var(--rbm-muted)" }}>{t("Desain", "Design")}</span>
                <span className="font-medium">RBM — {t("identik web", "identical to web")}</span>
              </div>
              <div className="flex justify-between gap-3">
                <span style={{ color: "var(--rbm-muted)" }}>{t("Sinkron", "Sync")}</span>
                <span className="font-medium">{t("Offline-first + server", "Offline-first + server")}</span>
              </div>
            </div>
          </div>

          <p className="mt-5 text-center text-[11px]" style={{ color: "var(--rbm-muted)" }}>
            Copyright © 2026 GadgetCare. All rights reserved.
          </p>
        </div>
      </div>
    </div>
  );
}

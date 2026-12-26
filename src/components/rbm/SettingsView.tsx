import { useState } from "react";
import { CloudUpload, LogOut, RefreshCw, Trash2, Wifi } from "lucide-react";
import { useLang } from "../../lib/i18n";
import { health, useConnState } from "../../lib/api";
import { getServerUrl, setServerUrl } from "../../lib/config";
import {
  factoryReset,
  getUser,
  hasLocalData,
  loadAll,
  migrateLocalToServer,
  useStoreVersion,
} from "../../lib/remote-store";
import { formatDateTime } from "../../lib/format";
import { GCMark } from "./GCMark";

const APP_VERSION = "0.1.5";

/**
 * Pengaturan (mode FULL ONLINE) — akun server, Server & koneksi,
 * unggah data lama, bahasa, tema, bersihkan cache, dan info aplikasi.
 * Gaya replika halaman auth web asli (t-auth-shell / t-auth-card).
 */
export default function SettingsView({ onLogout }: { onLogout: () => void }) {
  const { t, lang, setLang } = useLang();
  const conn = useConnState();
  const sv = useStoreVersion();
  const [theme, setTheme] = useState<"dark" | "light">(
    document.documentElement.classList.contains("dark") ? "dark" : "light",
  );
  const [resetDone, setResetDone] = useState(false);
  const [url, setUrl] = useState(getServerUrl());
  const [urlSaved, setUrlSaved] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState("");
  const [testOk, setTestOk] = useState(false);
  const [migrating, setMigrating] = useState(false);
  const [migrateMsg, setMigrateMsg] = useState("");
  void sv;

  const toggleTheme = (next: "dark" | "light") => {
    setTheme(next);
    document.documentElement.classList.toggle("dark", next === "dark");
  };

  const user = getUser();

  const saveUrl = () => {
    const v = setServerUrl(url);
    setUrl(v);
    setUrlSaved(true);
    setTestResult("");
    window.setTimeout(() => setUrlSaved(false), 2500);
    void loadAll().catch(() => undefined);
  };

  const testConn = async () => {
    setTesting(true);
    setTestResult("");
    try {
      const res = await health();
      setTestOk(true);
      setTestResult(
        t(
          `Terhubung ke server (waktu server ${formatDateTime(res.serverTime)}).`,
          `Connected to the server (server time ${formatDateTime(res.serverTime)}).`,
        ),
      );
    } catch (err) {
      setTestOk(false);
      setTestResult(err instanceof Error ? err.message : t("Server tidak bisa dihubungi.", "Server could not be reached."));
    } finally {
      setTesting(false);
    }
  };

  const doMigrate = async () => {
    setMigrateMsg("");
    setMigrating(true);
    try {
      const n = await migrateLocalToServer();
      setMigrateMsg(
        n > 0
          ? t(`Selesai — ${n} record lama diunggah ke server.`, `Done — ${n} old records uploaded to the server.`)
          : t("Tidak ada data lokal untuk diunggah.", "No local data to upload."),
      );
    } catch (err) {
      setMigrateMsg(err instanceof Error ? err.message : t("Gagal mengunggah data lama.", "Failed to upload old data."));
    } finally {
      setMigrating(false);
    }
  };

  const reset = () => {
    if (
      !window.confirm(
        t(
          "Bersihkan cache lokal & antrean pengiriman di perangkat ini? Data tetap aman di server.",
          "Clear the local cache & send queue on this device? Data stays safe on the server.",
        ),
      )
    ) {
      return;
    }
    factoryReset();
    setResetDone(true);
    window.setTimeout(() => setResetDone(false), 3000);
  };

  const statusLine = () => {
    switch (conn.status) {
      case "ok":
        return conn.lastOkAt
          ? `${t("Online — data terakhir dimuat", "Online — data last loaded")}: ${formatDateTime(conn.lastOkAt)}`
          : t("Online.", "Online.");
      case "checking":
        return t("Menyambung ke server...", "Connecting to the server...");
      default:
        return t("Offline — periksa koneksi internet atau alamat server.", "Offline — check internet connection or server address.");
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
                {user?.email ?? "-"} · {user?.role ?? "-"}
              </div>
            </div>
            <button
              className="t-btn t-btn-outline mt-3 w-full"
              style={{ justifyContent: "center" }}
              onClick={onLogout}
            >
              <LogOut size={15} />
              {t("Keluar dari akun", "Sign out")}
            </button>
          </div>

          {/* Server (full online) */}
          <div className="t-card mt-4 p-4">
            <div className="t-card-title mb-1">{t("Server & Koneksi", "Server & Connection")}</div>
            <p className="mb-3 text-[12.5px]" style={{ color: "var(--rbm-muted)" }}>
              {t(
                "Mode full online: semua operasi langsung ke server web GadgetCare (gadgetcare.vercel.app) — akun & data sama dengan web. Data dari perangkat lain masuk otomatis (diperbarui tiap 30 detik dan setiap kali kembali online).",
                "Full online mode: every operation goes straight to the GadgetCare web server (gadgetcare.vercel.app) — same account & data as the web. Data from other devices arrives automatically (refreshed every 30 seconds and whenever the connection returns).",
              )}
            </p>

            <label className="t-label" htmlFor="srv-url">
              {t("Alamat server", "Server address")}
            </label>
            <input
              id="srv-url"
              className="t-input mb-2"
              placeholder="https://gc.domainanda.com"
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
              <p className="mb-3 text-[12.5px]" style={{ color: testOk ? "var(--c-pos)" : "var(--c-neg)" }}>
                {testResult}
              </p>
            ) : null}

            {/* Status koneksi */}
            <div className="mb-3 rounded border px-3 py-2 text-[13px]" style={{ borderColor: "var(--rbm-border)" }}>
              <div className="flex items-center justify-between gap-2">
                <span>{statusLine()}</span>
                {conn.pending > 0 ? (
                  <span className="t-num text-[12px]" style={{ color: "#e8590c" }}>
                    {conn.pending} {t("menunggu kirim", "waiting")}
                  </span>
                ) : null}
              </div>
            </div>

            <button
              className="t-btn t-btn-blue w-full"
              style={{ justifyContent: "center" }}
              onClick={() => void loadAll().catch(() => undefined)}
            >
              <RefreshCw size={15} className={conn.status === "checking" ? "animate-spin" : undefined} />
              {t("Muat ulang data dari server", "Reload data from server")}
            </button>
          </div>

          {/* Migrasi data lama */}
          {hasLocalData() ? (
            <div className="t-card mt-4 p-4">
              <div className="t-card-title mb-1">{t("Unggah Data Lama", "Upload Old Data")}</div>
              <p className="mb-3 text-[13px]" style={{ color: "var(--rbm-muted)" }}>
                {t(
                  "Perangkat ini masih menyimpan data mode offline lama (servis, kas, gudang, pelanggan). Unggah sekali ke server agar ikut tersinkron di semua perangkat, lalu cache lokal dibersihkan.",
                  "This device still holds old offline-mode data (services, cash, warehouse, customers). Upload once to the server so it syncs everywhere; the local cache is cleared afterwards.",
                )}
              </p>
              <button
                className="t-btn t-btn-teal w-full"
                style={{ justifyContent: "center" }}
                onClick={() => void doMigrate()}
                disabled={migrating}
              >
                <CloudUpload size={15} />
                {migrating ? t("Mengunggah...", "Uploading...") : t("Unggah ke server sekarang", "Upload to server now")}
              </button>
              {migrateMsg ? (
                <p className="mt-2 text-[12.5px]" style={{ color: "var(--rbm-muted)" }}>
                  {migrateMsg}
                </p>
              ) : null}
            </div>
          ) : null}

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
                "Pada mode ini data utama tersimpan di server web GadgetCare. Perangkat hanya menyimpan cache singkat dan cookie sesi. Bersihkan cache tidak memengaruhi data server.",
                "In this mode the primary data lives on the GadgetCare web server. The device only keeps a short-lived cache and the session cookie. Clearing the cache never touches server data.",
              )}
            </p>
            <button
              className="t-btn t-btn-red w-full"
              style={{ justifyContent: "center" }}
              onClick={reset}
            >
              <Trash2 size={15} />
              {t("Bersihkan Cache Lokal", "Clear Local Cache")}
            </button>
            {resetDone ? (
              <p className="mt-2 text-[12.5px]" style={{ color: "var(--c-pos)" }}>
                {t("Cache lokal berhasil dibersihkan.", "Local cache cleared.")}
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
                <span style={{ color: "var(--rbm-muted)" }}>{t("Mode data", "Data mode")}</span>
                <span className="font-medium">Full Online</span>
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

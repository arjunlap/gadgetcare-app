import { useState } from "react";
import { useLang } from "../../lib/i18n";
import { factoryReset, getSession, hasAccounts } from "../../lib/local-db";
import { GCMark } from "./GCMark";

const APP_VERSION = "0.1.2";

/**
 * Pengaturan — replika gaya halaman auth web asli (t-auth-shell / t-auth-card):
 * bahasa, tema, kelola data lokal, dan informasi aplikasi.
 */
export default function SettingsView({ onLogout }: { onLogout: () => void }) {
  const { t, lang, setLang } = useLang();
  const [theme, setTheme] = useState<"dark" | "light">(
    document.documentElement.classList.contains("dark") ? "dark" : "light",
  );
  const [resetDone, setResetDone] = useState(false);

  const toggleTheme = (next: "dark" | "light") => {
    setTheme(next);
    document.documentElement.classList.toggle("dark", next === "dark");
  };

  const user = getSession();

  const reset = () => {
    if (!window.confirm(t("Hapus semua data lokal (servis, kas, gudang, pelanggan)? Akun tidak terhapus.", "Delete all local data (service, cash, warehouse, customers)? Accounts are kept."))) {
      return;
    }
    factoryReset();
    setResetDone(true);
    window.setTimeout(() => setResetDone(false), 3000);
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
                "Mode offline — semua data (akun, servis, kas, gudang, pelanggan) tersimpan langsung di perangkat ini dan bekerja tanpa internet.",
                "Offline mode — all data (accounts, service, cash, warehouse, customers) is stored on this device and works without internet.",
              )}
            </p>
            <button
              className="t-btn t-btn-red w-full"
              style={{ justifyContent: "center" }}
              onClick={reset}
              disabled={!hasAccounts()}
            >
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

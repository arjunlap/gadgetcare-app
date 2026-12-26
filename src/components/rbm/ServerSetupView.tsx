import { useState } from "react";
import { CloudCog, RefreshCw, Server } from "lucide-react";
import { useLang } from "../../lib/i18n";
import { health } from "../../lib/api";
import { getServerUrl, normalizeServerUrl, setServerUrl } from "../../lib/config";
import { GCMark } from "./GCMark";

/**
 * Layar pertama mode FULL ONLINE — memasangkan aplikasi ke GadgetCare
 * Server. Tampil memakai gaya auth web asli (t-auth-shell / t-auth-card).
 * Dipanggil saat alamat server belum diisi, atau saat server tidak
 * terjangkau saat aplikasi dibuka (dengan pesan kesalahan).
 */
export default function ServerSetupView({
  onConnected,
  initialError = "",
}: {
  onConnected: () => void;
  initialError?: string;
}) {
  const { t } = useLang();
  const [url, setUrl] = useState(getServerUrl());
  const [error, setError] = useState(initialError);
  const [okMsg, setOkMsg] = useState("");
  const [testing, setTesting] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setOkMsg("");
    const clean = normalizeServerUrl(url);
    if (!clean) {
      setError(t("Isi alamat server terlebih dahulu.", "Fill the server address first."));
      return;
    }
    setUrl(clean);
    setTesting(true);
    try {
      await health();
      setServerUrl(clean);
      setOkMsg(t("Terhubung ke server.", "Connected to the server."));
      window.setTimeout(onConnected, 350);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      setError(
        msg ||
          t(
            "Server tidak bisa dihubungi. Periksa alamat dan pastikan server GadgetCare berjalan.",
            "Server unreachable. Check the address and make sure the GadgetCare server is running.",
          ),
      );
    } finally {
      setTesting(false);
    }
  }

  return (
    <div className="t-auth-shell relative">
      <span className="t-mobile-only absolute left-4 top-4 z-10">
        <span className="flex h-8 items-center gap-2">
          <GCMark size={32} />
          <span className="text-[15px] font-extrabold" style={{ color: "var(--rbm-text)" }}>
            GadgetCare
          </span>
        </span>
      </span>
      <div className="w-full max-w-md self-center">
        <div className="t-auth-card">
          <form className="w-full px-6 py-8 sm:px-8" onSubmit={submit}>
            <div className="mb-4 flex flex-col items-center gap-2 text-center">
              <span
                className="flex h-12 w-12 items-center justify-center rounded-xl"
                style={{ background: "rgba(32,107,196,.12)", color: "#206bc4" }}
              >
                <CloudCog size={26} />
              </span>
              <h1 className="text-[20px] font-bold">{t("Sambungkan ke Server", "Connect to Server")}</h1>
              <p className="text-[13px]" style={{ color: "var(--rbm-muted)" }}>
                {t(
                  "Mode full online — semua data (servis, kas, gudang, pelanggan) tersimpan di server GadgetCare Anda dan selalu sinkron di semua perangkat.",
                  "Full online mode — all data (services, cash, warehouse, customers) is stored on your GadgetCare server and always in sync across devices.",
                )}
              </p>
            </div>

            <label className="t-label" htmlFor="setup-url">
              {t("Alamat server", "Server address")}
              <span className="t-req">*</span>
            </label>
            <input
              id="setup-url"
              className="t-input mb-2"
              type="url"
              inputMode="url"
              placeholder="https://gc.domainanda.com"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              autoComplete="url"
            />
            <div className="mb-4 flex items-start gap-2 rounded px-3 py-2 text-[12px]" style={{ background: "rgba(32,107,196,.07)", color: "var(--rbm-muted)" }}>
              <Server size={14} style={{ flexShrink: 0, marginTop: 2 }} />
              <span>
                {t(
                  "Jalankan GadgetCare Server (folder server/ di repo): node server.mjs, Docker, Railway, atau Render. Panduan lengkap ada di server/README.md.",
                  "Run the GadgetCare Server (server/ folder in the repo): node server.mjs, Docker, Railway, or Render. Full guide in server/README.md.",
                )}
              </span>
            </div>

            {error ? (
              <div
                className="mb-4 rounded px-3 py-2 text-[13.5px]"
                style={{ background: "rgba(214,57,57,.12)", color: "var(--c-neg)", border: "1px solid rgba(214,57,57,.35)" }}
              >
                {error}
              </div>
            ) : null}
            {okMsg ? (
              <div
                className="mb-4 rounded px-3 py-2 text-[13.5px]"
                style={{ background: "rgba(47,158,68,.12)", color: "var(--c-pos)", border: "1px solid rgba(47,158,68,.35)" }}
              >
                {okMsg}
              </div>
            ) : null}

            <button type="submit" className="t-btn t-btn-blue mb-3 w-full" disabled={testing}>
              <RefreshCw size={15} className={testing ? "animate-spin" : undefined} />
              {testing ? t("Menguji koneksi...", "Testing connection...") : t("Uji & Sambungkan", "Test & Connect")}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

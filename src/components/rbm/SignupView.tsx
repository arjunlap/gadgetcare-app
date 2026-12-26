import { useState } from "react";
import { useLang } from "../../lib/i18n";
import { registerStore } from "../../lib/api";
import { getServerUrl } from "../../lib/config";
import { GCMark } from "./GCMark";

/** Halaman daftar — replika gaya auth web asli (t-auth-shell),
 *  akun OWNER dibuat di server web GadgetCare (full online).
 *  Field mengikuti API server web: username, email, password. */
export default function SignupView({
  onRegistered,
  goLogin,
}: {
  onRegistered: (user: { id: string; email: string; name: string; role: string }) => void;
  goLogin: () => void;
}) {
  const { t } = useLang();
  const [username, setUsername] = useState("");
  const [storeName, setStoreName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const serverHost = (() => {
    try {
      return new URL(getServerUrl()).host;
    } catch {
      return getServerUrl();
    }
  })();

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    const uname = username.trim();
    if (!/^[a-zA-Z0-9._-]{3,}$/.test(uname)) {
      setError(
        t(
          "Username minimal 3 karakter (huruf, angka, titik, garis).",
          "Username must be at least 3 characters (letters, numbers, dot, dash).",
        ),
      );
      return;
    }
    if (password.length < 4) {
      setError(t("Kata sandi minimal 4 karakter.", "Password must be at least 4 characters."));
      return;
    }
    if (password !== confirm) {
      setError(t("Konfirmasi kata sandi tidak cocok.", "Password confirmation does not match."));
      return;
    }
    setLoading(true);
    try {
      const user = await registerStore({ username: uname, storeName: storeName.trim(), email, password });
      onRegistered(user);
    } catch (err) {
      setError(err instanceof Error ? err.message : t("Gagal mendaftar.", "Registration failed."));
    } finally {
      setLoading(false);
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
            <h1 className="mb-1 text-center text-[20px] font-bold">{t("Daftar Akun Baru", "Create new account")}</h1>
            <p className="mb-1 text-center text-[12px]" style={{ color: "var(--rbm-muted)" }}>
              {t("Server", "Server")}: <span className="font-medium">{serverHost}</span>
            </p>
            <p className="mb-6 text-center text-[13px]" style={{ color: "var(--rbm-muted)" }}>
              {t(
                "Akun OWNER dibuat di server web GadgetCare — data bengkel Anda langsung tersinkron dengan web di semua perangkat.",
                "The OWNER account is created on the GadgetCare web server — your shop data syncs with the web instantly.",
              )}
            </p>

            <label className="t-label" htmlFor="reg-username">
              {t("Username Toko", "Store username")}
              <span className="t-req">*</span>
            </label>
            <input
              id="reg-username"
              className="t-input mb-3"
              type="text"
              placeholder={t("Contoh: bengkeljaya", "e.g. jayarepair")}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
            />

            <label className="t-label" htmlFor="reg-store">
              {t("Nama Toko / Pemilik", "Store / Owner name")}
            </label>
            <input
              id="reg-store"
              className="t-input mb-3"
              type="text"
              placeholder={t("Contoh: Bengkel Jaya", "e.g. Jaya Repair")}
              value={storeName}
              onChange={(e) => setStoreName(e.target.value)}
            />

            <label className="t-label" htmlFor="reg-email">
              {t("Alamat Email", "Email address")}
              <span className="t-req">*</span>
            </label>
            <input
              id="reg-email"
              className="t-input mb-3"
              type="email"
              placeholder="nama@toko.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />

            <label className="t-label" htmlFor="reg-pass">
              {t("Kata Sandi", "Password")}
              <span className="t-req">*</span>
            </label>
            <input
              id="reg-pass"
              className="t-input mb-3"
              type="password"
              placeholder={t("Minimal 4 karakter", "At least 4 characters")}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />

            <label className="t-label" htmlFor="reg-pass2">
              {t("Ulangi Kata Sandi", "Repeat password")}
              <span className="t-req">*</span>
            </label>
            <input
              id="reg-pass2"
              className="t-input mb-4"
              type="password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              required
            />

            {error ? (
              <div
                className="mb-4 rounded px-3 py-2 text-[13.5px]"
                style={{ background: "rgba(214,57,57,.12)", color: "var(--c-neg)", border: "1px solid rgba(214,57,57,.35)" }}
              >
                {error}
              </div>
            ) : null}

            <button type="submit" className="t-btn t-btn-blue mb-3 w-full" disabled={loading}>
              {loading ? t("Memproses...", "Creating...") : t("Buat Akun", "Create account")}
            </button>

            <button type="button" className="t-btn t-btn-outline w-full" style={{ justifyContent: "center" }} onClick={goLogin}>
              {t("Sudah punya akun? Masuk", "Already have an account? Sign in")}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

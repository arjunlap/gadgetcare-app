import { useState } from "react";
import { Copy, Eye, EyeOff, LockKeyhole } from "lucide-react";
import { useLang } from "../../lib/i18n";
import { login } from "../../lib/api";
import { getServerUrl } from "../../lib/config";
import { AuthIllustration } from "./AuthIllustration";
import { GCMark } from "./GCMark";

const ROLES = ["OWNER", "CASHIER", "TECHNICIAN", "WAREHOUSE"] as const;

const WEB_SIGNUP_URL = "https://gadgetcare.vercel.app/signup";

/**
 * Halaman login — replika web asli (login-view.tsx), autentikasi ke
 * server web GadgetCare (full online). Akun & data sama dengan web.
 *
 * v0.1.6: pendaftaran DIKUNCI di aplikasi (koneksi online memakai token
 * sesi server). Pembuatan akun OWNER hanya lewat web GadgetCare.
 */
export default function LoginView({
  onLogin,
}: {
  onLogin: (user: { id: string; email: string; name: string; role: string }) => void;
}) {
  const { t } = useLang();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [role, setRole] = useState("OWNER");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);

  const serverHost = (() => {
    try {
      return new URL(getServerUrl()).host;
    } catch {
      return getServerUrl();
    }
  })();

  async function copySignupUrl() {
    try {
      await navigator.clipboard.writeText(WEB_SIGNUP_URL);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  /** Kotak "pendaftaran dikunci" — dipakai di panel kiri & area mobile. */
  const registerLockedBox = (compact?: boolean) => (
    <div
      className={`rounded px-3 ${compact ? "py-2.5" : "py-3"}`}
      style={{ background: "rgba(245,159,0,.10)", border: "1px solid rgba(245,159,0,.35)" }}
    >
      <div className="flex items-start gap-2">
        <LockKeyhole size={15} className="mt-0.5 shrink-0" style={{ color: "#e8590c" }} />
        <div className="min-w-0">
          <p className="text-[12.5px] font-semibold" style={{ color: "#e8590c" }}>
            {t("Pendaftaran dikunci", "Registration is locked")}
          </p>
          <p className="mt-0.5 text-[11.5px] leading-snug" style={{ color: "var(--rbm-muted)" }}>
            {t(
              "Mode online memakai token sesi server — akun OWNER hanya dibuat lewat web GadgetCare, lalu masuk di sini.",
              "Online mode uses a server session token — OWNER accounts are created on the GadgetCare web, then sign in here.",
            )}
          </p>
          <button
            type="button"
            onClick={copySignupUrl}
            className="t-btn !mt-2 !h-7 !px-2 !text-[11.5px] t-btn-outline"
            style={{ justifyContent: "center" }}
            title={WEB_SIGNUP_URL}
          >
            <Copy size={12} />
            <span className="truncate">
              {copied
                ? t("Tersalin!", "Copied!")
                : t("Salin alamat pendaftaran", "Copy sign-up address")}
            </span>
          </button>
          <p className="mt-1 truncate text-[11px]" style={{ color: "var(--rbm-muted)" }}>
            {WEB_SIGNUP_URL}
          </p>
        </div>
      </div>
    </div>
  );

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const user = await login(email, password);
      if (user.role !== role) {
        setError(t(`Akun ini terdaftar sebagai ${user.role}.`, `This account is registered as ${user.role}.`));
        return;
      }
      onLogin(user);
    } catch (err) {
      setError(err instanceof Error ? err.message : t("Gagal masuk.", "Sign-in failed."));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="t-login-shell relative">
      <span className="t-mobile-only gc-login-brand absolute left-4 top-4 z-10">
        <span className="flex h-8 items-center gap-2">
          <GCMark size={32} />
          <span className="text-[15px] font-extrabold" style={{ color: "var(--rbm-text)" }}>
            GadgetCare
          </span>
        </span>
      </span>
      <div className="w-full max-w-[1290px]">
        <div className="t-login-panel t-formonly">
          <div className="t-login-left">
            <AuthIllustration />
            <p className="t-login-title">{t("Selamat datang kembali di GadgetCare", "Welcome back to GadgetCare")}</p>
            <p className="t-login-desc">
              {t(
                "Satu akun untuk Owner, Kasir, dan Teknisi — gunakan akun web GadgetCare Anda; antrean servis, kas, dan laporan bengkel selalu sinkron dengan web di semua perangkat.",
                "One account for Owner, Cashier, and Technician — use your GadgetCare web account; your shop's service queue, cash, and reports stay in sync with the web on every device.",
              )}
            </p>
            {registerLockedBox()}
          </div>

          <div className="p-4">
            <div className="t-login-inner">
              <form onSubmit={submit} className="w-full px-6 py-8 sm:px-8">
                <h2 className="mb-1 text-center text-[20px] font-bold">{t("Masuk ke akun Anda", "Login to your account")}</h2>
                <p className="mb-4 text-center text-[12px]" style={{ color: "var(--rbm-muted)" }}>
                  {t("Server", "Server")}: <span className="font-medium">{serverHost}</span>
                </p>

                <label className="t-label" htmlFor="login-email">
                  {t("Alamat Email", "Email address")}
                </label>
                <input
                  id="login-email"
                  className="t-input mb-3"
                  type="email"
                  placeholder={t("Masukkan email", "Enter email")}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoComplete="email"
                />

                <label className="t-label" htmlFor="login-password">
                  {t("Kata Sandi", "Password")}
                </label>
                <div className="relative mb-3">
                  <input
                    id="login-password"
                    className="t-input pr-10"
                    type={showPassword ? "text" : "password"}
                    placeholder={t("Kata Sandi", "Password")}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete="current-password"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1.5"
                    style={{ color: "var(--rbm-muted)" }}
                    aria-label={showPassword ? t("Sembunyikan kata sandi", "Hide password") : t("Tampilkan kata sandi", "Show password")}
                  >
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>

                <label className="t-label" htmlFor="login-role">
                  {t("Peran", "Role")}
                </label>
                <select id="login-role" className="t-select mb-4" value={role} onChange={(e) => setRole(e.target.value)}>
                  {ROLES.map((r) => (
                    <option key={r} value={r}>
                      {r === "OWNER" ? "Owner" : r === "CASHIER" ? t("Kasir", "Cashier") : r === "TECHNICIAN" ? t("Teknisi", "Technician") : "Warehouse"}
                    </option>
                  ))}
                </select>

                {error ? (
                  <div
                    className="mb-4 rounded px-3 py-2 text-[13.5px]"
                    style={{ background: "rgba(214,57,57,.12)", color: "var(--c-neg)", border: "1px solid rgba(214,57,57,.35)" }}
                  >
                    {error}
                  </div>
                ) : null}

                <button type="submit" className="t-btn t-btn-blue mb-4 w-full" disabled={loading}>
                  {loading ? t("Memproses...", "Signing in...") : t("Masuk", "Sign in")}
                </button>

                <div className="t-divider-or mb-4">{t("atau", "or")}</div>

                <div className="t-mobile-only mb-3">{registerLockedBox(true)}</div>

                <button
                  type="button"
                  className="t-btn t-btn-outline w-full"
                  style={{ justifyContent: "center" }}
                  onClick={() =>
                    setError(
                      t(
                        "Lupa kata sandi? Gunakan menu lupa kata sandi di web GadgetCare, atau hubungi admin toko Anda.",
                        "Forgot password? Use the forgot-password option on the GadgetCare web app, or contact your store admin.",
                      ),
                    )
                  }
                >
                  {t("Lupa kata sandi?", "Forgot password?")}
                </button>
              </form>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

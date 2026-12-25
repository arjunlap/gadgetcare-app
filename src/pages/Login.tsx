import { useState, type FormEvent } from "react";
import { login, type SessionUser } from "../lib/api";
import { Field, PrimaryButton } from "../components/ui";

export default function Login(props: {
  onLoggedIn: (user: SessionUser) => void;
  goRegister: () => void;
  goSettings: () => void;
  initialEmail?: string;
}) {
  const [email, setEmail] = useState(props.initialEmail ?? "");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const { user } = await login(email, password);
      props.onLoggedIn(user);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login gagal. Coba lagi.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-full flex-col items-center justify-center px-6 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-accent2 to-accent text-2xl font-black text-slate-900">
            G
          </div>
          <h1 className="text-2xl font-bold text-white">Masuk GadgetCare</h1>
          <p className="mt-1 text-sm text-slate-400">Akun OWNER toko kamu</p>
        </div>

        <form
          onSubmit={submit}
          className="space-y-4 rounded-2xl border border-line bg-panel p-6 shadow-xl"
        >
          <Field
            label="Email"
            type="email"
            value={email}
            onChange={setEmail}
            placeholder="nama@toko.com"
            required
          />
          <Field
            label="Password"
            type="password"
            value={password}
            onChange={setPassword}
            placeholder=".........."
            required
          />

          {error ? (
            <p className="rounded-lg border border-bad/40 bg-bad/10 px-3 py-2 text-xs text-bad">
              {error}
            </p>
          ) : null}

          <PrimaryButton type="submit" disabled={busy}>
            {busy ? "Memproses..." : "Masuk"}
          </PrimaryButton>

          <div className="flex items-center justify-between pt-1 text-xs">
            <button
              type="button"
              onClick={props.goSettings}
              className="text-slate-400 transition hover:text-accent"
            >
              Server / Settings
            </button>
            <button
              type="button"
              onClick={props.goRegister}
              className="font-medium text-accent transition hover:underline"
            >
              Daftar toko baru
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

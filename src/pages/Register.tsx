import { useState, type FormEvent } from "react";
import { register } from "../lib/api";
import { Field, PrimaryButton } from "../components/ui";
import { formatDate } from "../lib/format";

type Done = { storeUrl: string; trial: boolean; expiry: string };

export default function Register(props: {
  onDone: (email: string) => void;
  goLogin: () => void;
  goSettings: () => void;
}) {
  const [form, setForm] = useState({
    username: "",
    email: "",
    password: "",
    confirmPassword: "",
    storeName: "",
    storeAddress: "",
    phoneCode: "+62",
    phone: "",
    token: "",
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<Done | null>(null);

  function set(key: keyof typeof form) {
    return (v: string) => setForm((f) => ({ ...f, [key]: v }));
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await register({ ...form });
      setDone({ storeUrl: res.storeUrl, trial: res.trial, expiry: res.expiry });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Pendaftaran gagal. Coba lagi.");
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <div className="flex min-h-full items-center justify-center px-6 py-10">
        <div className="w-full max-w-sm rounded-2xl border border-line bg-panel p-6 text-center shadow-xl">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-good/15 text-2xl text-good">
            OK
          </div>
          <h2 className="text-lg font-bold text-white">Toko berhasil terdaftar</h2>
          <p className="mt-2 text-sm text-slate-300">
            URL toko: <span className="font-mono text-accent">{done.storeUrl}</span>
          </p>
          <p className="mt-1 text-xs text-slate-400">
            {done.trial ? "FREE trial 21 hari" : "Paket PRO"} - berlaku s.d.{" "}
            {formatDate(done.expiry)}
          </p>
          <p className="mt-3 rounded-lg border border-warn/30 bg-warn/10 px-3 py-2 text-left text-xs text-warn">
            Sesi login belum dibuat otomatis oleh server. Silakan masuk dengan email dan
            password yang baru saja kamu daftarkan.
          </p>
          <div className="mt-4">
            <PrimaryButton onClick={() => props.onDone(form.email)}>
              Lanjut ke halaman masuk
            </PrimaryButton>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-full flex-col items-center justify-center px-6 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-6 text-center">
          <h1 className="text-2xl font-bold text-white">Daftar Toko Baru</h1>
          <p className="mt-1 text-sm text-slate-400">
            Tanpa token = FREE trial 21 hari. Punya token reseller? Isi di bawah.
          </p>
        </div>

        <form
          onSubmit={submit}
          className="space-y-4 rounded-2xl border border-line bg-panel p-6 shadow-xl"
        >
          <Field
            label="Nama kamu"
            value={form.username}
            onChange={set("username")}
            placeholder="Budi"
            required
          />
          <Field
            label="Email"
            type="email"
            value={form.email}
            onChange={set("email")}
            placeholder="nama@toko.com"
            required
          />
          <Field
            label="Password"
            type="password"
            value={form.password}
            onChange={set("password")}
            placeholder="Minimal 6 karakter"
            required
          />
          <Field
            label="Ulangi password"
            type="password"
            value={form.confirmPassword}
            onChange={set("confirmPassword")}
            required
          />
          <Field
            label="Nama toko"
            value={form.storeName}
            onChange={set("storeName")}
            placeholder="GadgetCare"
            hint="Huruf/angka tanpa spasi. Jadi URL toko: /store/<nama>"
            required
          />
          <Field
            label="Alamat toko (opsional)"
            value={form.storeAddress}
            onChange={set("storeAddress")}
            placeholder="Jl. Mawar No. 12, Bandung"
          />
          <div className="flex gap-2">
            <div className="w-24">
              <Field label="Kode" value={form.phoneCode} onChange={set("phoneCode")} />
            </div>
            <div className="flex-1">
              <Field
                label="No. HP (opsional)"
                value={form.phone}
                onChange={set("phone")}
                placeholder="8123456789"
              />
            </div>
          </div>
          <Field
            label="Token aktivasi (opsional)"
            value={form.token}
            onChange={set("token")}
            placeholder="ABCDEF"
            hint="Kosongkan untuk FREE trial"
          />

          {error ? (
            <p className="rounded-lg border border-bad/40 bg-bad/10 px-3 py-2 text-xs text-bad">
              {error}
            </p>
          ) : null}

          <PrimaryButton type="submit" disabled={busy}>
            {busy ? "Mendaftarkan..." : "Daftar Sekarang"}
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
              onClick={props.goLogin}
              className="font-medium text-accent transition hover:underline"
            >
              Sudah punya akun? Masuk
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

import { useState } from "react";
import { clearServerUrl, normalizeServerUrl, setServerUrl } from "../lib/config";
import { PrimaryButton } from "../components/ui";

type TestState =
  | { state: "idle" }
  | { state: "busy" }
  | { state: "ok"; msg: string }
  | { state: "fail"; msg: string };

export default function Settings(props: {
  mode: "setup" | "settings";
  currentUrl: string;
  onSave: (url: string) => void;
  onReset?: () => void;
  goBack?: () => void;
}) {
  const [url, setUrl] = useState(props.currentUrl);
  const [test, setTest] = useState<TestState>({ state: "idle" });

  async function runTest() {
    const target = normalizeServerUrl(url);
    if (!target) {
      setTest({ state: "fail", msg: "Alamat masih kosong." });
      return;
    }
    setTest({ state: "busy" });
    try {
      // /api/auth/me returns 401 without a session - any structured response
      // proves the server is a reachable GadgetCare instance.
      const res = await fetch(`${target}/api/auth/me`, { credentials: "include" });
      if (res.ok || res.status === 401) {
        setTest({ state: "ok", msg: `Server merespons (HTTP ${res.status}). Siap dipakai.` });
      } else {
        setTest({
          state: "fail",
          msg: `Server merespons HTTP ${res.status} - sepertinya bukan API GadgetCare.`,
        });
      }
    } catch {
      setTest({ state: "fail", msg: `Tidak bisa menghubungi ${target}.` });
    }
  }

  function save() {
    const normalized = normalizeServerUrl(url);
    if (!normalized) return;
    setServerUrl(normalized);
    props.onSave(normalized);
  }

  return (
    <div className="flex min-h-full flex-col items-center justify-center px-6 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-accent2 to-accent text-2xl font-black text-slate-900">
            G
          </div>
          <h1 className="text-2xl font-bold text-white">
            {props.mode === "setup" ? "Selamat datang" : "Server GadgetCare"}
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            {props.mode === "setup"
              ? "Isi alamat server GadgetCare kamu (contoh: https://gadgetcare.vercel.app)."
              : "Ubah alamat server aplikasi web GadgetCare kamu."}
          </p>
        </div>

        <div className="space-y-4 rounded-2xl border border-line bg-panel p-6 shadow-xl">
          <label className="block">
            <span className="mb-1.5 block text-xs font-medium uppercase tracking-wide text-slate-400">
              Alamat server
            </span>
            <input
              type="url"
              value={url}
              placeholder="https://gadgetcare.vercel.app"
              onChange={(e) => setUrl(e.target.value)}
              className="w-full rounded-lg border border-line bg-panel2 px-3 py-2.5 text-sm text-slate-100 outline-none transition placeholder:text-slate-500 focus:border-accent focus:ring-1 focus:ring-accent/40"
            />
          </label>

          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={() => void runTest()}
              disabled={test.state === "busy"}
              className="rounded-lg border border-line bg-panel2 px-3 py-2.5 text-sm font-medium text-slate-200 transition hover:border-accent hover:text-accent disabled:opacity-50"
            >
              {test.state === "busy" ? "Menguji..." : "Tes koneksi"}
            </button>
            <PrimaryButton onClick={save} disabled={!normalizeServerUrl(url)}>
              Simpan &amp; Lanjut
            </PrimaryButton>
          </div>

          {test.state === "ok" ? (
            <p className="rounded-lg border border-good/40 bg-good/10 px-3 py-2 text-xs text-good">
              {test.msg}
            </p>
          ) : null}
          {test.state === "fail" ? (
            <p className="rounded-lg border border-bad/40 bg-bad/10 px-3 py-2 text-xs text-bad">
              {test.msg}
            </p>
          ) : null}

          <p className="text-xs leading-relaxed text-slate-500">
            Server ini harus sudah dideploy dari repo <span className="font-mono">gadgetcare</span>{" "}
            (Next.js) beserta patch CORS untuk Tauri. Lihat README repo{" "}
            <span className="font-mono">gadgetcare-app</span> untuk detail.
          </p>

          {props.mode === "settings" ? (
            <div className="flex items-center justify-between border-t border-line pt-3 text-xs">
              <button
                onClick={() => {
                  clearServerUrl();
                  props.onReset?.();
                }}
                className="text-slate-400 transition hover:text-bad"
              >
                Reset server
              </button>
              <button
                onClick={() => props.goBack?.()}
                className="font-medium text-accent transition hover:underline"
              >
                Kembali
              </button>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

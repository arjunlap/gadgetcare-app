import { useCallback, useEffect, useState } from "react";
import { dashboard, type DashboardData, type SessionUser } from "../lib/api";
import { formatIDR, formatMonth } from "../lib/format";

function StatCard(props: { title: string; value: string; tone?: "good" | "bad" | "plain" }) {
  const tone = props.tone ?? "plain";
  const color = tone === "good" ? "text-good" : tone === "bad" ? "text-bad" : "text-slate-100";
  return (
    <div className="rounded-xl border border-line bg-panel p-3">
      <p className="text-[11px] uppercase tracking-wide text-slate-400">{props.title}</p>
      <p className={`mt-1 text-sm font-semibold ${color}`}>{props.value}</p>
    </div>
  );
}

export default function Dashboard(props: {
  user: SessionUser;
  serverUrl: string;
  onLogout: () => void;
  onOpenWeb: (path: string, title: string) => void;
  goSettings: () => void;
}) {
  const [offset, setOffset] = useState(0);
  const [data, setData] = useState<DashboardData | null>(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      setData(await dashboard(offset));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memuat dashboard.");
    } finally {
      setBusy(false);
    }
  }, [offset]);

  useEffect(() => {
    void load();
  }, [load]);

  const rows = data?.rows ?? [];
  const moneyRows = rows.filter((r) => r.laba !== null);
  const costRows = rows.filter((r) => r.pengeluaran !== null);
  const lowItems = data?.lowStock.items.slice(0, 8) ?? [];
  const recent = data?.noteService.slice(0, 8) ?? [];

  return (
    <div className="min-h-full pb-10">
      <header className="sticky top-0 z-10 border-b border-line bg-base/95 px-4 py-3 backdrop-blur">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-accent2 to-accent text-lg font-black text-slate-900">
            G
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-white">{props.user.name}</p>
            <p className="truncate text-xs text-slate-400">{props.user.email}</p>
          </div>
          <div className="ml-auto flex shrink-0 items-center gap-2">
            <button
              onClick={props.goSettings}
              className="rounded-lg border border-line bg-panel px-2.5 py-1.5 text-xs text-slate-300 transition hover:border-accent hover:text-accent"
            >
              Settings
            </button>
            <button
              onClick={props.onLogout}
              className="rounded-lg border border-line bg-panel px-2.5 py-1.5 text-xs text-slate-300 transition hover:border-bad hover:text-bad"
            >
              Keluar
            </button>
          </div>
        </div>
      </header>

      <div className="px-4 pt-4">
        <div className="flex items-center justify-between rounded-xl border border-line bg-panel px-3 py-2">
          <button
            onClick={() => setOffset((o) => o - 1)}
            className="rounded-lg px-3 py-1.5 text-lg leading-none text-slate-300 transition hover:bg-panel2 hover:text-accent"
          >
            &#8249;
          </button>
          <p className="text-sm font-semibold text-slate-200">
            {data ? formatMonth(data.monthISO) : "..."}
          </p>
          <button
            onClick={() => setOffset((o) => o + 1)}
            disabled={offset >= 0}
            className="rounded-lg px-3 py-1.5 text-lg leading-none text-slate-300 transition hover:bg-panel2 hover:text-accent disabled:opacity-30"
          >
            &#8250;
          </button>
        </div>

        <div className="mt-3 rounded-2xl border border-accent/30 bg-gradient-to-br from-panel to-panel2 p-4">
          <p className="text-xs uppercase tracking-wide text-slate-400">Laba bersih bulan ini</p>
          {busy && !data ? (
            <div className="mt-2 h-9 w-44 animate-pulse rounded bg-panel2" />
          ) : (
            <p className="mt-1 text-3xl font-black text-white">
              {data ? formatIDR(data.profit) : "-"}
            </p>
          )}
          <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
            <div className="rounded-lg bg-base/40 px-3 py-2">
              <p className="text-slate-400">Total laba</p>
              <p className="mt-0.5 font-semibold text-good">
                {data ? formatIDR(data.totalLaba) : "-"}
              </p>
            </div>
            <div className="rounded-lg bg-base/40 px-3 py-2">
              <p className="text-slate-400">Total pengeluaran</p>
              <p className="mt-0.5 font-semibold text-bad">
                {data ? formatIDR(data.totalPengeluaran) : "-"}
              </p>
            </div>
          </div>
        </div>

        {error ? (
          <div className="mt-3 rounded-xl border border-bad/40 bg-bad/10 p-3">
            <p className="text-xs text-bad">{error}</p>
            <button
              onClick={() => void load()}
              className="mt-2 rounded-lg border border-bad/40 px-3 py-1.5 text-xs font-semibold text-bad transition hover:bg-bad/10"
            >
              Coba lagi
            </button>
          </div>
        ) : null}

        <button
          onClick={() => props.onOpenWeb("/", "GadgetCare - Modul Web")}
          className="mt-4 w-full rounded-xl bg-gradient-to-r from-accent2 to-accent px-4 py-3 text-sm font-bold text-slate-900 transition hover:brightness-110"
        >
          Buka Modul Web (POS, Servis, Gudang, Laporan...)
        </button>
        <div className="mt-2 grid grid-cols-2 gap-2">
          <button
            onClick={() => props.onOpenWeb("/tutorial", "Tutorial")}
            className="rounded-xl border border-line bg-panel px-3 py-2 text-xs text-slate-300 transition hover:border-accent hover:text-accent"
          >
            Tutorial
          </button>
          <button
            onClick={() => props.onOpenWeb("/dokumentasi", "Dokumentasi")}
            className="rounded-xl border border-line bg-panel px-3 py-2 text-xs text-slate-300 transition hover:border-accent hover:text-accent"
          >
            Dokumentasi
          </button>
        </div>

        <p className="mb-2 mt-6 text-xs font-semibold uppercase tracking-wide text-slate-400">
          Laba per lini
        </p>
        <div className="grid grid-cols-2 gap-2">
          {moneyRows.map((r) => (
            <StatCard key={r.key} title={r.name} value={formatIDR(r.laba ?? 0)} tone="good" />
          ))}
          {!busy && moneyRows.length === 0 ? (
            <p className="col-span-2 text-xs text-slate-500">Tidak ada data.</p>
          ) : null}
        </div>

        <p className="mb-2 mt-4 text-xs font-semibold uppercase tracking-wide text-slate-400">
          Pengeluaran &amp; lain-lain
        </p>
        <div className="grid grid-cols-2 gap-2">
          {costRows.map((r) => (
            <StatCard key={r.key} title={r.name} value={formatIDR(r.pengeluaran ?? 0)} tone="bad" />
          ))}
        </div>

        {data ? (
          <>
            <p className="mb-2 mt-6 text-xs font-semibold uppercase tracking-wide text-slate-400">
              Aset &amp; stok
            </p>
            <div className="grid grid-cols-2 gap-2">
              <StatCard title="Stok Produk" value={formatIDR(data.asset.product)} />
              <StatCard title="Stok Sparepart" value={formatIDR(data.asset.sparepart)} />
              <StatCard title="Stok Perangkat" value={formatIDR(data.asset.perangkat)} />
              <StatCard title="Capex" value={formatIDR(data.asset.capex)} />
            </div>
          </>
        ) : null}

        {data && data.lowStock.count > 0 ? (
          <>
            <p className="mb-2 mt-6 text-xs font-semibold uppercase tracking-wide text-warn">
              Stok menipis ({data.lowStock.count})
            </p>
            <div className="rounded-xl border border-warn/30 bg-warn/5 p-3">
              <ul className="space-y-1.5">
                {lowItems.map((i) => {
                  const loc = [i.storage, i.storageSub].filter(Boolean).join(" > ");
                  return (
                    <li key={i.id} className="flex items-baseline gap-2 text-xs">
                      <span className="font-medium text-slate-200">{i.name}</span>
                      <span className="text-warn">
                        {i.stock}/{i.minStock} {i.unit}
                      </span>
                      {loc ? <span className="ml-auto truncate text-slate-500">{loc}</span> : null}
                    </li>
                  );
                })}
              </ul>
            </div>
          </>
        ) : null}

        {data && recent.length > 0 ? (
          <>
            <p className="mb-2 mt-6 text-xs font-semibold uppercase tracking-wide text-slate-400">
              Servis terbaru
            </p>
            <div className="rounded-xl border border-line bg-panel p-3">
              <ul className="space-y-1.5">
                {recent.map((n, idx) => (
                  <li key={`${n.invoice}-${idx}`} className="text-xs">
                    <span className="font-mono text-accent">{n.invoice}</span>
                    <span className="text-slate-200"> {n.customerName}</span>
                    {n.description ? (
                      <span className="text-slate-500"> - {n.description}</span>
                    ) : null}
                  </li>
                ))}
              </ul>
            </div>
          </>
        ) : null}

        <p className="mt-8 truncate text-center text-[11px] text-slate-600">
          Server: {props.serverUrl}
        </p>
      </div>
    </div>
  );
}

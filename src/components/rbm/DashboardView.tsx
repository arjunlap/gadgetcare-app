import { useCallback, useEffect, useMemo, useState } from "react";
import { ChevronDown, DollarSign, Smartphone, TriangleAlert, Wrench } from "lucide-react";
import { useLang } from "../../lib/i18n";
import { listItems, listKas, listServices, useStoreVersion, type ServiceStatus } from "../../lib/remote-store";
import { formatIDR, formatMonth } from "../../lib/format";

/**
 * Dashboard — replika dashboard-view web asli (kartu t-card, tabel ringkasan
 * keuangan, kartu status & aset, tabel Note Service) ditambah:
 * grafik laba 6 bulan, peringatan stok menipis, dan tagihan belum lunas.
 * Data lokal offline, tersinkron bila server tersedia.
 */
export default function DashboardView() {
  const { t, lang } = useLang();
  const [offset, setOffset] = useState(0);
  const [filterOpen, setFilterOpen] = useState(false);
  const [tick, setTick] = useState(0);

  const refresh = useCallback(() => setTick((v) => v + 1), []);

  const sv = useStoreVersion();

  useEffect(() => {
    refresh();
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, [refresh]);

  /* Data bulan terpilih (bulan ini / bulan lalu / dst.) */
  const month = useMemo(() => {
    const d = new Date();
    d.setMonth(d.getMonth() + offset);
    return new Date(d.getFullYear(), d.getMonth(), 1);
  }, [offset]);

  const inMonth = (iso: string, ref: Date) => {
    const d = new Date(iso);
    return d.getFullYear() === ref.getFullYear() && d.getMonth() === ref.getMonth();
  };

  const data = useMemo(() => {
    const kas = listKas().filter((k) => inMonth(k.createdAt, month));
    const masuk = kas.filter((k) => k.kind === "IN").reduce((s, k) => s + k.amount, 0);
    const keluar = kas.filter((k) => k.kind === "OUT").reduce((s, k) => s + k.amount, 0);

    const items = listItems();
    const sumType = (type: string) =>
      items.filter((i) => i.type === type).reduce((s, i) => s + i.price * i.stock, 0);
    const asset = {
      product: sumType("PRODUCT"),
      sparepart: sumType("SPAREPART"),
      perangkat: sumType("DEVICE"),
    };

    const services = listServices();
    const unpaid = services.filter((s) => !s.paid && s.cost > 0 && s.status !== "BATAL" && s.status !== "REFUND");
    const unpaidTotal = unpaid.reduce((s, x) => s + Math.max(0, x.cost - x.downPayment), 0);
    const lowStock = items.filter((i) => i.minStock > 0 && i.stock <= i.minStock);

    /* Laba 6 bulan terakhir (dari kas) */
    const months: { label: string; profit: number }[] = [];
    for (let m = 5; m >= 0; m--) {
      const ref = new Date();
      ref.setDate(1);
      ref.setMonth(ref.getMonth() - m);
      const ks = listKas().filter((k) => inMonth(k.createdAt, ref));
      const inT = ks.filter((k) => k.kind === "IN").reduce((s, k) => s + k.amount, 0);
      const outT = ks.filter((k) => k.kind === "OUT").reduce((s, k) => s + k.amount, 0);
      months.push({ profit: inT - outT, label: ref.toLocaleDateString(lang === "en" ? "en-US" : "id-ID", { month: "short" }) });
    }

    return { masuk, keluar, profit: masuk - keluar, services, asset, unpaid, unpaidTotal, lowStock, months };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [offset, tick, lang, sv]);

  const summary: Record<ServiceStatus, number> = useMemo(() => {
    const sum: Record<ServiceStatus, number> = {
      ANTRI: 0, PROSES: 0, SELESAI: 0, BATAL: 0, DIAMBIL: 0, REFUND: 0,
    };
    for (const s of data.services) sum[s.status] += 1;
    return sum;
  }, [data.services]);

  const notes = data.services.slice(0, 10);
  const maxProfit = Math.max(...data.months.map((m) => Math.abs(m.profit)), 1);

  return (
    <div>
      <div className="t-breadcrumb">
        <span style={{ color: "var(--rbm-muted)" }}>{t("Toko", "Shop")}</span>
        <span style={{ color: "var(--rbm-muted)" }}>/</span>
        <span>My shop</span>
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="relative">
          <button className="t-btn t-btn-amber" onClick={() => setFilterOpen((v) => !v)}>
            {t("Pilih Filter", "Select Filter")}
            <ChevronDown size={15} />
          </button>
          {filterOpen ? (
            <div
              className="t-card absolute left-0 top-[calc(100%+6px)] z-10 w-48 py-1"
              style={{ boxShadow: "0 8px 30px rgba(0,0,0,.3)" }}
            >
              {[0, -1, -2].map((o) => (
                <button
                  key={o}
                  className="t-menu-link"
                  onClick={() => {
                    setOffset(o);
                    setFilterOpen(false);
                  }}
                >
                  {o === 0 ? t("Bulan ini", "This Month") : o === -1 ? t("Bulan lalu", "Last Month") : t("2 bulan lalu", "2 Months Ago")}
                </button>
              ))}
            </div>
          ) : null}
        </div>
        <button className="t-btn t-btn-blue" onClick={() => setOffset(0)}>
          Default
        </button>
      </div>

      <div className="grid grid-cols-1 gap-4">
        {/* Ringkasan keuangan */}
        <div className="t-card p-4">
          <div className="t-card-title mb-3">
            {formatMonth(month.toISOString(), lang === "en" ? "en-US" : "id-ID")}
          </div>
          <div className="t-table-wrap">
            <table className="t-table t-list-table">
              <thead>
                <tr>
                  <th>{t("NAMA", "NAME")}</th>
                  <th style={{ textAlign: "right" }}>{t("JUMLAH", "AMOUNT")}</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>{t("Pendapatan", "Income")}</td>
                  <td className="t-num" style={{ textAlign: "right", color: "var(--c-pos)" }}>
                    {formatIDR(data.masuk)}
                  </td>
                </tr>
                <tr>
                  <td>{t("Pengeluaran", "Expense")}</td>
                  <td className="t-num" style={{ textAlign: "right", color: "var(--c-neg)" }}>
                    {formatIDR(data.keluar)}
                  </td>
                </tr>
                <tr>
                  <td>{t("Belum lunas", "Unpaid bills")}</td>
                  <td className="t-num" style={{ textAlign: "right", color: "#e8590c" }}>
                    {formatIDR(data.unpaidTotal)}
                    <span className="ml-1 text-[11px]" style={{ color: "var(--rbm-muted)" }}>
                      ({data.unpaid.length})
                    </span>
                  </td>
                </tr>
                <tr style={{ fontWeight: 700 }}>
                  <td>{t("PROFIT", "NET PROFIT")}</td>
                  <td className="t-num" style={{ textAlign: "right", color: "var(--c-pos)" }}>
                    {formatIDR(data.profit)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        {/* Grafik laba 6 bulan */}
        <div className="t-card p-4">
          <div className="t-card-title mb-3">{t("Laba 6 Bulan Terakhir", "Net Profit — Last 6 Months")}</div>
          <div className="flex h-28 items-end justify-between gap-2">
            {data.months.map((m, i) => {
              const h = Math.max(4, Math.round((Math.abs(m.profit) / maxProfit) * 100));
              const pos = m.profit >= 0;
              return (
                <div key={i} className="flex min-w-0 flex-1 flex-col items-center gap-1">
                  <span className="t-num text-[10px]" style={{ color: pos ? "var(--c-pos)" : "var(--c-neg)" }}>
                    {m.profit >= 0 ? "" : "-"}
                    {Math.abs(m.profit) >= 1_000_000 ? `${(m.profit / 1_000_000).toFixed(1)}jt` : Math.abs(m.profit)}
                  </span>
                  <div
                    className="w-full max-w-[28px] rounded-t"
                    style={{
                      height: `${h}%`,
                      background: pos ? "linear-gradient(180deg,#4d9eff,#206bc4)" : "linear-gradient(180deg,#e87373,#c92a2a)",
                      minHeight: 4,
                    }}
                  />
                  <span className="text-[10.5px]" style={{ color: "var(--rbm-muted)" }}>
                    {m.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Status servis + Aset */}
        <div className="grid grid-cols-1 gap-4">
          <div className="t-card p-4">
            <div className="t-card-title mb-3">{t("Status Servis", "Service Status")}</div>
            {(
              [
                { key: "ANTRI", bg: "#f59f00", fg: "#182433", label: t("Antri", "Queued") },
                { key: "PROSES", bg: "#206bc4", fg: "#fff", label: t("Proses", "In progress") },
                { key: "SELESAI", bg: "#2f9e44", fg: "#fff", label: t("Selesai", "Done") },
                { key: "DIAMBIL", bg: "#4299e1", fg: "#fff", label: t("Diambil", "Picked up") },
              ] as const
            ).map((row) => (
              <div key={row.key} className="flex items-center gap-3 py-2">
                <span className="flex h-9 w-9 items-center justify-center rounded-md" style={{ background: row.bg }}>
                  <Wrench size={18} color={row.fg} />
                </span>
                <div>
                  <div className="text-[13.5px]">{row.label}</div>
                  <div className="t-num text-[14px] font-semibold">{summary[row.key]}</div>
                </div>
              </div>
            ))}
          </div>

          <div className="t-card p-4">
            <div className="t-card-title mb-3">{t("Aset Toko", "Asset Store")}</div>
            {(
              [
                { label: t("Produk", "Product"), value: data.asset.product, bold: false },
                { label: t("Sparepart", "Sparepart"), value: data.asset.sparepart, bold: false },
                { label: t("Perangkat", "Device"), value: data.asset.perangkat, bold: false },
                {
                  label: t("TOTAL ASET", "TOTAL ASSET"),
                  value: data.asset.product + data.asset.sparepart + data.asset.perangkat,
                  bold: true,
                },
              ] as { label: string; value: number; bold: boolean }[]
            ).map((row) => (
              <div key={row.label} className="flex items-center gap-3 py-2">
                <span className="flex h-9 w-9 items-center justify-center rounded-md" style={{ background: "#f59f00" }}>
                  <DollarSign size={18} color="#182433" />
                </span>
                <div className="text-[13.5px]" style={row.bold ? { fontWeight: 700 } : undefined}>
                  {row.label}
                  <div className="t-num text-[14px] font-semibold">{formatIDR(row.value)}</div>
                </div>
              </div>
            ))}
          </div>

          {/* Stok menipis */}
          <div className="t-card p-4">
            <div className="t-card-title mb-3">{t("Stok Menipis", "Low Stock")}</div>
            {data.lowStock.length === 0 ? (
              <p className="text-[13px]" style={{ color: "var(--rbm-muted)" }}>
                {t("Semua stok aman.", "All stock levels are safe.")}
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-2">
                {data.lowStock.slice(0, 5).map((i) => (
                  <div key={i.id} className="flex items-center gap-3 text-[13.5px]">
                    <span className="flex h-9 w-9 items-center justify-center rounded-md" style={{ background: "rgba(245,159,0,.15)" }}>
                      <TriangleAlert size={17} color="#e8590c" />
                    </span>
                    <div className="min-w-0 flex-1 truncate">
                      {i.name}
                      <div className="text-[11px]" style={{ color: "var(--rbm-muted)" }}>
                        {t("sisa", "left")} {i.stock} {i.unit} · {t("min", "min")} {i.minStock}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Note Service */}
        <div className="t-card p-4">
          <div className="t-card-title mb-3">{t("Note Service", "Note Service")}</div>
          <div className="t-table-wrap">
            <table className="t-table t-list-table">
              <thead>
                <tr>
                  <th>{t("INVOICE", "INVOICE")}</th>
                  <th>{t("NAMA", "NAME")}</th>
                  <th>{t("CATATAN", "NOTE")}</th>
                </tr>
              </thead>
              <tbody>
                {notes.length === 0 ? (
                  <tr>
                    <td className="t-empty" colSpan={3}>
                      {t("Tidak ada data pada tabel", "No data available in table")}
                    </td>
                  </tr>
                ) : (
                  notes.map((n) => (
                    <tr key={n.id}>
                      <td>{n.invoice}</td>
                      <td>{n.customerName}</td>
                      <td>
                        <span className="t-ellipsis" title={`${n.device} — ${n.complaint}`}>
                          {n.complaint || n.device || "-"}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          {notes.length === 0 ? (
            <div className="flex items-center gap-2 pt-3 text-[13px]" style={{ color: "var(--rbm-muted)" }}>
              <Smartphone size={15} />
              {t("Belum ada antrean servis — buka menu Servis untuk membuat.", "No service queue yet — open Service to create one.")}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

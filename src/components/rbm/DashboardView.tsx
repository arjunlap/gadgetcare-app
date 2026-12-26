import { useCallback, useEffect, useMemo, useState } from "react";
import { ChevronDown, DollarSign, Smartphone, Wrench } from "lucide-react";
import { useLang } from "../../lib/i18n";
import { listItems, listKas, listServices, type ServiceStatus } from "../../lib/local-db";
import { formatIDR, formatMonth } from "../../lib/format";

/**
 * Dashboard — replika dashboard-view web asli (kartu t-card, tabel ringkasan
 * keuangan, kartu status & aset, tabel Note Service) dengan data lokal offline.
 */
export default function DashboardView() {
  const { t, lang } = useLang();
  const [offset, setOffset] = useState(0);
  const [filterOpen, setFilterOpen] = useState(false);
  const [tick, setTick] = useState(0);

  const refresh = useCallback(() => setTick((v) => v + 1), []);

  useEffect(() => {
    refresh();
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, [refresh]);

  /* Data bulan terpilih (bulan ini / bulan lalu) */
  const month = useMemo(() => {
    const d = new Date();
    d.setMonth(d.getMonth() + offset);
    return new Date(d.getFullYear(), d.getMonth(), 1);
  }, [offset]);

  const inMonth = (iso: string) => {
    const d = new Date(iso);
    return d.getFullYear() === month.getFullYear() && d.getMonth() === month.getMonth();
  };

  const data = useMemo(() => {
    const kas = listKas().filter((k) => inMonth(k.createdAt));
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

    return { masuk, keluar, profit: masuk - keluar, services: listServices(), asset };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [offset, tick]);

  const summary: Record<ServiceStatus, number> = useMemo(() => {
    const sum: Record<ServiceStatus, number> = {
      ANTRI: 0, PROSES: 0, SELESAI: 0, BATAL: 0, DIAMBIL: 0, REFUND: 0,
    };
    for (const s of data.services) sum[s.status] += 1;
    return sum;
  }, [data.services]);

  const notes = data.services.slice(0, 10);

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
              <button
                className="t-menu-link"
                onClick={() => {
                  setOffset(0);
                  setFilterOpen(false);
                }}
              >
                {t("Bulan ini", "This Month")}
              </button>
              <button
                className="t-menu-link"
                onClick={() => {
                  setOffset(-1);
                  setFilterOpen(false);
                }}
              >
                {t("Bulan lalu", "Last Month")}
              </button>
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

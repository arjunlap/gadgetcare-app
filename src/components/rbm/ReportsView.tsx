import { useCallback, useEffect, useMemo, useState } from "react";
import { ChevronDown, Copy } from "lucide-react";
import { useLang } from "../../lib/i18n";
import {
  listCustomers,
  listItems,
  listKas,
  listServices,
  useStoreVersion,
  type KasKind,
  type Service,
} from "../../lib/remote-store";
import { formatIDR, formatMonth } from "../../lib/format";

/**
 * LAPORAN (v0.1.7) — modul baru: rekap keuangan & operasional bulanan yang
 * dihitung dari data server web yang sudah termuat (servis + kas + barang +
 * pelanggan). Termasuk perbandingan bulan sebelumnya, rincian per teknisi,
 * per metode bayar, per kategori kas, top pelanggan, dan ekspor CSV
 * (disalin ke papan klip — siap tempel ke Excel/Google Sheets).
 */
export default function ReportsView() {
  const { t, lang } = useLang();
  const [offset, setOffset] = useState(0);
  const [filterOpen, setFilterOpen] = useState(false);
  const [copied, setCopied] = useState("");
  const [tick, setTick] = useState(0);

  const refresh = useCallback(() => setTick((v) => v + 1), []);

  const sv = useStoreVersion();
  useEffect(() => {
    refresh();
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, [refresh, sv]);

  const month = useMemo(() => {
    const d = new Date();
    d.setMonth(d.getMonth() + offset);
    return new Date(d.getFullYear(), d.getMonth(), 1);
  }, [offset]);

  const inMonth = (iso: string, ref: Date) => {
    const d = new Date(iso);
    return d.getFullYear() === ref.getFullYear() && d.getMonth() === ref.getMonth();
  };

  const billable = (s: Service) => s.status !== "BATAL" && s.status !== "REFUND" && !s.deleted;

  const rep = useMemo(() => {
    const kas = listKas().filter((k) => inMonth(k.createdAt, month));
    const masuk = kas.filter((k) => k.kind === "IN").reduce((s, k) => s + k.amount, 0);
    const keluar = kas.filter((k) => k.kind === "OUT").reduce((s, k) => s + k.amount, 0);

    /* bulan sebelumnya untuk perbandingan */
    const prev = new Date(month.getFullYear(), month.getMonth() - 1, 1);
    const kasPrev = listKas().filter((k) => inMonth(k.createdAt, prev));
    const masukPrev = kasPrev.filter((k) => k.kind === "IN").reduce((s, k) => s + k.amount, 0);
    const keluarPrev = kasPrev.filter((k) => k.kind === "OUT").reduce((s, k) => s + k.amount, 0);
    const profitPrev = masukPrev - keluarPrev;

    const services = listServices().filter((s) => inMonth(s.createdAt, month));
    const valid = services.filter(billable);
    const omzetServis = valid.reduce((s, x) => s + x.cost, 0);

    /* per teknisi */
    const tech = new Map<string, { count: number; omzet: number; done: number }>();
    for (const s of valid) {
      const key = s.technician || t("Tanpa teknisi", "No technician");
      const e = tech.get(key) ?? { count: 0, omzet: 0, done: 0 };
      e.count += 1;
      e.omzet += s.cost;
      if (s.status === "SELESAI" || s.status === "DIAMBIL") e.done += 1;
      tech.set(key, e);
    }

    /* per metode bayar (hanya yang sudah lunas) */
    const pay = new Map<string, number>();
    for (const s of valid.filter((x) => x.paid)) {
      pay.set(s.paymentMethod, (pay.get(s.paymentMethod) ?? 0) + s.cost);
    }

    /* per kategori kas */
    const cat = new Map<string, { kind: KasKind; total: number }>();
    for (const k of kas) {
      const c = k.category || "LAIN";
      const e = cat.get(c) ?? { kind: k.kind, total: 0 };
      e.total += k.amount;
      cat.set(c, e);
    }

    /* top pelanggan */
    const cust = new Map<string, { name: string; count: number; omzet: number }>();
    for (const s of valid) {
      const e = cust.get(s.customerId) ?? { name: s.customerName || "?", count: 0, omzet: 0 };
      e.count += 1;
      e.omzet += s.cost;
      cust.set(s.customerId, e);
    }
    const top = [...cust.values()].sort((a, b) => b.omzet - a.omzet).slice(0, 5);

    /* status */
    const status = { ANTRI: 0, PROSES: 0, SELESAI: 0, DIAMBIL: 0, BATAL: 0, REFUND: 0 } as Record<string, number>;
    for (const s of services) status[s.status] = (status[s.status] ?? 0) + 1;

    const delta = (now: number, before: number) =>
      before === 0 ? (now === 0 ? 0 : null) : Math.round(((now - before) / before) * 100);

    return {
      masuk,
      keluar,
      profit: masuk - keluar,
      masukDelta: delta(masuk, masukPrev),
      profitDelta: delta(masuk - keluar, profitPrev),
      services,
      valid,
      omzetServis,
      tech: [...tech.entries()].sort((a, b) => b[1].omzet - a[1].omzet),
      pay: [...pay.entries()].sort((a, b) => b[1] - a[1]),
      cat: [...cat.entries()].sort((a, b) => b[1].total - a[1].total),
      top,
      status,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [month, tick, lang, sv]);

  /* ============ ekspor CSV (ke papan klip) ============ */

  const csv = (rows: (string | number)[][]) =>
    rows
      .map((r) =>
        r
          .map((v) => {
            const s = String(v ?? "");
            return /[",;\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
          })
          .join(";"),
      )
      .join("\n");

  async function exportCsv(kind: "services" | "kas" | "customers" | "items") {
    let content = "";
    if (kind === "services") {
      content = csv([
        ["Invoice", "Tanggal", "Pelanggan", "HP", "Perangkat", "Kerusakan", "Biaya", "DP", "Lunas", "Metode", "Status", "Kasir", "Teknisi"],
        ...listServices().map((s) => [
          s.invoice, s.createdAt, s.customerName, s.phone, s.device, s.complaint,
          s.cost, s.downPayment, s.paid ? "YA" : "TIDAK", s.paymentMethod, s.status, s.cashier, s.technician,
        ]),
      ]);
    } else if (kind === "kas") {
      content = csv([
        ["Tanggal", "Jenis", "Kategori", "Jumlah", "Catatan", "Ref Servis"],
        ...listKas().map((k) => [k.createdAt, k.kind === "IN" ? "MASUK" : "KELUAR", k.category, k.amount, k.note, k.refService]),
      ]);
    } else if (kind === "customers") {
      content = csv([
        ["Nama", "HP", "Alamat", "Catatan", "Dicatat"],
        ...listCustomers().map((c) => [c.name, c.phone, c.address, c.note, c.createdAt]),
      ]);
    } else {
      content = csv([
        ["Jenis", "Nama", "SKU", "Satuan", "Lokasi", "Stok", "Stok Min", "Harga"],
        ...listItems().map((i) => [i.type, i.name, i.sku, i.unit, `${i.storage}${i.storageSub ? ` / ${i.storageSub}` : ""}`, i.stock, i.minStock, i.price]),
      ]);
    }
    try {
      await navigator.clipboard.writeText(content);
      setCopied(kind);
      window.setTimeout(() => setCopied(""), 2000);
    } catch {
      setCopied("");
    }
  }

  const deltaLabel = (d: number | null) => {
    if (d === null) return { text: t("baru", "new"), color: "var(--rbm-muted)" };
    if (d === 0) return { text: "0%", color: "var(--rbm-muted)" };
    return d > 0
      ? { text: `+${d}%`, color: "#2b8a3e" }
      : { text: `${d}%`, color: "#c92a2a" };
  };

  const offsetLabel = (o: number) => {
    const d = new Date();
    d.setMonth(d.getMonth() + o);
    return formatMonth(d.toISOString(), lang === "id" ? "id-ID" : "en-US");
  };

  const card = (label: string, value: string, delta?: number | null, accent?: string) => {
    const d = delta === undefined ? undefined : deltaLabel(delta);
    return (
      <div className="t-card p-3">
        <div className="text-[11.5px]" style={{ color: "var(--rbm-muted)" }}>{label}</div>
        <div className="t-num mt-0.5 text-[17px] font-bold" style={{ color: accent ?? "var(--rbm-text)" }}>{value}</div>
        {d ? (
          <div className="mt-0.5 text-[11px]" style={{ color: d.color }}>
            {t("vs bulan lalu", "vs last month")}: {d.text}
          </div>
        ) : null}
      </div>
    );
  };

  return (
    <div>
      <div className="page-title">{t("Laporan", "Reports")}</div>

      {/* Pemilih bulan */}
      <div className="relative mb-3">
        <button className="t-btn t-btn-outline w-full !justify-between" onClick={() => setFilterOpen((v) => !v)}>
          <span>{offsetLabel(offset)}</span>
          <ChevronDown size={15} />
        </button>
        {filterOpen ? (
          <div className="t-card absolute right-0 left-0 z-10 mt-1 max-h-56 overflow-y-auto p-1">
            {[0, 1, 2, 3, 4, 5, 6].map((o) => (
              <button
                key={o}
                className={`t-menu-link ${o === offset ? "active" : ""}`}
                onClick={() => {
                  setOffset(o);
                  setFilterOpen(false);
                }}
              >
                {offsetLabel(-o)}
              </button>
            ))}
          </div>
        ) : null}
      </div>

      {/* Ringkasan */}
      <div className="mb-3 grid grid-cols-2 gap-2">
        {card(t("Uang Masuk", "Cash in"), formatIDR(rep.masuk), rep.masukDelta, "#2b8a3e")}
        {card(t("Uang Keluar", "Cash out"), formatIDR(rep.keluar), undefined, "#c92a2a")}
        {card(t("Untung Bersih", "Net profit"), formatIDR(rep.profit), rep.profitDelta)}
        {card(t("Omzet Servis", "Service revenue"), formatIDR(rep.omzetServis), undefined, "var(--rbm-link)")}
      </div>
      <div className="t-card mb-3 flex items-center justify-between p-3">
        <span className="text-[12.5px]" style={{ color: "var(--rbm-muted)" }}>
          {t("Jumlah servis bulan ini", "Services this month")}
        </span>
        <span className="t-num text-[15px] font-bold">{rep.valid.length}</span>
      </div>

      {/* Rincian kas per kategori */}
      <div className="t-card mb-3 p-3">
        <div className="t-card-title mb-2">{t("Kas per Kategori", "Cash by category")}</div>
        {rep.cat.length === 0 ? (
          <div className="t-empty">{t("Tidak ada transaksi kas bulan ini", "No cash transactions this month")}</div>
        ) : (
          <div className="grid grid-cols-1 gap-1.5">
            {rep.cat.map(([name, e]) => (
              <div key={name} className="flex items-center justify-between gap-2">
                <span className="flex min-w-0 items-center gap-2 text-[13px]">
                  <span
                    className="inline-block h-2 w-2 shrink-0 rounded-full"
                    style={{ background: e.kind === "IN" ? "#2b8a3e" : "#c92a2a" }}
                  />
                  <span className="truncate">{name}</span>
                </span>
                <span className="t-num shrink-0 text-[13px] font-semibold" style={{ color: e.kind === "IN" ? "#2b8a3e" : "#c92a2a" }}>
                  {e.kind === "IN" ? "+" : "-"}
                  {formatIDR(e.total)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Per teknisi */}
      <div className="t-card mb-3 p-3">
        <div className="t-card-title mb-2">{t("Per Teknisi", "By technician")}</div>
        {rep.tech.length === 0 ? (
          <div className="t-empty">{t("Belum ada servis bulan ini", "No services this month")}</div>
        ) : (
          <div className="grid grid-cols-1 gap-1.5">
            {rep.tech.map(([name, e]) => (
              <div key={name} className="flex items-center justify-between gap-2">
                <span className="truncate text-[13px]">{name}</span>
                <span className="t-num shrink-0 text-[12.5px]" style={{ color: "var(--rbm-muted)" }}>
                  {e.count} · {formatIDR(e.omzet)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Per metode bayar */}
      <div className="t-card mb-3 p-3">
        <div className="t-card-title mb-2">{t("Metode Pembayaran (lunas)", "Payment methods (paid)")}</div>
        {rep.pay.length === 0 ? (
          <div className="t-empty">{t("Belum ada pembayaran lunas bulan ini", "No paid services this month")}</div>
        ) : (
          <div className="grid grid-cols-1 gap-1.5">
            {rep.pay.map(([m, total]) => (
              <div key={m} className="flex items-center justify-between gap-2">
                <span className="text-[13px]">{m}</span>
                <span className="t-num text-[12.5px] font-semibold">{formatIDR(total)}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Status antrean */}
      <div className="t-card mb-3 p-3">
        <div className="t-card-title mb-2">{t("Status Antrean", "Queue status")}</div>
        <div className="grid grid-cols-3 gap-2 text-center">
          {(["ANTRI", "PROSES", "SELESAI", "DIAMBIL", "BATAL", "REFUND"] as const).map((s) => (
            <div key={s} className="rounded p-2" style={{ background: "var(--rbm-bg-soft, rgba(127,127,127,.08))" }}>
              <div className="t-num text-[15px] font-bold">{rep.status[s] ?? 0}</div>
              <div className="text-[10.5px]" style={{ color: "var(--rbm-muted)" }}>{s}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Top pelanggan */}
      <div className="t-card mb-3 p-3">
        <div className="t-card-title mb-2">{t("Top 5 Pelanggan", "Top 5 customers")}</div>
        {rep.top.length === 0 ? (
          <div className="t-empty">{t("Belum ada servis bulan ini", "No services this month")}</div>
        ) : (
          <div className="grid grid-cols-1 gap-1.5">
            {rep.top.map((c, i) => (
              <div key={c.name + i} className="flex items-center justify-between gap-2">
                <span className="truncate text-[13px]">
                  <span className="mr-1.5 inline-block w-[18px] text-center text-[11px] font-bold" style={{ color: "var(--rbm-muted)" }}>
                    {i + 1}.
                  </span>
                  {c.name}
                </span>
                <span className="t-num shrink-0 text-[12.5px]" style={{ color: "var(--rbm-muted)" }}>
                  {c.count} · {formatIDR(c.omzet)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Ekspor CSV */}
      <div className="t-card p-3">
        <div className="t-card-title mb-1">{t("Ekspor CSV", "Export CSV")}</div>
        <p className="mb-2 text-[11.5px]" style={{ color: "var(--rbm-muted)" }}>
          {t(
            "Data seluruh periode disalin ke papan klip (pemisah ;). Tempel langsung ke Excel / Google Sheets.",
            "All-period data is copied to the clipboard (; separator). Paste directly into Excel / Google Sheets.",
          )}
        </p>
        <div className="grid grid-cols-2 gap-2">
          {(
            [
              ["services", t("Servis", "Services")],
              ["kas", t("Kas", "Cash")],
              ["customers", t("Pelanggan", "Customers")],
              ["items", t("Barang", "Items")],
            ] as const
          ).map(([kind, label]) => (
            <button key={kind} className="t-btn t-btn-outline !justify-center" onClick={() => void exportCsv(kind)}>
              <Copy size={13} />
              {copied === kind ? t("Tersalin!", "Copied!") : label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

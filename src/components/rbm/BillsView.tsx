import { useCallback, useEffect, useMemo, useState } from "react";
import { Banknote, Check, MessageCircle, Search } from "lucide-react";
import { useLang } from "../../lib/i18n";
import { listServices, markServicePaid, useStoreVersion, type PaymentMethod, type Service } from "../../lib/remote-store";
import { formatDate, formatIDR } from "../../lib/format";

/**
 * TAGIHAN (v0.1.7) — modul baru: semua servis yang belum lunas (tagihan
 * menunggu pembayaran) dari seluruh bulan, tagihan terlama di atas.
 * Aksi: ingatkan via WhatsApp (template pesan otomatis) dan tandai lunas
 * langsung dari daftar (CASH / TRANSFER / QRIS) — tulis ke server web
 * lewat data layer yang sama dengan modul lain.
 */
export default function BillsView() {
  const { t } = useLang();
  const [search, setSearch] = useState("");
  const [payFor, setPayFor] = useState<string | null>(null);
  const [tick, setTick] = useState(0);

  const refresh = useCallback(() => setTick((v) => v + 1), []);

  const sv = useStoreVersion();
  useEffect(() => {
    refresh();
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, [refresh, sv]);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const unpaid = listServices().filter(
      (s) => !s.paid && s.cost > 0 && s.status !== "BATAL" && s.status !== "REFUND" && !s.deleted,
    );
    const withDue = unpaid
      .map((s) => ({ s, due: Math.max(0, s.cost - s.downPayment) }))
      .sort((a, b) => a.s.createdAt.localeCompare(b.s.createdAt)); /* terlama dulu */
    if (!q) return withDue;
    return withDue.filter(({ s }) =>
      `${s.invoice} ${s.customerName} ${s.phone} ${s.device}`.toLowerCase().includes(q),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, tick, sv]);

  const total = rows.reduce((sum, r) => sum + r.due, 0);

  const waText = (r: { s: Service; due: number }) => {
    const msg = t(
      `Halo ${r.s.customerName}, tagihan servis ${r.s.invoice} (${r.s.device}) di GadgetCare masih tersisa ${formatIDR(r.due)}. Silakan hubungi kami untuk pembayaran. Terima kasih.`,
      `Hello ${r.s.customerName}, your GadgetCare service invoice ${r.s.invoice} (${r.s.device}) still has a remaining balance of ${formatIDR(r.due)}. Please contact us for payment. Thank you.`,
    );
    return `https://wa.me/${r.s.phone.replace(/[^\d]/g, "").replace(/^0/, "62")}?text=${encodeURIComponent(msg)}`;
  };

  const pay = (id: string, method: PaymentMethod) => {
    markServicePaid(id, method);
    setPayFor(null);
    refresh();
  };

  return (
    <div>
      <div className="page-title">{t("Tagihan", "Bills")}</div>

      {/* Pencarian */}
      <div className="relative mb-3">
        <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2" style={{ color: "var(--rbm-muted)" }} />
        <input
          className="t-input !pl-9"
          placeholder={t("Cari invoice/pelanggan/perangkat...", "Search invoice/customer/device...")}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {/* Total piutang */}
      <div className="t-card mb-3 flex items-center justify-between p-3">
        <div>
          <div className="text-[11.5px]" style={{ color: "var(--rbm-muted)" }}>
            {t("Total belum tertagih", "Total outstanding")}
          </div>
          <div className="t-num text-[18px] font-bold" style={{ color: "#c92a2a" }}>
            {formatIDR(total)}
          </div>
        </div>
        <div className="t-num text-[12.5px]" style={{ color: "var(--rbm-muted)" }}>
          {t(`${rows.length} tagihan`, `${rows.length} bills`)}
        </div>
      </div>

      {rows.length === 0 ? (
        <div className="t-card p-4">
          <div className="t-empty">
            {search
              ? t("Tidak ada tagihan yang cocok", "No matching bills")
              : t("Semua servis sudah lunas — hebat!", "All services are paid — great!")}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3">
          {rows.map(({ s, due }) => (
            <div key={s.id} className="t-card p-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="truncate text-[14px] font-semibold">{s.customerName || "?"}</div>
                  <div className="t-num text-[12px]" style={{ color: "var(--rbm-link)" }}>
                    {s.invoice} · {s.device}
                  </div>
                  <div className="text-[11.5px]" style={{ color: "var(--rbm-muted)" }}>
                    {t("Dibuat", "Created")} {formatDate(s.createdAt)} · {t("status", "status")} {s.status}
                  </div>
                </div>
                <div className="shrink-0 text-right">
                  <div className="text-[10.5px]" style={{ color: "var(--rbm-muted)" }}>{t("Sisa", "Remaining")}</div>
                  <div className="t-num text-[14px] font-bold" style={{ color: "#c92a2a" }}>
                    {formatIDR(due)}
                  </div>
                </div>
              </div>

              {s.complaint ? (
                <div className="mt-1 truncate text-[12px]" style={{ color: "var(--rbm-muted)" }}>
                  {s.complaint}
                </div>
              ) : null}

              <div className="mt-2 flex items-center gap-2">
                {s.phone ? (
                  <a
                    className="t-btn t-btn-outline flex-1 !justify-center"
                    style={{ color: "#25d366", borderColor: "#25d36655" }}
                    href={waText({ s, due })}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <MessageCircle size={14} />
                    {t("Ingatkan", "Remind")}
                  </a>
                ) : null}
                <button
                  className="t-btn t-btn-blue flex-1 !justify-center"
                  onClick={() => setPayFor(payFor === s.id ? null : s.id)}
                >
                  <Banknote size={14} />
                  {t("Lunasi", "Settle")}
                </button>
              </div>

              {payFor === s.id ? (
                <div className="mt-2 rounded p-2" style={{ background: "rgba(127,127,127,.08)" }}>
                  <div className="mb-1.5 text-[11.5px]" style={{ color: "var(--rbm-muted)" }}>
                    {t("Pilih metode pembayaran:", "Choose payment method:")}
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {(["CASH", "TRANSFER", "QRIS"] as const).map((m) => (
                      <button key={m} className="t-btn t-btn-yellow !justify-center" onClick={() => pay(s.id, m)}>
                        <Check size={13} />
                        {m}
                      </button>
                    ))}
                  </div>
                  <div className="mt-1.5 text-[11px]" style={{ color: "var(--rbm-muted)" }}>
                    {t(
                      "Dibayar dengan TEMPO tidak dapat ditandai di sini — ubah lewat modul Servis.",
                      "TEMPO payments cannot be marked here — change it in the Service module.",
                    )}
                  </div>
                </div>
              ) : null}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

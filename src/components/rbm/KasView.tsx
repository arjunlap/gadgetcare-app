import { useEffect, useState } from "react";
import { Wallet } from "lucide-react";
import { useLang } from "../../lib/i18n";
import { addKas, kasBalance, listKas } from "../../lib/local-db";
import { formatIDR, formatDate } from "../../lib/format";

/**
 * Kas — replika kas-view web asli: kartu ringkasan masuk/keluar/saldo,
 * tabel mutasi kas, dan modal tambah transaksi. Data lokal offline.
 */
export default function KasView() {
  const { t } = useLang();
  const [rows, setRows] = useState(listKas());
  const [balance, setBalance] = useState(kasBalance());
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({ kind: "IN" as "IN" | "OUT", amount: "", note: "" });
  const [formError, setFormError] = useState("");

  const load = () => {
    setRows(listKas());
    setBalance(kasBalance());
  };
  useEffect(load, []);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError("");
    const amount = Number(form.amount.replace(/[^\d]/g, "")) || 0;
    if (amount <= 0) {
      setFormError(t("Nominal harus lebih dari 0.", "Amount must be greater than 0."));
      return;
    }
    addKas(form.kind, amount, form.note);
    setForm({ kind: "IN", amount: "", note: "" });
    setModalOpen(false);
    load();
  };

  return (
    <div>
      <div className="page-title">{t("Kas", "Cash")}</div>

      {/* Ringkasan */}
      <div className="mb-4 grid grid-cols-3 gap-2">
        {(
          [
            { label: t("Masuk", "In"), value: balance.in, bg: "rgba(47,158,68,.15)", fg: "var(--c-pos)" },
            { label: t("Keluar", "Out"), value: balance.out, bg: "rgba(214,57,57,.12)", fg: "var(--c-neg)" },
            { label: t("Saldo", "Balance"), value: balance.balance, bg: "rgba(32,107,196,.12)", fg: "var(--rbm-link)" },
          ] as const
        ).map((c) => (
          <div key={c.label} className="t-card px-3 py-3">
            <p className="text-[11px] uppercase tracking-wide" style={{ color: "var(--rbm-muted)" }}>
              {c.label}
            </p>
            <p className="t-num mt-1 text-[13px] font-bold" style={{ color: c.fg }}>
              {formatIDR(c.value)}
            </p>
          </div>
        ))}
      </div>

      <div className="mb-4 flex items-center justify-between gap-2">
        <button className="t-btn t-btn-blue" onClick={() => setModalOpen(true)}>
          <Wallet size={15} />
          {t("Catat Kas", "Add Entry")}
        </button>
        <span className="text-[12.5px]" style={{ color: "var(--rbm-muted)" }}>
          {t(`${rows.length} transaksi`, `${rows.length} entries`)}
        </span>
      </div>

      <div className="t-card p-4">
        <div className="t-table-wrap">
          <table className="t-table t-list-table">
            <thead>
              <tr>
                <th>{t("TANGGAL", "DATE")}</th>
                <th>{t("KETERANGAN", "NOTE")}</th>
                <th style={{ textAlign: "right" }}>{t("MASUK", "IN")}</th>
                <th style={{ textAlign: "right" }}>{t("KELUAR", "OUT")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td className="t-empty" colSpan={4}>
                    {t("Tidak ada data pada tabel", "No data available in table")}
                  </td>
                </tr>
              ) : (
                rows.map((k) => (
                  <tr key={k.id}>
                    <td className="whitespace-nowrap text-[13px]">{formatDate(k.createdAt)}</td>
                    <td className="max-w-[160px] truncate" title={k.note}>
                      {k.note || "-"}
                    </td>
                    <td className="t-num" style={{ textAlign: "right", color: k.kind === "IN" ? "var(--c-pos)" : "var(--rbm-muted)" }}>
                      {k.kind === "IN" ? formatIDR(k.amount) : "-"}
                    </td>
                    <td className="t-num" style={{ textAlign: "right", color: k.kind === "OUT" ? "var(--c-neg)" : "var(--rbm-muted)" }}>
                      {k.kind === "OUT" ? formatIDR(k.amount) : "-"}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ===== Modal catat kas ===== */}
      {modalOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ background: "rgba(6,14,26,.55)" }}>
          <div className="t-card w-full max-w-sm">
            <form className="px-6 py-6" onSubmit={submit}>
              <h2 className="t-card-title mb-4">{t("Catat Kas", "Add Cash Entry")}</h2>

              <label className="t-label">{t("Jenis", "Type")}</label>
              <div className="rbm-btn-group mb-4">
                <button
                  type="button"
                  className={`rbm-btn ${form.kind === "IN" ? "rbm-teal" : "rbm-dots"}`}
                  onClick={() => setForm({ ...form, kind: "IN" })}
                >
                  {t("Masuk", "In")}
                </button>
                <button
                  type="button"
                  className={`rbm-btn ${form.kind === "OUT" ? "rbm-red" : "rbm-dots"}`}
                  onClick={() => setForm({ ...form, kind: "OUT" })}
                >
                  {t("Keluar", "Out")}
                </button>
              </div>

              <label className="t-label" htmlFor="kas-amount">
                {t("Nominal (Rp)", "Amount (Rp)")}
                <span className="t-req">*</span>
              </label>
              <input
                id="kas-amount"
                className="t-input mb-3 t-num"
                inputMode="numeric"
                placeholder="0"
                value={form.amount}
                onChange={(e) => setForm({ ...form, amount: e.target.value })}
                required
              />

              <label className="t-label" htmlFor="kas-note">
                {t("Keterangan", "Note")}
              </label>
              <input
                id="kas-note"
                className="t-input mb-4"
                placeholder={t("Contoh: Belum lunas supplier", "e.g. Supplier payment")}
                value={form.note}
                onChange={(e) => setForm({ ...form, note: e.target.value })}
              />

              {formError ? (
                <div
                  className="mb-4 rounded px-3 py-2 text-[13.5px]"
                  style={{ background: "rgba(214,57,57,.12)", color: "var(--c-neg)", border: "1px solid rgba(214,57,57,.35)" }}
                >
                  {formError}
                </div>
              ) : null}

              <div className="flex gap-2">
                <button type="button" className="t-btn t-btn-outline flex-1" onClick={() => setModalOpen(false)}>
                  {t("Batal", "Cancel")}
                </button>
                <button type="submit" className="t-btn t-btn-blue flex-1">
                  {t("Simpan", "Save")}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}

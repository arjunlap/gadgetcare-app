import { useEffect, useMemo, useState } from "react";
import { Pencil, Search, Trash2, Wallet } from "lucide-react";
import { useLang } from "../../lib/i18n";
import {
  addKas,
  deleteKas,
  KAS_CATEGORIES,
  listKas,
  updateKas,
  useStoreVersion,
  type KasEntry,
  type KasKind,
} from "../../lib/remote-store";
import { formatIDR, formatDate, formatMonth } from "../../lib/format";

const MONTH_OPTS = [
  { key: 0, id: "Bulan ini", en: "This month" },
  { key: -1, id: "Bulan lalu", en: "Last month" },
  { key: -2, id: "2 bulan lalu", en: "2 months ago" },
  { key: "all" as const, id: "Semua waktu", en: "All time" },
];

/**
 * Kas — mutasi kas fitur penuh: kartu ringkasan masuk/keluar/saldo,
 * filter bulan + jenis + pencarian, kategori transaksi, ubah & hapus
 * entri. Pemasukan servis otomatis diberi kategori SERVIS.
 */
export default function KasView() {
  const { t, lang } = useLang();
  const [rows, setRows] = useState<KasEntry[]>([]);
  const [month, setMonth] = useState<number | "all">(0);
  const [kind, setKind] = useState<KasKind | "ALL">("ALL");
  const [search, setSearch] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<KasEntry | null>(null);
  const [form, setForm] = useState({ kind: "IN" as KasKind, amount: "", note: "", category: "LAIN" });
  const [formError, setFormError] = useState("");

  const load = () => setRows(listKas({ kind, search }));
  const sv = useStoreVersion();
  useEffect(load, [kind, search, sv]);

  const inMonth = (iso: string) => {
    if (month === "all") return true;
    const d = new Date(iso);
    const ref = new Date();
    ref.setMonth(ref.getMonth() + month);
    return d.getFullYear() === ref.getFullYear() && d.getMonth() === ref.getMonth();
  };

  const scoped = useMemo(() => rows.filter((r) => inMonth(r.createdAt)), [rows, month]);

  const balance = useMemo(() => {
    const inT = scoped.filter((k) => k.kind === "IN").reduce((a, k) => a + k.amount, 0);
    const outT = scoped.filter((k) => k.kind === "OUT").reduce((a, k) => a + k.amount, 0);
    return { in: inT, out: outT, balance: inT - outT };
  }, [scoped]);

  const monthLabel =
    month === "all"
      ? t("Semua waktu", "All time")
      : formatMonth(
          (() => {
            const d = new Date();
            d.setMonth(d.getMonth() + (month as number));
            return d.toISOString();
          })(),
          lang === "en" ? "en-US" : "id-ID",
        );

  const openCreate = () => {
    setEditing(null);
    setForm({ kind: "IN", amount: "", note: "", category: "LAIN" });
    setFormError("");
    setModalOpen(true);
  };

  const openEdit = (k: KasEntry) => {
    setEditing(k);
    setForm({ kind: k.kind, amount: String(k.amount), note: k.note, category: k.category });
    setFormError("");
    setModalOpen(true);
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError("");
    const amount = Number(form.amount.replace(/[^\d]/g, "")) || 0;
    if (amount <= 0) {
      setFormError(t("Nominal harus lebih dari 0.", "Amount must be greater than 0."));
      return;
    }
    if (editing) updateKas(editing.id, { kind: form.kind, amount, note: form.note, category: form.category });
    else addKas(form.kind, amount, form.note, { category: form.category });
    setModalOpen(false);
    load();
  };

  return (
    <div>
      <div className="page-title">{t("Kas", "Cash")}</div>

      {/* Filter bulan + jenis */}
      <div className="mb-3 flex flex-wrap gap-2">
        {MONTH_OPTS.map((m) => (
          <button
            key={String(m.key)}
            className={`t-btn !h-8 !px-2.5 !text-[12.5px] ${month === m.key ? "t-btn-blue" : "t-btn-outline"}`}
            onClick={() => setMonth(m.key)}
          >
            {t(m.id, m.en)}
          </button>
        ))}
      </div>
      <div className="mb-3 flex flex-wrap gap-2">
        {(
          [
            { key: "ALL", id: "Semua", en: "All" },
            { key: "IN", id: "Masuk", en: "In" },
            { key: "OUT", id: "Keluar", en: "Out" },
          ] as const
        ).map((b) => (
          <button
            key={b.key}
            className={`t-btn !h-8 !px-2.5 !text-[12.5px] ${kind === b.key ? "t-btn-teal" : "t-btn-outline"}`}
            onClick={() => setKind(b.key)}
          >
            {t(b.id, b.en)}
          </button>
        ))}
      </div>

      {/* Pencarian */}
      <div className="relative mb-3">
        <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2" style={{ color: "var(--rbm-muted)" }} />
        <input
          className="t-input !pl-9"
          placeholder={t("Cari keterangan/kategori...", "Search note/category...")}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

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
        <button className="t-btn t-btn-blue" onClick={openCreate}>
          <Wallet size={15} />
          {t("Catat Kas", "Add Entry")}
        </button>
        <span className="text-[12.5px]" style={{ color: "var(--rbm-muted)" }}>
          {monthLabel} · {scoped.length} {t("transaksi", "entries")}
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
                <th />
              </tr>
            </thead>
            <tbody>
              {scoped.length === 0 ? (
                <tr>
                  <td className="t-empty" colSpan={5}>
                    {t("Tidak ada data pada tabel", "No data available in table")}
                  </td>
                </tr>
              ) : (
                scoped.map((k) => (
                  <tr key={k.id}>
                    <td className="whitespace-nowrap text-[13px]">
                      {formatDate(k.createdAt)}
                      <div className="text-[10.5px]" style={{ color: "var(--rbm-muted)" }}>
                        {k.category}
                      </div>
                    </td>
                    <td className="max-w-[140px] truncate" title={k.note}>
                      {k.note || "-"}
                    </td>
                    <td className="t-num" style={{ textAlign: "right", color: k.kind === "IN" ? "var(--c-pos)" : "var(--rbm-muted)" }}>
                      {k.kind === "IN" ? formatIDR(k.amount) : "-"}
                    </td>
                    <td className="t-num" style={{ textAlign: "right", color: k.kind === "OUT" ? "var(--c-neg)" : "var(--rbm-muted)" }}>
                      {k.kind === "OUT" ? formatIDR(k.amount) : "-"}
                    </td>
                    <td>
                      <div className="flex items-center gap-1">
                        <button
                          className="t-btn t-btn-icon"
                          style={{ color: "var(--rbm-link)" }}
                          onClick={() => openEdit(k)}
                          title={t("Ubah", "Edit")}
                          aria-label={t("Ubah", "Edit")}
                        >
                          <Pencil size={15} />
                        </button>
                        <button
                          className="t-btn t-btn-icon"
                          style={{ color: "var(--c-neg)" }}
                          onClick={() => {
                            if (window.confirm(t("Hapus transaksi ini?", "Delete this entry?"))) {
                              deleteKas(k.id);
                              load();
                            }
                          }}
                          title={t("Hapus", "Delete")}
                          aria-label={t("Hapus", "Delete")}
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ===== Modal catat / ubah kas ===== */}
      {modalOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ background: "rgba(6,14,26,.55)" }}>
          <div className="t-card w-full max-w-sm">
            <form className="px-6 py-6" onSubmit={submit}>
              <h2 className="t-card-title mb-4">{editing ? t("Ubah Kas", "Edit Entry") : t("Catat Kas", "Add Cash Entry")}</h2>

              <label className="t-label">{t("Jenis", "Type")}</label>
              <div className="rbm-btn-group mb-4">
                <button
                  type="button"
                  className={`rbm-btn ${form.kind === "IN" ? "rbm-teal" : "rbm-dots"}`}
                  onClick={() => setForm({ ...form, kind: "IN", category: KAS_CATEGORIES.IN.includes(form.category) ? form.category : "LAIN" })}
                >
                  {t("Masuk", "In")}
                </button>
                <button
                  type="button"
                  className={`rbm-btn ${form.kind === "OUT" ? "rbm-red" : "rbm-dots"}`}
                  onClick={() => setForm({ ...form, kind: "OUT", category: KAS_CATEGORIES.OUT.includes(form.category) ? form.category : "LAIN" })}
                >
                  {t("Keluar", "Out")}
                </button>
              </div>

              <label className="t-label" htmlFor="kas-cat">
                {t("Kategori", "Category")}
              </label>
              <select
                id="kas-cat"
                className="t-select mb-3"
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
              >
                {KAS_CATEGORIES[form.kind].map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>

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

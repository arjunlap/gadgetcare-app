import { useEffect, useState } from "react";
import { Trash2, UserPlus } from "lucide-react";
import { useLang } from "../../lib/i18n";
import { addCustomer, listCustomers, removeCustomer, type Customer } from "../../lib/local-db";
import { formatDate } from "../../lib/format";

/**
 * Pelanggan — replika customers-view web asli: daftar kartu pelanggan
 * dengan aksi hapus, dan modal tambah pelanggan. Data lokal offline.
 */
export default function CustomersView() {
  const { t } = useLang();
  const [rows, setRows] = useState<Customer[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({ name: "", phone: "", address: "", note: "" });
  const [formError, setFormError] = useState("");

  const load = () => setRows(listCustomers());
  useEffect(load, []);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError("");
    if (!form.name.trim()) {
      setFormError(t("Nama pelanggan wajib diisi.", "Customer name is required."));
      return;
    }
    addCustomer(form);
    setForm({ name: "", phone: "", address: "", note: "" });
    setModalOpen(false);
    load();
  };

  return (
    <div>
      <div className="page-title">{t("Pelanggan", "Customers")}</div>

      <div className="mb-4 flex items-center justify-between gap-2">
        <button className="t-btn t-btn-blue" onClick={() => setModalOpen(true)}>
          <UserPlus size={15} />
          {t("Tambah Pelanggan", "Add Customer")}
        </button>
        <span className="text-[12.5px]" style={{ color: "var(--rbm-muted)" }}>
          {t(`${rows.length} pelanggan`, `${rows.length} customers`)}
        </span>
      </div>

      {rows.length === 0 ? (
        <div className="t-card p-4">
          <div className="t-empty">{t("Belum ada pelanggan", "No customers yet")}</div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3">
          {rows.map((c) => (
            <div key={c.id} className="t-card flex items-start gap-3 p-3">
              <span
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[14px] font-bold text-white"
                style={{ background: "linear-gradient(135deg,#206bc4,#4d9eff)" }}
              >
                {c.name.charAt(0).toUpperCase()}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="truncate text-[14px] font-semibold">{c.name}</span>
                </div>
                {c.phone ? (
                  <div className="t-num text-[12.5px]" style={{ color: "var(--rbm-link)" }}>
                    {c.phone}
                  </div>
                ) : null}
                {c.address ? (
                  <div className="truncate text-[12.5px]" style={{ color: "var(--rbm-muted)" }}>
                    {c.address}
                  </div>
                ) : null}
                {c.note ? (
                  <div className="truncate text-[12px]" style={{ color: "var(--rbm-muted)" }}>
                    {c.note}
                  </div>
                ) : null}
                <div className="text-[11px]" style={{ color: "var(--rbm-muted)" }}>
                  {t("Dicatat", "Added")} {formatDate(c.createdAt)}
                </div>
              </div>
              <button
                className="t-btn t-btn-icon"
                style={{ color: "var(--c-neg)" }}
                onClick={() => {
                  if (window.confirm(t(`Hapus "${c.name}"?`, `Delete "${c.name}"?`))) {
                    removeCustomer(c.id);
                    load();
                  }
                }}
                aria-label={t("Hapus", "Delete")}
              >
                <Trash2 size={15} />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* ===== Modal tambah pelanggan ===== */}
      {modalOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ background: "rgba(6,14,26,.55)" }}>
          <div className="t-card w-full max-w-sm">
            <form className="px-6 py-6" onSubmit={submit}>
              <h2 className="t-card-title mb-4">{t("Tambah Pelanggan", "Add Customer")}</h2>

              <label className="t-label" htmlFor="cust-name">
                {t("Nama", "Name")}
                <span className="t-req">*</span>
              </label>
              <input
                id="cust-name"
                className="t-input mb-3"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                required
              />

              <label className="t-label" htmlFor="cust-phone">
                {t("No. HP", "Phone")}
              </label>
              <input
                id="cust-phone"
                className="t-input mb-3"
                inputMode="tel"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
              />

              <label className="t-label" htmlFor="cust-address">
                {t("Alamat", "Address")}
              </label>
              <input
                id="cust-address"
                className="t-input mb-3"
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
              />

              <label className="t-label" htmlFor="cust-note">
                {t("Catatan", "Note")}
              </label>
              <input
                id="cust-note"
                className="t-input mb-4"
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

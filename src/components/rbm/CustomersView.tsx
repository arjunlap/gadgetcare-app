import { useEffect, useState } from "react";
import { MessageCircle, Pencil, Search, Trash2, UserPlus, Users } from "lucide-react";
import { useLang } from "../../lib/i18n";
import {
  addCustomer,
  customerHistory,
  deleteCustomer,
  listCustomers,
  updateCustomer,
  useStoreVersion,
  type Customer,
} from "../../lib/remote-store";
import { formatDate } from "../../lib/format";

/**
 * Pelanggan — fitur penuh: pencarian, tambah/ubah/hapus, detail
 * pelanggan dengan riwayat servis, dan tombol chat WhatsApp cepat.
 */
export default function CustomersView() {
  const { t } = useLang();
  const [rows, setRows] = useState<Customer[]>([]);
  const [search, setSearch] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Customer | null>(null);
  const [detail, setDetail] = useState<Customer | null>(null);
  const [form, setForm] = useState({ name: "", phone: "", address: "", note: "" });
  const [formError, setFormError] = useState("");

  const load = () => setRows(listCustomers(search));
  const sv = useStoreVersion();
  useEffect(load, [search, sv]);

  const openCreate = () => {
    setEditing(null);
    setForm({ name: "", phone: "", address: "", note: "" });
    setFormError("");
    setModalOpen(true);
  };

  const openEdit = (c: Customer) => {
    setEditing(c);
    setForm({ name: c.name, phone: c.phone, address: c.address, note: c.note });
    setFormError("");
    setModalOpen(true);
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError("");
    if (!form.name.trim()) {
      setFormError(t("Nama pelanggan wajib diisi.", "Customer name is required."));
      return;
    }
    if (editing) updateCustomer(editing.id, form);
    else addCustomer(form);
    setModalOpen(false);
    load();
  };

  const waLink = (phone: string) => {
    const digits = phone.replace(/[^\d]/g, "").replace(/^0/, "62");
    return `https://wa.me/${digits}`;
  };

  const history = detail ? customerHistory(detail) : [];

  return (
    <div>
      <div className="page-title">{t("Pelanggan", "Customers")}</div>

      {/* Pencarian */}
      <div className="relative mb-3">
        <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2" style={{ color: "var(--rbm-muted)" }} />
        <input
          className="t-input !pl-9"
          placeholder={t("Cari nama/HP/alamat...", "Search name/phone/address...")}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      <div className="mb-4 flex items-center justify-between gap-2">
        <button className="t-btn t-btn-blue" onClick={openCreate}>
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
              <button
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[14px] font-bold text-white"
                style={{ background: "linear-gradient(135deg,#206bc4,#4d9eff)" }}
                onClick={() => setDetail(c)}
                title={t("Lihat detail", "View detail")}
              >
                {c.name.charAt(0).toUpperCase()}
              </button>
              <div className="min-w-0 flex-1">
                <button className="truncate text-[14px] font-semibold underline-offset-2 hover:underline" onClick={() => setDetail(c)}>
                  {c.name}
                </button>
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
              <div className="flex shrink-0 items-center gap-1">
                {c.phone ? (
                  <a
                    className="t-btn t-btn-icon"
                    style={{ color: "#25d366" }}
                    href={waLink(c.phone)}
                    target="_blank"
                    rel="noreferrer"
                    title="WhatsApp"
                    aria-label="WhatsApp"
                  >
                    <MessageCircle size={15} />
                  </a>
                ) : null}
                <button
                  className="t-btn t-btn-icon"
                  style={{ color: "var(--rbm-link)" }}
                  onClick={() => openEdit(c)}
                  title={t("Ubah", "Edit")}
                  aria-label={t("Ubah", "Edit")}
                >
                  <Pencil size={15} />
                </button>
                <button
                  className="t-btn t-btn-icon"
                  style={{ color: "var(--c-neg)" }}
                  onClick={() => {
                    if (window.confirm(t(`Hapus "${c.name}"?`, `Delete "${c.name}"?`))) {
                      deleteCustomer(c.id);
                      load();
                    }
                  }}
                  title={t("Hapus", "Delete")}
                  aria-label={t("Hapus", "Delete")}
                >
                  <Trash2 size={15} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ===== Modal tambah / ubah pelanggan ===== */}
      {modalOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ background: "rgba(6,14,26,.55)" }}>
          <div className="t-card w-full max-w-sm">
            <form className="px-6 py-6" onSubmit={submit}>
              <h2 className="t-card-title mb-4">{editing ? t("Ubah Pelanggan", "Edit Customer") : t("Tambah Pelanggan", "Add Customer")}</h2>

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

      {/* ===== Modal detail pelanggan + riwayat ===== */}
      {detail ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ background: "rgba(6,14,26,.55)" }}>
          <div className="t-card w-full max-w-sm">
            <div className="px-6 py-6">
              <div className="mb-3 flex items-center gap-3">
                <span
                  className="flex h-11 w-11 items-center justify-center rounded-full text-[16px] font-bold text-white"
                  style={{ background: "linear-gradient(135deg,#206bc4,#4d9eff)" }}
                >
                  {detail.name.charAt(0).toUpperCase()}
                </span>
                <div className="min-w-0">
                  <h2 className="truncate text-[16px] font-bold">{detail.name}</h2>
                  <div className="text-[12.5px]" style={{ color: "var(--rbm-muted)" }}>
                    {detail.phone || t("Tanpa nomor HP", "No phone")}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-1.5 text-[13.5px]">
                {detail.address ? (
                  <div className="flex justify-between gap-3">
                    <span style={{ color: "var(--rbm-muted)" }}>{t("Alamat", "Address")}</span>
                    <span className="text-right">{detail.address}</span>
                  </div>
                ) : null}
                {detail.note ? (
                  <div className="flex justify-between gap-3">
                    <span style={{ color: "var(--rbm-muted)" }}>{t("Catatan", "Note")}</span>
                    <span className="text-right">{detail.note}</span>
                  </div>
                ) : null}
                <div className="flex justify-between gap-3">
                  <span style={{ color: "var(--rbm-muted)" }}>{t("Dicatat", "Added")}</span>
                  <span>{formatDate(detail.createdAt)}</span>
                </div>
              </div>

              <div className="t-card-title mt-4 mb-2">{t("Riwayat Servis", "Service History")}</div>
              {history.length === 0 ? (
                <div className="flex items-center gap-2 text-[13px]" style={{ color: "var(--rbm-muted)" }}>
                  <Users size={15} />
                  {t("Belum ada riwayat servis", "No service history yet")}
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-2">
                  {history.slice(0, 8).map((s) => (
                    <div key={s.id} className="rounded border px-3 py-2 text-[13px]" style={{ borderColor: "var(--rbm-border)" }}>
                      <div className="flex justify-between gap-2">
                        <span className="t-num font-medium">{s.invoice}</span>
                        <span style={{ color: "var(--rbm-muted)" }}>{s.status}</span>
                      </div>
                      <div className="truncate" style={{ color: "var(--rbm-muted)" }}>
                        {s.device} — {s.complaint || "-"}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="mt-4 flex gap-2">
                <button className="t-btn t-btn-outline flex-1" style={{ justifyContent: "center" }} onClick={() => setDetail(null)}>
                  {t("Tutup", "Close")}
                </button>
                <button
                  className="t-btn t-btn-blue flex-1"
                  style={{ justifyContent: "center" }}
                  onClick={() => {
                    setDetail(null);
                    openEdit(detail);
                  }}
                >
                  <Pencil size={15} />
                  {t("Ubah", "Edit")}
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

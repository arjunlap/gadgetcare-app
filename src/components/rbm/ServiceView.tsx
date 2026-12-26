import { useEffect, useMemo, useState } from "react";
import { Copy, FilePlus2, Pencil, Search, Trash2, Wallet } from "lucide-react";
import { useLang } from "../../lib/i18n";
import {
  addService,
  deleteService,
  getService,
  listServices,
  markServicePaid,
  setServiceStatus,
  updateService,
  useStoreVersion,
  type PaymentMethod,
  type Service,
  type ServiceStatus,
} from "../../lib/remote-store";
import { formatIDR, formatDate } from "../../lib/format";

const STATUSES: ServiceStatus[] = ["ANTRI", "PROSES", "SELESAI", "DIAMBIL", "BATAL", "REFUND"];

const STATUS_BADGE: Record<ServiceStatus, { bg: string; fg: string; id: string; en: string }> = {
  ANTRI: { bg: "rgba(245,159,0,.15)", fg: "#e8590c", id: "Antri", en: "Queued" },
  PROSES: { bg: "rgba(32,107,196,.15)", fg: "#206bc4", id: "Proses", en: "In progress" },
  SELESAI: { bg: "rgba(47,158,68,.15)", fg: "#2b8a3e", id: "Selesai", en: "Done" },
  DIAMBIL: { bg: "rgba(66,153,225,.15)", fg: "#1971c2", id: "Diambil", en: "Picked up" },
  BATAL: { bg: "rgba(214,57,57,.15)", fg: "#c92a2a", id: "Batal", en: "Cancelled" },
  REFUND: { bg: "rgba(102,115,130,.15)", fg: "#667382", id: "Refund", en: "Refund" },
};

const PAY_METHODS: { key: PaymentMethod; id: string; en: string }[] = [
  { key: "CASH", id: "Tunai", en: "Cash" },
  { key: "TRANSFER", id: "Transfer", en: "Transfer" },
  { key: "QRIS", id: "QRIS", en: "QRIS" },
  { key: "TEMPO", id: "Tempo", en: "Credit" },
];

const EMPTY_FORM = {
  customerName: "",
  phone: "",
  device: "",
  complaint: "",
  note: "",
  cost: "",
  downPayment: "",
  technician: "",
  paymentMethod: "CASH" as PaymentMethod,
};

/**
 * Servis — antrean servis fitur penuh: ringkasan status per status,
 * pencarian, buat/ubah/hapus nota, detail nota lengkap, ubah status,
 * tandai lunas (metode bayar), dan salin invoice. Data lokal offline
 * + antrian sinkron ke server.
 */
export default function ServiceView() {
  const { t } = useLang();
  const [rows, setRows] = useState<Service[]>([]);
  const [filter, setFilter] = useState<ServiceStatus | "ALL">("ALL");
  const [search, setSearch] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Service | null>(null);
  const [detail, setDetail] = useState<Service | null>(null);
  const [payFor, setPayFor] = useState<Service | null>(null);
  const [payMethod, setPayMethod] = useState<PaymentMethod>("CASH");
  const [busyId, setBusyId] = useState("");
  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState("");

  const load = () => setRows(listServices({ search }));
  const sv = useStoreVersion();
  useEffect(load, [search, sv]);

  const summary = useMemo(() => {
    const sum: Record<ServiceStatus, number> = {
      ANTRI: 0, PROSES: 0, SELESAI: 0, BATAL: 0, DIAMBIL: 0, REFUND: 0,
    };
    for (const s of rows) sum[s.status] += 1;
    return sum;
  }, [rows]);

  const visible = filter === "ALL" ? rows : rows.filter((r) => r.status === filter);

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setFormError("");
    setFormOpen(true);
  };

  const openEdit = (s: Service) => {
    setEditing(s);
    setForm({
      customerName: s.customerName,
      phone: s.phone,
      device: s.device,
      complaint: s.complaint,
      note: s.note,
      cost: s.cost ? String(s.cost) : "",
      downPayment: s.downPayment ? String(s.downPayment) : "",
      technician: s.technician,
      paymentMethod: s.paymentMethod,
    });
    setFormError("");
    setFormOpen(true);
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError("");
    if (!form.customerName.trim() || !form.device.trim()) {
      setFormError(t("Nama pelanggan dan perangkat wajib diisi.", "Customer name and device are required."));
      return;
    }
    const payload = {
      customerName: form.customerName,
      phone: form.phone,
      device: form.device,
      complaint: form.complaint,
      note: form.note,
      cost: Number(form.cost.replace(/[^\d]/g, "")) || 0,
      downPayment: Number(form.downPayment.replace(/[^\d]/g, "")) || 0,
      technician: form.technician,
      paymentMethod: form.paymentMethod,
      cashier: "Owner",
    };
    if (editing) updateService(editing.id, payload);
    else addService(payload);
    setFormOpen(false);
    load();
  };

  const changeStatus = (id: string, status: ServiceStatus) => {
    setBusyId(id);
    setServiceStatus(id, status);
    load();
    setDetail((d) => (d ? getService(d.id) : d));
    setBusyId("");
  };

  const doPay = () => {
    if (!payFor) return;
    setBusyId(payFor.id);
    markServicePaid(payFor.id, payMethod);
    load();
    setDetail((d) => (d ? getService(d.id) : d));
    setPayFor(null);
    setBusyId("");
  };

  const copyInvoice = async (s: Service) => {
    const text = [
      `Nota ${s.invoice}`,
      `${t("Pelanggan", "Customer")}: ${s.customerName}${s.phone ? ` (${s.phone})` : ""}`,
      `${t("Perangkat", "Device")}: ${s.device}`,
      s.complaint ? `${t("Keluhan", "Complaint")}: ${s.complaint}` : "",
      `${t("Biaya", "Cost")}: ${formatIDR(s.cost)} (${s.paid ? t("LUNAS", "PAID") : t("BELUM LUNAS", "UNPAID")})`,
      `${t("Status", "Status")}: ${s.status}`,
    ]
      .filter(Boolean)
      .join("\n");
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      /* clipboard tidak tersedia */
    }
  };

  return (
    <div>
      <div className="page-title">{t("Antrean Servis", "Service Queue")}</div>

      {/* Pencarian */}
      <div className="relative mb-3">
        <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2" style={{ color: "var(--rbm-muted)" }} />
        <input
          className="t-input !pl-9"
          placeholder={t("Cari invoice, pelanggan, perangkat...", "Search invoice, customer, device...")}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {/* Ringkasan status (klik untuk filter) */}
      <div className="mb-4 flex flex-wrap gap-2">
        {STATUSES.map((key) => {
          const style = STATUS_BADGE[key];
          const active = filter === key;
          return (
            <button
              key={key}
              className="t-btn !h-8 !px-2.5 !text-[12.5px]"
              style={{
                background: active ? style.fg : style.bg,
                color: active ? "#fff" : style.fg,
                border: `1px solid ${style.fg}`,
              }}
              onClick={() => setFilter(active ? "ALL" : key)}
            >
              {t(style.id, style.en)} · {summary[key]}
            </button>
          );
        })}
        {filter !== "ALL" ? (
          <button className="t-btn t-btn-outline !h-8 !px-2.5 !text-[12.5px]" onClick={() => setFilter("ALL")}>
            {t("Semua", "All")}
          </button>
        ) : null}
      </div>

      <div className="mb-4 flex items-center justify-between gap-2">
        <button className="t-btn t-btn-blue" onClick={openCreate}>
          <FilePlus2 size={15} />
          {t("Buat Servis", "Create Service")}
        </button>
        <span className="text-[12.5px]" style={{ color: "var(--rbm-muted)" }}>
          {t(`${visible.length} antrean`, `${visible.length} queues`)}
        </span>
      </div>

      <div className="t-card p-4">
        <div className="t-table-wrap">
          <table className="t-table t-list-table">
            <thead>
              <tr>
                <th>{t("INVOICE", "INVOICE")}</th>
                <th>{t("PELANGGAN", "CUSTOMER")}</th>
                <th>{t("PERANGKAT", "DEVICE")}</th>
                <th style={{ textAlign: "right" }}>{t("BIAYA", "COST")}</th>
                <th>{t("STATUS", "STATUS")}</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {visible.length === 0 ? (
                <tr>
                  <td className="t-empty" colSpan={6}>
                    {t("Tidak ada data pada tabel", "No data available in table")}
                  </td>
                </tr>
              ) : (
                visible.map((r) => (
                  <tr key={r.id} style={busyId === r.id ? { opacity: 0.5 } : undefined}>
                    <td className="whitespace-nowrap">
                      <button
                        className="font-medium underline-offset-2 hover:underline"
                        style={{ color: "var(--rbm-link)" }}
                        onClick={() => setDetail(r)}
                      >
                        {r.invoice}
                      </button>
                    </td>
                    <td>
                      {r.customerName}
                      {r.phone ? (
                        <span className="ml-1 text-[12px]" style={{ color: "var(--rbm-muted)" }}>
                          {r.phone}
                        </span>
                      ) : null}
                    </td>
                    <td className="max-w-[110px] truncate" title={r.device}>
                      {r.device}
                    </td>
                    <td className="t-num" style={{ textAlign: "right" }}>
                      {formatIDR(r.cost)}
                      <div className="text-[10.5px]" style={{ color: r.paid ? "#2b8a3e" : "#e8590c" }}>
                        {r.paid ? t("LUNAS", "PAID") : t("BELUM", "DUE")}
                      </div>
                    </td>
                    <td>
                      <span className="t-badge" style={{ background: STATUS_BADGE[r.status].bg, color: STATUS_BADGE[r.status].fg }}>
                        {t(STATUS_BADGE[r.status].id, STATUS_BADGE[r.status].en)}
                      </span>
                      <select
                        className="t-select mt-1 !h-7 !w-auto !min-w-[104px] !py-0 !text-[12px]"
                        value={r.status}
                        onChange={(e) => changeStatus(r.id, e.target.value as ServiceStatus)}
                        aria-label={t("Ubah status", "Change status")}
                      >
                        {STATUSES.filter((s) => s !== r.status).map((s) => (
                          <option key={s} value={s}>
                            {t("Ubah ke", "Set to")} {t(STATUS_BADGE[s].id, STATUS_BADGE[s].en)}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td>
                      <div className="flex items-center gap-1">
                        {!r.paid && r.cost > 0 ? (
                          <button
                            className="t-btn t-btn-icon"
                            style={{ color: "#2b8a3e" }}
                            onClick={() => {
                              setPayMethod(r.paymentMethod);
                              setPayFor(r);
                            }}
                            title={t("Tandai lunas", "Mark paid")}
                            aria-label={t("Tandai lunas", "Mark paid")}
                          >
                            <Wallet size={15} />
                          </button>
                        ) : null}
                        <button
                          className="t-btn t-btn-icon"
                          style={{ color: "var(--rbm-link)" }}
                          onClick={() => openEdit(r)}
                          title={t("Ubah", "Edit")}
                          aria-label={t("Ubah", "Edit")}
                        >
                          <Pencil size={15} />
                        </button>
                        <button
                          className="t-btn t-btn-icon"
                          style={{ color: "var(--c-neg)" }}
                          onClick={() => {
                            if (window.confirm(t(`Hapus nota ${r.invoice}?`, `Delete invoice ${r.invoice}?`))) {
                              deleteService(r.id);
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

      {/* ===== Modal buat / ubah servis ===== */}
      {formOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ background: "rgba(6,14,26,.55)" }}>
          <div className="t-card w-full max-w-sm">
            <form className="px-6 py-6" onSubmit={submit}>
              <h2 className="t-card-title mb-4">
                {editing ? t("Ubah Servis", "Edit Service") : t("Buat Servis Baru", "Create New Service")}
              </h2>

              <label className="t-label" htmlFor="svc-name">
                {t("Nama Pelanggan", "Customer name")}
                <span className="t-req">*</span>
              </label>
              <input
                id="svc-name"
                className="t-input mb-3"
                value={form.customerName}
                onChange={(e) => setForm({ ...form, customerName: e.target.value })}
                required
              />

              <label className="t-label" htmlFor="svc-phone">
                {t("No. HP", "Phone")}
              </label>
              <input
                id="svc-phone"
                className="t-input mb-3"
                inputMode="tel"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
              />

              <label className="t-label" htmlFor="svc-device">
                {t("Perangkat", "Device")}
                <span className="t-req">*</span>
              </label>
              <input
                id="svc-device"
                className="t-input mb-3"
                placeholder={t("Contoh: iPhone 11 — layar", "e.g. iPhone 11 — screen")}
                value={form.device}
                onChange={(e) => setForm({ ...form, device: e.target.value })}
                required
              />

              <label className="t-label" htmlFor="svc-complaint">
                {t("Keluhan", "Complaint")}
              </label>
              <textarea
                id="svc-complaint"
                className="t-input mb-3 !h-20 !py-2"
                value={form.complaint}
                onChange={(e) => setForm({ ...form, complaint: e.target.value })}
              />

              <label className="t-label" htmlFor="svc-tech">
                {t("Teknisi", "Technician")}
              </label>
              <input
                id="svc-tech"
                className="t-input mb-3"
                value={form.technician}
                onChange={(e) => setForm({ ...form, technician: e.target.value })}
              />

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="t-label" htmlFor="svc-cost">
                    {t("Biaya (Rp)", "Cost (Rp)")}
                  </label>
                  <input
                    id="svc-cost"
                    className="t-input t-num"
                    inputMode="numeric"
                    placeholder="0"
                    value={form.cost}
                    onChange={(e) => setForm({ ...form, cost: e.target.value })}
                  />
                </div>
                <div>
                  <label className="t-label" htmlFor="svc-dp">
                    {t("DP (Rp)", "Down payment")}
                  </label>
                  <input
                    id="svc-dp"
                    className="t-input t-num"
                    inputMode="numeric"
                    placeholder="0"
                    value={form.downPayment}
                    onChange={(e) => setForm({ ...form, downPayment: e.target.value })}
                  />
                </div>
              </div>

              <label className="t-label mt-3" htmlFor="svc-pay">
                {t("Metode Bayar", "Payment method")}
              </label>
              <select
                id="svc-pay"
                className="t-select mb-3"
                value={form.paymentMethod}
                onChange={(e) => setForm({ ...form, paymentMethod: e.target.value as PaymentMethod })}
              >
                {PAY_METHODS.map((m) => (
                  <option key={m.key} value={m.key}>
                    {t(m.id, m.en)}
                  </option>
                ))}
              </select>

              <label className="t-label" htmlFor="svc-note">
                {t("Catatan internal", "Internal note")}
              </label>
              <textarea
                id="svc-note"
                className="t-input mb-4 !h-16 !py-2"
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
                <button type="button" className="t-btn t-btn-outline flex-1" onClick={() => setFormOpen(false)}>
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

      {/* ===== Modal detail nota ===== */}
      {detail ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ background: "rgba(6,14,26,.55)" }}>
          <div className="t-card w-full max-w-sm">
            <div className="px-6 py-6">
              <div className="mb-3 flex items-start justify-between gap-2">
                <h2 className="t-card-title">{detail.invoice}</h2>
                <span className="t-badge" style={{ background: STATUS_BADGE[detail.status].bg, color: STATUS_BADGE[detail.status].fg }}>
                  {t(STATUS_BADGE[detail.status].id, STATUS_BADGE[detail.status].en)}
                </span>
              </div>
              <dl className="grid grid-cols-1 gap-2 text-[13.5px]">
                {(
                  [
                    [t("Pelanggan", "Customer"), detail.customerName],
                    [t("No. HP", "Phone"), detail.phone || "-"],
                    [t("Perangkat", "Device"), detail.device],
                    [t("Keluhan", "Complaint"), detail.complaint || "-"],
                    [t("Teknisi", "Technician"), detail.technician || "-"],
                    [t("Kasir", "Cashier"), detail.cashier || "-"],
                    [t("Dibuat", "Created"), formatDate(detail.createdAt)],
                    [t("Biaya", "Cost"), formatIDR(detail.cost)],
                    [t("DP", "Down payment"), formatIDR(detail.downPayment)],
                    [
                      t("Status bayar", "Payment"),
                      `${detail.paid ? t("LUNAS", "PAID") : t("BELUM LUNAS", "UNPAID")} — ${t(PAY_METHODS.find((m) => m.key === detail.paymentMethod)?.id ?? detail.paymentMethod, PAY_METHODS.find((m) => m.key === detail.paymentMethod)?.en ?? detail.paymentMethod)}`,
                    ],
                    [t("Catatan", "Note"), detail.note || "-"],
                  ] as [string, string][]
                ).map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-3">
                    <dt className="shrink-0" style={{ color: "var(--rbm-muted)" }}>
                      {k}
                    </dt>
                    <dd className="text-right">{v}</dd>
                  </div>
                ))}
              </dl>

              {!detail.paid && detail.cost > 0 ? (
                <button
                  className="t-btn t-btn-green mt-4 w-full"
                  style={{ justifyContent: "center" }}
                  onClick={() => {
                    setPayMethod(detail.paymentMethod);
                    setPayFor(detail);
                    setDetail(null);
                  }}
                >
                  <Wallet size={15} />
                  {t("Tandai Lunas", "Mark as Paid")}
                </button>
              ) : null}

              <div className="mt-2 flex gap-2">
                <button className="t-btn t-btn-outline flex-1" style={{ justifyContent: "center" }} onClick={() => void copyInvoice(detail)}>
                  <Copy size={15} />
                  {t("Salin Nota", "Copy Note")}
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
              <button className="t-btn t-btn-outline mt-2 w-full" style={{ justifyContent: "center" }} onClick={() => setDetail(null)}>
                {t("Tutup", "Close")}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* ===== Modal tandai lunas ===== */}
      {payFor ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ background: "rgba(6,14,26,.55)" }}>
          <div className="t-card w-full max-w-sm px-6 py-6">
            <h2 className="t-card-title mb-1">{t("Tandai Lunas", "Mark as Paid")}</h2>
            <p className="mb-4 text-[13px]" style={{ color: "var(--rbm-muted)" }}>
              {payFor.invoice} — {formatIDR(Math.max(0, payFor.cost - payFor.downPayment))}
              {payFor.downPayment > 0 ? ` (${t("DP", "DP")} ${formatIDR(payFor.downPayment)})` : ""}
            </p>
            <label className="t-label">{t("Metode Bayar", "Payment method")}</label>
            <div className="rbm-btn-group mb-4">
              {PAY_METHODS.map((m) => (
                <button
                  key={m.key}
                  type="button"
                  className={`rbm-btn ${payMethod === m.key ? "rbm-primary" : "rbm-dots"}`}
                  onClick={() => setPayMethod(m.key)}
                >
                  {t(m.id, m.en)}
                </button>
              ))}
            </div>
            <p className="mb-4 text-[12.5px]" style={{ color: "var(--rbm-muted)" }}>
              {t(
                "Sisa tagihan akan otomatis tercatat sebagai pemasukan kas.",
                "The remaining bill is automatically recorded as cash income.",
              )}
            </p>
            <div className="flex gap-2">
              <button type="button" className="t-btn t-btn-outline flex-1" onClick={() => setPayFor(null)}>
                {t("Batal", "Cancel")}
              </button>
              <button type="button" className="t-btn t-btn-blue flex-1" onClick={doPay}>
                {t("Bayar", "Pay")}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

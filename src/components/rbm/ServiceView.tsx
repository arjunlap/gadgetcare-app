import { useEffect, useMemo, useState } from "react";
import { FilePlus2 } from "lucide-react";
import { useLang } from "../../lib/i18n";
import {
  addService,
  listServices,
  updateServiceStatus,
  type Service,
  type ServiceStatus,
} from "../../lib/local-db";
import { formatIDR } from "../../lib/format";

const STATUS_FLOW: ServiceStatus[] = ["ANTRI", "PROSES", "SELESAI", "DIAMBIL", "BATAL", "REFUND"];

const STATUS_BADGE: Record<ServiceStatus, { bg: string; fg: string }> = {
  ANTRI: { bg: "rgba(245,159,0,.15)", fg: "#e8590c" },
  PROSES: { bg: "rgba(32,107,196,.15)", fg: "#206bc4" },
  SELESAI: { bg: "rgba(47,158,68,.15)", fg: "#2b8a3e" },
  DIAMBIL: { bg: "rgba(66,153,225,.15)", fg: "#1971c2" },
  BATAL: { bg: "rgba(214,57,57,.15)", fg: "#c92a2a" },
  REFUND: { bg: "rgba(102,115,130,.15)", fg: "#667382" },
};

/**
 * Servis — replika antrean servis web asli: pill ringkasan status,
 * tabel daftar antrean dengan badge status, tombol ubah status per baris,
 * dan modal "Buat Servis". Semua data disimpan lokal (offline).
 */
export default function ServiceView() {
  const { t } = useLang();
  const [rows, setRows] = useState<Service[]>([]);
  const [filter, setFilter] = useState<ServiceStatus | "ALL">("ALL");
  const [modalOpen, setModalOpen] = useState(false);
  const [busyId, setBusyId] = useState("");

  const [form, setForm] = useState({ customerName: "", phone: "", device: "", complaint: "", cost: "" });
  const [formError, setFormError] = useState("");

  const load = () => setRows(listServices());
  useEffect(load, []);

  const summary = useMemo(() => {
    const sum: Record<ServiceStatus, number> = {
      ANTRI: 0, PROSES: 0, SELESAI: 0, BATAL: 0, DIAMBIL: 0, REFUND: 0,
    };
    for (const s of rows) sum[s.status] += 1;
    return sum;
  }, [rows]);

  const visible = filter === "ALL" ? rows : rows.filter((r) => r.status === filter);

  const nextStatuses = (current: ServiceStatus): ServiceStatus[] => STATUS_FLOW.filter((s) => s !== current);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError("");
    if (!form.customerName.trim() || !form.device.trim()) {
      setFormError(t("Nama pelanggan dan perangkat wajib diisi.", "Customer name and device are required."));
      return;
    }
    addService({
      customerName: form.customerName,
      phone: form.phone,
      device: form.device,
      complaint: form.complaint,
      cost: Number(form.cost.replace(/[^\d]/g, "")) || 0,
      cashier: "Owner",
    });
    setForm({ customerName: "", phone: "", device: "", complaint: "", cost: "" });
    setModalOpen(false);
    load();
  };

  const changeStatus = (id: string, status: ServiceStatus) => {
    setBusyId(id);
    updateServiceStatus(id, status);
    load();
    setBusyId("");
  };

  return (
    <div>
      <div className="page-title">{t("Antrean Servis", "Service Queue")}</div>

      {/* Ringkasan status (klik untuk filter) */}
      <div className="mb-4 flex flex-wrap gap-2">
        {(
          [
            { key: "ANTRI", label: t("Antri", "Queued") },
            { key: "PROSES", label: t("Proses", "In progress") },
            { key: "SELESAI", label: t("Selesai", "Done") },
            { key: "DIAMBIL", label: t("Diambil", "Picked up") },
          ] as const
        ).map((p) => {
          const style = STATUS_BADGE[p.key];
          const active = filter === p.key;
          return (
            <button
              key={p.key}
              className="t-btn !h-8 !px-2.5 !text-[12.5px]"
              style={{
                background: active ? style.fg : style.bg,
                color: active ? "#fff" : style.fg,
                border: `1px solid ${style.fg}`,
              }}
              onClick={() => setFilter(active ? "ALL" : p.key)}
            >
              {p.label} · {summary[p.key]}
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
        <button className="t-btn t-btn-blue" onClick={() => setModalOpen(true)}>
          <FilePlus2 size={15} />
          {t("Buat Servis", "Create Service")}
        </button>
        <span className="text-[12.5px]" style={{ color: "var(--rbm-muted)" }}>
          {t(`${rows.length} antrean`, `${rows.length} queues`)}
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
              </tr>
            </thead>
            <tbody>
              {visible.length === 0 ? (
                <tr>
                  <td className="t-empty" colSpan={5}>
                    {t("Tidak ada data pada tabel", "No data available in table")}
                  </td>
                </tr>
              ) : (
                visible.map((r) => (
                  <tr key={r.id} style={busyId === r.id ? { opacity: 0.5 } : undefined}>
                    <td className="whitespace-nowrap">{r.invoice}</td>
                    <td>
                      {r.customerName}
                      {r.phone ? (
                        <span className="ml-1 text-[12px]" style={{ color: "var(--rbm-muted)" }}>
                          {r.phone}
                        </span>
                      ) : null}
                    </td>
                    <td className="max-w-[120px] truncate">{r.device}</td>
                    <td className="t-num" style={{ textAlign: "right" }}>
                      {formatIDR(r.cost)}
                    </td>
                    <td>
                      <span className="t-badge" style={{ background: STATUS_BADGE[r.status].bg, color: STATUS_BADGE[r.status].fg }}>
                        {r.status}
                      </span>
                      <select
                        className="t-select mt-1 !h-7 !w-auto !min-w-[104px] !py-0 !text-[12px]"
                        value={r.status}
                        onChange={(e) => changeStatus(r.id, e.target.value as ServiceStatus)}
                        aria-label={t("Ubah status", "Change status")}
                      >
                        {nextStatuses(r.status).map((s) => (
                          <option key={s} value={s}>
                            {t("Ubah ke", "Set to")} {s}
                          </option>
                        ))}
                      </select>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ===== Modal buat servis ===== */}
      {modalOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ background: "rgba(6,14,26,.55)" }}>
          <div className="t-card w-full max-w-sm">
            <form className="px-6 py-6" onSubmit={submit}>
              <h2 className="t-card-title mb-4">{t("Buat Servis Baru", "Create New Service")}</h2>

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

              <label className="t-label" htmlFor="svc-cost">
                {t("Biaya (Rp)", "Cost (Rp)")}
              </label>
              <input
                id="svc-cost"
                className="t-input mb-4 t-num"
                inputMode="numeric"
                placeholder="0"
                value={form.cost}
                onChange={(e) => setForm({ ...form, cost: e.target.value })}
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

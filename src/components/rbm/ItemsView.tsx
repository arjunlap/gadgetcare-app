import { useEffect, useState } from "react";
import { Package, Trash2 } from "lucide-react";
import { useLang } from "../../lib/i18n";
import { addItem, listItems, removeItem, type Item, type ItemType } from "../../lib/local-db";
import { formatIDR } from "../../lib/format";

const TABS: { key: ItemType | "ALL"; id: string; en: string }[] = [
  { key: "ALL", id: "Semua", en: "All" },
  { key: "DEVICE", id: "Perangkat", en: "Devices" },
  { key: "SPAREPART", id: "Sparepart", en: "Spareparts" },
  { key: "PRODUCT", id: "Produk", en: "Products" },
];

/**
 * Gudang — replika item-list-view web asli: tab kategori barang,
 * tabel stok + harga, modal tambah item, dan hapus per baris. Data lokal.
 */
export default function ItemsView() {
  const { t } = useLang();
  const [rows, setRows] = useState<Item[]>([]);
  const [tab, setTab] = useState<ItemType | "ALL">("ALL");
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({ type: "SPAREPART" as ItemType, name: "", sku: "", stock: "", price: "" });
  const [formError, setFormError] = useState("");

  const load = () => setRows(listItems());
  useEffect(load, []);

  const visible = tab === "ALL" ? rows : rows.filter((r) => r.type === tab);

  const typeBadge = (type: ItemType) =>
    type === "DEVICE"
      ? { label: t("Perangkat", "Device"), bg: "rgba(66,153,225,.15)", fg: "#1971c2" }
      : type === "SPAREPART"
        ? { label: "Sparepart", bg: "rgba(245,159,0,.15)", fg: "#e8590c" }
        : { label: t("Produk", "Product"), bg: "rgba(47,158,68,.15)", fg: "#2b8a3e" };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError("");
    if (!form.name.trim()) {
      setFormError(t("Nama barang wajib diisi.", "Item name is required."));
      return;
    }
    addItem({
      type: form.type,
      name: form.name,
      sku: form.sku,
      stock: Number(form.stock.replace(/[^\d]/g, "")) || 0,
      price: Number(form.price.replace(/[^\d]/g, "")) || 0,
    });
    setForm({ type: "SPAREPART", name: "", sku: "", stock: "", price: "" });
    setModalOpen(false);
    load();
  };

  return (
    <div>
      <div className="page-title">{t("Gudang", "Warehouse")}</div>

      {/* Tab kategori */}
      <div className="mb-4 flex flex-wrap gap-2">
        {TABS.map((tb) => {
          const active = tab === tb.key;
          const count = tb.key === "ALL" ? rows.length : rows.filter((r) => r.type === tb.key).length;
          return (
            <button
              key={tb.key}
              className={`t-btn !h-8 !px-2.5 !text-[12.5px] ${active ? "t-btn-blue" : "t-btn-outline"}`}
              onClick={() => setTab(tb.key)}
            >
              {t(tb.id, tb.en)} · {count}
            </button>
          );
        })}
      </div>

      <div className="mb-4 flex items-center justify-between gap-2">
        <button className="t-btn t-btn-blue" onClick={() => setModalOpen(true)}>
          <Package size={15} />
          {t("Tambah Item", "Add Item")}
        </button>
        <span className="text-[12.5px]" style={{ color: "var(--rbm-muted)" }}>
          {t(`${visible.length} barang`, `${visible.length} items`)}
        </span>
      </div>

      <div className="t-card p-4">
        <div className="t-table-wrap">
          <table className="t-table t-list-table">
            <thead>
              <tr>
                <th>{t("NAMA", "NAME")}</th>
                <th>{t("TIPE", "TYPE")}</th>
                <th style={{ textAlign: "right" }}>{t("STOK", "STOCK")}</th>
                <th style={{ textAlign: "right" }}>{t("HARGA", "PRICE")}</th>
                <th />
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
                visible.map((r) => {
                  const badge = typeBadge(r.type);
                  return (
                    <tr key={r.id}>
                      <td>
                        {r.name}
                        {r.sku ? (
                          <span className="ml-1 text-[12px]" style={{ color: "var(--rbm-muted)" }}>
                            #{r.sku}
                          </span>
                        ) : null}
                      </td>
                      <td>
                        <span className="t-badge" style={{ background: badge.bg, color: badge.fg }}>
                          {badge.label}
                        </span>
                      </td>
                      <td className="t-num" style={{ textAlign: "right" }}>
                        {r.stock}
                      </td>
                      <td className="t-num" style={{ textAlign: "right" }}>
                        {formatIDR(r.price)}
                      </td>
                      <td>
                        <button
                          className="t-btn t-btn-icon"
                          style={{ color: "var(--c-neg)" }}
                          onClick={() => {
                            if (window.confirm(t(`Hapus "${r.name}"?`, `Delete "${r.name}"?`))) {
                              removeItem(r.id);
                              load();
                            }
                          }}
                          aria-label={t("Hapus", "Delete")}
                        >
                          <Trash2 size={15} />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ===== Modal tambah item ===== */}
      {modalOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ background: "rgba(6,14,26,.55)" }}>
          <div className="t-card w-full max-w-sm">
            <form className="px-6 py-6" onSubmit={submit}>
              <h2 className="t-card-title mb-4">{t("Tambah Item", "Add Item")}</h2>

              <label className="t-label">{t("Tipe", "Type")}</label>
              <div className="rbm-btn-group mb-4">
                {(
                  [
                    { key: "DEVICE", label: t("Perangkat", "Device"), cls: "rbm-azure" },
                    { key: "SPAREPART", label: "Sparepart", cls: "rbm-primary" },
                    { key: "PRODUCT", label: t("Produk", "Product"), cls: "rbm-teal" },
                  ] as const
                ).map((b) => (
                  <button
                    key={b.key}
                    type="button"
                    className={`rbm-btn ${form.type === b.key ? b.cls : "rbm-dots"}`}
                    onClick={() => setForm({ ...form, type: b.key })}
                  >
                    {b.label}
                  </button>
                ))}
              </div>

              <label className="t-label" htmlFor="item-name">
                {t("Nama Barang", "Item name")}
                <span className="t-req">*</span>
              </label>
              <input
                id="item-name"
                className="t-input mb-3"
                placeholder={t("Contoh: LCD iPhone 11", "e.g. iPhone 11 LCD")}
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                required
              />

              <label className="t-label" htmlFor="item-sku">
                {t("Kode / SKU", "Code / SKU")}
              </label>
              <input
                id="item-sku"
                className="t-input mb-3"
                value={form.sku}
                onChange={(e) => setForm({ ...form, sku: e.target.value })}
              />

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="t-label" htmlFor="item-stock">
                    {t("Stok", "Stock")}
                  </label>
                  <input
                    id="item-stock"
                    className="t-input t-num"
                    inputMode="numeric"
                    placeholder="0"
                    value={form.stock}
                    onChange={(e) => setForm({ ...form, stock: e.target.value })}
                  />
                </div>
                <div>
                  <label className="t-label" htmlFor="item-price">
                    {t("Harga (Rp)", "Price (Rp)")}
                  </label>
                  <input
                    id="item-price"
                    className="t-input t-num"
                    inputMode="numeric"
                    placeholder="0"
                    value={form.price}
                    onChange={(e) => setForm({ ...form, price: e.target.value })}
                  />
                </div>
              </div>

              {formError ? (
                <div
                  className="mb-4 mt-3 rounded px-3 py-2 text-[13.5px]"
                  style={{ background: "rgba(214,57,57,.12)", color: "var(--c-neg)", border: "1px solid rgba(214,57,57,.35)" }}
                >
                  {formError}
                </div>
              ) : null}

              <div className="mt-4 flex gap-2">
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

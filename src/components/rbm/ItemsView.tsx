import { useEffect, useMemo, useState } from "react";
import { ArrowDownToLine, ArrowUpFromLine, History, Package, Pencil, Search, Trash2, TriangleAlert } from "lucide-react";
import { useLang } from "../../lib/i18n";
import {
  addItem,
  adjustStock,
  deleteItem,
  listItems,
  listMovements,
  updateItem,
  useStoreVersion,
  type Item,
  type ItemType,
  type StockKind,
} from "../../lib/remote-store";
import { formatIDR, formatDateTime } from "../../lib/format";

const TABS: { key: ItemType | "ALL"; id: string; en: string }[] = [
  { key: "ALL", id: "Semua", en: "All" },
  { key: "DEVICE", id: "Perangkat", en: "Devices" },
  { key: "SPAREPART", id: "Sparepart", en: "Spareparts" },
  { key: "PRODUCT", id: "Produk", en: "Products" },
];

const EMPTY_FORM = {
  type: "SPAREPART" as ItemType,
  name: "",
  sku: "",
  unit: "pcs",
  storage: "",
  storageSub: "",
  stock: "",
  minStock: "",
  price: "",
};

/**
 * Gudang — item fitur penuh: tab kategori, pencarian, tambah/ubah/hapus
 * item (lokasi penyimpanan, stok minimum), stok masuk/keluar dengan
 * riwayat pergerakan, dan penanda stok menipis.
 */
export default function ItemsView() {
  const { t } = useLang();
  const [rows, setRows] = useState<Item[]>([]);
  const [tab, setTab] = useState<ItemType | "ALL">("ALL");
  const [search, setSearch] = useState("");
  const [lowOnly, setLowOnly] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Item | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState("");
  const [stockFor, setStockFor] = useState<Item | null>(null);
  const [stockKind, setStockKind] = useState<StockKind>("IN");
  const [stockQty, setStockQty] = useState("");
  const [stockNote, setStockNote] = useState("");
  const [stockError, setStockError] = useState("");
  const [histFor, setHistFor] = useState<Item | null>(null);

  const load = () => setRows(listItems({ search }));
  const sv = useStoreVersion();
  useEffect(load, [search, sv]);

  const visible = useMemo(() => {
    let v = tab === "ALL" ? rows : rows.filter((r) => r.type === tab);
    if (lowOnly) v = v.filter((r) => r.minStock > 0 && r.stock <= r.minStock);
    return v;
  }, [rows, tab, lowOnly]);

  const lowCount = rows.filter((r) => r.minStock > 0 && r.stock <= r.minStock).length;

  const typeBadge = (type: ItemType) =>
    type === "DEVICE"
      ? { label: t("Perangkat", "Device"), bg: "rgba(66,153,225,.15)", fg: "#1971c2" }
      : type === "SPAREPART"
        ? { label: "Sparepart", bg: "rgba(245,159,0,.15)", fg: "#e8590c" }
        : { label: t("Produk", "Product"), bg: "rgba(47,158,68,.15)", fg: "#2b8a3e" };

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setFormError("");
    setModalOpen(true);
  };

  const openEdit = (r: Item) => {
    setEditing(r);
    setForm({
      type: r.type,
      name: r.name,
      sku: r.sku,
      unit: r.unit,
      storage: r.storage,
      storageSub: r.storageSub,
      stock: String(r.stock),
      minStock: r.minStock ? String(r.minStock) : "",
      price: String(r.price),
    });
    setFormError("");
    setModalOpen(true);
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError("");
    if (!form.name.trim()) {
      setFormError(t("Nama barang wajib diisi.", "Item name is required."));
      return;
    }
    const payload = {
      type: form.type,
      name: form.name,
      sku: form.sku,
      unit: form.unit,
      storage: form.storage,
      storageSub: form.storageSub,
      stock: Number(form.stock.replace(/[^\d]/g, "")) || 0,
      minStock: Number(form.minStock.replace(/[^\d]/g, "")) || 0,
      price: Number(form.price.replace(/[^\d]/g, "")) || 0,
    };
    if (editing) updateItem(editing.id, payload);
    else addItem(payload);
    setModalOpen(false);
    load();
  };

  const submitStock = (e: React.FormEvent) => {
    e.preventDefault();
    if (!stockFor) return;
    setStockError("");
    const res = adjustStock(stockFor.id, stockKind, Number(stockQty.replace(/[^\d]/g, "")) || 0, stockNote);
    if (!res.ok) {
      setStockError(res.error ?? "Gagal.");
      return;
    }
    setStockFor(null);
    setStockQty("");
    setStockNote("");
    load();
  };

  return (
    <div>
      <div className="page-title">{t("Gudang", "Warehouse")}</div>

      {/* Tab kategori */}
      <div className="mb-3 flex flex-wrap gap-2">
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

      {/* Pencarian + filter stok menipis */}
      <div className="mb-3 flex gap-2">
        <div className="relative flex-1">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2" style={{ color: "var(--rbm-muted)" }} />
          <input
            className="t-input !pl-9"
            placeholder={t("Cari nama/SKU/lokasi...", "Search name/SKU/location...")}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <button
          className={`t-btn !h-10 !px-3 ${lowOnly ? "t-btn-amber" : "t-btn-outline"}`}
          onClick={() => setLowOnly((v) => !v)}
          title={t("Hanya stok menipis", "Low stock only")}
        >
          <TriangleAlert size={15} />
          {lowCount > 0 ? lowCount : ""}
        </button>
      </div>

      <div className="mb-4 flex items-center justify-between gap-2">
        <button className="t-btn t-btn-blue" onClick={openCreate}>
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
                  const low = r.minStock > 0 && r.stock <= r.minStock;
                  return (
                    <tr key={r.id}>
                      <td>
                        {r.name}
                        {r.sku ? (
                          <span className="ml-1 text-[12px]" style={{ color: "var(--rbm-muted)" }}>
                            #{r.sku}
                          </span>
                        ) : null}
                        {r.storage ? (
                          <div className="text-[11px]" style={{ color: "var(--rbm-muted)" }}>
                            {t("Lokasi", "Location")}: {r.storage}
                            {r.storageSub ? ` / ${r.storageSub}` : ""}
                          </div>
                        ) : null}
                      </td>
                      <td>
                        <span className="t-badge" style={{ background: badge.bg, color: badge.fg }}>
                          {badge.label}
                        </span>
                      </td>
                      <td className="t-num" style={{ textAlign: "right" }}>
                        {r.stock} {r.unit}
                        {low ? (
                          <div className="text-[10.5px]" style={{ color: "#e8590c" }}>
                            {t("min", "min")} {r.minStock}
                          </div>
                        ) : null}
                      </td>
                      <td className="t-num" style={{ textAlign: "right" }}>
                        {formatIDR(r.price)}
                      </td>
                      <td>
                        <div className="flex items-center gap-1">
                          <button
                            className="t-btn t-btn-icon"
                            style={{ color: "#2b8a3e" }}
                            onClick={() => {
                              setStockFor(r);
                              setStockKind("IN");
                              setStockQty("");
                              setStockNote("");
                              setStockError("");
                            }}
                            title={t("Stok masuk", "Stock in")}
                            aria-label={t("Stok masuk", "Stock in")}
                          >
                            <ArrowDownToLine size={15} />
                          </button>
                          <button
                            className="t-btn t-btn-icon"
                            style={{ color: "#e8590c" }}
                            onClick={() => {
                              setStockFor(r);
                              setStockKind("OUT");
                              setStockQty("");
                              setStockNote("");
                              setStockError("");
                            }}
                            title={t("Stok keluar", "Stock out")}
                            aria-label={t("Stok keluar", "Stock out")}
                          >
                            <ArrowUpFromLine size={15} />
                          </button>
                          <button
                            className="t-btn t-btn-icon"
                            style={{ color: "var(--rbm-muted)" }}
                            onClick={() => setHistFor(r)}
                            title={t("Riwayat", "History")}
                            aria-label={t("Riwayat", "History")}
                          >
                            <History size={15} />
                          </button>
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
                              if (window.confirm(t(`Hapus "${r.name}"?`, `Delete "${r.name}"?`))) {
                                deleteItem(r.id);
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
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ===== Modal tambah / ubah item ===== */}
      {modalOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ background: "rgba(6,14,26,.55)" }}>
          <div className="t-card w-full max-w-sm">
            <form className="px-6 py-6" onSubmit={submit}>
              <h2 className="t-card-title mb-4">{editing ? t("Ubah Item", "Edit Item") : t("Tambah Item", "Add Item")}</h2>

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
                <div>
                  <label className="t-label" htmlFor="item-min">
                    {t("Stok min", "Min stock")}
                  </label>
                  <input
                    id="item-min"
                    className="t-input t-num"
                    inputMode="numeric"
                    placeholder="0"
                    value={form.minStock}
                    onChange={(e) => setForm({ ...form, minStock: e.target.value })}
                  />
                </div>
                <div>
                  <label className="t-label" htmlFor="item-unit">
                    {t("Satuan", "Unit")}
                  </label>
                  <input
                    id="item-unit"
                    className="t-input"
                    placeholder="pcs"
                    value={form.unit}
                    onChange={(e) => setForm({ ...form, unit: e.target.value })}
                  />
                </div>
              </div>

              <label className="t-label mt-3" htmlFor="item-storage">
                {t("Lokasi penyimpanan", "Storage location")}
              </label>
              <div className="grid grid-cols-2 gap-3">
                <input
                  id="item-storage"
                  className="t-input"
                  placeholder={t("Rak / lemari", "Shelf / cabinet")}
                  value={form.storage}
                  onChange={(e) => setForm({ ...form, storage: e.target.value })}
                />
                <input
                  className="t-input"
                  placeholder={t("Sub-lokasi", "Sub-location")}
                  value={form.storageSub}
                  onChange={(e) => setForm({ ...form, storageSub: e.target.value })}
                />
              </div>

              {formError ? (
                <div
                  className="mb-3 mt-3 rounded px-3 py-2 text-[13.5px]"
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

      {/* ===== Modal stok masuk/keluar ===== */}
      {stockFor ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ background: "rgba(6,14,26,.55)" }}>
          <div className="t-card w-full max-w-sm">
            <form className="px-6 py-6" onSubmit={submitStock}>
              <h2 className="t-card-title mb-1">
                {stockKind === "IN" ? t("Stok Masuk", "Stock In") : t("Stok Keluar", "Stock Out")}
              </h2>
              <p className="mb-4 text-[13px]" style={{ color: "var(--rbm-muted)" }}>
                {stockFor.name} — {t("stok saat ini", "current stock")}: {stockFor.stock} {stockFor.unit}
              </p>

              <div className="rbm-btn-group mb-3">
                <button
                  type="button"
                  className={`rbm-btn ${stockKind === "IN" ? "rbm-teal" : "rbm-dots"}`}
                  onClick={() => setStockKind("IN")}
                >
                  {t("Masuk", "In")}
                </button>
                <button
                  type="button"
                  className={`rbm-btn ${stockKind === "OUT" ? "rbm-red" : "rbm-dots"}`}
                  onClick={() => setStockKind("OUT")}
                >
                  {t("Keluar", "Out")}
                </button>
              </div>

              <label className="t-label" htmlFor="stock-qty">
                {t("Jumlah", "Quantity")}
                <span className="t-req">*</span>
              </label>
              <input
                id="stock-qty"
                className="t-input mb-3 t-num"
                inputMode="numeric"
                placeholder="0"
                value={stockQty}
                onChange={(e) => setStockQty(e.target.value)}
                required
              />

              <label className="t-label" htmlFor="stock-note">
                {t("Keterangan", "Note")}
              </label>
              <input
                id="stock-note"
                className="t-input mb-4"
                placeholder={stockKind === "IN" ? t("Contoh: Restock supplier", "e.g. Supplier restock") : t("Contoh: Dipakai servis INV-...", "e.g. Used for INV-...")}
                value={stockNote}
                onChange={(e) => setStockNote(e.target.value)}
              />

              {stockError ? (
                <div
                  className="mb-4 rounded px-3 py-2 text-[13.5px]"
                  style={{ background: "rgba(214,57,57,.12)", color: "var(--c-neg)", border: "1px solid rgba(214,57,57,.35)" }}
                >
                  {stockError}
                </div>
              ) : null}

              <div className="flex gap-2">
                <button type="button" className="t-btn t-btn-outline flex-1" onClick={() => setStockFor(null)}>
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

      {/* ===== Modal riwayat pergerakan ===== */}
      {histFor ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ background: "rgba(6,14,26,.55)" }}>
          <div className="t-card w-full max-w-sm">
            <div className="px-6 py-6">
              <h2 className="t-card-title mb-1">{t("Riwayat Stok", "Stock History")}</h2>
              <p className="mb-3 text-[13px]" style={{ color: "var(--rbm-muted)" }}>
                {histFor.name}
              </p>
              <div className="max-h-[300px] overflow-y-auto">
                {listMovements(histFor.id).length === 0 ? (
                  <div className="t-empty">{t("Belum ada pergerakan stok", "No stock movements yet")}</div>
                ) : (
                  <div className="grid grid-cols-1 gap-2">
                    {listMovements(histFor.id).map((m) => (
                      <div key={m.id} className="flex items-center justify-between gap-2 rounded border px-3 py-2" style={{ borderColor: "var(--rbm-border)" }}>
                        <div className="min-w-0">
                          <div className="text-[13px]">
                            <span style={{ color: m.kind === "IN" ? "#2b8a3e" : "#e8590c", fontWeight: 600 }}>
                              {m.kind === "IN" ? "+" : "-"}
                              {m.qty} {t("unit", "unit")}
                            </span>{" "}
                            {m.note ? <span style={{ color: "var(--rbm-muted)" }}>— {m.note}</span> : null}
                          </div>
                          <div className="text-[11px]" style={{ color: "var(--rbm-muted)" }}>
                            {formatDateTime(m.createdAt)}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <button className="t-btn t-btn-outline mt-4 w-full" style={{ justifyContent: "center" }} onClick={() => setHistFor(null)}>
                {t("Tutup", "Close")}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

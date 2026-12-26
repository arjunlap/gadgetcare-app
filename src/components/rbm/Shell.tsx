import { useState } from "react";
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  Cloud,
  CloudOff,
  Home,
  Menu,
  Moon,
  RefreshCw,
  Settings,
  Sun,
  TriangleAlert,
  Users,
  Wallet,
  Warehouse,
  Wrench,
} from "lucide-react";
import { useLang } from "../../lib/i18n";
import { useSyncState, type SyncState } from "../../lib/sync";
import { GCMark } from "./GCMark";

export type ViewKey = "dashboard" | "service" | "kas" | "items" | "customers" | "settings";

const MENU: { key: ViewKey; icon: typeof Home; id: string; en: string }[] = [
  { key: "dashboard", icon: Home, id: "Dashboard", en: "Dashboard" },
  { key: "service", icon: Wrench, id: "Servis", en: "Service" },
  { key: "kas", icon: Wallet, id: "Kas", en: "Cash" },
  { key: "items", icon: Warehouse, id: "Gudang", en: "Warehouse" },
  { key: "customers", icon: Users, id: "Pelanggan", en: "Customers" },
  { key: "settings", icon: Settings, id: "Pengaturan", en: "Settings" },
];

function syncChipStyle(s: SyncState): { bg: string; fg: string; label: string; icon: typeof Cloud } {
  switch (s.status) {
    case "syncing":
      return { bg: "rgba(32,107,196,.15)", fg: "#206bc4", label: "Sinkron", icon: RefreshCw };
    case "ok":
      return { bg: "rgba(47,158,68,.15)", fg: "#2b8a3e", label: "Tersinkron", icon: Cloud };
    case "offline":
      return { bg: "rgba(102,115,130,.15)", fg: "#667382", label: s.pending > 0 ? `${s.pending} tertunda` : "Offline", icon: CloudOff };
    case "error":
      return { bg: "rgba(214,57,57,.15)", fg: "#c92a2a", label: "Gagal sinkron", icon: TriangleAlert };
    case "unconfigured":
      return { bg: "rgba(102,115,130,.15)", fg: "#667382", label: "Mode lokal", icon: Cloud };
    default:
      return s.pending > 0
        ? { bg: "rgba(245,159,0,.15)", fg: "#e8590c", label: `${s.pending} tertunda`, icon: ArrowUpFromLine }
        : { bg: "rgba(102,115,130,.12)", fg: "#667382", label: "Lokal", icon: ArrowDownToLine };
  }
}

/**
 * Shell aplikasi setelah login — replika AppShell web asli:
 * topbar (menu hamburger + nama user + bahasa + tema + status sinkron
 * + avatar) dan sidebar drawer bergaya t-sidebar (brand GC + menu modul).
 * Konten modul dirender oleh App sesuai view aktif.
 */
export default function Shell({
  user,
  onLogout,
  children,
}: {
  user: { id: string; email: string; name: string; role: string };
  onLogout: () => void;
  children: (view: ViewKey) => React.ReactNode;
}) {
  const { t, lang, setLang } = useLang();
  const sync = useSyncState();
  const [view, setView] = useState<ViewKey>("dashboard");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [theme, setTheme] = useState<"dark" | "light">(
    document.documentElement.classList.contains("dark") ? "dark" : "light",
  );

  const toggleTheme = () => {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    document.documentElement.classList.toggle("dark", next === "dark");
  };

  const go = (v: ViewKey) => {
    setView(v);
    setDrawerOpen(false);
  };

  const roleLabel =
    user.role === "OWNER"
      ? t("Administrator", "Administrator")
      : user.role.charAt(0) + user.role.slice(1).toLowerCase();

  const chip = syncChipStyle(sync);
  const ChipIcon = chip.icon;

  return (
    <div className="flex h-full" style={{ background: "var(--rbm-bg)", color: "var(--rbm-text)" }}>
      {/* ===== Sidebar drawer (mobile-first, seperti web ≤1024px) ===== */}
      {drawerOpen ? (
        <div
          className="fixed inset-0 z-30"
          style={{ background: "rgba(6,14,26,.55)" }}
          onClick={() => setDrawerOpen(false)}
        />
      ) : null}
      <aside
        className={`t-sidebar fixed inset-y-0 left-0 z-40 flex w-[240px] flex-col transition-transform ${
          drawerOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex items-center gap-3 px-4 py-4">
          <GCMark size={36} />
          <div className="min-w-0">
            <div className="truncate text-[15px] font-bold leading-tight">GadgetCare</div>
            <div className="truncate text-[11px]" style={{ color: "var(--rbm-muted)" }}>
              Repair Business Management
            </div>
          </div>
        </div>
        <nav className="t-nav flex-1 overflow-y-auto px-2 py-2">
          {MENU.map((m) => {
            const Icon = m.icon;
            return (
              <button
                key={m.key}
                className={`t-menu-link ${view === m.key ? "active" : ""}`}
                onClick={() => go(m.key)}
              >
                <Icon size={16} />
                <span className="truncate">{t(m.id, m.en)}</span>
              </button>
            );
          })}
          <div className="my-2 border-t" style={{ borderColor: "var(--rbm-border)" }} />
          <button className="t-menu-link" onClick={onLogout}>
            {t("Keluar", "Sign out")}
          </button>
        </nav>
        <div className="px-4 py-3 text-[11px]" style={{ color: "var(--rbm-muted)" }}>
          Copyright © 2026 GadgetCare · v0.1.3
        </div>
      </aside>

      {/* ===== Area utama ===== */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header
          className="sticky top-0 z-20 flex h-[60px] shrink-0 items-center justify-between gap-3 border-b px-4"
          style={{ borderColor: "var(--rbm-border)", background: "var(--rbm-bg)" }}
        >
          <div className="flex min-w-0 items-center gap-3">
            <button
              className="t-btn t-btn-outline !h-9 !w-9 !p-0"
              onClick={() => setDrawerOpen(true)}
              aria-label={t("Buka menu", "Open menu")}
            >
              <Menu size={18} />
            </button>
            <span className="truncate text-[18px] font-bold">{user.name}</span>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {/* Chip status sinkronisasi */}
            <button
              className="t-btn !h-8 !max-w-[150px] !px-2.5 !text-[12px]"
              style={{ background: chip.bg, color: chip.fg, border: `1px solid ${chip.fg}33` }}
              onClick={() => go("settings")}
              title={sync.message || t("Status sinkronisasi", "Sync status")}
            >
              <ChipIcon
                size={14}
                className={sync.status === "syncing" ? "animate-spin" : undefined}
              />
              <span className="truncate">{chip.label}</span>
            </button>
            <div className="flex items-center gap-1">
              <button
                className={`t-btn !h-8 !px-2.5 !text-[12.5px] ${lang === "id" ? "!bg-[#206bc4] !text-white" : ""}`}
                style={lang === "id" ? undefined : { color: "var(--rbm-muted)" }}
                onClick={() => setLang("id")}
                title="Bahasa Indonesia"
              >
                ID
              </button>
              <button
                className={`t-btn !h-8 !px-2.5 !text-[12.5px] ${lang === "en" ? "!bg-[#206bc4] !text-white" : ""}`}
                style={lang === "en" ? undefined : { color: "var(--rbm-muted)" }}
                onClick={() => setLang("en")}
                title="English"
              >
                EN
              </button>
            </div>
            <button
              onClick={toggleTheme}
              className="t-btn t-btn-outline !h-9 !w-9 !p-0"
              aria-label={theme === "dark" ? t("Mode terang", "Light mode") : t("Mode gelap", "Dark mode")}
            >
              {theme === "dark" ? <Sun size={17} /> : <Moon size={17} />}
            </button>
            <span
              className="flex h-9 w-9 items-center justify-center rounded-full text-[14px] font-bold text-white"
              style={{ background: "linear-gradient(135deg,#206bc4,#4d9eff)" }}
              title={`${user.name} — ${roleLabel}`}
            >
              {user.name.charAt(0).toUpperCase()}
            </span>
          </div>
        </header>

        <main className="min-h-0 flex-1 overflow-y-auto px-4 py-4">{children(view)}</main>
      </div>
    </div>
  );
}

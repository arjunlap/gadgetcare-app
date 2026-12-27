import { Suspense, lazy, useCallback, useEffect, useState } from "react";
import { useLang } from "./lib/i18n";
import { ApiError, logout as apiLogout, me, type SessionUser } from "./lib/api";
import { hasLocalData, initRemote, loadAll, migrateLocalToServer, resetStoreMemory, serverLooksEmpty } from "./lib/remote-store";
import ServerSetupView from "./components/rbm/ServerSetupView";
import { GCMark } from "./components/rbm/GCMark";

/* v0.1.8: modul dimuat malas (lazy) — bundle awal lebih kecil, boot lebih
   cepat di perangkat low-end; tiap modul di-split Vite otomatis */
const LoginView = lazy(() => import("./components/rbm/LoginView"));
const Shell = lazy(() => import("./components/rbm/Shell"));
const DashboardView = lazy(() => import("./components/rbm/DashboardView"));
const ServiceView = lazy(() => import("./components/rbm/ServiceView"));
const KasView = lazy(() => import("./components/rbm/KasView"));
const ItemsView = lazy(() => import("./components/rbm/ItemsView"));
const CustomersView = lazy(() => import("./components/rbm/CustomersView"));
const ReportsView = lazy(() => import("./components/rbm/ReportsView"));
const BillsView = lazy(() => import("./components/rbm/BillsView"));
const SettingsView = lazy(() => import("./components/rbm/SettingsView"));

/* macOS titlebar overlay: butuh ruang tombol lampu lalu lintas */
const IS_MAC = typeof navigator !== "undefined" && /Macintosh|Mac OS X/i.test(navigator.userAgent);

type Route = "boot" | "connect" | "auth" | "app";

const MIGRATE_ASKED_KEY = "gc.migrate.asked";

/** Fallback Suspense — spinner kecil saat chunk modul dimuat. */
function ChunkFallback() {
  return (
    <div className="flex h-full items-center justify-center" style={{ background: "var(--rbm-bg)" }}>
      <div
        className="h-6 w-6 animate-spin rounded-full border-2 border-t-transparent"
        style={{ borderColor: "var(--rbm-link)", borderTopColor: "transparent" }}
      />
    </div>
  );
}

/**
 * Aplikasi native GadgetCare — MODE FULL ONLINE (v0.1.8).
 * Seluruh data hidup di server web GadgetCare (gadgetcare.vercel.app)
 * — akun dan data yang sama dengan web. UI tetap replika desain web
 * asli (design system RBM) yang dirender dari bundle aplikasi.
 * Tanpa koneksi, aplikasi menampilkan status offline dengan antrean
 * pengiriman ulang.
 *
 * v0.1.6: PENDAFTARAN DIKUNCI di aplikasi. Koneksi online memakai token
 * sesi (cookie rbm_session) dari server web, sehingga pembuatan akun
 * OWNER hanya lewat web GadgetCare (gadgetcare.vercel.app/signup);
 * aplikasi hanya menerima LOGIN.
 */
export default function App() {
  const { t } = useLang();
  const [route, setRoute] = useState<Route>("boot");
  const [bootError, setBootError] = useState("");
  const [user, setUser] = useState<SessionUser | null>(null);

  useEffect(() => {
    document.documentElement.classList.add("dark");
    void boot();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const maybeMigrate = useCallback(async () => {
    try {
      if (!hasLocalData()) return;
      const empty = await serverLooksEmpty();
      if (!empty) return;
      if (localStorage.getItem(MIGRATE_ASKED_KEY)) return;
      const goOn = window.confirm(
        t(
          "Data lama (mode offline) ditemukan di perangkat ini dan server masih kosong. Unggah data lama ke server agar tersinkron di semua perangkat?",
          "Old offline-mode data was found on this device and the server is still empty. Upload the old data to the server so it syncs across devices?",
        ),
      );
      localStorage.setItem(MIGRATE_ASKED_KEY, "1");
      if (!goOn) return;
      const n = await migrateLocalToServer();
      window.alert(
        t(
          `Selesai — ${n} record lama berhasil diunggah ke server.`,
          `Done — ${n} old records uploaded to the server.`,
        ),
      );
    } catch {
      /* migrasi bersifat opsional — gagal diabaikan */
    }
  }, [t]);

  const enterApp = useCallback((u: SessionUser) => {
    setUser(u);
    setRoute("app");
    initRemote();
    void loadAll().catch(() => undefined);
    window.setTimeout(() => void maybeMigrate(), 1500);
  }, [maybeMigrate]);

  async function boot() {
    try {
      const u = await me();
      if (!u) {
        setRoute("auth");
        return;
      }
      enterApp(u);
      await loadAll();
    } catch (err) {
      if (err instanceof ApiError && (err.kind === "network" || err.kind === "config")) {
        setBootError(err.message);
        setRoute("connect");
      } else {
        setRoute("auth");
      }
    }
  }

  const onLogin = useCallback(
    (u: { id: string; email: string; name: string; role: string }) => {
      enterApp(u as SessionUser);
    },
    [enterApp],
  );

  const onLogout = useCallback(() => {
    void apiLogout();
    resetStoreMemory();
    setUser(null);
    setRoute("auth");
  }, []);

  const renderView = useCallback(
    (view: "dashboard" | "service" | "kas" | "items" | "customers" | "reports" | "bills" | "settings") => {
      switch (view) {
        case "dashboard":
          return <DashboardView />;
        case "service":
          return <ServiceView />;
        case "kas":
          return <KasView />;
        case "items":
          return <ItemsView />;
        case "customers":
          return <CustomersView />;
        case "reports":
          return <ReportsView />;
        case "bills":
          return <BillsView />;
        case "settings":
          return <SettingsView onLogout={onLogout} />;
        default:
          return null;
      }
    },
    [onLogout],
  );

  const page = (() => {
    if (route === "boot") {
      return (
        <div className="flex h-full items-center justify-center" style={{ background: "var(--rbm-bg)" }}>
          <div className="flex flex-col items-center gap-3">
            <GCMark size={56} />
            <div
              className="h-6 w-6 animate-spin rounded-full border-2 border-t-transparent"
              style={{ borderColor: "var(--rbm-link)", borderTopColor: "transparent" }}
            />
            <p className="text-sm" style={{ color: "var(--rbm-muted)" }}>
              {t("Menghubungkan ke server...", "Connecting to the server...")}
            </p>
          </div>
        </div>
      );
    }

    if (route === "connect") {
      return (
        <ServerSetupView
          initialError={bootError}
          onConnected={() => {
            setBootError("");
            void boot();
          }}
        />
      );
    }

    if (route === "auth") {
      return <LoginView onLogin={onLogin} />;
    }

    return (
      <Shell user={user!} onLogout={onLogout}>
        {renderView}
      </Shell>
    );
  })();

  return (
    <div className={IS_MAC ? "gc-mac" : undefined}>
      <Suspense fallback={<ChunkFallback />}>{page}</Suspense>
    </div>
  );
}

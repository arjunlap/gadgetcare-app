import { useCallback, useEffect, useState } from "react";
import { useLang } from "./lib/i18n";
import { ApiError, bootstrap, getToken, logout as apiLogout, me, type SessionUser } from "./lib/api";
import { getServerUrl } from "./lib/config";
import { hasLocalData, initRemote, loadAll, migrateLocalToServer, resetStoreMemory } from "./lib/remote-store";
import LoginView from "./components/rbm/LoginView";
import SignupView from "./components/rbm/SignupView";
import ServerSetupView from "./components/rbm/ServerSetupView";
import Shell, { type ViewKey } from "./components/rbm/Shell";
import DashboardView from "./components/rbm/DashboardView";
import ServiceView from "./components/rbm/ServiceView";
import KasView from "./components/rbm/KasView";
import ItemsView from "./components/rbm/ItemsView";
import CustomersView from "./components/rbm/CustomersView";
import SettingsView from "./components/rbm/SettingsView";
import { GCMark } from "./components/rbm/GCMark";

type Route = "boot" | "connect" | "auth" | "auth-signup" | "app";

const MIGRATE_ASKED_KEY = "gc.migrate.asked";

/**
 * Aplikasi native GadgetCare — MODE FULL ONLINE (v0.1.4).
 * UI tetap replika desain web asli (design system RBM) yang dirender dari
 * bundle aplikasi, tetapi seluruh data (akun, servis, kas, gudang,
 * pelanggan) hidup di GadgetCare Server: semua operasi langsung ke server,
 * dan perubahan perangkat lain masuk otomatis. Tanpa koneksi, aplikasi
 * menampilkan status offline dengan antrean pengiriman ulang.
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
      const res = await bootstrap();
      const empty = Object.values(res.data ?? {}).every((list) => !Array.isArray(list) || list.length === 0);
      if (!empty) return;
      if (localStorage.getItem(MIGRATE_ASKED_KEY)) return;
      const goOn = window.confirm(
        t(
          "Data lama (mode offline) ditemukan di perangkat ini dan server Anda masih kosong. Unggah data lama ke server agar tersinkron di semua perangkat?",
          "Old offline-mode data was found on this device and your server is still empty. Upload the old data to the server so it syncs across devices?",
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
    const base = getServerUrl();
    if (!base) {
      setRoute("connect");
      return;
    }
    const token = getToken();
    if (!token) {
      setRoute("auth");
      return;
    }
    try {
      const u = await me();
      if (!u) {
        setRoute("auth");
        return;
      }
      enterApp(u);
      await loadAll();
    } catch (err) {
      if (err instanceof ApiError && err.kind === "network") {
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
    (view: ViewKey) => {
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
        case "settings":
          return <SettingsView onLogout={onLogout} />;
        default:
          return null;
      }
    },
    [onLogout],
  );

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
          const token = getToken();
          if (token) void boot();
          else setRoute("auth");
        }}
      />
    );
  }

  if (route === "auth") {
    return <LoginView onLogin={onLogin} goSignup={() => setRoute("auth-signup")} />;
  }

  if (route === "auth-signup") {
    return <SignupView onRegistered={onLogin} goLogin={() => setRoute("auth")} />;
  }

  return (
    <Shell user={user!} onLogout={onLogout}>
      {renderView}
    </Shell>
  );
}

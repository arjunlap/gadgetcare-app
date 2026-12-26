import { useCallback, useEffect, useState } from "react";
import { useLang } from "./lib/i18n";
import { getSession, logout as dbLogout, type SessionUser } from "./lib/local-db";
import { initSync, syncNow } from "./lib/sync";
import LoginView from "./components/rbm/LoginView";
import SignupView from "./components/rbm/SignupView";
import Shell, { type ViewKey } from "./components/rbm/Shell";
import DashboardView from "./components/rbm/DashboardView";
import ServiceView from "./components/rbm/ServiceView";
import KasView from "./components/rbm/KasView";
import ItemsView from "./components/rbm/ItemsView";
import CustomersView from "./components/rbm/CustomersView";
import SettingsView from "./components/rbm/SettingsView";
import { GCMark } from "./components/rbm/GCMark";

type Route = "boot" | "auth" | "auth-signup" | "app";

/**
 * Aplikasi native GadgetCare — 100% offline.
 * UI direplikasi dari desain web asli (design system RBM) dan dirender
 * sepenuhnya dari bundle aplikasi, tanpa memuat halaman web.
 * Data (akun, servis, kas, gudang, pelanggan) tersimpan di perangkat
 * (localStorage) melalui lib/local-db.ts dan disinkronkan ke server
 * (lib/sync.ts) saat online — offline-first.
 */
export default function App() {
  const { t } = useLang();
  const [route, setRoute] = useState<Route>("boot");
  const [user, setUser] = useState<SessionUser | null>(null);

  useEffect(() => {
    // Tema default mengikuti web asli: gelap.
    document.documentElement.classList.add("dark");
    // Mesin sinkronisasi (push/pull otomatis saat online).
    initSync();
    const session = getSession();
    if (session) {
      setUser(session);
      setRoute("app");
      void syncNow(false);
    } else {
      setRoute("auth");
    }
  }, []);

  const onLogin = useCallback((u: { id: string; email: string; name: string; role: string }) => {
    setUser(u as SessionUser);
    setRoute("app");
  }, []);

  const onLogout = useCallback(() => {
    dbLogout();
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
            {t("Memuat GadgetCare...", "Loading GadgetCare...")}
          </p>
        </div>
      </div>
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

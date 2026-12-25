import { useCallback, useEffect, useState } from "react";
import { clearServerUrl, getServerUrl, setServerUrl } from "./lib/config";
import { logout, me, type SessionUser } from "./lib/api";
import Login from "./pages/Login";
import Register from "./pages/Register";
import Dashboard from "./pages/Dashboard";
import Settings from "./pages/Settings";
import WebViewOverlay from "./components/WebViewOverlay";

type View = "boot" | "setup" | "login" | "register" | "dashboard" | "settings";

function BootScreen() {
  return (
    <div className="flex min-h-full items-center justify-center">
      <div className="flex flex-col items-center gap-3">
        <div className="flex h-14 w-14 animate-pulse items-center justify-center rounded-2xl bg-gradient-to-br from-accent2 to-accent text-2xl font-black text-slate-900">
          G
        </div>
        <p className="text-sm text-slate-400">Menghubungkan ke server...</p>
      </div>
    </div>
  );
}

export default function App() {
  const [view, setView] = useState<View>("boot");
  const [user, setUser] = useState<SessionUser | null>(null);
  const [serverUrl, setServerUrlState] = useState("");
  const [loginEmail, setLoginEmail] = useState("");
  const [web, setWeb] = useState<{ url: string; title: string } | null>(null);

  useEffect(() => {
    const url = getServerUrl();
    setServerUrlState(url);
    if (!url) {
      setView("setup");
      return;
    }
    me()
      .then((u) => {
        setUser(u);
        setView(u ? "dashboard" : "login");
      })
      .catch(() => setView("login"));
  }, []);

  const saveServer = useCallback((url: string) => {
    setServerUrl(url);
    setServerUrlState(url);
    setView("login");
  }, []);

  const resetServer = useCallback(() => {
    clearServerUrl();
    setServerUrlState("");
    setView("setup");
  }, []);

  const openWeb = useCallback((path: string, title: string) => {
    setWeb({ url: `${getServerUrl()}${path}`, title });
  }, []);

  const onLogout = useCallback(async () => {
    await logout();
    setUser(null);
    setView("login");
  }, []);

  if (web) {
    return (
      <WebViewOverlay url={web.url} title={web.title} onClose={() => setWeb(null)} />
    );
  }

  switch (view) {
    case "boot":
      return <BootScreen />;
    case "setup":
      return <Settings mode="setup" currentUrl={serverUrl} onSave={saveServer} />;
    case "login":
      return (
        <Login
          initialEmail={loginEmail}
          onLoggedIn={(u) => {
            setUser(u);
            setView("dashboard");
          }}
          goRegister={() => setView("register")}
          goSettings={() => setView("settings")}
        />
      );
    case "register":
      return (
        <Register
          onDone={(email) => {
            setLoginEmail(email);
            setView("login");
          }}
          goLogin={() => setView("login")}
          goSettings={() => setView("settings")}
        />
      );
    case "settings":
      return (
        <Settings
          mode="settings"
          currentUrl={serverUrl}
          onSave={saveServer}
          onReset={resetServer}
          goBack={() => setView(user ? "dashboard" : "login")}
        />
      );
    case "dashboard":
      if (!user) return <BootScreen />;
      return (
        <Dashboard
          user={user}
          serverUrl={serverUrl}
          onLogout={() => void onLogout()}
          onOpenWeb={openWeb}
          goSettings={() => setView("settings")}
        />
      );
    default:
      return <BootScreen />;
  }
}

import { useCallback, useEffect, useState } from "react";
import { getServerUrl } from "./lib/config";
import Settings from "./pages/Settings";

type View = "boot" | "setup" | "open";

function BootScreen({ text }: { text: string }) {
  return (
    <div className="flex min-h-full items-center justify-center">
      <div className="flex flex-col items-center gap-3">
        <div className="flex h-14 w-14 animate-pulse items-center justify-center rounded-2xl bg-gradient-to-br from-accent2 to-accent text-2xl font-black text-slate-900">
          G
        </div>
        <p className="text-sm text-slate-400">{text}</p>
      </div>
    </div>
  );
}

/**
 * Thin launcher shell.
 *
 * First run  : asks for the GadgetCare web server URL (once, stored locally).
 * After that : the ORIGINAL GadgetCare web UI is loaded directly in the
 * window (window.location.replace), so login, dashboard and every module
 * (POS/Repair/Warehouse/Reports) look and behave exactly like the web app
 * - no custom wrapper UI, session cookies stay first-party.
 */
export default function App() {
  const [view, setView] = useState<View>("boot");
  const [serverUrl, setServerUrlState] = useState("");

  useEffect(() => {
    if (getServerUrl()) {
      setView("open");
    } else {
      setView("setup");
    }
  }, []);

  useEffect(() => {
    if (view !== "open") return;
    const url = serverUrl || getServerUrl();
    if (!url) {
      setView("setup");
      return;
    }
    const t = window.setTimeout(() => window.location.replace(url), 80);
    return () => window.clearTimeout(t);
  }, [view, serverUrl]);

  const openServer = useCallback((url: string) => {
    setServerUrlState(url); // URL already persisted by Settings.save()
    setView("open");
  }, []);

  if (view === "setup") {
    return <Settings mode="setup" currentUrl={serverUrl} onSave={openServer} />;
  }

  return <BootScreen text={view === "open" ? "Membuka GadgetCare..." : "Menghubungkan..."} />;
}

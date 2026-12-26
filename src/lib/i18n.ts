import { useEffect, useState } from "react";

/* i18n ringkas — API kompatibel dengan web asli (useLang: t / tx / lang / setLang) */

export type LStr = { id: string; en: string };
type Lang = "id" | "en";

const KEY = "rbm-lang";
let current: Lang = "id";
try {
  current = (localStorage.getItem(KEY) as Lang) || "id";
} catch {
  /* ignore */
}

const listeners = new Set<() => void>();

export function useLang() {
  const [, force] = useState(0);
  useEffect(() => {
    const l = () => force((v) => v + 1);
    listeners.add(l);
    return () => {
      listeners.delete(l);
    };
  }, []);
  return {
    lang: current,
    setLang: (l: Lang) => {
      current = l;
      try {
        localStorage.setItem(KEY, l);
      } catch {
        /* ignore */
      }
      listeners.forEach((f) => f());
    },
    /** t("Teks Indonesia", "English text") */
    t: (id: string, en: string) => (current === "en" ? en : id),
    /** tx({ id: "...", en: "..." }) */
    tx: (s: LStr) => (current === "en" ? s.en : s.id),
  };
}

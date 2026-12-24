import { createContext, useContext, useState, type ReactNode } from "react";

export type Lang = "zh" | "en";

type LanguageContextValue = {
  lang: Lang;
  setLang: (l: Lang) => void;
  toggleLang: () => void;
  t: (zh: string, en: string) => string;
};

const LanguageContext = createContext<LanguageContextValue>({
  lang: "zh",
  setLang: () => {},
  toggleLang: () => {},
  t: (zh) => zh,
});

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [lang, setLang] = useState<Lang>(() => {
    if (typeof window === "undefined") return "zh";
    const saved = window.localStorage?.getItem("geoproof-lang");
    return saved === "en" ? "en" : "zh";
  });

  const update = (next: Lang) => {
    setLang(next);
    try {
      window.localStorage?.setItem("geoproof-lang", next);
    } catch {
      /* ignore storage errors */
    }
  };

  const toggleLang = () => update(lang === "zh" ? "en" : "zh");
  const t = (zh: string, en: string) => (lang === "zh" ? zh : en);

  return (
    <LanguageContext.Provider value={{ lang, setLang: update, toggleLang, t }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLang() {
  return useContext(LanguageContext);
}

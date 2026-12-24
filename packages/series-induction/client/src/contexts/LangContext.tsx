import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { Lang, translations } from "@/lib/i18n";

interface LangContextType {
  lang: Lang;
  t: typeof translations.en;
  toggleLang: () => void;
  setLang: (lang: Lang) => void;
}

const LangContext = createContext<LangContextType>({
  lang: "zh",
  t: translations.zh as unknown as typeof translations.en,
  toggleLang: () => {},
  setLang: () => {},
});

export function LangProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(() => {
    try {
      const hubLang = localStorage.getItem("mlh-lang");
      if (hubLang === "en" || hubLang === "zh") return hubLang;
      const saved = localStorage.getItem("series-studio-language");
      if (saved === "en" || saved === "zh") return saved;
      return "zh";
    } catch {
      return "zh";
    }
  });

  const setLang = (next: Lang) => setLangState(next);

  useEffect(() => {
    document.documentElement.lang = lang === "zh" ? "zh-Hant" : "en";
    try {
      localStorage.setItem("series-studio-language", lang);
      localStorage.setItem("mlh-lang", lang);
    } catch {
      /* Private browsing may disable storage. */
    }
  }, [lang]);

  return (
    <LangContext.Provider
      value={{
        lang,
        t: translations[lang] as unknown as typeof translations.en,
        toggleLang: () => setLangState(value => (value === "en" ? "zh" : "en")),
        setLang,
      }}
    >
      {children}
    </LangContext.Provider>
  );
}

export function useLang() {
  return useContext(LangContext);
}

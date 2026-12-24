import { createContext, useCallback, useContext, useEffect, useState } from 'react';

const LanguageContext = createContext({
  lang: 'zh',
  setLang: () => {},
  t: (zh) => zh,
});

const STORAGE_KEY = 'm2-trig-lang';

export function LanguageProvider({ children }) {
  const [lang, setLangState] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved === 'zh' || saved === 'en') return saved;
    } catch {
      /* private mode */
    }
    return 'zh';
  });

  const setLang = useCallback((next) => {
    setLangState(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang === 'zh' ? 'zh-Hant-HK' : 'en';
  }, [lang]);

  const t = useCallback((zh, en) => (lang === 'zh' ? zh : en), [lang]);

  return <LanguageContext.Provider value={{ lang, setLang, t }}>{children}</LanguageContext.Provider>;
}

export function useLang() {
  return useContext(LanguageContext);
}

"use client";

import * as React from "react";

export type AppLocale = "vi" | "en";

interface LanguageContextValue {
  locale: AppLocale;
  setLocale: (next: AppLocale) => void;
  toggleLocale: () => void;
  t: (vi: string, en: string) => string;
}

const LanguageContext = React.createContext<LanguageContextValue>({
  locale: "vi",
  setLocale: () => {},
  toggleLocale: () => {},
  t: (vi) => vi,
});

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [locale, setLocaleState] = React.useState<AppLocale>("vi");

  React.useEffect(() => {
    try {
      const saved = window.localStorage.getItem("nexus_locale");
      if (saved === "vi" || saved === "en") {
        setLocaleState(saved);
      }
    } catch {
      // ignore storage access issues
    }
  }, []);

  const setLocale = React.useCallback((next: AppLocale) => {
    setLocaleState(next);
    try {
      window.localStorage.setItem("nexus_locale", next);
    } catch {
      // ignore
    }
  }, []);

  const toggleLocale = React.useCallback(() => {
    setLocale(locale === "vi" ? "en" : "vi");
  }, [locale, setLocale]);

  const t = React.useCallback(
    (vi: string, en: string) => (locale === "en" ? en : vi),
    [locale]
  );

  const value = React.useMemo(
    () => ({ locale, setLocale, toggleLocale, t }),
    [locale, setLocale, toggleLocale, t]
  );

  return (
    <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>
  );
}

export function useLanguage() {
  return React.useContext(LanguageContext);
}

export function LangToggle() {
  const { locale, toggleLocale } = useLanguage();
  return (
    <button
      type="button"
      onClick={toggleLocale}
      aria-label={
        locale === "vi" ? "Chuyển ngôn ngữ sang Tiếng Anh" : "Switch language to Vietnamese"
      }
      title={locale === "vi" ? "Chuyển Tiếng Việt / English" : "Switch Vietnamese / English"}
      className="h-9 px-2.5 rounded-xl border bg-background hover:bg-accent text-xs font-extrabold tracking-wide flex items-center justify-center transition cursor-pointer"
    >
      {locale === "vi" ? "VI" : "EN"}
    </button>
  );
}

import { createContext, useContext, useState, useCallback, useEffect, startTransition, type ReactNode } from "react";
import translations, { type Language } from "@/i18n/translations";
import {
  DEFAULT_WORKING_STATIONS,
  applyStationCount,
  getLiveWorkingStations,
  readCachedStationCount,
} from "@/utils/stationCount";

interface LanguageContextType {
  language: Language;
  setLanguage: (lang: Language) => void;
  t: (key: string) => string;
  stationCount: number;
}

const LanguageContext = createContext<LanguageContextType | undefined>(undefined);

const SUPPORTED_LANGUAGES: Language[] = ["fr", "en", "es", "de", "ja", "it", "nl", "sv", "pt-BR", "pt", "pl", "zh-TW", "zh", "tr", "ru", "uk", "id", "ms", "th", "ar", "hi"];

const RTL_LANGUAGES: Language[] = ["ar"];

export function detectInitialLanguage(): Language {
  try {
    const stored = localStorage.getItem("radiosphere_language");
    if (stored && SUPPORTED_LANGUAGES.includes(stored as Language)) return stored as Language;
    const nav = navigator.language?.toLowerCase();
    for (const lang of SUPPORTED_LANGUAGES) {
      if (nav?.startsWith(lang.toLowerCase())) return lang;
    }
    return "en";
  } catch {
    return "en";
  }
}

export function LanguageProvider({ children }: { children: ReactNode }) {
  // Initialize to "en" to match SSG output and avoid React hydration mismatch
  // (#418/#423) which freezes the whole app. Real language is applied right
  // after hydration in the effect below.
  const [language, setLanguageState] = useState<Language>("en");
  const [stationCount, setStationCount] = useState<number>(DEFAULT_WORKING_STATIONS);

  useEffect(() => {
    const detected = detectInitialLanguage();
    if (detected !== "en") {
      // startTransition prevents React error #421 ("Suspense boundary
      // received an update before it finished hydrating") on slow WebViews
      // where the post-hydration setState would otherwise race the Suspense
      // boundary still hydrating lazy chunks.
      startTransition(() => setLanguageState(detected));
    }
  }, []);

  useEffect(() => {
    const cached = readCachedStationCount();
    if (cached !== null) {
      if (cached !== DEFAULT_WORKING_STATIONS) {
        startTransition(() => setStationCount(cached));
      }
      return;
    }
    const controller = new AbortController();
    void getLiveWorkingStations(controller.signal).then((live) => {
      if (!controller.signal.aborted && live !== DEFAULT_WORKING_STATIONS) {
        startTransition(() => setStationCount(live));
      }
    });
    return () => controller.abort();
  }, []);

  const setLanguage = useCallback((lang: Language) => {
    setLanguageState(lang);
    try { localStorage.setItem("radiosphere_language", lang); } catch {}
  }, []);

  // Update <html lang> and <dir> dynamically (RTL for Arabic)
  useEffect(() => {
    try {
      document.documentElement.lang = language;
      document.documentElement.dir = RTL_LANGUAGES.includes(language) ? "rtl" : "ltr";
    } catch {}
  }, [language]);

  const t = useCallback((key: string): string => {
    const raw = translations[language][key] ?? key;
    return applyStationCount(raw, stationCount, language);
  }, [language, stationCount]);

  return (
    <LanguageContext.Provider value={{ language, setLanguage, t, stationCount }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useTranslation() {
  const ctx = useContext(LanguageContext);
  if (!ctx) throw new Error("useTranslation must be used within LanguageProvider");
  return ctx;
}

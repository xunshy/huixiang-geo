"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { NextIntlClientProvider } from "next-intl";
import {
  LOCALE_COOKIE,
  Locale,
  messagesMap,
  normalizeLocale,
} from "@/i18n/config";

interface LocaleContextValue {
  locale: Locale;
  setLocale: (next: Locale) => void;
}

const LocaleContext = createContext<LocaleContextValue | null>(null);

export function useLocaleSwitcher(): LocaleContextValue {
  const ctx = useContext(LocaleContext);
  if (!ctx) {
    throw new Error("useLocaleSwitcher must be used inside I18nProvider");
  }
  return ctx;
}

export function I18nProvider({
  initialLocale,
  children,
}: {
  initialLocale: Locale;
  children: React.ReactNode;
}) {
  const [locale, setLocaleState] = useState<Locale | undefined>(undefined);

  useEffect(() => {
    // Keep the initial page usable on networks where Google Fonts is unavailable.
    const stylesheet = document.createElement("link");
    stylesheet.rel = "stylesheet";
    stylesheet.href =
      "https://fonts.googleapis.com/css2?family=Noto+Sans+SC:wght@400;500;700&family=Noto+Serif+SC:wght@600;700&display=swap";
    document.head.append(stylesheet);
    return () => stylesheet.remove();
  }, []);

  useEffect(() => {
    if (process.env.NEXT_PUBLIC_PAGES_EXPORT !== "1") return;
    const cookie = document.cookie
      .split("; ")
      .find((entry) => entry.startsWith(`${LOCALE_COOKIE}=`));
    const savedLocale = normalizeLocale(cookie?.slice(LOCALE_COOKIE.length + 1));
    // Restore the saved language after hydrating the statically rendered page.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLocaleState(savedLocale);
    document.documentElement.lang = savedLocale === "zh" ? "zh-CN" : "en";
    if (savedLocale !== initialLocale) {
      document.title = messagesMap[savedLocale].meta.title;
    }
  }, [initialLocale]);

  const setLocale = useCallback((next: Locale) => {
    setLocaleState(next);
    if (typeof document !== "undefined") {
      document.cookie = `${LOCALE_COOKIE}=${next}; path=/; max-age=31536000; SameSite=Lax`;
      document.documentElement.lang = next === "zh" ? "zh-CN" : "en";
      document.title = messagesMap[next].meta.title;
    }
  }, []);

  return (
    <LocaleContext.Provider value={{ locale: locale ?? initialLocale, setLocale }}>
      <NextIntlClientProvider
        locale={locale ?? initialLocale}
        messages={messagesMap[locale ?? initialLocale]}
        timeZone="Asia/Shanghai"
      >
        {children}
      </NextIntlClientProvider>
    </LocaleContext.Provider>
  );
}

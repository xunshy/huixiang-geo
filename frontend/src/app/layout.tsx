import type { Metadata } from "next";
import { cookies } from "next/headers";
import "./globals.css";
import { I18nProvider } from "@/components/I18nProvider";
import { ClickEffects } from "@/components/ClickEffects";
import {
  DEFAULT_LOCALE,
  LOCALE_COOKIE,
  messagesMap,
  normalizeLocale,
} from "@/i18n/config";

async function getInitialLocale() {
  if (process.env.NEXT_PUBLIC_PAGES_EXPORT === "1") return DEFAULT_LOCALE;
  const cookieStore = await cookies();
  return normalizeLocale(cookieStore.get(LOCALE_COOKIE)?.value);
}

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getInitialLocale();
  const meta = messagesMap[locale].meta;
  return {
    title: meta.title,
    description: meta.description,
  };
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const locale = await getInitialLocale();

  return (
    <html lang={locale === "zh" ? "zh-CN" : "en"}>
      <body>
        <ClickEffects />
        <I18nProvider initialLocale={locale}>{children}</I18nProvider>
      </body>
    </html>
  );
}

import type { Metadata } from "next";
import { cookies } from "next/headers";
import { Noto_Sans_SC, Noto_Serif_SC } from "next/font/google";
import "./globals.css";
import { I18nProvider } from "@/components/I18nProvider";
import {
  LOCALE_COOKIE,
  messagesMap,
  normalizeLocale,
} from "@/i18n/config";

const notoSansSc = Noto_Sans_SC({
  weight: ["400", "500", "700"],
  preload: false,
  display: "swap",
  variable: "--font-noto-sans-sc",
});

const notoSerifSc = Noto_Serif_SC({
  weight: ["600", "700"],
  preload: false,
  display: "swap",
  variable: "--font-noto-serif-sc",
});

export async function generateMetadata(): Promise<Metadata> {
  const cookieStore = await cookies();
  const locale = normalizeLocale(cookieStore.get(LOCALE_COOKIE)?.value);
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
  const cookieStore = await cookies();
  const locale = normalizeLocale(cookieStore.get(LOCALE_COOKIE)?.value);

  return (
    <html
      lang={locale === "zh" ? "zh-CN" : "en"}
      className={`${notoSansSc.variable} ${notoSerifSc.variable}`}
    >
      <body>
        <I18nProvider initialLocale={locale}>{children}</I18nProvider>
      </body>
    </html>
  );
}

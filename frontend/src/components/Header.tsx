"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { useLocaleSwitcher } from "@/components/I18nProvider";
import type { Locale } from "@/i18n/config";

export function Header() {
  const t = useTranslations("header");
  const { locale, setLocale } = useLocaleSwitcher();
  const pathname = usePathname();
  const isHome = pathname === "/";

  const showPreviews = isHome && process.env.NEXT_PUBLIC_PAGES_EXPORT !== "1";
  const detectHref = showPreviews ? "#detect" : "/detect";
  const reportHref = showPreviews ? "#report" : "/report";
  const planHref = showPreviews ? "#plan" : "/plan";
  const serviceHref = isHome ? "#service" : "/#service";

  return (
    <header className="sticky top-0 z-10 border-b border-rule bg-paper/92 backdrop-blur-md">
      <div className="wrap flex h-[60px] items-center gap-2 sm:gap-5 md:gap-7">
        <Link
          href="/"
          className="flex shrink-0 items-center gap-2 font-serif text-[17px] font-bold text-ink no-underline sm:text-[19px]"
        >
          <span
            aria-hidden="true"
            className="inline-block h-[18px] w-[18px] shrink-0 rounded-full bg-marker shadow-[inset_0_0_0_4px_#16213A]"
          />
          <span>{t("brandName")}</span>
        </Link>

        <nav
          aria-label={t("navLabel")}
          className="ml-auto hidden items-center gap-5 md:flex"
        >
          <Link
            href={detectHref}
            className="text-[15px] text-slate no-underline transition-colors hover:text-ink"
          >
            {t("navDetect")}
          </Link>
          <Link
            href={reportHref}
            className="text-[15px] text-slate no-underline transition-colors hover:text-ink"
          >
            {t("navReport")}
          </Link>
          <Link
            href={planHref}
            className="text-[15px] text-slate no-underline transition-colors hover:text-ink"
          >
            {t("navPlan")}
          </Link>
          <Link
            href={serviceHref}
            className="text-[15px] text-slate no-underline transition-colors hover:text-ink"
          >
            {t("navService")}
          </Link>
        </nav>

        <div className="ml-auto flex shrink-0 items-center gap-2 md:ml-0 md:gap-3">
          <select
            id="lang-select"
            name="lang"
            aria-label={t("langLabel")}
            value={locale}
            onChange={(e) => setLocale(e.target.value as Locale)}
            className="h-[34px] rounded-[8px] border border-rule bg-card px-2 text-[13px] font-medium text-ink focus:outline-2 focus:outline-cite focus:outline-offset-[-1px]"
          >
            <option value="zh">{t("langZh")}</option>
            <option value="en">{t("langEn")}</option>
          </select>

          <Link
            href={detectHref}
            className="btn shrink-0 whitespace-nowrap !px-3 !py-2 !text-[13px] sm:!px-3.5 sm:!py-2.5 sm:!text-[14px]"
          >
            <span className="sm:hidden">{t("ctaMobile")}</span>
            <span className="hidden sm:inline">{t("ctaDesktop")}</span>
          </Link>
        </div>
      </div>
    </header>
  );
}

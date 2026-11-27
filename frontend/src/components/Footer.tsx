"use client";

import { useTranslations } from "next-intl";

export function Footer() {
  const t = useTranslations("footer");

  return (
    <footer className="py-10 text-[13px] text-slate">
      <div className="wrap flex flex-wrap justify-between gap-4">
        <span>{t("left")}</span>
        <span>{t("right")}</span>
      </div>
    </footer>
  );
}

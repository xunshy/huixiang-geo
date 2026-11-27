"use client";

import { useLocale, useTranslations } from "next-intl";
import {
  REPORT_PLATFORMS,
  isCitationUnsupported,
  type PlatformId,
  type ReportContext,
  type ReportData,
} from "@/types/report";

interface CitationSourcesChartProps {
  report: ReportData;
  context: ReportContext;
  availablePlatforms?: readonly PlatformId[];
}

export function CitationSourcesChart({
  report,
  context,
  availablePlatforms,
}: CitationSourcesChartProps) {
  const t = useTranslations("reportPage");
  const locale = useLocale();
  const listSeparator = locale === "en" ? ", " : "、";
  const sources = report.citation_sources;
  const maxShare = Math.max(...sources.map((s) => s.share), 0.01);

  const platformName = (p: string) =>
    t.has(`platforms.${p}`) ? t(`platforms.${p}`) : p;

  const unsupportedPlatforms = report.meta.citation_unsupported_platforms ?? [];
  const presentPlatforms = (
    availablePlatforms && availablePlatforms.length > 0
      ? availablePlatforms
      : REPORT_PLATFORMS
  ).filter(
    (p) => report.by_platform[p] !== undefined || report.matrix[p] !== undefined,
  );
  const supportedNames = presentPlatforms
    .filter((p) => !isCitationUnsupported(p, unsupportedPlatforms))
    .map(platformName)
    .join(listSeparator);
  const unsupportedNames = unsupportedPlatforms
    .map(platformName)
    .join(listSeparator);

  return (
    <section
      aria-labelledby="sources-chart-heading"
      className="min-w-0 rounded-[14px] border border-rule bg-card px-[22px] py-5"
    >
      <h2 id="sources-chart-heading" className="mb-1 text-[17px] text-ink">
        {t("sources.title")}
      </h2>
      <p className="mb-3.5 text-[13px] text-slate">{t("sources.hint")}</p>

      <div className="grid gap-2.5 text-[14px]">
        {sources.length === 0 ? (
          <p className="rounded-[10px] border border-dashed border-rule px-4 py-6 text-center text-[13.5px] text-slate">
            {t("sources.empty")}
          </p>
        ) : (
          sources.map((item) => {
            const isOwn =
              Boolean(context.siteDomain) &&
              item.domain.toLowerCase() === context.siteDomain.toLowerCase();
            const pct = Math.round(item.share * 100);
            const widthPct = Math.min(100, Math.round((item.share / maxShare) * 100));

            return (
              <div
                key={item.domain}
                className="grid grid-cols-[minmax(0,10em)_1fr_2.8em] items-center gap-2.5 sm:grid-cols-[minmax(0,11.5em)_1fr_3em]"
              >
                <span className="flex flex-wrap items-center gap-1.5 break-words text-ink">
                  <span className={isOwn ? "font-medium" : ""}>{item.domain}</span>
                  {isOwn && (
                    <span className="rounded-full border border-[#e6cb3a] bg-marker px-2 py-[0.5px] text-[11px] font-medium text-ink">
                      {t("sources.ownBadge")}
                    </span>
                  )}
                </span>
                <span className="h-2.5 overflow-hidden rounded-full bg-[#EEF0F3]">
                  <i
                    aria-hidden="true"
                    style={{ width: `${widthPct}%` }}
                    className={
                      isOwn
                        ? "block h-full rounded-full bg-marker shadow-[inset_0_0_0_1px_#d9bd2a]"
                        : "block h-full rounded-full bg-cite"
                    }
                  />
                </span>
                <span className="num text-right text-slate">{pct}%</span>
              </div>
            );
          })
        )}
      </div>

      {supportedNames && (
        <p className="mt-4 border-t border-rule pt-3 text-[12.5px] text-slate">
          {unsupportedNames
            ? t("sources.note", {
                supported: supportedNames,
                unsupported: unsupportedNames,
              })
            : t("sources.noteAllSupported", { supported: supportedNames })}
        </p>
      )}
    </section>
  );
}

"use client";

import { useLocale, useTranslations } from "next-intl";
import type { ReportContext, ReportData } from "@/types/report";

interface MetricsOverviewProps {
  report: ReportData;
  context: ReportContext;
}

function pct(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return "—";
  }
  return `${Math.round(value * 100)}%`;
}

export function MetricsOverview({ report, context }: MetricsOverviewProps) {
  const t = useTranslations("reportPage");
  const locale = useLocale();
  const listSeparator = locale === "en" ? ", " : "、";
  const { metrics, meta } = report;
  const mentionedCount = Math.round(metrics.mention_rate * meta.answers);
  const posPct = Math.round(metrics.sentiment.positive * 100);
  const neuPct = Math.round(metrics.sentiment.neutral * 100);
  const negPct = Math.max(0, 100 - posPct - neuPct);
  const unsupportedPlatformNames = (meta.citation_unsupported_platforms ?? [])
    .map((p) => t(`platforms.${p}`))
    .join(listSeparator);

  return (
    <section aria-labelledby="metrics-overview-heading">
      <h2 id="metrics-overview-heading" className="sr-only">
        {t("metrics.sectionTitle")}
      </h2>

      {/* Primary 5-column KPI band matching prototype */}
      <div className="grid grid-cols-2 overflow-hidden rounded-[14px] border border-rule bg-card lg:grid-cols-[1.2fr_repeat(4,1fr)]">
        <div className="col-span-2 bg-ink px-[22px] py-5 text-white lg:col-span-1">
          <div className="text-[13px] text-[#B7C0D3]">
            {t("metrics.geoScore.label")}
          </div>
          <div className="num font-serif text-[49px] font-bold leading-[1.2]">
            {report.score}
          </div>
          <div className="mt-1 text-[12px] text-[#B7C0D3]">
            {context.industryTop3Avg > 0
              ? t("metrics.geoScore.detail", { top3: context.industryTop3Avg })
              : t("metrics.geoScore.detailLive", {
                  via: meta.collected_via,
                })}
          </div>
        </div>

        <div className="border-t border-rule px-[22px] py-5 lg:border-l lg:border-t-0">
          <div className="text-[13px] text-slate">
            {t("metrics.mentionRate.label")}
          </div>
          <div className="num font-sans text-[31px] font-bold leading-[1.2] text-ink">
            {pct(metrics.mention_rate)}
          </div>
          <div className="mt-1 text-[12px] text-slate">
            {t("metrics.mentionRate.detail", {
              mentioned: mentionedCount,
              total: meta.answers,
            })}
          </div>
        </div>

        <div className="border-l border-t border-rule px-[22px] py-5 lg:border-t-0">
          <div className="text-[13px] text-slate">
            {t("metrics.top1Rate.label")}
          </div>
          <div className="num font-sans text-[31px] font-bold leading-[1.2] text-ink">
            {pct(metrics.top1_rate)}
          </div>
          <div className="mt-1 text-[12px] text-slate">
            {t("metrics.top1Rate.detail", {
              avgRank: metrics.avg_rank.toFixed(1),
            })}
          </div>
        </div>

        <div className="border-t border-rule px-[22px] py-5 lg:border-l lg:border-t-0">
          <div className="text-[13px] text-slate">
            {t("metrics.citationRate.label")}
          </div>
          <div className="num font-sans text-[31px] font-bold leading-[1.2] text-ink">
            {pct(metrics.citation_rate)}
          </div>
          <div className="mt-1 text-[12px] text-slate">
            {unsupportedPlatformNames
              ? t("metrics.citationRate.detail", {
                  platforms: unsupportedPlatformNames,
                })
              : t("metrics.citationRate.detailAllSupported")}
          </div>
        </div>

        <div className="border-l border-t border-rule px-[22px] py-5 lg:border-t-0">
          <div className="text-[13px] text-slate">
            {t("metrics.sov.label")}
          </div>
          <div className="num font-sans text-[31px] font-bold leading-[1.2] text-ink">
            {pct(metrics.sov)}
          </div>
          <div className="mt-1 text-[12px] text-slate">
            {t("metrics.sov.detail")}
          </div>
        </div>
      </div>

      {/* Secondary 3 cards: Avg Rank, Sentiment Breakdown, Fact Accuracy */}
      <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="rounded-[14px] border border-rule bg-card px-[22px] py-4">
          <div className="text-[13px] text-slate">
            {t("metrics.avgRank.label")}
          </div>
          <div className="num mt-0.5 font-sans text-[25px] font-bold leading-[1.25] text-ink">
            {metrics.avg_rank > 0
              ? `#${metrics.avg_rank.toFixed(1)}`
              : t("metrics.avgRank.noRank")}
          </div>
          <div className="mt-1 text-[12px] text-slate">
            {t("metrics.avgRank.detail")}
          </div>
        </div>

        <div className="rounded-[14px] border border-rule bg-card px-[22px] py-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[13px] text-slate">
              {t("metrics.sentiment.label")}
            </span>
            <span className="num text-[13px] font-medium text-ink">
              {posPct}% / {neuPct}% / {negPct}%
            </span>
          </div>
          <div
            className="mt-2.5 flex h-2.5 w-full overflow-hidden rounded-full bg-[#EEF0F3]"
            role="img"
            aria-label={`${t("metrics.sentiment.positive")} ${posPct}%, ${t("metrics.sentiment.neutral")} ${neuPct}%, ${t("metrics.sentiment.negative")} ${negPct}%`}
          >
            <span
              className="block h-full bg-cite"
              style={{ width: `${posPct}%` }}
            />
            <span
              className="block h-full bg-[#CBD2DC]"
              style={{ width: `${neuPct}%` }}
            />
            <span
              className="block h-full bg-absent"
              style={{ width: `${negPct}%` }}
            />
          </div>
          <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[12px] text-slate">
            <span className="inline-flex items-center gap-1.5">
              <i
                aria-hidden="true"
                className="inline-block h-2 w-2 rounded-full bg-cite"
              />
              {t("metrics.sentiment.positive")} {posPct}%
            </span>
            <span className="inline-flex items-center gap-1.5">
              <i
                aria-hidden="true"
                className="inline-block h-2 w-2 rounded-full bg-[#CBD2DC]"
              />
              {t("metrics.sentiment.neutral")} {neuPct}%
            </span>
            <span className="inline-flex items-center gap-1.5">
              <i
                aria-hidden="true"
                className="inline-block h-2 w-2 rounded-full bg-absent"
              />
              {t("metrics.sentiment.negative")} {negPct}%
            </span>
          </div>
        </div>

        <div className="rounded-[14px] border border-rule bg-card px-[22px] py-4">
          <div className="text-[13px] text-slate">
            {t("metrics.accuracy.label")}
          </div>
          <div className="num mt-0.5 font-sans text-[25px] font-bold leading-[1.25] text-ink">
            {pct(metrics.accuracy_rate)}
          </div>
          <div className="mt-1 text-[12px] text-absent">
            {t("metrics.accuracy.detail", {
              issues: context.accuracyIssuesCount,
            })}
          </div>
        </div>
      </div>
    </section>
  );
}

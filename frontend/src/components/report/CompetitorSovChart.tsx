"use client";

import { useTranslations } from "next-intl";
import type { ReportContext, ReportData } from "@/types/report";

interface CompetitorSovChartProps {
  report: ReportData;
  context: ReportContext;
}

interface SovRow {
  name: string;
  share: number;
  own: boolean;
}

export function CompetitorSovChart({
  report,
  context,
}: CompetitorSovChartProps) {
  const t = useTranslations("reportPage");

  const rows: SovRow[] = [
    { name: context.brandName, share: report.metrics.sov, own: true },
    ...Object.entries(report.competitors_sov).map(([name, share]) => ({
      name,
      share,
      own: false,
    })),
  ].sort((a, b) => b.share - a.share);

  const maxShare = Math.max(...rows.map((r) => r.share), 0.01);
  const topCompetitor = rows.find((r) => !r.own);
  const ratio =
    topCompetitor && report.metrics.sov > 0
      ? (topCompetitor.share / report.metrics.sov).toFixed(1)
      : "—";

  return (
    <section
      aria-labelledby="sov-chart-heading"
      className="min-w-0 rounded-[14px] border border-rule bg-card px-[22px] py-5"
    >
      <h2 id="sov-chart-heading" className="mb-1 text-[17px] text-ink">
        {t("sov.title")}
      </h2>
      <p className="mb-3.5 text-[13px] text-slate">{t("sov.hint")}</p>

      <div className="grid gap-3 text-[14px]">
        {rows.map((item) => {
          const pct = Math.round(item.share * 100);
          const widthPct = Math.min(100, Math.round((item.share / maxShare) * 100));

          return (
            <div
              key={item.name}
              className="grid grid-cols-[minmax(0,8.5em)_1fr_3em] items-center gap-2.5 sm:grid-cols-[minmax(0,9.5em)_1fr_3em]"
            >
              <span className="flex flex-wrap items-center gap-1.5 text-ink">
                <span className={item.own ? "font-medium" : ""}>
                  {item.name}
                </span>
                {item.own && (
                  <span className="rounded-full border border-[#e6cb3a] bg-marker px-2 py-[0.5px] text-[11px] font-medium text-ink">
                    {t("sov.ownBadge")}
                  </span>
                )}
              </span>
              <span className="h-2.5 overflow-hidden rounded-full bg-[#EEF0F3]">
                <i
                  aria-hidden="true"
                  style={{ width: `${widthPct}%` }}
                  className={
                    item.own
                      ? "block h-full rounded-full bg-marker shadow-[inset_0_0_0_1px_#d9bd2a]"
                      : "block h-full rounded-full bg-ink/75"
                  }
                />
              </span>
              <span className="num text-right text-slate">{pct}%</span>
            </div>
          );
        })}
      </div>

      {topCompetitor && (
        <p className="mt-4 border-t border-rule pt-3 text-[12.5px] text-slate">
          {report.metrics.sov > 0
            ? t("sov.insight", {
                leader: topCompetitor.name,
                leaderShare: Math.round(topCompetitor.share * 100),
                ratio,
              })
            : t("sov.insightNoOwn", {
                leader: topCompetitor.name,
                leaderShare: Math.round(topCompetitor.share * 100),
              })}
        </p>
      )}
    </section>
  );
}

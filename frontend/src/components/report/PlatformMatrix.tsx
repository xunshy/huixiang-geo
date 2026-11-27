"use client";

import { useLocale, useTranslations } from "next-intl";
import {
  REPORT_PLATFORMS,
  REPORT_STAGES,
  isCitationUnsupported,
  type PlatformId,
  type QuestionStage,
  type ReportData,
} from "@/types/report";

interface PlatformMatrixProps {
  report: ReportData;
  availablePlatforms?: readonly PlatformId[];
  selectedPlatform: PlatformId | "all";
  selectedStage: QuestionStage | "all";
  onSelectCell: (platform: PlatformId, stage: QuestionStage) => void;
  onClearCellFilter: () => void;
}

function getMatrixColor(rate: number): string {
  const pct = Math.round(rate * 100);
  if (pct === 0) return "#F1F2F4";
  if (pct < 15) return "#FFF4B0";
  if (pct < 35) return "#FFE45C";
  return "#F2C800";
}

export function PlatformMatrix({
  report,
  availablePlatforms,
  selectedPlatform,
  selectedStage,
  onSelectCell,
  onClearCellFilter,
}: PlatformMatrixProps) {
  const t = useTranslations("reportPage");
  const locale = useLocale();
  const listSeparator = locale === "en" ? ", " : "、";

  const platformName = (p: string) =>
    t.has(`platforms.${p}`) ? t(`platforms.${p}`) : p;

  const platforms = (
    availablePlatforms && availablePlatforms.length > 0
      ? availablePlatforms
      : REPORT_PLATFORMS
  ).filter(
    (p) => report.matrix[p] !== undefined || report.by_platform[p] !== undefined,
  );

  const unsupportedPlatforms = report.meta.citation_unsupported_platforms ?? [];
  const unsupportedNames = unsupportedPlatforms
    .map(platformName)
    .join(listSeparator);

  const hasActiveCell =
    selectedPlatform !== "all" && selectedStage !== "all";

  return (
    <section
      aria-labelledby="matrix-heading"
      className="min-w-0 rounded-[14px] border border-rule bg-card px-[22px] py-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 id="matrix-heading" className="mb-1 text-[17px] text-ink">
            {t("matrix.title")}
          </h2>
          <p className="mb-3.5 max-w-[46em] text-[13px] text-slate">
            {t("matrix.hint")}
          </p>
        </div>

        {hasActiveCell && (
          <div className="mb-2 flex items-center gap-2 rounded-full border border-ink/20 bg-paper px-3 py-1 text-[12px] text-ink">
            <span>
              {t("matrix.activeFilterHint", {
                platform: platformName(selectedPlatform),
                stage: t(`stages.${selectedStage}`),
              })}
            </span>
            <button
              type="button"
              onClick={onClearCellFilter}
              className="cursor-pointer font-medium text-cite underline-offset-2 hover:underline"
            >
              {t("matrix.clearCellFilter")}
            </button>
          </div>
        )}
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[660px] border-separate border-spacing-[4px] text-[13px]">
          <caption className="sr-only">{t("matrix.caption")}</caption>
          <thead>
            <tr>
              <th
                scope="col"
                className="px-1.5 py-1 text-left font-medium text-slate"
              >
                {t("matrix.platformHeader")}
              </th>
              {REPORT_STAGES.map((stage) => (
                <th
                  key={stage}
                  scope="col"
                  className="px-1.5 py-1 text-center font-medium text-slate"
                >
                  {t(`stages.${stage}`)}
                </th>
              ))}
              <th
                scope="col"
                className="px-2 py-1 text-center font-medium text-slate"
              >
                {t("matrix.overallMentionHeader")}
              </th>
              <th
                scope="col"
                className="px-2 py-1 text-center font-medium text-slate"
              >
                {t("matrix.citationRateHeader")}
              </th>
            </tr>
          </thead>
          <tbody>
            {platforms.map((platform) => {
              const row = report.matrix[platform] ?? {};
              const pMetric = report.by_platform[platform];
              const citationSupported =
                !isCitationUnsupported(platform, unsupportedPlatforms) &&
                pMetric?.citation_supported !== false &&
                pMetric?.citation_rate !== null &&
                pMetric?.citation_rate !== undefined;

              return (
                <tr key={platform}>
                  <th
                    scope="row"
                    className="whitespace-nowrap px-1.5 py-1 text-left font-medium text-ink"
                  >
                    {platformName(platform)}
                  </th>

                  {REPORT_STAGES.map((stage) => {
                    const rate = row[stage];
                    const isSelected =
                      selectedPlatform === platform && selectedStage === stage;

                    if (rate === undefined || rate === null) {
                      return (
                        <td
                          key={stage}
                          className="rounded-[6px] bg-[#F6F7F4] px-1 py-2.5 text-center text-slate"
                        >
                          {t("matrix.noData")}
                        </td>
                      );
                    }

                    const pct = Math.round(rate * 100);
                    return (
                      <td key={stage} className="p-0">
                        <button
                          type="button"
                          onClick={() => onSelectCell(platform, stage)}
                          aria-pressed={isSelected}
                          title={`${platformName(platform)} · ${t(`stages.${stage}`)} · ${pct}%`}
                          style={{ backgroundColor: getMatrixColor(rate) }}
                          className={`num block w-full cursor-pointer rounded-[6px] px-1 py-2.5 text-center font-medium text-ink transition-shadow hover:ring-1 hover:ring-ink/50 ${
                            isSelected ? "ring-2 ring-ink" : ""
                          }`}
                        >
                          {pct}%
                        </button>
                      </td>
                    );
                  })}

                  <td className="num whitespace-nowrap rounded-[6px] border border-rule bg-paper px-2 py-2 text-center font-medium text-ink">
                    {pMetric
                      ? `${Math.round(pMetric.mention_rate * 100)}%`
                      : t("matrix.noData")}
                  </td>

                  <td className="whitespace-nowrap rounded-[6px] border border-rule bg-paper px-2 py-2 text-center">
                    {citationSupported && pMetric?.citation_rate !== null && pMetric?.citation_rate !== undefined ? (
                      <span className="num font-medium text-cite">
                        {Math.round(pMetric.citation_rate * 100)}%
                      </span>
                    ) : (
                      <span
                        title={t("matrix.unsupportedTitle")}
                        className="inline-block rounded-full border border-rule bg-[#F1F2F4] px-2.5 py-[1px] text-[12px] font-medium text-slate"
                      >
                        {t("matrix.unsupported")}
                      </span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 text-[12px] text-slate">
          <span>{t("matrix.legendLow")}</span>
          <i
            aria-hidden="true"
            className="inline-block h-2.5 w-[22px] rounded-[3px] bg-[#F1F2F4]"
          />
          <i
            aria-hidden="true"
            className="inline-block h-2.5 w-[22px] rounded-[3px] bg-[#FFF4B0]"
          />
          <i
            aria-hidden="true"
            className="inline-block h-2.5 w-[22px] rounded-[3px] bg-[#FFE45C]"
          />
          <i
            aria-hidden="true"
            className="inline-block h-2.5 w-[22px] rounded-[3px] bg-[#F2C800]"
          />
          <span>{t("matrix.legendHigh")}</span>
        </div>

        {unsupportedNames && (
          <p className="text-[12px] text-slate">
            {t("matrix.unsupportedNote", { platforms: unsupportedNames })}
          </p>
        )}
      </div>
    </section>
  );
}

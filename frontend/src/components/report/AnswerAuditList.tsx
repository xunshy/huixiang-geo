"use client";

import { useLocale, useTranslations } from "next-intl";
import { IS_API_MODE } from "@/lib/api";
import { HighlightedAnswerText } from "@/components/report/highlightAnswer";
import {
  REPORT_PLATFORMS,
  REPORT_STAGES,
  isCitationUnsupported,
  type AnswerFilter,
  type AnswerItem,
  type PlatformId,
  type Question,
  type QuestionStage,
  type ReportContext,
} from "@/types/report";

interface AnswerAuditListProps {
  answers: AnswerItem[];
  questions: Question[];
  context: ReportContext;
  availablePlatforms?: readonly PlatformId[];
  citationUnsupportedPlatforms: readonly string[];
  filter: AnswerFilter;
  onFilterChange: (next: AnswerFilter) => void;
  onResetFilter: () => void;
}

export function AnswerAuditList({
  answers,
  questions,
  context,
  availablePlatforms,
  citationUnsupportedPlatforms,
  filter,
  onFilterChange,
  onResetFilter,
}: AnswerAuditListProps) {
  const t = useTranslations("reportPage");
  const locale = useLocale();
  const listSeparator = locale === "en" ? ", " : "、";
  const questionMap = new Map(questions.map((q) => [q.id, q]));

  const platformOptions =
    availablePlatforms && availablePlatforms.length > 0
      ? availablePlatforms
      : REPORT_PLATFORMS;

  const platformName = (p: string) =>
    t.has(`platforms.${p}`) ? t(`platforms.${p}`) : p;

  const questionIndexMap = new Map<string, number>();
  for (const ans of answers) {
    if (!questionIndexMap.has(ans.question_id)) {
      questionIndexMap.set(ans.question_id, questionIndexMap.size + 1);
    }
  }

  const hasActiveFilter =
    (filter.platform && filter.platform !== "all") ||
    (filter.stage && filter.stage !== "all") ||
    (filter.mentioned && filter.mentioned !== "all");

  return (
    <section
      aria-labelledby="answers-audit-heading"
      className="rounded-[14px] border border-rule bg-card px-[22px] py-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="answers-audit-heading" className="mb-1 text-[17px] text-ink">
            {t("answers.title")}
          </h2>
          <p className="text-[13px] text-slate">
            {t("answers.hintPrefix")}
            <mark>{t("answers.hintMark")}</mark>
            {t("answers.hintMiddle")}
            <span className="rounded bg-[#EEF0F3] px-1 py-[1px] font-medium text-ink">
              {t("answers.hintComp")}
            </span>
            {t("answers.hintCompSuffix")}
            <span className="ct">{t("answers.hintCite")}</span>
            {t("answers.hintSuffix")}
          </p>
        </div>

        <span className="num rounded-full border border-rule bg-paper px-3 py-1 text-[12px] text-slate">
          {!IS_API_MODE
            ? t("answers.filters.countSummary", { count: answers.length })
            : t("answers.filters.countSummaryLive", { count: answers.length })}
        </span>
      </div>

      {/* Filter bar: Platform / Decision Stage / Mention Status */}
      <div className="mt-4 grid grid-cols-1 gap-3 rounded-[10px] border border-rule bg-paper p-3 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1fr_auto] lg:items-end">
        <label className="grid gap-1 text-[12.5px] font-medium text-slate">
          <span>{t("answers.filters.platformLabel")}</span>
          <select
            aria-label={t("answers.filters.platformLabel")}
            value={filter.platform ?? "all"}
            onChange={(e) =>
              onFilterChange({
                ...filter,
                platform: e.target.value as PlatformId | "all",
              })
            }
            className="h-[38px] w-full rounded-[8px] border border-rule bg-card px-2.5 text-[14px] font-normal text-ink"
          >
            <option value="all">{t("answers.filters.allPlatforms")}</option>
            {platformOptions.map((p) => (
              <option key={p} value={p}>
                {platformName(p)}
              </option>
            ))}
          </select>
        </label>

        <label className="grid gap-1 text-[12.5px] font-medium text-slate">
          <span>{t("answers.filters.stageLabel")}</span>
          <select
            aria-label={t("answers.filters.stageLabel")}
            value={filter.stage ?? "all"}
            onChange={(e) =>
              onFilterChange({
                ...filter,
                stage: e.target.value as QuestionStage | "all",
              })
            }
            className="h-[38px] w-full rounded-[8px] border border-rule bg-card px-2.5 text-[14px] font-normal text-ink"
          >
            <option value="all">{t("answers.filters.allStages")}</option>
            {REPORT_STAGES.map((s) => (
              <option key={s} value={s}>
                {t(`stages.${s}`)}
              </option>
            ))}
          </select>
        </label>

        <label className="grid gap-1 text-[12.5px] font-medium text-slate">
          <span>{t("answers.filters.mentionedLabel")}</span>
          <select
            aria-label={t("answers.filters.mentionedLabel")}
            value={filter.mentioned ?? "all"}
            onChange={(e) =>
              onFilterChange({
                ...filter,
                mentioned: e.target.value as "all" | "yes" | "no",
              })
            }
            className="h-[38px] w-full rounded-[8px] border border-rule bg-card px-2.5 text-[14px] font-normal text-ink"
          >
            <option value="all">{t("answers.filters.allMentioned")}</option>
            <option value="yes">{t("answers.filters.mentionedYes")}</option>
            <option value="no">{t("answers.filters.mentionedNo")}</option>
          </select>
        </label>

        <button
          type="button"
          disabled={!hasActiveFilter}
          onClick={onResetFilter}
          className="h-[38px] cursor-pointer rounded-[8px] border border-rule bg-card px-3.5 text-[13px] font-medium text-ink transition-colors hover:bg-[#EEF0F3] disabled:cursor-not-allowed disabled:opacity-45"
        >
          {t("answers.filters.reset")}
        </button>
      </div>

      {/* Expandable answer rows */}
      <div className="mt-4">
        {answers.length === 0 ? (
          <div className="rounded-[10px] border border-dashed border-rule px-4 py-8 text-center text-[14px] text-slate">
            {t("answers.empty")}
          </div>
        ) : (
          answers.map((ans, index) => {
            const question = questionMap.get(ans.question_id);
            const qIndex = questionIndexMap.get(ans.question_id) ?? index + 1;
            const questionText =
              ans.question?.text?.trim() ||
              question?.text?.trim() ||
              t("answers.questionFallback", { index: qIndex });
            const resolvedStage = ans.question?.stage ?? question?.stage;
            const platformLabel = platformName(ans.platform);
            const stageLabel = resolvedStage
              ? t(`stages.${resolvedStage}`)
              : undefined;
            const citationSupported = !isCitationUnsupported(
              ans.platform,
              citationUnsupportedPlatforms,
            );
            const mentioned = Boolean(ans.analysis?.mentioned);
            const rank = ans.analysis?.rank ?? null;
            const ownSiteCited = Boolean(ans.analysis?.own_site_cited);
            const sentiment = ans.analysis?.sentiment ?? null;
            const competitors = ans.analysis?.competitors ?? [];
            const accuracy = ans.analysis?.accuracy;
            const statusText = mentioned
              ? rank
                ? t("answers.status.mentionedWithRank", { rank })
                : t("answers.status.mentioned")
              : t("answers.status.notMentioned");

            return (
              <details
                key={ans.id}
                open={index === 0}
                className="ans border-t border-rule"
              >
                <summary className="grid cursor-pointer grid-cols-1 items-center gap-2 px-1 py-3.5 sm:grid-cols-[1fr_auto] sm:gap-3">
                  <span className="flex flex-wrap items-center gap-2 font-medium text-ink">
                    <span>{questionText}</span>
                    {stageLabel && (
                      <span className="rounded-full border border-rule bg-paper px-2 py-[1px] text-[11.5px] font-normal text-slate">
                        {stageLabel}
                      </span>
                    )}
                  </span>

                  <span className="flex flex-wrap justify-start gap-1.5 sm:justify-end">
                    <span className="whitespace-nowrap rounded-full border border-rule px-[9px] py-[1px] text-[12px] text-ink">
                      {platformLabel}
                    </span>
                    <span className="num whitespace-nowrap rounded-full border border-rule px-[9px] py-[1px] text-[12px] text-slate">
                      {t("answers.status.sampleBadge", { sample: ans.sample })}
                    </span>
                    <span
                      className={
                        mentioned
                          ? "whitespace-nowrap rounded-full border border-[#e6cb3a] bg-marker px-[9px] py-[1px] text-[12px] font-medium text-ink"
                          : "whitespace-nowrap rounded-full border border-[#f0c7b3] px-[9px] py-[1px] text-[12px] text-absent"
                      }
                    >
                      {statusText}
                    </span>
                    {ownSiteCited && (
                      <span className="whitespace-nowrap rounded-full border border-[#a9d6cf] px-[9px] py-[1px] text-[12px] text-cite">
                        {t("answers.status.ownSiteCited")}
                      </span>
                    )}
                  </span>
                </summary>

                <div className="grid max-w-[46em] gap-2.5 px-1 pb-[18px] text-[14.5px]">
                  <HighlightedAnswerText
                    text={ans.text}
                    brandAliases={context.aliases}
                    competitors={context.competitors}
                    citations={ans.citations}
                  />

                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[12.5px] text-slate">
                    <span>
                      {t("answers.meta.citationsLabel")}
                      {!citationSupported ? (
                        <span className="rounded bg-[#F1F2F4] px-1.5 py-[1px] text-slate">
                          {t("answers.meta.citationsUnsupported", {
                            platform: platformLabel,
                          })}
                        </span>
                      ) : ans.citations.length > 0 ? (
                        ans.citations.map((cit, i) => (
                          <span key={`${cit.url}-${i}`}>
                            {i > 0 ? " " : ""}
                            <a
                              href={cit.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="ct text-ink no-underline hover:text-cite"
                            >
                              {cit.domain}
                            </a>
                            <sup className="c">{i + 1}</sup>
                          </span>
                        ))
                      ) : (
                        <span>{t("answers.meta.citationsNone")}</span>
                      )}
                    </span>

                    <span aria-hidden="true">·</span>

                    <span>
                      {t("answers.meta.sentimentLabel")}
                      {sentiment
                        ? t(`answers.meta.sentimentMap.${sentiment}`)
                        : "—"}
                    </span>

                    {competitors.length > 0 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>
                          {t("answers.meta.competitorsLabel")}
                          {competitors
                            .map((c) =>
                              c.rank !== null ? `${c.name} (#${c.rank})` : c.name
                            )
                            .join(listSeparator)}
                        </span>
                      </>
                    )}

                    <span aria-hidden="true">·</span>

                    <span>
                      {t("answers.meta.accuracyLabel")}
                      {!accuracy || accuracy.checked === false ? (
                        <span className="text-slate">
                          {t("answers.meta.accuracyUnchecked")}
                        </span>
                      ) : accuracy.ok ? (
                        <span className="text-cite">
                          {t("answers.meta.accuracyOk")}
                        </span>
                      ) : (
                        <span className="font-medium text-absent">
                          {accuracy.issues.join("; ")}
                        </span>
                      )}
                    </span>
                  </div>

                  {!mentioned && competitors.length > 0 && (
                    <p className="text-[12.5px] text-absent">
                      {t("answers.meta.competitorsRecommended", {
                        competitors: competitors
                          .map((c) => c.name)
                          .join(listSeparator),
                      })}
                    </p>
                  )}
                </div>
              </details>
            );
          })
        )}
      </div>
    </section>
  );
}

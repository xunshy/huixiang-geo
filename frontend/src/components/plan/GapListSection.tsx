"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import type {
  PlanGap,
  PlanQuestionRef,
  PlanQuestionSummary,
} from "@/types/plan";

interface GapListSectionProps {
  gaps: PlanGap[];
  questions?: Record<string, PlanQuestionSummary>;
  questionRefs: Record<string, PlanQuestionRef>;
  isSample: boolean;
}

type PriorityFilter = "all" | 1 | 2 | 3;

export function GapListSection({
  gaps,
  questions,
  questionRefs,
  isSample,
}: GapListSectionProps) {
  const t = useTranslations("planPage");
  const [filter, setFilter] = useState<PriorityFilter>("all");
  const [expandedMap, setExpandedMap] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {};
    if (gaps[0]) {
      initial[gaps[0].title] = true;
    }
    return initial;
  });

  const filteredGaps =
    filter === "all" ? gaps : gaps.filter((gap) => gap.priority === filter);

  const countByPriority = (p: 1 | 2 | 3) =>
    gaps.filter((g) => g.priority === p).length;

  const getPriorityBadgeClass = (priority: 1 | 2 | 3) => {
    if (priority === 1) return "bg-ink text-white";
    if (priority === 2) return "bg-[#E2E6EE] text-ink";
    return "border border-rule text-slate bg-card";
  };

  const toggleGap = (title: string) => {
    setExpandedMap((prev) => ({ ...prev, [title]: !prev[title] }));
  };

  const filterButtons: Array<{ key: PriorityFilter; label: string; count: number }> = [
    { key: "all", label: t("gaps.filters.all"), count: gaps.length },
    { key: 1, label: t("gaps.filters.p1"), count: countByPriority(1) },
    { key: 2, label: t("gaps.filters.p2"), count: countByPriority(2) },
    { key: 3, label: t("gaps.filters.p3"), count: countByPriority(3) },
  ];

  return (
    <section id="gaps" className="border-b border-rule py-[72px] lg:py-[88px]">
      <div className="wrap">
        <div className="mb-8 flex flex-col justify-between gap-5 lg:flex-row lg:items-end">
          <div className="grid max-w-[40em] gap-3">
            <h2 className="text-[clamp(25px,3.4vw,31px)] text-ink">
              <span>{t("gaps.heading")}</span>
              {isSample && (
                <span className="ml-2.5 inline-block rounded-full border border-absent px-[9px] py-[1px] align-middle font-sans text-[12px] font-medium text-absent">
                  {t("badges.sample")}
                </span>
              )}
            </h2>
            <p className="max-w-[36em] text-slate">{t("gaps.lead")}</p>
          </div>

          <div
            role="group"
            aria-label={t("gaps.filterLabel")}
            className="flex flex-wrap gap-2"
          >
            {filterButtons.map((btn) => {
              const active = filter === btn.key;
              return (
                <button
                  key={String(btn.key)}
                  type="button"
                  onClick={() => setFilter(btn.key)}
                  className={`num cursor-pointer rounded-full border px-3.5 py-1.5 text-[13px] font-medium transition-colors ${
                    active
                      ? "border-ink bg-ink text-white"
                      : "border-rule bg-card text-slate hover:text-ink"
                  }`}
                >
                  {btn.label} ({btn.count})
                </button>
              );
            })}
          </div>
        </div>

        <div className="overflow-hidden rounded-[14px] border border-rule bg-card">
          {filteredGaps.length === 0 ? (
            <div className="p-8 text-center text-[14.5px] text-slate">
              {t("gaps.emptyFiltered")}
            </div>
          ) : (
            filteredGaps.map((gap, idx) => {
              const isOpen = Boolean(expandedMap[gap.title]);

              return (
                <div
                  key={gap.title}
                  className={idx === 0 ? "" : "border-t border-rule"}
                >
                  <div className="grid grid-cols-1 gap-4 px-5 py-5 sm:grid-cols-[6.5em_1fr_auto] sm:items-start">
                    <div className="flex flex-wrap items-center gap-2 sm:flex-col sm:items-start">
                      <span
                        className={`inline-block rounded-full px-3 py-0.5 text-center text-[12px] font-bold ${getPriorityBadgeClass(
                          gap.priority
                        )}`}
                      >
                        {t(`gaps.priorityLabels.${gap.priority}`)}
                      </span>
                      <span className="text-[12px] text-slate">
                        {t(`gaps.categoryLabels.${gap.category}`)}
                      </span>
                    </div>

                    <div className="grid gap-2">
                      <h3 className="font-sans text-[16px] leading-[1.5] font-semibold text-ink">
                        {gap.title}
                      </h3>
                      <p className="text-[13.5px] leading-[1.65] text-slate">
                        <span className="mr-1.5 inline-block rounded border border-rule bg-verdict px-1.5 py-0 text-[11.5px] font-medium text-ink">
                          {t("gaps.evidenceLabel")}
                        </span>
                        {gap.evidence}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 sm:flex-col sm:items-end">
                      <span className="num text-[13px] font-medium text-slate">
                        {t("gaps.affectedCount", { count: gap.affected_count })}
                      </span>
                      {gap.question_ids.length > 0 && (
                        <button
                          type="button"
                          aria-expanded={isOpen}
                          onClick={() => toggleGap(gap.title)}
                          className="cursor-pointer rounded-[8px] border border-rule bg-verdict px-3 py-1 text-[12.5px] font-medium text-cite hover:border-cite"
                        >
                          {isOpen
                            ? t("gaps.toggleHide")
                            : t("gaps.toggleShow", {
                                count: gap.question_ids.length,
                              })}
                        </button>
                      )}
                    </div>
                  </div>

                  {isOpen && gap.question_ids.length > 0 && (
                    <div className="border-t border-rule bg-verdict px-5 py-4 sm:pl-[calc(6.5em+2.25rem)]">
                      <ul className="m-0 grid list-none gap-2.5 p-0">
                        {gap.question_ids.map((qId, qIdx) => {
                          const qSummary = questions?.[qId];
                          const qRef = questionRefs[qId];
                          const resolvedText =
                            qSummary?.text?.trim() ||
                            qRef?.text?.trim() ||
                            t("gaps.questionFallback", { index: qIdx + 1 });
                          const resolvedStage = qSummary?.stage ?? qRef?.stage;
                          const stageLabel = resolvedStage
                            ? t.has(`stages.${resolvedStage}`)
                              ? t(`stages.${resolvedStage}`)
                              : resolvedStage
                            : null;
                          const missingPlatforms = qRef?.platforms_missing ?? [];
                          const competitorsMentioned =
                            qRef?.competitors_mentioned ?? [];

                          return (
                            <li
                              key={qId}
                              className="rounded-[10px] border border-rule bg-card px-4 py-3 text-[13.5px]"
                            >
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="num rounded bg-[#EEF0F3] px-1.5 py-0.5 text-[11.5px] font-semibold text-ink">
                                  {t("gaps.questionFallback", {
                                    index: qIdx + 1,
                                  })}
                                </span>
                                {stageLabel && (
                                  <span className="rounded-full border border-rule px-2 py-0.5 text-[11.5px] text-slate">
                                    {stageLabel}
                                  </span>
                                )}
                                <span className="font-medium text-ink">
                                  {resolvedText}
                                </span>
                              </div>
                              {(qRef || competitorsMentioned.length > 0) && (
                                <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[12px] text-slate">
                                  {qRef && (
                                    <span className="flex flex-wrap items-center gap-1.5">
                                      <span>{t("gaps.missingOn")}</span>
                                      {missingPlatforms.length > 0 ? (
                                        missingPlatforms.map((pf) => (
                                          <span
                                            key={pf}
                                            className="rounded border border-dashed border-absent px-1.5 py-0 text-absent"
                                          >
                                            {t.has(`platforms.${pf}`)
                                              ? t(`platforms.${pf}`)
                                              : pf}
                                          </span>
                                        ))
                                      ) : (
                                        <span className="text-absent">
                                          {t("gaps.noMissingPlatform")}
                                        </span>
                                      )}
                                    </span>
                                  )}
                                  {competitorsMentioned.length > 0 && (
                                    <span>
                                      {t("gaps.competitorsIn")}{" "}
                                      <span className="font-medium text-ink">
                                        {competitorsMentioned.join(" · ")}
                                      </span>
                                    </span>
                                  )}
                                </div>
                              )}
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </section>
  );
}

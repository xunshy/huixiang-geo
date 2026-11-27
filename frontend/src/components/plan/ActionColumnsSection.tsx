"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import type {
  EffortLevel,
  PlanCorrectionItem,
  PlanOffsiteItem,
  PlanOnsiteItem,
  PlanQuestionRef,
  PlanQuestionSummary,
} from "@/types/plan";

interface ActionColumnsSectionProps {
  onsite: PlanOnsiteItem[];
  offsite: PlanOffsiteItem[];
  corrections: PlanCorrectionItem[];
  questions?: Record<string, PlanQuestionSummary>;
  questionRefs?: Record<string, PlanQuestionRef>;
}

type EffortFilter = "all" | EffortLevel;

export function ActionColumnsSection({
  onsite,
  offsite,
  corrections,
  questions,
  questionRefs,
}: ActionColumnsSectionProps) {
  const t = useTranslations("planPage");
  const locale = useLocale();
  const listSeparator = locale === "en" ? ", " : "、";
  const [effortFilter, setEffortFilter] = useState<EffortFilter>("all");

  const resolveQuestions = (ids: string[]) =>
    ids.map((qId, idx) => {
      const qSummary = questions?.[qId];
      const qRef = questionRefs?.[qId];
      const text =
        qSummary?.text?.trim() ||
        qRef?.text?.trim() ||
        t("actions.questionFallback", { index: idx + 1 });
      const stageKey = qSummary?.stage ?? qRef?.stage;
      const stageLabel = stageKey
        ? t.has(`stages.${stageKey}`)
          ? t(`stages.${stageKey}`)
          : stageKey
        : null;
      return { key: qId, text, stageLabel };
    });

  const matchEffort = (effort: EffortLevel) =>
    effortFilter === "all" || effortFilter === effort;

  const filteredOnsite = onsite.filter((item) => matchEffort(item.effort));
  const filteredOffsite = offsite.filter((item) => matchEffort(item.effort));
  const filteredCorrections = corrections.filter((item) =>
    matchEffort(item.effort)
  );

  const effortButtons: Array<{ key: EffortFilter; label: string }> = [
    { key: "all", label: t("actions.effortFilters.all") },
    { key: "low", label: t("actions.effortFilters.low") },
    { key: "medium", label: t("actions.effortFilters.medium") },
    { key: "high", label: t("actions.effortFilters.high") },
  ];

  const getEffortClass = (effort: EffortLevel) => {
    if (effort === "low") {
      return "border-cite/40 bg-cite/5 text-cite";
    }
    if (effort === "medium") {
      return "border-rule bg-verdict text-ink";
    }
    return "border-absent/40 bg-absent/5 text-absent";
  };

  return (
    <section
      id="actions"
      className="border-b border-rule py-[72px] lg:py-[88px]"
    >
      <div className="wrap">
        <div className="mb-8 flex flex-col justify-between gap-5 lg:flex-row lg:items-end">
          <div className="grid max-w-[40em] gap-3">
            <h2 className="text-[clamp(25px,3.4vw,31px)] text-ink">
              {t("actions.heading")}
            </h2>
            <p className="max-w-[36em] text-slate">{t("actions.lead")}</p>
            <p className="text-[12.5px] text-slate">
              {t("actions.effortGuide")}
            </p>
          </div>

          <div
            role="group"
            aria-label={t("actions.effortFilterLabel")}
            className="flex flex-wrap gap-2"
          >
            {effortButtons.map((btn) => {
              const active = effortFilter === btn.key;
              return (
                <button
                  key={btn.key}
                  type="button"
                  onClick={() => setEffortFilter(btn.key)}
                  className={`cursor-pointer rounded-full border px-3.5 py-1.5 text-[13px] font-medium transition-colors ${
                    active
                      ? "border-ink bg-ink text-white"
                      : "border-rule bg-card text-slate hover:text-ink"
                  }`}
                >
                  {btn.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          {/* Column 1: On-site */}
          <div className="flex flex-col rounded-[14px] border border-rule bg-card p-6">
            <div className="mb-4 border-b border-rule pb-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-[18px] text-ink">
                  {t("actions.columns.onsite.title")}
                </h3>
                <span className="num rounded-full border border-rule bg-verdict px-2.5 py-0.5 text-[12px] font-medium text-slate">
                  {filteredOnsite.length}
                </span>
              </div>
              <p className="mt-1 text-[13px] text-slate">
                {t("actions.columns.onsite.subtitle")}
              </p>
            </div>

            {filteredOnsite.length === 0 ? (
              <p className="py-6 text-center text-[13.5px] text-slate">
                {t("actions.emptyColumn")}
              </p>
            ) : (
              <ul className="m-0 grid list-none gap-4 p-0">
                {filteredOnsite.map((item) => {
                  const linked = resolveQuestions(item.answers_questions);
                  return (
                    <li
                      key={item.action}
                      className="rounded-[10px] border border-rule bg-verdict p-4"
                    >
                      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                        <span
                          className={`inline-block rounded-full border px-2.5 py-0.5 text-[11.5px] font-medium ${getEffortClass(
                            item.effort
                          )}`}
                        >
                          {t(`actions.effortBadges.${item.effort}`)}
                        </span>
                        {linked.length > 0 && (
                          <span className="num text-[11.5px] text-slate">
                            {t("actions.questionsCount", {
                              count: linked.length,
                            })}
                          </span>
                        )}
                      </div>

                      <p className="text-[14.5px] leading-[1.55] font-medium text-ink">
                        {item.action}
                      </p>

                      <p className="mt-2 text-[12.5px] leading-[1.6] text-slate">
                        <span className="font-medium text-ink">
                          {t("actions.reasonLabel")}
                        </span>{" "}
                        {item.reason}
                      </p>

                      {item.audit_finding && (
                        <p className="mt-1.5 text-[12px] text-slate">
                          <span className="font-medium text-ink">
                            {t("actions.auditLabel")}
                          </span>{" "}
                          {item.audit_finding}
                        </p>
                      )}

                      {linked.length > 0 && (
                        <div className="mt-2.5 border-t border-rule pt-2 text-[12px] text-slate">
                          <span className="font-medium text-ink">
                            {t("actions.questionsLabel")}
                          </span>
                          <ul className="m-0 mt-1 grid list-none gap-1 p-0">
                            {linked.map((q) => (
                              <li
                                key={q.key}
                                className="flex flex-wrap items-baseline gap-1.5"
                              >
                                {q.stageLabel && (
                                  <span className="rounded-full border border-rule bg-card px-1.5 py-0 text-[10.5px] text-slate">
                                    {q.stageLabel}
                                  </span>
                                )}
                                <span className="text-ink">{q.text}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {/* Column 2: Off-site */}
          <div className="flex flex-col rounded-[14px] border border-rule bg-card p-6">
            <div className="mb-4 border-b border-rule pb-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-[18px] text-ink">
                  {t("actions.columns.offsite.title")}
                </h3>
                <span className="num rounded-full border border-rule bg-verdict px-2.5 py-0.5 text-[12px] font-medium text-slate">
                  {filteredOffsite.length}
                </span>
              </div>
              <p className="mt-1 text-[13px] text-slate">
                {t("actions.columns.offsite.subtitle")}
              </p>
            </div>

            {filteredOffsite.length === 0 ? (
              <p className="py-6 text-center text-[13.5px] text-slate">
                {t("actions.emptyColumn")}
              </p>
            ) : (
              <ul className="m-0 grid list-none gap-4 p-0">
                {filteredOffsite.map((item) => (
                  <li
                    key={`${item.channel}-${item.action}`}
                    className="rounded-[10px] border border-rule bg-verdict p-4"
                  >
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                      <span className="ct text-[13px] font-semibold text-ink">
                        {item.channel}
                      </span>
                      <span
                        className={`inline-block rounded-full border px-2.5 py-0.5 text-[11.5px] font-medium ${getEffortClass(
                          item.effort
                        )}`}
                      >
                        {t(`actions.effortBadges.${item.effort}`)}
                      </span>
                    </div>

                    <p className="text-[14.5px] leading-[1.55] font-medium text-ink">
                      {item.action}
                    </p>

                    <p className="mt-2 text-[12.5px] leading-[1.6] text-slate">
                      <span className="font-medium text-ink">
                        {t("actions.reasonLabel")}
                      </span>{" "}
                      {item.reason}
                    </p>

                    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px] text-slate">
                      {item.citation_share > 0 && (
                        <span className="num font-medium text-cite">
                          {t("actions.citationShare", {
                            share: Math.round(item.citation_share * 100),
                          })}
                        </span>
                      )}
                      {item.target_questions.length > 0 && (
                        <div className="w-full border-t border-rule pt-2">
                          <span className="font-medium text-ink">
                            {t("actions.questionsLabel")}
                          </span>
                          <ul className="m-0 mt-1 grid list-none gap-1 p-0">
                            {resolveQuestions(item.target_questions).map(
                              (q) => (
                                <li
                                  key={q.key}
                                  className="flex flex-wrap items-baseline gap-1.5"
                                >
                                  {q.stageLabel && (
                                    <span className="rounded-full border border-rule bg-card px-1.5 py-0 text-[10.5px] text-slate">
                                      {q.stageLabel}
                                    </span>
                                  )}
                                  <span className="text-ink">{q.text}</span>
                                </li>
                              )
                            )}
                          </ul>
                        </div>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Column 3: Fact Corrections */}
          <div className="flex flex-col rounded-[14px] border border-rule bg-card p-6">
            <div className="mb-4 border-b border-rule pb-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-[18px] text-ink">
                  {t("actions.columns.corrections.title")}
                </h3>
                <span className="num rounded-full border border-rule bg-verdict px-2.5 py-0.5 text-[12px] font-medium text-slate">
                  {filteredCorrections.length}
                </span>
              </div>
              <p className="mt-1 text-[13px] text-slate">
                {t("actions.columns.corrections.subtitle")}
              </p>
            </div>

            {filteredCorrections.length === 0 ? (
              <p className="py-6 text-center text-[13.5px] text-slate">
                {t("actions.emptyColumn")}
              </p>
            ) : (
              <ul className="m-0 grid list-none gap-4 p-0">
                {filteredCorrections.map((item) => (
                  <li
                    key={item.fact}
                    className="rounded-[10px] border border-rule bg-verdict p-4"
                  >
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[14px] font-semibold text-ink">
                        {item.fact}
                      </span>
                      <span
                        className={`inline-block rounded-full border px-2.5 py-0.5 text-[11.5px] font-medium ${getEffortClass(
                          item.effort
                        )}`}
                      >
                        {t(`actions.effortBadges.${item.effort}`)}
                      </span>
                    </div>

                    <div className="grid gap-1 rounded-[8px] border border-rule bg-card px-3 py-2 text-[12.5px]">
                      <div>
                        <span className="text-slate">
                          {t("actions.wrongLabel")}:{" "}
                        </span>
                        <span className="text-absent line-through">
                          {item.stated && item.stated.length > 0
                            ? item.stated.join(listSeparator)
                            : item.wrong_value}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate">
                          {t("actions.correctLabel")}:{" "}
                        </span>
                        <span className="font-semibold text-cite">
                          {item.correct}
                        </span>
                      </div>
                    </div>

                    <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11.5px] text-slate">
                      <span>{t("actions.wrongInLabel")}</span>
                      {item.wrong_in.map((pf) => (
                        <span
                          key={pf}
                          className="rounded border border-absent/40 px-1.5 py-0 text-absent"
                        >
                          {t.has(`platforms.${pf}`) ? t(`platforms.${pf}`) : pf}
                        </span>
                      ))}
                    </div>

                    <p className="mt-2 text-[12.5px] leading-[1.6] text-slate">
                      <span className="font-medium text-ink">
                        {t("actions.reasonLabel")}
                      </span>{" "}
                      {item.reason}
                    </p>

                    <p className="mt-1.5 text-[12px] text-slate">
                      <span className="font-medium text-ink">
                        {t("actions.publishLabel")}
                      </span>{" "}
                      {item.where_to_publish}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

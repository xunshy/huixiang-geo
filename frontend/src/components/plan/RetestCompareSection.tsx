"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import type { CompareResponse, PlanResponse } from "@/types/plan";

interface RetestCompareSectionProps {
  plan: PlanResponse;
  compare: CompareResponse | null;
}

type CompareMode = "actual" | "target";

function pct(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return "—";
  }
  return `${Math.round(value * 100)}%`;
}

function deltaPp(
  before: number | null | undefined,
  after: number | null | undefined
): number | null {
  if (
    before === null ||
    before === undefined ||
    after === null ||
    after === undefined
  ) {
    return null;
  }
  return Math.round((after - before) * 100);
}

export function RetestCompareSection({
  plan,
  compare,
}: RetestCompareSectionProps) {
  const t = useTranslations("planPage");
  const [mode, setMode] = useState<CompareMode>("actual");

  if (!compare) {
    const targetItems = [
      {
        key: "mentionRate",
        label: t("retest.metrics.mentionRate"),
        value: pct(plan.targets.mention_rate),
      },
      {
        key: "citationRate",
        label: t("retest.metrics.citationRate"),
        value: pct(plan.targets.citation_rate),
      },
      {
        key: "sov",
        label: t("retest.metrics.sov"),
        value: pct(plan.targets.sov),
      },
    ];

    return (
      <section
        id="retest"
        className="border-b border-rule py-[72px] lg:py-[88px]"
      >
        <div className="wrap">
          <div className="mb-8 grid max-w-[40em] gap-3">
            <h2 className="text-[clamp(25px,3.4vw,31px)] text-ink">
              {t("retest.noCompareTitle")}
            </h2>
            <p className="max-w-[36em] text-slate">
              {t("retest.noCompareDesc", { days: plan.retest_after_days })}
            </p>
          </div>

          <div className="grid grid-cols-1 overflow-hidden rounded-[14px] border border-rule bg-card sm:grid-cols-3">
            {targetItems.map((item, idx) => (
              <div
                key={item.key}
                className={`p-6 ${
                  idx === 0
                    ? ""
                    : "border-t border-rule sm:border-l sm:border-t-0"
                }`}
              >
                <div className="text-[13px] text-slate">{item.label}</div>
                <div className="num mt-2 text-[31px] leading-[1.15] font-bold text-ink">
                  {item.value}
                </div>
                <div className="mt-1 text-[12.5px] text-cite">
                  {t("retest.targetBadge")}
                </div>
              </div>
            ))}
          </div>

          {plan.targets_note && (
            <p className="mt-4 text-[13.5px] text-slate">{plan.targets_note}</p>
          )}
        </div>
      </section>
    );
  }

  const isActual = mode === "actual";
  const showSampleBadge = plan.is_sample || compare.is_sample;

  const cards = [
    {
      key: "mentionRate",
      label: t("retest.metrics.mentionRate"),
      before: compare.before.mention_rate,
      after: isActual
        ? compare.after.mention_rate
        : plan.targets.mention_rate,
      target: plan.targets.mention_rate,
    },
    {
      key: "citationRate",
      label: t("retest.metrics.citationRate"),
      before: compare.before.citation_rate,
      after: isActual
        ? compare.after.citation_rate
        : plan.targets.citation_rate,
      target: plan.targets.citation_rate,
    },
    {
      key: "sov",
      label: t("retest.metrics.sov"),
      before: compare.before.sov,
      after: isActual ? compare.after.sov : plan.targets.sov,
      target: plan.targets.sov,
    },
  ];

  return (
    <section
      id="retest"
      className="border-b border-rule py-[72px] lg:py-[88px]"
    >
      <div className="wrap">
        <div className="mb-8 flex flex-col justify-between gap-5 lg:flex-row lg:items-end">
          <div className="grid max-w-[40em] gap-3">
            <h2 className="text-[clamp(25px,3.4vw,31px)] text-ink">
              <span>{t("retest.heading")}</span>
              {showSampleBadge && (
                <span className="ml-2.5 inline-block rounded-full border border-absent px-[9px] py-[1px] align-middle font-sans text-[12px] font-medium text-absent">
                  {t("badges.sample")}
                </span>
              )}
            </h2>
            <p className="max-w-[36em] text-slate">{t("retest.lead")}</p>
          </div>

          <div
            role="group"
            aria-label={t("retest.heading")}
            className="inline-flex w-fit flex-wrap gap-1 rounded-[10px] border border-rule bg-card p-1"
          >
            <button
              type="button"
              onClick={() => setMode("actual")}
              className={`cursor-pointer rounded-[8px] px-3 py-1.5 text-[13px] font-medium transition-colors ${
                isActual
                  ? "bg-ink text-white"
                  : "text-slate hover:text-ink"
              }`}
            >
              {t("retest.modeActual")}
            </button>
            <button
              type="button"
              onClick={() => setMode("target")}
              className={`cursor-pointer rounded-[8px] px-3 py-1.5 text-[13px] font-medium transition-colors ${
                !isActual
                  ? "bg-ink text-white"
                  : "text-slate hover:text-ink"
              }`}
            >
              {t("retest.modeTarget")}
            </button>
          </div>
        </div>

        {/* Core 3 metrics unified card matching prototype .retest */}
        <div className="grid grid-cols-1 overflow-hidden rounded-[14px] border border-rule bg-card sm:grid-cols-3">
          {cards.map((item, idx) => {
            const diff = deltaPp(item.before, item.after);
            const reached =
              isActual &&
              item.after !== null &&
              item.target !== null &&
              item.after >= item.target;
            const scaleMax = Math.max(item.after ?? 0, item.target ?? 0, 0.5);
            const beforePctWidth = Math.round(((item.before ?? 0) / scaleMax) * 100);
            const afterPctWidth = Math.round(((item.after ?? 0) / scaleMax) * 100);

            return (
              <div
                key={item.key}
                className={`p-6 ${
                  idx === 0
                    ? ""
                    : "border-t border-rule sm:border-l sm:border-t-0"
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-[13px] text-slate">
                  <span>{item.label}</span>
                  <span
                    className={`num rounded-full px-2 py-0.5 text-[11.5px] font-medium ${
                      reached
                        ? "border border-cite/40 bg-cite/10 text-cite"
                        : "border border-rule bg-verdict text-slate"
                    }`}
                  >
                    {reached ? t("retest.reached") : t("retest.inProgress")}
                  </span>
                </div>

                <div className="mt-2 flex flex-wrap items-baseline gap-2.5">
                  <span className="num text-[15px] text-slate line-through">
                    {pct(item.before)}
                  </span>
                  <span className="num text-[31px] leading-[1.15] font-bold text-ink">
                    {pct(item.after)}
                  </span>
                  {diff !== null && (
                    <span className="num text-[13px] font-semibold text-cite">
                      {t("retest.deltaPp", { value: diff })}
                    </span>
                  )}
                </div>

                {/* Comparison bar */}
                <div className="mt-4 grid gap-1.5">
                  <div className="relative h-2.5 w-full overflow-hidden rounded-full bg-[#EEF0F3]">
                    <div
                      className="absolute inset-y-0 left-0 rounded-full bg-cite transition-all duration-300"
                      style={{ width: `${afterPctWidth}%` }}
                    />
                    <div
                      className="absolute inset-y-0 left-0 rounded-full bg-ink/25"
                      style={{ width: `${beforePctWidth}%` }}
                    />
                  </div>
                  <div className="num flex items-center justify-between text-[12px] text-slate">
                    <span>
                      {t("retest.beforeBadge")}: {pct(item.before)}
                    </span>
                    <span>
                      {t("retest.targetLabel", { value: pct(item.target) })}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Platform breakdown + completed actions summary */}
        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[1.25fr_1fr]">
          <div className="rounded-[14px] border border-rule bg-card p-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-[17px] text-ink">
                {t("retest.tableTitle")}
              </h3>
              <span className="num text-[12.5px] text-slate">
                {compare.before.tested_at} → {compare.after.tested_at}
              </span>
            </div>

            {/* Mobile stacked breakdown so 375px viewports never clip columns */}
            <div className="grid gap-3 sm:hidden">
              {compare.by_platform.map((row) => {
                const mentionDelta = deltaPp(
                  row.before_mention_rate,
                  row.after_mention_rate
                );
                const citeDelta = deltaPp(
                  row.before_citation_rate,
                  row.after_citation_rate
                );
                return (
                  <div
                    key={row.platform}
                    className="rounded-[10px] border border-rule bg-verdict p-3.5 text-[13px]"
                  >
                    <div className="mb-2 font-semibold text-ink">
                      {t(`platforms.${row.platform}`)}
                    </div>
                    <div className="grid gap-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate">
                          {t("retest.tableHeaders.mentionBeforeAfter")}
                        </span>
                        <span className="num">
                          <span className="text-slate line-through">
                            {pct(row.before_mention_rate)}
                          </span>{" "}
                          <span aria-hidden="true" className="text-slate">
                            →
                          </span>{" "}
                          <span className="font-semibold text-ink">
                            {pct(row.after_mention_rate)}
                          </span>{" "}
                          <span className="text-[12px] text-cite">
                            ({mentionDelta !== null ? `+${mentionDelta}pp` : "—"})
                          </span>
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate">
                          {t("retest.tableHeaders.citationBeforeAfter")}
                        </span>
                        <span className="num">
                          <span className="text-slate line-through">
                            {pct(row.before_citation_rate)}
                          </span>{" "}
                          <span aria-hidden="true" className="text-slate">
                            →
                          </span>{" "}
                          <span className="font-semibold text-ink">
                            {pct(row.after_citation_rate)}
                          </span>{" "}
                          <span className="text-[12px] text-cite">
                            ({citeDelta !== null ? `+${citeDelta}pp` : "—"})
                          </span>
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="hidden overflow-x-auto sm:block">
              <table className="w-full min-w-[380px] border-collapse text-left text-[13.5px]">
                <thead>
                  <tr className="border-b border-rule text-slate">
                    <th className="py-2 pr-3 font-medium">
                      {t("retest.tableHeaders.platform")}
                    </th>
                    <th className="py-2 px-3 font-medium">
                      {t("retest.tableHeaders.mentionBeforeAfter")}
                    </th>
                    <th className="py-2 pl-3 font-medium">
                      {t("retest.tableHeaders.citationBeforeAfter")}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {compare.by_platform.map((row) => {
                    const mentionDelta = deltaPp(
                      row.before_mention_rate,
                      row.after_mention_rate
                    );
                    const citeDelta = deltaPp(
                      row.before_citation_rate,
                      row.after_citation_rate
                    );
                    return (
                      <tr
                        key={row.platform}
                        className="border-b border-rule last:border-b-0"
                      >
                        <td className="py-3 pr-3 font-medium text-ink">
                          {t(`platforms.${row.platform}`)}
                        </td>
                        <td className="num py-3 px-3">
                          <span className="text-slate line-through">
                            {pct(row.before_mention_rate)}
                          </span>{" "}
                          <span aria-hidden="true" className="text-slate">
                            →
                          </span>{" "}
                          <span className="font-semibold text-ink">
                            {pct(row.after_mention_rate)}
                          </span>{" "}
                          <span className="text-[12px] text-cite">
                            ({mentionDelta !== null ? `+${mentionDelta}pp` : "—"})
                          </span>
                        </td>
                        <td className="num py-3 pl-3">
                          <span className="text-slate line-through">
                            {pct(row.before_citation_rate)}
                          </span>{" "}
                          <span aria-hidden="true" className="text-slate">
                            →
                          </span>{" "}
                          <span className="font-semibold text-ink">
                            {pct(row.after_citation_rate)}
                          </span>{" "}
                          <span className="text-[12px] text-cite">
                            ({citeDelta !== null ? `+${citeDelta}pp` : "—"})
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <div className="flex flex-col gap-4 rounded-[14px] border border-rule bg-card p-6">
            <h3 className="text-[17px] text-ink">{t("retest.summaryTitle")}</h3>

            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-[10px] border border-rule bg-verdict p-3.5">
                <div className="text-[12.5px] text-slate">
                  {t("retest.scoreSummary")}
                </div>
                <div className="num mt-1 flex items-baseline gap-2">
                  <span className="text-[14px] text-slate line-through">
                    {compare.before.score}
                  </span>
                  <span className="text-[24px] font-bold text-ink">
                    {compare.after.score}
                  </span>
                </div>
              </div>
              <div className="rounded-[10px] border border-rule bg-verdict p-3.5">
                <div className="text-[12.5px] text-slate">
                  {t("retest.accuracySummary")}
                </div>
                <div className="num mt-1 flex items-baseline gap-2">
                  <span className="text-[14px] text-slate line-through">
                    {pct(compare.before.accuracy_rate)}
                  </span>
                  <span className="text-[24px] font-bold text-cite">
                    {pct(compare.after.accuracy_rate)}
                  </span>
                </div>
              </div>
            </div>

            <p className="text-[13px] leading-[1.65] text-slate">
              {plan.targets_note}
            </p>

            <div className="border-t border-rule pt-3">
              <div className="mb-2 text-[13px] font-semibold text-ink">
                {t("retest.actionsDoneHeading")}
              </div>
              <ul className="m-0 list-disc pl-[1.15em] text-[13px] leading-[1.65] text-slate">
                {compare.completed_actions_summary.map((item) => (
                  <li key={item} className="my-1">
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

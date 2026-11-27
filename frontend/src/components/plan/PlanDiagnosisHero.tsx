"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { IS_API_MODE } from "@/lib/api";
import type { PlanResponse } from "@/types/plan";

interface PlanDiagnosisHeroProps {
  plan: PlanResponse;
  onBookClick: () => void;
}

export function PlanDiagnosisHero({
  plan,
  onBookClick,
}: PlanDiagnosisHeroProps) {
  const t = useTranslations("planPage");
  const formattedDate = plan.generated_at.slice(0, 10);
  const reportHref =
    IS_API_MODE && plan.run_id
      ? `/report?run=${encodeURIComponent(plan.run_id)}`
      : "/report";

  return (
    <section className="border-b border-rule py-12 lg:py-16">
      <div className="wrap">
        {/* Sub-navigation: cross-page breadcrumbs + in-page section anchors */}
        <div className="mb-8 flex flex-wrap items-center justify-between gap-3 border-b border-rule pb-4 text-[13.5px]">
          <nav
            aria-label="Breadcrumb"
            className="flex flex-wrap items-center gap-2 text-slate"
          >
            <Link href="/" className="no-underline hover:text-ink">
              {t("subnav.home")}
            </Link>
            <span aria-hidden="true">/</span>
            <Link href="/detect" className="no-underline hover:text-ink">
              {t("subnav.detect")}
            </Link>
            <span aria-hidden="true">/</span>
            <Link href={reportHref} className="no-underline hover:text-ink">
              {t("subnav.report")}
            </Link>
            <span aria-hidden="true">/</span>
            <span className="font-medium text-ink">{t("subnav.plan")}</span>
          </nav>

          <div className="flex flex-wrap items-center gap-4 text-slate">
            <a href="#gaps" className="no-underline hover:text-ink">
              {t("subnav.anchorGaps")}
            </a>
            <a href="#actions" className="no-underline hover:text-ink">
              {t("subnav.anchorActions")}
            </a>
            <a href="#retest" className="no-underline hover:text-ink">
              {t("subnav.anchorRetest")}
            </a>
            <a href="#service" className="no-underline hover:text-ink">
              {t("subnav.anchorService")}
            </a>
          </div>
        </div>

        {/* Title + Sample / Custom badges */}
        <div className="mb-6 grid gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-block rounded-full border border-cite/40 bg-cite/5 px-3 py-0.5 text-[12px] font-medium text-cite">
              {t("badges.custom")}
            </span>
            {plan.is_sample && (
              <span className="inline-block rounded-full border border-absent px-2.5 py-0.5 text-[12px] font-medium text-absent">
                {t("badges.sample")}
              </span>
            )}
          </div>

          <h1 className="text-[clamp(28px,4vw,40px)] leading-[1.25] text-ink">
            {t("hero.heading", { brand: plan.brand_name })}
          </h1>

          <p className="num text-[13.5px] text-slate">
            {plan.site_url} · {plan.industry} ·{" "}
            {t("hero.runMeta", { runId: plan.run_id, date: formattedDate })}
          </p>
        </div>

        {/* One-line advisor diagnosis card */}
        <div className="rounded-[14px] border border-rule border-l-4 border-l-ink bg-card p-6 sm:p-7">
          <div className="mb-2 text-[12.5px] font-semibold tracking-wide text-slate uppercase">
            {t("hero.diagnosisLabel")}
          </div>

          <p className="max-w-[40em] font-serif text-[clamp(18px,2.2vw,23px)] leading-[1.55] font-semibold text-ink">
            {plan.headline}
          </p>

          {/* Quantitative basis strip */}
          <div className="mt-5 flex flex-wrap gap-2.5 border-t border-rule pt-4 text-[13px] text-slate">
            <span className="num rounded-full border border-rule bg-verdict px-3 py-1 text-ink">
              {t("hero.basisQuestions", {
                questions: plan.summary_basis.questions,
                platforms: plan.summary_basis.platforms,
                samples: plan.summary_basis.samples,
                answers: plan.summary_basis.answers,
              })}
            </span>
            <span className="num rounded-full border border-rule bg-verdict px-3 py-1 text-ink">
              {t("hero.basisScore", { score: plan.summary_basis.score })}
            </span>
            <span className="num rounded-full border border-rule bg-verdict px-3 py-1 text-ink">
              {t("hero.basisGaps", { count: plan.gaps.length })}
            </span>
            <span className="num rounded-full border border-rule bg-verdict px-3 py-1 text-cite">
              {t("hero.basisRetest", { days: plan.retest_after_days })}
            </span>
          </div>

          <div className="mt-6 flex flex-wrap gap-3">
            <button type="button" onClick={onBookClick} className="btn">
              {t("hero.bookCta")}
            </button>
            <Link href={reportHref} className="btn ghost">
              {t("hero.reportCta")}
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}

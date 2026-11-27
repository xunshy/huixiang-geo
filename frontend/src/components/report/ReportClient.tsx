"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { ApiErrorState } from "@/components/ApiErrorState";
import { MetricsOverview } from "@/components/report/MetricsOverview";
import { PlatformMatrix } from "@/components/report/PlatformMatrix";
import { CompetitorSovChart } from "@/components/report/CompetitorSovChart";
import { CitationSourcesChart } from "@/components/report/CitationSourcesChart";
import { AnswerAuditList } from "@/components/report/AnswerAuditList";
import { IS_API_MODE } from "@/lib/api";
import {
  getMockAnswers,
  getMockReportBundle,
  reportDataSource,
} from "@/mocks/report";
import type { Locale } from "@/i18n/config";
import {
  REPORT_PLATFORMS,
  type AnswerFilter,
  type AnswerItem,
  type PlatformId,
  type QuestionStage,
  type ReportBundle,
} from "@/types/report";

interface ReportClientProps {
  runId?: string;
}

export function ReportClient({ runId = "" }: ReportClientProps) {
  const locale = useLocale() as Locale;
  const t = useTranslations("reportPage");

  const effectiveRunId = runId.trim() || (IS_API_MODE ? "" : "run_demo_001");

  const [filter, setFilter] = useState<AnswerFilter>({
    platform: "all",
    stage: "all",
    mentioned: "all",
  });
  const [pdfNotice, setPdfNotice] = useState(false);

  const [remoteBundle, setRemoteBundle] = useState<ReportBundle | null>(null);
  const [remoteAnswers, setRemoteAnswers] = useState<AnswerItem[] | null>(null);
  const [reportError, setReportError] = useState<unknown>(null);
  const [answersError, setAnswersError] = useState<unknown>(null);
  const [reloadTick, setReloadTick] = useState(0);

  const fetchAll = useCallback(() => {
    setReloadTick((v) => v + 1);
  }, []);

  useEffect(() => {
    if (!IS_API_MODE || !effectiveRunId) return;
    let cancelled = false;

    reportDataSource
      .getReport(effectiveRunId, locale)
      .then((data) => {
        if (!cancelled) {
          setRemoteBundle(data);
          setReportError(null);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setRemoteBundle(null);
          setReportError(err);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [effectiveRunId, locale, reloadTick]);

  useEffect(() => {
    if (!IS_API_MODE || !effectiveRunId) return;
    let cancelled = false;

    reportDataSource
      .getAnswers(effectiveRunId, filter, locale)
      .then((res) => {
        if (!cancelled) {
          setRemoteAnswers(res.items);
          setAnswersError(null);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setRemoteAnswers(null);
          setAnswersError(err);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [effectiveRunId, filter, locale, reloadTick]);

  const bundle = IS_API_MODE
    ? remoteBundle
    : getMockReportBundle(effectiveRunId, locale);

  const answers = useMemo(() => {
    if (!IS_API_MODE) {
      return getMockAnswers(filter, locale).items;
    }
    return remoteAnswers ?? [];
  }, [filter, locale, remoteAnswers]);

  const availablePlatforms = useMemo<PlatformId[]>(() => {
    if (!bundle) return [];
    const fromMeta = bundle.report.meta.platforms_list;
    if (Array.isArray(fromMeta) && fromMeta.length > 0) {
      return fromMeta;
    }
    const keys = Array.from(
      new Set([
        ...Object.keys(bundle.report.by_platform),
        ...Object.keys(bundle.report.matrix),
      ])
    ) as PlatformId[];
    return keys.length > 0 ? keys : [...REPORT_PLATFORMS];
  }, [bundle]);

  const enrichedContext = useMemo(() => {
    if (!bundle) return null;
    if (!IS_API_MODE) return bundle.context;
    const issuesCount = answers.filter(
      (a) =>
        a.analysis &&
        a.analysis.accuracy.checked !== false &&
        !a.analysis.accuracy.ok
    ).length;
    return {
      ...bundle.context,
      accuracyIssuesCount: issuesCount,
    };
  }, [bundle, answers]);

  const handleSelectCell = (platform: PlatformId, stage: QuestionStage) => {
    setFilter((prev) => {
      if (prev.platform === platform && prev.stage === stage) {
        return { ...prev, platform: "all", stage: "all" };
      }
      return { ...prev, platform, stage };
    });
  };

  const handleClearCellFilter = () => {
    setFilter((prev) => ({ ...prev, platform: "all", stage: "all" }));
  };

  const handleResetFilter = () => {
    setFilter({ platform: "all", stage: "all", mentioned: "all" });
  };

  const planHref =
    IS_API_MODE && effectiveRunId
      ? `/plan?run=${encodeURIComponent(effectiveRunId)}`
      : "/plan";

  const pdfUrl = effectiveRunId
    ? reportDataSource.getPdfUrl(effectiveRunId, locale)
    : "";

  if (IS_API_MODE && !effectiveRunId) {
    return (
      <>
        <Header />
        <main className="py-14">
          <div className="wrap">
            <div className="mx-auto max-w-[680px] rounded-[14px] border border-rule bg-card p-6 sm:p-8">
              <h1 className="text-[22px] font-bold text-ink">
                {t("states.missingRunTitle")}
              </h1>
              <p className="mt-2 text-[14.5px] leading-[1.7] text-slate">
                {t("states.missingRunDesc")}
              </p>
              <div className="mt-5 flex flex-wrap gap-3">
                <Link href="/detect" className="btn">
                  {t("header.gotoDetect")}
                </Link>
                <Link href="/" className="btn ghost">
                  {t("nav.home")}
                </Link>
              </div>
            </div>
          </div>
        </main>
        <Footer />
      </>
    );
  }

  if (IS_API_MODE && reportError) {
    return (
      <>
        <Header />
        <main className="py-14">
          <div className="wrap">
            <ApiErrorState
              error={reportError}
              onRetry={fetchAll}
              primaryActionHref="/detect"
              primaryActionLabel={t("header.gotoDetect")}
            />
          </div>
        </main>
        <Footer />
      </>
    );
  }

  if (!bundle || !enrichedContext) {
    return (
      <>
        <Header />
        <main className="py-20">
          <div className="wrap text-center text-[15px] text-slate">
            {t("states.loading")}
          </div>
        </main>
        <Footer />
      </>
    );
  }

  const { report, questions } = bundle;
  const context = enrichedContext;

  return (
    <>
      <Header />
      <main className="py-10 lg:py-14">
        <div className="wrap grid gap-6">
          {/* Breadcrumb */}
          <nav
            aria-label={t("nav.breadcrumbLabel")}
            className="flex flex-wrap items-center gap-2 text-[13px] text-slate"
          >
            <Link href="/" className="text-slate no-underline hover:text-ink">
              {t("nav.home")}
            </Link>
            <span aria-hidden="true">/</span>
            <Link
              href="/detect"
              className="text-slate no-underline hover:text-ink"
            >
              {t("nav.detect")}
            </Link>
            <span aria-hidden="true">/</span>
            <span className="font-medium text-ink">{t("nav.report")}</span>
            <span aria-hidden="true">/</span>
            <Link
              href={planHref}
              className="text-slate no-underline hover:text-ink"
            >
              {t("nav.plan")}
            </Link>
          </nav>

          {/* Report page header */}
          <div className="flex flex-col justify-between gap-4 border-b border-rule pb-6 lg:flex-row lg:items-end">
            <div className="grid gap-2.5">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-[clamp(25px,3.6vw,35px)] text-ink">
                  {t("header.title")}
                </h1>
                {context.isSample && (
                  <span className="inline-block rounded-full border border-absent px-2.5 py-[2px] text-[12px] font-medium text-absent">
                    {t("header.sampleBadge")}
                  </span>
                )}
              </div>

              <p className="num text-[14px] text-slate">
                {t("header.metaLine", {
                  questions: report.meta.questions,
                  platforms: report.meta.platforms,
                  samples: report.meta.samples,
                  answers: report.meta.answers,
                  collectedVia: report.meta.collected_via,
                })}
              </p>

              <div className="flex flex-wrap items-center gap-2 text-[12.5px] text-slate">
                <span className="rounded-full border border-rule bg-card px-2.5 py-[1px] text-ink">
                  {context.siteDomain
                    ? `${context.brandName} · ${context.siteDomain}`
                    : context.brandName}
                </span>
                <span className="num rounded-full border border-rule bg-card px-2.5 py-[1px]">
                  {t("header.runLabel")}: {context.runId}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {IS_API_MODE ? (
                <a
                  href={pdfUrl}
                  download
                  className="btn ghost"
                >
                  {t("header.exportPdf")}
                </a>
              ) : (
                <button
                  type="button"
                  onClick={() => setPdfNotice(true)}
                  className="btn ghost"
                >
                  {t("header.exportPdf")}
                </button>
              )}
              <Link href={planHref} className="btn">
                {t("header.gotoPlan")}
              </Link>
            </div>
          </div>

          {context.isSample && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-[#f0c7b3] bg-[#FFF8F4] px-4 py-3 text-[13.5px] text-ink">
              <div className="flex items-center gap-2.5">
                <span className="shrink-0 rounded-full border border-absent px-2 py-[1px] text-[11.5px] font-medium text-absent">
                  {t("header.sampleBadge")}
                </span>
                <span>
                  {IS_API_MODE
                    ? t("header.sampleBannerApi")
                    : t("header.sampleBanner")}
                </span>
              </div>
              <Link
                href="/detect"
                className="shrink-0 text-[13px] font-medium text-cite underline-offset-2 hover:underline"
              >
                {t("header.gotoDetect")}
              </Link>
            </div>
          )}

          {pdfNotice && !IS_API_MODE && (
            <div
              role="status"
              className="flex items-center justify-between gap-3 rounded-[10px] border border-rule bg-card px-4 py-2.5 text-[13px] text-slate"
            >
              <span>{t("header.pdfSampleHint")}</span>
              <button
                type="button"
                onClick={() => setPdfNotice(false)}
                className="cursor-pointer font-medium text-ink hover:text-cite"
              >
                ×
              </button>
            </div>
          )}

          {/* 1. Core + Secondary Metrics */}
          <MetricsOverview report={report} context={context} />

          {/* 2. Platform × Decision Stage Heatmap Matrix */}
          <PlatformMatrix
            report={report}
            availablePlatforms={availablePlatforms}
            selectedPlatform={filter.platform ?? "all"}
            selectedStage={filter.stage ?? "all"}
            onSelectCell={handleSelectCell}
            onClearCellFilter={handleClearCellFilter}
          />

          {/* 3. Competitor SOV & Citation Sources side-by-side */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <CompetitorSovChart report={report} context={context} />
            <CitationSourcesChart
              report={report}
              context={context}
              availablePlatforms={availablePlatforms}
            />
          </div>

          {/* 4. Filterable Answer-by-Answer Audit */}
          {IS_API_MODE && answersError ? (
            <ApiErrorState
              error={answersError}
              onRetry={fetchAll}
              primaryActionHref="/detect"
              primaryActionLabel={t("header.gotoDetect")}
            />
          ) : (
            <AnswerAuditList
              answers={answers}
              questions={questions}
              context={context}
              availablePlatforms={availablePlatforms}
              citationUnsupportedPlatforms={
                report.meta.citation_unsupported_platforms ?? []
              }
              filter={filter}
              onFilterChange={setFilter}
              onResetFilter={handleResetFilter}
            />
          )}
        </div>
      </main>
      <Footer />
    </>
  );
}

"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { useTranslations } from "next-intl";
import type {
  DetectApiClient,
  DetectPlatformId,
  Project,
  RunCreateResponse,
  RunDetail,
} from "@/types/detect";

interface RunProgressStepProps {
  client: DetectApiClient;
  project: Project;
  runInit: RunCreateResponse;
  runDetail: RunDetail;
  questionsCount: number;
  selectedPlatforms: DetectPlatformId[];
  samples: number;
  onUpdateDetail: (next: RunDetail) => void;
  onRerunSetup: () => void;
  onStartNewProject: () => void;
}

export function RunProgressStep({
  client,
  project,
  runInit,
  runDetail,
  questionsCount,
  selectedPlatforms,
  samples,
  onUpdateDetail,
  onRerunSetup,
  onStartNewProject,
}: RunProgressStepProps) {
  const t = useTranslations("detectPage.progressStep");
  const tPlatforms = useTranslations("detectPage.platformStep.platforms");
  const router = useRouter();
  const detailRef = useRef(runDetail);
  const redirectedRef = useRef(false);

  useEffect(() => {
    detailRef.current = runDetail;
  }, [runDetail]);

  useEffect(() => {
    if (runDetail.status === "done" || runDetail.status === "failed") {
      return;
    }

    let cancelled = false;
    const pollOnce = () => {
      client
        .getRun(runInit.id)
        .then((next) => {
          if (!cancelled) {
            onUpdateDetail(next);
          }
        })
        .catch((err: unknown) => {
          if (!cancelled) {
            const msg = err instanceof Error ? err.message : "Polling failed";
            onUpdateDetail({
              status: "failed",
              progress: detailRef.current.progress,
              errors: [...detailRef.current.errors, msg],
            });
          }
        });
    };

    pollOnce();
    const timer = setInterval(pollOnce, 500);

    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [client, runInit.id, runDetail.status, onUpdateDetail]);

  useEffect(() => {
    if (runDetail.status !== "done" || redirectedRef.current) {
      return;
    }
    redirectedRef.current = true;
    const timer = setTimeout(() => {
      router.push(`/report?run=${encodeURIComponent(runInit.id)}`);
    }, 500);
    return () => clearTimeout(timer);
  }, [runDetail.status, runInit.id, router]);

  const total = Math.max(1, runDetail.progress.total || runInit.estimated_calls);
  const done = Math.min(total, runDetail.progress.done);
  const percent =
    runDetail.status === "done"
      ? 100
      : Math.min(99, Math.round((done / total) * 100));

  const statusToneClass =
    runDetail.status === "done"
      ? "border-cite bg-cite text-white"
      : runDetail.status === "failed"
        ? "border-absent bg-absent text-white"
        : runDetail.status === "running"
          ? "border-cite/40 bg-cite/10 text-cite"
          : "border-rule bg-paper text-slate";

  return (
    <section
      aria-labelledby="progress-step-heading"
      className="rounded-[14px] border border-rule bg-card p-5 sm:p-7"
    >
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4 border-b border-rule pb-5">
        <div className="max-w-[42em]">
          <h2
            id="progress-step-heading"
            className="text-[22px] text-ink sm:text-[25px]"
          >
            {t("heading")}
          </h2>
          <p className="mt-1.5 text-[15px] text-slate">{t("lead")}</p>
        </div>

        <span
          className={`inline-flex items-center rounded-full border px-3.5 py-1 text-[13px] font-semibold ${statusToneClass}`}
        >
          {t(`status.${runDetail.status}`)}
        </span>
      </div>

      {/* Run metadata */}
      <div className="mb-5 flex flex-wrap gap-x-6 gap-y-2 rounded-[10px] border border-rule bg-paper px-4 py-3 text-[13.5px]">
        <div>
          <span className="text-slate">{t("runIdLabel")}：</span>
          <code className="rounded bg-card px-1.5 py-0.5 font-mono text-[12.5px] text-ink border border-rule">
            {runInit.id}
          </code>
        </div>
        <div className="min-w-0">
          <span className="text-slate">{t("projectLabel")}：</span>
          <span className="font-medium text-ink">
            {project.aliases[0] || project.industry} ({project.site_url})
          </span>
        </div>
      </div>

      {/* Progress Bar */}
      <div className="rounded-[12px] border border-rule bg-paper/50 p-5">
        <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
          <span className="text-[14px] font-semibold text-ink">
            {t("progressLabel")}
          </span>
          <span className="num text-[14px] font-medium text-ink">
            {t("progressCount", { done, total })} · {percent}%
          </span>
        </div>

        <div
          role="progressbar"
          aria-label={t("progressLabel")}
          aria-valuemin={0}
          aria-valuemax={total}
          aria-valuenow={done}
          className="h-3 w-full overflow-hidden rounded-full bg-rule/60"
        >
          <div
            className={`h-full rounded-full transition-all duration-300 ${
              runDetail.status === "failed" ? "bg-absent" : "bg-cite"
            }`}
            style={{ width: `${percent}%` }}
          />
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 border-t border-rule pt-4 sm:grid-cols-4">
          <div>
            <span className="block text-[12px] text-slate">
              {t("summaryQuestions")}
            </span>
            <span className="num text-[18px] font-bold text-ink">
              {questionsCount}
            </span>
          </div>
          <div>
            <span className="block text-[12px] text-slate">
              {t("summaryPlatforms")}
            </span>
            <span className="num text-[18px] font-bold text-ink">
              {selectedPlatforms.length}
            </span>
          </div>
          <div>
            <span className="block text-[12px] text-slate">
              {t("summarySamples")}
            </span>
            <span className="num text-[18px] font-bold text-ink">
              {samples}
            </span>
          </div>
          <div>
            <span className="block text-[12px] text-slate">
              {t("summaryCost")}
            </span>
            <span className="num text-[18px] font-bold text-ink">
              ${runInit.estimated_cost_usd.toFixed(2)}
            </span>
          </div>
        </div>
      </div>

      {/* Platform status chips */}
      <div className="mt-5">
        <h3 className="mb-2.5 font-sans text-[14px] font-semibold text-ink">
          {t("platformListTitle")}
        </h3>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          {selectedPlatforms.map((pf) => {
            const label =
              runDetail.status === "done"
                ? t("platformDone")
                : runDetail.status === "running"
                  ? t("platformRunning")
                  : t("platformQueued");
            return (
              <div
                key={pf}
                className="flex items-center justify-between gap-2 rounded-[8px] border border-rule bg-card px-3 py-2.5 text-[13.5px]"
              >
                <span className="font-medium text-ink">
                  {tPlatforms(`${pf}.name`)}
                </span>
                <span
                  className={
                    runDetail.status === "done"
                      ? "font-medium text-cite"
                      : "text-slate"
                  }
                >
                  {label}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {client.mode === "mock" && runDetail.status !== "done" && (
        <p className="mt-4 text-[13px] text-slate">{t("mockHint")}</p>
      )}

      {runDetail.errors.length > 0 && (
        <div className="mt-5 rounded-[10px] border border-absent/40 bg-paper p-4">
          <h3 className="font-sans text-[14px] font-semibold text-absent">
            {t("errorsTitle")}
          </h3>
          <ul className="mt-1.5 list-disc pl-5 text-[13.5px] text-absent">
            {runDetail.errors.map((err, idx) => (
              <li key={idx}>{err}</li>
            ))}
          </ul>
        </div>
      )}

      {runDetail.status === "done" && (
        <div className="mt-6 rounded-[12px] border border-cite/35 bg-cite/5 p-5">
          <h3 className="font-serif text-[20px] text-ink">{t("doneTitle")}</h3>
          <p className="mt-1 text-[14.5px] text-slate">{t("doneDesc")}</p>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <Link
              href={`/report?run=${encodeURIComponent(runInit.id)}`}
              className="btn"
            >
              {t("viewReport")}
            </Link>
            <button type="button" onClick={onRerunSetup} className="btn ghost">
              {t("rerun")}
            </button>
            <button
              type="button"
              onClick={onStartNewProject}
              className="rounded-[8px] px-3 py-2 text-[14px] font-medium text-slate hover:text-ink"
            >
              {t("backToStep1")}
            </button>
          </div>
        </div>
      )}

      {runDetail.status === "failed" && (
        <div className="mt-6 flex flex-wrap gap-3">
          <button type="button" onClick={onRerunSetup} className="btn">
            {t("rerun")}
          </button>
          <button
            type="button"
            onClick={onStartNewProject}
            className="btn ghost"
          >
            {t("backToStep1")}
          </button>
        </div>
      )}
    </section>
  );
}

"use client";

import { useTranslations } from "next-intl";
import {
  DETECT_PLATFORMS,
  SAMPLE_OPTIONS,
  calculateRunEstimate,
} from "@/mocks/detect";
import type { DetectPlatformId } from "@/types/detect";

interface PlatformSelectStepProps {
  questionsCount: number;
  selectedPlatforms: DetectPlatformId[];
  samples: number;
  loading: boolean;
  onChangePlatforms: (next: DetectPlatformId[]) => void;
  onChangeSamples: (next: number) => void;
  onBack: () => void;
  onSubmit: () => void;
}

export function PlatformSelectStep({
  questionsCount,
  selectedPlatforms,
  samples,
  loading,
  onChangePlatforms,
  onChangeSamples,
  onBack,
  onSubmit,
}: PlatformSelectStepProps) {
  const t = useTranslations("detectPage.platformStep");

  const estimate = calculateRunEstimate(
    questionsCount,
    selectedPlatforms,
    samples
  );

  const togglePlatform = (id: DetectPlatformId) => {
    if (selectedPlatforms.includes(id)) {
      onChangePlatforms(selectedPlatforms.filter((p) => p !== id));
    } else {
      onChangePlatforms([...selectedPlatforms, id]);
    }
  };

  const selectPreset = (mode: "recommended" | "all" | "cn" | "global") => {
    if (mode === "recommended") {
      onChangePlatforms(
        DETECT_PLATFORMS.filter((p) => p.defaultSelected).map((p) => p.id)
      );
    } else if (mode === "all") {
      onChangePlatforms(DETECT_PLATFORMS.map((p) => p.id));
    } else if (mode === "cn") {
      onChangePlatforms(
        DETECT_PLATFORMS.filter((p) => p.region === "cn").map((p) => p.id)
      );
    } else {
      onChangePlatforms(
        DETECT_PLATFORMS.filter((p) => p.region === "global").map((p) => p.id)
      );
    }
  };

  return (
    <section
      aria-labelledby="platform-step-heading"
      className="grid grid-cols-1 gap-6 lg:grid-cols-[1.4fr_1fr] lg:items-start"
    >
      {/* Left: Platform cards + samples */}
      <div className="min-w-0 rounded-[14px] border border-rule bg-card p-5 sm:p-7">
        <div className="mb-5 border-b border-rule pb-5">
          <h2
            id="platform-step-heading"
            className="text-[22px] text-ink sm:text-[25px]"
          >
            {t("heading")}
          </h2>
          <p className="mt-1.5 text-[15px] text-slate">{t("lead")}</p>

          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => selectPreset("recommended")}
              className="rounded-full border border-rule bg-paper px-3 py-1 text-[12.5px] font-medium text-ink transition-colors hover:border-cite hover:text-cite"
            >
              {t("quickRecommended")}
            </button>
            <button
              type="button"
              onClick={() => selectPreset("all")}
              className="rounded-full border border-rule bg-paper px-3 py-1 text-[12.5px] font-medium text-ink transition-colors hover:border-cite hover:text-cite"
            >
              {t("quickAll")}
            </button>
            <button
              type="button"
              onClick={() => selectPreset("cn")}
              className="rounded-full border border-rule bg-paper px-3 py-1 text-[12.5px] font-medium text-ink transition-colors hover:border-cite hover:text-cite"
            >
              {t("quickCn")}
            </button>
            <button
              type="button"
              onClick={() => selectPreset("global")}
              className="rounded-full border border-rule bg-paper px-3 py-1 text-[12.5px] font-medium text-ink transition-colors hover:border-cite hover:text-cite"
            >
              {t("quickGlobal")}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {DETECT_PLATFORMS.map((pf) => {
            const checked = selectedPlatforms.includes(pf.id);
            return (
              <label
                key={pf.id}
                className={`flex cursor-pointer items-start gap-3 rounded-[10px] border p-3.5 transition-colors ${
                  checked
                    ? "border-cite bg-cite/5"
                    : "border-rule bg-card hover:border-slate/50"
                }`}
              >
                <input
                  type="checkbox"
                  name="detect-platform"
                  value={pf.id}
                  checked={checked}
                  onChange={() => togglePlatform(pf.id)}
                  className="mt-1 accent-cite"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[15px] font-semibold text-ink">
                      {t(`platforms.${pf.id}.name`)}
                    </span>
                    <span className="rounded-full border border-rule bg-card px-2 py-0.5 text-[11px] text-slate">
                      {pf.region === "global"
                        ? t("regionGlobal")
                        : t("regionCn")}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[13px] leading-snug text-slate">
                    {t(`platforms.${pf.id}.desc`)}
                  </p>
                  <p className="num mt-1 text-[12px] text-slate">
                    {t("unitCost", { cost: pf.unitCostUsd.toFixed(3) })}
                  </p>
                </div>
              </label>
            );
          })}
        </div>

        {/* Sample count selector */}
        <fieldset className="mt-6 rounded-[10px] border border-rule p-4">
          <legend className="px-1.5 text-[14px] font-semibold text-ink">
            {t("samplesLegend")}
          </legend>
          <p className="mb-3 text-[13px] text-slate">{t("samplesHint")}</p>
          <div className="flex flex-wrap gap-2.5">
            {SAMPLE_OPTIONS.map((opt) => {
              const active = samples === opt;
              return (
                <button
                  key={opt}
                  type="button"
                  onClick={() => onChangeSamples(opt)}
                  className={`num rounded-full border px-4 py-1.5 text-[13.5px] font-medium transition-colors ${
                    active
                      ? "border-cite bg-cite text-white"
                      : "border-rule bg-card text-ink hover:border-cite"
                  }`}
                >
                  {opt === 3
                    ? t("sampleRecommended", { count: opt })
                    : t("sampleOption", { count: opt })}
                </button>
              );
            })}
          </div>
        </fieldset>
      </div>

      {/* Right: Sticky estimate summary */}
      <aside className="rounded-[14px] border border-rule bg-card p-5 sm:p-6 lg:sticky lg:top-20">
        <h3 className="text-[20px] text-ink">{t("estimateTitle")}</h3>
        <p className="mt-1 text-[13px] text-slate">{t("estimateFormula")}</p>

        <dl className="mt-5 grid gap-3 border-t border-rule pt-4 text-[14px]">
          <div className="flex items-center justify-between gap-2">
            <dt className="text-slate">{t("estQuestions")}</dt>
            <dd className="num m-0 font-semibold text-ink">
              {t("estUnitsQuestions", { count: estimate.questionsCount })}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-2">
            <dt className="text-slate">{t("estPlatforms")}</dt>
            <dd className="num m-0 font-semibold text-ink">
              {t("estUnitsPlatforms", { count: estimate.platformsCount })}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-2">
            <dt className="text-slate">{t("estSamples")}</dt>
            <dd className="num m-0 font-semibold text-ink">
              {t("estUnitsSamples", { count: estimate.samples })}
            </dd>
          </div>

          <div className="my-1 border-t border-rule pt-3 flex items-baseline justify-between gap-2">
            <dt className="font-medium text-ink">{t("estTotalCalls")}</dt>
            <dd className="num m-0 font-serif text-[26px] font-bold text-ink">
              {t("estUnitsCalls", { count: estimate.estimatedCalls })}
            </dd>
          </div>

          <div className="flex items-center justify-between gap-2">
            <dt className="text-slate">{t("estCost")}</dt>
            <dd className="num m-0 font-semibold text-ink">
              ${estimate.estimatedCostUsd.toFixed(2)}
            </dd>
          </div>

          <div className="flex items-center justify-between gap-2">
            <dt className="text-slate">{t("estDuration")}</dt>
            <dd className="num m-0 font-medium text-ink">
              {t("estMinutesValue", { minutes: estimate.estimatedMinutes })}
            </dd>
          </div>
        </dl>

        {selectedPlatforms.length === 0 && (
          <p className="mt-4 text-[13.5px] font-medium text-absent">
            {t("noPlatformError")}
          </p>
        )}

        <div className="mt-6 grid gap-2.5">
          <button
            type="button"
            disabled={loading || selectedPlatforms.length === 0}
            onClick={onSubmit}
            className="btn w-full disabled:cursor-not-allowed disabled:opacity-50"
          >
            {loading ? t("submitting") : t("submit")}
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={onBack}
            className="btn ghost w-full"
          >
            {t("back")}
          </button>
        </div>
      </aside>
    </section>
  );
}

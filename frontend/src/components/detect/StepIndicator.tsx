"use client";

import { useTranslations } from "next-intl";
import type { DetectStep } from "@/types/detect";

interface StepItem {
  step: DetectStep;
  short: string;
  desc: string;
}

interface StepIndicatorProps {
  currentStep: DetectStep;
  maxReachedStep: DetectStep;
  onSelectStep: (step: DetectStep) => void;
}

export function StepIndicator({
  currentStep,
  maxReachedStep,
  onSelectStep,
}: StepIndicatorProps) {
  const t = useTranslations("detectPage.page");
  const steps = t.raw("steps") as StepItem[];

  return (
    <nav aria-label={t("stepsAriaLabel")} className="mt-6">
      <ol className="m-0 grid list-none grid-cols-1 gap-2 p-0 sm:grid-cols-5 sm:gap-3">
        {steps.map((item) => {
          const isCurrent = item.step === currentStep;
          const isCompleted = item.step < currentStep;
          const isReachable = item.step <= maxReachedStep;

          return (
            <li key={item.step} className="min-w-0">
              <button
                type="button"
                disabled={!isReachable}
                onClick={() => isReachable && onSelectStep(item.step)}
                aria-current={isCurrent ? "step" : undefined}
                className={`flex w-full items-center gap-2.5 rounded-[10px] border px-3 py-2.5 text-left transition-colors ${
                  isCurrent
                    ? "border-ink bg-card text-ink"
                    : isReachable
                      ? "cursor-pointer border-rule bg-card/70 text-ink hover:border-cite/60 hover:bg-card"
                      : "cursor-not-allowed border-rule/70 bg-paper text-slate opacity-65"
                }`}
              >
                <span
                  className={`num flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[12px] font-bold ${
                    isCurrent
                      ? "bg-ink text-white"
                      : isCompleted || isReachable
                        ? "bg-cite text-white"
                        : "border border-rule bg-card text-slate"
                  }`}
                >
                  {isCompleted ? "✓" : item.step}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] font-semibold leading-tight">
                    {item.short}
                  </span>
                  <span className="block truncate text-[11.5px] leading-tight text-slate">
                    {item.desc}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

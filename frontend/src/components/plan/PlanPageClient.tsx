"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { useLocaleSwitcher } from "@/components/I18nProvider";
import { ApiErrorState } from "@/components/ApiErrorState";
import { IS_API_MODE } from "@/lib/api";
import { planDataSource } from "@/mocks/plan";
import type { BookingTierId, CompareResponse, PlanResponse } from "@/types/plan";
import { PlanDiagnosisHero } from "./PlanDiagnosisHero";
import { GapListSection } from "./GapListSection";
import { ActionColumnsSection } from "./ActionColumnsSection";
import { RetestCompareSection } from "./RetestCompareSection";
import { PlanServiceSection } from "./PlanServiceSection";
import { BookingModal } from "./BookingModal";

interface PlanPageClientProps {
  runId?: string;
  beforeRunId?: string;
  afterRunId?: string;
}

export function PlanPageClient({
  runId = "",
  beforeRunId = "",
  afterRunId = "",
}: PlanPageClientProps) {
  const t = useTranslations("planPage");
  const { locale } = useLocaleSwitcher();

  const effectiveRunId =
    runId.trim() || (IS_API_MODE ? "" : "run_qingquan_base_01");

  const mockData = useMemo(
    () =>
      IS_API_MODE
        ? null
        : {
            plan: planDataSource.getMockPlan(locale),
            compare: planDataSource.getMockCompare(locale),
          },
    [locale]
  );

  const [liveData, setLiveData] = useState<{
    plan: PlanResponse;
    compare: CompareResponse | null;
  } | null>(null);
  const [liveError, setLiveError] = useState<unknown>(null);
  const [reloadTick, setReloadTick] = useState(0);

  const [modalOpen, setModalOpen] = useState(false);
  const [selectedTier, setSelectedTier] = useState<BookingTierId>("quarterly");

  const handleRetry = useCallback(() => {
    setReloadTick((v) => v + 1);
  }, []);

  useEffect(() => {
    if (!IS_API_MODE || !effectiveRunId) return;

    let cancelled = false;

    planDataSource
      .fetchPlan({ runId: effectiveRunId, locale })
      .then(async (planRes) => {
        if (cancelled) return;
        let compareRes: CompareResponse | null = null;
        if (beforeRunId && afterRunId && planRes.project_id) {
          try {
            compareRes = await planDataSource.fetchCompare({
              projectId: planRes.project_id,
              beforeRunId,
              afterRunId,
              locale,
            });
          } catch {
            compareRes = null;
          }
        }
        if (!cancelled) {
          setLiveData({ plan: planRes, compare: compareRes });
          setLiveError(null);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setLiveData(null);
          setLiveError(err);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [effectiveRunId, beforeRunId, afterRunId, locale, reloadTick]);

  if (IS_API_MODE && !effectiveRunId) {
    return (
      <div className="wrap py-14">
        <div className="mx-auto max-w-[680px] rounded-[14px] border border-rule bg-card p-6 sm:p-8">
          <h1 className="text-[22px] font-bold text-ink">
            {t("states.missingRunTitle")}
          </h1>
          <p className="mt-2 text-[14.5px] leading-[1.7] text-slate">
            {t("states.missingRunDesc")}
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
            <Link href="/detect" className="btn">
              {t("states.gotoDetect")}
            </Link>
            <Link href="/" className="btn ghost">
              {t("subnav.home")}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (IS_API_MODE && liveError) {
    return (
      <div className="wrap py-14">
        <ApiErrorState
          error={liveError}
          onRetry={handleRetry}
          primaryActionHref="/detect"
          primaryActionLabel={t("states.gotoDetect")}
        />
      </div>
    );
  }

  const activeData = IS_API_MODE ? liveData : mockData;

  if (!activeData) {
    return (
      <div className="wrap py-20 text-center text-slate">
        {t("states.loading")}
      </div>
    );
  }

  const handleOpenBooking = (tier: BookingTierId = "quarterly") => {
    setSelectedTier(tier);
    setModalOpen(true);
  };

  return (
    <>
      <PlanDiagnosisHero
        plan={activeData.plan}
        onBookClick={() => handleOpenBooking("quarterly")}
      />
      <GapListSection
        gaps={activeData.plan.gaps}
        questions={activeData.plan.questions}
        questionRefs={activeData.plan.question_refs}
        isSample={activeData.plan.is_sample}
      />
      <ActionColumnsSection
        onsite={activeData.plan.onsite}
        offsite={activeData.plan.offsite}
        corrections={activeData.plan.corrections}
        questions={activeData.plan.questions}
        questionRefs={activeData.plan.question_refs}
      />
      <RetestCompareSection
        plan={activeData.plan}
        compare={activeData.compare}
      />
      <PlanServiceSection
        plan={activeData.plan}
        onSelectTier={(tier) => handleOpenBooking(tier)}
      />
      {modalOpen && (
        <BookingModal
          key={`${activeData.plan.brand_name}-${selectedTier}`}
          open={modalOpen}
          initialTier={selectedTier}
          plan={activeData.plan}
          onClose={() => setModalOpen(false)}
        />
      )}
    </>
  );
}

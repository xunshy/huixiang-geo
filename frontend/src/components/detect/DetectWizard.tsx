"use client";

import Link from "next/link";
import { useCallback, useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { useLocaleSwitcher } from "@/components/I18nProvider";
import { ApiRequestError } from "@/lib/api";
import { AI_MAINTENANCE, isMaintenanceError } from "@/lib/aiStatus";
import { saveRunContext } from "@/lib/runContextCache";
import { MaintenanceBanner, MaintenanceDialog } from "@/components/MaintenanceNotice";
import {
  DEFAULT_PROJECT_DRAFT_EN,
  DEFAULT_PROJECT_DRAFT_ZH,
  DETECT_PLATFORMS,
  getDetectClient,
} from "@/mocks/detect";
import type {
  BrandProfile,
  DetectPlatformId,
  DetectStep,
  Project,
  ProjectCreateInput,
  ProjectFormDraft,
  Question,
  QuestionGenerateConfig,
  RunCreateResponse,
  RunDetail,
} from "@/types/detect";
import { StepIndicator } from "./StepIndicator";
import { ProjectFormStep } from "./ProjectFormStep";
import { ProfileEditorStep } from "./ProfileEditorStep";
import { QuestionsEditorStep } from "./QuestionsEditorStep";
import { PlatformSelectStep } from "./PlatformSelectStep";
import { RunProgressStep } from "./RunProgressStep";

function parseCommaList(raw: string): string[] {
  return raw
    .split(/[,，\n]/)
    .map((s) => s.trim())
    .filter(Boolean);
}

const EMPTY_DRAFT: ProjectFormDraft = {
  site_url: "",
  industry: "",
  productsText: "",
  aliasesText: "",
  competitorsText: "",
  locale: "zh-CN",
};

export function DetectWizard() {
  const t = useTranslations("detectPage.page");
  const { locale } = useLocaleSwitcher();

  const client = useMemo(() => getDetectClient(locale), [locale]);

  const [step, setStep] = useState<DetectStep>(1);
  const [maxReachedStep, setMaxReachedStep] = useState<DetectStep>(1);
  const [hasCustomizedDraft, setHasCustomizedDraft] = useState(false);
  const [customDraft, setCustomDraft] = useState<ProjectFormDraft>(
    DEFAULT_PROJECT_DRAFT_ZH
  );

  const activeDraft = hasCustomizedDraft
    ? customDraft
    : locale === "en"
      ? DEFAULT_PROJECT_DRAFT_EN
      : DEFAULT_PROJECT_DRAFT_ZH;

  const [project, setProject] = useState<Project | null>(null);
  const [profile, setProfile] = useState<BrandProfile | null>(null);
  const [genConfig, setGenConfig] = useState<QuestionGenerateConfig>({
    per_stage: 5,
    branded_ratio: 0.2,
  });
  const [questions, setQuestions] = useState<Question[]>([]);
  const [selectedPlatforms, setSelectedPlatforms] = useState<
    DetectPlatformId[]
  >(() => DETECT_PLATFORMS.filter((p) => p.defaultSelected).map((p) => p.id));
  const [samples, setSamples] = useState<number>(3);
  const [runInit, setRunInit] = useState<RunCreateResponse | null>(null);
  const [runDetail, setRunDetail] = useState<RunDetail | null>(null);

  const [loading, setLoading] = useState(false);
  const [regenerating, setRegenerating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [canManualProfile, setCanManualProfile] = useState(false);
  const [maintenanceOpen, setMaintenanceOpen] = useState(false);
  const closeMaintenance = useCallback(() => setMaintenanceOpen(false), []);

  /** Route maintenance-type failures to the dialog instead of the red error banner. */
  const reportError = (err: unknown, fallback: string) => {
    if (isMaintenanceError(err)) {
      setMaintenanceOpen(true);
      return;
    }
    setErrorMsg(err instanceof Error && err.message ? err.message : fallback);
  };

  const buildFallbackProfile = useCallback((p: Project): BrandProfile => {
    const brand = p.aliases[0] || p.industry;
    return {
      business: `${brand} · ${p.industry}`.slice(0, 40),
      selling_points: p.products.slice(0, 2).map((item) => item.slice(0, 25)),
      audience: [],
      scenarios: [],
      facts: {},
    };
  }, []);

  const scrollToTop = useCallback(() => {
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "auto" });
    }
  }, []);

  const goToStep = useCallback(
    (target: DetectStep) => {
      setStep(target);
      scrollToTop();
    },
    [scrollToTop]
  );

  const advanceTo = useCallback(
    (nextStep: DetectStep) => {
      setStep(nextStep);
      setMaxReachedStep((prev) => (nextStep > prev ? nextStep : prev));
      scrollToTop();
    },
    [scrollToTop]
  );

  const handleDraftChange = (next: ProjectFormDraft) => {
    setHasCustomizedDraft(true);
    setCustomDraft(next);
  };

  const handleFillSample = () => {
    setHasCustomizedDraft(false);
    setCustomDraft(
      locale === "en" ? DEFAULT_PROJECT_DRAFT_EN : DEFAULT_PROJECT_DRAFT_ZH
    );
  };

  const handleClearDraft = () => {
    setHasCustomizedDraft(true);
    setCustomDraft({
      ...EMPTY_DRAFT,
      locale: locale === "en" ? "en-US" : "zh-CN",
    });
  };

  const handleCreateProject = async (draft: ProjectFormDraft) => {
    setErrorMsg(null);
    setCanManualProfile(false);
    if (AI_MAINTENANCE) {
      setMaintenanceOpen(true);
      return;
    }
    setLoading(true);
    let createdProject: Project | null = project;
    try {
      const payload: ProjectCreateInput = {
        site_url: draft.site_url.trim(),
        industry: draft.industry.trim(),
        products: parseCommaList(draft.productsText),
        aliases: parseCommaList(draft.aliasesText),
        competitors: parseCommaList(draft.competitorsText),
        locale: draft.locale,
      };
      createdProject = await client.createProject(payload);
      setProject(createdProject);
      const generatedProfile = await client.generateProfile(
        createdProject.id,
        payload
      );
      setProject({ ...createdProject, profile: generatedProfile });
      setProfile(generatedProfile);
      advanceTo(2);
    } catch (err: unknown) {
      if (isMaintenanceError(err)) {
        setMaintenanceOpen(true);
        return;
      }
      if (createdProject) {
        setCanManualProfile(true);
      }
      const fallbackMsg =
        err instanceof ApiRequestError
          ? err.message
          : err instanceof Error
            ? err.message
            : t("errorFallback");
      setErrorMsg(fallbackMsg);
    } finally {
      setLoading(false);
    }
  };

  const handleSkipCrawlToManualProfile = () => {
    if (!project) return;
    setErrorMsg(null);
    setCanManualProfile(false);
    setProfile(buildFallbackProfile(project));
    advanceTo(2);
  };

  const handleRegenerateProfile = async () => {
    if (!project) return;
    setErrorMsg(null);
    setRegenerating(true);
    try {
      const nextProfile = await client.generateProfile(project.id, project);
      setProfile(nextProfile);
    } catch (err: unknown) {
      reportError(err, "Failed to regenerate profile");
    } finally {
      setRegenerating(false);
    }
  };

  const handleConfirmProfileAndGenerateQuestions = async () => {
    if (!project || !profile) return;
    setErrorMsg(null);
    setLoading(true);
    try {
      const savedProfile = await client.updateProfile(project.id, profile);
      setProfile(savedProfile);
      setProject({ ...project, profile: savedProfile });

      const generatedQuestions = await client.generateQuestions(
        project.id,
        genConfig,
        { project, profile: savedProfile }
      );
      setQuestions(generatedQuestions);
      advanceTo(3);
    } catch (err: unknown) {
      reportError(err, "Failed to generate questions");
    } finally {
      setLoading(false);
    }
  };

  const handleRegenerateQuestions = async () => {
    if (!project) return;
    setErrorMsg(null);
    setRegenerating(true);
    try {
      const nextQuestions = await client.generateQuestions(
        project.id,
        genConfig,
        { project, profile: profile ?? undefined }
      );
      setQuestions(nextQuestions);
    } catch (err: unknown) {
      reportError(err, "Failed to regenerate questions");
    } finally {
      setRegenerating(false);
    }
  };

  const handleSaveQuestions = async () => {
    if (!project || questions.length === 0) return;
    setErrorMsg(null);
    setLoading(true);
    try {
      const saved = await client.replaceQuestions(project.id, questions);
      setQuestions(saved);
      advanceTo(4);
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to save questions"
      );
    } finally {
      setLoading(false);
    }
  };

  const handleLaunchRun = async () => {
    if (!project || selectedPlatforms.length === 0) return;
    setErrorMsg(null);
    setLoading(true);
    try {
      const createdRun = await client.createRun(
        project.id,
        {
          platforms: selectedPlatforms,
          samples,
        },
        { questionCount: questions.length }
      );
      let siteDomain = project.site_url;
      try {
        siteDomain = new URL(project.site_url).hostname.replace(/^www\./, "");
      } catch {
        // Keep raw string if URL parsing fails.
      }
      saveRunContext(createdRun.id, {
        projectId: project.id,
        brandName: project.aliases[0] || project.industry,
        siteUrl: project.site_url,
        siteDomain,
        industry: project.industry,
        aliases: project.aliases,
        competitors: project.competitors,
        questions,
      });
      setRunInit(createdRun);
      setRunDetail({
        status: createdRun.status,
        progress: { done: 0, total: createdRun.estimated_calls },
        errors: [],
      });
      advanceTo(5);
    } catch (err: unknown) {
      reportError(err, "Failed to start run");
    } finally {
      setLoading(false);
    }
  };

  const handleStartNewProject = () => {
    setProject(null);
    setProfile(null);
    setQuestions([]);
    setRunInit(null);
    setRunDetail(null);
    setMaxReachedStep(1);
    setStep(1);
  };

  return (
    <div className="bg-paper py-8 sm:py-12">
      <div className="wrap">
        {/* Page Header */}
        <div className="mb-8">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-[14px] font-medium text-cite no-underline hover:underline"
          >
            <span aria-hidden="true">←</span>
            <span>{t("backHome")}</span>
          </Link>

          <div className="mt-3 flex flex-wrap items-center gap-3">
            <h1 className="text-[clamp(26px,4vw,39px)] text-ink">
              {t("title")}
            </h1>
            <span
              className={`rounded-full border px-2.5 py-0.5 text-[12px] font-medium ${
                AI_MAINTENANCE || client.mode === "mock"
                  ? "border-absent text-absent"
                  : "border-cite text-cite"
              }`}
            >
              {AI_MAINTENANCE
                ? t("maintenanceBadge")
                : client.mode === "mock"
                  ? t("mockBadge")
                  : t("liveBadge")}
            </span>
          </div>
          <p className="mt-2 max-w-[42em] text-[15.5px] text-slate">
            {t("subtitle")}
          </p>

          <StepIndicator
            currentStep={step}
            maxReachedStep={maxReachedStep}
            onSelectStep={(target) => {
              setErrorMsg(null);
              goToStep(target);
            }}
          />
        </div>

        {AI_MAINTENANCE && <MaintenanceBanner />}
        <MaintenanceDialog open={maintenanceOpen} onClose={closeMaintenance} />

        {/* Global Error Banner */}
        {errorMsg && (
          <div
            role="alert"
            className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-absent/50 bg-card px-4 py-3 text-[14px] text-absent"
          >
            <div className="min-w-0 flex-1">
              <div className="font-semibold">{errorMsg}</div>
              <div className="mt-0.5 text-[12.5px] text-slate">
                {canManualProfile ? t("crawlErrorGuide") : t("errorGuide")}
              </div>
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-2">
              {canManualProfile && (
                <button
                  type="button"
                  onClick={handleSkipCrawlToManualProfile}
                  className="btn !px-3 !py-1.5 !text-[12.5px]"
                >
                  {t("manualProfileBtn")}
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setErrorMsg(null);
                  setCanManualProfile(false);
                }}
                className="rounded-[6px] border border-rule px-2.5 py-1 text-[12.5px] text-ink hover:border-cite"
              >
                {t("dismissError")}
              </button>
            </div>
          </div>
        )}

        {/* Active Step View */}
        {step === 1 && (
          <ProjectFormStep
            draft={activeDraft}
            loading={loading}
            onChange={handleDraftChange}
            onFillSample={handleFillSample}
            onClear={handleClearDraft}
            onSubmit={handleCreateProject}
          />
        )}

        {step === 2 && project && profile && (
          <ProfileEditorStep
            project={project}
            profile={profile}
            genConfig={genConfig}
            loading={loading}
            regenerating={regenerating}
            onChangeProfile={setProfile}
            onChangeGenConfig={setGenConfig}
            onRegenerateProfile={handleRegenerateProfile}
            onBack={() => goToStep(1)}
            onSubmit={handleConfirmProfileAndGenerateQuestions}
          />
        )}

        {step === 3 && (
          <QuestionsEditorStep
            questions={questions}
            loading={loading}
            regenerating={regenerating}
            onChangeQuestions={setQuestions}
            onRegenerate={handleRegenerateQuestions}
            onBack={() => goToStep(2)}
            onSubmit={handleSaveQuestions}
          />
        )}

        {step === 4 && (
          <PlatformSelectStep
            questionsCount={questions.length}
            selectedPlatforms={selectedPlatforms}
            samples={samples}
            loading={loading}
            onChangePlatforms={setSelectedPlatforms}
            onChangeSamples={setSamples}
            onBack={() => goToStep(3)}
            onSubmit={handleLaunchRun}
          />
        )}

        {step === 5 && project && runInit && runDetail && (
          <RunProgressStep
            client={client}
            project={project}
            runInit={runInit}
            runDetail={runDetail}
            questionsCount={questions.length}
            selectedPlatforms={selectedPlatforms}
            samples={samples}
            onUpdateDetail={setRunDetail}
            onRerunSetup={() => goToStep(4)}
            onStartNewProject={handleStartNewProject}
          />
        )}
      </div>
    </div>
  );
}

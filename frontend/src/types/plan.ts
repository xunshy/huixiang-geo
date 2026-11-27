import type {
  CorrectionItem,
  OffsiteRecommendation,
  OnsiteRecommendation,
  OptimizationGap,
  OptimizationPlan,
  PlatformId,
  QuestionStage,
} from "@/types/geo";

export type EffortLevel = "low" | "medium" | "high";

export type GapCategory = "scenario" | "stage" | "accuracy" | "technical";

export interface PlanQuestionRef {
  id: string;
  text: string;
  stage: QuestionStage;
  platforms_missing: PlatformId[];
  competitors_mentioned: string[];
}

export interface PlanGap extends OptimizationGap {
  category: GapCategory;
  affected_count: number;
}

export interface PlanOnsiteItem extends OnsiteRecommendation {
  effort: EffortLevel;
  answers_questions: string[];
  audit_finding?: string;
}

export interface PlanOffsiteItem extends OffsiteRecommendation {
  effort: EffortLevel;
  citation_share: number;
  target_questions: string[];
}

export interface PlanQuestionSummary {
  text: string;
  stage: QuestionStage;
}

export interface PlanCorrectionItem extends CorrectionItem {
  wrong_value: string;
  reason: string;
  effort: EffortLevel;
  where_to_publish: string;
  question_ids: string[];
}

export interface PlanSummaryBasis {
  questions: number;
  platforms: number;
  samples: number;
  answers: number;
  score: number;
}

export interface PlanResponse extends OptimizationPlan {
  id: string;
  project_id: string;
  run_id: string;
  brand_name: string;
  site_url: string;
  industry: string;
  generated_at: string;
  is_sample: boolean;
  headline: string;
  summary_basis: PlanSummaryBasis;
  gaps: PlanGap[];
  onsite: PlanOnsiteItem[];
  offsite: PlanOffsiteItem[];
  corrections: PlanCorrectionItem[];
  questions?: Record<string, PlanQuestionSummary>;
  targets: {
    mention_rate: number;
    citation_rate: number | null;
    sov: number;
  };
  targets_note: string;
  retest_after_days: number;
  question_refs: Record<string, PlanQuestionRef>;
}

export interface CompareMetricSnapshot {
  run_id: string;
  label: string;
  tested_at: string;
  score: number;
  mention_rate: number;
  citation_rate: number | null;
  sov: number;
  accuracy_rate: number;
}

export interface ComparePlatformDelta {
  platform: PlatformId;
  before_mention_rate: number | null;
  after_mention_rate: number | null;
  before_citation_rate: number | null;
  after_citation_rate: number | null;
}

export interface CompareResponse {
  project_id: string;
  is_sample: boolean;
  before: CompareMetricSnapshot;
  after: CompareMetricSnapshot;
  targets: {
    mention_rate: number;
    citation_rate: number | null;
    sov: number;
  } | null;
  by_platform: ComparePlatformDelta[];
  completed_actions_summary: string[];
}

export type BookingTierId = "diagnostic" | "quarterly" | "annual";

export interface BookingInquiryInput {
  project_id?: string;
  run_id?: string;
  tier: BookingTierId;
  brand_name: string;
  site_url: string;
  contact_name: string;
  contact_info: string;
  focus_gap_titles: string[];
  notes: string;
}

export interface BookingInquiryResult {
  mode: "api" | "mock";
  received: boolean;
  inquiry_id: string;
  submitted_at: string;
  tier: BookingTierId;
  brand_name: string;
}

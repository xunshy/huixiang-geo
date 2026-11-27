export type QuestionStage =
  | "discover"
  | "solution"
  | "compare"
  | "choose_brand"
  | "brand_check";

export type PlatformId =
  | "chatgpt"
  | "perplexity"
  | "deepseek"
  | "gemini"
  | "claude"
  | "doubao"
  | "kimi"
  | "qwen"
  | "yuanbao";

export interface BrandProfile {
  business: string;
  selling_points: string[];
  audience: string[];
  scenarios: string[];
  facts: Record<string, string>;
}

export interface ProjectCreateInput {
  site_url: string;
  industry: string;
  products: string[];
  aliases: string[];
  competitors: string[];
  locale: string;
}

export interface Project extends ProjectCreateInput {
  id: string;
  profile: BrandProfile | null;
  created_at: string;
}

export interface Question {
  id: string;
  text: string;
  stage: QuestionStage;
  persona: string;
  branded: boolean;
}

export interface QuestionGenerateRequest {
  per_stage: number;
  branded_ratio: number;
}

export interface RunCreateRequest {
  platforms: PlatformId[];
  samples: number;
}

export interface RunCreateResponse {
  id: string;
  status: RunStatus;
  estimated_calls: number;
  estimated_cost_usd: number;
}

export type RunStatus = "queued" | "running" | "done" | "failed";

export interface RunProgress {
  done: number;
  total: number;
}

export interface RunDetail {
  status: RunStatus;
  progress: RunProgress;
  errors: string[];
}

export interface Citation {
  url: string;
  domain: string;
}

export type SentimentLabel = "positive" | "neutral" | "negative";

export interface AnswerAnalysis {
  mentioned: boolean;
  rank: number | null;
  competitors: Array<{ name: string; rank: number | null }>;
  sentiment: SentimentLabel | null;
  own_site_cited: boolean;
  accuracy: {
    checked?: boolean;
    ok: boolean;
    issues: string[];
  };
  rule_conflict?: boolean;
}

export interface AnswerQuestionMeta {
  text: string;
  stage: QuestionStage;
  branded?: boolean;
}

export interface AnswerItem {
  id: string;
  question_id: string;
  question?: AnswerQuestionMeta;
  platform: PlatformId;
  sample: number;
  text: string;
  citations: Citation[];
  analysis: AnswerAnalysis | null;
  created_at: string;
  mock?: boolean;
}

export interface ReportMetrics {
  mention_rate: number;
  top1_rate: number;
  avg_rank: number;
  citation_rate: number | null;
  sov: number;
  sentiment: {
    positive: number;
    neutral: number;
    negative: number;
  };
  accuracy_rate: number;
}

export interface Report {
  score: number;
  metrics: ReportMetrics;
  by_platform: Record<string, { mention_rate: number }>;
  matrix: Record<string, Partial<Record<QuestionStage, number>>>;
  competitors_sov: Record<string, number>;
  citation_sources: Array<{ domain: string; share: number }>;
  meta: {
    questions: number;
    platforms: number;
    samples: number;
    answers: number;
    collected_via: string;
  };
}

export interface OptimizationGap {
  priority: 1 | 2 | 3;
  title: string;
  question_ids: string[];
  evidence: string;
}

export interface OnsiteRecommendation {
  action: string;
  reason: string;
}

export interface OffsiteRecommendation {
  channel: string;
  action: string;
  reason: string;
}

export interface CorrectionItem {
  fact: string;
  correct: string;
  stated?: string[];
  wrong_in: PlatformId[];
}

export interface OptimizationPlan {
  gaps: OptimizationGap[];
  onsite: OnsiteRecommendation[];
  offsite: OffsiteRecommendation[];
  corrections: CorrectionItem[];
  targets: {
    mention_rate: number;
    citation_rate: number | null;
    sov: number;
  };
}

export interface ApiError {
  error: {
    code: string;
    message: string;
  };
}

import type { Locale } from "@/i18n/config";
import type {
  AnswerAnalysis,
  AnswerItem,
  Citation,
  PlatformId,
  Question,
  QuestionStage,
  Report,
  ReportMetrics,
  SentimentLabel,
} from "@/types/geo";

export type {
  AnswerAnalysis,
  AnswerItem,
  Citation,
  PlatformId,
  Question,
  QuestionStage,
  Report,
  ReportMetrics,
  SentimentLabel,
};

/**
 * Determine whether a platform does not provide structured citation URLs
 * based on `report.meta.citation_unsupported_platforms` returned by the backend.
 */
export function isCitationUnsupported(
  platform: string,
  unsupportedPlatforms?: readonly string[],
): boolean {
  return Boolean(unsupportedPlatforms?.includes(platform));
}

export const REPORT_PLATFORMS: readonly PlatformId[] = [
  "chatgpt",
  "perplexity",
  "deepseek",
  "gemini",
  "claude",
  "doubao",
  "kimi",
  "qwen",
] as const;

export const REPORT_STAGES: readonly QuestionStage[] = [
  "discover",
  "solution",
  "compare",
  "choose_brand",
  "brand_check",
] as const;

export interface PlatformReportMetrics {
  mention_rate: number;
  top1_rate?: number;
  avg_rank?: number | null;
  citation_rate: number | null;
  citation_supported?: boolean;
  answers_count?: number;
}

export interface ReportProjectMeta {
  id: string;
  brand: string;
  site_url: string;
  industry: string;
}

export interface ReportMetaData {
  questions: number;
  platforms: number;
  samples: number;
  answers: number;
  collected_via: string;
  citation_unsupported_platforms: string[];
  platforms_list?: PlatformId[];
  project?: ReportProjectMeta;
}

export interface ReportData
  extends Omit<Report, "by_platform" | "matrix" | "meta"> {
  by_platform: Partial<Record<PlatformId, PlatformReportMetrics>> &
    Record<string, PlatformReportMetrics>;
  matrix: Partial<Record<PlatformId, Partial<Record<QuestionStage, number>>>> &
    Record<string, Partial<Record<QuestionStage, number>>>;
  meta: ReportMetaData;
}

export interface AnswersResponse {
  items: AnswerItem[];
}

export interface AnswerFilter {
  platform?: PlatformId | "all";
  stage?: QuestionStage | "all";
  mentioned?: "all" | "yes" | "no";
}

export interface ReportContext {
  runId: string;
  brandName: string;
  siteDomain: string;
  industry: string;
  aliases: string[];
  competitors: string[];
  generatedAt: string;
  isSample: boolean;
  industryTop3Avg: number;
  accuracyIssuesCount: number;
}

export interface ReportBundle {
  context: ReportContext;
  report: ReportData;
  questions: Question[];
}

export interface ReportDataSource {
  readonly isMock: boolean;
  getReport(runId: string, locale: Locale): Promise<ReportBundle>;
  getAnswers(
    runId: string,
    filter: AnswerFilter,
    locale: Locale,
  ): Promise<AnswersResponse>;
  getPdfUrl(runId: string, locale: Locale): string;
}

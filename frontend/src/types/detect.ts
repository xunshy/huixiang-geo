import type {
  ApiError,
  BrandProfile,
  PlatformId,
  Project,
  ProjectCreateInput,
  Question,
  QuestionGenerateRequest,
  QuestionStage,
  RunCreateRequest,
  RunCreateResponse,
  RunDetail,
  RunProgress,
  RunStatus,
} from "@/types/geo";

export type {
  ApiError,
  BrandProfile,
  PlatformId,
  Project,
  ProjectCreateInput,
  Question,
  QuestionGenerateRequest,
  QuestionStage,
  RunCreateRequest,
  RunCreateResponse,
  RunDetail,
  RunProgress,
  RunStatus,
};

export type DetectStep = 1 | 2 | 3 | 4 | 5;

export type DetectPlatformId = Extract<
  PlatformId,
  | "chatgpt"
  | "perplexity"
  | "deepseek"
  | "gemini"
  | "claude"
  | "doubao"
  | "kimi"
  | "qwen"
>;

export interface PlatformMeta {
  id: DetectPlatformId;
  region: "global" | "cn";
  defaultSelected: boolean;
  unitCostUsd: number;
  avgSecondsPerCall: number;
}

export interface ProjectFormDraft {
  site_url: string;
  industry: string;
  productsText: string;
  aliasesText: string;
  competitorsText: string;
  locale: "zh-CN" | "en-US";
}

export interface QuestionGenerateConfig {
  per_stage: number;
  branded_ratio: number;
}

export interface RunEstimate {
  questionsCount: number;
  platformsCount: number;
  samples: number;
  estimatedCalls: number;
  estimatedCostUsd: number;
  estimatedMinutes: number;
}

export interface DetectApiClient {
  readonly mode: "mock" | "api";
  createProject(input: ProjectCreateInput): Promise<Project>;
  generateProfile(
    projectId: string,
    context?: ProjectCreateInput
  ): Promise<BrandProfile>;
  updateProfile(
    projectId: string,
    profile: BrandProfile
  ): Promise<BrandProfile>;
  generateQuestions(
    projectId: string,
    req: QuestionGenerateRequest,
    context?: { project?: Project; profile?: BrandProfile }
  ): Promise<Question[]>;
  getQuestions(projectId: string): Promise<Question[]>;
  replaceQuestions(
    projectId: string,
    questions: Question[]
  ): Promise<Question[]>;
  createRun(
    projectId: string,
    req: RunCreateRequest,
    context?: { questionCount?: number }
  ): Promise<RunCreateResponse>;
  getRun(runId: string): Promise<RunDetail>;
}

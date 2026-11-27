import type {
  BrandProfile,
  DetectApiClient,
  DetectPlatformId,
  PlatformMeta,
  Project,
  ProjectCreateInput,
  ProjectFormDraft,
  Question,
  QuestionGenerateRequest,
  QuestionStage,
  RunCreateRequest,
  RunCreateResponse,
  RunDetail,
  RunEstimate,
} from "@/types/detect";
import { IS_API_MODE, requestApiJson } from "@/lib/api";

export const QUESTION_STAGES: readonly QuestionStage[] = [
  "discover",
  "solution",
  "compare",
  "choose_brand",
  "brand_check",
];

export const DETECT_PLATFORMS: readonly PlatformMeta[] = [
  {
    id: "chatgpt",
    region: "global",
    defaultSelected: true,
    unitCostUsd: 0.01,
    avgSecondsPerCall: 2.2,
  },
  {
    id: "perplexity",
    region: "global",
    defaultSelected: true,
    unitCostUsd: 0.008,
    avgSecondsPerCall: 2.0,
  },
  {
    id: "deepseek",
    region: "cn",
    defaultSelected: true,
    unitCostUsd: 0.007,
    avgSecondsPerCall: 1.8,
  },
  {
    id: "doubao",
    region: "cn",
    defaultSelected: true,
    unitCostUsd: 0.006,
    avgSecondsPerCall: 1.6,
  },
  {
    id: "kimi",
    region: "cn",
    defaultSelected: false,
    unitCostUsd: 0.007,
    avgSecondsPerCall: 1.8,
  },
  {
    id: "qwen",
    region: "cn",
    defaultSelected: false,
    unitCostUsd: 0.006,
    avgSecondsPerCall: 1.7,
  },
  {
    id: "gemini",
    region: "global",
    defaultSelected: false,
    unitCostUsd: 0.008,
    avgSecondsPerCall: 1.9,
  },
  {
    id: "claude",
    region: "global",
    defaultSelected: false,
    unitCostUsd: 0.011,
    avgSecondsPerCall: 2.1,
  },
];

export const SAMPLE_OPTIONS = [1, 2, 3, 5] as const;

export const DEFAULT_PROJECT_DRAFT_ZH: ProjectFormDraft = {
  site_url: "https://www.qingquan-water.com",
  industry: "家用净水器",
  productsText: "厨下反渗透净水器, 租房免安装台式净水器",
  aliasesText: "清泉, QingQuan, 清泉 RO600",
  competitorsText: "沁源, 碧水, 汇净",
  locale: "zh-CN",
};

export const DEFAULT_PROJECT_DRAFT_EN: ProjectFormDraft = {
  site_url: "https://www.qingquan-water.com",
  industry: "Home water purifiers",
  productsText: "Under-sink RO purifier, Countertop rental purifier",
  aliasesText: "QingQuan, 清泉, QingQuan RO600",
  competitorsText: "Qinyuan, Bishui, Huijing",
  locale: "en-US",
};

const PLATFORM_META_MAP = new Map<DetectPlatformId, PlatformMeta>(
  DETECT_PLATFORMS.map((p) => [p.id, p])
);

export function calculateRunEstimate(
  questionsCount: number,
  platforms: readonly DetectPlatformId[],
  samples: number
): RunEstimate {
  const safeQuestions = Math.max(0, questionsCount);
  const safeSamples = Math.max(1, samples);
  const platformsCount = platforms.length;
  const estimatedCalls = safeQuestions * platformsCount * safeSamples;

  let costSum = 0;
  let maxSeconds = 0;
  for (const id of platforms) {
    const meta = PLATFORM_META_MAP.get(id);
    if (!meta) continue;
    costSum += safeQuestions * safeSamples * meta.unitCostUsd;
    maxSeconds = Math.max(
      maxSeconds,
      (safeQuestions * safeSamples * meta.avgSecondsPerCall) / 4
    );
  }

  return {
    questionsCount: safeQuestions,
    platformsCount,
    samples: safeSamples,
    estimatedCalls,
    estimatedCostUsd: Number(costSum.toFixed(2)),
    estimatedMinutes:
      estimatedCalls === 0 ? 0 : Math.max(1, Math.ceil(maxSeconds / 60)),
  };
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function buildMockProfile(
  project: ProjectCreateInput,
  uiLocale: "zh" | "en"
): BrandProfile {
  const primaryBrand = project.aliases[0] || "清泉";
  const primaryProduct = project.products[0] || project.industry;
  const isDefaultWater =
    project.site_url.includes("qingquan") ||
    project.industry.includes("净水") ||
    project.industry.toLowerCase().includes("purifier");

  if (uiLocale === "en") {
    if (isDefaultWater) {
      return {
        business: `${primaryBrand} focuses on residential reverse-osmosis water purification systems, combining high-flow filtration, compact under-sink footprints, and zero-drilling countertop options for urban apartments.`,
        selling_points: [
          "2:1 pure-to-drain water ratio with low filter replacement cost",
          "600G tankless flow filling a glass in 4 seconds",
          "Tool-free front filter swap and rental-friendly countertop models",
        ],
        audience: [
          "Urban renters avoiding plumbing drilling",
          "Young families with infants",
          "Northern-city households with hard tap water",
        ],
        scenarios: [
          "Heavy limescale in rental apartments",
          "Under-sink kitchen retrofit in compact condos",
          "Direct drinking water for baby formula",
        ],
        facts: {
          "Waste water ratio": "2:1",
          "Rated flow": "600G (1.58 L/min)",
          "RO filter lifespan": "3 years",
          "Daily filter cost": "Approx. $0.08/day",
        },
      };
    }
    return {
      business: `${primaryBrand} operates in ${project.industry}, delivering ${primaryProduct} through official website ${project.site_url}.`,
      selling_points: [
        `Specialized ${primaryProduct} built for everyday customer needs`,
        "Transparent pricing and verifiable product specifications",
        "Responsive after-sales support and clear maintenance guidance",
      ],
      audience: [
        `First-time buyers researching ${project.industry}`,
        "Price-performance conscious household and SMB decision makers",
        "Returning customers checking brand reliability",
      ],
      scenarios: [
        `Replacing legacy solutions with ${primaryProduct}`,
        `Comparing ${project.industry} options before purchase`,
      ],
      facts: {
        "Primary category": project.industry,
        "Flagship offering": primaryProduct,
        "Official website": project.site_url,
      },
    };
  }

  if (isDefaultWater) {
    return {
      business: `${primaryBrand}专注于家用反渗透与免安装台式净水设备，主打高节水废水比、小户型厨下集成与租房即插即用体验。`,
      selling_points: [
        "2:1 低废水比，长效 RO 滤芯降低年均换芯成本",
        "600G 无桶大通量，接满一杯水仅需 4 秒",
        "前置快拆换芯设计，并提供免打孔台式方案",
      ],
      audience: [
        "租房且不能打孔的年轻上班族",
        "关注母婴直饮安全的家庭用户",
        "北方硬水区希望减少水垢的住户",
      ],
      scenarios: [
        "租房厨房水垢多但房东禁止改造水路",
        "小户型精装房厨下空间受限加装净水器",
        "新生儿家庭日常冲奶与直饮水需求",
      ],
      facts: {
        废水比: "2:1",
        额定通量: "600G（1.58 L/min）",
        RO滤芯寿命: "3 年",
        换芯日均成本: "约 0.55 元/天",
      },
    };
  }

  return {
    business: `${primaryBrand}深耕${project.industry}领域，通过官网 ${project.site_url} 为用户提供${primaryProduct}及相关解决方案。`,
    selling_points: [
      `围绕真实使用场景打磨${primaryProduct}核心体验`,
      "关键规格与价格信息透明可核对",
      "提供清晰的选型指导与售后支持",
    ],
    audience: [
      `正在首次选购${project.industry}的个人与家庭用户`,
      "注重性价比与长期使用成本的理性决策者",
      "已有明确需求、在多个品牌间做最终比较的买家",
    ],
    scenarios: [
      `旧方案体验不佳，准备升级${primaryProduct}`,
      `预算有限，希望在${project.industry}中选出稳妥方案`,
    ],
    facts: {
      所属行业: project.industry,
      核心产品: primaryProduct,
      官方网站: project.site_url,
    },
  };
}

interface StageTemplate {
  stage: QuestionStage;
  persona: string;
  text: string;
  branded: boolean;
}

function buildMockQuestions(
  project: ProjectCreateInput,
  req: QuestionGenerateRequest,
  uiLocale: "zh" | "en"
): Question[] {
  const industry = project.industry.trim() || (uiLocale === "en" ? "this category" : "该品类");
  const product = project.products[0]?.trim() || industry;
  const brand = project.aliases[0]?.trim() || (uiLocale === "en" ? "this brand" : "该品牌");
  const comp1 = project.competitors[0]?.trim() || (uiLocale === "en" ? "leading brands" : "主流品牌");
  const comp2 = project.competitors[1]?.trim() || comp1;

  const zhPool: Record<QuestionStage, StageTemplate[]> = {
    discover: [
      {
        stage: "discover",
        persona: "租房上班族",
        text: `租的房子烧水全是水垢，想装${industry}但房东不让打孔怎么办？`,
        branded: false,
      },
      {
        stage: "discover",
        persona: "新房装修业主",
        text: `家里自来水总有消毒水异味，有必要专门装一套${industry}吗？`,
        branded: false,
      },
      {
        stage: "discover",
        persona: "新手父母",
        text: `给宝宝冲奶粉直接用烧开的自来水安全吗，还是得买${industry}？`,
        branded: false,
      },
      {
        stage: "discover",
        persona: "老小区住户",
        text: `老房子管道老化水质发黄，装${industry}能把铁锈和重金属滤掉吗？`,
        branded: false,
      },
      {
        stage: "discover",
        persona: "独居租客",
        text: `一个人住每天喝水不多，买${industry}会不会经常闲置反而滋生细菌？`,
        branded: false,
      },
      {
        stage: "discover",
        persona: "关注性价比用户",
        text: `桶装水一年下来花不少钱，换${industry}多久能回本？`,
        branded: false,
      },
    ],
    solution: [
      {
        stage: "solution",
        persona: "装修比选用户",
        text: `${product}和超滤、纳滤方案到底有什么区别，日常家用怎么选？`,
        branded: false,
      },
      {
        stage: "solution",
        persona: "预算有限买家",
        text: `预算两千左右想解决直饮水问题，有什么省心又划算的方案？`,
        branded: false,
      },
      {
        stage: "solution",
        persona: "小户型住户",
        text: `厨房水槽下面空间很小，装得下${product}吗，需要注意什么尺寸？`,
        branded: false,
      },
      {
        stage: "solution",
        persona: "怕麻烦上班族",
        text: `不想频繁找师傅上门维护，哪种${industry}换芯最方便？`,
        branded: false,
      },
      {
        stage: "solution",
        persona: "精打细算家庭",
        text: `买${industry}是不是机器便宜滤芯贵？怎么算三年总使用成本？`,
        branded: false,
      },
      {
        stage: "solution",
        persona: "租房合租族",
        text: `台式免安装和厨下式${industry}对比，搬家带走哪个更现实？`,
        branded: false,
      },
    ],
    compare: [
      {
        stage: "compare",
        persona: "北方硬水区住户",
        text: `北方水质偏硬，${product}选 400G 还是 600G 以上通量更合适？`,
        branded: false,
      },
      {
        stage: "compare",
        persona: "参数对比型买家",
        text: `${comp1}的${industry}值得买吗？和同价位其他品牌比有什么短板？`,
        branded: false,
      },
      {
        stage: "compare",
        persona: "环保节水用户",
        text: `${industry}废水比 2:1 和 1:1 实际用起来差距大吗，水费差多少？`,
        branded: false,
      },
      {
        stage: "compare",
        persona: "静音敏感用户",
        text: `无桶大通量${product}制水时噪音大不大，放开放式厨房吵不吵？`,
        branded: false,
      },
      {
        stage: "compare",
        persona: "口碑排查用户",
        text: `${comp1}和${comp2}的${industry}对比，哪家售后换芯更省钱？`,
        branded: false,
      },
      {
        stage: "compare",
        persona: "注重水质检测用户",
        text: `TDS 值降到多少才算直饮水合格？带阻垢剂的滤芯安全吗？`,
        branded: false,
      },
    ],
    choose_brand: [
      {
        stage: "choose_brand",
        persona: "大众选购用户",
        text: `2026 年${industry}推荐哪个牌子，性价比高又不容易踩坑？`,
        branded: false,
      },
      {
        stage: "choose_brand",
        persona: "租房青年",
        text: `租房免安装${industry}有哪些靠谱品牌，两千元以内怎么选？`,
        branded: false,
      },
      {
        stage: "choose_brand",
        persona: "母婴家庭",
        text: `有宝宝的家庭买什么牌子的${product}比较放心？`,
        branded: false,
      },
      {
        stage: "choose_brand",
        persona: "避坑型买家",
        text: `哪些${industry}品牌品控比较稳、不会用两年就漏水或停产滤芯？`,
        branded: false,
      },
      {
        stage: "choose_brand",
        persona: "极简小户型用户",
        text: `小户型厨下${industry}品牌推荐，重点看体积小、不挑水压的。`,
        branded: false,
      },
      {
        stage: "choose_brand",
        persona: "换机升级用户",
        text: `家里老式带桶净水器想换新，现在主流${industry}品牌哪几家口碑最好？`,
        branded: false,
      },
    ],
    brand_check: [
      {
        stage: "brand_check",
        persona: "意向买家",
        text: `${brand}的${product}怎么样，实际用下来有哪些缺点和槽点？`,
        branded: true,
      },
      {
        stage: "brand_check",
        persona: "精打细算买家",
        text: `${brand}的滤芯多久需要换一次，官网售价贵不贵？`,
        branded: true,
      },
      {
        stage: "brand_check",
        persona: "品牌对比用户",
        text: `${brand}和${comp1}比哪个更值得买，废水比和售后差距大吗？`,
        branded: true,
      },
      {
        stage: "brand_check",
        persona: "谨慎核实用户",
        text: `${brand}的售后口碑靠谱吗，第三方平台买滤芯通用吗？`,
        branded: true,
      },
      {
        stage: "brand_check",
        persona: "租房意向买家",
        text: `${brand}免安装机型出热水速度怎么样，清洗水箱麻烦吗？`,
        branded: true,
      },
      {
        stage: "brand_check",
        persona: "技术参数控",
        text: `${brand}用的 RO 膜是进口还是国产的，实际废水比能做到 2:1 吗？`,
        branded: true,
      },
    ],
  };

  const enPool: Record<QuestionStage, StageTemplate[]> = {
    discover: [
      {
        stage: "discover",
        persona: "Apartment renter",
        text: `My rental apartment tap water leaves heavy limescale. Can I use ${industry} without drilling holes?`,
        branded: false,
      },
      {
        stage: "discover",
        persona: "New homeowner",
        text: `Tap water smells strongly of chlorine—is ${industry} actually worth installing?`,
        branded: false,
      },
      {
        stage: "discover",
        persona: "New parent",
        text: `Is boiled tap water safe enough for baby formula, or should we get ${industry}?`,
        branded: false,
      },
      {
        stage: "discover",
        persona: "Older building resident",
        text: `Older pipes make our water slightly yellow. Does ${industry} remove rust and heavy metals?`,
        branded: false,
      },
      {
        stage: "discover",
        persona: "Solo renter",
        text: `I live alone and do not drink gallons a day—will ${industry} grow bacteria if underused?`,
        branded: false,
      },
      {
        stage: "discover",
        persona: "Budget shopper",
        text: `Bottled water delivery adds up fast. How long until ${industry} pays for itself?`,
        branded: false,
      },
    ],
    solution: [
      {
        stage: "solution",
        persona: "Comparison shopper",
        text: `What is the real difference between ${product} and ultrafiltration systems for daily home use?`,
        branded: false,
      },
      {
        stage: "solution",
        persona: "Value-focused buyer",
        text: `With a budget around $300, what is the most reliable way to get safe drinking water at home?`,
        branded: false,
      },
      {
        stage: "solution",
        persona: "Compact condo owner",
        text: `My under-sink cabinet is tiny—will a ${product} fit, and what clearance do I need?`,
        branded: false,
      },
      {
        stage: "solution",
        persona: "Busy professional",
        text: `I want zero plumber visits for maintenance. Which ${industry} design has the easiest filter swap?`,
        branded: false,
      },
      {
        stage: "solution",
        persona: "Long-term planner",
        text: `Are replacement cartridges the hidden cost in ${industry}? How should I estimate 3-year ownership cost?`,
        branded: false,
      },
      {
        stage: "solution",
        persona: "Frequent mover",
        text: `Countertop vs. under-sink ${industry}: which makes more sense if I move every year?`,
        branded: false,
      },
    ],
    compare: [
      {
        stage: "compare",
        persona: "Hard-water household",
        text: `For hard tap water, is a 400G or 600G+ ${product} better for flow rate and membrane life?`,
        branded: false,
      },
      {
        stage: "compare",
        persona: "Spec-driven buyer",
        text: `Is ${comp1} worth buying for ${industry}, or are there better alternatives at the same price?`,
        branded: false,
      },
      {
        stage: "compare",
        persona: "Eco-conscious buyer",
        text: `How much water does a 2:1 pure-to-drain ratio save compared with older 1:1 systems?`,
        branded: false,
      },
      {
        stage: "compare",
        persona: "Noise-sensitive buyer",
        text: `How loud is a tankless ${product} pump in an open-plan kitchen?`,
        branded: false,
      },
      {
        stage: "compare",
        persona: "Review checker",
        text: `${comp1} vs. ${comp2} in ${industry}: which one has lower annual filter costs?`,
        branded: false,
      },
      {
        stage: "compare",
        persona: "Water-quality checker",
        text: `What TDS reading should an RO system achieve, and are scale-inhibitor filters safe?`,
        branded: false,
      },
    ],
    choose_brand: [
      {
        stage: "choose_brand",
        persona: "Active buyer",
        text: `Which ${industry} brands are most recommended in 2026 for reliability and value?`,
        branded: false,
      },
      {
        stage: "choose_brand",
        persona: "Apartment renter",
        text: `What are the best no-drill ${industry} brands for renters under $300?`,
        branded: false,
      },
      {
        stage: "choose_brand",
        persona: "Family buyer",
        text: `Which ${product} brands do parents trust most for daily drinking water?`,
        branded: false,
      },
      {
        stage: "choose_brand",
        persona: "Risk-averse buyer",
        text: `Which ${industry} brands have consistent build quality and guaranteed cartridge supply?`,
        branded: false,
      },
      {
        stage: "choose_brand",
        persona: "Small-kitchen owner",
        text: `Best compact under-sink ${industry} brands that work reliably even under lower water pressure?`,
        branded: false,
      },
      {
        stage: "choose_brand",
        persona: "Upgrading owner",
        text: `Replacing an old tank-style purifier—which modern ${industry} brands have the best reputation?`,
        branded: false,
      },
    ],
    brand_check: [
      {
        stage: "brand_check",
        persona: "Shortlist buyer",
        text: `How good is ${brand}'s ${product} in real use, and what are its main downsides?`,
        branded: true,
      },
      {
        stage: "brand_check",
        persona: "Cost-checking buyer",
        text: `How often do ${brand} filters need replacing and how much do official cartridges cost?`,
        branded: true,
      },
      {
        stage: "brand_check",
        persona: "Head-to-head buyer",
        text: `${brand} vs. ${comp1}: which offers a better pure-to-drain ratio and warranty support?`,
        branded: true,
      },
      {
        stage: "brand_check",
        persona: "Due-diligence buyer",
        text: `Is ${brand}'s customer support reliable if a leak sensor or pump needs service?`,
        branded: true,
      },
      {
        stage: "brand_check",
        persona: "Renter buyer",
        text: `How fast does ${brand}'s countertop unit dispense and is the tank easy to clean?`,
        branded: true,
      },
      {
        stage: "brand_check",
        persona: "Spec-focused buyer",
        text: `Does ${brand} actually sustain a 2:1 pure-to-drain ratio in hard-water areas?`,
        branded: true,
      },
    ],
  };

  const pool = uiLocale === "en" ? enPool : zhPool;
  const perStage = Math.max(1, Math.min(6, Math.round(req.per_stage)));
  const totalTarget = perStage * QUESTION_STAGES.length;
  const targetBranded = Math.max(
    1,
    Math.round(totalTarget * Math.min(0.5, Math.max(0, req.branded_ratio)))
  );

  const items: Question[] = [];
  let counter = 1;
  for (const stage of QUESTION_STAGES) {
    const candidates = pool[stage];
    const count =
      stage === "brand_check"
        ? Math.min(candidates.length, Math.max(1, Math.min(perStage, targetBranded)))
        : Math.min(candidates.length, perStage);
    for (let i = 0; i < count; i += 1) {
      const tpl = candidates[i];
      items.push({
        id: `q_${counter}`,
        text: tpl.text,
        stage: tpl.stage,
        persona: tpl.persona,
        branded: tpl.branded,
      });
      counter += 1;
    }
  }

  return items;
}

interface MockRunState {
  id: string;
  total: number;
  polls: number;
  startedAt: number;
}

export function createMockDetectClient(uiLocale: "zh" | "en"): DetectApiClient {
  const projects = new Map<string, Project>();
  const profiles = new Map<string, BrandProfile>();
  const questionsMap = new Map<string, Question[]>();
  const runs = new Map<string, MockRunState>();

  return {
    mode: "mock",

    async createProject(input: ProjectCreateInput): Promise<Project> {
      await delay(220);
      const id = `prj_mock_${Date.now().toString(36)}`;
      const project: Project = {
        ...input,
        id,
        profile: null,
        created_at: new Date().toISOString(),
      };
      projects.set(id, project);
      return project;
    },

    async generateProfile(
      projectId: string,
      context?: ProjectCreateInput
    ): Promise<BrandProfile> {
      await delay(320);
      const project = projects.get(projectId) ?? context;
      if (!project) {
        throw new Error("Project not found in mock store");
      }
      const profile = buildMockProfile(project, uiLocale);
      profiles.set(projectId, profile);
      const existing = projects.get(projectId);
      if (existing) {
        projects.set(projectId, { ...existing, profile });
      }
      return profile;
    },

    async updateProfile(
      projectId: string,
      profile: BrandProfile
    ): Promise<BrandProfile> {
      await delay(140);
      const cloned: BrandProfile = {
        ...profile,
        selling_points: [...profile.selling_points],
        audience: [...profile.audience],
        scenarios: [...profile.scenarios],
        facts: { ...profile.facts },
      };
      profiles.set(projectId, cloned);
      const existing = projects.get(projectId);
      if (existing) {
        projects.set(projectId, { ...existing, profile: cloned });
      }
      return cloned;
    },

    async generateQuestions(
      projectId: string,
      req: QuestionGenerateRequest,
      context?: { project?: Project; profile?: BrandProfile }
    ): Promise<Question[]> {
      await delay(300);
      const project = projects.get(projectId) ?? context?.project;
      if (!project) {
        throw new Error("Project not found in mock store");
      }
      const qs = buildMockQuestions(project, req, uiLocale);
      questionsMap.set(projectId, qs);
      return qs;
    },

    async getQuestions(projectId: string): Promise<Question[]> {
      await delay(100);
      return [...(questionsMap.get(projectId) ?? [])];
    },

    async replaceQuestions(
      projectId: string,
      questions: Question[]
    ): Promise<Question[]> {
      await delay(140);
      const cloned = questions.map((q) => ({ ...q }));
      questionsMap.set(projectId, cloned);
      return cloned;
    },

    async createRun(
      projectId: string,
      req: RunCreateRequest,
      context?: { questionCount?: number }
    ): Promise<RunCreateResponse> {
      await delay(200);
      const storedQuestions = questionsMap.get(projectId);
      const questionCount =
        context?.questionCount ?? storedQuestions?.length ?? 24;
      const estimate = calculateRunEstimate(
        questionCount,
        req.platforms as DetectPlatformId[],
        req.samples
      );
      const id = `run_mock_${Date.now().toString(36)}`;
      runs.set(id, {
        id,
        total: estimate.estimatedCalls,
        polls: 0,
        startedAt: Date.now(),
      });
      return {
        id,
        status: "queued",
        estimated_calls: estimate.estimatedCalls,
        estimated_cost_usd: estimate.estimatedCostUsd,
      };
    },

    async getRun(runId: string): Promise<RunDetail> {
      await delay(120);
      const run = runs.get(runId);
      if (!run) {
        return {
          status: "done",
          progress: { done: 216, total: 216 },
          errors: [],
        };
      }

      run.polls += 1;
      if (run.polls <= 1) {
        return {
          status: "queued",
          progress: { done: 0, total: run.total },
          errors: [],
        };
      }

      const elapsedMs = Date.now() - run.startedAt;
      const pollProgress = (run.polls - 1) / 5;
      const timeProgress = elapsedMs / 2800;
      const ratio = Math.min(1, Math.max(pollProgress, timeProgress));

      if (ratio >= 1 || run.polls >= 6) {
        return {
          status: "done",
          progress: { done: run.total, total: run.total },
          errors: [],
        };
      }

      return {
        status: "running",
        progress: {
          done: Math.min(run.total - 1, Math.max(1, Math.round(run.total * ratio))),
          total: run.total,
        },
        errors: [],
      };
    },
  };
}

function sanitizeProfileForApi(profile: BrandProfile): BrandProfile {
  const cleanList = (items: string[]) =>
    items.map((item) => item.trim()).filter(Boolean);
  const cleanFacts: Record<string, string> = {};
  for (const [k, v] of Object.entries(profile.facts ?? {})) {
    const key = k.trim();
    const val = v.trim();
    if (key && val) cleanFacts[key] = val;
  }
  return {
    business: profile.business.trim().slice(0, 40),
    selling_points: cleanList(profile.selling_points),
    audience: cleanList(profile.audience),
    scenarios: cleanList(profile.scenarios),
    facts: cleanFacts,
  };
}

export function createHttpDetectClient(): DetectApiClient {
  return {
    mode: "api",

    async createProject(input: ProjectCreateInput): Promise<Project> {
      const { data } = await requestApiJson<Project>("/api/projects", {
        method: "POST",
        body: JSON.stringify(input),
      });
      return data;
    },

    async generateProfile(projectId: string): Promise<BrandProfile> {
      const { data } = await requestApiJson<BrandProfile>(
        `/api/projects/${encodeURIComponent(projectId)}/profile`,
        { method: "POST" }
      );
      return data;
    },

    async updateProfile(
      projectId: string,
      profile: BrandProfile
    ): Promise<BrandProfile> {
      const { data } = await requestApiJson<BrandProfile>(
        `/api/projects/${encodeURIComponent(projectId)}/profile`,
        {
          method: "PUT",
          body: JSON.stringify(sanitizeProfileForApi(profile)),
        }
      );
      return data;
    },

    async generateQuestions(
      projectId: string,
      req: QuestionGenerateRequest
    ): Promise<Question[]> {
      const { data } = await requestApiJson<{ questions: Question[] }>(
        `/api/projects/${encodeURIComponent(projectId)}/questions:generate`,
        {
          method: "POST",
          body: JSON.stringify(req),
        }
      );
      return data.questions;
    },

    async getQuestions(projectId: string): Promise<Question[]> {
      const { data } = await requestApiJson<{ questions: Question[] } | Question[]>(
        `/api/projects/${encodeURIComponent(projectId)}/questions`
      );
      return Array.isArray(data) ? data : data.questions;
    },

    async replaceQuestions(
      projectId: string,
      questions: Question[]
    ): Promise<Question[]> {
      const payload = questions.map(({ text, stage, persona, branded }) => ({
        text: text.trim(),
        stage,
        persona: persona.trim(),
        branded: Boolean(branded),
      }));
      const { data } = await requestApiJson<{ questions: Question[] } | Question[]>(
        `/api/projects/${encodeURIComponent(projectId)}/questions`,
        {
          method: "PUT",
          body: JSON.stringify({ questions: payload }),
        }
      );
      return Array.isArray(data) ? data : data.questions;
    },

    async createRun(
      projectId: string,
      req: RunCreateRequest
    ): Promise<RunCreateResponse> {
      const { data } = await requestApiJson<RunCreateResponse>(
        `/api/projects/${encodeURIComponent(projectId)}/runs`,
        {
          method: "POST",
          body: JSON.stringify(req),
        }
      );
      return data;
    },

    async getRun(runId: string): Promise<RunDetail> {
      const { data } = await requestApiJson<RunDetail>(
        `/api/runs/${encodeURIComponent(runId)}`
      );
      return data;
    },
  };
}

export function getDetectClient(uiLocale: "zh" | "en"): DetectApiClient {
  return IS_API_MODE ? createHttpDetectClient() : createMockDetectClient(uiLocale);
}

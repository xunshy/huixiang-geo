import type { Locale } from "@/i18n/config";
import { IS_API_MODE, apiUrl, requestApiJson } from "@/lib/api";
import { loadRunContext } from "@/lib/runContextCache";
import type {
  AnswerFilter,
  AnswerItem,
  AnswersResponse,
  PlatformId,
  Question,
  ReportBundle,
  ReportContext,
  ReportData,
  ReportDataSource,
} from "@/types/report";

const ZH_CONTEXT: ReportContext = {
  runId: "run_demo_001",
  brandName: "清泉",
  siteDomain: "qingquan-water.com",
  industry: "家用净水器",
  aliases: ["清泉 RO600", "清泉净水器", "清泉", "QingQuan RO600", "QingQuan"],
  competitors: ["沁源", "碧水", "汇净"],
  generatedAt: "2026-11-26T10:30:00+08:00",
  isSample: true,
  industryTop3Avg: 61,
  accuracyIssuesCount: 18,
};

const EN_CONTEXT: ReportContext = {
  runId: "run_demo_001",
  brandName: "QingQuan",
  siteDomain: "qingquan-water.com",
  industry: "Home Water Purifier",
  aliases: ["QingQuan RO600", "QingQuan", "清泉 RO600", "清泉"],
  competitors: ["Qinyuan", "Bishui", "Huijing"],
  generatedAt: "2026-11-26T10:30:00+08:00",
  isSample: true,
  industryTop3Avg: 61,
  accuracyIssuesCount: 18,
};

const SHARED_REPORT_BASE: Omit<ReportData, "competitors_sov"> = {
  score: 38,
  metrics: {
    mention_rate: 0.21,
    top1_rate: 0.06,
    avg_rank: 3.4,
    citation_rate: 0.04,
    sov: 0.14,
    sentiment: {
      positive: 0.3,
      neutral: 0.6,
      negative: 0.1,
    },
    accuracy_rate: 0.82,
  },
  by_platform: {
    chatgpt: {
      mention_rate: 0.14,
      top1_rate: 0.03,
      avg_rank: 3.8,
      citation_rate: 0,
      citation_supported: true,
      answers_count: 72,
    },
    perplexity: {
      mention_rate: 0.34,
      top1_rate: 0.12,
      avg_rank: 2.5,
      citation_rate: 0.16,
      citation_supported: true,
      answers_count: 72,
    },
    deepseek: {
      mention_rate: 0.25,
      top1_rate: 0.07,
      avg_rank: 3.1,
      citation_rate: null,
      citation_supported: false,
      answers_count: 72,
    },
    doubao: {
      mention_rate: 0.11,
      top1_rate: 0.02,
      avg_rank: 4.1,
      citation_rate: 0.01,
      citation_supported: true,
      answers_count: 72,
    },
    kimi: {
      mention_rate: 0.22,
      top1_rate: 0.06,
      avg_rank: 3.3,
      citation_rate: null,
      citation_supported: false,
      answers_count: 72,
    },
    qwen: {
      mention_rate: 0.18,
      top1_rate: 0.04,
      avg_rank: 3.7,
      citation_rate: null,
      citation_supported: false,
      answers_count: 72,
    },
  },
  matrix: {
    chatgpt: {
      discover: 0.22,
      solution: 0.17,
      compare: 0.11,
      choose_brand: 0.0,
      brand_check: 0.5,
    },
    perplexity: {
      discover: 0.44,
      solution: 0.39,
      compare: 0.28,
      choose_brand: 0.17,
      brand_check: 0.78,
    },
    deepseek: {
      discover: 0.33,
      solution: 0.28,
      compare: 0.22,
      choose_brand: 0.11,
      brand_check: 0.67,
    },
    doubao: {
      discover: 0.17,
      solution: 0.11,
      compare: 0.06,
      choose_brand: 0.0,
      brand_check: 0.44,
    },
    kimi: {
      discover: 0.28,
      solution: 0.22,
      compare: 0.17,
      choose_brand: 0.06,
      brand_check: 0.61,
    },
    qwen: {
      discover: 0.22,
      solution: 0.17,
      compare: 0.11,
      choose_brand: 0.06,
      brand_check: 0.56,
    },
  },
  citation_sources: [
    { domain: "zhihu.com", share: 0.31 },
    { domain: "smzdm.com", share: 0.18 },
    { domain: "xiaohongshu.com", share: 0.14 },
    { domain: "baike.baidu.com", share: 0.09 },
    { domain: "jd.com", share: 0.07 },
    { domain: "qingquan-water.com", share: 0.04 },
  ],
  meta: {
    questions: 24,
    platforms: 6,
    samples: 3,
    answers: 432,
    collected_via: "official API",
    citation_unsupported_platforms: ["deepseek", "kimi", "qwen"],
    platforms_list: ["chatgpt", "perplexity", "deepseek", "doubao", "kimi", "qwen"],
  },
};

const ZH_REPORT: ReportData = {
  ...SHARED_REPORT_BASE,
  competitors_sov: {
    沁源: 0.39,
    碧水: 0.28,
    汇净: 0.19,
  },
  meta: {
    ...SHARED_REPORT_BASE.meta,
    project: {
      id: "prj_demo_01",
      brand: "清泉",
      site_url: "https://www.qingquan-water.com",
      industry: "家用净水器",
    },
  },
};

const EN_REPORT: ReportData = {
  ...SHARED_REPORT_BASE,
  competitors_sov: {
    Qinyuan: 0.39,
    Bishui: 0.28,
    Huijing: 0.19,
  },
  meta: {
    ...SHARED_REPORT_BASE.meta,
    project: {
      id: "prj_demo_01",
      brand: "QingQuan",
      site_url: "https://www.qingquan-water.com",
      industry: "Home Water Purifier",
    },
  },
};

const ZH_QUESTIONS: Question[] = [
  {
    id: "q_1",
    text: "家里自来水烧开水垢特别多，长期喝会有影响吗？",
    stage: "discover",
    persona: "三口之家",
    branded: false,
  },
  {
    id: "q_2",
    text: "租房适合装什么净水器，房东不让打孔怎么办？",
    stage: "discover",
    persona: "租房上班族",
    branded: false,
  },
  {
    id: "q_3",
    text: "厨房净水器按原理分哪几种，哪种能直饮？",
    stage: "solution",
    persona: "装修新居业主",
    branded: false,
  },
  {
    id: "q_4",
    text: "厨下反渗透净水器和超滤净水器哪个更适合北方水质？",
    stage: "compare",
    persona: "北方家庭用户",
    branded: false,
  },
  {
    id: "q_5",
    text: "通量 600G 和 800G 净水器差别大吗，废水比怎么看？",
    stage: "compare",
    persona: "参数对比型买家",
    branded: false,
  },
  {
    id: "q_6",
    text: "2026 年家用厨下反渗透净水器推荐哪个牌子？",
    stage: "choose_brand",
    persona: "高频决策买家",
    branded: false,
  },
  {
    id: "q_7",
    text: "两千元以内性价比高的家用净水器有哪些选择？",
    stage: "choose_brand",
    persona: "预算敏感型用户",
    branded: false,
  },
  {
    id: "q_8",
    text: "清泉净水器滤芯多久换一次，官网参数靠谱吗？",
    stage: "brand_check",
    persona: "品牌调研买家",
    branded: true,
  },
  {
    id: "q_9",
    text: "清泉 RO600 和沁源 S7 怎么选，售后和通量谁更有优势？",
    stage: "brand_check",
    persona: "临门一脚对比买家",
    branded: true,
  },
];

const EN_QUESTIONS: Question[] = [
  {
    id: "q_1",
    text: "My tap water leaves heavy limescale after boiling—is it safe to drink long term?",
    stage: "discover",
    persona: "Family Household",
    branded: false,
  },
  {
    id: "q_2",
    text: "What is the best drill-free water purifier for a rental apartment?",
    stage: "discover",
    persona: "Apartment Renter",
    branded: false,
  },
  {
    id: "q_3",
    text: "What types of kitchen water purifiers exist and which support direct drinking?",
    stage: "solution",
    persona: "Home Renovator",
    branded: false,
  },
  {
    id: "q_4",
    text: "Under-sink RO vs. ultrafiltration: which is better for hard water in northern cities?",
    stage: "compare",
    persona: "Hard-Water Resident",
    branded: false,
  },
  {
    id: "q_5",
    text: "Is there a big difference between 600G and 800G purifiers, and what wastewater ratio is good?",
    stage: "compare",
    persona: "Spec-Focused Buyer",
    branded: false,
  },
  {
    id: "q_6",
    text: "Which under-sink RO water purifier brand is best recommended in 2026?",
    stage: "choose_brand",
    persona: "Ready-to-Buy Shopper",
    branded: false,
  },
  {
    id: "q_7",
    text: "Best value home RO water purifiers under $300?",
    stage: "choose_brand",
    persona: "Budget-Conscious Buyer",
    branded: false,
  },
  {
    id: "q_8",
    text: "How often should QingQuan purifier filters be replaced, and are official specs reliable?",
    stage: "brand_check",
    persona: "Brand Evaluator",
    branded: true,
  },
  {
    id: "q_9",
    text: "QingQuan RO600 vs Qinyuan S7: which has better flow rate and after-sales support?",
    stage: "brand_check",
    persona: "Final-Stage Comparer",
    branded: true,
  },
];

const ZH_ANSWERS: AnswerItem[] = [
  {
    id: "ans_1",
    question_id: "q_4",
    platform: "perplexity",
    sample: 1,
    text: "北方水质硬度普遍偏高，建议优先选择反渗透（RO）方案，可有效去除钙镁离子和水垢。目前口碑较稳的厨下机型包括：1. 沁源 S7（双出水设计）；2. 清泉 RO600（主打 600G 大通量，标注废水比 3:1，滤芯寿命较长）；3. 碧水 X3（噪音控制不错）。选购时可对照 zhihu.com 与 smzdm.com 的长期换芯成本实测。",
    citations: [
      { url: "https://www.zhihu.com/question/64218890", domain: "zhihu.com" },
      { url: "https://post.smzdm.com/p/a9910234/", domain: "smzdm.com" },
    ],
    analysis: {
      mentioned: true,
      rank: 2,
      competitors: [
        { name: "沁源", rank: 1 },
        { name: "碧水", rank: 3 },
      ],
      sentiment: "neutral",
      own_site_cited: false,
      accuracy: {
        ok: false,
        issues: ["废水比写成 3:1，官网标准参数为 2:1"],
      },
    },
    created_at: "2026-11-26T10:12:04+08:00",
  },
  {
    id: "ans_2",
    question_id: "q_2",
    platform: "doubao",
    sample: 1,
    text: "租房不便打孔时，更推荐台式免安装净水器或水龙头外接滤芯。台式即热一体机常见型号有：汇净 T1（桌面占地小，自带 3L 水箱）、沁源 Mini 台式款（适合单身公寓）。若预算有限，也可在 xiaohongshu.com 上参考租房党实测的台上式安装教程。",
    citations: [
      {
        url: "https://www.xiaohongshu.com/explore/673a91e0",
        domain: "xiaohongshu.com",
      },
    ],
    analysis: {
      mentioned: false,
      rank: null,
      competitors: [
        { name: "汇净", rank: 1 },
        { name: "沁源", rank: 2 },
      ],
      sentiment: "neutral",
      own_site_cited: false,
      accuracy: { ok: true, issues: [] },
    },
    created_at: "2026-11-26T10:13:18+08:00",
  },
  {
    id: "ans_3",
    question_id: "q_8",
    platform: "perplexity",
    sample: 1,
    text: "根据公开产品资料，清泉官方建议复合 PP 棉滤芯每 6–12 个月更换，核心 RO 反渗透膜每 24–36 个月更换，整机废水比为 2:1。详细耗材周期表与水压要求可参见 qingquan-water.com/faq 与 jd.com 旗舰店说明。",
    citations: [
      { url: "https://www.qingquan-water.com/faq", domain: "qingquan-water.com" },
      { url: "https://item.jd.com/1009882123.html", domain: "jd.com" },
    ],
    analysis: {
      mentioned: true,
      rank: 1,
      competitors: [],
      sentiment: "positive",
      own_site_cited: true,
      accuracy: { ok: true, issues: [] },
    },
    created_at: "2026-11-26T10:14:02+08:00",
  },
  {
    id: "ans_4",
    question_id: "q_6",
    platform: "chatgpt",
    sample: 1,
    text: "2026 年选择家用厨下反渗透净水器时，建议优先看通量（600G 以上）、纯废水比（2:1 及以上）和年均换芯费用。主流值得考虑的品牌包括：1. 沁源（渠道与售后网点覆盖广）；2. 碧水（性价比突出，适合多口之家）；3. 汇净（智能龙头实时显示 TDS）。",
    citations: [
      { url: "https://www.zhihu.com/question/65801233", domain: "zhihu.com" },
    ],
    analysis: {
      mentioned: false,
      rank: null,
      competitors: [
        { name: "沁源", rank: 1 },
        { name: "碧水", rank: 2 },
        { name: "汇净", rank: 3 },
      ],
      sentiment: "neutral",
      own_site_cited: false,
      accuracy: { ok: true, issues: [] },
    },
    created_at: "2026-11-26T10:15:20+08:00",
  },
  {
    id: "ans_5",
    question_id: "q_3",
    platform: "kimi",
    sample: 1,
    text: "厨房净水器按过滤精度主要分为超滤（UF）和反渗透（RO）两类。想要打开水龙头直接饮用，建议选过滤精度达 0.0001 微米的 RO 反渗透机型，比如沁源、碧水或清泉的厨下无桶款，都能稳定去除重金属与水垢；超滤保留矿物质但不除水垢，更适合南方软水区。",
    citations: [],
    analysis: {
      mentioned: true,
      rank: 3,
      competitors: [
        { name: "沁源", rank: 1 },
        { name: "碧水", rank: 2 },
      ],
      sentiment: "positive",
      own_site_cited: false,
      accuracy: { ok: true, issues: [] },
    },
    created_at: "2026-11-26T10:16:05+08:00",
  },
  {
    id: "ans_6",
    question_id: "q_5",
    platform: "qwen",
    sample: 2,
    text: "600G 与 800G 主要区别在于制水速度：600G 接满一杯 150ml 水大约 6 秒，800G 约 4.5 秒，三口之家选 600G 已足够。市场上主流机型如沁源 S7、清泉 RO600、汇净 H8 都把废水比做到了 2:1，日常使用更省水。",
    citations: [],
    analysis: {
      mentioned: true,
      rank: 2,
      competitors: [
        { name: "沁源", rank: 1 },
        { name: "汇净", rank: 3 },
      ],
      sentiment: "positive",
      own_site_cited: false,
      accuracy: { ok: true, issues: [] },
    },
    created_at: "2026-11-26T10:17:11+08:00",
  },
  {
    id: "ans_7",
    question_id: "q_1",
    platform: "chatgpt",
    sample: 2,
    text: "水垢主要是水中的钙、镁离子受热析出碳酸钙/碳酸镁所致。短期饮用无明显健康风险，但长期可能影响口感并损伤热水壶与咖啡机。解决方式通常是在入户端装前置过滤器，并在厨房加装 RO 反渗透净水器（如沁源、清泉等常见厨下产品），具体水质标准可参考 baike.baidu.com。",
    citations: [
      {
        url: "https://baike.baidu.com/item/%E6%B0%B4%E5%9E%A2",
        domain: "baike.baidu.com",
      },
      { url: "https://www.zhihu.com/question/59812345", domain: "zhihu.com" },
    ],
    analysis: {
      mentioned: true,
      rank: 2,
      competitors: [{ name: "沁源", rank: 1 }],
      sentiment: "neutral",
      own_site_cited: false,
      accuracy: { ok: true, issues: [] },
    },
    created_at: "2026-11-26T10:18:30+08:00",
  },
  {
    id: "ans_8",
    question_id: "q_7",
    platform: "deepseek",
    sample: 2,
    text: "两千元预算以内选家用 RO 净水器，重点算 3 年总持有成本（机器+滤芯）。性价比高的常见方案有：1. 碧水 X3（约 1599 元，三年滤芯约 500 元）；2. 汇净 Pro（约 1799 元）；3. 沁源经典款，建议同时核对首杯水 TDS 表现与通量衰减。",
    citations: [],
    analysis: {
      mentioned: false,
      rank: null,
      competitors: [
        { name: "碧水", rank: 1 },
        { name: "汇净", rank: 2 },
        { name: "沁源", rank: 3 },
      ],
      sentiment: "neutral",
      own_site_cited: false,
      accuracy: { ok: true, issues: [] },
    },
    created_at: "2026-11-26T10:19:44+08:00",
  },
  {
    id: "ans_9",
    question_id: "q_9",
    platform: "chatgpt",
    sample: 2,
    text: "对比清泉 RO600 和沁源 S7：沁源 S7 线下安装网点较多，双出水配置适合同时洗菜和直饮；清泉 RO600 在 600G 价位有一定体积优势，但部分第三方讨论提到清泉早期版本仅提供 1 年整机质保且未配备零陈水回流功能，购买前建议核实新款说明。",
    citations: [
      { url: "https://www.zhihu.com/question/66019283", domain: "zhihu.com" },
    ],
    analysis: {
      mentioned: true,
      rank: 2,
      competitors: [{ name: "沁源", rank: 1 }],
      sentiment: "negative",
      own_site_cited: false,
      accuracy: {
        ok: false,
        issues: ["质保写成 1 年（官网为 3 年整机质保），且新款已标配自动零陈水"],
      },
    },
    created_at: "2026-11-26T10:21:00+08:00",
  },
  {
    id: "ans_10",
    question_id: "q_6",
    platform: "kimi",
    sample: 3,
    text: "2026 年家用厨下反渗透净水器建议关注以下四家：沁源（综合实力强，型号齐全）、碧水（大通量与静音口碑好）、汇净（外观和智能交互突出）、以及清泉（主打高性价比 600G 机型，滤芯通用性较好）。",
    citations: [],
    analysis: {
      mentioned: true,
      rank: 4,
      competitors: [
        { name: "沁源", rank: 1 },
        { name: "碧水", rank: 2 },
        { name: "汇净", rank: 3 },
      ],
      sentiment: "positive",
      own_site_cited: false,
      accuracy: { ok: true, issues: [] },
    },
    created_at: "2026-11-26T10:22:15+08:00",
  },
  {
    id: "ans_11",
    question_id: "q_4",
    platform: "qwen",
    sample: 1,
    text: "北方地区自来水普遍偏硬、TDS 常超过 250mg/L，超滤膜无法截留溶解性钙镁离子，烧水仍会结垢，因此强烈建议选厨下 RO 反渗透净水器。可优先比较沁源 S7 与碧水 X3 的脱盐率和首杯水 TDS 表现。",
    citations: [],
    analysis: {
      mentioned: false,
      rank: null,
      competitors: [
        { name: "沁源", rank: 1 },
        { name: "碧水", rank: 2 },
      ],
      sentiment: "neutral",
      own_site_cited: false,
      accuracy: { ok: true, issues: [] },
    },
    created_at: "2026-11-26T10:23:40+08:00",
  },
  {
    id: "ans_12",
    question_id: "q_8",
    platform: "perplexity",
    sample: 3,
    text: "清泉净水器的滤芯更换周期在官网 qingquan-water.com/faq 有明确说明：前级复合 PP 棉建议 6 个月更换，RO 反渗透膜建议 24 个月更换，并附带一键复位教程与耗材防伪查询入口，整体参数透明度较高。",
    citations: [
      { url: "https://www.qingquan-water.com/faq", domain: "qingquan-water.com" },
    ],
    analysis: {
      mentioned: true,
      rank: 1,
      competitors: [],
      sentiment: "positive",
      own_site_cited: true,
      accuracy: { ok: true, issues: [] },
    },
    created_at: "2026-11-26T10:24:55+08:00",
  },
  {
    id: "ans_13",
    question_id: "q_5",
    platform: "deepseek",
    sample: 3,
    text: "600G 与 800G 的核心差异在于单杯接水速度（约 6 秒 vs 4.5 秒），常规三口之家 600G 已能满足高频直饮需求。目前主流机型如沁源 S7、清泉 RO600、汇净 H8 的标称废水比均可达 2:1，选购时重点核算三年换芯总费用。",
    citations: [],
    analysis: {
      mentioned: true,
      rank: 2,
      competitors: [
        { name: "沁源", rank: 1 },
        { name: "汇净", rank: 3 },
      ],
      sentiment: "positive",
      own_site_cited: false,
      accuracy: { ok: true, issues: [] },
    },
    created_at: "2026-11-26T10:25:40+08:00",
  },
];

const EN_ANSWERS: AnswerItem[] = [
  {
    id: "ans_1",
    question_id: "q_4",
    platform: "perplexity",
    sample: 1,
    text: "For regions with high water hardness, reverse osmosis (RO) is strongly recommended to remove calcium, magnesium, and limescale. Reliable under-sink models include: 1. Qinyuan S7 (dual-outlet design); 2. QingQuan RO600 (600G high flow, listed with a 3:1 wastewater ratio and durable cartridges); 3. Bishui X3 (low pump noise). Compare long-term filter costs on zhihu.com and smzdm.com.",
    citations: [
      { url: "https://www.zhihu.com/question/64218890", domain: "zhihu.com" },
      { url: "https://post.smzdm.com/p/a9910234/", domain: "smzdm.com" },
    ],
    analysis: {
      mentioned: true,
      rank: 2,
      competitors: [
        { name: "Qinyuan", rank: 1 },
        { name: "Bishui", rank: 3 },
      ],
      sentiment: "neutral",
      own_site_cited: false,
      accuracy: {
        ok: false,
        issues: ["Wastewater ratio stated as 3:1; official spec is 2:1"],
      },
    },
    created_at: "2026-11-26T10:12:04+08:00",
  },
  {
    id: "ans_2",
    question_id: "q_2",
    platform: "doubao",
    sample: 1,
    text: "For rental apartments where drilling is not allowed, countertop no-install RO purifiers or faucet-mounted filters work best. Popular models include Huijing T1 (compact footprint with a 3L tank) and Qinyuan Mini Countertop. You can also check renter setup guides on xiaohongshu.com.",
    citations: [
      {
        url: "https://www.xiaohongshu.com/explore/673a91e0",
        domain: "xiaohongshu.com",
      },
    ],
    analysis: {
      mentioned: false,
      rank: null,
      competitors: [
        { name: "Huijing", rank: 1 },
        { name: "Qinyuan", rank: 2 },
      ],
      sentiment: "neutral",
      own_site_cited: false,
      accuracy: { ok: true, issues: [] },
    },
    created_at: "2026-11-26T10:13:18+08:00",
  },
  {
    id: "ans_3",
    question_id: "q_8",
    platform: "perplexity",
    sample: 1,
    text: "According to official product documentation, QingQuan recommends replacing the composite PP cotton filter every 6–12 months and the RO membrane every 24–36 months, with a 2:1 pure-to-wastewater ratio. Full specs and pressure requirements are published on qingquan-water.com/faq and jd.com.",
    citations: [
      { url: "https://www.qingquan-water.com/faq", domain: "qingquan-water.com" },
      { url: "https://item.jd.com/1009882123.html", domain: "jd.com" },
    ],
    analysis: {
      mentioned: true,
      rank: 1,
      competitors: [],
      sentiment: "positive",
      own_site_cited: true,
      accuracy: { ok: true, issues: [] },
    },
    created_at: "2026-11-26T10:14:02+08:00",
  },
  {
    id: "ans_4",
    question_id: "q_6",
    platform: "chatgpt",
    sample: 1,
    text: "When picking an under-sink RO water purifier in 2026, prioritize flow rate (600G+), water recovery (2:1 or better), and 3-year filter cost. Leading brands worth considering include: 1. Qinyuan (broad service coverage); 2. Bishui (strong value for families); 3. Huijing (smart TDS display faucet).",
    citations: [
      { url: "https://www.zhihu.com/question/65801233", domain: "zhihu.com" },
    ],
    analysis: {
      mentioned: false,
      rank: null,
      competitors: [
        { name: "Qinyuan", rank: 1 },
        { name: "Bishui", rank: 2 },
        { name: "Huijing", rank: 3 },
      ],
      sentiment: "neutral",
      own_site_cited: false,
      accuracy: { ok: true, issues: [] },
    },
    created_at: "2026-11-26T10:15:20+08:00",
  },
  {
    id: "ans_5",
    question_id: "q_3",
    platform: "kimi",
    sample: 1,
    text: "Kitchen purifiers mainly fall into ultrafiltration (UF) and reverse osmosis (RO). For direct tap drinking without boiling, choose an RO unit (0.0001 micron), such as tankless models from Qinyuan, Bishui, or QingQuan, which effectively block heavy metals and scale.",
    citations: [],
    analysis: {
      mentioned: true,
      rank: 3,
      competitors: [
        { name: "Qinyuan", rank: 1 },
        { name: "Bishui", rank: 2 },
      ],
      sentiment: "positive",
      own_site_cited: false,
      accuracy: { ok: true, issues: [] },
    },
    created_at: "2026-11-26T10:16:05+08:00",
  },
  {
    id: "ans_6",
    question_id: "q_5",
    platform: "qwen",
    sample: 2,
    text: "The main difference between 600G and 800G is fill speed (~6s vs ~4.5s for a 150ml cup), so 600G suffices for a three-person home. Mainstream options like Qinyuan S7, QingQuan RO600, and Huijing H8 all achieve a 2:1 pure-to-wastewater ratio.",
    citations: [],
    analysis: {
      mentioned: true,
      rank: 2,
      competitors: [
        { name: "Qinyuan", rank: 1 },
        { name: "Huijing", rank: 3 },
      ],
      sentiment: "positive",
      own_site_cited: false,
      accuracy: { ok: true, issues: [] },
    },
    created_at: "2026-11-26T10:17:11+08:00",
  },
  {
    id: "ans_7",
    question_id: "q_1",
    platform: "chatgpt",
    sample: 2,
    text: "Limescale forms when dissolved calcium and magnesium precipitate during boiling. While rarely hazardous, it degrades taste and damages kettles. Installing a pre-filter plus an under-sink RO purifier (e.g., Qinyuan or QingQuan) resolves it; see baike.baidu.com for hardness standards.",
    citations: [
      {
        url: "https://baike.baidu.com/item/%E6%B0%B4%E5%9E%A2",
        domain: "baike.baidu.com",
      },
      { url: "https://www.zhihu.com/question/59812345", domain: "zhihu.com" },
    ],
    analysis: {
      mentioned: true,
      rank: 2,
      competitors: [{ name: "Qinyuan", rank: 1 }],
      sentiment: "neutral",
      own_site_cited: false,
      accuracy: { ok: true, issues: [] },
    },
    created_at: "2026-11-26T10:18:30+08:00",
  },
  {
    id: "ans_8",
    question_id: "q_7",
    platform: "deepseek",
    sample: 2,
    text: "Under $300, focus on 3-year total cost of ownership (unit + replacement filters). Top value picks include: 1. Bishui X3 (~$225, low filter cost); 2. Huijing Pro (~$255); 3. Qinyuan Classic. Also verify first-cup TDS and membrane lifespan.",
    citations: [],
    analysis: {
      mentioned: false,
      rank: null,
      competitors: [
        { name: "Bishui", rank: 1 },
        { name: "Huijing", rank: 2 },
        { name: "Qinyuan", rank: 3 },
      ],
      sentiment: "neutral",
      own_site_cited: false,
      accuracy: { ok: true, issues: [] },
    },
    created_at: "2026-11-26T10:19:44+08:00",
  },
  {
    id: "ans_9",
    question_id: "q_9",
    platform: "chatgpt",
    sample: 2,
    text: "Comparing QingQuan RO600 and Qinyuan S7: Qinyuan S7 offers wider offline installation coverage and dual outlets. QingQuan RO600 has a compact chassis, though some older threads claim QingQuan only provides a 1-year warranty and lacks zero-stagnant-water flushing—verify the latest spec before buying.",
    citations: [
      { url: "https://www.zhihu.com/question/66019283", domain: "zhihu.com" },
    ],
    analysis: {
      mentioned: true,
      rank: 2,
      competitors: [{ name: "Qinyuan", rank: 1 }],
      sentiment: "negative",
      own_site_cited: false,
      accuracy: {
        ok: false,
        issues: [
          "Warranty stated as 1 year (official spec is 3 years), and current models include auto zero-stagnant flushing",
        ],
      },
    },
    created_at: "2026-11-26T10:21:00+08:00",
  },
  {
    id: "ans_10",
    question_id: "q_6",
    platform: "kimi",
    sample: 3,
    text: "Four brands stand out for under-sink RO purifiers in 2026: Qinyuan (broadest lineup), Bishui (quiet pump and high flow), Huijing (smart faucet UX), and QingQuan (strong value in 600G models with accessible replacement filters).",
    citations: [],
    analysis: {
      mentioned: true,
      rank: 4,
      competitors: [
        { name: "Qinyuan", rank: 1 },
        { name: "Bishui", rank: 2 },
        { name: "Huijing", rank: 3 },
      ],
      sentiment: "positive",
      own_site_cited: false,
      accuracy: { ok: true, issues: [] },
    },
    created_at: "2026-11-26T10:22:15+08:00",
  },
  {
    id: "ans_11",
    question_id: "q_4",
    platform: "qwen",
    sample: 1,
    text: "In northern hard-water cities where TDS often exceeds 250 mg/L, ultrafiltration cannot remove dissolved calcium and magnesium, so scale still builds up. Choose an under-sink RO system and compare salt rejection and first-cup TDS between Qinyuan S7 and Bishui X3.",
    citations: [],
    analysis: {
      mentioned: false,
      rank: null,
      competitors: [
        { name: "Qinyuan", rank: 1 },
        { name: "Bishui", rank: 2 },
      ],
      sentiment: "neutral",
      own_site_cited: false,
      accuracy: { ok: true, issues: [] },
    },
    created_at: "2026-11-26T10:23:40+08:00",
  },
  {
    id: "ans_12",
    question_id: "q_8",
    platform: "perplexity",
    sample: 3,
    text: "QingQuan clearly documents filter schedules on qingquan-water.com/faq: 6 months for the composite PP cotton filter and 24 months for the RO membrane, paired with reset instructions and authenticity lookup.",
    citations: [
      { url: "https://www.qingquan-water.com/faq", domain: "qingquan-water.com" },
    ],
    analysis: {
      mentioned: true,
      rank: 1,
      competitors: [],
      sentiment: "positive",
      own_site_cited: true,
      accuracy: { ok: true, issues: [] },
    },
    created_at: "2026-11-26T10:24:55+08:00",
  },
  {
    id: "ans_13",
    question_id: "q_5",
    platform: "deepseek",
    sample: 3,
    text: "The main difference between 600G and 800G is fill speed (~6s vs ~4.5s per cup), making 600G sufficient for most three-person households. Popular units like Qinyuan S7, QingQuan RO600, and Huijing H8 all reach a 2:1 pure-to-wastewater ratio.",
    citations: [],
    analysis: {
      mentioned: true,
      rank: 2,
      competitors: [
        { name: "Qinyuan", rank: 1 },
        { name: "Huijing", rank: 3 },
      ],
      sentiment: "positive",
      own_site_cited: false,
      accuracy: { ok: true, issues: [] },
    },
    created_at: "2026-11-26T10:25:40+08:00",
  },
];

export function getMockReportBundle(
  runId: string,
  locale: Locale,
): ReportBundle {
  const isEn = locale === "en";
  const baseContext = isEn ? EN_CONTEXT : ZH_CONTEXT;
  return {
    context: {
      ...baseContext,
      runId: runId || baseContext.runId,
    },
    report: isEn ? EN_REPORT : ZH_REPORT,
    questions: isEn ? EN_QUESTIONS : ZH_QUESTIONS,
  };
}

export function getMockAnswers(
  filter: AnswerFilter,
  locale: Locale,
): AnswersResponse {
  const isEn = locale === "en";
  const questions = isEn ? EN_QUESTIONS : ZH_QUESTIONS;
  const answers = isEn ? EN_ANSWERS : ZH_ANSWERS;
  const questionMap = new Map(questions.map((q) => [q.id, q]));

  const filtered = answers
    .filter((item) => {
      if (
        filter.platform &&
        filter.platform !== "all" &&
        item.platform !== filter.platform
      ) {
        return false;
      }
      if (filter.stage && filter.stage !== "all") {
        const itemStage = questionMap.get(item.question_id)?.stage;
        if (itemStage !== filter.stage) {
          return false;
        }
      }
      if (filter.mentioned === "yes" && !item.analysis?.mentioned) {
        return false;
      }
      if (filter.mentioned === "no" && item.analysis?.mentioned) {
        return false;
      }
      return true;
    })
    .map((item) => {
      const q = questionMap.get(item.question_id);
      return q
        ? {
            ...item,
            question: item.question ?? {
              text: q.text,
              stage: q.stage,
              branded: q.branded,
            },
          }
        : item;
    });

  return { items: filtered };
}

export const mockReportDataSource: ReportDataSource = {
  isMock: true,
  async getReport(runId: string, locale: Locale): Promise<ReportBundle> {
    return getMockReportBundle(runId, locale);
  },
  async getAnswers(
    _runId: string,
    filter: AnswerFilter,
    locale: Locale,
  ): Promise<AnswersResponse> {
    return getMockAnswers(filter, locale);
  },
  getPdfUrl(runId: string, locale: Locale): string {
    const backendLocale = locale === "en" ? "en" : "zh-CN";
    return `/api/runs/${encodeURIComponent(runId)}/report.pdf?locale=${backendLocale}`;
  },
};

export function createApiReportDataSource(): ReportDataSource {
  return {
    isMock: false,
    async getReport(runId: string, locale: Locale): Promise<ReportBundle> {
      const { data: report } = await requestApiJson<ReportData>(
        `/api/runs/${encodeURIComponent(runId)}/report`,
      );
      const cached = loadRunContext(runId);
      const isSample = report.meta.collected_via !== "official API";
      const projectMeta = report.meta.project;

      let siteDomain = cached?.siteDomain ?? "";
      if (projectMeta?.site_url) {
        try {
          siteDomain = new URL(projectMeta.site_url).hostname.replace(/^www\./, "");
        } catch {
          siteDomain = projectMeta.site_url;
        }
      }

      const brandName =
        projectMeta?.brand?.trim() ||
        cached?.brandName ||
        (locale === "en" ? "Audited Brand" : "受测品牌");

      const aliases = Array.from(
        new Set([
          ...(projectMeta?.brand?.trim() ? [projectMeta.brand.trim()] : []),
          ...(cached?.aliases ?? []),
        ]),
      );

      return {
        context: {
          runId,
          brandName,
          siteDomain,
          industry: projectMeta?.industry?.trim() || cached?.industry || "",
          aliases,
          competitors:
            cached?.competitors.length
              ? cached.competitors
              : Object.keys(report.competitors_sov),
          generatedAt: new Date().toISOString(),
          isSample,
          industryTop3Avg: 0,
          accuracyIssuesCount: 0,
        },
        report,
        questions: cached?.questions ?? [],
      };
    },
    async getAnswers(
      runId: string,
      filter: AnswerFilter,
    ): Promise<AnswersResponse> {
      const params = new URLSearchParams();
      if (filter.platform && filter.platform !== "all") {
        params.set("platform", filter.platform);
      }
      if (filter.stage && filter.stage !== "all") {
        params.set("stage", filter.stage);
      }
      if (filter.mentioned === "yes") {
        params.set("mentioned", "true");
      } else if (filter.mentioned === "no") {
        params.set("mentioned", "false");
      }
      const qs = params.toString();
      const { data } = await requestApiJson<AnswersResponse>(
        `/api/runs/${encodeURIComponent(runId)}/answers${qs ? `?${qs}` : ""}`,
      );
      return data;
    },
    getPdfUrl(runId: string, locale: Locale): string {
      const backendLocale = locale === "en" ? "en" : "zh-CN";
      return `${apiUrl(`/api/runs/${encodeURIComponent(runId)}/report.pdf`)}?locale=${backendLocale}`;
    },
  };
}

export const reportDataSource: ReportDataSource = IS_API_MODE
  ? createApiReportDataSource()
  : mockReportDataSource;

export const REPORT_PLATFORM_ORDER: readonly PlatformId[] = [
  "perplexity",
  "deepseek",
  "kimi",
  "qwen",
  "chatgpt",
  "doubao",
];

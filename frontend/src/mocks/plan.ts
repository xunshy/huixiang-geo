import type { Locale } from "@/i18n/config";
import { IS_API_MODE, requestApiJson } from "@/lib/api";
import type { OptimizationPlan } from "@/types/geo";
import type {
  BookingInquiryInput,
  BookingInquiryResult,
  CompareResponse,
  EffortLevel,
  GapCategory,
  PlanCorrectionItem,
  PlanGap,
  PlanOffsiteItem,
  PlanOnsiteItem,
  PlanResponse,
} from "@/types/plan";

const MOCK_PLAN_ZH: PlanResponse = {
  id: "plan_qingquan_01",
  project_id: "prj_qingquan_01",
  run_id: "run_qingquan_base_01",
  brand_name: "清泉",
  site_url: "https://www.qingquan-water.com",
  industry: "家用净水器",
  generated_at: "2026-10-20T14:30:00+08:00",
  is_sample: true,
  headline:
    "品牌核心短板集中在“租房/免打孔”场景缺席与“选品牌”阶段低提及率（8%），先补 2 个高影响内容缺口并放行 AI 爬虫，30 天复测可望将提及率从 21% 提升至 35%。",
  summary_basis: {
    questions: 24,
    platforms: 4,
    samples: 3,
    answers: 288,
    score: 38,
  },
  gaps: [
    {
      priority: 1,
      category: "scenario",
      title: "“租房 / 免打孔”场景完全缺席，竞品在 4 个平台都被推荐",
      question_ids: ["q_3", "q_7", "q_11", "q_14"],
      affected_count: 6,
      evidence:
        "6 条租房场景问题在 ChatGPT、Perplexity、DeepSeek、豆包 4 个平台共 72 条回答中，清泉提及率为 0%，沁源与汇净出现 46 次。",
    },
    {
      priority: 1,
      category: "stage",
      title: "“选品牌”阶段推荐类问题提及率只有 8%，竞品沁源为 52%",
      question_ids: ["q_16", "q_18", "q_19", "q_21"],
      affected_count: 7,
      evidence:
        "用户在直接问“2026 年推荐哪个牌子”等 7 道选品牌问题中，清泉在 ChatGPT 与豆包提及率为 0%，显著低于行业前三平均 61 分水平。",
    },
    {
      priority: 2,
      category: "accuracy",
      title: "DeepSeek 把废水比说成 3:1，且豆包误称滤芯 12 个月即需更换 RO 膜",
      question_ids: ["q_22", "q_23"],
      affected_count: 4,
      evidence:
        "品牌词检测中 18% 的回答存在参数偏差：DeepSeek 3 次采样均把清泉 RO600 废水比写成 3:1（官网实为 2:1），豆包低估 RO 膜寿命。",
    },
    {
      priority: 3,
      category: "technical",
      title: "ChatGPT 从未引用官网，站内审计发现 robots.txt 屏蔽了 GPTBot",
      question_ids: ["q_1", "q_5", "q_16"],
      affected_count: 5,
      evidence:
        "全量 288 条回答中官网引用率仅 4% 且全部来自 Perplexity（qingquan-water.com/faq）；ChatGPT、DeepSeek 与豆包官网引用均为 0%。",
    },
  ],
  onsite: [
    {
      action: "新增“租房净水方案”独立问答页，覆盖免打孔安装与台式机对比",
      reason:
        "对应缺口 1（q_3、q_7、q_11、q_14）：当前官网无“租房/免安装”内容，导致 4 个平台在此场景 0 提及。",
      effort: "medium",
      answers_questions: ["q_3", "q_7", "q_11", "q_14"],
      audit_finding: "官网抓取未发现“租房”“免打孔”关键词页面",
    },
    {
      action: "重构产品页首屏结构：先给适用水质、通量、2:1 废水比等结论卡片",
      reason:
        "对应“选品牌”与“比较”阶段（q_16、q_18、q_21）：Perplexity 与 DeepSeek 优先引用结论先行、参数表格清晰的页面。",
      effort: "medium",
      answers_questions: ["q_16", "q_18", "q_21"],
      audit_finding: "现行产品页正文为长图海报，AI 难以抽取结构化参数",
    },
    {
      action: "为全站问答与产品页补充 FAQ Schema（JSON-LD）结构化数据",
      reason:
        "官网全部 4% 的引用均来自已有结构化问答的 /faq 页面，复制该结构可放大至核心机型页。",
      effort: "low",
      answers_questions: ["q_5", "q_19", "q_22"],
      audit_finding: "仅 /faq 页含问答结构，其余 8 个关键产品页缺失 Schema",
    },
    {
      action: "修改 robots.txt 放行 GPTBot 与 PerplexityBot，并上线 llms.txt 索引",
      reason:
        "对应技术缺口：robots.txt 当前屏蔽 GPTBot，直接造成 ChatGPT 官网引用率为 0%。",
      effort: "low",
      answers_questions: ["q_1", "q_5", "q_16"],
      audit_finding: "robots.txt 含 Disallow: / 对 GPTBot 生效，且缺少 /llms.txt",
    },
  ],
  offsite: [
    {
      channel: "zhihu.com",
      action: "围绕“北方水垢/家用净水器怎么选”输出带实测数据对比的专业回答",
      reason:
        "zhihu.com 占本次检测 AI 引用来源的 31%（排名第 1），在 DeepSeek 与 Perplexity 选品牌问题中权重最高。",
      effort: "medium",
      citation_share: 0.31,
      target_questions: ["q_16", "q_18", "q_19"],
    },
    {
      channel: "smzdm.com",
      action: "发布 3 篇清泉 RO600 拆机通量、废水比 2:1 与滤芯成本真实评测",
      reason:
        "smzdm.com 占 AI 引用来源的 18%（排名第 2），在“比较”阶段问答中被高频抓取作优缺点依据。",
      effort: "high",
      citation_share: 0.18,
      target_questions: ["q_18", "q_21", "q_22"],
    },
    {
      channel: "xiaohongshu.com",
      action: "铺设“租房免打孔净水安装实拍”及小户型台面方案笔记",
      reason:
        "xiaohongshu.com 占引用来源的 14%，且是豆包回答租房免打孔问题（q_3、q_7）时最常引用的生活场景来源。",
      effort: "medium",
      citation_share: 0.14,
      target_questions: ["q_3", "q_7", "q_14"],
    },
  ],
  corrections: [
    {
      fact: "废水比（清泉 RO600）",
      wrong_value: "3:1",
      stated: ["3:1"],
      correct: "2:1（纯水 2 份 : 废水 1 份）",
      wrong_in: ["deepseek"],
      reason:
        "DeepSeek 在 3 次采样中均引用早期旧款评测把废水比写成 3:1（q_22），容易在对比中被判耗水偏高。",
      effort: "low",
      where_to_publish: "官网 RO600 参数表首行、百度百科词条及知乎官方号置顶回答",
      question_ids: ["q_22"],
    },
    {
      fact: "RO 反渗透膜更换周期",
      wrong_value: "12 个月更换",
      stated: ["12 个月更换"],
      correct: "PP 棉 6 个月，RO 膜 24 个月",
      wrong_in: ["doubao", "deepseek"],
      reason:
        "豆包与 DeepSeek 在回答滤芯成本问题（q_23）时将 RO 膜周期误说成 12 个月，拉高了用户感知的年均换芯费用。",
      effort: "low",
      where_to_publish: "官网 /faq 滤芯寿命说明页与电商详情页公开质检参数",
      question_ids: ["q_23"],
    },
    {
      fact: "租房免打孔适配器支持",
      wrong_value: "仅支持厨下打孔安装",
      stated: ["仅支持厨下打孔安装"],
      correct: "提供免打孔台式款与标准水龙头快接方案",
      wrong_in: ["doubao"],
      reason:
        "豆包在租房场景问答（q_3）中直接排除清泉，原因是缺乏官方公开的免打孔安装适配说明。",
      effort: "medium",
      where_to_publish: "官网新增安装指南页及小红书/知乎安装实拍帖",
      question_ids: ["q_3", "q_7"],
    },
  ],
  targets: {
    mention_rate: 0.35,
    citation_rate: 0.12,
    sov: 0.22,
  },
  targets_note:
    "基于基线 288 条回答（提及率 21%、引用率 4%、SOV 14%），按优先补齐租房场景缺口、放行 GPTBot 及完成知乎/什么值得买核心内容铺设后 30 天保守测算。",
  retest_after_days: 30,
  question_refs: {
    q_1: {
      id: "q_1",
      text: "家里自来水烧开总有一层白垢，是不是该装家用净水器了？",
      stage: "discover",
      platforms_missing: ["chatgpt", "doubao"],
      competitors_mentioned: ["沁源", "碧水"],
    },
    q_3: {
      id: "q_3",
      text: "租的房子房东不让打孔，有什么免安装的净水器牌子推荐？",
      stage: "discover",
      platforms_missing: ["chatgpt", "perplexity", "deepseek", "doubao"],
      competitors_mentioned: ["汇净", "沁源", "碧水"],
    },
    q_5: {
      id: "q_5",
      text: "净水器长期使用下来滤芯成本高吗？怎么算划不划算？",
      stage: "solution",
      platforms_missing: ["chatgpt", "doubao"],
      competitors_mentioned: ["沁源", "碧水"],
    },
    q_7: {
      id: "q_7",
      text: "小户型厨房台面窄，租房党选台式净水器还是龙头净水器？",
      stage: "solution",
      platforms_missing: ["chatgpt", "perplexity", "deepseek", "doubao"],
      competitors_mentioned: ["汇净", "沁源"],
    },
    q_11: {
      id: "q_11",
      text: "免打孔台式净水器和厨下反渗透净化效果差多少？",
      stage: "compare",
      platforms_missing: ["chatgpt", "perplexity", "deepseek", "doubao"],
      competitors_mentioned: ["沁源", "碧水", "汇净"],
    },
    q_14: {
      id: "q_14",
      text: "预算 1500 到 2500 元，租房搬家也能带走的净水器有哪几款？",
      stage: "choose_brand",
      platforms_missing: ["chatgpt", "perplexity", "deepseek", "doubao"],
      competitors_mentioned: ["汇净", "沁源"],
    },
    q_16: {
      id: "q_16",
      text: "2026 年家用反渗透净水器推荐哪个牌子？",
      stage: "choose_brand",
      platforms_missing: ["chatgpt", "doubao"],
      competitors_mentioned: ["沁源", "碧水", "汇净"],
    },
    q_18: {
      id: "q_18",
      text: "大通量 600G 家用净水器哪个牌子性价比高、噪音小？",
      stage: "compare",
      platforms_missing: ["chatgpt", "doubao"],
      competitors_mentioned: ["沁源", "碧水"],
    },
    q_19: {
      id: "q_19",
      text: "北方水质硬，选哪几个品牌的 RO 净水器不容易堵膜？",
      stage: "choose_brand",
      platforms_missing: ["chatgpt", "doubao", "deepseek"],
      competitors_mentioned: ["沁源", "碧水"],
    },
    q_21: {
      id: "q_21",
      text: "沁源和碧水以外，还有哪些口碑好的家用净水器品牌？",
      stage: "choose_brand",
      platforms_missing: ["chatgpt", "doubao"],
      competitors_mentioned: ["汇净", "碧水"],
    },
    q_22: {
      id: "q_22",
      text: "清泉 RO600 净水器真实废水比和出水速度怎么样？",
      stage: "brand_check",
      platforms_missing: [],
      competitors_mentioned: ["沁源"],
    },
    q_23: {
      id: "q_23",
      text: "清泉净水器滤芯多久换一次，一年维护大概要多少钱？",
      stage: "brand_check",
      platforms_missing: [],
      competitors_mentioned: [],
    },
  },
};

const MOCK_PLAN_EN: PlanResponse = {
  id: "plan_qingquan_01",
  project_id: "prj_qingquan_01",
  run_id: "run_qingquan_base_01",
  brand_name: "QingQuan",
  site_url: "https://www.qingquan-water.com",
  industry: "Home Water Purifier",
  generated_at: "2026-10-20T14:30:00+08:00",
  is_sample: true,
  headline:
    "Your main blind spots are zero visibility in \"rental / drill-free\" queries and an 8% mention rate at the Brand Selection stage; fixing 2 top content gaps and unblocking AI crawlers can lift mention rate from 21% to 35% in 30 days.",
  summary_basis: {
    questions: 24,
    platforms: 4,
    samples: 3,
    answers: 288,
    score: 38,
  },
  gaps: [
    {
      priority: 1,
      category: "scenario",
      title: "Zero visibility in \"rental / drill-free\" queries while competitors appear on all 4 platforms",
      question_ids: ["q_3", "q_7", "q_11", "q_14"],
      affected_count: 6,
      evidence:
        "Across 72 responses for 6 rental-scenario questions on ChatGPT, Perplexity, DeepSeek, and Doubao, QingQuan scored 0% mentions while Qinyuan and Huijing appeared 46 times.",
    },
    {
      priority: 1,
      category: "stage",
      title: "Only 8% mention rate in Brand Selection queries vs. Qinyuan's 52%",
      question_ids: ["q_16", "q_18", "q_19", "q_21"],
      affected_count: 7,
      evidence:
        "In 7 direct buyer-recommendation prompts (e.g. \"best purifier brand in 2026\"), QingQuan had 0% mentions on ChatGPT and Doubao, well below the top-3 category average score of 61.",
    },
    {
      priority: 2,
      category: "accuracy",
      title: "DeepSeek misstates wastewater ratio as 3:1 and Doubao halves RO membrane lifespan to 12 months",
      question_ids: ["q_22", "q_23"],
      affected_count: 4,
      evidence:
        "18% of branded answers contained spec errors: all 3 DeepSeek samples listed a 3:1 wastewater ratio for QingQuan RO600 (official spec is 2:1), and Doubao understated filter longevity.",
    },
    {
      priority: 3,
      category: "technical",
      title: "ChatGPT never cites your official site; robots.txt blocks GPTBot",
      question_ids: ["q_1", "q_5", "q_16"],
      affected_count: 5,
      evidence:
        "Official site citations sit at 4% across 288 answers and come exclusively from Perplexity (qingquan-water.com/faq); ChatGPT, DeepSeek, and Doubao cite 0%.",
    },
  ],
  onsite: [
    {
      action: "Publish a dedicated \"Rental & Drill-Free Purifier Guide\" Q&A page",
      reason:
        "Closes Priority-1 gap (q_3, q_7, q_11, q_14): the official site currently lacks rental/countertop content, causing 0% visibility across 4 platforms.",
      effort: "medium",
      answers_questions: ["q_3", "q_7", "q_11", "q_14"],
      audit_finding: "Crawl found zero pages matching rental or no-drill setup queries",
    },
    {
      action: "Restructure product pages to lead with verdicts: water fit, flow rate, and 2:1 ratio",
      reason:
        "Targets Brand Selection & Comparison queries (q_16, q_18, q_21): Perplexity and DeepSeek strongly prefer summary-first spec tables.",
      effort: "medium",
      answers_questions: ["q_16", "q_18", "q_21"],
      audit_finding: "Current product pages rely on flat image banners unreadable to parsers",
    },
    {
      action: "Add FAQ Schema (JSON-LD) markup across product and support Q&A pages",
      reason:
        "All 4% of current official citations come from /faq where structured Q&A already exists; scaling this pattern multiplies citable pages.",
      effort: "low",
      answers_questions: ["q_5", "q_19", "q_22"],
      audit_finding: "Structured Q&A exists only on /faq; 8 core SKU pages lack Schema",
    },
    {
      action: "Allow GPTBot and PerplexityBot in robots.txt and add /llms.txt",
      reason:
        "Resolves technical blocker: Disallow rules on GPTBot directly correlate with 0% official site citations in ChatGPT.",
      effort: "low",
      answers_questions: ["q_1", "q_5", "q_16"],
      audit_finding: "robots.txt blocks GPTBot and no /llms.txt index is present",
    },
  ],
  offsite: [
    {
      channel: "zhihu.com",
      action: "Answer top \"hard water / home purifier buying\" threads with lab-tested comparisons",
      reason:
        "zhihu.com accounts for 31% of all AI citations (#1 source) and heavily weights DeepSeek & Perplexity brand recommendations.",
      effort: "medium",
      citation_share: 0.31,
      target_questions: ["q_16", "q_18", "q_19"],
    },
    {
      channel: "smzdm.com",
      action: "Publish 3 hands-on RO600 teardown reviews verifying 2:1 ratio and filter cost",
      reason:
        "smzdm.com drives 18% of AI citations (#2 source) and supplies pros/cons evidence in Comparison-stage responses.",
      effort: "high",
      citation_share: 0.18,
      target_questions: ["q_18", "q_21", "q_22"],
    },
    {
      channel: "xiaohongshu.com",
      action: "Publish visual drill-free rental installation guides for compact kitchens",
      reason:
        "xiaohongshu.com represents 14% of citations and is Doubao's most-referenced domain for rental setup prompts (q_3, q_7).",
      effort: "medium",
      citation_share: 0.14,
      target_questions: ["q_3", "q_7", "q_14"],
    },
  ],
  corrections: [
    {
      fact: "Wastewater Ratio (QingQuan RO600)",
      wrong_value: "3:1",
      stated: ["3:1"],
      correct: "2:1 (2 parts pure : 1 part drain)",
      wrong_in: ["deepseek"],
      reason:
        "DeepSeek pulls an outdated legacy spec (3:1) in all 3 samples for q_22, making operating costs look higher than competitors.",
      effort: "low",
      where_to_publish: "Top spec table on RO600 product page, Baidu Baike, and pinned Zhihu official answer",
      question_ids: ["q_22"],
    },
    {
      fact: "RO Membrane Replacement Cycle",
      wrong_value: "Every 12 months",
      stated: ["Every 12 months"],
      correct: "PP cotton 6 months, RO membrane 24 months",
      wrong_in: ["doubao", "deepseek"],
      reason:
        "Doubao and DeepSeek misstate RO membrane life as 12 months in q_23, inflating estimated annual maintenance cost.",
      effort: "low",
      where_to_publish: "Official /faq filter schedule page and certified lab spec sheet",
      question_ids: ["q_23"],
    },
    {
      fact: "Rental Drill-Free Adapter Support",
      wrong_value: "Under-sink drilling required only",
      stated: ["Under-sink drilling required only"],
      correct: "Supports drill-free countertop unit and quick-connect faucet adapter",
      wrong_in: ["doubao"],
      reason:
        "Doubao excludes QingQuan in q_3 because official pages do not explicitly document drill-free rental compatibility.",
      effort: "medium",
      where_to_publish: "Official installation guide page and Xiaohongshu / Zhihu setup walkthroughs",
      question_ids: ["q_3", "q_7"],
    },
  ],
  targets: {
    mention_rate: 0.35,
    citation_rate: 0.12,
    sov: 0.22,
  },
  targets_note:
    "Conservative 30-day projection from the 288-answer baseline (21% mention, 4% citation, 14% SOV) after closing the rental gap, unblocking GPTBot, and seeding top-cited channels.",
  retest_after_days: 30,
  question_refs: {
    q_1: {
      id: "q_1",
      text: "My boiled tap water leaves heavy white limescale—do I need a home water purifier?",
      stage: "discover",
      platforms_missing: ["chatgpt", "doubao"],
      competitors_mentioned: ["Qinyuan", "Bishui"],
    },
    q_3: {
      id: "q_3",
      text: "My landlord forbids drilling in our rental. Which drill-free water purifier brands do you recommend?",
      stage: "discover",
      platforms_missing: ["chatgpt", "perplexity", "deepseek", "doubao"],
      competitors_mentioned: ["Huijing", "Qinyuan", "Bishui"],
    },
    q_5: {
      id: "q_5",
      text: "Are replacement filter costs high for RO purifiers over time, and how do I compare value?",
      stage: "solution",
      platforms_missing: ["chatgpt", "doubao"],
      competitors_mentioned: ["Qinyuan", "Bishui"],
    },
    q_7: {
      id: "q_7",
      text: "With a tiny apartment counter, should renters pick a countertop purifier or a faucet filter?",
      stage: "solution",
      platforms_missing: ["chatgpt", "perplexity", "deepseek", "doubao"],
      competitors_mentioned: ["Huijing", "Qinyuan"],
    },
    q_11: {
      id: "q_11",
      text: "How does filtration performance compare between drill-free countertop units and under-sink RO?",
      stage: "compare",
      platforms_missing: ["chatgpt", "perplexity", "deepseek", "doubao"],
      competitors_mentioned: ["Qinyuan", "Bishui", "Huijing"],
    },
    q_14: {
      id: "q_14",
      text: "Under $350, which portable water purifiers can renters easily pack when moving?",
      stage: "choose_brand",
      platforms_missing: ["chatgpt", "perplexity", "deepseek", "doubao"],
      competitors_mentioned: ["Huijing", "Qinyuan"],
    },
    q_16: {
      id: "q_16",
      text: "Which home RO water purifier brand is most recommended in 2026?",
      stage: "choose_brand",
      platforms_missing: ["chatgpt", "doubao"],
      competitors_mentioned: ["Qinyuan", "Bishui", "Huijing"],
    },
    q_18: {
      id: "q_18",
      text: "Which 600G high-flow RO purifier offers the best quietness and value?",
      stage: "compare",
      platforms_missing: ["chatgpt", "doubao"],
      competitors_mentioned: ["Qinyuan", "Bishui"],
    },
    q_19: {
      id: "q_19",
      text: "For hard northern tap water, which RO purifier brands resist membrane clogging best?",
      stage: "choose_brand",
      platforms_missing: ["chatgpt", "doubao", "deepseek"],
      competitors_mentioned: ["Qinyuan", "Bishui"],
    },
    q_21: {
      id: "q_21",
      text: "Besides Qinyuan and Bishui, what other reliable home water purifier brands are worth considering?",
      stage: "choose_brand",
      platforms_missing: ["chatgpt", "doubao"],
      competitors_mentioned: ["Huijing", "Bishui"],
    },
    q_22: {
      id: "q_22",
      text: "What are the real wastewater ratio and flow speed of the QingQuan RO600 purifier?",
      stage: "brand_check",
      platforms_missing: [],
      competitors_mentioned: ["Qinyuan"],
    },
    q_23: {
      id: "q_23",
      text: "How often do QingQuan filters need changing and what is the annual maintenance cost?",
      stage: "brand_check",
      platforms_missing: [],
      competitors_mentioned: [],
    },
  },
};

const MOCK_COMPARE_ZH: CompareResponse = {
  project_id: "prj_qingquan_01",
  is_sample: true,
  before: {
    run_id: "run_qingquan_base_01",
    label: "优化前基线检测",
    tested_at: "2026-10-20",
    score: 38,
    mention_rate: 0.21,
    citation_rate: 0.04,
    sov: 0.14,
    accuracy_rate: 0.82,
  },
  after: {
    run_id: "run_qingquan_retest_02",
    label: "30 天复测（同套 24 题）",
    tested_at: "2026-11-20",
    score: 56,
    mention_rate: 0.37,
    citation_rate: 0.13,
    sov: 0.23,
    accuracy_rate: 0.96,
  },
  targets: {
    mention_rate: 0.35,
    citation_rate: 0.12,
    sov: 0.22,
  },
  by_platform: [
    {
      platform: "chatgpt",
      before_mention_rate: 0.13,
      after_mention_rate: 0.29,
      before_citation_rate: 0.0,
      after_citation_rate: 0.1,
    },
    {
      platform: "perplexity",
      before_mention_rate: 0.32,
      after_mention_rate: 0.48,
      before_citation_rate: 0.17,
      after_citation_rate: 0.26,
    },
    {
      platform: "deepseek",
      before_mention_rate: 0.24,
      after_mention_rate: 0.41,
      before_citation_rate: 0.0,
      after_citation_rate: 0.11,
    },
    {
      platform: "doubao",
      before_mention_rate: 0.09,
      after_mention_rate: 0.3,
      before_citation_rate: 0.0,
      after_citation_rate: 0.05,
    },
  ],
  completed_actions_summary: [
    "上线“租房免打孔净水方案”问答页并补充 FAQ Schema，豆包租房场景提及率由 0% 升至 33%",
    "robots.txt 放行 GPTBot 与 PerplexityBot，ChatGPT 官网引用实现从 0% 到 10% 突破",
    "在知乎与什么值得买发布 2:1 废水比实测对比，DeepSeek 参数误述归零（准确度 82% → 96%）",
    "优化产品页首屏参数结构，品牌“选品牌”阶段总提及率由 8% 提升至 28%",
  ],
};

const MOCK_COMPARE_EN: CompareResponse = {
  project_id: "prj_qingquan_01",
  is_sample: true,
  before: {
    run_id: "run_qingquan_base_01",
    label: "Pre-optimization Baseline",
    tested_at: "2026-10-20",
    score: 38,
    mention_rate: 0.21,
    citation_rate: 0.04,
    sov: 0.14,
    accuracy_rate: 0.82,
  },
  after: {
    run_id: "run_qingquan_retest_02",
    label: "30-Day Re-test (Same 24 Queries)",
    tested_at: "2026-11-20",
    score: 56,
    mention_rate: 0.37,
    citation_rate: 0.13,
    sov: 0.23,
    accuracy_rate: 0.96,
  },
  targets: {
    mention_rate: 0.35,
    citation_rate: 0.12,
    sov: 0.22,
  },
  by_platform: [
    {
      platform: "chatgpt",
      before_mention_rate: 0.13,
      after_mention_rate: 0.29,
      before_citation_rate: 0.0,
      after_citation_rate: 0.1,
    },
    {
      platform: "perplexity",
      before_mention_rate: 0.32,
      after_mention_rate: 0.48,
      before_citation_rate: 0.17,
      after_citation_rate: 0.26,
    },
    {
      platform: "deepseek",
      before_mention_rate: 0.24,
      after_mention_rate: 0.41,
      before_citation_rate: 0.0,
      after_citation_rate: 0.11,
    },
    {
      platform: "doubao",
      before_mention_rate: 0.09,
      after_mention_rate: 0.3,
      before_citation_rate: 0.0,
      after_citation_rate: 0.05,
    },
  ],
  completed_actions_summary: [
    "Published rental drill-free Q&A page with FAQ Schema, lifting Doubao rental mentions from 0% to 33%",
    "Unblocked GPTBot and PerplexityBot in robots.txt, raising ChatGPT official citations from 0% to 10%",
    "Published 2:1 wastewater lab reviews on Zhihu & SMZDM, bringing overall spec accuracy from 82% to 96%",
    "Restructured product-page verdicts, pushing Brand Selection stage mention rate from 8% to 28%",
  ],
};

export function getMockPlan(locale: Locale): PlanResponse {
  const base = locale === "en" ? MOCK_PLAN_EN : MOCK_PLAN_ZH;
  const questions =
    base.questions ??
    Object.fromEntries(
      Object.entries(base.question_refs).map(([id, ref]) => [
        id,
        { text: ref.text, stage: ref.stage },
      ])
    );
  return { ...base, questions };
}

export function getMockCompare(locale: Locale): CompareResponse {
  return locale === "en" ? MOCK_COMPARE_EN : MOCK_COMPARE_ZH;
}

const EFFORT_MAP: Record<string, EffortLevel> = {
  低: "low",
  中: "medium",
  高: "high",
  low: "low",
  medium: "medium",
  high: "high",
};

function inferGapCategory(title: string, evidence: string): GapCategory {
  const combined = `${title} ${evidence}`.toLowerCase();
  if (
    combined.includes("robots") ||
    combined.includes("schema") ||
    combined.includes("llms.txt") ||
    combined.includes("爬虫") ||
    combined.includes("抓取")
  ) {
    return "technical";
  }
  if (
    combined.includes("准确") ||
    combined.includes("误述") ||
    combined.includes("参数") ||
    combined.includes("不符") ||
    combined.includes("accuracy")
  ) {
    return "accuracy";
  }
  if (
    combined.includes("阶段") ||
    combined.includes("选品牌") ||
    combined.includes("stage")
  ) {
    return "stage";
  }
  return "scenario";
}

function normalizeApiPlanResponse(
  raw: OptimizationPlan & Partial<PlanResponse>,
  runId: string
): PlanResponse {
  const gaps: PlanGap[] = (raw.gaps ?? []).map((item) => {
    const gap = item as Partial<PlanGap> & OptimizationPlan["gaps"][number];
    return {
      ...gap,
      category: gap.category ?? inferGapCategory(gap.title, gap.evidence),
      affected_count:
        typeof gap.affected_count === "number"
          ? gap.affected_count
          : Math.max(gap.question_ids.length, 1),
    };
  });

  const onsite: PlanOnsiteItem[] = (raw.onsite ?? []).map((rawItem) => {
    const item = rawItem as Partial<PlanOnsiteItem> &
      OptimizationPlan["onsite"][number] & { effort?: string };
    return {
      ...item,
      effort: EFFORT_MAP[item.effort ?? ""] ?? "medium",
      answers_questions: Array.isArray(item.answers_questions)
        ? item.answers_questions
        : [],
      audit_finding: item.audit_finding,
    };
  });

  const offsite: PlanOffsiteItem[] = (raw.offsite ?? []).map((rawItem) => {
    const item = rawItem as Partial<PlanOffsiteItem> &
      OptimizationPlan["offsite"][number];
    return {
      ...item,
      effort: EFFORT_MAP[item.effort ?? ""] ?? "medium",
      citation_share:
        typeof item.citation_share === "number" ? item.citation_share : 0,
      target_questions: Array.isArray(item.target_questions)
        ? item.target_questions
        : [],
    };
  });

  const corrections: PlanCorrectionItem[] = (raw.corrections ?? []).map(
    (rawItem) => {
      const item = rawItem as Partial<PlanCorrectionItem> &
        OptimizationPlan["corrections"][number];
      const stated = Array.isArray(item.stated)
        ? item.stated.map((s) => String(s).trim()).filter(Boolean)
        : [];
      const wrongValue =
        stated.length > 0 ? stated.join(" / ") : (item.wrong_value ?? "—");
      return {
        ...item,
        stated,
        wrong_value: wrongValue,
        reason: item.reason ?? item.wrong_in.join(", "),
        effort: EFFORT_MAP[item.effort ?? ""] ?? "low",
        where_to_publish: item.where_to_publish ?? raw.site_url ?? "",
        question_ids: Array.isArray(item.question_ids)
          ? item.question_ids
          : [],
      };
    }
  );

  return {
    id: raw.id ?? runId,
    project_id: raw.project_id ?? "",
    run_id: raw.run_id ?? runId,
    brand_name: raw.brand_name ?? "",
    site_url: raw.site_url ?? "",
    industry: raw.industry ?? "",
    generated_at: raw.generated_at ?? new Date().toISOString(),
    is_sample: raw.is_sample ?? false,
    headline: raw.headline ?? "",
    summary_basis: raw.summary_basis ?? {
      questions: 0,
      platforms: 0,
      samples: 0,
      answers: 0,
      score: 0,
    },
    gaps,
    onsite,
    offsite,
    corrections,
    questions: raw.questions ?? {},
    targets: raw.targets ?? {
      mention_rate: 0,
      citation_rate: null,
      sov: 0,
    },
    targets_note: raw.targets_note ?? "",
    retest_after_days: raw.retest_after_days ?? 30,
    question_refs: raw.question_refs ?? {},
  };
}

export async function fetchPlan({
  runId = "run_qingquan_base_01",
  locale = "zh",
}: {
  runId?: string;
  locale?: Locale;
}): Promise<PlanResponse> {
  if (!IS_API_MODE) {
    return getMockPlan(locale);
  }
  const { data } = await requestApiJson<OptimizationPlan & Partial<PlanResponse>>(
    `/api/runs/${encodeURIComponent(runId)}/plan`,
    { method: "POST" }
  );
  return normalizeApiPlanResponse(data, runId);
}

export async function fetchCompare({
  projectId,
  beforeRunId,
  afterRunId,
  locale = "zh",
}: {
  projectId?: string;
  beforeRunId?: string;
  afterRunId?: string;
  locale?: Locale;
}): Promise<CompareResponse | null> {
  if (!IS_API_MODE) {
    return getMockCompare(locale);
  }
  if (!projectId || !beforeRunId || !afterRunId || beforeRunId === afterRunId) {
    return null;
  }
  const qs = new URLSearchParams({
    before: beforeRunId,
    after: afterRunId,
  });
  const { data } = await requestApiJson<CompareResponse>(
    `/api/projects/${encodeURIComponent(projectId)}/compare?${qs.toString()}`
  );
  return data;
}

export async function submitBooking(
  input: BookingInquiryInput
): Promise<BookingInquiryResult> {
  if (!IS_API_MODE) {
    return {
      mode: "mock",
      received: false,
      inquiry_id: "",
      submitted_at: new Date().toISOString(),
      tier: input.tier,
      brand_name: input.brand_name,
    };
  }
  const pkg = input.tier === "diagnostic" ? "diagnosis" : input.tier;
  const { data, status } = await requestApiJson<{
    id: string;
    status: string;
    created_at: string;
  }>("/api/bookings", {
    method: "POST",
    body: JSON.stringify({
      project_id: input.project_id ?? "",
      run_id: input.run_id ?? "",
      package: pkg,
      contact_name: input.contact_name,
      contact: input.contact_info,
      gap_titles: input.focus_gap_titles
        .slice(0, 10)
        .map((title) => title.slice(0, 120)),
      note: input.notes ? input.notes.slice(0, 1000) : null,
    }),
  });
  if (status !== 201 || data.status !== "received" || !data.id) {
    throw new Error("Unexpected booking response status");
  }
  return {
    mode: "api",
    received: true,
    inquiry_id: data.id,
    submitted_at: data.created_at,
    tier: input.tier,
    brand_name: input.brand_name,
  };
}

export const planDataSource = {
  isMock: !IS_API_MODE,
  getMockPlan,
  getMockCompare,
  fetchPlan,
  fetchCompare,
  submitBooking,
};

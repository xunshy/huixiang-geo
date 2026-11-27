# 任务分工卡

> 用法：任务状态以 Swarm 任务板为准（`.\swarm.cmd status` 或看板 http://127.0.0.1:7788）。Agent 用 `.\swarm.cmd claim <ID>` 认领，流程见 `docs/swarm.md`。
> 依赖关系：标 ⛓ 的任务必须等依赖完成；其余任务可以并行。

## 并行总览
```
第 1 波（并行）  C1 后端骨架     A1 前端骨架+静态页面    L1 提示词模板
第 2 波（并行）  C2 平台适配器   C3 品牌理解+问题生成    A2 检测流程页面(mock)
第 3 波          C4 检测执行+解析打分 ⛓C2,C3     A3 报告页(mock)
第 4 波          C5 指标+报告+PDF ⛓C4           A4 方案页+复测对比(mock)
第 5 波          C6 优化方案生成 ⛓C5            A5 联调真实接口+E2E ⛓C5,A2-A4
收尾             L2 代码评审 + 真实品牌验收（B1/B2）
```
C = Codex（后端）　A = Antigravity（前端/编排）　L = Claude Code（设计/评审）

---

## Codex · 后端

### C1 后端骨架
- 在 `backend/` 建 FastAPI 项目：`pyproject.toml`、`app/main.py`、SQLAlchemy + SQLite、Alembic 迁移
- 按 `docs/PRD.md` 第 6 节建模：Project、Question、Run、Answer、AnswerAnalysis、Report、Plan
- `.env.example` 列出全部平台 Key 变量名；`/api/health` 接口
- **验收**：`pytest` 通过；`uvicorn app.main:app` 启动后 `/docs` 能看到接口文档

### C2 AI 平台适配器
- `app/providers/base.py`：`async ask(question: str) -> ProviderAnswer(text, citations[], raw, latency_ms)`
- 首批实现：`chatgpt`（Responses API + web search 工具）、`perplexity`（返回 citations）、`deepseek`；外加 `MockProvider`
- 统一实现超时、3 次指数退避重试、并发限流（每个平台可单独配置）
- **验收**：Mock 单测通过；设置 `GEO_LIVE=1` 且配置好 Key 时，每个平台能对同一问题返回带原文的结果

### C3 品牌理解 + 问题生成
- 抓取官网首页和 ≤10 个关键页（遵守 robots.txt），用 LLM 生成品牌画像（结构见接口约定第 1 节）
- 问题生成使用 `app/prompts/question_gen.md`（L1 产出），按 用户画像 × 痛点 × 决策阶段 组合，非品牌词问题占比 ≥80%，并去重
- **验收**：对 3 个不同行业的官网生成问题集，人工抽查时没有"老板/员工视角"的问题

### C4 检测执行 + 解析打分 ⛓C2 C3
- `POST /runs` 进入任务队列（MVP 用 asyncio），按 问题 × 平台 × 采样次数 执行；单个平台失败不影响其他平台
- 解析：先用别名和域名做规则匹配，再用 LLM 结构化输出（提及、排名、竞品、情感、准确度），两者冲突时以规则为准并标记
- **验收**：Mock 跑 24×3×3 全流程通过；原始回答全部入库

### C5 指标 + 报告 + PDF ⛓C4
- 按 PRD 3.3 计算全部指标、平台 × 阶段矩阵、引用来源 Top N、GEO 综合分（权重写进配置文件）
- `report.pdf`：服务端渲染，样式遵循 `docs/ui-design.md`
- **验收**：指标计算有单测（用固定 fixture 断言数值）

### C6 优化方案生成 ⛓C5
- 差距分析：竞品被提及而品牌未被提及的问题，按影响题数排序
- 站内检测：robots.txt 对 AI 爬虫的放行情况、Schema、llms.txt、页面结构；站外建议依据引用来源分布；纠错依据准确度检测
- 复测对比接口
- **验收**：每条建议都带 `reason`，并能追溯到具体问题或数据

---

## Antigravity · 前端与编排

### A1 前端骨架 + 静态页面
- `frontend/` 用 Next.js（App Router）+ Tailwind；把 `docs/ui-design.md` 的色彩、字体写成 Tailwind 主题
- 把 `design/prototype.html` 拆成组件：Header、Hero（AI 回答批注动画）、ServicePlans
- 国际化：默认中文，顶栏下拉菜单可切换英文（next-intl 或同类方案），文案放进 `messages/zh.json`、`messages/en.json`
- **验收**：首页与原型视觉一致；中英文切换后所有文案都已翻译；Lighthouse 无障碍评分 ≥90；375px 宽度下无横向滚动

### A2 检测流程页（mock）
- 新建项目表单 → 品牌画像确认/编辑 → 问题集编辑（按阶段分组，支持增删改）→ 选择平台并预估调用次数 → 发起检测并显示进度
- 数据来自 `frontend/mocks/`，结构严格按 `docs/api-contract.md`

### A3 报告页（mock）
- 指标行、平台 × 阶段热力矩阵、引用来源条形图、逐条回答（品牌提及标黄、引用加下划线）、筛选（平台/阶段/是否提及）
- 示例数据要标注"示例数据"

### A4 方案页 + 复测对比（mock）
- 差距清单、站内/站外/纠错三栏、复测前后对比、服务套餐

### A5 联调 + E2E ⛓C5 A2–A4
- 用环境变量把 mock 切换到真实后端；编写 Playwright 用例：创建项目 → 生成问题 → 检测（MockProvider）→ 查看报告 → 生成方案
- 用浏览器 Agent 截图验收每个页面，与原型对照
- **验收**：E2E 全部通过；截图放在 `e2e/screenshots/`

---

## Claude Code · 设计与评审

### L1 提示词模板
- `backend/app/prompts/`：`brand_profile.md`、`question_gen.md`（用户视角、阶段定义、反例清单）、`answer_analysis.md`（JSON Schema 输出）、`plan_gen.md`

### L2 评审与验收
- 评审每个任务分支（正确性、接口一致性、密钥安全）
- 选一个真实品牌跑 B1，再根据结果跑 B2，把数据填回 `docs/PRD.md` 第 8 节的简历描述

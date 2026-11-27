# AGENTS.md — 回响 GEO 多 Agent 协作约定

本文件供所有编码 Agent（Codex、Antigravity、Claude Code）读取。开始任何任务前先读：
1. `docs/PRD.md` — 需求（做什么、为什么）
2. `docs/tasks.md` — 任务分工与验收标准（你负责哪张任务卡）
3. `docs/api-contract.md` — 前后端接口约定（唯一事实来源，改动需同步更新）
4. `docs/ui-design.md` + `design/prototype.html` — 前端视觉规范

## Swarm 协议（必须遵守，详见 `docs/swarm.md`）
每个会话都要在共享看板上登记，让所有人看到谁在跑什么：
1. **开工**：`.\swarm.cmd next --agent <你>` 查看可认领任务，然后 `.\swarm.cmd claim <任务ID> --agent <你> --tool "<工具名>"`
2. **过程中**：每完成一个小步骤（至少每 10 分钟）运行 `.\swarm.cmd beat --agent <你> --note "<做了什么>" --progress <0-100>`，并阅读输出中的未读消息
3. **收工**：自测通过后运行 `.\swarm.cmd done --agent <你> --note "<测试结果>"`；做不下去就 `release` 并写明原因
4. 只修改 `claim` 时打印出的可写目录

`<你>` 取值：Codex 填 `codex`，Antigravity 填 `antigravity`，Claude Code 填 `claude`。

## 分工
| Agent | 角色 | 负责目录 |
|---|---|---|
| **Codex** | 后端执行：API、数据模型、AI 平台适配器、解析打分、报告生成 | `backend/` |
| **Antigravity** | 编排与前端：按原型实现 Next.js 前端、端到端联调、浏览器验收 | `frontend/`、`e2e/` |
| **Claude Code** | 设计与评审：UI 规范、提示词模板、代码评审、需求变更 | `docs/`、`design/`、`backend/app/prompts/` |

**写入边界**：只修改自己负责的目录。需要改别人的目录或 `docs/api-contract.md` 时，先在 `docs/changes.md` 里追加一条变更请求（谁、改什么、为什么）。

## 目录结构
```
backend/            FastAPI 服务（Python 3.12）
  app/
    api/            路由
    models/         SQLAlchemy 模型
    providers/      每个 AI 平台一个适配器
    pipeline/       品牌理解 → 问题生成 → 检测 → 解析 → 指标 → 方案
    prompts/        LLM 提示词模板（.md / .jinja）
  tests/
frontend/           Next.js + Tailwind
e2e/                Playwright 端到端测试
docs/               需求、任务、接口、设计
design/             原型
```

## 通用规则
- **密钥**：所有 API Key 只从环境变量读取，变量名见 `backend/.env.example`；禁止把密钥写进代码、日志或提交记录
- **真实数据**：检测结果必须来自真实 API 调用并保存原始回答；禁止生成模拟数据冒充检测结果（测试用 fixture 放在 `tests/fixtures/` 并标明）
- **成本**：开发和测试默认用 `MockProvider`；调用真实平台需显式设置 `GEO_LIVE=1`
- **测试**：后端 `pytest` 必须通过；前端 `npm run lint && npm run build` 必须通过
- **提交**：一张任务卡一个分支 `task/<编号>-<简述>`，提交信息写明任务编号
- **文案**：界面一律使用默认中文，可以点击下拉切换英文，风格遵循 `docs/ui-design.md` 第 6 节

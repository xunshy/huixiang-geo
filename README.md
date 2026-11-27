# 回响 GEO

品牌 AI 可见度检测与定制优化平台：站在真实用户的角度向 ChatGPT、DeepSeek、豆包、Kimi 等 AI 平台提问，统计品牌被**提及**和被**引用**的情况，再生成每条都有数据依据的优化方案。

- 后端：Python 3.12 · FastAPI · SQLAlchemy · SQLite（`backend/`）
- 前端：Next.js · Tailwind · next-intl，中英双语（`frontend/`）
- 端到端测试：Playwright（`e2e/`）
- 需求、接口、设计等文档：`docs/`

---

## 1. 环境要求

| 工具 | 版本 | 用途 |
|---|---|---|
| [uv](https://docs.astral.sh/uv/) | ≥ 0.4 | 管理后端 Python 依赖（会自动下载 Python 3.12） |
| Node.js | ≥ 20 | 前端与端到端测试 |
| PowerShell | 7+ | 运行 `backend/scripts/dev.ps1` |
| Google Chrome | 任意新版 | 仅端到端测试需要 |

## 2. 首次安装

```powershell
cd H:\geo\backend
uv sync --extra test

cd H:\geo\frontend
npm install
```

## 3. 配置环境变量

两个配置文件都已从模板生成，**不会被提交到 git**：

| 文件 | 作用 |
|---|---|
| `backend/.env` | 运行模式和各 AI 平台 API Key，模板见 `backend/.env.example` |
| `frontend/.env.local` | 前端连接的后端地址 `NEXT_PUBLIC_API_BASE` |

**不填任何 Key 也能运行**：默认 `GEO_LIVE=0`，检测时使用模拟回答，不调用真实平台、不产生费用。

要做真实品牌检测时，在 `backend/.env` 中：
1. 填入要检测的平台的 Key（只填用到的即可）；
2. 把 `GEO_LIVE=0` 改为 `GEO_LIVE=1`；
3. 重启后端。

| 变量 | 平台 |
|---|---|
| `OPENAI_API_KEY` | ChatGPT |
| `PERPLEXITY_API_KEY` | Perplexity |
| `DEEPSEEK_API_KEY` | DeepSeek |
| `GEMINI_API_KEY` | Gemini |
| `ANTHROPIC_API_KEY` | Claude |
| `ARK_API_KEY` | 豆包（火山引擎方舟） |
| `MOONSHOT_API_KEY` | Kimi |
| `DASHSCOPE_API_KEY` | 通义千问 |

> 费用参考：25 题 × 8 个平台 × 3 次采样约 600 次调用，界面在发起检测前会显示预估调用次数和费用。

## 4. 启动

需要两个终端。

**终端 1：后端（http://localhost:8000，接口文档 http://localhost:8000/docs）**
```powershell
pwsh H:\geo\backend\scripts\dev.ps1
```
脚本会自动加载 `backend/.env`、执行数据库迁移，然后启动服务。

**终端 2：前端（http://localhost:3000）**
```powershell
cd H:\geo\frontend
npm run dev
```

打开 http://localhost:3000 ：
- `/` 首页
- `/detect` 新建品牌检测（五步向导）
- `/report?run=<检测编号>` 可见度报告，可导出 PDF
- `/plan?run=<检测编号>` 定制优化方案与预约

### 想先看一份完整报告？写入演示数据
后端启动后，另开一个终端：
```powershell
cd H:\geo\backend
uv run --env-file .env python scripts/seed_demo.py
```
脚本会打印 `run_id`，打开 `http://localhost:3000/report?run=<run_id>` 即可。演示数据是虚构品牌"清泉净水器"的测试数据。

## 5. 测试

```powershell
# 后端单元测试
cd H:\geo\backend
uv run pytest

# 前端检查
cd H:\geo\frontend
npm run lint
npm run build

# 端到端测试：自动启动临时数据库、后端（8050）和前端（3050），无需手动起服务
cd H:\geo\e2e
npm install
npm test
```

## 6. 多 Agent 协作（可选）

本项目由 Codex、Antigravity、Claude Code 通过 Swarm 任务板协作开发，约定见 `AGENTS.md` 和 `docs/swarm.md`：
```powershell
cd H:\geo
.\swarm.cmd status      # 终端查看任务与运行中的会话
.\swarm.cmd serve       # 实时看板 http://127.0.0.1:7788
```

## 7. 常见问题

| 现象 | 处理 |
|---|---|
| 前端页面显示"示例数据" | `frontend/.env.local` 没配 `NEXT_PUBLIC_API_BASE`，或改完后没重启 `npm run dev` |
| 前端请求后端报跨域错误 | 后端只允许 `localhost:3000–3099` 和 `3100`，前端请用这些端口 |
| 启动前端提示已有 dev 服务器在运行 | Next.js 不允许同一项目同时跑两个 `next dev`，先关掉另一个 |
| 检测报 `live requests require GEO_LIVE=1` | 想调用真实平台需在 `backend/.env` 设 `GEO_LIVE=1` 并重启后端 |
| 检测报 `missing XXX_API_KEY` | 对应平台的 Key 没填；或在检测页取消勾选该平台 |
| Kimi、通义千问、DeepSeek 的引用率显示"不支持" | 这些平台的接口不返回结构化引用来源，属于正常情况 |

## 8. 文档索引
- `docs/PRD.md` 需求与指标定义（第 8 节为简历描述）
- `docs/api-contract.md` 前后端接口约定
- `docs/ui-design.md` 视觉规范，`design/prototype.html` 原型
- `docs/acceptance.md` 验收报告
- `docs/changes.md` 变更与待办

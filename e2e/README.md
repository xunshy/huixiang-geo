# 回响 GEO 端到端测试（E2E）

本目录使用 Playwright 测试前后端完整链路，**无需提前手动启动后端、前端或设置环境变量**，在干净环境中执行一条命令即可全部运行完毕。

## 前置依赖

- Node.js ≥ 20（已执行 `frontend/` 依赖安装：`npm --prefix frontend install`）
- Python 3.12+ 与 `uv`（后端目录已具备 `backend/` 锁文件环境）
- 本机已安装 Google Chrome（配置使用 `channel: "chrome"`，无需额外下载 Playwright Chromium）

## 首次安装

```powershell
cd H:\geo\e2e
$env:PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD = "1"
npm install
```

## 一键运行

```powershell
cd H:\geo\e2e
npm test
```

## 隔离与复现机制

运行 `npm test` 时，[playwright.config.ts](./playwright.config.ts) 会自动编排整套隔离环境：

1. **独立后端（端口 `8050`）**：[scripts/start-backend.mjs](./scripts/start-backend.mjs)
   - 每次启动都会清理并重建临时 SQLite 数据库 `e2e/.tmp/e2e.db`；
   - 执行 `uv sync --locked --extra test` 与 `alembic upgrade head`；
   - 显式固定 `GEO_LIVE=0` 与 `GEO_MOCK_FIXTURE=demo_qingquan_05_brand_check.json`（不消耗任何真实 AI API 额度）；
   - 自动运行 `python -m scripts.seed_demo`，把生成的 `project_id` 与 `run_id` 写入 `e2e/.tmp/seed.json`，并在 `127.0.0.1:8050` 启动 Uvicorn。
2. **独立前端（端口 `3050`）**：[scripts/start-frontend.mjs](./scripts/start-frontend.mjs)
   - 显式设置 `NEXT_PUBLIC_API_BASE=http://localhost:8050`；
   - 执行 `next build` 后在 `http://localhost:3050` 启动 `next start`（避开常规开发端口 `3000`/`8000` 及 `next dev` 文件锁冲突）。
3. **自动读取 Seed 上下文**：[global-setup.ts](./global-setup.ts) 从 `e2e/.tmp/seed.json` 读取 `run_id` 和 `project_id` 注入测试进程。
4. **测试覆盖范围**：
   - `tests/demo-report-plan.spec.ts`：演示 `/report?run=` 渲染与筛选、中英文切换、真实 PDF 下载（`200` + `%PDF-`）、`/plan?run=` 生成、`POST /api/bookings`（校验 HTTP `201` 与“已收到”回执），以及不存在检测 ID 的错误态引导。
   - `tests/detect-flow.spec.ts`：基于 `GEO_MOCK_FIXTURE=demo_qingquan_05_brand_check.json` 跑通 `/detect` 完整 5 步流并自动跳转到 `/report?run=`。
5. **截图产物**：运行后中英文全页截图保存于 `e2e/screenshots/A5-*.png`。

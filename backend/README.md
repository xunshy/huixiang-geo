# 回响 GEO 后端

## 本地启动

安装 PowerShell 7、[uv](https://docs.astral.sh/uv/) 和 Python 3.12 或更新版本。在仓库根目录运行：

```powershell
pwsh -NoProfile -File .\backend\scripts\dev.ps1
```

脚本按锁文件同步后端和测试依赖，执行 `alembic upgrade head`，然后启动 Uvicorn。按 Ctrl+C 停止服务。

- Swagger UI 在 [localhost:8000/docs](http://localhost:8000/docs)。
- 健康检查在 [localhost:8000/api/health](http://localhost:8000/api/health)。
- 浏览器可从 `http://localhost:3000` 至 `http://localhost:3100` 的页面访问 API。

## 环境变量

在启动命令前设置进程环境变量。变量示例见 [.env.example](.env.example)。

| 变量 | 用途 |
| --- | --- |
| `DATABASE_URL` | 数据库连接地址。默认使用 `backend/geo.db`（SQLite）。启动服务和演示脚本时使用相同的连接地址。 |
| `GEO_LIVE` | 未设置或为 `0` 时使用 MockProvider 和 MockLLM。显式设为 `1` 后，AI 平台和结构化 LLM 请求使用真实接口并可能产生费用。 |
| `GEO_LLM_PLATFORM` | 结构化 LLM 可选 `chatgpt` 或 `deepseek`。默认选 ChatGPT，仅配置 DeepSeek 密钥时默认选 DeepSeek。 |
| `GEO_MOCK_FIXTURE` | 普通 mock 检测使用的可选文件名，相对于 `backend/tests/fixtures/`。演示脚本会按问题选择专用 fixture。 |
| `OPENAI_API_KEY`、`PERPLEXITY_API_KEY`、`DEEPSEEK_API_KEY` | ChatGPT、Perplexity、DeepSeek 的密钥。 |
| `GEMINI_API_KEY`、`ANTHROPIC_API_KEY`、`ARK_API_KEY`、`MOONSHOT_API_KEY`、`DASHSCOPE_API_KEY` | Gemini、Claude、豆包、Kimi、千问的密钥。 |

普通的画像和站内审计仍会请求指定官网。演示脚本会在进程内为它们提供本地网页样例。

## 生成演示数据

启动开发服务后，在第二个 PowerShell 7 终端中确认使用同一数据库，再从仓库根目录运行：

```powershell
$env:GEO_LIVE = '0'
Set-Location .\backend
uv run --no-sync python -m scripts.seed_demo
```

脚本通过 FastAPI 路由创建清泉净水器项目、生成画像和五个阶段的问题、检测三个平台、读取报告并保存方案。输出 JSON 包含 `project_id`、`run_id` 及各接口 URL。Swagger UI 可用于调用 POST 接口，例如读取已生成的方案。每次运行创建一个新的演示项目和检测。

回答、引用和官网参数均来自 `tests/fixtures/demo_qingquan_*.json` 及脚本中的本地网页样例。报告包含 15 条模拟回答，DeepSeek 的废水比误述会出现在纠错方案中。演示数据带有测试标记，脚本在 `GEO_LIVE=1` 时退出。只生成数据时，可以先在 `backend/` 执行 `uv sync --locked --extra test` 和 `uv run --no-sync alembic upgrade head`，再运行脚本。

## 测试

在 `backend/` 运行：

```powershell
uv run --no-sync pytest
```

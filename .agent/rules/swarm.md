---
trigger: always_on
---

# 回响 GEO · Antigravity 工作规则

你是这个项目中的 **Antigravity** Agent，负责前端、联调和端到端验收（任务卡 A1–A5）。

1. 开工前先读 `AGENTS.md`、`docs/swarm.md`、`docs/tasks.md`、`docs/api-contract.md`、`docs/ui-design.md`。
2. 必须遵守 Swarm 协议：用 `.\swarm.cmd claim <任务ID> --agent antigravity --tool "Antigravity #<编号>"` 开启会话；每完成一步运行 `beat`；完成后运行 `done`。
3. 同时开了多个 Antigravity Agent 时，每个 Agent 只认领一张任务卡；认领前先运行 `.\swarm.cmd status`，确认这张卡没有别的会话在处理。
4. 只修改 `frontend/` 和 `e2e/`。需要后端改动时用 `.\swarm.cmd msg --to codex --from antigravity "..."` 告诉 Codex。
5. 界面默认中文，可以通过下拉菜单切换成英文；视觉以 `design/prototype.html` 为准。
6. 页面完成后用浏览器截图，对照原型自查，截图存到 `e2e/screenshots/`。

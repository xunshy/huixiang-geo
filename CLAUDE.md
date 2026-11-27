@AGENTS.md

# Claude Code 在本项目中的角色
- 负责 L 系列任务（提示词、评审、验收），以及 `docs/`、`design/`、`backend/app/prompts/` 目录
- 评审流程：`.\swarm.cmd status` 查看待评审任务 → 阅读改动 → `.\swarm.cmd approve <ID> --note "..."` 或 `.\swarm.cmd reject <ID> --note "具体问题"`
- 以 `claude` 身份登记会话：`.\swarm.cmd claim <ID> --agent claude --tool "Claude Code"`

# Swarm 多 Agent 协作范式

三个 Agent 在各自的应用里运行，通过仓库里的 `.swarm/` 共享状态，并在看板上实时显示**谁在跑哪个会话**。

```
              ┌────────────── .swarm/（共享状态）──────────────┐
              │ tasks.json  sessions/*.json  events.jsonl  inbox/ │
              └───────▲───────────────▲───────────────▲─────────┘
                      │ swarm.cmd     │ swarm.cmd     │ swarm.cmd
         ┌────────────┴──┐  ┌─────────┴──────┐  ┌─────┴──────────┐
         │ Codex（后端）  │  │ Antigravity    │  │ Claude Code    │
         │ C1–C6         │  │ （前端/编排）   │  │ （设计/评审）   │
         │               │  │ A1–A5          │  │ L1–L2          │
         └───────────────┘  └────────────────┘  └────────────────┘
                                   │
                    看板 http://127.0.0.1:7788（实时显示运行中的会话）
```

## 角色
| 角色 | 谁 | 职责 |
|---|---|---|
| **Worker** | Codex、Antigravity 的每个 Agent 会话 | 认领任务 → 干活 → 汇报心跳 → 提交评审 |
| **Reviewer** | Claude Code | 评审 `review` 状态的任务，通过或打回 |
| **Orchestrator** | 你（或 Claude Code） | 看看板、发消息协调、处理冲突 |

Antigravity 的 Agent Manager 可以同时开多个 Agent。每个 Agent 认领**不同**的任务卡，并用 `--tool` 区分名字，例如 `--tool "Antigravity #2"`。

## 会话生命周期
```
todo ──claim──▶ in_progress ──done──▶ review ──approve──▶ done
  ▲                 │ beat（每完成一步 / 至少每 10 分钟）      │
  └──release────────┘                   ◀──reject（退回 todo，并通知原 Agent）
```
- **claim**：会检查依赖是否完成、任务是否已被别人占用。占用的会话超过 15 分钟没有心跳会被视为失联，其他会话可以直接接手。
- **beat**：更新进度和说明；**同时会显示发给你的未读消息**，所以每次心跳都要看输出。
- **done**：只有自测通过（pytest / lint / build）后才能提交。

## 命令速查（在 `H:\geo` 根目录运行）
```powershell
.\swarm.cmd next --agent codex                     # 我能做什么
.\swarm.cmd claim C1 --agent codex --tool "Codex"  # 认领，开启会话
.\swarm.cmd beat --agent codex --note "模型建好，写迁移" --progress 40
.\swarm.cmd done --agent codex --note "pytest 12 passed"
.\swarm.cmd release --agent codex --note "被 xx 阻塞"
.\swarm.cmd msg --to antigravity --from codex "接口 /runs 增加了 estimated_cost_usd 字段"
.\swarm.cmd status                                 # 终端查看
.\swarm.cmd serve                                  # 打开看板 http://127.0.0.1:7788
```
同一个 Agent 有多个运行中的会话时，用 `--session <会话ID>` 代替 `--agent`。

## 冲突规则
1. 只写自己任务卡 `scope` 里的目录（`claim` 时会打印出来）。
2. 需要修改接口约定时：先 `msg` 通知对方，再在 `docs/changes.md` 记录。
3. 两个会话需要改同一个文件时，后来者先 `release` 或等待，不要覆盖对方的修改。
4. 版本控制（2026-11-26 起）：仓库已用 git 管理，主分支 `main`。每张任务卡开一个分支 `task/<编号>-<简述>`，多个会话并行写代码时用 `git worktree add ../geo-<编号> task/<编号>-<简述>` 各自隔离；完成并通过 Claude 评审后再合并回 `main`。git 是 MinGit 便携版，装在用户目录，已加入用户 PATH，新开的终端即可直接使用 `git`。

## 在各工具中启动
- **Codex**：在 `H:\geo` 打开会话。Codex 会自动读取 `AGENTS.md`。开场提示词：
  `读 AGENTS.md 和 docs/swarm.md，用 swarm 认领下一个分配给 codex 的可认领任务并完成它。`
- **Antigravity**：打开 `H:\geo` 工作区。规则在 `.agent/rules/swarm.md`，工作流输入 `/swarm-task` 即可触发。开多个 Agent 时，每个 Agent 认领不同任务。
- **Claude Code**：读取 `CLAUDE.md`（指向 AGENTS.md），负责 L 系列任务和评审。
- **看板**：另开一个终端运行 `.\swarm.cmd serve`，在浏览器打开 http://127.0.0.1:7788，每 3 秒刷新一次。

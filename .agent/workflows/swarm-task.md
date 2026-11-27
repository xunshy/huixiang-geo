---
description: 从 Swarm 任务板认领并完成下一张 Antigravity 任务卡
---

1. 运行 `.\swarm.cmd status`，查看哪些会话正在运行。
2. 运行 `.\swarm.cmd next --agent antigravity`，选一张标记为"可认领"且没有其他会话处理的任务卡。
3. 运行 `.\swarm.cmd claim <任务ID> --agent antigravity --tool "Antigravity #<编号>"`，记下输出的会话 ID 和可写目录。
4. 读 `docs/tasks.md` 中这张卡的要求和验收标准，制定实施计划。
5. 开始实现。每完成一个步骤运行 `.\swarm.cmd beat --session <会话ID> --note "<进展>" --progress <百分比>`，并处理输出里的未读消息。
6. 运行 `npm run lint` 和 `npm run build`，再用浏览器截图验收。
7. 全部通过后运行 `.\swarm.cmd done --session <会话ID> --note "<验收结果>"`。

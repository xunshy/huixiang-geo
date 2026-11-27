#!/usr/bin/env python3
"""回响 GEO · Swarm 协作工具（仅用标准库）

所有 Agent（Codex / Antigravity / Claude Code）通过这个命令行工具共享同一份状态：
  任务板     .swarm/tasks.json
  会话       .swarm/sessions/<会话ID>.json
  事件日志   .swarm/events.jsonl
  信箱       .swarm/inbox/<agent>.jsonl

常用命令（在仓库根目录运行 .\\swarm.cmd <命令>）：
  init                               初始化任务板
  next     --agent codex             列出该 Agent 当前可以认领的任务
  claim    C1 --agent codex          认领任务，开启会话，输出会话 ID
  beat     --agent codex --note ..   心跳并汇报进度（同时读取信箱）
  done     --agent codex --note ..   完成任务，提交评审
  release  --agent codex --note ..   放弃任务，退回待办
  approve  C1                        评审通过（Claude Code）
  reject   C1 --note ..              评审打回
  msg      --to codex --from claude "内容"   给某个 Agent 发消息
  status                             在终端查看运行中的会话与任务板
  serve    --port 7788               启动实时看板 http://127.0.0.1:7788
"""
from __future__ import annotations

import argparse
import json
import os
import secrets
import sys
import time
from contextlib import contextmanager
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")
    sys.stderr.reconfigure(encoding="utf-8")

TOOL_DIR = Path(__file__).resolve().parent
ROOT = Path(os.environ.get("SWARM_ROOT") or TOOL_DIR.parent.parent)
STATE = ROOT / ".swarm"
SESSIONS = STATE / "sessions"
INBOX = STATE / "inbox"
TASKS = STATE / "tasks.json"
EVENTS = STATE / "events.jsonl"
LOCK = STATE / ".lock"

AGENTS = {"codex": "Codex", "antigravity": "Antigravity", "claude": "Claude Code"}
STALE_SECONDS = 15 * 60  # 超过 15 分钟没有心跳视为失联

STATUS_ZH = {"todo": "待办", "in_progress": "进行中", "review": "待评审", "done": "完成"}

SEED_TASKS = [
    # id, title, owner, deps, scope
    ("C1", "后端骨架", "codex", [], ["backend/"]),
    ("C2", "AI 平台适配器", "codex", ["C1"], ["backend/app/providers/"]),
    ("C3", "品牌理解 + 问题生成", "codex", ["C1", "L1"], ["backend/app/pipeline/"]),
    ("C4", "检测执行 + 解析打分", "codex", ["C2", "C3"], ["backend/app/pipeline/", "backend/app/api/"]),
    ("C5", "指标 + 报告 + PDF", "codex", ["C4"], ["backend/app/pipeline/", "backend/app/api/"]),
    ("C6", "优化方案生成", "codex", ["C5"], ["backend/app/pipeline/", "backend/app/api/"]),
    ("A1", "前端骨架 + 静态页面 + 中英切换", "antigravity", [], ["frontend/"]),
    ("A2", "检测流程页（mock）", "antigravity", ["A1"], ["frontend/"]),
    ("A3", "报告页（mock）", "antigravity", ["A1"], ["frontend/"]),
    ("A4", "方案页 + 复测对比（mock）", "antigravity", ["A1"], ["frontend/"]),
    ("A5", "联调 + E2E", "antigravity", ["C5", "A2", "A3", "A4"], ["frontend/", "e2e/"]),
    ("L1", "提示词模板", "claude", [], ["backend/app/prompts/"]),
    ("L2", "评审 + 真实品牌验收", "claude", ["C6", "A5"], ["docs/"]),
]


# ---------- 基础工具 ----------
def now() -> float:
    return time.time()


def iso(ts: float | None) -> str | None:
    return datetime.fromtimestamp(ts, timezone.utc).astimezone().isoformat(timespec="seconds") if ts else None


def ago(ts: float | None) -> str:
    if not ts:
        return "-"
    s = int(now() - ts)
    if s < 60:
        return f"{s} 秒前"
    if s < 3600:
        return f"{s // 60} 分钟前"
    return f"{s // 3600} 小时前"


def die(msg: str, code: int = 1):
    print(f"✗ {msg}", file=sys.stderr)
    sys.exit(code)


def read_json(p: Path, default):
    try:
        return json.loads(p.read_text(encoding="utf-8"))
    except (FileNotFoundError, json.JSONDecodeError):
        return default


def write_json(p: Path, data):
    p.parent.mkdir(parents=True, exist_ok=True)
    tmp = p.with_suffix(p.suffix + f".{os.getpid()}.tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
    os.replace(tmp, p)


def append_jsonl(p: Path, rec: dict):
    p.parent.mkdir(parents=True, exist_ok=True)
    with p.open("a", encoding="utf-8") as f:
        f.write(json.dumps(rec, ensure_ascii=False) + "\n")


def read_jsonl(p: Path) -> list[dict]:
    if not p.exists():
        return []
    out = []
    for line in p.read_text(encoding="utf-8").splitlines():
        try:
            out.append(json.loads(line))
        except json.JSONDecodeError:
            pass
    return out


@contextmanager
def locked(timeout: float = 10.0):
    """跨进程互斥锁：多个 Agent 同时认领任务时避免冲突。"""
    STATE.mkdir(parents=True, exist_ok=True)
    start = now()
    while True:
        try:
            fd = os.open(LOCK, os.O_CREAT | os.O_EXCL | os.O_WRONLY)
            os.write(fd, str(os.getpid()).encode())
            os.close(fd)
            break
        except FileExistsError:
            try:
                if now() - LOCK.stat().st_mtime > 30:  # 残留锁
                    LOCK.unlink(missing_ok=True)
                    continue
            except FileNotFoundError:
                continue
            if now() - start > timeout:
                die("状态被其他进程锁定，请稍后重试")
            time.sleep(0.1)
    try:
        yield
    finally:
        LOCK.unlink(missing_ok=True)


def event(kind: str, **kw):
    append_jsonl(EVENTS, {"ts": now(), "kind": kind, **kw})


def load_tasks() -> dict:
    data = read_json(TASKS, None)
    if data is None:
        die("任务板未初始化，请先运行 .\\swarm.cmd init")
    return data


def save_tasks(data: dict):
    data["updated_at"] = now()
    write_json(TASKS, data)


def all_sessions() -> list[dict]:
    if not SESSIONS.exists():
        return []
    return [s for p in SESSIONS.glob("*.json") if (s := read_json(p, None))]


def is_live(s: dict) -> bool:
    return s.get("state") == "running" and now() - s.get("last_beat", 0) < STALE_SECONDS


def session_view(s: dict) -> dict:
    v = dict(s)
    if s.get("state") == "running" and not is_live(s):
        v["state"] = "stale"
    v["agent_name"] = AGENTS.get(s["agent"], s["agent"])
    v["started_iso"], v["last_beat_iso"] = iso(s.get("started_at")), iso(s.get("last_beat"))
    v["last_beat_ago"] = ago(s.get("last_beat"))
    return v


def find_session(sid: str | None, agent: str | None) -> dict:
    if sid:
        s = read_json(SESSIONS / f"{sid}.json", None)
        if not s:
            die(f"找不到会话 {sid}")
        return s
    if not agent:
        die("请提供 --session 或 --agent")
    mine = [s for s in all_sessions() if s["agent"] == agent and s.get("state") == "running"]
    if not mine:
        die(f"{AGENTS.get(agent, agent)} 当前没有运行中的会话，请先 claim")
    if len(mine) > 1:
        die("该 Agent 有多个运行中的会话，请用 --session 指定：" + ", ".join(s["id"] for s in mine))
    return mine[0]


def save_session(s: dict):
    write_json(SESSIONS / f"{s['id']}.json", s)


def deps_ok(task: dict, tasks: dict) -> list[str]:
    return [d for d in task["deps"] if tasks["tasks"].get(d, {}).get("status") != "done"]


def read_inbox(agent: str, mark: bool = True) -> list[dict]:
    p = INBOX / f"{agent}.jsonl"
    msgs = read_jsonl(p)
    unread = [m for m in msgs if not m.get("read")]
    if mark and unread:
        for m in msgs:
            m["read"] = True
        p.write_text("".join(json.dumps(m, ensure_ascii=False) + "\n" for m in msgs), encoding="utf-8")
    return unread


def print_inbox(agent: str):
    for m in read_inbox(agent):
        print(f"📨 来自 {AGENTS.get(m['from'], m['from'])}（{ago(m['ts'])}）：{m['text']}")


# ---------- 命令 ----------
def cmd_init(a):
    with locked():
        if TASKS.exists() and not a.force:
            print("任务板已存在（如需重置请加 --force）")
            return
        tasks = {
            "project": "回响 GEO",
            "tasks": {
                tid: {"id": tid, "title": t, "owner": o, "deps": d, "scope": sc,
                      "status": "todo", "session": None, "note": ""}
                for tid, t, o, d, sc in SEED_TASKS
            },
        }
        for d in (SESSIONS, INBOX):
            d.mkdir(parents=True, exist_ok=True)
        save_tasks(tasks)
        event("init", text="任务板已初始化")
    print(f"✓ 已初始化 {len(SEED_TASKS)} 个任务 → {TASKS}")


def cmd_next(a):
    tasks = load_tasks()
    rows = []
    for t in tasks["tasks"].values():
        if a.agent and t["owner"] != a.agent:
            continue
        if t["status"] != "todo":
            continue
        missing = deps_ok(t, tasks)
        rows.append((t, missing))
    if not rows:
        print("没有待办任务")
        return
    for t, missing in rows:
        flag = "可认领" if not missing else "等待依赖 " + ",".join(missing)
        print(f"{t['id']:<4} {t['title']:<24} [{AGENTS[t['owner']]}] {flag}")


def cmd_claim(a):
    with locked():
        tasks = load_tasks()
        t = tasks["tasks"].get(a.task)
        if not t:
            die(f"任务 {a.task} 不存在")
        if t["owner"] != a.agent and not a.force:
            die(f"{a.task} 分配给 {AGENTS[t['owner']]}，如确需接手请加 --force")
        missing = deps_ok(t, tasks)
        if missing and not a.force:
            die(f"{a.task} 依赖未完成：{', '.join(missing)}")
        if t["status"] in ("in_progress", "review"):
            cur = read_json(SESSIONS / f"{t['session']}.json", {}) if t.get("session") else {}
            if cur and is_live(cur) and not a.force:
                die(f"{a.task} 正由会话 {cur['id']}（{AGENTS.get(cur['agent'])}）处理中")
            if t["status"] == "review" and not a.force:
                die(f"{a.task} 正在等待评审")
            if cur.get("state") == "running":
                cur["state"] = "abandoned"
                save_session(cur)
        if t["status"] == "done" and not a.force:
            die(f"{a.task} 已完成")
        sid = f"{a.agent[:2]}-{a.task}-{secrets.token_hex(2)}"
        s = {
            "id": sid, "agent": a.agent, "tool": a.tool or AGENTS[a.agent], "task": a.task,
            "title": t["title"], "scope": t["scope"], "state": "running",
            "started_at": now(), "last_beat": now(), "progress": 0,
            "note": a.note or "已认领，开始工作", "history": [], "pid": os.getppid(),
        }
        save_session(s)
        t.update(status="in_progress", session=sid, note=s["note"])
        save_tasks(tasks)
        event("claim", agent=a.agent, task=a.task, session=sid, text=f"认领 {a.task} {t['title']}")
    print(f"✓ 会话已开启：{sid}")
    print(f"  任务 {a.task} {t['title']}　可写目录：{', '.join(t['scope'])}")
    print(f"  之后用：.\\swarm.cmd beat --agent {a.agent} --note \"进展\" --progress 30")
    print_inbox(a.agent)


def cmd_beat(a):
    with locked():
        s = find_session(a.session, a.agent)
        if s["state"] != "running":
            die(f"会话 {s['id']} 已结束（{s['state']}）")
        s["last_beat"] = now()
        if a.note:
            s["note"] = a.note
            s["history"].append({"ts": now(), "note": a.note, "progress": a.progress})
            s["history"] = s["history"][-50:]
        if a.progress is not None:
            s["progress"] = max(0, min(100, a.progress))
        if a.files:
            s["files"] = sorted(set(s.get("files", [])) | set(a.files))
        save_session(s)
        tasks = load_tasks()
        if a.note and s["task"] in tasks["tasks"]:
            tasks["tasks"][s["task"]]["note"] = a.note
            save_tasks(tasks)
        if a.note:
            event("beat", agent=s["agent"], task=s["task"], session=s["id"], text=a.note)
    print(f"♥ {s['id']} {s['progress']}% {s['note']}")
    print_inbox(s["agent"])


def _finish(a, new_task_status: str, new_state: str, kind: str, default_note: str):
    with locked():
        s = find_session(a.session, a.agent)
        if s["state"] != "running":
            die(f"会话 {s['id']} 已结束（{s['state']}）")
        s.update(state=new_state, ended_at=now(), last_beat=now(), note=a.note or default_note)
        if new_state == "finished":
            s["progress"] = 100
        save_session(s)
        tasks = load_tasks()
        t = tasks["tasks"][s["task"]]
        t.update(status=new_task_status, note=s["note"])
        if new_task_status == "todo":
            t["session"] = None
        save_tasks(tasks)
        event(kind, agent=s["agent"], task=s["task"], session=s["id"], text=s["note"])
    print(f"✓ {s['id']} → {STATUS_ZH[new_task_status]}：{s['note']}")


def cmd_done(a):
    _finish(a, "review", "finished", "done", "已完成，等待评审")


def cmd_release(a):
    _finish(a, "todo", "released", "release", "已放弃，退回待办")


def cmd_review(a, approve: bool):
    with locked():
        tasks = load_tasks()
        t = tasks["tasks"].get(a.task) or die(f"任务 {a.task} 不存在")
        if t["status"] != "review" and not a.force:
            die(f"{a.task} 当前状态是 {STATUS_ZH[t['status']]}，不在待评审")
        t["status"] = "done" if approve else "todo"
        t["note"] = a.note or ("评审通过" if approve else "评审打回")
        if not approve:
            t["session"] = None
            append_jsonl(INBOX / f"{t['owner']}.jsonl",
                         {"ts": now(), "from": a.by, "text": f"{a.task} 被打回：{t['note']}", "read": False})
        save_tasks(tasks)
        event("approve" if approve else "reject", agent=a.by, task=a.task, text=t["note"])
    print(f"✓ {a.task} → {STATUS_ZH[t['status']]}")
    if approve:
        unlocked = [x["id"] for x in tasks["tasks"].values()
                    if x["status"] == "todo" and a.task in x["deps"] and not deps_ok(x, tasks)]
        if unlocked:
            print(f"  已解锁：{', '.join(unlocked)}")


def cmd_msg(a):
    if a.to not in AGENTS:
        die(f"--to 必须是 {', '.join(AGENTS)}")
    append_jsonl(INBOX / f"{a.to}.jsonl", {"ts": now(), "from": a.sender, "text": a.text, "read": False})
    event("msg", agent=a.sender, to=a.to, text=a.text)
    print(f"✓ 已发给 {AGENTS[a.to]}")


def state_snapshot() -> dict:
    tasks = read_json(TASKS, {"tasks": {}})
    sess = sorted((session_view(s) for s in all_sessions()), key=lambda s: -s.get("last_beat", 0))
    events = read_jsonl(EVENTS)[-60:][::-1]
    for e in events:
        e["ago"] = ago(e["ts"])
        e["agent_name"] = AGENTS.get(e.get("agent", ""), e.get("agent", ""))
    inbox = {ag: len([m for m in read_jsonl(INBOX / f"{ag}.jsonl") if not m.get("read")]) for ag in AGENTS}
    return {"project": tasks.get("project", "回响 GEO"), "now": now(), "agents": AGENTS,
            "tasks": list(tasks["tasks"].values()), "sessions": sess, "events": events,
            "inbox": inbox, "stale_seconds": STALE_SECONDS}


def cmd_status(a):
    snap = state_snapshot()
    if a.json:
        print(json.dumps(snap, ensure_ascii=False, indent=2))
        return
    active = [s for s in snap["sessions"] if s["state"] in ("running", "stale")]
    print(f"━━ {snap['project']} · 运行中的会话（{len(active)}）━━")
    if not active:
        print("  （暂无）")
    for s in active:
        mark = "●" if s["state"] == "running" else "○ 失联"
        print(f"  {mark} {s['agent_name']:<12} {s['task']:<4} {s['title']:<20} {s['progress']:>3}%  "
              f"{s['last_beat_ago']:<8} {s['note']}")
    print("━━ 任务板 ━━")
    for st in ("in_progress", "review", "todo", "done"):
        ids = [t["id"] for t in snap["tasks"] if t["status"] == st]
        print(f"  {STATUS_ZH[st]:<4} {' '.join(ids) if ids else '-'}")
    unread = {AGENTS[k]: v for k, v in snap["inbox"].items() if v}
    if unread:
        print("━━ 未读消息 ━━ " + "  ".join(f"{k}:{v}" for k, v in unread.items()))


def cmd_serve(a):
    html = (TOOL_DIR / "dashboard.html").read_bytes()

    class H(BaseHTTPRequestHandler):
        def _send(self, code, body: bytes, ctype: str):
            self.send_response(code)
            self.send_header("Content-Type", ctype)
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(body)

        def do_GET(self):
            if self.path.startswith("/api/state"):
                self._send(200, json.dumps(state_snapshot(), ensure_ascii=False).encode(), "application/json; charset=utf-8")
            elif self.path in ("/", "/index.html"):
                self._send(200, html, "text/html; charset=utf-8")
            else:
                self._send(404, b"not found", "text/plain")

        def log_message(self, *args):
            pass

    srv = ThreadingHTTPServer(("127.0.0.1", a.port), H)
    print(f"✓ Swarm 看板：http://127.0.0.1:{a.port}　（Ctrl+C 停止）")
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass


def main():
    p = argparse.ArgumentParser(prog="swarm", description="回响 GEO 多 Agent 协作工具")
    sub = p.add_subparsers(dest="cmd", required=True)
    agent_choices = list(AGENTS)

    s = sub.add_parser("init"); s.add_argument("--force", action="store_true"); s.set_defaults(fn=cmd_init)
    s = sub.add_parser("next"); s.add_argument("--agent", choices=agent_choices); s.set_defaults(fn=cmd_next)

    s = sub.add_parser("claim"); s.add_argument("task"); s.add_argument("--agent", required=True, choices=agent_choices)
    s.add_argument("--tool", help="显示名，例如 'Codex CLI'、'Antigravity Agent 2'"); s.add_argument("--note")
    s.add_argument("--force", action="store_true"); s.set_defaults(fn=cmd_claim)

    for name, fn in (("beat", cmd_beat), ("done", cmd_done), ("release", cmd_release)):
        s = sub.add_parser(name); s.add_argument("--agent", choices=agent_choices); s.add_argument("--session")
        s.add_argument("--note")
        if name == "beat":
            s.add_argument("--progress", type=int); s.add_argument("--files", nargs="*")
        s.set_defaults(fn=fn)

    for name, ok in (("approve", True), ("reject", False)):
        s = sub.add_parser(name); s.add_argument("task"); s.add_argument("--note")
        s.add_argument("--by", default="claude", choices=agent_choices); s.add_argument("--force", action="store_true")
        s.set_defaults(fn=lambda a, ok=ok: cmd_review(a, ok))

    s = sub.add_parser("msg"); s.add_argument("text"); s.add_argument("--to", required=True)
    s.add_argument("--from", dest="sender", default="claude", choices=agent_choices); s.set_defaults(fn=cmd_msg)

    s = sub.add_parser("status"); s.add_argument("--json", action="store_true"); s.set_defaults(fn=cmd_status)
    s = sub.add_parser("serve"); s.add_argument("--port", type=int, default=7788); s.set_defaults(fn=cmd_serve)

    a = p.parse_args()
    a.fn(a)


if __name__ == "__main__":
    main()

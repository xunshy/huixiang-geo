import { execFileSync, spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const e2eDir = path.resolve(__dirname, "..");
const repoRoot = path.resolve(e2eDir, "..");
const backendDir = path.join(repoRoot, "backend");
const tmpDir = path.join(e2eDir, ".tmp");
const dbPath = path.join(tmpDir, "e2e.db");
const seedPath = path.join(tmpDir, "seed.json");

fs.mkdirSync(tmpDir, { recursive: true });
for (const file of ["e2e.db", "e2e.db-wal", "e2e.db-shm", "seed.json"]) {
  fs.rmSync(path.join(tmpDir, file), { force: true });
}

const databaseUrl = `sqlite:///${dbPath.replace(/\\/g, "/")}`;
const backendEnv = {
  ...process.env,
  DATABASE_URL: databaseUrl,
  GEO_LIVE: "0",
  GEO_MOCK_FIXTURE: "demo_qingquan_05_brand_check.json",
};

console.log(`[e2e-backend] Syncing backend dependencies & migrating ${dbPath}`);
execFileSync("uv", ["sync", "--locked", "--extra", "test"], {
  cwd: backendDir,
  env: backendEnv,
  stdio: "inherit",
});

execFileSync("uv", ["run", "--no-sync", "alembic", "upgrade", "head"], {
  cwd: backendDir,
  env: backendEnv,
  stdio: "inherit",
});

console.log("[e2e-backend] Seeding demo dataset via scripts.seed_demo");
const seedStdout = execFileSync(
  "uv",
  ["run", "--no-sync", "python", "-m", "scripts.seed_demo"],
  {
    cwd: backendDir,
    env: backendEnv,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "inherit"],
  }
);

const seedData = JSON.parse(seedStdout);
if (!seedData?.run_id || !seedData?.project_id) {
  throw new Error(`seed_demo output missing project_id/run_id: ${seedStdout}`);
}
fs.writeFileSync(seedPath, JSON.stringify(seedData, null, 2), "utf8");
console.log(
  `[e2e-backend] Seeded project_id=${seedData.project_id}, run_id=${seedData.run_id}`
);

const venvPythonWin = path.join(backendDir, ".venv", "Scripts", "python.exe");
const venvPythonPosix = path.join(backendDir, ".venv", "bin", "python");
let cmd;
let args;
if (fs.existsSync(venvPythonWin)) {
  cmd = venvPythonWin;
  args = ["-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", "8050"];
} else if (fs.existsSync(venvPythonPosix)) {
  cmd = venvPythonPosix;
  args = ["-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", "8050"];
} else {
  cmd = "uv";
  args = [
    "run",
    "--no-sync",
    "uvicorn",
    "app.main:app",
    "--host",
    "127.0.0.1",
    "--port",
    "8050",
  ];
}

console.log("[e2e-backend] Starting Uvicorn on http://127.0.0.1:8050");
const child = spawn(cmd, args, {
  cwd: backendDir,
  env: backendEnv,
  stdio: "inherit",
});

const shutdown = (signal) => {
  if (child.pid && !child.killed) {
    if (process.platform === "win32") {
      try {
        execFileSync("taskkill", ["/PID", String(child.pid), "/T", "/F"], {
          stdio: "ignore",
        });
      } catch {
        child.kill(signal);
      }
    } else {
      child.kill(signal);
    }
  }
  process.exit(0);
};

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));

child.on("exit", (code) => {
  process.exit(code ?? 0);
});

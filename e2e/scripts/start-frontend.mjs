import { execFileSync, spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const e2eDir = path.resolve(__dirname, "..");
const repoRoot = path.resolve(e2eDir, "..");
const frontendDir = path.join(repoRoot, "frontend");
const nextBin = path.join(frontendDir, "node_modules", "next", "dist", "bin", "next");

if (!fs.existsSync(nextBin)) {
  throw new Error(
    `Next.js binary not found at ${nextBin}. Run "npm install" in frontend/ first.`
  );
}

const frontendEnv = {
  ...process.env,
  NEXT_PUBLIC_API_BASE: "http://localhost:8050",
};

console.log(
  "[e2e-frontend] Building Next.js with NEXT_PUBLIC_API_BASE=http://localhost:8050"
);
execFileSync(process.execPath, [nextBin, "build"], {
  cwd: frontendDir,
  env: frontendEnv,
  stdio: "inherit",
});

console.log("[e2e-frontend] Starting Next.js production server on http://localhost:3050");
const child = spawn(
  process.execPath,
  [nextBin, "start", "-p", "3050", "-H", "localhost"],
  {
    cwd: frontendDir,
    env: frontendEnv,
    stdio: "inherit",
  }
);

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

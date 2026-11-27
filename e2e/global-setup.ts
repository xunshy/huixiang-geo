import fs from "node:fs";
import path from "node:path";

export default async function globalSetup() {
  const seedPath = path.resolve(__dirname, ".tmp", "seed.json");
  if (!fs.existsSync(seedPath)) {
    throw new Error(
      `Expected seed metadata at ${seedPath}, but file was not created by backend webServer.`
    );
  }
  const seed = JSON.parse(fs.readFileSync(seedPath, "utf8")) as {
    project_id?: string;
    run_id?: string;
  };
  if (!seed.project_id || !seed.run_id) {
    throw new Error(`Invalid seed metadata in ${seedPath}`);
  }

  process.env.E2E_DEMO_PROJECT_ID = seed.project_id;
  process.env.E2E_DEMO_RUN_ID = seed.run_id;

  const screenshotsDir = path.resolve(__dirname, "screenshots");
  fs.mkdirSync(screenshotsDir, { recursive: true });
}

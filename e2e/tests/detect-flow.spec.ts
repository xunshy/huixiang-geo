import path from "node:path";
import { expect, test } from "@playwright/test";

const SCREENSHOT_DIR = path.resolve(__dirname, "..", "screenshots");

test.describe("Full /detect Flow with GEO_MOCK_FIXTURE", () => {
  test.beforeEach(async ({ context }) => {
    await context.clearCookies();
  });

  test("creates project, saves profile & questions, runs mock fixture detection, and auto-redirects to /report?run=", async ({
    page,
  }) => {
    await page.goto("/detect");
    await expect(page.getByRole("heading", { level: 1 })).toContainText(
      "品牌 AI 可见度检测"
    );
    await expect(page.getByText("实时接口模式")).toBeVisible();

    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "A5-detect-zh.png"),
      fullPage: true,
    });

    // Capture English /detect screenshot then return to Chinese
    await page.locator("#lang-select").selectOption("en");
    await expect(page.getByRole("heading", { level: 1 })).toContainText(
      "Brand AI Visibility Detection"
    );
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "A5-detect-en.png"),
      fullPage: true,
    });
    await page.locator("#lang-select").selectOption("zh");

    // Step 1: Submit default QingQuan project (POST /api/projects -> 201, POST /profile -> 422 offline crawl)
    const createProjectPromise = page.waitForResponse(
      (res) =>
        res.url().endsWith("/api/projects") &&
        res.request().method() === "POST"
    );
    const createProfilePromise = page.waitForResponse(
      (res) =>
        res.url().includes("/profile") && res.request().method() === "POST"
    );
    await page.getByRole("button", { name: "创建项目并分析官网" }).click();

    const createProjectRes = await createProjectPromise;
    expect(createProjectRes.status()).toBe(201);
    const createProfileRes = await createProfilePromise;

    if (!createProfileRes.ok()) {
      // Verify backend error.message is shown and manual fallback proceeds cleanly
      await expect(page.locator("main [role='alert']")).toBeVisible();
      await page
        .getByRole("button", { name: "跳过自动抓取，手动填写画像" })
        .click();
    }

    // Step 2: Confirm & edit Brand Profile
    await expect(page.locator("#profile-step-heading")).toBeVisible();
    await page
      .getByLabel(/主营业务概述/)
      .fill("清泉专注于家用反渗透净水器研发");
    await page.getByPlaceholder("参数名，如：废水比").fill("废水比");
    await page.getByPlaceholder("官网准确值，如：2:1").fill("2:1");
    await page.getByRole("button", { name: "添加事实项" }).click();

    // Choose 3 per stage & 20% branded ratio
    await page.getByLabel("每个阶段生成题数").selectOption("3");
    await page.getByLabel("含品牌词问题比例").selectOption("0.2");

    const putProfilePromise = page.waitForResponse(
      (res) =>
        res.url().includes("/profile") && res.request().method() === "PUT"
    );
    const genQuestionsPromise = page.waitForResponse(
      (res) =>
        res.url().includes("/questions:generate") &&
        res.request().method() === "POST"
    );
    await page.getByRole("button", { name: "确认画像并生成问题集" }).click();

    expect((await putProfilePromise).status()).toBe(200);
    expect((await genQuestionsPromise).status()).toBe(200);

    // Step 3: Review & save questions
    await expect(page.locator("#questions-step-heading")).toBeVisible();
    const putQuestionsPromise = page.waitForResponse(
      (res) =>
        res.url().endsWith("/questions") && res.request().method() === "PUT"
    );
    await page.getByRole("button", { name: "确认问题集，去选平台" }).click();
    expect((await putQuestionsPromise).status()).toBe(200);

    // Step 4: Select chatgpt, perplexity, deepseek (uncheck doubao) & 1 sample
    await expect(page.locator("#platform-step-heading")).toBeVisible();
    const doubaoCheckbox = page.locator(
      'input[name="detect-platform"][value="豆包"], input[name="detect-platform"][value="doubao"]'
    );
    if (await doubaoCheckbox.isChecked()) {
      await doubaoCheckbox.uncheck();
    }
    await page.getByRole("button", { name: "1 次", exact: true }).click();

    const createRunPromise = page.waitForResponse(
      (res) =>
        res.url().endsWith("/runs") && res.request().method() === "POST"
    );
    await page.getByRole("button", { name: "开始检测" }).click();
    const createRunRes = await createRunPromise;
    expect(createRunRes.status()).toBe(202);
    const runData = (await createRunRes.json()) as { id: string };

    // Step 5: Poll until done & auto-redirect to /report?run={id}
    await expect(page).toHaveURL(
      new RegExp(`/report\\?run=${runData.id}`),
      { timeout: 30_000 }
    );
    await expect(page.getByRole("heading", { level: 1 })).toContainText(
      "品牌 AI 可见度诊断报告"
    );
    await expect(page.getByText(`检测批次: ${runData.id}`)).toBeVisible();
    await expect(page.getByText(/清泉/).first()).toBeVisible();
    const detectReportText = await page.locator("main").innerText();
    expect(detectReportText).not.toMatch(/\bq_[a-zA-Z0-9_-]{6,}\b/);
    const detectPlatformOpts = await page
      .getByLabel("按平台筛选")
      .locator("option")
      .evaluateAll((opts) => opts.map((o) => (o as HTMLOptionElement).value));
    expect(detectPlatformOpts).toEqual(["all", "chatgpt", "perplexity", "deepseek"]);
    // Fixture demo_qingquan_05_brand_check.json contains "清泉 RO600" and DeepSeek's 3:1 accuracy error
    await expect(page.getByText(/清泉 RO600/).first()).toBeVisible();
    const deepseekCard = page.locator("details.ans", { hasText: "3:1" }).first();
    await deepseekCard.locator("summary").click();
    await expect(deepseekCard.getByText(/3:1/).first()).toBeVisible();
  });
});

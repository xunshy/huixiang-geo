import fs from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";

const SCREENSHOT_DIR = path.resolve(__dirname, "..", "screenshots");

function getDemoIds() {
  let runId = process.env.E2E_DEMO_RUN_ID?.trim();
  let projectId = process.env.E2E_DEMO_PROJECT_ID?.trim();
  if (!runId || !projectId) {
    const seedPath = path.resolve(__dirname, "..", ".tmp", "seed.json");
    if (fs.existsSync(seedPath)) {
      const seed = JSON.parse(fs.readFileSync(seedPath, "utf8")) as {
        run_id?: string;
        project_id?: string;
      };
      runId = runId || seed.run_id;
      projectId = projectId || seed.project_id;
    }
  }
  if (!runId) {
    throw new Error("Demo run_id not available from globalSetup or .tmp/seed.json.");
  }
  return { runId, projectId };
}

test.describe("Demo Report, PDF, Plan & Booking (Real Backend)", () => {
  test.beforeEach(async ({ context }) => {
    await context.clearCookies();
  });

  test("renders /report, exports PDF in both locales, generates /plan, and submits /api/bookings with 201", async ({
    page,
  }) => {
    const { runId } = getDemoIds();

    // 1. Open /report?run={runId} in Chinese
    await page.goto(`/report?run=${encodeURIComponent(runId)}`);
    await expect(page.getByRole("heading", { level: 1 })).toContainText(
      "品牌 AI 可见度诊断报告"
    );
    await expect(page.getByText(`检测批次: ${runId}`)).toBeVisible();
    // Brand name from report.meta.project.brand must appear
    await expect(page.getByText(/清泉 · /).first()).toBeVisible();
    // 15 demo answers across 3 platforms (5 questions * 3 platforms * 1 sample)
    await expect(page.getByText("显示 15 条回答")).toBeVisible();
    await expect(page.locator("details.ans")).toHaveCount(15);

    // No raw q_xxx long IDs visible anywhere on /report
    const reportBodyText = await page.locator("main").innerText();
    expect(reportBodyText).not.toMatch(/\bq_[a-zA-Z0-9_-]{6,}\b/);

    // Platform filter must only list tested platforms (no yuanbao or untested engines)
    const platformOptionValues = await page
      .getByLabel("按平台筛选")
      .locator("option")
      .evaluateAll((opts) => opts.map((o) => (o as HTMLOptionElement).value));
    expect(platformOptionValues).toEqual(["all", "chatgpt", "perplexity", "deepseek"]);
    expect(platformOptionValues).not.toContain("yuanbao");

    // Verify factual absence notice rule:
    // - Answer without competitors (e.g. ChatGPT discover) shows NO speculative inference
    const noCompCard = page
      .locator("details.ans", { hasText: "烧水壶一层白垢" })
      .first();
    await expect(noCompCard).toBeVisible();
    const noCompText = await noCompCard.innerText();
    expect(noCompText).not.toContain("缺席推测");
    expect(noCompText).not.toContain("本条回答推荐了");

    // - Answer mentioning competitors while omitting brand (Perplexity discover) states factual competitors
    const withCompCard = page
      .locator("details.ans", { hasText: "沁源的入门款" })
      .first();
    await withCompCard.locator("summary").click();
    await expect(withCompCard).toContainText("本条回答推荐了 沁源，未提及你的品牌");

    // Filter by platform = deepseek (15 -> 5 answers), expand item to inspect 3:1 accuracy error
    await page.getByLabel("按平台筛选").selectOption("deepseek");
    await expect(page.getByText("显示 5 条回答")).toBeVisible();
    const deepseekMismatchCard = page
      .locator("details.ans", { hasText: "3:1" })
      .first();
    await deepseekMismatchCard.locator("summary").click();
    await expect(deepseekMismatchCard.getByText(/废水比/).first()).toBeVisible();

    await page.getByRole("button", { name: "重置筛选" }).click();
    await expect(page.getByText("显示 15 条回答")).toBeVisible();

    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "A5-report-zh.png"),
      fullPage: true,
    });

    // 2. Switch to English on /report and verify PDF link ?locale=en
    await page.locator("#lang-select").selectOption("en");
    await expect(page.getByRole("heading", { level: 1 })).toContainText(
      "Brand AI Visibility Audit Report"
    );
    const pdfLinkEn = page.getByRole("link", { name: "Export PDF Report" });
    await expect(pdfLinkEn).toHaveAttribute(
      "href",
      new RegExp(`/api/runs/${runId}/report\\.pdf\\?locale=en$`)
    );
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "A5-report-en.png"),
      fullPage: true,
    });

    // 3. Switch back to Chinese and verify real PDF download (?locale=zh-CN)
    await page.locator("#lang-select").selectOption("zh");
    await expect(page.getByRole("heading", { level: 1 })).toContainText(
      "品牌 AI 可见度诊断报告"
    );
    const pdfLinkZh = page.getByRole("link", { name: "导出 PDF 报告" });
    const pdfHref = await pdfLinkZh.getAttribute("href");
    expect(pdfHref).toMatch(
      new RegExp(`/api/runs/${runId}/report\\.pdf\\?locale=zh-CN$`)
    );

    const [download, pdfResponse] = await Promise.all([
      page.waitForEvent("download"),
      page.waitForResponse(
        (res) =>
          res.url().includes(`/api/runs/${runId}/report.pdf`) &&
          res.request().method() === "GET"
      ),
      pdfLinkZh.click(),
    ]);
    expect(pdfResponse.status()).toBe(200);
    expect(pdfResponse.headers()["content-type"]).toContain("application/pdf");
    const downloadPath = await download.path();
    expect(downloadPath).toBeTruthy();
    const pdfBytes = fs.readFileSync(downloadPath!);
    expect(pdfBytes.subarray(0, 5).toString("ascii")).toBe("%PDF-");
    expect(download.suggestedFilename()).toMatch(/\.pdf$/i);

    // 4. Navigate to /plan?run={runId} via report CTA
    const planResponsePromise = page.waitForResponse(
      (res) =>
        res.url().includes(`/api/runs/${runId}/plan`) &&
        res.request().method() === "POST"
    );
    await page.getByRole("link", { name: "查看定制优化方案" }).click();
    const planResponse = await planResponsePromise;
    expect(planResponse.status()).toBe(200);

    await expect(page).toHaveURL(new RegExp(`/plan\\?run=${runId}`));
    await expect(page.getByRole("heading", { level: 1 })).toContainText(
      "定制的 GEO 优化方案"
    );
    await expect(page.locator("#gaps")).toBeVisible();
    await expect(page.locator("#actions")).toBeVisible();
    // Corrections section must render stated wrong value ("3:1") instead of placeholder "—"
    const correctionsPanel = page.locator("#actions");
    await expect(correctionsPanel).toContainText("3:1");
    await expect(correctionsPanel).toContainText("2:1");
    // No raw q_xxx long IDs visible on /plan
    const planBodyText = await page.locator("main").innerText();
    expect(planBodyText).not.toMatch(/\bq_[a-zA-Z0-9_-]{6,}\b/);

    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "A5-plan-zh.png"),
      fullPage: true,
    });

    // Switch to English on /plan
    await page.locator("#lang-select").selectOption("en");
    await expect(page.getByRole("heading", { level: 1 })).toContainText(
      "Custom GEO Optimization Plan"
    );
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "A5-plan-en.png"),
      fullPage: true,
    });
    await page.locator("#lang-select").selectOption("zh");

    // 5. Submit booking via POST /api/bookings and require HTTP 201 before showing "已收到"
    await page.getByRole("button", { name: "预约定制方案" }).first().click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();

    await dialog.locator("#booking-contact-name").fill("陈女士");
    await dialog.locator("#booking-contact-info").fill("chen@qingquan.example");
    await dialog.locator("#booking-notes").fill("E2E 联调预约测试");

    const bookingPromise = page.waitForResponse(
      (res) =>
        res.url().includes("/api/bookings") &&
        res.request().method() === "POST"
    );
    await dialog.getByRole("button", { name: "提交定制预约" }).click();
    const bookingResponse = await bookingPromise;
    expect(bookingResponse.status()).toBe(201);
    const bookingBody = (await bookingResponse.json()) as {
      id: string;
      status: string;
    };
    expect(bookingBody.status).toBe("received");
    expect(bookingBody.id).toMatch(/^bk_/);

    await expect(dialog).toContainText("已收到");
    await expect(dialog).toContainText(bookingBody.id);
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "A5-booking-zh.png"),
      fullPage: false,
    });
  });

  test("shows backend error.message and actionable guidance when run does not exist", async ({
    page,
  }) => {
    await page.goto("/report?run=run_not_found_e2e");
    const alert = page.locator("main [role='alert']");
    await expect(alert).toBeVisible();
    await expect(alert).toContainText(/检测不存在|未找到|not found/i);
    await expect(
      alert.getByRole("link", { name: "重新发起检测" })
    ).toBeVisible();
    await expect(
      alert.getByRole("button", { name: "重新加载" })
    ).toBeVisible();
  });
});

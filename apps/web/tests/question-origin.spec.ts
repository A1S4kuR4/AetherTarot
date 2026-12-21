import { expect, test, type Page } from "@playwright/test";
import { QUICK_DRAW_QUESTION } from "../src/lib/quickReadingFlow";
import { GUEST_HISTORY_STORAGE_KEY } from "../src/lib/guest-reading-history";

async function checkSummary(page: Page, generatedQuestion: boolean) {
  const share = page.getByRole("button", { name: "分享这次解读", exact: true });
  await expect(share).toHaveCount(1);
  await expect(page.getByRole("button", { name: "分享", exact: true })).toHaveCount(0);
  await share.click();
  const dialog = page.getByRole("dialog", { name: "分享这张解读" });
  const card = dialog.getByTestId("reading-share-card");
  await expect(card).toBeVisible();
  await expect(card.locator("blockquote")).toHaveCount(0);
  await dialog.getByRole("button", { name: "解读摘要卡" }).click();
  await expect(card.getByTestId("reading-share-summary")).toBeVisible();
  const confirmation = generatedQuestion
    ? "我明白图片将包含解读摘要，发出后无法通过本站撤回。"
    : "我明白图片将包含我的问题和解读摘要，发出后无法通过本站撤回。";
  const consent = dialog.getByRole("checkbox", { name: confirmation, exact: true });
  await expect(consent).toBeVisible();
  await expect(consent).not.toBeChecked();
  await expect(dialog.getByRole("button", { name: "生成图片" })).toBeDisabled();
  if (generatedQuestion) {
    await expect(card.locator("blockquote")).toHaveCount(0);
    await expect(card).not.toContainText(QUICK_DRAW_QUESTION);
  } else {
    await expect(card.locator("blockquote")).toContainText(QUICK_DRAW_QUESTION);
  }
  await dialog.getByRole("button", { name: "取消" }).click();
  await expect(share).toBeFocused();
}

for (const origin of ["system", "user"] as const) {
  test(`/new preserves ${origin} question attribution in the result, history and share preview`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    const generated = origin === "system";
    const title = generated ? "当下之镜" : `"${QUICK_DRAW_QUESTION}"`;
    const events: { event_type: string; entry_point: string; flow_id: string }[] = [];
    await page.route("**/api/growth-events", async (route) => {
      events.push(route.request().postDataJSON());
      await route.fulfill({ json: { ok: true } });
    });
    let submissions = 0;
    page.on("request", (request) => {
      if (request.method() === "POST" && new URL(request.url()).pathname === "/api/reading") submissions++;
    });
    await page.goto("/new");
    const input = page.getByPlaceholder("今天，你想向内心询问什么？");
    await input.fill(generated ? " 　" : QUICK_DRAW_QUESTION);
    await page.getByTestId("new-reading-actions").getByRole("button", { name: "当下之镜 →" }).click();
    const overlay = page.getByRole("dialog", { name: "当下之镜" });
    await overlay.getByRole("button", { name: "翻开牌面", exact: true }).click();
    await expect(overlay.getByRole("link", { name: "使用与隐私说明" })).toHaveCount(1);
    await overlay.getByRole("button", { name: "继续 AI 解读" }).click();
    await expect(page).toHaveURL(generated ? "/quick-reading" : "/reading");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
    await expect.poll(() => events.some((event) => event.event_type === "reading_completed")).toBe(true);
    expect(events.filter((event) => event.flow_id).map((event) => event.entry_point)).toContain("new");
    expect(events.some((event) => event.flow_id && event.entry_point !== "new")).toBe(false);
    expect(JSON.stringify(events)).not.toContain(QUICK_DRAW_QUESTION);
    await checkSummary(page, generated);

    await expect.poll(() => page.evaluate((key) => {
      const saved = JSON.parse(localStorage.getItem(key) ?? "[]");
      return saved[0]?.questionOrigin;
    }, GUEST_HISTORY_STORAGE_KEY)).toBe(origin);
    await page.goto("/history");
    const entry = page.getByRole("article").filter({ hasText: title });
    await expect(entry).toHaveCount(1);
    await entry.getByRole("button", { name: "回看这次解读" }).click();
    await expect(page).toHaveURL("/reading");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
    const evidence = page.locator("#reading-evidence");
    await evidence.getByRole("button", { name: /这个解读是怎么来的/ }).click();
    await expect(evidence.getByRole("heading", { name: "你的问题" })).toBeVisible();
    await expect(evidence).toContainText(generated
      ? "这次从一张牌开始，没有填写具体问题。"
      : QUICK_DRAW_QUESTION);
    await checkSummary(page, generated);
    expect(submissions).toBe(1);
  });
}

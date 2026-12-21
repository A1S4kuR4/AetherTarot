import { expect, test, type Locator, type Page } from "@playwright/test";
import { prepareDraft } from "./support/reading-draft";

test.use({ hasTouch: true });

async function checkHitTarget(target: Locator) {
  await target.evaluate((el) => el.scrollIntoView({ block: "center", inline: "center", behavior: "instant" }));
  await expect.poll(() => target.evaluate((el) => {
    const r = el.getBoundingClientRect();
    const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    return hit && el.contains(hit);
  })).toBe(true);
}

async function checkWidth(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
}

for (const [width, height, compactHeight] of [[320, 568, 310], [390, 844, 432], [430, 932, 472]]) {
  test(`can type and finish a long reading at ${width}x${height} with a reduced viewport`, async ({ page }) => {
    test.setTimeout(65000);
    await page.emulateMedia({ reducedMotion: "reduce" });
    const viewport = { width, height };
    await page.setViewportSize(viewport);
    await page.goto("/new", { waitUntil: "domcontentloaded" });
    const field = page.getByPlaceholder("今天，你想向内心询问什么？");
    await field.tap();
    // Resize models space pressure only. Mobile IME, visualViewport and OS insets need devices.
    await page.setViewportSize({ width, height: compactHeight });
    await field.fill("今天想找一件小事，给自己留一点空闲。");
    await checkHitTarget(field);
    await checkWidth(page);
    await field.blur();
    await page.setViewportSize(viewport);
    const actions = page.getByTestId("new-reading-mobile-actions");
    await expect(actions).toBeInViewport({ ratio: 0.95 });
    await checkHitTarget(actions.getByRole("button", { name: "当下之镜 →" }));

    await prepareDraft(page);
    const nav = page.getByTestId("mobile-reading-nav");
    const form = page.locator("#reading-followup");
    const jump = nav.locator('a[href="#reading-followup"]');
    await jump.tap();
    await expect(form).toBeInViewport();
    const fields = form.locator("textarea");
    await expect(fields.first()).toBeVisible();
    for (const input of await fields.all()) {
      await input.tap();
      await page.setViewportSize({ width, height: compactHeight });
      await input.fill("我准备每天下班前先整理好桌面。");
      await checkHitTarget(input);
      await input.blur();
      await page.setViewportSize(viewport);
    }
    const submit = form.getByRole("button", { name: "生成整合深读" });
    await checkHitTarget(submit);
    await submit.tap();
    const feedback = page.locator("#reading-feedback");
    await expect(feedback).toBeVisible({ timeout: 20000 });
    await nav.locator('a[href="#reading-notes"]').tap();
    const notes = page.getByRole("textbox", { name: "反思手记" });
    await expect(notes).toBeInViewport();
    await checkHitTarget(notes);
    await notes.fill("试着从一件小事开始。");
    await notes.blur();
    await expect(page.getByText(/已保存到此浏览器/)).toBeVisible();
    await nav.locator('a[href="#reading-feedback"]').tap();
    await expect(feedback).toBeInViewport();
    await feedback.getByRole("button", { name: "有帮助" }).tap();
    await feedback.getByRole("button", { name: "提交反馈" }).tap();
    await expect(feedback.getByText("反馈已记录，谢谢。")).toBeVisible();
    await expect(page.locator("#reading-boundary")).toHaveCount(0);
    const footer = page.getByRole("region", { name: "解读操作" });
    await expect(footer.getByRole("button", { name: /分享/ })).toHaveCount(0);
    const share = page.getByRole("button", { name: "分享这次解读", exact: true });
    await expect(share).toHaveCount(1);
    await checkHitTarget(share);
    await share.tap();
    const modal = page.getByRole("dialog", { name: "分享这张解读" });
    const close = modal.getByRole("button", { name: "取消" });
    await checkHitTarget(close);
    await checkWidth(page);
    await close.tap();
    await expect(modal).toBeHidden();
    await expect(share).toBeFocused();
    await checkWidth(page);
    await checkHitTarget(footer.getByRole("button", { name: "回到顶部" }));
    await footer.getByRole("link", { name: "返回旅程" }).tap();
    await expect(page).toHaveURL(/\/journey$/);
    await expect(page.getByText("如何整理这周的工作计划？").first()).toBeVisible();
  });
}

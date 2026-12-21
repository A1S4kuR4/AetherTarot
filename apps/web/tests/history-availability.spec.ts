import { expect, test } from "@playwright/test";

const guestKey = "aether_tarot_guest_history_v1";
const domReady = { waitUntil: "domcontentloaded" } as const;
const guestNotice = "游客的解读和手记仅保存在当前浏览器。";

for (const [path, empty] of [
  ["/history", "暂无占卜记录"],
  ["/journey", "记录尚未开启"],
] as const) {
  test(`${path} distinguishes delayed, failed and empty account history`, async ({ page }) => {
    await page.route("**/api/auth/session", (route) => route.fulfill({
      json: { user: { id: "demo-account", email: "demo@example.test" }, expires: "2099-01-01T00:00:00.000Z" },
    }));
    let release!: () => void;
    const pending = new Promise<void>((resolve) => { release = resolve; });
    let online = false;
    await page.route("**/api/readings", async (route) => {
      if (online) return route.fulfill({ json: { readings: [] } });
      await pending;
      await route.fulfill({ status: 503, json: { error: "private-diagnostic" } });
    });
    await page.goto(path, domReady);
    try {
      await expect(page.getByText("正在读取历史记录…")).toBeVisible();
      await expect(page.getByText(empty)).toHaveCount(0);
    } finally {
      release();
    }
    await expect(page.getByRole("alert").filter({ hasText: "账号历史暂时无法读取" })).toBeVisible();
    await expect(page.getByText(empty)).toHaveCount(0);
    await expect(page.getByText(guestNotice)).toHaveCount(0);
    await expect(page.getByText("private-diagnostic")).toHaveCount(0);
    online = true;
    await page.getByRole("button", { name: "重新读取" }).click();
    await expect(page.getByText(empty)).toBeVisible();
    await expect(page.getByRole("button", { name: "重新读取" })).toHaveCount(0);
  });

  test(`${path} preserves unreadable guest data until browser storage is restored`, async ({ page }) => {
    await page.addInitScript((key) => localStorage.setItem(key, "{"), guestKey);
    await page.goto(path, domReady);
    await expect(page.getByText(guestNotice)).toBeVisible();
    await expect(page.getByRole("alert").filter({ hasText: "暂时无法读取本机历史" })).toBeVisible();
    await expect(page.getByText(empty)).toHaveCount(0);
    expect(await page.evaluate((key) => localStorage.getItem(key), guestKey)).toBe("{");
    await page.evaluate((key) => localStorage.setItem(key, "[]"), guestKey);
    await page.getByRole("button", { name: "重新读取" }).click();
    await expect(page.getByText(empty)).toBeVisible();
    await expect(page.getByText(guestNotice)).toHaveCount(0);
  });
}

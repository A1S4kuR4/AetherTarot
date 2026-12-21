import { expect, test } from "@playwright/test";
import { getAllCards } from "@aethertarot/domain-tarot";

test("serves the public cover before resolving identity without starting a reading", async ({ page }) => {
  let releaseSession!: () => void;
  const gate = new Promise<void>((resolve) => { releaseSession = resolve; });
  await page.route("**/api/auth/session", async (route) => {
    await gate;
    await route.fulfill({ json: {} });
  });
  try {
    const response = await page.goto("/", { waitUntil: "domcontentloaded" });
    expect(await response?.text()).toContain("看见此刻的自己");
    await expect(page).toHaveTitle("灵语塔罗 AetherTarot");
    await expect(page.locator('meta[name="description"]')).toHaveAttribute("content", /塔罗牌/);
    await expect(page.locator("#intro-heading")).toBeInViewport();
    await expect(page.getByRole("button", { name: "抽一张当下之镜" })).toBeDisabled();
  } finally {
    releaseSession();
  }
  await expect(page.getByRole("button", { name: "抽一张当下之镜" })).toBeEnabled();
});

test("keeps the card and draw label on one unobstructed control on phones", async ({ page }) => {
  await page.goto("/");
  const trigger = page.getByRole("button", { name: "抽一张当下之镜" });
  await expect(trigger).toBeEnabled();
  for (const [width, height] of [[320, 568], [375, 667], [390, 844], [430, 932]]) {
    await page.setViewportSize({ width, height });
    await expect(trigger).toBeInViewport({ ratio: 1 });
    await expect(page.locator("#intro a")).toHaveAttribute("href", "/new");
    const { lines, visible } = await page.locator("#intro").evaluate((section) => {
      const heading = section.querySelector("h1");
      const button = section.querySelector("button");
      const label = button?.lastElementChild;
      const art = button?.querySelector("img:last-child");
      if (!heading || !button || !label || !art) throw new Error("Incomplete home cover");
      const lines = heading.offsetHeight / parseFloat(getComputedStyle(heading).lineHeight);
      const visible = [art, label].every((element) => {
        const box = element.getBoundingClientRect();
        const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
        return box.height >= 44 && button.contains(hit);
      });
      return { lines, visible };
    });
    expect(lines).toBeCloseTo(2, 1);
    expect(visible).toBe(true);
  }
});

test("reveals locally, returns focus, then sends the same card only on explicit consent", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  const requests: string[] = [];
  page.on("request", (request) => {
    if (request.method() === "POST" && new URL(request.url()).pathname === "/api/reading") {
      requests.push(request.postData() ?? "");
    }
  });
  await page.goto("/");
  const trigger = page.getByRole("button", { name: "抽一张当下之镜" });
  const dialog = page.getByRole("dialog", { name: "当下之镜" });
  await trigger.locator("img:last-child").click();
  await dialog.getByRole("button", { name: "翻开牌面", exact: true }).click();
  await expect(dialog.getByText("今天可以试试")).toBeVisible();
  await expect(dialog).not.toContainText(/仅供自我反思|本地牌义提示|决定权在你手中/);
  await dialog.getByRole("button", { name: "先停在这里" }).click();
  await expect(trigger).toBeFocused();
  expect(await page.evaluate(() => localStorage.getItem("aether_tarot_guest_history_v1"))).toBeFalsy();

  await trigger.press("Enter");
  await dialog.getByRole("button", { name: "翻开牌面", exact: true }).click();
  const title = dialog.getByRole("heading", { level: 2 });
  await expect(title).toBeFocused();
  const name = await title.innerText();
  const card = getAllCards().find((item) => item.name === name);
  expect(card).toBeDefined();
  const isReversed = await dialog.getByText("逆位 · REVERSED").isVisible();
  expect(requests).toHaveLength(0);
  await dialog.getByRole("button", { name: "继续 AI 解读" }).click();
  await expect(page).toHaveURL(/\/quick-reading$/);
  await expect(page.getByRole("img", { name, exact: true }).first()).toBeVisible({ timeout: 15000 });
  expect(requests).toHaveLength(1);
  expect(JSON.parse(requests[0])).toMatchObject({
    spreadId: "single",
    phase: "initial",
    agent_profile: "lite",
    drawnCards: [{ cardId: card?.id, isReversed }],
  });
});

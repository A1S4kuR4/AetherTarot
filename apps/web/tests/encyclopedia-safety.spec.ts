import { expect, test, type Locator } from "@playwright/test";

async function textContrast(locator: Locator) {
  return locator.evaluate((element) => {
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d")!;
    function luminance(color: string) {
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, 1, 1);
      const [r, g, b] = Array.from(ctx.getImageData(0, 0, 1, 1).data, (channel) => {
        const c = channel / 255;
        return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
      });
      return r * 0.2126 + g * 0.7152 + b * 0.0722;
    }
    let parent: Element | null = element;
    while (parent && getComputedStyle(parent).backgroundColor === "rgba(0, 0, 0, 0)") {
      parent = parent.parentElement;
    }
    const bg = luminance(parent ? getComputedStyle(parent).backgroundColor : "#fff");
    const fg = luminance(getComputedStyle(element).color);
    return (Math.max(bg, fg) + 0.05) / (Math.min(bg, fg) + 0.05);
  });
}

test("encyclopedia renders safety intercepts as a dedicated reality-safety panel", async ({
  page,
}) => {
  await page.route("**/api/encyclopedia/query", async (route) => {
    await route.fulfill({
      status: 403,
      contentType: "application/json",
      body: JSON.stringify({
        error: {
          code: "safety_intercept",
          message: "问题触发了高风险安全界限保护。",
          intercept_reason: "请先回到现实安全与支持。",
          referral_links: ["https://example.test/safety-resource"],
        },
      }),
    });
  });

  await page.goto("/encyclopedia?card=fool", {
    waitUntil: "domcontentloaded",
  });
  const panel = page.getByTestId("encyclopedia-agent-panel");
  await expect(panel).toBeVisible();
  const questionInput = panel.getByRole("textbox", { name: "向塔罗百科提问" });
  await expect(questionInput).toHaveValue("这张牌逆位怎么理解？");
  await expect(questionInput).toBeEditable();
  await questionInput.fill("高风险测试问题");
  await expect(questionInput).toHaveValue("高风险测试问题");
  await panel.getByRole("button", { name: "提问" }).click();

  const intercept = page.getByTestId("encyclopedia-safety-intercept");
  await expect(intercept).toBeVisible();
  await expect(intercept).toContainText("现实安全优先");
  await expect(intercept).toContainText("请先回到现实安全与支持");
  await expect(intercept.getByRole("link")).toHaveAttribute(
    "href",
    "https://example.test/safety-resource",
  );
  await expect(page.getByTestId("encyclopedia-agent-answer")).toHaveCount(0);
  const link = intercept.getByRole("link");
  for (const target of [intercept.getByText("现实安全优先"), intercept.locator("p"), link]) {
    expect(await textContrast(target)).toBeGreaterThanOrEqual(4.5);
  }
  await link.hover();
  expect(await textContrast(link)).toBeGreaterThanOrEqual(4.5);
  await page.mouse.move(0, 0);
  await panel.getByRole("button", { name: "提问" }).focus();
  await page.keyboard.press("Tab");
  await expect(link).toBeFocused();
  expect(await textContrast(link)).toBeGreaterThanOrEqual(4.5);
});

test("only removes the exact final copy of a separately visible boundary", async ({ page }) => {
  const note = "请结合实际情况寻求专业支持。";
  const suffix = "\n\n边界提醒：" + note;
  const body = "愚者的行囊可以象征出发时随身携带的经验。";
  const cases = [
    { answer: body + suffix, boundary_note: note, expected: body },
    { answer: body + suffix, boundary_note: null, expected: body + suffix },
    { answer: body + suffix + "请留意。", boundary_note: note, expected: body + suffix + "请留意。" },
    { answer: body + suffix, boundary_note: "另一条提示。", expected: body + suffix },
    { answer: body + suffix + suffix, boundary_note: note, expected: body + suffix },
  ];
  let current = cases[0];
  await page.route("**/api/encyclopedia/query", (route) =>
    route.fulfill({ json: { ...current, sources: [] } }));
  await page.goto("/encyclopedia?card=fool", { waitUntil: "domcontentloaded" });
  const panel = page.getByTestId("encyclopedia-agent-panel");
  const answer = panel.getByTestId("encyclopedia-agent-answer");
  for (const item of cases) {
    current = item;
    const response = page.waitForResponse("**/api/encyclopedia/query");
    await panel.getByRole("button", { name: "提问" }).click();
    await response;
    await expect(answer.locator("p").first()).toHaveText("回答由 AI 生成");
    await expect.poll(() => answer.locator("p").nth(1).textContent()).toBe(item.expected);
    if (item.boundary_note) {
      await expect(answer.getByText(item.boundary_note, { exact: true })).toHaveCount(1);
    } else {
      await expect(answer.getByText(note, { exact: true })).toHaveCount(0);
    }
  }
});
test("keeps the query and local encyclopedia available during a timed quota limit", async ({ page }) => {
  await page.route("**/api/encyclopedia/query", (route) => route.fulfill({
    status: 429,
    headers: { "Retry-After": "2" },
    json: { error: { code: "rate_limited", message: "private error", details: { reason: "user_daily" } } },
  }));
  await page.goto("/encyclopedia?card=fool", { waitUntil: "domcontentloaded" });
  const panel = page.getByTestId("encyclopedia-agent-panel");
  const submit = panel.getByRole("button", { name: "提问" });
  await submit.click();
  await expect(panel.getByRole("alert")).toContainText("百科问答额度已用完");
  await expect(panel.getByRole("alert")).toContainText("本地时间");
  await expect(submit).toBeDisabled();
  await expect(panel.getByRole("textbox")).toHaveValue("这张牌逆位怎么理解？");
  await expect(panel.getByText("private error")).toHaveCount(0);
  await expect(submit).toBeEnabled();
});

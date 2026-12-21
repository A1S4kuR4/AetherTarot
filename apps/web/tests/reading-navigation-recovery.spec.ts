import { expect, test, type Page, type Route } from "@playwright/test";
import type { ReadingRequestPayload } from "@aethertarot/shared-types";

const questionInput = (page: Page) => page.getByPlaceholder("今天，你想向内心询问什么？");
const domReady = { waitUntil: "domcontentloaded" } as const;

async function startQuickReading(page: Page, question: string) {
  await page.goto("/new", domReady);
  await questionInput(page).fill(question);
  await page.getByTestId("new-reading-actions").getByRole("button", { name: "当下之镜 →" }).click();
  const dialog = page.getByRole("dialog", { name: "当下之镜" });
  await dialog.getByRole("button", { name: "翻开牌面", exact: true }).click();
  await dialog.getByRole("button", { name: "继续 AI 解读" }).click();
  await expect(page).toHaveURL(/\/reading$/);
}

function historyIds(page: Page) {
  return page.evaluate(() => {
    const entries: { reading: { reading_id: string } }[] =
      JSON.parse(localStorage.getItem("aether_tarot_guest_history_v1") || "[]");
    return entries.map((entry) => entry.reading.reading_id);
  });
}

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((done) => { resolve = done; });
  return { promise, resolve };
}

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
});

test("direct entries without a draft return to the public cover without starting a reading", async ({ page }) => {
  const calls: string[] = [];
  page.on("request", (request) => {
    if (request.url().endsWith("/api/reading")) calls.push(request.url());
  });
  for (const route of ["/quick-reading", "/offline-draw"]) {
    await page.goto(route, domReady);
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole("button", { name: "抽一张当下之镜" })).toBeEnabled();
  }
  expect(calls).toHaveLength(0);
});

test("a short pointer press cancels, Space starts once and browser back and forward keep the question", async ({ page }) => {
  const starts: string[] = [];
  page.on("request", (request) => {
    if (!request.url().endsWith("/api/growth-events")) return;
    const event = request.postDataJSON();
    if (event.event_type === "reading_started") starts.push(event.entry_point);
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/new", domReady);
  const question = "我想把这个周末安排得轻松一点。";
  await questionInput(page).fill(question);
  const start = page.getByRole("button", { name: /^按住确认，进入抽牌/ });
  await expect(start).toHaveAccessibleDescription(/键盘与辅助技术可直接激活/);
  await start.click();
  await expect(start).toBeEnabled();
  expect(starts).toHaveLength(0);
  await start.press("Space");
  await expect(page).toHaveURL(/\/ritual\/draw$/);
  await expect.poll(() => starts).toEqual(["ritual"]);
  await page.goBack(domReady);
  await expect(page).toHaveURL(/\/new$/);
  await expect(questionInput(page)).toHaveValue(question);
  await page.goForward(domReady);
  await expect(page).toHaveURL(/\/ritual\/draw$/);
  await page.goBack(domReady);
  await expect(questionInput(page)).toHaveValue(question);
  expect(starts).toEqual(["ritual"]);
});

test("browser forward after changing the question and spread never reuses the previous card", async ({ page }) => {
  const calls: ReadingRequestPayload[] = [];
  page.on("request", (request) => {
    if (request.url().endsWith("/api/reading")) calls.push(request.postDataJSON());
  });
  const original = "今天可以怎么规划阅读时间？";
  const edited = "我想怎样准备下一次读书会？";
  await startQuickReading(page, original);
  await expect(page.locator(".reading-synthesis-body p").first()).toBeVisible();
  await expect.poll(() => historyIds(page)).toHaveLength(1);
  await page.goBack(domReady);
  await expect(questionInput(page)).toHaveValue(original);
  await questionInput(page).fill(edited);
  const spread = page.getByRole("button", { name: /圣三角/ });
  await spread.click();
  await expect(spread).toHaveAttribute("aria-pressed", "true");
  await page.goForward(domReady);
  await expect(page).toHaveURL(/\/ritual$/);
  await expect(page.locator("#reading-quick, #reading-synthesis")).toHaveCount(0);
  await page.goBack(domReady);
  await expect(questionInput(page)).toHaveValue(edited);
  await expect(spread).toHaveAttribute("aria-pressed", "true");
  expect(calls.map((call) => call.question)).toEqual([original]);
  expect(await historyIds(page)).toHaveLength(1);
});

test("disconnect, refresh and a double-click retry keep one request identity and one completed reading", async ({ page }) => {
  const calls: ReadingRequestPayload[] = [];
  const reconnect = deferred();
  await page.route("**/api/reading", async (route) => {
    calls.push(route.request().postDataJSON());
    if (calls.length === 1) return route.abort("internetdisconnected");
    await reconnect.promise;
    await route.continue();
  });
  const question = "怎样给每天的阅读腾出一点时间？";
  await startQuickReading(page, question);
  const failure = page.getByTestId("reading-failure");
  await expect(failure).toContainText("网络连接中断");
  await expect(failure.getByRole("region", { name: "本地牌义提示" })).toBeVisible();
  expect(await historyIds(page)).toEqual([]);
  await page.reload(domReady);
  await expect(failure).toContainText("网络连接中断");
  expect(calls).toHaveLength(1);
  try {
    await failure.getByRole("button", { name: "重新尝试" }).dblclick();
    await expect.poll(() => calls.length).toBe(2);
    expect(calls[0].request_id).toBeTruthy();
    expect(calls[1]).toEqual(calls[0]);
  } finally {
    reconnect.resolve();
  }
  await expect(page.locator("#reading-feedback")).toBeVisible();
  await expect.poll(() => historyIds(page)).toHaveLength(1);
  await expect(page.getByRole("heading", { name: question })).toBeVisible();
  expect(calls).toHaveLength(2);
});

test("replaying a saved reading while a newer result is delayed keeps the replay and its feedback ID", async ({ page }) => {
  const first = "怎样安排手边的第一本书？";
  const second = "我可以怎样整理这一周的待办？";
  await startQuickReading(page, first);
  await expect.poll(() => historyIds(page)).toHaveLength(1);
  const [savedId] = await historyIds(page);
  const ready = deferred();
  const release = deferred();
  const settled = deferred();
  let attempts = 0;
  await page.route("**/api/reading", async (route) => {
    attempts++;
    const response = await route.fetch();
    expect(response.ok()).toBe(true);
    ready.resolve();
    await release.promise;
    // A replay can cancel the outstanding browser request before fulfillment.
    await route.fulfill({ response }).catch(() => undefined);
    settled.resolve();
  });
  await startQuickReading(page, second);
  try {
    await ready.promise;
    await page.getByRole("link", { name: /旅程/ }).first().click();
    await expect(page).toHaveURL(/\/journey$/);
    await page.getByRole("button", { name: /回看/ }).first().click();
    await expect(page.getByRole("heading", { name: first })).toBeVisible();
  } finally {
    release.resolve();
  }
  await settled.promise;
  const feedback = page.locator("#reading-feedback");
  await feedback.getByRole("button", { name: "有帮助" }).click();
  const feedbackIds: string[] = [];
  const sendFeedback = deferred();
  await page.route("**/api/reading-feedback", async (route) => {
    feedbackIds.push(route.request().postDataJSON().reading_id);
    await sendFeedback.promise;
    await route.continue();
  });
  try {
    await feedback.getByRole("button", { name: "提交反馈" }).dblclick();
    await expect.poll(() => feedbackIds).toEqual([savedId]);
  } finally {
    sendFeedback.resolve();
  }
  await expect(feedback).toContainText("反馈已记录");
  expect(feedbackIds).toEqual([savedId]);
  await expect(page.getByRole("heading", { name: first })).toBeVisible();
  await expect(page.getByText(second, { exact: false })).toHaveCount(0);
  expect(await historyIds(page)).toEqual([savedId]);
  expect(attempts).toBe(1);
});

test("signing out clears the account draft and a guest cannot replay a delayed account request", async ({ page }) => {
  let signedIn = true;
  const account = {
    user: { id: "nav-test", email: "nav-test@example.test" },
    expires: "2099-01-01T00:00:00.000Z",
  };
  await page.route("**/api/auth/session", (route) => route.fulfill({
    contentType: "application/json", body: JSON.stringify(signedIn ? account : null),
  }));
  await page.route("**/api/auth/csrf", (route) => route.fulfill({ json: { csrfToken: "fixture" } }));
  await page.route("**/api/auth/signout", (route) => {
    signedIn = false;
    return route.fulfill({ json: { url: new URL("/login", route.request().url()).href } });
  });
  await page.route("**/api/readings", (route) => route.fulfill({ json: { readings: [] } }));
  const sent: string[] = [];
  const release = deferred();
  const delayed = async (route: Route) => {
    sent.push(route.request().postDataJSON().question);
    await release.promise;
    await route.abort().catch(() => undefined);
  };
  await page.route("**/api/reading", delayed);
  const question = "只属于登录账号的读书计划";
  await startQuickReading(page, question);
  try {
    await expect.poll(() => sent).toEqual([question]);
    await page.getByRole("button", { name: "登出" }).click();
    await page.getByRole("button", { name: "退出登录" }).click();
    await expect(page).toHaveURL(/\/login$/);
  } finally {
    release.resolve();
  }
  await page.goto("/reading", domReady);
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("button", { name: "抽一张当下之镜" })).toBeEnabled();
  await expect(page.getByText(question, { exact: false })).toHaveCount(0);
  expect(await historyIds(page)).toEqual([]);
  expect(await page.evaluate(() => sessionStorage.getItem("aether_tarot_active_reading_v1"))).toBeNull();
  expect(sent).toEqual([question]);
});

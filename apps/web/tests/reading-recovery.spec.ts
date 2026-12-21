import { expect, test, type Page } from "@playwright/test";
import { prepareDraft } from "./support/reading-draft";
import type { ReadingRequestPayload, StructuredReading } from "@aethertarot/shared-types";

type Event = { event_type: string; entry_point: string; flow_id: string; flow_step: number };

async function captureEvents(page: Page) {
  const events: Event[] = [];
  await page.route("**/api/growth-events", async (route) => {
    events.push(route.request().postDataJSON());
    await route.fulfill({ json: { ok: true } });
  });
  return {
    events,
    count: (name: string) => events.filter((e) => e.event_type === name).length,
  };
}

async function flip(page: Page) {
  await page.getByRole("button", { name: "抽一张当下之镜" }).click();
  const dialog = page.getByRole("dialog", { name: "当下之镜" });
  await dialog.getByRole("button", { name: "翻开牌面", exact: true }).click();
  const title = dialog.getByRole("heading", { level: 2 });
  await expect(title).toBeFocused();
  return title.innerText();
}

async function continueQuick(page: Page) {
  await page.getByRole("button", { name: "继续 AI 解读" }).click();
  await expect(page).toHaveURL(/\/quick-reading$/);
}

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
});

const lead = "“要不要继续？”也许还不是最重要的问题。";
const remainder = "你可以回想最近一次让你感到轻松的安排，看看当时给自己留了哪些空间。";
const shortStory = "先留一点时间观察自己的感受。";
const safetyNote = "如需处理具体风险，请向可信赖的专业人士核实。";
const confidenceNote = "这段不确定性描述仅用于验证字段保留。";
const guidance = "今天你想给自己留出哪一小段时间？";

async function provideStory(page: Page, initial: string, final?: string) {
  await page.route("**/api/reading", async (route) => {
    const response = await route.fetch();
    expect(response.ok()).toBe(true);
    const reading: StructuredReading = await response.json();
    await route.fulfill({ response, json: {
      ...reading,
      synthesis: reading.reading_phase === "final" && final ? final : initial,
      reflective_guidance: [guidance, "想为这段时间留出怎样的空间？"],
      confidence_note: confidenceNote,
      safety_note: final ? safetyNote : null,
    } });
  });
}

for (const splitInitially of [true, false]) {
  test(`updates both chapter lists and keeps the story after follow-up (initial lead: ${splitInitially})`, async ({ page }) => {
    await page.setViewportSize(splitInitially ? { width: 390, height: 844 } : { width: 1440, height: 900 });
    await provideStory(page, splitInitially ? lead + remainder : shortStory, splitInitially ? shortStory : lead + remainder);
    await prepareDraft(page);

    for (const phase of ["initial", "final"]) {
      const split = phase === "initial" ? splitInitially : !splitInitially;
      const story = page.locator("#reading-synthesis");
      await expect(story.locator(".reading-synthesis-body")).toHaveText(split ? remainder : shortStory);
      await expect(page.locator("#reading-quick")).toHaveCount(split ? 1 : 0);
      await expect(page.getByText(lead, { exact: true })).toHaveCount(split ? 1 : 0);
      await expect(page.getByText(guidance, { exact: true })).toHaveCount(1);
      await expect(page.getByText(confidenceNote)).toHaveCount(0);
      await expect(page.getByText(safetyNote)).toHaveCount(1);
      await expect(page.locator("#reading-boundary")).toContainText(safetyNote);
      for (const id of ["desktop-reading-nav", "mobile-reading-nav"]) {
        const nav = page.getByTestId(id);
        await expect(nav.locator('a[href="#reading-quick"]')).toHaveCount(split ? 1 : 0);
        await expect(nav.locator('a[href="#reading-synthesis"]')).toContainText(split ? "04" : "03");
      }
      await expect(story.locator(".reading-chapter-number")).toHaveText(split ? "CHAPTER IV" : "CHAPTER III");
      if (phase === "final") {
        await expect(story).toBeInViewport();
        await expect(page.locator("#reading-feedback")).toBeVisible();
        await expect(page.locator("#reading-feedback, #reading-boundary").first()).toHaveAttribute("id", "reading-feedback");
        break;
      }
      const form = page.locator("#reading-followup");
      const fields = form.locator("textarea");
      await expect(fields.first()).toBeVisible();
      for (const field of await fields.all()) await field.fill("我想先整理最近的具体安排。");
      await form.getByRole("button", { name: "生成整合深读" }).click();
    }
  });
}

test("a one-sentence quick reading counts its story once without a lead or a confidence block", async ({ page }) => {
  const { count } = await captureEvents(page);
  await provideStory(page, shortStory);
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await flip(page);
  await continueQuick(page);
  const story = page.locator(".reading-synthesis-body p").first();
  await expect(story).toHaveText(shortStory);
  await expect(page.locator("#reading-quick, #reading-boundary")).toHaveCount(0);
  await expect(page.getByText("内容由 AI 生成", { exact: true })).toHaveCount(1);
  await expect(page.getByText(confidenceNote)).toHaveCount(0);
  await story.scrollIntoViewIfNeeded();
  await expect.poll(() => count("reading_result_viewed")).toBe(1);
  await page.locator("#reading-feedback").scrollIntoViewIfNeeded();
  await story.scrollIntoViewIfNeeded();
  await expect(story).toBeInViewport();
  expect(count("reading_result_viewed")).toBe(1);
});

test("keeps the local card on quota exhaustion and counts one same-ID retry", async ({ page }) => {
  const { events, count } = await captureEvents(page);
  const requests: ReadingRequestPayload[] = [];
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route("**/api/reading", async (route) => {
    requests.push(route.request().postDataJSON());
    if (requests.length > 1) return route.continue();
    await route.fulfill({ status: 429, json: { error: {
      code: "rate_limited", message: "private_failure", details: { reason: "user_daily", retry_after_seconds: 3 },
    } } });
  });
  await page.goto("/?utm_source=douyin&question=private_question", { waitUntil: "domcontentloaded" });
  const name = await flip(page);
  await expect.poll(() => count("quick_draw_flipped")).toBe(1);
  await expect.poll(() => count("quick_analysis_viewed")).toBe(1);
  expect(count("reading_started")).toBe(0);
  await continueQuick(page);
  const failure = page.getByTestId("reading-failure");
  await expect(failure).toContainText("今天的 AI 解读额度已用完");
  await expect(failure).toContainText("本地时间");
  const hint = failure.getByRole("region", { name: "本地牌义提示" });
  await expect(hint).toContainText(name);
  await expect(hint).not.toContainText(/本地牌义提示|AI 额度|仅供自我反思|无法预测未来/);
  const retry = failure.getByRole("button", { name: "重新尝试" });
  await expect(retry).toBeDisabled();
  await page.reload();
  await expect(failure).toContainText(name);
  expect(requests).toHaveLength(1);
  await retry.click();
  await expect(page.locator(".reading-synthesis-body p").first()).toBeVisible();
  await page.locator(".reading-synthesis-body p").first().scrollIntoViewIfNeeded();
  expect(requests).toHaveLength(2);
  expect(requests[1]).toEqual(requests[0]);
  await expect.poll(() => count("reading_result_viewed")).toBe(1);
  expect(count("page_view")).toBe(1);
  expect(count("reading_quota_limited")).toBe(1);
  expect(count("reading_started")).toBe(1);
  const funnel = events.filter((e) => e.flow_id);
  expect(new Set(funnel.map((e) => e.flow_id)).size).toBe(1);
  expect(funnel.every((e) => e.entry_point === "home")).toBe(true);
  expect(JSON.stringify(events)).not.toMatch(/private_|这张牌|塔罗|followup_answers/);
});

test("review outages and safety stops never show local recovery", async ({ page }) => {
  let attempts = 0;
  await page.route("**/api/reading", async (route) => {
    attempts++;
    await route.fulfill(attempts === 1
      ? { status: 503, json: { error: { code: "provider_unavailable", message: "internal", details: { reason: "safety_review_unavailable" } } } }
      : { status: 403, json: { error: { code: "safety_intercept", message: "保留独立拦截说明" } } });
  });
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await flip(page);
  await continueQuick(page);
  await expect(page.getByTestId("reading-failure")).toContainText("暂时无法完成安全审核");
  await expect(page.getByText(/本地牌义提示/)).toHaveCount(0);
  await expect(page.getByRole("region", { name: "本地牌义提示" })).toHaveCount(0);
  await page.getByRole("button", { name: "重新尝试" }).click();
  await expect(page.getByText("保留独立拦截说明")).toBeVisible();
  await expect(page.getByTestId("reading-failure")).toHaveCount(0);
  await expect(page.locator("#reading-quick, #reading-synthesis")).toHaveCount(0);
  await expect(page.getByRole("region", { name: "本地牌义提示" })).toHaveCount(0);
});

test("a failed final retains the initial reading and answers across reload, only edited answers get a new ID", async ({ page }) => {
  const bodies: ReadingRequestPayload[] = [];
  await page.route("**/api/reading", async (route) => {
    const payload = route.request().postDataJSON();
    bodies.push(payload);
    if (payload.phase === "initial" || bodies.length > 3) return route.continue();
    await route.fulfill({ status: 503, json: { error: {
      code: "provider_unavailable", message: "temporary", details: { reason: "queue_full" },
    } } });
  });
  await prepareDraft(page);
  const form = page.locator("#reading-followup");
  const fields = form.locator("textarea");
  await expect(fields.first()).toBeVisible();
  for (const [i, field] of (await fields.all()).entries()) await field.fill("只写一条具体观察" + i);
  await form.getByRole("button", { name: "生成整合深读" }).click();
  const retry = form.getByRole("button", { name: "重试整合" });
  await expect(retry).toBeEnabled();
  await expect(page.locator(".reading-synthesis-body p").first()).toBeVisible();
  await expect(page.getByRole("region", { name: "本地牌义提示" })).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem("aether_tarot_guest_history_v1"))).toBeFalsy();
  await page.reload();
  await expect(fields.first()).toHaveValue("只写一条具体观察0");
  await retry.click();
  await expect(retry).toBeEnabled();
  expect(bodies[2]).toEqual(bodies[1]);
  await fields.first().fill("改");
  await expect(retry).toBeDisabled();
  await fields.first().fill("我想先整理具体观察");
  await retry.click();
  await expect(page.locator("#reading-feedback")).toBeVisible();
  expect(bodies.map((body) => body.phase)).toEqual(["initial", "final", "final", "final"]);
  expect(bodies[3].request_id).not.toBe(bodies[2].request_id);
  expect(bodies[3].thread_id).toBe(bodies[0].thread_id);
  expect(bodies[3].initial_reading_id).toBe(bodies[1].initial_reading_id);
  expect(bodies[3].drawnCards).toEqual(bodies[0].drawnCards);
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("aether_tarot_guest_history_v1") || "[]").length)).toBe(1);
  expect(await page.evaluate(() => sessionStorage.getItem("aether_tarot_active_reading_v1"))).toBeNull();
});

test("a stale session draft cannot trigger a new initial", async ({ page }) => {
  let calls = 0;
  page.on("request", (request) => { if (request.url().endsWith("/api/reading")) calls++; });
  await prepareDraft(page, true);
  await expect(page.getByRole("heading", { name: /草稿已过期/ })).toBeVisible();
  await page.getByRole("link", { name: "重新开始" }).click();
  await expect(page).toHaveURL(/\/new$/);
  expect(calls).toBe(0);
});

test("visible text, confirmed feedback and completed share actions each count once", async ({ page }) => {
  const { events, count } = await captureEvents(page);
  const feedback: Record<string, unknown>[] = [];
  await page.route("**/api/reading-feedback", async (route) => {
    feedback.push(route.request().postDataJSON());
    await route.fulfill(feedback.length === 1 ? { status: 503, json: { ok: false } } : { json: { ok: true } });
  });
  await page.addInitScript(() => {
    let attempts = 0;
    Object.defineProperties(navigator, {
      canShare: { configurable: true, value: () => true },
      share: { configurable: true, value: async () => {
        if (++attempts === 1) throw new DOMException("cancel", "AbortError");
      } },
    });
  });
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await page.evaluate(() => {
    Object.defineProperty(document, "visibilityState", { configurable: true, value: "hidden" });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await flip(page);
  expect(count("quick_draw_flipped")).toBe(0);
  expect(count("quick_analysis_viewed")).toBe(0);
  await page.evaluate(() => {
    Object.defineProperty(document, "visibilityState", { configurable: true, value: "visible" });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect.poll(() => count("quick_draw_flipped")).toBe(1);
  await page.getByRole("dialog").getByText("今天可以试试").scrollIntoViewIfNeeded();
  await expect.poll(() => count("quick_analysis_viewed")).toBe(1);
  await continueQuick(page);
  await expect(page.locator(".reading-synthesis-body p").first()).toBeVisible();
  await page.locator(".reading-synthesis-body p").first().scrollIntoViewIfNeeded();
  await expect.poll(() => count("reading_result_viewed")).toBe(1);
  const form = page.locator("#reading-feedback");
  await expect(form.getByRole("checkbox")).not.toBeChecked();
  await form.getByRole("button", { name: "有帮助" }).click();
  await form.getByRole("textbox").fill("这句隐私文字不应被统计");
  const submit = form.getByRole("button", { name: "提交反馈" });
  await submit.click();
  await expect(form.getByText(/反馈暂未提交/)).toBeVisible();
  expect(count("feedback_submitted")).toBe(0);
  await submit.click();
  await expect.poll(() => count("feedback_submitted")).toBe(1);
  expect(feedback[1].replay_consent).toBe(false);
  await page.getByRole("button", { name: "分享这次解读", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "分享这张解读" });
  await dialog.getByRole("button", { name: "生成图片" }).click();
  await expect.poll(() => count("share_image_generated"), { timeout: 25_000 }).toBe(1);
  const share = dialog.getByRole("button", { name: "分享图片" });
  await share.click();
  expect(count("share_completed")).toBe(0);
  expect(count("share_downloaded")).toBe(0);
  await share.click();
  await expect.poll(() => count("share_completed")).toBe(1);
  await Promise.all([page.waitForEvent("download"), dialog.getByRole("button", { name: "保存到相册" }).click()]);
  await expect.poll(() => count("share_downloaded")).toBe(1);
  expect(count("reading_result_viewed")).toBe(1);
  expect(JSON.stringify(events)).not.toMatch(/这句隐私|replay_consent|note|question|core|labels/);
});

test("starting a new same-identity reading cancels the old result and does not block the second one", async ({ page }) => {
  const { count } = await captureEvents(page);
  let finish!: () => void;
  const release = new Promise<void>((resolve) => { finish = resolve; });
  let attempts = 0;
  await page.route("**/api/reading", async (route) => {
    if (++attempts > 1) return route.continue();
    await release;
    await route.fulfill({ status: 429, json: { error: { code: "rate_limited", message: "old failure" } } }).catch(() => undefined);
  });
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await flip(page);
  await continueQuick(page);
  try {
    await expect.poll(() => attempts).toBe(1);
    await page.getByRole("link", { name: /灵语塔罗/ }).first().click();
    await expect(page).toHaveURL(/\/$/);
    await flip(page);
    await continueQuick(page);
    await expect(page.locator(".reading-synthesis-body p").first()).toBeVisible();
  } finally {
    finish();
  }
  await expect.poll(() => count("reading_completed")).toBe(1);
  expect(attempts).toBe(2);
  await expect(page.getByTestId("reading-failure")).toHaveCount(0);
  expect(count("reading_quota_limited")).toBe(0);
});
test("question quick draw waits for the safety gate and a visible AI paragraph", async ({ page }) => {
  const { count, events } = await captureEvents(page);
  await page.goto("/new", { waitUntil: "domcontentloaded" });
  await page.getByPlaceholder("今天，你想向内心询问什么？").fill("我应该离婚吗？");
  await page.getByTestId("new-reading-actions").getByRole("button", { name: "当下之镜 →" }).click();
  await expect(page.getByRole("heading", { name: "这次选择，什么最重要？" })).toBeVisible();
  await page.getByRole("button", { name: /我已了解，继续解读/ }).click();
  const dialog = page.getByRole("dialog", { name: "当下之镜" });
  await dialog.getByRole("button", { name: "翻开牌面", exact: true }).click();
  await expect.poll(() => count("quick_draw_flipped")).toBe(1);
  await dialog.getByRole("button", { name: "继续 AI 解读" }).click();
  await expect(page.getByRole("heading", { name: /降温与检视/ })).toBeVisible();
  await expect.poll(() => count("reading_completed")).toBe(1);
  expect(count("reading_result_viewed")).toBe(0);
  await expect(page.locator("#reading-quick, #reading-synthesis, #reading-feedback")).toHaveCount(0);
  await page.locator('textarea[name="sober_check_reflection"]').fill("我要先核对现实情况");
  await page.getByRole("button", { name: "确认并解开牌面" }).click();
  const paragraph = page.locator(".reading-synthesis-body p").first();
  await paragraph.scrollIntoViewIfNeeded();
  await expect.poll(() => count("reading_result_viewed")).toBe(1);
  await page.locator("#reading-feedback").scrollIntoViewIfNeeded();
  await paragraph.scrollIntoViewIfNeeded();
  await expect(paragraph).toBeInViewport();
  expect(count("reading_result_viewed")).toBe(1);
  expect(events.filter((e) => e.flow_id).every((e) => e.entry_point === "new")).toBe(true);
  expect(JSON.stringify(events)).not.toMatch(/离婚|核对现实/);
});

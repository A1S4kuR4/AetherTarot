import { randomUUID } from "node:crypto";
import { writeFile } from "node:fs/promises";
import { expect, test as base, type Locator, type Page } from "@playwright/test";
import { getAllCards, getAllSpreads } from "@aethertarot/domain-tarot";
import type {
  ReadingHistoryEntry, ReadingRequestCardInput,
  ReadingRequestPayload, StructuredReading,
} from "@aethertarot/shared-types";
import { READING_DRAFT_STORAGE_KEY, type ReadingDraftSnapshot } from "../src/lib/reading-draft-storage";
import { GUEST_HISTORY_STORAGE_KEY } from "../src/lib/guest-reading-history";

type Setup = Pick<ReadingDraftSnapshot, "question" | "agentProfile" | "drawSource" | "spreadId">;
type Draw = Setup & { drawnCards: ReadingRequestCardInput[] };
type RecordStep = (step: string, state: Setup | Draw) => void;
const spreads = getAllSpreads();
const cards = getAllCards();
const profiles = { lite: "快速塔罗师", standard: "日常塔罗师", sober: "深度塔罗师" };
const sources = { digital_random: "线上随机洗牌", offline_manual: "实体牌线下录入" };
const genericQuestion = "我还不知道具体要问什么，请抽取我当下最需要看见的状态。";

function spreadOf(setup: Setup) {
  const spread = spreads.find((item) => item.id === setup.spreadId);
  if (!spread) throw new Error(`Unknown spread: ${setup.spreadId}`);
  return spread;
}

function labelledCards(draw: Draw) {
  const positions = spreadOf(draw).positions;
  expect(draw.drawnCards.map((card) => card.positionId)).toEqual(positions.map((p) => p.id));
  expect(new Set(draw.drawnCards.map((card) => card.cardId)).size).toBe(positions.length);
  return draw.drawnCards.map(({ cardId, isReversed }, index) => {
    const card = cards.find((item) => item.id === cardId);
    if (!card) throw new Error(`Unknown card: ${cardId}`);
    return {
      card_id: cardId, name: card.name,
      position_id: positions[index].id, position: positions[index].name,
      orientation: isReversed ? "reversed" : "upright",
    };
  });
}

// Record only the fields under test. Never include identities, answers, response prose or headers.
const test = base.extend<{ record: RecordStep; submissions: ReadingRequestPayload[] }>({
  record: async ({ page }, runTest, info) => {
    const steps: object[] = [];
    await runTest((step, state) => {
      const { question, agentProfile, spreadId, drawSource } = state;
      steps.push({
        step, path: new URL(page.url()).pathname, question, agentProfile, spreadId, drawSource,
        drawnCards: "drawnCards" in state
          ? state.drawnCards.map(({ positionId, cardId, isReversed }) => ({ positionId, cardId, isReversed }))
          : [],
      });
    });
    const path = info.outputPath("flow.json");
    await writeFile(path, JSON.stringify({
      scenario: info.title, engine: info.project.name, viewport: page.viewportSize(), steps,
    }, null, 2));
    await info.attach("flow", { path, contentType: "application/json" });
  },
  submissions: async ({ page }, runTest) => {
    const calls: ReadingRequestPayload[] = [];
    page.on("request", (request) => {
      if (request.method() === "POST" && new URL(request.url()).pathname === "/api/reading") {
        calls.push(request.postDataJSON());
      }
    });
    await runTest(calls);
  },
});

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
});

async function draft(page: Page): Promise<ReadingDraftSnapshot | null> {
  return page.evaluate((key) => JSON.parse(sessionStorage.getItem(key) ?? "null"), READING_DRAFT_STORAGE_KEY);
}

async function history(page: Page): Promise<ReadingHistoryEntry[]> {
  return page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? "[]"), GUEST_HISTORY_STORAGE_KEY);
}

async function openSetup(page: Page, setup: Setup, record: RecordStep, previous?: ReadingDraftSnapshot) {
  await page.goto("/new");
  const question = page.getByPlaceholder("今天，你想向内心询问什么？");
  if (previous) {
    await expect(question).toHaveValue(previous.question);
    expect(await draft(page)).toMatchObject({ ...previous });
    record("已恢复上一组草稿", previous);
  }
  await question.fill(setup.question);
  for (const [label, option] of [
    ["选择牌阵", spreadOf(setup).name],
    ["选择塔罗师风格", profiles[setup.agentProfile]],
    ["选择抽牌方式", sources[setup.drawSource]],
  ]) {
    const button = page.getByRole("group", { name: label })
      .getByRole("button").filter({ hasText: option });
    await button.click();
    await expect(button).toHaveAttribute("aria-pressed", "true");
  }
  await expect(question).toHaveValue(setup.question);
  await expect.poll(() => draft(page)).toBeNull();
  record("已选设置", setup);
}

async function start(page: Page, setup: Setup, record: RecordStep) {
  await openSetup(page, setup, record);
  const offline = setup.drawSource === "offline_manual";
  const start = page.getByRole("button", {
    name: offline ? /按住确认，进入录入/ : /按住确认，进入抽牌/,
  });
  await expect(start).toBeEnabled();
  await start.press("Enter");
  await expect(page).toHaveURL(offline ? /\/offline-draw$/ : /\/ritual\/draw$/, { timeout: 15_000 });
  await expect(page.getByRole("heading", { level: 1 })).toContainText(
    offline ? "录入你的实体牌阵" : spreadOf(setup).name,
  );
  expect(await draft(page)).toBeNull();
  record("开始抽牌或录入", setup);
}

async function flip(page: Page, question: string, record: RecordStep): Promise<Draw> {
  const dialog = page.getByRole("dialog", { name: "当下之镜" });
  await dialog.getByRole("button", { name: "翻开牌面", exact: true }).click();
  const title = dialog.getByRole("heading", { level: 2 });
  await expect(title).toBeVisible();
  const name = await title.innerText();
  const card = cards.find((item) => item.name === name);
  if (!card) throw new Error(`Unknown card name: ${name}`);
  const orientation = dialog.getByText(/^(正位 · UPRIGHT|逆位 · REVERSED)$/);
  await expect(orientation).toBeVisible();
  const draw: Draw = {
    question, spreadId: "single", agentProfile: "lite", drawSource: "digital_random",
    drawnCards: [{ positionId: "focus", cardId: card.id, isReversed: (await orientation.innerText()).includes("逆位") }],
  };
  expect(await history(page)).toEqual([]);
  record("本地翻牌", draw);
  return draw;
}

async function reveal(page: Page, draw: Draw, record: RecordStep) {
  await page.getByRole("button", { name: "揭示牌阵" }).click();
  await expect(page).toHaveURL(/\/reveal$/, { timeout: 15_000 });
  await expect(page.getByRole("region", { name: "本次问询" })).toContainText(draw.question);
  const track = page.getByTestId("reveal-card-track");
  await expect(track).toHaveAccessibleName(spreadOf(draw).name + "牌面");
  const labels = labelledCards(draw).map((c) =>
    c.position + "：" + c.name + (c.orientation === "reversed" ? "，逆位" : ""));
  await expect(track.locator("li img")).toHaveCount(labels.length);
  expect(await track.locator("li img").evaluateAll((images) => images.map((img) => img.getAttribute("alt"))))
    .toEqual(labels);
  const positions = page.getByRole("region", { name: /牌阵解析/ }).getByRole("listitem");
  await expect(positions).toHaveCount(labels.length);
  for (const [i, card] of labelledCards(draw).entries()) {
    await expect(positions.nth(i).getByRole("heading")).toHaveText(card.position);
    await expect(positions.nth(i).locator("p").first()).toHaveText(
      card.name + (card.orientation === "reversed" ? " · 逆位" : ""),
    );
  }
  await positions.last().scrollIntoViewIfNeeded();
  await expect(positions.last()).toBeInViewport();
  expect(await draft(page)).toMatchObject(draw);
  record("揭示页与草稿一致", draw);
}

async function readPhase(
  page: Page, trigger: Locator, draw: Draw, record: RecordStep, initial?: StructuredReading,
) {
  const phase = initial ? "final" : "initial";
  const response = page.waitForResponse((res) =>
    res.request().method() === "POST" && new URL(res.url()).pathname === "/api/reading");
  await trigger.click();
  const result = await response;
  const body: ReadingRequestPayload = result.request().postDataJSON();
  expect(body).toMatchObject({
    question: draw.question, spreadId: draw.spreadId, phase, agent_profile: draw.agentProfile,
    draw_source: draw.drawSource, drawnCards: draw.drawnCards,
  });
  expect(body.initial_reading_id).toBe(initial?.reading_id);
  record(phase + " 请求", {
    question: body.question, spreadId: body.spreadId, agentProfile: body.agent_profile ?? draw.agentProfile,
    drawSource: body.draw_source ?? draw.drawSource, drawnCards: body.drawnCards,
  });
  expect(result.ok()).toBe(true);
  const reading: StructuredReading = await result.json();
  expect(reading).toMatchObject({
    question: draw.question, agent_profile: draw.agentProfile, reading_phase: phase,
    initial_reading_id: initial?.reading_id ?? null,
    requires_followup: !initial && draw.agentProfile !== "lite",
    spread: spreadOf(draw), cards: labelledCards(draw),
  });
  const meta = page.getByTestId("reading-hero-meta");
  await expect(meta).toContainText(initial ? "解读结果" : "初步解读", { timeout: 15_000 });
  await expect(meta).toContainText(spreadOf(draw).name);
  if (draw.drawSource === "offline_manual") await expect(meta).toContainText("线下录入");
  const section = page.locator("#reading-cards");
  const labels = labelledCards(draw);
  if (new URL(page.url()).pathname === "/quick-reading") {
    await expect(page.getByRole("heading", { level: 1 })).not.toContainText(genericQuestion);
    await expect(section.getByRole("img")).toHaveAccessibleName(labels[0].name);
    await expect(section.getByRole("link", { name: labels[0].name, exact: true })).toBeVisible();
    await expect(section).not.toContainText(/看到什么|它代表着|问题的核心能量。/);
    await expect(section).toContainText(labels[0].position);
    await expect(section.getByText(labels[0].orientation === "reversed" ? "逆位" : "正位", { exact: true })).toBeVisible();
  } else {
    await expect(page.getByRole("heading", { level: 1 })).toContainText(draw.question);
    await expect(section.locator("article img")).toHaveCount(labels.length);
    const alt = await section.locator("article img").evaluateAll((images) =>
      images.map((image) => image.getAttribute("alt")));
    expect(alt).toEqual(labels.map((card) =>
      [card.name, card.position, card.orientation === "reversed" ? "逆位" : "正位"].join("，")));
  }
  record(phase + " 正文与牌面", draw);
  return reading;
}

async function finish(
  page: Page, draw: Draw, record: RecordStep, submissions: ReadingRequestPayload[],
  quickPath?: "/reading" | "/quick-reading",
) {
  expect(submissions).toHaveLength(0);
  const trigger = page.getByRole("button", { name: quickPath ? "继续 AI 解读" : "带着整组气候进入深读" });
  let reading = await readPhase(page, trigger, draw, record);
  await expect(page).toHaveURL(quickPath ?? "/reading");
  if (reading.requires_followup) {
    expect(await history(page)).toEqual([]);
    expect(await draft(page)).toMatchObject(draw);
    const inputs = page.locator("#reading-followup").getByRole("textbox");
    await expect(inputs).toHaveCount(reading.follow_up_questions.length);
    const answers = reading.follow_up_questions.map((question, index) => ({
      question, answer: `第${index + 1}项先在周末留一小时试试，再调整安排。`,
    }));
    for (const [i, value] of answers.entries()) await inputs.nth(i).fill(value.answer);
    reading = await readPhase(page, page.getByRole("button", { name: /生成整合深读/ }), draw, record, reading);
    expect(submissions[1].followup_answers).toEqual(answers);
    expect(submissions[1].thread_id).toBe(submissions[0].thread_id);
    expect(submissions[1].request_id).not.toBe(submissions[0].request_id);
  }
  await expect.poll(() => history(page)).toHaveLength(1);
  const [entry] = await history(page);
  expect(entry).toMatchObject({
    id: reading.reading_id, threadId: submissions[0].thread_id,
    spreadId: draw.spreadId, drawSource: draw.drawSource, drawnCards: draw.drawnCards, reading,
  });
  expect(await draft(page)).toBeNull();
  expect(submissions).toHaveLength(draw.agentProfile === "lite" ? 1 : 2);
  record("仅完成结果写入游客历史", { ...draw, drawnCards: entry.drawnCards });
}

test("home mirror keeps its card and uses the generic question", async ({ page, record, submissions }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "抽一张当下之镜" }).click();
  const draw = await flip(page, "", record);
  await finish(page, { ...draw, question: genericQuestion }, record, submissions, "/quick-reading");
  expect((await history(page))[0].questionOrigin).toBe("system");
});

for (const [input, path, origin] of [
  ["  　 ", "/quick-reading", "system"],
  [genericQuestion, "/reading", "user"],
] as const) {
  test(`new mirror preserves ${origin} question origin and new attribution`, async ({ page, record, submissions }) => {
    const events: { event_type: string; entry_point: string; flow_id: string }[] = [];
    await page.route("**/api/growth-events", async (route) => {
      events.push(route.request().postDataJSON());
      await route.fulfill({ json: { ok: true } });
    });
    await page.goto("/new");
    await page.getByPlaceholder("今天，你想向内心询问什么？").fill(input);
    await page.getByTestId("new-reading-actions").getByRole("button", { name: "当下之镜 →" }).click();
    const draw = await flip(page, genericQuestion, record);
    await finish(page, draw, record, submissions, path);
    expect((await history(page))[0].questionOrigin).toBe(origin);
    await expect.poll(() => events.some((event) => event.event_type === "reading_completed")).toBe(true);
    const funnel = events.filter((event) => event.flow_id);
    expect(new Set(funnel.map((event) => event.flow_id)).size).toBe(1);
    expect(funnel.every((event) => event.entry_point === "new")).toBe(true);
  });
}

test("question mirror replaces a previous spread, source and mode", async ({ page, record, submissions }) => {
  const prior: Setup = {
    question: "如何筹备周六的观星活动？", spreadId: "holy-triangle",
    agentProfile: "standard", drawSource: "digital_random",
  };
  const previous: ReadingDraftSnapshot = {
    ...prior, version: 2, requestId: randomUUID(), threadId: randomUUID(),
    drawnCards: spreadOf(prior).positions.map(({ id }, i) => ({
      positionId: id, cardId: cards[i].id, isReversed: i === 0,
    })),
  };
  await page.addInitScript(({ key, previous }) => {
    if (location.pathname !== "/new" || sessionStorage.getItem(key)) return;
    sessionStorage.setItem(key, JSON.stringify(previous));
    sessionStorage.setItem("aether_tarot_reading_draft_identity_v1", "guest");
  }, { key: READING_DRAFT_STORAGE_KEY, previous });
  const question = "周末学习陶艺时，怎样保持好奇心？";
  await openSetup(page, {
    question, agentProfile: "sober", drawSource: "offline_manual", spreadId: "seven-card",
  }, record, previous);
  await page.getByTestId("new-reading-actions").getByRole("button", { name: "当下之镜 →" }).click();
  await finish(page, await flip(page, question, record), record, submissions, "/reading");
  expect(submissions[0].request_id).not.toBe(previous.requestId);
  expect(submissions[0].thread_id).not.toBe(previous.threadId);
});

for (const spreadId of ["single", "holy-triangle", "seven-card", "celtic-cross"]) {
  test(`online draw preserves ${spreadId} order and orientations`, async ({ page, record, submissions }) => {
    const setup: Setup = {
      question: "我想为下个月的读书会做准备，怎么分配时间？", spreadId,
      agentProfile: spreadId === "holy-triangle" ? "standard" : "lite", drawSource: "digital_random",
    };
    const spread = spreadOf(setup);
    if (spread.positions.length >= 7) await page.setViewportSize({ width: 390, height: 844 });
    await start(page, setup, record);
    const slots = page.getByTestId("ritual-position-track").getByRole("listitem");
    await expect(slots).toHaveCount(spread.positions.length);
    const button = page.getByRole("button", { name: "抽取一张牌", exact: true });
    for (const [index, position] of spread.positions.entries()) {
      const slot = slots.nth(index);
      await expect(slot).toHaveAttribute("aria-current", "step");
      await expect(slot).toContainText(position.name);
      await expect(page.getByRole("button", { name: "揭示牌阵" })).toHaveCount(0);
      if (index === 0 && spread.positions.length > 1) await button.dblclick();
      else await button.click();
      await expect(slot.getByRole("img")).toHaveAccessibleName(position.name + " · 已归位的牌");
      await expect(slots.getByRole("img")).toHaveCount(index + 1);
    }
    await expect(button).toBeDisabled();
    await expect.poll(() => draft(page)).toMatchObject(setup);
    const saved = await draft(page);
    if (!saved) throw new Error("Missing completed draw");
    const draw = { ...setup, drawnCards: saved.drawnCards };
    labelledCards(draw);
    record("全部线上牌面已归位", draw);
    await reveal(page, draw, record);
    await finish(page, draw, record, submissions);
  });
}

test("offline draw rejects duplicates and gaps, then honors corrected positions", async ({ page, record, submissions }) => {
  const setup: Setup = {
    question: "如何给日常的手绘练习留点时间？", spreadId: "four-aspects",
    agentProfile: "sober", drawSource: "offline_manual",
  };
  await start(page, setup, record);
  const positions = spreadOf(setup).positions;
  const selected = ["star", "strength", "sun", "hermit"];
  const draw: Draw = {
    ...setup,
    drawnCards: positions.map((p, i) => ({ positionId: p.id, cardId: selected[i], isReversed: i % 2 === 0 })),
  };
  const labels = labelledCards(draw);
  const search = page.getByLabel("搜索牌名");
  const confirm = page.getByRole("button", { name: "揭示牌阵" });
  const slots = page.getByRole("complementary").filter({ hasText: "牌阵位置" }).getByRole("button");
  for (const i of [2, 0, 3, 1]) {
    await expect(confirm).toBeDisabled();
    await slots.nth(i).click();
    await expect(page.getByRole("heading", { name: `${i + 1}. ${positions[i].name}`, exact: true })).toBeVisible();
    if (i === 0) {
      await search.fill(labels[2].name);
      await expect(page.getByRole("button", { name: /^太阳 / })).toHaveCount(0);
    }
    await search.fill(labels[i].name);
    await page.getByRole("button", { name: new RegExp("^" + labels[i].name + " ") }).click();
    const orientation = draw.drawnCards[i].isReversed ? "逆位" : "正位";
    await page.getByRole("button", { name: orientation, exact: true }).click();
    await expect(slots.nth(i)).toContainText(labels[i].name);
    await expect(slots.nth(i)).toContainText(orientation);
  }
  await expect(confirm).toBeEnabled();
  await page.getByRole("button", { name: "清空当前位置" }).click();
  await expect(confirm).toBeDisabled();
  await expect(slots.nth(1)).toContainText("未录入");
  await search.fill("月亮");
  await page.getByRole("button", { name: /^月亮 / }).click();
  await page.getByRole("button", { name: "逆位", exact: true }).click();
  draw.drawnCards[1] = { positionId: positions[1].id, cardId: "moon", isReversed: true };
  await expect(slots.nth(1)).toContainText("月亮");
  await expect(slots.nth(1)).toContainText("逆位");
  record("按非顺序录入、清空并更正后", draw);
  await reveal(page, draw, record);
  await finish(page, draw, record, submissions);
});

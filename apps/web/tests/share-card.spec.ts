import { expect, test, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import type { StructuredReading } from "@aethertarot/shared-types";
import { SHARE_SAFETY_NOTE_MAX_LENGTH } from "../src/components/share/constants";

async function waitForReadingHydration(page: Page) {
  await page.waitForFunction(
    () =>
      (window as Window & { __AETHERTAROT_READING_HYDRATED__?: boolean })
        .__AETHERTAROT_READING_HYDRATED__ === true,
    undefined,
    { timeout: 15000 },
  );
}

async function gotoAppRoute(page: Page, url: string) {
  await page.goto(url, { waitUntil: "domcontentloaded" });
  await waitForReadingHydration(page);
  await page.waitForTimeout(250);
}

const CARD_TEMPLATES = [
  { card_id: "fool", name: "愚人", english_name: "The Fool" },
  { card_id: "magician", name: "魔术师", english_name: "The Magician" },
  {
    card_id: "high_priestess",
    name: "女祭司",
    english_name: "The High Priestess",
  },
  { card_id: "empress", name: "皇后", english_name: "The Empress" },
  { card_id: "emperor", name: "皇帝", english_name: "The Emperor" },
  { card_id: "hierophant", name: "教皇", english_name: "The Hierophant" },
  { card_id: "lovers", name: "恋人", english_name: "The Lovers" },
  { card_id: "chariot", name: "战车", english_name: "The Chariot" },
  { card_id: "strength", name: "力量", english_name: "Strength" },
  { card_id: "hermit", name: "隐士", english_name: "The Hermit" },
];

const SAFETY_NOTE_SEGMENT =
  "请把塔罗解读作为整理线索，并结合现实信息、个人判断与合格专业支持确认下一步。";

function createSafetyNoteAtLength(length: number): string {
  return SAFETY_NOTE_SEGMENT.repeat(
    Math.ceil(length / SAFETY_NOTE_SEGMENT.length),
  ).slice(0, length);
}

function createMockReading(
  overrides: Partial<StructuredReading> = {},
): StructuredReading {
  const cardCount = overrides.cards?.length ?? 1;
  const cards =
    overrides.cards ??
    CARD_TEMPLATES.slice(0, cardCount).map((template, index) => ({
      card_id: template.card_id,
      name: template.name,
      english_name: template.english_name,
      orientation:
        index % 2 === 0 ? ("upright" as const) : ("reversed" as const),
      position_id: `pos-${index}`,
      position: `位置 ${index + 1}`,
      position_meaning: `位置 ${index + 1} 的含义`,
      interpretation: `位置 ${index + 1} 的解读内容。`,
    }));

  const positions = cards.map((card, index) => ({
    id: `pos-${index}`,
    name: `位置 ${index + 1}`,
    description: `位置 ${index + 1} 描述`,
  }));

  return {
    reading_id: "share-test-reading",
    locale: "zh-CN",
    question: "我现在最该注意什么？",
    question_type: "self_growth",
    agent_profile: "lite",
    reading_phase: "initial",
    requires_followup: false,
    initial_reading_id: null,
    followup_answers: null,
    spread: {
      id: "custom",
      name: `${cards.length} 张测试牌阵`,
      englishName: "Test Spread",
      description: "测试布局用牌阵",
      icon: "style",
      positions,
    },
    cards,
    themes: ["起点", "开放", "信任"],
    synthesis:
      "这张牌显示你正处于一个全新的起点，周围充满未知但也充满可能性。你不必立刻看清整条路，只需要带着信任迈出下一步。",
    reflective_guidance: [
      "留意那些让你感到轻盈但尚未命名的冲动。",
      "不要因为想看清结局而迟迟不开始。",
      "今天可以尝试一件小事，测试自己的直觉。",
    ],
    follow_up_questions: [],
    safety_note: "本解读用于反思与启发，不替代专业建议。",
    confidence_note: "单牌解读聚焦当下状态，请结合自身现实判断。",
    session_capsule: null,
    sober_check: null,
    presentation_mode: "standard",
    ...overrides,
  };
}

function createMockReadingWithCount(
  cardCount: number,
  overrides: Partial<StructuredReading> = {},
): StructuredReading {
  const reading = createMockReading({
    question: "准备开始下一个学习计划时，怎样给自己保留休息的空间？".repeat(3),
    synthesis: "把手边的事情逐一写下来，看看哪些可以留给明天，哪些需要今天就和朋友沟通。".repeat(9),
    cards: undefined,
    ...overrides,
  });
  reading.cards = CARD_TEMPLATES.slice(0, cardCount).map(
    (template, index) => ({
      card_id: template.card_id,
      name: index === 0 ? "星币侍从" : template.name,
      english_name: template.english_name,
      orientation:
        index % 2 === 0 ? ("upright" as const) : ("reversed" as const),
      position_id: `pos-${index}`,
      position: `位置 ${index + 1}`,
      position_meaning: `位置 ${index + 1} 的含义`,
      interpretation: `位置 ${index + 1} 的解读内容。`,
    }),
  );
  reading.spread.positions = reading.cards.map((card) => ({
    id: card.position_id,
    name: card.position,
    description: `${card.position} 描述`,
  }));
  return reading;
}

async function assertShareCardLayout(
  page: Page,
  cardCount: number,
  mode: "minimal" | "summary",
) {
  const preview = page.locator('img[alt="分享卡预览"]');
  const naturalWidth = await preview.evaluate(
    (el) => (el as HTMLImageElement).naturalWidth,
  );
  const naturalHeight = await preview.evaluate(
    (el) => (el as HTMLImageElement).naturalHeight,
  );
  expect(naturalWidth).toBe(1200);
  expect(naturalHeight).toBe(1800);

  const card = page.locator('[data-testid="reading-share-card"]').first();
  const footer = page
    .locator('[data-testid="reading-share-card"] footer')
    .first();
  const cardItems = card.locator('[data-testid="reading-share-card-item"]');
  const cardBox = await card.boundingBox();
  const footerBox = await footer.boundingBox();

  expect(cardBox).not.toBeNull();
  expect(footerBox).not.toBeNull();
  await expect(cardItems).toHaveCount(cardCount);
  const notice = footer.getByTestId("share-ai-notice");
  await expect(notice).toHaveText("AI 生成");
  await expect(notice).toHaveAccessibleName(mode === "summary" ? "解读由 AI 生成" : "主题由 AI 生成");
  const type = await card.evaluate((sheet) => {
    const label = sheet.querySelector<HTMLElement>('[data-testid="share-ai-notice"]')!;
    const title = sheet.querySelector<HTMLElement>('[data-testid="share-card-title"]')!;
    return {
      label: parseFloat(getComputedStyle(label).fontSize),
      widthRatio: label.getBoundingClientRect().width / sheet.getBoundingClientRect().width,
      heightRatio: label.getBoundingClientRect().height / sheet.getBoundingClientRect().width,
      title: parseFloat(getComputedStyle(title).fontSize),
      minimum: Math.min(sheet.clientWidth, sheet.clientHeight) * 0.05,
      fits: label.getBoundingClientRect().right <= sheet.getBoundingClientRect().right
        && sheet.scrollHeight <= sheet.clientHeight && sheet.scrollWidth <= sheet.clientWidth,
    };
  });
  expect(type.label).toBeGreaterThanOrEqual(type.minimum);
  expect(type.label).toBeLessThan(type.title);
  expect(type.widthRatio).toBeLessThan(0.22);
  await expect(notice).toHaveCSS("transform", "none");
  expect(type.heightRatio).toBeGreaterThanOrEqual(0.05);
  expect(type.fits).toBe(true);

  if (cardBox && footerBox) {
    const masthead = await card.locator("header").boundingBox();
    const title = await card.getByTestId("share-card-title").boundingBox();
    const topics = await card.getByTestId("reading-share-themes").boundingBox();
    const textBox = mode === "summary"
      ? await card.getByTestId("reading-share-summary").boundingBox()
      : null;
    expect(title!.y).toBeGreaterThanOrEqual(masthead!.y + masthead!.height - 1);
    expect(topics!.y + topics!.height).toBeLessThanOrEqual((textBox ?? footerBox).y + 1);
    expect(footerBox.x).toBeGreaterThanOrEqual(cardBox.x - 1);
    expect(footerBox.x + footerBox.width).toBeLessThanOrEqual(
      cardBox.x + cardBox.width + 1,
    );
    expect(footerBox.y + footerBox.height).toBeLessThanOrEqual(
      cardBox.y + cardBox.height + 1,
    );

    for (const item of await cardItems.all()) {
      const itemBox = await item.boundingBox();
      expect(itemBox).not.toBeNull();
      if (itemBox) {
        expect(itemBox.x).toBeGreaterThanOrEqual(cardBox.x - 1);
        expect(itemBox.x + itemBox.width).toBeLessThanOrEqual(
          cardBox.x + cardBox.width + 1,
        );
        expect(itemBox.y).toBeGreaterThanOrEqual(masthead!.y + masthead!.height - 1);
        expect(itemBox.y + itemBox.height).toBeLessThanOrEqual(
          (textBox ?? footerBox).y + 1,
        );
      }
    }

    if (mode === "summary") {
      const summary = card.locator('[data-testid="reading-share-summary"]');
      await expect(summary.getByText("置信说明")).toHaveCount(0);
      await expect(card.getByText(/张测试牌阵/)).toHaveCount(1);
      const summaryBox = await summary.boundingBox();
      expect(summaryBox).not.toBeNull();
      if (summaryBox) {
        expect(summaryBox.y).toBeGreaterThanOrEqual(cardBox.y - 1);
        expect(summaryBox.y + summaryBox.height).toBeLessThanOrEqual(
          footerBox.y + 1,
        );
      }

      const summaryOverflow = await summary.evaluate((element) => ({
        horizontal: element.scrollWidth > element.clientWidth,
        vertical: element.scrollHeight > element.clientHeight,
      }));
      expect(summaryOverflow).toEqual({ horizontal: false, vertical: false });
    } else {
      const themes = card.locator('[data-testid="reading-share-themes"]').first();
      const themesBox = await themes.boundingBox();
      expect(themesBox).not.toBeNull();
      if (themesBox) {
        expect(themesBox.y + themesBox.height).toBeLessThanOrEqual(
          footerBox.y + 1,
        );
      }
    }
  }
}

async function startQuickReading(page: Page, reading: StructuredReading) {
  await page.route("**/api/reading", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(reading),
    });
  });

  await gotoAppRoute(page, "/new");
  await page
    .getByPlaceholder("今天，你想向内心询问什么？")
    .fill(reading.question);
  await page.getByTestId("new-reading-actions").getByRole("button", { name: "当下之镜 →" }).click();
  const revealButton = page.getByRole("button", { name: "翻开牌面", exact: true });
  await expect(revealButton).toBeEnabled({ timeout: 3000 });
  await revealButton.click();
  await page.getByRole("button", { name: "继续 AI 解读" }).click();
  await expect(page).toHaveURL(/\/reading$/, { timeout: 10000 });
}

test.beforeEach(async ({ page }) => {
  await page.route(
    /https:\/\/fonts\.(?:googleapis|gstatic)\.com\/.*/i,
    (route) => route.abort(),
  );
});

test.describe("share card feature", () => {
  test("serves a self-contained GB2312 share-font embed stylesheet", async ({
    request,
  }) => {
    const response = await request.get(
      "/fonts/aether-serif/aether-serif-share-embed.css",
    );
    expect(response.ok()).toBe(true);

    const css = await response.text();
    expect(css).toContain("data:font/woff2;base64,");
    expect(css).not.toMatch(/url\(["']?\.\//);
    expect(css).toMatch(/U\+554A(?:[,;}\-])/i);
  });

  test("share button appears after a completed lite reading", async ({
    page,
  }) => {
    const reading = createMockReading();
    await startQuickReading(page, reading);

    await expect(page.getByRole("button", { name: /分享/ })).toHaveCount(1);
    await expect(page.getByRole("region", { name: "解读操作" }).getByRole("button", { name: /分享/ })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "分享这次解读", exact: true })).toBeVisible({
      timeout: 10000,
    });
  });

  test("opens the share dialog from the in-content prompt", async ({
    page,
  }) => {
    const reading = createMockReading();
    await startQuickReading(page, reading);

    await page
      .getByRole("button", { name: "分享这次解读" })
      .click();

    await expect(
      page.getByRole("dialog", { name: "分享这张解读" }),
    ).toBeVisible();
  });

  test("share button is hidden when reading requires follow-up", async ({
    page,
  }) => {
    const reading = createMockReading({
      requires_followup: true,
      reading_phase: "initial",
      follow_up_questions: ["你最近是否正在经历某种具体变化？"],
    });
    await startQuickReading(page, reading);

    await expect(page.getByRole("button", { name: "分享这次解读", exact: true })).toBeHidden({
      timeout: 10000,
    });
  });

  test("sober_check restricts sharing to minimal mode", async ({ page }) => {
    const reading = createMockReading({
      sober_check: "这个决定是否涉及重大现实承诺？请用一句话说明。",
    });
    await startQuickReading(page, reading);

    await expect(page.getByText("降温与检视")).toBeVisible();
    await page
      .getByPlaceholder("我的真实顾虑 / 底线计划是…")
      .fill("我需要先确认自己的真实底线。");
    await page.getByRole("button", { name: "确认并解开牌面" }).click();

    await expect(page.getByRole("button", { name: "分享这次解读", exact: true })).toBeVisible({
      timeout: 10000,
    });
    await page.getByRole("button", { name: "分享这次解读", exact: true }).click();

    const dialog = page.getByRole("dialog", { name: "分享这张解读" });
    await expect(dialog).toBeVisible();

    await expect(
      dialog.getByRole("button", { name: "解读摘要卡" }),
    ).toBeDisabled();

    await expect(
      dialog.getByText("本次解读包含现实决策提醒，暂不支持分享摘要卡。"),
    ).toBeVisible();
  });

  test("generates a 1200x1800 PNG preview", async ({ page }) => {
    const reading = createMockReading();
    await startQuickReading(page, reading);

    await page.getByRole("button", { name: "分享这次解读", exact: true }).click();

    const dialog = page.getByRole("dialog", { name: "分享这张解读" });
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: "生成图片" }).click();

    const preview = dialog.locator('img[alt="分享卡预览"]');
    await expect(preview).toBeVisible({ timeout: 15000 });

    const naturalWidth = await preview.evaluate(
      (el) => (el as HTMLImageElement).naturalWidth,
    );
    const naturalHeight = await preview.evaluate(
      (el) => (el as HTMLImageElement).naturalHeight,
    );

    expect(naturalWidth).toBe(1200);
    expect(naturalHeight).toBe(1800);
    const noticeCount = await preview.evaluate(async (element) => {
      const data = await fetch((element as HTMLImageElement).src).then((result) => result.text());
      return data.split("iTXtAIGC").length - 1;
    });
    expect(noticeCount).toBe(1);

    // Sample bare paper above the sunburst. A clipped WebKit shadow used to
    // leave a hard edge 52 output pixels to the right of the single card.
    const edgeContrast = await preview.evaluate(async (element) => {
      const png = element as HTMLImageElement;
      await png.decode();
      const sheet = document.querySelector('[data-testid="reading-share-card"]')!;
      const bounds = sheet.getBoundingClientRect();
      const face = sheet.querySelector('[data-testid="share-card-face"]')!.getBoundingClientRect();
      const scale = png.naturalWidth / bounds.width;
      const right = Math.round((face.right - bounds.left) * scale);
      const y = Math.round((face.top + face.height * 0.1 - bounds.top) * scale);
      const canvas = document.createElement("canvas");
      canvas.width = 40;
      canvas.height = 1;
      const context = canvas.getContext("2d")!;
      context.drawImage(png, right + 38, y, 40, 1, 0, 0, 40, 1);
      const { data } = context.getImageData(0, 0, 40, 1);
      return Math.abs(data[0] - data[39 * 4]);
    });
    expect(edgeContrast).toBeLessThan(12);
  });

  test("keeps a labelled summary when fonts fail, cancels without saving and falls back on share failure", async ({ page }) => {
    await page.route("**/fonts/aether-serif/**", (route) => route.abort());
    await page.addInitScript(() => {
      let attempts = 0;
      Object.defineProperties(navigator, {
        canShare: { configurable: true, value: () => true },
        share: {
          configurable: true,
          value: async (data: ShareData) => {
            document.documentElement.dataset.systemShareText = data.text;
            attempts += 1;
            throw new DOMException("Dismissed", attempts === 1 ? "AbortError" : "NotAllowedError");
          },
        },
      });
    });
    const reading = createMockReading({ synthesis: "这一句可以回头再看。".repeat(100) });
    await startQuickReading(page, reading);
    await page.getByRole("button", { name: "分享这次解读", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "分享这张解读" });
    await dialog.getByRole("button", { name: "解读摘要卡" }).click();
    await dialog.getByRole("checkbox", { name: /我明白图片将包含/ }).check();
    await expect(dialog.getByTestId("share-ai-notice")).toHaveText("AI 生成");
    await expect(dialog.getByTestId("share-ai-notice")).toHaveAccessibleName("解读由 AI 生成");
    await expect(dialog.getByTestId("reading-share-summary")).toContainText("…");
    await dialog.getByRole("button", { name: "生成图片" }).click();
    const preview = dialog.getByAltText("分享卡预览");
    await expect(preview).toBeVisible({ timeout: 25_000 });
    const expected = await preview.evaluate(async (element) => {
      const blob = await fetch((element as HTMLImageElement).src).then((result) => result.blob());
      return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", await blob.arrayBuffer())));
    });
    const share = dialog.getByRole("button", { name: "分享图片" });
    let downloads = 0;
    page.on("download", () => downloads++);
    await share.click();
    const message = await page.locator("html").getAttribute("data-system-share-text");
    expect(message?.split("\n").at(-1)).toBe("https://aethertarot.cn/?utm_source=share&utm_medium=system");
    expect(message).not.toContain(reading.question);
    expect(message).not.toContain(reading.reading_id);
    await expect(dialog.getByText(/图片已分享|图片已保存/)).toHaveCount(0);
    const [download] = await Promise.all([page.waitForEvent("download"), share.click()]);
    expect(downloads).toBe(1);
    const bytes = await readFile(await download.path());
    expect(bytes.includes("iTXtAIGC")).toBe(true);
    expect(bytes.includes(reading.reading_id)).toBe(false);
    expect(Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)))).toEqual(expected);
  });

  test("shows a live card preview before generation", async ({ page }) => {
    const reading = createMockReading();
    await startQuickReading(page, reading);

    await page.getByRole("button", { name: "分享这次解读", exact: true }).click();

    const dialog = page.getByRole("dialog", { name: "分享这张解读" });
    await expect(dialog).toBeVisible();

    // The card is rendered inside the dialog before any generation happens.
    const card = dialog.locator('[data-testid="reading-share-card"]');
    await card.scrollIntoViewIfNeeded();
    await expect(card).toBeVisible();
    const notice = card.getByTestId("share-ai-notice");
    await expect(notice).toHaveText("AI 生成");
    await expect(notice).toHaveAccessibleName("主题由 AI 生成");
    await expect(card).not.toContainText(reading.question);
    await expect(card).not.toContainText(reading.synthesis);
    expect(await notice.evaluate((el) => parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(30);

    const cardBox = await card.boundingBox();
    const viewport = page.viewportSize();
    expect(cardBox).not.toBeNull();
    expect(viewport).not.toBeNull();
    if (cardBox && viewport) {
      // Scaled-down preview: inside the viewport, near the expected size.
      // The sheet scrolls on short viewports; allow a few px of scroll/sub-pixel slack.
      expect(cardBox.x).toBeGreaterThanOrEqual(0);
      expect(cardBox.y).toBeGreaterThanOrEqual(0);
      expect(cardBox.x + cardBox.width).toBeLessThanOrEqual(viewport.width + 8);
      expect(cardBox.y + cardBox.height).toBeLessThanOrEqual(viewport.height + 8);
      expect(cardBox.width).toBeGreaterThan(150);
      expect(cardBox.width).toBeLessThan(300);
    }

    // Switching modes updates the live preview (summary shows the question).
    await dialog.getByRole("button", { name: "解读摘要卡" }).click();
    await expect(card).toContainText("我现在最该注意什么？");
  });

  test("requires inline confirmation before generating a summary card", async ({
    page,
  }) => {
    const reading = createMockReading();
    await startQuickReading(page, reading);

    await page.getByRole("button", { name: "分享这次解读", exact: true }).click();

    const dialog = page.getByRole("dialog", { name: "分享这张解读" });
    await dialog.getByRole("button", { name: "解读摘要卡" }).click();

    const generateButton = dialog.getByRole("button", { name: "生成图片" });
    await expect(generateButton).toBeDisabled();

    await dialog
      .getByRole("checkbox", { name: /我明白图片将包含/ })
      .check();
    await expect(generateButton).toBeEnabled();
  });

  test("traps Tab focus inside the dialog", async ({ page }) => {
    const reading = createMockReading();
    await startQuickReading(page, reading);

    await page.getByRole("button", { name: "分享这次解读", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "分享这张解读" });
    await expect(dialog).toBeVisible();

    // Focus starts on the dialog title (tabIndex=-1); Tab moves to the
    // first focusable control.
    await page.keyboard.press("Tab");
    await expect(dialog.getByRole("button", { name: /牌阵卡/ })).toBeFocused();

    // Shift+Tab from the first control wraps to the last one.
    await page.keyboard.press("Shift+Tab");
    await expect(
      dialog.getByRole("button", { name: "取消" }),
    ).toBeFocused();

    // Tab from the last control wraps back to the first.
    await page.keyboard.press("Tab");
    await expect(dialog.getByRole("button", { name: /牌阵卡/ })).toBeFocused();
  });

  test("returns focus to the share button after closing the dialog", async ({
    page,
  }) => {
    const reading = createMockReading();
    await startQuickReading(page, reading);

    const shareButton = page.getByRole("button", { name: "分享这次解读", exact: true });
    await shareButton.click();

    const dialog = page.getByRole("dialog", { name: "分享这张解读" });
    await expect(dialog).toBeVisible();

    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();

    await expect(shareButton).toBeFocused();
  });

  for (const cardCount of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]) {
    test(`keeps ${cardCount} card items and footer within the share card (minimal mode)`, async ({
      page,
    }) => {
      const reading = createMockReadingWithCount(cardCount, {
        safety_note: null,
        confidence_note: null,
      });

      await startQuickReading(page, reading);
      await page.getByRole("button", { name: "分享这次解读", exact: true }).click();

      const dialog = page.getByRole("dialog", { name: "分享这张解读" });
      await dialog.getByRole("button", { name: "生成图片" }).click();

      const preview = dialog.locator('img[alt="分享卡预览"]');
      await expect(preview).toBeVisible({ timeout: 15000 });

      await assertShareCardLayout(page, cardCount, "minimal");
    });
  }

  for (const cardCount of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]) {
    test(`keeps ${cardCount} card items and footer within the share card (normal summary mode)`, async ({
      page,
    }) => {
      const reading = createMockReadingWithCount(cardCount, {
        safety_note: null,
      });

      await startQuickReading(page, reading);
      await page.getByRole("button", { name: "分享这次解读", exact: true }).click();

      const dialog = page.getByRole("dialog", { name: "分享这张解读" });
      await dialog.getByRole("button", { name: "解读摘要卡" }).click();
      await dialog
        .getByRole("checkbox", { name: /我明白图片将包含/ })
        .check();
      await dialog.getByRole("button", { name: "生成图片" }).click();

      const preview = dialog.locator('img[alt="分享卡预览"]');
      await expect(preview).toBeVisible({ timeout: 15000 });

      await assertShareCardLayout(page, cardCount, "summary");
    });
  }

  for (const cardCount of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]) {
    test(`keeps ${cardCount} card items and footer within the share card (compact summary with safety note)`, async ({
      page,
    }) => {
      const fullSafetyNote = createSafetyNoteAtLength(
        SHARE_SAFETY_NOTE_MAX_LENGTH,
      );
      const reading = createMockReadingWithCount(cardCount, {
        safety_note: fullSafetyNote,
      });

      await startQuickReading(page, reading);
      await page.getByRole("button", { name: "分享这次解读", exact: true }).click();

      const dialog = page.getByRole("dialog", { name: "分享这张解读" });
      await dialog.getByRole("button", { name: "解读摘要卡" }).click();
      await dialog
        .getByRole("checkbox", { name: /我明白图片将包含/ })
        .check();
      await dialog.getByRole("button", { name: "生成图片" }).click();

      const preview = dialog.locator('img[alt="分享卡预览"]');
      await expect(preview).toBeVisible({ timeout: 15000 });

      await assertShareCardLayout(page, cardCount, "summary");
      await expect(
        page
          .locator('[data-testid="reading-share-safety-note-text"]')
          .first(),
      ).toHaveText(fullSafetyNote);
    });
  }

  test("disables summary sharing when the safety note exceeds its complete-display budget", async ({
    page,
  }) => {
    const reading = createMockReading({
      safety_note: createSafetyNoteAtLength(
        SHARE_SAFETY_NOTE_MAX_LENGTH + 1,
      ),
    });
    await startQuickReading(page, reading);

    await page.getByRole("button", { name: "分享这次解读", exact: true }).click();

    const dialog = page.getByRole("dialog", { name: "分享这张解读" });
    const summaryButton = dialog.getByRole("button", { name: /解读摘要卡/ });

    await expect(summaryButton).toBeDisabled();
    await expect(summaryButton).toContainText(
      "安全说明较长，为避免裁切，暂不支持分享摘要卡。可使用牌阵卡。",
    );
    await expect(dialog.getByRole("button", { name: "生成图片" })).toBeEnabled();
  });

  test("keeps safety note visible with long synthesis", async ({ page }) => {
    const fullSafetyNote =
      "安全提醒：本解读仅供反思，不能替代医疗、法律或财务专业建议。请不要依据牌面自行调整药物、签署重要协议或作出高风险资金决定；如现实情况紧迫，请优先联系具备资质的专业人士，并让可信任的人陪你一起核对下一步。";
    const reading = createMockReading({
      synthesis:
        "这是一段非常长的综合解读文本，用于测试内容溢出时的安全边界。".repeat(
          20,
        ),
      safety_note: fullSafetyNote,
    });
    await startQuickReading(page, reading);

    await page.getByRole("button", { name: "分享这次解读", exact: true }).click();

    const dialog = page.getByRole("dialog", { name: "分享这张解读" });
    await dialog.getByRole("button", { name: "解读摘要卡" }).click();
    await dialog
      .getByRole("checkbox", { name: /我明白图片将包含/ })
      .check();
    await dialog.getByRole("button", { name: "生成图片" }).click();

    const preview = dialog.locator('img[alt="分享卡预览"]');
    await expect(preview).toBeVisible({ timeout: 15000 });

    // Verify the safety note element inside the share card is fully visible.
    const card = page.locator('[data-testid="reading-share-card"]').first();
    const summary = card.locator('[data-testid="reading-share-summary"]');
    const safetyNote = page
      .locator(
        '[data-testid="reading-share-card"] [data-testid="reading-share-safety-note"]',
      )
      .first();
    const safetyNoteText = safetyNote.locator(
      '[data-testid="reading-share-safety-note-text"]',
    );
    await expect(safetyNote).toBeVisible();
    await expect(safetyNoteText).toHaveText(fullSafetyNote);
    await expect(
      card.locator('[data-testid="reading-share-guidance"]'),
    ).toHaveCount(0);

    const cardBox = await card.boundingBox();
    const summaryBox = await summary.boundingBox();
    const safetyBox = await safetyNote.boundingBox();
    const safetyTextOverflow = await safetyNoteText.evaluate((element) => ({
      horizontal: element.scrollWidth > element.clientWidth,
      vertical: element.scrollHeight > element.clientHeight,
    }));

    expect(cardBox).not.toBeNull();
    expect(summaryBox).not.toBeNull();
    expect(safetyBox).not.toBeNull();
    expect(safetyTextOverflow).toEqual({ horizontal: false, vertical: false });

    if (cardBox && summaryBox && safetyBox) {
      expect(safetyBox.y).toBeGreaterThanOrEqual(cardBox.y - 1);
      expect(safetyBox.y + safetyBox.height).toBeLessThanOrEqual(
        cardBox.y + cardBox.height + 1,
      );
      expect(safetyBox.y).toBeGreaterThanOrEqual(summaryBox.y - 1);
      expect(safetyBox.y + safetyBox.height).toBeLessThanOrEqual(
        summaryBox.y + summaryBox.height + 1,
      );
    }
  });
});

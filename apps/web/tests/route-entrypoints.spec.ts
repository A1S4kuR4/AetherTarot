import { expect, test, type Page } from "@playwright/test";

const domReady = { waitUntil: "domcontentloaded" } as const;

// Exercise the real form and Auth.js browser client without sending any credentials.
async function openLogin(page: Page, next: string, rejectFirst = false) {
  let attempts = 0;
  await page.route("**/api/auth/**", async (route) => {
    const url = new URL(route.request().url());
    switch (url.pathname) {
      case "/api/auth/session":
        return route.fulfill({ json: null });
      case "/api/auth/providers":
        return route.fulfill({ json: { credentials: { type: "credentials" } } });
      case "/api/auth/csrf":
        return route.fulfill({ json: { csrfToken: "local-fixture" } });
      case "/api/auth/callback/credentials": {
        attempts += 1;
        const rejected = rejectFirst && attempts === 1;
        const path = rejected ? "/login?error=CredentialsSignin" : "/";
        return route.fulfill({
          status: rejected ? 401 : 200,
          json: { url: new URL(path, url).href },
        });
      }
      default:
        return route.abort();
    }
  });
  const mounted = page.waitForResponse("**/api/auth/session");
  await page.goto(`/login?next=${encodeURIComponent(next)}`, domReady);
  await mounted;
  await expect(page.getByRole("heading", { name: "内测登录" })).toBeVisible();
  await page.getByLabel("邮箱").fill("visitor@example.test");
  await page.getByLabel("密码").fill("test-input");
  return page.getByRole("button", { name: "登录", exact: true });
}

test.beforeEach(async ({ context, baseURL }) => {
  const origin = new URL(baseURL!).origin;
  test.skip(!["127.0.0.1", "localhost", "[::1]"].includes(new URL(origin).hostname), "Local fixtures only");
  await context.route("**/*", (route) =>
    new URL(route.request().url()).origin === origin ? route.continue() : route.abort(),
  );
});

test("a rejected login stays on the form and retry restores the local path, query and hash", async ({ page }) => {
  const next = "/admin?window=7d#growth";
  const submit = await openLogin(page, next, true);
  await submit.click();
  await expect(page.getByText("邮箱或密码错误，请重试。")).toBeVisible();
  await expect(page).toHaveURL(/\/login\?next=/);
  await expect(submit).toBeEnabled();
  await submit.click();
  await expect(page).toHaveURL(next);
  await expect(page.getByRole("heading", { name: "运营来源漏斗" })).toBeVisible();
});

test("a protocol-relative login destination falls back to the local home page", async ({ page }) => {
  const submit = await openLogin(page, "//external.example.test/redirect");
  await submit.click();
  await expect(page).toHaveURL("/");
  await expect(page.getByRole("button", { name: "抽一张当下之镜" })).toBeEnabled();
});

test("local admin filtering keeps the date window and distinguishes sessions from draws", async ({ page }) => {
  await page.goto("/admin?window=7d", domReady);
  const growth = page.locator("#growth");
  const direct = growth.getByRole("rowheader", { name: "直接访问" });
  await expect(direct).toBeVisible();
  await growth.getByLabel("运营来源").selectOption("douyin");
  await growth.getByRole("button", { name: "筛选" }).click();
  await expect(page).toHaveURL("/admin?window=7d&source=douyin#growth");
  await expect(growth.getByLabel("运营来源")).toHaveValue("douyin");
  await expect(direct).toHaveCount(0);
  await expect(growth).toContainText("68 / 100 会话");
  await expect(growth).toContainText("45 / 73 次快抽");
  await expect(growth).toContainText("30 / 42 会话");
});

test("the daily ritual starts one single-card draw before any reading request", async ({ page }) => {
  const starts: string[] = [];
  let generations = 0;
  page.on("request", (request) => {
    const path = new URL(request.url()).pathname;
    if (path === "/api/reading") generations += 1;
    if (path !== "/api/growth-events") return;
    const event = request.postDataJSON();
    if (event.event_type === "reading_started") starts.push(event.entry_point);
  });
  await page.goto("/ritual", domReady);
  await page.getByRole("button", { name: /开启今日仪式/ }).click();
  await expect(page).toHaveURL("/ritual/draw");
  await expect(page.getByTestId("ritual-position-track")).toHaveAttribute("data-count", "1");
  await expect.poll(() => starts).toEqual(["ritual"]);
  expect(generations).toBe(0);
});

test("a custom ritual question stays in its tab when opening the privacy notice", async ({ page }) => {
  await page.goto("/ritual", domReady);
  await page.getByRole("link", { name: /提出你的专属困惑/ }).click();
  await expect(page).toHaveURL("/new");
  const input = page.getByPlaceholder("今天，你想向内心询问什么？");
  const question = "我想怎样安排这一周的阅读？";
  await input.fill(question);
  const opened = page.waitForEvent("popup");
  await page.getByRole("link", { name: "使用与隐私说明", exact: true }).click();
  const notice = await opened;
  await expect(notice).toHaveURL("/privacy");
  await expect(notice.getByRole("heading", { name: "使用与隐私说明" })).toBeVisible();
  expect(await notice.evaluate(() => window.opener === null && document.referrer === "")).toBe(true);
  await notice.close();
  await expect(page).toHaveURL("/new");
  await expect(input).toHaveValue(question);
});

test("the unused share card review path does not expose a public preview", async ({ page }) => {
  const response = await page.goto("/share-card-review", domReady);
  expect(response?.status()).toBe(404);
});

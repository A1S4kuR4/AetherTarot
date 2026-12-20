import { expect, test } from "@playwright/test";
import { BRAND, BRAND_NAME } from "../src/lib/brand";

test.describe("privacy and response security", () => {
  test("publishes static previews only for public pages, even with query parameters", async ({ request }) => {
    const origin = `https://${BRAND.domain}`;
    const publicPaths = ["/", "/encyclopedia", "/privacy"];
    const sitemap = await request.get("/sitemap.xml");
    expect(sitemap.ok()).toBe(true);
    const urls = [...(await sitemap.text()).matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);
    expect(urls).toEqual(publicPaths.map((path) => origin + path));
    expect(await (await request.get("/robots.txt")).text()).toContain(`Sitemap: ${origin}/sitemap.xml`);
    const image = await request.get("/preview.jpg");
    expect(image.headers()["content-type"]).toContain("image/jpeg");
    expect((await request.get("/favicon.ico")).ok()).toBe(true);

    for (const path of publicPaths) {
      const response = await request.get(`${path}?utm_source=test-only&question=private-draft`);
      const html = await response.text();
      const tags = (html.match(/<(?:meta|link)\b[^>]+>/g) ?? []).join("\n");
      const canonical = tags.match(/rel="canonical" href="([^"]+)"/)?.[1];
      const previewUrl = tags.match(/property="og:url" content="([^"]+)"/)?.[1];
      expect(canonical && new URL(canonical).href).toBe(origin + path);
      expect(previewUrl && new URL(previewUrl).href).toBe(origin + path);
      expect(tags).toContain(`property="og:image" content="${origin}/preview.jpg"`);
      expect(tags).toContain(`property="og:site_name" content="${BRAND_NAME}"`);
      expect(tags).toContain('name="robots" content="index, follow"');
      expect(tags).not.toMatch(/private-draft|test-only|App Router/);
      if (path === "/") expect(tags).toContain(BRAND.description);
      if (path === "/privacy") expect(html).toContain("保存和分享图片");
    }
    for (const path of ["/reading", "/quick-reading", "/journey", "/admin"]) {
      const html = await (await request.get(path)).text();
      expect(html).toMatch(/<meta name="robots" content="noindex[^"]*"/);
      expect(html).not.toMatch(/<meta property="og:url"|<link rel="canonical"/);
    }
  });

  for (const [width, height] of [[1440, 900], [390, 844]]) {
    test(`keeps the home disclosure footer reachable at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await page.goto("/", { waitUntil: "domcontentloaded" });
      const footer = page.locator("#final-gate footer");
      const link = footer.getByRole("link", { name: "使用与隐私说明", exact: true });
      await link.scrollIntoViewIfNeeded();
      await expect(link).toBeInViewport({ ratio: 1 });
      await expect(link).toHaveAttribute("href", "/privacy");
      const icp = footer.locator('a[href="https://beian.miit.gov.cn/"]');
      if (await icp.count()) {
        await expect(icp).toHaveText(/\S/);
        await expect(icp).toBeInViewport({ ratio: 1 });
      }
    });
  }

  test("publishes the privacy notice with global security headers", async ({ page }) => {
    const response = await page.goto("/privacy", { waitUntil: "domcontentloaded" });

    expect(response).not.toBeNull();
    expect(response?.headers()["x-powered-by"]).toBeUndefined();
    expect(response?.headers()["strict-transport-security"]).toBe(
      "max-age=31536000; includeSubDomains",
    );
    expect(response?.headers()["x-content-type-options"]).toBe("nosniff");
    expect(response?.headers()["x-frame-options"]).toBe("DENY");
    expect(response?.headers()["referrer-policy"]).toBe(
      "strict-origin-when-cross-origin",
    );
    expect(response?.headers()["permissions-policy"]).toContain("camera=()");
    expect(response?.headers()["content-security-policy"]).toContain(
      "frame-ancestors 'none'",
    );

    await expect(
      page.getByRole("heading", { level: 1, name: "使用与隐私说明" }),
    ).toBeVisible();
    await expect(page.getByText("这是反思工具，不是确定性预言")).toBeVisible();
    await expect(page.getByText("模型与服务提供方")).toBeVisible();
    await expect(page.getByText("保存和分享图片")).toBeVisible();
    await expect(page.getByText(/独立游客空间/)).toBeVisible();
    await expect(page.getByText(/随机生成的导出编号/)).toBeVisible();
    await expect(page.getByText("你的选择与请求")).toBeVisible();
  });

  test("keeps the privacy notice reachable from desktop navigation", async ({
    page,
  }) => {
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("button", { name: "抽一张当下之镜" })).toBeEnabled();
    await page.getByRole("link", { name: "使用与隐私", exact: true }).click();
    await expect(page).toHaveURL(/\/privacy$/);
  });

  test("keeps the privacy link open as the mobile cover finishes loading", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    let releaseSession!: () => void;
    const gate = new Promise<void>((resolve) => { releaseSession = resolve; });
    await page.route("**/api/auth/session", async (route) => {
      await gate;
      await route.fulfill({ json: {} });
    });
    try {
      const loading = page.waitForRequest("**/api/auth/session");
      await page.goto("/", { waitUntil: "domcontentloaded" });
      await loading;
      await page.getByRole("button", { name: "打开菜单" }).click();
      await expect(page.getByRole("link", { name: "使用与隐私", exact: true })).toBeVisible();
    } finally {
      releaseSession();
    }
    await expect(page.getByTestId("home-snap-container")).toBeAttached();
    await page.getByRole("link", { name: "使用与隐私", exact: true }).click();
    await expect(page).toHaveURL(/\/privacy$/);
  });
});

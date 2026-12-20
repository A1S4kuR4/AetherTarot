// Local, silent QA take. Keep the raw frames and manifest together for review.
import { chromium } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve, join } from "node:path";
import { setTimeout as pause } from "node:timers/promises";

const origin = new URL(process.env.PLAYWRIGHT_BASE_URL || "http://127.0.0.1:3187").origin;
if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(origin) || !process.env.VIDEO_CHROME || !process.argv[2]) {
  throw new Error("Use loopback, VIDEO_CHROME and a fresh target directory.");
}
const output = resolve(process.argv[2]);
mkdirSync(output);
const browser = await chromium.launch({ executablePath: process.env.VIDEO_CHROME, headless: true, args: ["--force-device-scale-factor=3"] });
try {
  const page = await browser.newPage({
    viewport: { width: 360, height: 640 }, deviceScaleFactor: 3,
    isMobile: true, hasTouch: true, locale: "zh-CN", serviceWorkers: "block",
    extraHTTPHeaders: { "x-aethertarot-e2e-access": "1" },
  });
  const blocked = [];
  await page.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.origin === origin && url.pathname === "/api/growth-events") {
      return route.fulfill({ json: { ok: true } });
    }
    if (url.origin !== origin || url.pathname.startsWith("/api/reading") || route.request().method() !== "GET") {
      blocked.push(url.pathname);
      return route.abort();
    }
    return route.continue();
  });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("DOM.enable");
  await cdp.send("CSS.enable");
  const fonts = {};
  async function inspectFonts(label, selector) {
    const { root } = await cdp.send("DOM.getDocument");
    const { nodeIds } = await cdp.send("DOM.querySelectorAll", { nodeId: root.nodeId, selector });
    const families = new Set();
    for (const nodeId of nodeIds) {
      const result = await cdp.send("CSS.getPlatformFontsForNode", { nodeId });
      for (const item of result.fonts) families.add(item.postScriptName || item.familyName);
    }
    fonts[label] = [...families];
  }
  await page.goto(origin, { waitUntil: "domcontentloaded" });
  await page.addStyleTag({ content: "nextjs-portal { display: none !important; }" });
  const start = page.getByRole("button", { name: "抽一张当下之镜" });
  await start.tap({ trial: true });
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all([...document.images].filter((img) => img.loading !== "lazy").map((img) => img.decode()));
  });
  await inspectFonts("intro", "nav a, h1, p, button span, a");
  await pause(1200);
  const frames = [];
  const cues = {};
  const mark = (name) => { cues[name] = Date.now() / 1000; };
  cdp.on("Page.screencastFrame", ({ data, metadata, sessionId }) => {
    void cdp.send("Page.screencastFrameAck", { sessionId }).catch(() => {});
    const name = "frame-" + String(frames.length).padStart(5, "0") + ".jpg";
    writeFileSync(join(output, name), Buffer.from(data, "base64"));
    frames.push({ name, time: metadata.timestamp });
  });
  await cdp.send("Page.startScreencast", {
    format: "jpeg", quality: 96, maxWidth: 1080, maxHeight: 1920, everyNthFrame: 1,
  });
  await pause(2800);
  mark("draw");
  await start.tap();
  const dialog = page.getByRole("dialog", { name: "当下之镜" });
  const flip = dialog.getByRole("button", { name: "翻开牌面", exact: true });
  await flip.waitFor();
  await dialog.locator("img").evaluateAll((imgs) => Promise.all(imgs.map((img) => img.decode())));
  await pause(2200);
  mark("flip");
  await flip.tap();
  const title = dialog.getByRole("heading", { level: 2 });
  await title.waitFor();
  await page.evaluate(() => document.fonts.ready);
  mark("reveal");
  await pause(3200);
  await inspectFonts("reading", '[role="dialog"] h2, [role="dialog"] p, [role="dialog"] span, [role="dialog"] a, [role="dialog"] button');
  async function scrollToReading(bottom) {
    await title.evaluate((el, toEnd) => new Promise((done) => {
      const scroller = el.closest('[role="dialog"]').parentElement;
      const from = scroller.scrollTop;
      const max = scroller.scrollHeight - scroller.clientHeight;
      const target = toEnd ? max : Math.min(max, from + el.getBoundingClientRect().top - 78);
      const start = performance.now();
      function step(now) {
        const t = Math.min(1, (now - start) / 1300);
        scroller.scrollTop = from + (target - from) * (1 - Math.cos(Math.PI * t)) / 2;
        if (t < 1) requestAnimationFrame(step);
        else done();
      }
      requestAnimationFrame(step);
    }), bottom);
  }
  mark("read");
  await scrollToReading(false);
  await pause(5700);
  mark("options");
  await scrollToReading(true);
  await pause(3400);
  mark("stop");
  await cdp.send("Page.stopScreencast");
  if (!frames.length || blocked.some((path) => path.startsWith("/api/reading"))) {
    throw new Error("Missing capture or unexpected AI request.");
  }
  frames.sort((a, b) => a.time - b.time);
  const manifest = {
    scope: "INTERNAL ONLY", browser: browser.version(), fonts, blocked,
    card: await title.innerText(), copy: await dialog.innerText(),
    images: await dialog.locator("img").evaluateAll((imgs) => imgs.map((img) => decodeURIComponent(img.currentSrc))),
    frames: frames.length,
    seconds: Object.fromEntries(Object.entries(cues).map(([k, v]) => [k, +(v - frames[0].time).toFixed(3)])),
  };
  const lines = frames.flatMap(({ name, time }, i) => [
    "file " + name, "option framerate 1000",
    "duration " + Math.max(0.001, (frames[i + 1]?.time ?? cues.stop) - time).toFixed(4),
  ]);
  lines.push("file " + frames.at(-1).name, "option framerate 1000");
  writeFileSync(join(output, "frames.ffconcat"), "ffconcat version 1.0\n" + lines.join("\n") + "\n");
  writeFileSync(join(output, "take.json"), JSON.stringify(manifest, null, 2));
  console.log(manifest);
} finally {
  await browser.close();
}

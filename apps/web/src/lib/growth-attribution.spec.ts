import { afterEach, describe, expect, it, vi } from "vitest";
import {
  normalizeGrowthValue,
  parseGrowthAttribution,
} from "@/lib/growth-attribution";

describe("growth attribution", () => {
  it("captures Douyin UTM values without retaining the full referrer URL", () => {
    expect(parseGrowthAttribution({
      search: "?utm_source=douyin&utm_medium=video&utm_campaign=launch-01&utm_content=creator-a",
      pathname: "/",
      referrer: "https://www.douyin.com/video/123?private=value",
      currentHost: "aethertarot.cn",
      now: 1_786_291_200_000,
      attributionId: "00000000-0000-4000-8000-000000000001",
    })).toEqual({
      attributionId: "00000000-0000-4000-8000-000000000001",
      capturedAt: 1_786_291_200_000,
      utmSource: "douyin",
      utmMedium: "video",
      utmCampaign: "launch-01",
      utmContent: "creator-a",
      utmTerm: null,
      landingPath: "/",
      referrerHost: "www.douyin.com",
    });
  });

  it("trims control characters and bounds campaign values", () => {
    expect(normalizeGrowthValue("  douyin\nlaunch  ")).toBe("douyin launch");
    expect(normalizeGrowthValue("x".repeat(150))).toHaveLength(120);
    expect(normalizeGrowthValue("  ")).toBeNull();
  });

  it("does not treat an internal referrer as an external source", () => {
    expect(parseGrowthAttribution({
      search: "",
      pathname: "/new",
      referrer: "https://aethertarot.cn/",
      currentHost: "aethertarot.cn",
      now: 1_786_291_200_000,
      attributionId: "00000000-0000-4000-8000-000000000002",
    }).referrerHost).toBeNull();
  });
});

describe("growth flow", () => {
  function setup() {
    const storage = () => {
      const map = new Map<string, string>();
      return {
        getItem: (key: string) => map.get(key) ?? null,
        setItem: (key: string, value: string) => map.set(key, value),
      };
    };
    const events: Array<Record<string, unknown>> = [];
    vi.stubGlobal("window", {
      location: { pathname: "/", hostname: "site.test", search: "?utm_source=share&utm_content=v2&question=secret" },
      sessionStorage: storage(), localStorage: storage(),
    });
    vi.stubGlobal("document", { referrer: "https://demo.test/?private=secret" });
    vi.stubGlobal("fetch", vi.fn(async (_path: string, init: RequestInit) => {
      events.push(JSON.parse(String(init.body)));
      return new Response();
    }));
    vi.resetModules();
    return events;
  }

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it("reuses one draw ID, deduplicates every milestone, and ignores other readings and old flows", async () => {
    const events = setup();
    const tracker = await import("./growth-attribution");
    tracker.captureGrowthVisit();
    const old = tracker.createGrowthQuickDrawFlow("new");
    const flowId = tracker.createGrowthQuickDrawFlow("home");
    tracker.trackGrowthQuickDrawVisible(flowId);
    tracker.trackGrowthQuickDrawFlipped(old);
    expect(events).toHaveLength(1);
    tracker.trackGrowthQuickDrawFlipped(flowId);
    expect(events.map((row) => row.event_type)).toEqual([
      "page_view", "quick_draw_flipped", "quick_analysis_viewed",
    ]);
    tracker.trackGrowthQuickDrawFlipped(flowId);
    tracker.trackGrowthQuickDrawVisible(flowId);
    expect(events).toHaveLength(3);
    expect(tracker.beginGrowthReadingFlow(flowId)).toBe(flowId);
    tracker.beginGrowthReadingFlow(flowId);
    tracker.trackGrowthReadingFailure("quota");
    tracker.trackGrowthReadingCompleted("r");
    tracker.trackGrowthReadingVisible("history");
    tracker.trackGrowthReadingVisible("r");
    tracker.trackGrowthReadingVisible("r");
    tracker.trackGrowthFeedbackSubmitted("history");
    tracker.trackGrowthFeedbackSubmitted("r");
    tracker.trackGrowthShare("share_image_generated", "r");
    tracker.trackGrowthShare("share_downloaded", "r");
    tracker.trackGrowthShare("share_completed", "r");
    tracker.clearGrowthReadingFlow();
    tracker.trackGrowthShare("share_completed", "other");
    expect(events.map((row) => row.event_type)).toEqual([
      "page_view", "quick_draw_flipped", "quick_analysis_viewed", "reading_started",
      "reading_quota_limited", "reading_completed", "reading_result_viewed", "feedback_submitted",
      "share_image_generated", "share_downloaded", "share_completed",
    ]);
    events.slice(1).forEach((row, index) => expect(row).toMatchObject({
      flow_id: flowId, entry_point: "home", flow_step: index + 1,
      session_id: events[0].session_id, utm_source: "share", utm_content: "v2",
    }));
    expect(JSON.stringify(events)).not.toContain("secret");
  });

  it("restores unfinished ritual flows only and never infers a result view from a history replay", async () => {
    const events = setup();
    const first = await import("./growth-attribution");
    const flowId = first.beginGrowthReadingFlow();
    first.trackGrowthReadingFailure("failed");
    vi.resetModules();
    const refreshed = await import("./growth-attribution");
    refreshed.captureGrowthVisit();
    refreshed.trackGrowthReadingFailure("failed");
    refreshed.trackGrowthReadingCompleted("r");
    vi.resetModules();
    const history = await import("./growth-attribution");
    history.captureGrowthVisit();
    history.trackGrowthReadingVisible("r");
    history.trackGrowthFeedbackSubmitted("r");
    history.trackGrowthShare("share_image_generated", "r");
    expect(events.map((row) => row.event_type)).toEqual([
      "page_view", "reading_started", "reading_failed", "reading_completed",
    ]);
    expect(events.at(-1)).toMatchObject({ flow_id: flowId, entry_point: "ritual", flow_step: 3 });
  });

  it("requires a fresh shared link for a new session and drops private campaign values", async () => {
    const events = setup();
    const first = await import("./growth-attribution");
    first.captureGrowthVisit();
    const retained = window.localStorage;
    const nextEvents = setup();
    Object.assign(window, {
      localStorage: retained,
      location: { pathname: "/new", hostname: "site.test", search: "?utm_content=private%20text" },
    });
    const next = await import("./growth-attribution");
    next.captureGrowthVisit();
    expect(events[0].utm_source).toBe("share");
    expect(nextEvents[0]).toMatchObject({
      landing_path: "/new", utm_source: null, utm_content: null,
    });
  });

  it("keeps in-memory attribution when browser storage is disabled", async () => {
    const events = setup();
    for (const key of ["localStorage", "sessionStorage"]) {
      Object.defineProperty(window, key, { get() { throw new Error("Storage denied"); } });
    }
    const tracker = await import("./growth-attribution");
    tracker.beginGrowthReadingFlow();
    tracker.trackGrowthReadingFailure("safety");
    tracker.trackGrowthReadingFailure("safety");
    expect(events.map((row) => row.event_type)).toEqual([
      "page_view", "reading_started", "reading_safety_intercepted",
    ]);
  });
});

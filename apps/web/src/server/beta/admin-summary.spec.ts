import { describe, expect, it } from "vitest";
import {
  getBeijingDayWindow,
  summarizeGrowthEvents,
} from "@/server/beta/admin-summary";

describe("admin summary day window", () => {
  it("rolls the daily window over at Beijing midnight", () => {
    expect(getBeijingDayWindow(new Date("2026-05-24T15:59:59.000Z"))).toEqual({
      usageDay: "2026-05-24",
      sinceDay: "2026-05-24",
      since: "2026-05-23T16:00:00.000Z",
    });
    expect(getBeijingDayWindow(new Date("2026-05-24T16:00:00.000Z"))).toEqual({
      usageDay: "2026-05-25",
      sinceDay: "2026-05-25",
      since: "2026-05-24T16:00:00.000Z",
    });
  });

  it("starts multi-day windows at Beijing midnight", () => {
    expect(getBeijingDayWindow(new Date("2026-05-24T16:00:00.000Z"), 7)).toEqual({
      usageDay: "2026-05-25",
      sinceDay: "2026-05-19",
      since: "2026-05-18T16:00:00.000Z",
    });
  });
});

describe("admin growth funnel summary", () => {
  type Row = Parameters<typeof summarizeGrowthEvents>[0][number];
  function event(type: Row["event_type"], step: number, overrides: Partial<Row> = {}): Row {
    return {
      event_type: type, session_id: "session", utm_source: " Douyin ",
      flow_id: step ? "flow" : null, entry_point: step ? "home" : null, flow_step: step || null,
      reading_id: null, created_at: new Date(step).toISOString(), ...overrides,
    };
  }
  const visit = event("page_view", 0);
  const quick = [
    event("quick_draw_flipped", 1), event("quick_analysis_viewed", 2),
    event("reading_started", 3), event("reading_failed", 4),
    event("reading_completed", 5, { reading_id: "r" }),
    event("reading_result_viewed", 6, { reading_id: "r" }),
    event("feedback_submitted", 7, { reading_id: "r" }),
    event("share_image_generated", 8, { reading_id: "r" }),
    event("share_downloaded", 9, { reading_id: "r" }),
    event("share_completed", 10, { reading_id: "r" }),
  ];

  it("counts distinct sessions and ordered flows even when requests arrive out of order", () => {
    const summary = summarizeGrowthEvents([
      visit, ...quick.slice().reverse(), ...quick,
      ...quick.map((step) => ({ ...step, flow_id: "next", entry_point: "new" as const })),
      event("page_view", 0, { session_id: "other", utm_source: null }),
    ]);
    expect(summary.growthFunnel).toMatchObject({
      visits: 2, flippedSessions: 1, flips: 2, localViews: 2, failed: 2,
      readingStarts: 2, readingCompletions: 2, resultViews: 2, resultSessions: 1,
      feedbackSubmissions: 2, feedbackSessions: 1, images: 2, downloads: 2, shares: 2,
    });
    expect(summary.growthBySource.direct.visits).toBe(1);
    expect(summary.growthBySource.douyin.flips).toBe(2);
    expect(summary.growthByEntry.home.resultViews).toBe(1);
    expect(summary.growthByEntry.new.resultViews).toBe(1);
  });

  it("does not combine visits, flows, wrong reading IDs or views before completion", () => {
    const summary = summarizeGrowthEvents([
      visit, ...quick.slice(0, 3),
      event("reading_result_viewed", 4, { reading_id: "r" }),
      event("reading_completed", 5, { reading_id: "r" }),
      event("reading_result_viewed", 6, { reading_id: "history" }),
      event("reading_result_viewed", 7, { reading_id: "r", flow_id: "other" }),
      event("reading_result_viewed", 8, { reading_id: "r", session_id: "other" }),
      event("feedback_submitted", 9, { reading_id: "r" }),
    ]);
    expect(summary.growthFunnel).toMatchObject({
      readingCompletions: 1, resultViews: 0, feedbackSubmissions: 0, feedbackSessions: 0,
    });
  });

  it("excludes internal traffic, filters by landing source, and treats share arrivals separately", () => {
    const summary = summarizeGrowthEvents([
      visit, ...quick,
      event("page_view", 0, { session_id: "share", utm_source: "Share" }),
      event("page_view", 0, { session_id: "qa", utm_source: "audit_internal" }),
      event("page_view", 0, { session_id: "qa2", utm_source: "test_mobile" }),
    ], "share");
    expect(summary.availableSources).toEqual(["douyin", "share"]);
    expect(summary.excludedVisits).toBe(2);
    expect(summary.growthFunnel).toMatchObject({ visits: 1, shares: 0, readingStarts: 0 });
  });

  it("keeps old launch counts without fabricating exposure or counting ritual starts as flips", () => {
    const summary = summarizeGrowthEvents([
      visit,
      ...[quick[2], quick[4], quick[6]].map((step) => ({ ...step, entry_point: null, flow_step: null })),
      ...quick.slice(2, 5).map((step) => ({ ...step, flow_id: "full", entry_point: "ritual" as const })),
    ]);
    expect(summary.growthByEntry.legacy.feedbackSubmissions).toBe(1);
    expect(summary.growthFunnel).toMatchObject({
      visits: 1, readingStarts: 2, readingCompletions: 2, flips: 0, resultViews: 0, feedbackSessions: 0,
    });
  });
});

import { afterEach, describe, expect, it, vi } from "vitest";
import type { ReadingRequestPayload } from "@aethertarot/shared-types";
import { requestReading, ReadingRequestError } from "./reading-request";

const request: ReadingRequestPayload = {
  request_id: "00000000-0000-4000-8000-000000000096",
  question: "我想整理这周的安排。",
  spreadId: "single",
  drawnCards: [{ cardId: "star", isReversed: false, positionId: "focus" }],
  phase: "final",
  initial_reading_id: "initial-id",
  followup_answers: [{ question: "哪件事最花时间？", answer: "通勤。" }],
};

describe("requestReading", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("preserves phase, status, reason and quota time with no automatic retries", async () => {
    const fetch = vi.fn(async () => Response.json({
      error: {
        code: "rate_limited",
        message: "请稍后再试。",
        details: { reason: "ip_minute", retry_after_seconds: 12, phase: "initial" },
      },
    }, { status: 429 }));
    vi.stubGlobal("fetch", fetch);
    await expect(requestReading(request)).rejects.toMatchObject({
      name: "ReadingRequestError", phase: "final", code: "rate_limited",
      status: 429, reason: "ip_minute", retryAfterSeconds: 12,
    });
    expect(fetch).toHaveBeenCalledExactlyOnceWith("/api/reading", expect.objectContaining({
      method: "POST", body: JSON.stringify(request),
    }));
  });

  it.each([
    ["37", 37], ["-2", undefined], ["", undefined], ["bad", undefined],
    ["Mon, 01 Jun 2026 00:01:00 GMT", 60],
  ])("handles Retry-After %s from a non-JSON gateway error", async (header, expected) => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-06-01T00:00:00Z"));
    vi.stubGlobal("fetch", async () => new Response("Service unavailable", {
      status: 503, headers: { "Retry-After": header },
    }));
    await expect(requestReading(request)).rejects.toMatchObject({
      code: "provider_unavailable", retryAfterSeconds: expected, status: 503, phase: "final",
    });
  });

  it("keeps a hard stop and referrals separate from access failures", async () => {
    vi.stubGlobal("fetch", async () => Response.json({
      error: {
        code: "safety_intercept", message: "暂时停止。", intercept_reason: "专用提示",
        referral_links: ["https://example.test/support"],
      },
    }, { status: 403 }));
    await expect(requestReading(request)).rejects.toMatchObject({
      code: "safety_intercept", phase: "final", status: 403,
      interceptReason: "专用提示", referralLinks: ["https://example.test/support"],
    });
  });

  it.each([null, "not a reading", {
    reading_id: "wrong-id", reading_phase: "final", requires_followup: false,
    initial_reading_id: request.initial_reading_id,
  }])("rejects an incomplete success before it can reach history", async (value) => {
    vi.stubGlobal("fetch", async () => Response.json(value));
    await expect(requestReading(request)).rejects.toMatchObject({
      code: "generation_failed", phase: "final",
    });
  });

  it("keeps an incomplete sober check out of normal recovery", async () => {
    vi.stubGlobal("fetch", async () => Response.json({
      presentation_mode: "sober_anchor", sober_check: null,
    }));
    await expect(requestReading(request)).rejects.toMatchObject({
      reason: "safety_review_unavailable",
    });
  });

  it("recognizes an earlier server's safety error without exposing internal details", async () => {
    vi.stubGlobal("fetch", async () => Response.json({
      error: {
        code: "provider_unavailable", message: "审核失败",
        details: { purpose: "safety_output", subtype: "internal" },
      },
    }, { status: 503 }));
    const failure = await requestReading(request).catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(ReadingRequestError);
    expect(failure).toMatchObject({ reason: "safety_review_unavailable" });
    expect(JSON.stringify(failure)).not.toContain("internal");
  });

  it("does not mistake an identity change for a network error", async () => {
    const controller = new AbortController();
    controller.abort();
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(controller.signal.reason));
    await expect(requestReading(request, controller.signal)).rejects.toBe(controller.signal.reason);
  });

  it("distinguishes disconnection from waiting too long", async () => {
    vi.useFakeTimers();
    vi.stubGlobal("fetch", vi.fn()
      .mockRejectedValueOnce(new TypeError("offline"))
      .mockImplementationOnce((_url: string, init: RequestInit) => new Promise((_resolve, reject) => {
        init.signal?.addEventListener("abort", () => reject(init.signal?.reason));
      })));
    await expect(requestReading(request)).rejects.toMatchObject({
      code: "network_error", phase: "final", retryAfterSeconds: undefined,
    });
    const timeout = expect(requestReading(request)).rejects.toMatchObject({
      code: "timeout", phase: "final", retryAfterSeconds: undefined,
    });
    await vi.advanceTimersByTimeAsync(130_000);
    await timeout;
  });
});

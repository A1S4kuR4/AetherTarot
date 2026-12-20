import { describe, expect, it } from "vitest";
import { getReadingFailure, permitsLocalHint, permitsRetry } from "./reading-recovery";
import { ReadingRequestError } from "./reading-request";

describe("reading recovery", () => {
  it.each([
    ["rate_limited", "user_daily", "daily", true, true],
    ["token_limit_exceeded", "llm_daily_tokens", "daily", true, true],
    ["cost_limit_exceeded", undefined, "daily", true, true],
    ["rate_limited", "ip_minute", "rate", true, true],
    ["provider_unavailable", "safety_review_unavailable", "review", true, false],
    ["provider_unavailable", "queue_full", "busy", true, true],
    ["invalid_request", "snapshot_busy", "busy", true, true],
    ["invalid_request", "snapshot_unavailable", "expired", false, false],
    ["invalid_request", undefined, "invalid", false, false],
    ["unauthorized", undefined, "access", false, false],
    ["forbidden", undefined, "access", false, false],
    ["network_error", undefined, "network", true, true],
    ["timeout", undefined, "timeout", true, true],
    ["generation_failed", undefined, "service", true, true],
  ] as const)("handles %s (%s) as %s without exposing payloads", (code, reason, kind, retry, hint) => {
    const error = new ReadingRequestError(code, "initial", "sensitive", { reason });
    const failure = getReadingFailure(error, "initial");
    expect(failure).toEqual({ phase: "initial", kind, retryAt: null });
    expect(permitsRetry(failure)).toBe(retry);
    expect(permitsLocalHint(failure)).toBe(hint);
    expect(permitsLocalHint(getReadingFailure(error, "final"))).toBe(false);
  });

  it("persists a fixed deadline only when provided by the service", () => {
    const error = new ReadingRequestError("rate_limited", "final", "detail", { retryAfterSeconds: 60 });
    expect(getReadingFailure(error, "final", 1000)).toEqual({ phase: "final", kind: "rate", retryAt: 61_000 });
    expect(getReadingFailure(new Error("unknown"), "initial", 1000).retryAt).toBeNull();
  });
});

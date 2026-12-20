import type {
  ReadingErrorCode,
  ReadingPhase,
  ReadingRequestPayload,
  StructuredReading,
} from "@aethertarot/shared-types";
import { z } from "zod";
import { structuredReadingSchema } from "@/server/reading/schemas";
import {
  FetchJsonParseError,
  FetchJsonTimeoutError,
  fetchJsonWithTimeout,
} from "./fetch-json-with-timeout";

type RequestErrorCode = ReadingErrorCode | "timeout" | "network_error";

const errorSchema = z.object({
  code: z.enum([
    "invalid_request", "unauthorized", "forbidden", "rate_limited", "token_limit_exceeded",
    "cost_limit_exceeded", "provider_unavailable", "generation_failed", "safety_intercept",
  ]),
  message: z.string().optional().catch(undefined),
  details: z.object({
    reason: z.string().optional().catch(undefined),
    purpose: z.enum(["safety_input", "safety_output"]).optional().catch(undefined),
    retry_after_seconds: z.number().positive().optional().catch(undefined),
  }).optional().catch(undefined),
  intercept_reason: z.string().optional().catch(undefined),
  referral_links: z.array(z.string()).optional().catch(undefined),
});

export class ReadingRequestError extends Error {
  readonly status?: number;
  readonly reason?: string;
  readonly retryAfterSeconds?: number;
  readonly interceptReason?: string;
  readonly referralLinks?: string[];

  constructor(
    readonly code: RequestErrorCode,
    readonly phase: ReadingPhase,
    message: string,
    options: {
      status?: number;
      reason?: string;
      retryAfterSeconds?: number;
      interceptReason?: string;
      referralLinks?: string[];
    } = {},
  ) {
    super(message);
    this.name = "ReadingRequestError";
    this.status = options.status;
    this.reason = options.reason;
    this.retryAfterSeconds = options.retryAfterSeconds;
    this.interceptReason = options.interceptReason;
    this.referralLinks = options.referralLinks;
  }
}

function retryAfterSeconds(response: Response, seconds?: number) {
  if (seconds !== undefined) return Math.ceil(seconds);
  const header = response.headers.get("Retry-After")?.trim();
  if (!header) return undefined;
  if (/^\d+$/.test(header)) {
    const value = Number(header);
    return Number.isSafeInteger(value) && value > 0 ? value : undefined;
  }
  if (!header.endsWith(" GMT")) return undefined;
  const remaining = Date.parse(header) - Date.now();
  return remaining > 0 ? Math.ceil(remaining / 1_000) : undefined;
}

function fallbackCode(status: number): RequestErrorCode {
  if (status === 401) return "unauthorized";
  if (status === 403) return "forbidden";
  if (status === 429) return "rate_limited";
  if (status === 408 || status === 504) return "timeout";
  if (status >= 400 && status < 500) return "invalid_request";
  if (status >= 200 && status < 300) return "generation_failed";
  return "provider_unavailable";
}

function responseError(
  response: Response,
  phase: ReadingPhase,
  error?: z.infer<typeof errorSchema>,
) {
  return new ReadingRequestError(
    error?.code ?? fallbackCode(response.status),
    phase,
    error?.message ?? "暂时无法获取解读，请稍后再试。",
    {
      status: response.status,
      reason: error?.details?.purpose ? "safety_review_unavailable" : error?.details?.reason,
      retryAfterSeconds: retryAfterSeconds(response, error?.details?.retry_after_seconds),
      interceptReason: error?.intercept_reason,
      referralLinks: error?.referral_links,
    },
  );
}

// The caller owns the phase and the idempotency key, including after a lost response.
export async function requestReading(
  payload: ReadingRequestPayload,
  signal?: AbortSignal,
): Promise<StructuredReading> {
  const phase = payload.phase ?? "initial";
  const { response, payload: result } = await fetchJsonWithTimeout("/api/reading", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    timeoutMs: 130_000,
    timeoutMessage: "等待解读超时，请稍后重试。",
    signal,
  }).catch((error: unknown) => {
    if (signal?.aborted) throw error;
    if (error instanceof FetchJsonParseError) throw responseError(error.response, phase);
    if (error instanceof FetchJsonTimeoutError) {
      throw new ReadingRequestError("timeout", phase, error.message);
    }
    throw new ReadingRequestError("network_error", phase, "网络连接中断，请检查网络后重试。");
  });

  if (result && typeof result === "object" && "error" in result) {
    throw responseError(response, phase, errorSchema.safeParse(result.error).data);
  }
  if (!response.ok) throw responseError(response, phase);

  const reading = structuredReadingSchema.safeParse(result).data;
  const initialId = payload.initial_reading_id ?? payload.initial_reading?.reading_id;
  if (result && typeof result === "object" && "presentation_mode" in result &&
    result.presentation_mode === "sober_anchor" && !reading?.sober_check?.trim()) {
    throw new ReadingRequestError("generation_failed", phase, "缺少必要的确认内容，请稍后重试。", {
      reason: "safety_review_unavailable",
    });
  }
  if (!reading || reading.reading_phase !== phase
    || (phase === "final" && (reading.requires_followup || reading.initial_reading_id !== initialId))
    || (phase === "initial" && reading.initial_reading_id !== null)
    || (reading.requires_followup && !reading.follow_up_questions.length)) {
    throw new ReadingRequestError("generation_failed", phase, "解读结果不完整，请稍后再试。");
  }
  return reading;
}

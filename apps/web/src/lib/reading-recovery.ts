import { z } from "zod";
import type { ReadingPhase } from "@aethertarot/shared-types";
import { structuredReadingSchema } from "@/server/reading/schemas";
import { ReadingRequestError } from "./reading-request";
import type { RestoredReadingDraft } from "./reading-draft-storage";

export const DRAFT_LIFETIME_MS = 24 * 60 * 60 * 1_000;

const failureSchema = z.object({
  phase: z.enum(["initial", "final"]),
  kind: z.enum(["daily", "rate", "busy", "timeout", "network", "service", "review", "expired", "invalid", "access"]),
  retryAt: z.number().finite().nonnegative().nullable(),
});

export type ReadingFailure = z.infer<typeof failureSchema>;

export function getReadingFailure(error: unknown, phase: ReadingPhase, now = Date.now()): ReadingFailure {
  const { code, reason, retryAfterSeconds } = error instanceof ReadingRequestError
    ? error
    : new ReadingRequestError("generation_failed", phase, "");
  const retryAt = retryAfterSeconds && retryAfterSeconds > 0 && retryAfterSeconds < 86400 * 365
    ? now + retryAfterSeconds * 1_000
    : null;
  const failure = (kind: ReadingFailure["kind"]) => ({ phase, kind, retryAt });
  if (code === "unauthorized" || code === "forbidden") return failure("access");
  if (reason === "safety_review_unavailable" || code === "safety_intercept") return failure("review");
  if (reason === "snapshot_unavailable") return failure("expired");
  if (reason === "user_daily" || code === "token_limit_exceeded" || code === "cost_limit_exceeded") {
    return failure("daily");
  }
  if (["queue_full", "queue_timeout", "request_in_progress", "snapshot_busy"].includes(reason ?? "")) {
    return failure("busy");
  }
  if (code === "rate_limited") return failure("rate");
  if (code === "timeout" || reason === "timeout") return failure("timeout");
  if (code === "network_error") return failure("network");
  if (code === "invalid_request") return failure("invalid");
  return failure("service");
}

export function permitsRetry(failure: ReadingFailure) {
  return !["access", "invalid", "expired"].includes(failure.kind);
}

export function permitsLocalHint(failure: ReadingFailure) {
  return failure.phase === "initial" && permitsRetry(failure) && failure.kind !== "review";
}

// The stored initial reading is only for rendering. The server resolves the
// authoritative snapshot by ID and validates all answers on every submission.
const progressSchema = z.object({
  expiresAt: z.number().finite(),
  initial: structuredReadingSchema.nullable(),
  drafts: z.array(z.string()).max(3),
  finalRequest: z.object({ requestId: z.string().uuid(), signature: z.string() }).nullable(),
  failure: failureSchema.nullable(),
  priorCapsule: z.string().nullable(),
});

export type ReadingProgress = z.infer<typeof progressSchema>;

export function restoreProgress(value: unknown, draft: RestoredReadingDraft, now = Date.now()) {
  const result = progressSchema.safeParse(value);
  if (!result.success || result.data.expiresAt <= now || result.data.expiresAt > now + DRAFT_LIFETIME_MS) return null;
  const { initial, failure, drafts, finalRequest } = result.data;
  if (failure && failure.phase !== (initial ? "final" : "initial")) return null;
  if (!initial) return drafts.length || finalRequest ? null : result.data;
  if (!initial.requires_followup || initial.reading_phase !== "initial" ||
    initial.question.trim() !== draft.question || initial.spread.id !== draft.selectedSpread.id ||
    initial.agent_profile !== draft.agentProfile || drafts.length > initial.follow_up_questions.length ||
    initial.cards.length !== draft.drawnCards.length || !initial.cards.every((card, index) => {
      const drawn = draft.drawnCards[index];
      return drawn.card.id === card.card_id && drawn.positionId === card.position_id &&
        (drawn.isReversed ? "reversed" : "upright") === card.orientation;
    })) return null;
  return result.data;
}

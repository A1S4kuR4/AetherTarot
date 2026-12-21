import type { ReadingHistoryEntry } from "@aethertarot/shared-types";
import { QUICK_DRAW_QUESTION } from "./quickReadingFlow";

export type QuestionOrigin = ReadingHistoryEntry["questionOrigin"];

// A matching sentence alone is not evidence of who wrote it.
export function resolveQuestionOrigin(
  origin: unknown,
  question: string,
  isQuickDraw: boolean,
): QuestionOrigin {
  if (origin === "user") return "user";
  if (origin === "system" && isQuickDraw && question === QUICK_DRAW_QUESTION) return "system";
  return undefined;
}

export function historyQuestionOrigin(entry: ReadingHistoryEntry): QuestionOrigin {
  return resolveQuestionOrigin(
    entry.questionOrigin,
    entry.reading.question,
    entry.reading.agent_profile === "lite" &&
      entry.spreadId === "single" && entry.reading.spread.id === "single" &&
      entry.drawSource === "digital_random" && entry.drawnCards.length === 1,
  );
}

export function historyQuestionLabel(entry: ReadingHistoryEntry, quote = false) {
  const origin = historyQuestionOrigin(entry);
  if (origin === "system") return "当下之镜";
  return quote && origin === "user" ? `"${entry.reading.question}"` : entry.reading.question;
}

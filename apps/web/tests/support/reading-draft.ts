import { randomUUID } from "node:crypto";
import type { Page } from "@playwright/test";
import { getAllCards, getAllSpreads } from "@aethertarot/domain-tarot";

export async function prepareDraft(page: Page, expired = false) {
  const spread = getAllSpreads().find((s) => s.positions.length === 3)!;
  const cards = getAllCards();
  const snapshot = {
    version: 2, requestId: randomUUID(), threadId: randomUUID(), spreadId: spread.id,
    question: "如何整理这周的工作计划？", agentProfile: "standard", drawSource: "digital_random",
    drawnCards: spread.positions.map((p, i) => ({
      positionId: p.id, cardId: cards[i].id, isReversed: i === 1,
    })),
    ...(expired ? { progress: { expiresAt: 1, priorCapsule: null, drafts: [], finalRequest: null, failure: null, initial: null } } : {}),
  };
  await page.addInitScript((draft) => {
    if (sessionStorage.getItem("seeded")) return;
    sessionStorage.setItem("seeded", "true");
    sessionStorage.setItem("aether_tarot_active_reading_v1", JSON.stringify(draft));
    sessionStorage.setItem("aether_tarot_reading_draft_identity_v1", "guest");
  }, snapshot);
  await page.goto("/reading");
}

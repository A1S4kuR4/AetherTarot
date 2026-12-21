import type { AgentProfile, DrawnCard, Spread } from "@aethertarot/shared-types";

export const QUICK_DRAW_QUESTION = "我还不知道具体要问什么，请抽取我当下最需要看见的状态。";

export function getQuickReadingTarget(input = "") {
  const question = input.trim();
  return question
    ? { question, source: "user", path: "/reading" } as const
    : { question: QUICK_DRAW_QUESTION, source: "system", path: "/quick-reading" } as const;
}

interface QuickReadingStateInput {
  agentProfile: AgentProfile;
  selectedSpread: Spread | null;
  drawnCards: DrawnCard[];
}

export function isQuickReadingState({
  agentProfile,
  selectedSpread,
  drawnCards,
}: QuickReadingStateInput) {
  const singlePosition = selectedSpread?.positions[0];

  return (
    agentProfile === "lite"
    && selectedSpread?.id === "single"
    && selectedSpread.positions.length === 1
    && drawnCards.length === 1
    && drawnCards[0]?.positionId === singlePosition?.id
  );
}

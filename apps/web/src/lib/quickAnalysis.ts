import type { DrawnCard } from "@aethertarot/shared-types";
import { majorReadings } from "./quick-analysis/major";
import { wandsReadings } from "./quick-analysis/wands";
import { cupsReadings } from "./quick-analysis/cups";
import { swordsReadings } from "./quick-analysis/swords";
import { pentaclesReadings } from "./quick-analysis/pentacles";

export interface QuickAnalysis {
  core: string;
  keywords: string[];
  action: string;
}

type LocalPrompt = Pick<QuickAnalysis, "core" | "action">;
type CardPrompts = Record<"upright" | "reversed", LocalPrompt>;

const prompts = new Map<string, CardPrompts>(Object.entries({
  ...majorReadings,
  ...wandsReadings,
  ...cupsReadings,
  ...swordsReadings,
  ...pentaclesReadings,
}));

const neutralPrompt: LocalPrompt = {
  core: "先停一会儿，看看这张牌上有什么细节吸引了你的目光。",
  action: "可以把画面里的一处细节，和今天让你想起它的一件小事写在一起。",
};

export function buildLocalQuickAnalysis({ card, isReversed }: DrawnCard): QuickAnalysis {
  const orientation = isReversed ? "reversed" : "upright";
  const prompt = prompts.get(card.id)?.[orientation] ?? neutralPrompt;
  const keywords = isReversed ? card.reversedKeywords : card.uprightKeywords;

  return {
    core: prompt.core,
    keywords: keywords.slice(0, 3),
    action: prompt.action,
  };
}

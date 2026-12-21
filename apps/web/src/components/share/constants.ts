import { BRAND } from "@/lib/brand";

export type ShareMode = "minimal" | "summary";

export const SHARE_CARD_WIDTH = 600;
export const SHARE_CARD_HEIGHT = 900;
export const SHARE_CARD_PIXEL_RATIO = 2;
export const SHARE_SAFETY_NOTE_MAX_LENGTH = 180;

export const SHARE_MODE_LABELS: Record<ShareMode, string> = {
  minimal: "牌阵卡",
  summary: "解读摘要卡",
};

export const SHARE_MODE_DESCRIPTIONS: Record<ShareMode, string> = {
  minimal: "包含牌面、位置和主题，隐去问题和解读。",
  summary: "包含问题、牌阵、主题和解读摘要。",
};

export interface ContentBudget {
  maxQuestionLines: number;
  maxSynthesisLines: number;
  maxGuidanceCount: number;
}

export function getContentBudget(cardCount: number): ContentBudget {
  if (cardCount <= 3) {
    return { maxQuestionLines: 2, maxSynthesisLines: 4, maxGuidanceCount: 1 };
  }
  if (cardCount <= 7) {
    return { maxQuestionLines: 2, maxSynthesisLines: 4, maxGuidanceCount: 1 };
  }
  return { maxQuestionLines: 2, maxSynthesisLines: 4, maxGuidanceCount: 2 };
}

export const SHARE_FIXED_COPY = {
  brand: BRAND.shortName,
  brandKicker: `${BRAND.englishName} · READING FOLIO`,
  brandUrl: BRAND.domain,
  spreadKicker: "牌阵 · SPREAD",
  cardCountUnit: "张",
  positionUpright: "正位",
  positionReversed: "逆位",
  positionUprightShort: "正",
  positionReversedShort: "逆",
  themesLabel: "本次主题",
  questionLabel: "解读问题",
  synthesisLabel: "综合解读",
  guidanceLabel: "可以带走的思考",
  safetyLabel: "安全提醒",
  exportedLabel: "导出于",
  footerSlogan: "每张牌都是当下的镜子",
} as const;

import type { QuestionType } from "@aethertarot/shared-types";
import type { ReadingFeedbackLabel } from "@/lib/reading-feedback";

export const QUESTION_TYPE_LABELS: Record<QuestionType, string> = {
  relationship: "关系议题",
  career: "职业议题",
  self_growth: "自我成长",
  decision: "行动选择",
  other: "综合议题",
};

export const FEEDBACK_OPTIONS = [
  { label: "有帮助", value: "helpful" },
  { label: "太模板", value: "template_like" },
  { label: "太迎合", value: "too_agreeable" },
  { label: "没回答问题", value: "did_not_answer" },
] as const satisfies ReadonlyArray<{
  label: string;
  value: ReadingFeedbackLabel;
}>;

export type FeedbackLabel = ReadingFeedbackLabel;

export const READING_NAV_ITEMS = [
  { id: "reading-spread", label: "牌阵" },
  { id: "reading-quick", label: "核心" },
  { id: "reading-cards", label: "逐牌" },
  { id: "reading-synthesis", label: "综合" },
  { id: "reading-evidence", label: "依据" },
  { id: "reading-guidance", label: "思考" },
  { id: "reading-followup", label: "追问" },
  { id: "reading-radar", label: "能量" },
  { id: "reading-feedback", label: "反馈" },
  { id: "reading-notes", label: "手记" },
] as const;

export type ReadingNavItem = (typeof READING_NAV_ITEMS)[number];
export type ReadingSectionId = ReadingNavItem["id"];

const CHAPTER_NUMERALS = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"] as const;

export function getReadingChapterLabels(
  visibleSectionIds: readonly ReadingSectionId[],
): Partial<Record<ReadingSectionId, string>> {
  return Object.fromEntries(
    visibleSectionIds.map((id, index) => [id, CHAPTER_NUMERALS[index]]),
  ) as Partial<Record<ReadingSectionId, string>>;
}

export const LOADING_STAGES = [
  {
    delayMs: 0,
    title: "正在整理牌面线索…",
    detail: "等一会儿，想想刚才最吸引你的是哪个细节。",
  },
  {
    delayMs: 4500,
    title: "正在撰写解读…",
    detail: "解读会结合牌面的位置和方向，回应你此刻关心的事。",
  },
  {
    delayMs: 12000,
    title: "这次解读还需要一点时间…",
    detail: "如果等待超时，可以保留这次牌阵重试。",
  },
] as const;

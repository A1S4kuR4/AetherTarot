import { describe, expect, it, vi } from "vitest";
import type { DrawnCard, Spread, TarotCard } from "@aethertarot/shared-types";
import { QUICK_DRAW_QUESTION } from "./quickReadingFlow";
import {
  buildReadingDraftSnapshot,
  parseReadingDraftSnapshot,
  READING_DRAFT_STORAGE_KEY,
} from "@/lib/reading-draft-storage";

const spread: Spread = {
  id: "single",
  name: "单牌启示",
  englishName: "Single Card",
  description: "A focused single-card spread.",
  icon: "sparkles",
  positions: [
    {
      id: "core",
      name: "核心指引",
      description: "问题的核心能量。",
    },
  ],
};

const card: TarotCard = {
  id: "king-of-cups",
  name: "圣杯国王",
  englishName: "King of Cups",
  arcana: "minor",
  element: "water",
  description: "Mature emotional steadiness.",
  uprightKeywords: ["成熟情感", "包容"],
  reversedKeywords: ["情绪压抑"],
  symbolism: ["cup", "throne"],
  imageUrl: "/cardsV2/minor_cups_king.png",
};

const drawnCards: DrawnCard[] = [
  {
    positionId: "core",
    card,
    isReversed: false,
  },
];
const requestId = "00000000-0000-4000-8000-000000000001";

describe("reading draft storage", () => {
  it.each([
    [QUICK_DRAW_QUESTION, "system", "system"],
    [QUICK_DRAW_QUESTION, "user", "user"],
    [QUICK_DRAW_QUESTION, undefined, undefined],
    ["我想整理哪一件事？", "system", undefined],
  ] as const)("restores the explicit origin of %s (%s)", (question, questionOrigin, expected) => {
    const snapshot = buildReadingDraftSnapshot({
      requestId, question, questionOrigin, selectedSpread: spread, agentProfile: "lite",
      drawSource: "digital_random", drawnCards,
    });
    const restored = parseReadingDraftSnapshot(JSON.stringify(snapshot), {
      findSpreadById: () => spread,
      findCardById: () => card,
    });
    expect(restored?.question).toBe(question);
    expect(restored?.questionOrigin).toBe(expected);
  });

  it("uses a stable session storage key", () => {
    expect(READING_DRAFT_STORAGE_KEY).toBe("aether_tarot_active_reading_v1");
  });

  it("serializes only the active reading draft fields needed after reload", () => {
    const snapshot = buildReadingDraftSnapshot({
      requestId,
      question: "我最近在工作上需要看清什么？",
      selectedSpread: spread,
      agentProfile: "lite",
      drawSource: "digital_random",
      drawnCards,
    });

    expect(snapshot).toEqual({
      version: 2,
      requestId,
      threadId: requestId,
      question: "我最近在工作上需要看清什么？",
      spreadId: "single",
      agentProfile: "lite",
      drawSource: "digital_random",
      drawnCards: [
        {
          positionId: "core",
          cardId: "king-of-cups",
          isReversed: false,
        },
      ],
    });
  });

  it("restores spread and card objects from a saved active draft", () => {
    const snapshot = buildReadingDraftSnapshot({
      requestId,
      question: "我最近在工作上需要看清什么？",
      selectedSpread: spread,
      agentProfile: "lite",
      drawSource: "digital_random",
      drawnCards,
    });

    const restored = parseReadingDraftSnapshot(JSON.stringify(snapshot), {
      findSpreadById: (id) => (id === spread.id ? spread : undefined),
      findCardById: (id) => (id === card.id ? card : undefined),
    });

    expect(restored).toEqual({
      requestId,
      threadId: requestId,
      question: "我最近在工作上需要看清什么？",
      selectedSpread: spread,
      agentProfile: "lite",
      drawSource: "digital_random",
      drawnCards,
    });
  });

  it("rejects incomplete or stale active draft data", () => {
    const baseSnapshot = buildReadingDraftSnapshot({
      requestId,
      question: "我最近在工作上需要看清什么？",
      selectedSpread: spread,
      agentProfile: "lite",
      drawSource: "digital_random",
      drawnCards,
    });

    expect(parseReadingDraftSnapshot(null, {
      findSpreadById: () => spread,
      findCardById: () => card,
    })).toBeNull();

    expect(parseReadingDraftSnapshot(JSON.stringify({
      ...baseSnapshot,
      question: "   ",
      agentProfile: "standard",
    }), {
      findSpreadById: () => spread,
      findCardById: () => card,
    })).toBeNull();

    expect(parseReadingDraftSnapshot(JSON.stringify({
      ...baseSnapshot,
      drawnCards: [],
    }), {
      findSpreadById: () => spread,
      findCardById: () => card,
    })).toBeNull();

    expect(parseReadingDraftSnapshot(JSON.stringify(baseSnapshot), {
      findSpreadById: () => spread,
      findCardById: () => undefined,
    })).toBeNull();
  });

  it("restores a questionless lite single-card current-moment draft", () => {
    const snapshot = buildReadingDraftSnapshot({
      requestId,
      question: "",
      selectedSpread: spread,
      agentProfile: "lite",
      drawSource: "digital_random",
      drawnCards,
    });

    expect(parseReadingDraftSnapshot(JSON.stringify(snapshot), {
      findSpreadById: () => spread,
      findCardById: () => card,
    })).toMatchObject({
      question: "",
      agentProfile: "lite",
      selectedSpread: spread,
      drawnCards,
    });
  });

  describe("multi-card drafts", () => {
    const pair: Spread = {
      ...spread, id: "pair",
      positions: [spread.positions[0], { ...spread.positions[0], id: "second" }],
    };
    const another = { ...card, id: "queen-of-cups" };
    const first = { positionId: "core", cardId: card.id, isReversed: true };
    const second = { positionId: "second", cardId: another.id, isReversed: false };
    function restore(cards: typeof first[], version = 2) {
      return parseReadingDraftSnapshot(JSON.stringify({
        version, spreadId: pair.id, question: "这周如何分配时间？", agentProfile: "daily",
        drawSource: "offline_manual", drawnCards: cards,
      }), {
        findSpreadById: () => pair,
        findCardById: (id) => [card, another].find((item) => item.id === id),
      });
    }

    it.each([1, 2])("preserves valid v%i cards, positions and orientations", (version) => {
      expect(restore([first, second], version)).toMatchObject({
        agentProfile: "standard", drawSource: "offline_manual",
        drawnCards: [
          { positionId: first.positionId, card, isReversed: true },
          { positionId: second.positionId, card: another, isReversed: false },
        ],
      });
    });

    it.each([
      ["missing card", [first]],
      ["extra card", [first, second, first]],
      ["duplicate card", [first, { ...second, cardId: card.id }]],
      ["duplicate position", [first, { ...second, positionId: first.positionId }]],
      ["stale position", [first, { ...second, positionId: "removed" }]],
      ["wrong order", [second, first]],
    ] as const)("rejects %s before rendering or sending the draft", (_issue, cards) => {
      expect(restore([...cards])).toBeNull();
    });
  });

  it("restores legacy agent_profile aliases from drafts", () => {
    const baseSnapshot = buildReadingDraftSnapshot({
      requestId,
      question: "我最近在工作上需要看清什么？",
      selectedSpread: spread,
      agentProfile: "lite",
      drawSource: "digital_random",
      drawnCards,
    });

    const restored = parseReadingDraftSnapshot(JSON.stringify({
      ...baseSnapshot,
      agentProfile: "quick",
    }), {
      findSpreadById: () => spread,
      findCardById: () => card,
    });

    expect(restored?.agentProfile).toBe("lite");
  });

  it("safely falls back to standard for unknown agent_profile draft values", () => {
    const baseSnapshot = buildReadingDraftSnapshot({
      requestId,
      question: "我最近在工作上需要看清什么？",
      selectedSpread: spread,
      agentProfile: "lite",
      drawSource: "digital_random",
      drawnCards,
    });

    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});

    const restored = parseReadingDraftSnapshot(JSON.stringify({
      ...baseSnapshot,
      agentProfile: "expert-v2",
    }), {
      findSpreadById: () => spread,
      findCardById: () => card,
    });

    expect(restored?.agentProfile).toBe("standard");
    expect(warnSpy).toHaveBeenCalledWith(
      "[reading-draft-storage] unknown agent_profile in draft; falling back to",
      "standard",
      { valueType: "string" },
    );

    warnSpy.mockRestore();
  });
});

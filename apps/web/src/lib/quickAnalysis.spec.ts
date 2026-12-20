import { describe, expect, it } from "vitest";
import { getAllCards } from "@aethertarot/domain-tarot";
import { buildLocalQuickAnalysis } from "@/lib/quickAnalysis";

const deck = getAllCards();

function read(name: string, isReversed = false) {
  const card = deck.find((item) => item.name === name);
  if (!card) throw new Error(`Missing test card: ${name}`);
  return buildLocalQuickAnalysis({ positionId: "focus", card, isReversed });
}

describe("当下之镜", () => {
  it("has a distinct observation and action for all 156 orientations", () => {
    expect(deck).toHaveLength(78);
    const actions = new Set<string>();
    const observations = new Set<string>();
    for (const card of deck) {
      for (const isReversed of [false, true]) {
        const result = read(card.name, isReversed);
        const label = `${card.name}（${isReversed ? "逆位" : "正位"}）`;
        expect(result.core.startsWith(label)).toBe(true);
        const observation = result.core.slice(label.length).trim();
        expect(observation.length, label).toBeGreaterThan(15);
        expect(observation, label).not.toContain("先停一会儿，看看这张牌上");
        expect(result.action.length, label).toBeGreaterThan(10);
        expect(result.keywords).toEqual(
          (isReversed ? card.reversedKeywords : card.uprightKeywords).slice(0, 3),
        );
        expect(result.boundary).toContain("反思");
        expect(observation + result.action, label).not.toMatch(
          /能呼应|紧绷或失衡|的卡点上|命中注定|一定会|必然会|你必须|undefined/,
        );
        actions.add(result.action);
        observations.add(observation);
      }
    }
    expect(actions.size).toBe(156);
    expect(observations.size).toBe(156);
  });

  it("grounds actions in conflict, overload and recovery without urging imitation", () => {
    expect(read("宝剑五").action).not.toContain("呼应");
    expect(read("权杖十").action).toMatch(/分|帮|负|缓|推迟|交给|放下|少|减/);
    expect(read("圣杯五", true).core).not.toMatch(/卡点|失衡/);
    expect(read("宝剑四").core).toContain("暂停本身也是一种行动");
  });

  it("uses a neutral prompt when a card is unknown and optional details are missing", () => {
    const card = { ...deck[0], id: "unknown", uprightKeywords: [], description: "", symbolism: [] };
    const result = buildLocalQuickAnalysis({ positionId: "focus", card, isReversed: false });
    expect(result.keywords).toEqual([]);
    expect(result.action).toContain("画面");
    expect(result.core).not.toContain("undefined");
  });
});

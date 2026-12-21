import { describe, expect, it } from "vitest";
import { getContentBudget } from "./constants";

describe("getContentBudget", () => {
  it("fits four lines next to the tall single-card layout", () => {
    const budget = getContentBudget(3);
    expect(budget.maxQuestionLines).toBe(2);
    expect(budget.maxSynthesisLines).toBe(4);
    expect(budget.maxGuidanceCount).toBe(1);
  });

  it("reduces budget for 4-7 cards", () => {
    const budget = getContentBudget(7);
    expect(budget.maxQuestionLines).toBe(2);
    expect(budget.maxSynthesisLines).toBe(4);
    expect(budget.maxGuidanceCount).toBe(1);
  });

  it("uses the compact list budget for 8-10 cards", () => {
    const budget = getContentBudget(10);
    expect(budget.maxQuestionLines).toBe(2);
    expect(budget.maxSynthesisLines).toBe(4);
    expect(budget.maxGuidanceCount).toBe(2);
  });
});

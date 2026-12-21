import { describe, expect, it } from "vitest";
import { splitReadingSynthesis } from "./utils";

describe("splitReadingSynthesis", () => {
  const rest = "你更想弄清的，或许是这段关系里哪些需求一直没有被听见。";

  it.each([
    "“要不要离开？”并不是真正的问题。",
    "试着想想「当你说『这要多久？』时」的感受。",
    "先问自己（现在急吗？还是累了？）再做打算！",
    "问一问 (你想好了吗?) 自己。",
    '你说的"够了吗?"背后，也许藏着期待。',
    "  你看到了什么！？",
    "请你\n留意这组牌的变化。",
    "𠀀".repeat(64) + "。",
  ])("preserves the exact original offsets of %s", (lead) => {
    const body = "\n\n  " + rest + "\n";
    const value = lead + body;
    const result = splitReadingSynthesis(value);
    expect(result).toEqual({ lead, body });
    expect(result.lead + result.body).toBe(value);
  });

  it("accepts exactly 20 remaining letters or digits", () => {
    const lead = "看看眼前的线索。";
    const body = "一".repeat(10) + "，" + "2".repeat(10) + "。";
    expect(splitReadingSynthesis(lead + body)).toEqual({ lead, body });
  });

  it.each([
    "",
    "  ",
    "这是一段没有标点的解读",
    "今天可以给自己一些时间。",
    "今天可以给自己一些时间。慢慢来。",
    "起点。" + "字".repeat(19) + "！？  ",
    "起点。" + "字".repeat(20),
    "起点。 ！" + "字".repeat(20),
    "字".repeat(65) + "。" + rest,
    "“要不要离开？并不是真正的问题。" + rest,
    "起点。" + rest + "（留意这段",
    "起点。「提醒（留意」一下）。" + rest,
    "起点。" + rest + "」",
    "！？" + rest,
  ])("keeps the whole story and omits the lead for %s", (value) => {
    expect(splitReadingSynthesis(value)).toEqual({ lead: null, body: value });
  });
});

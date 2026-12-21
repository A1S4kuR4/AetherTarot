export function getPreferredScrollBehavior(): ScrollBehavior {
  if (
    typeof window !== "undefined"
    && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
  ) {
    return "auto";
  }
  return "smooth";
}

const closingMark = new Map([
  ["“", "”"], ["「", "」"], ["『", "』"], ["（", "）"], ["(", ")"], ['"', '"'],
]);

/** Split only at original string offsets. Both chapters together must preserve every character. */
export function splitReadingSynthesis(value: string) {
  const whole = { lead: null, body: value };
  const expected: string[] = [];
  let leadEnd = 0;
  let lastStop = 0;

  for (const match of value.matchAll(/[“”「」『』（）()"]|[。！？!?]+/gu)) {
    const mark = match[0];
    if (expected.at(-1) === mark) {
      expected.pop();
      continue;
    }
    const end = closingMark.get(mark);
    if (end) {
      expected.push(end);
      continue;
    }
    if (!/[。！？!?]/u.test(mark)) return whole; // Unmatched closing mark.
    if (expected.length > 0) continue;

    if (!leadEnd) {
      leadEnd = match.index + mark.length;
      const lead = value.slice(0, leadEnd).trim();
      if (Array.from(lead).length > 65 || !/[\p{L}\p{N}]/u.test(lead)) return whole;
    } else {
      lastStop = match.index;
    }
  }

  if (expected.length > 0 || !/[\p{L}\p{N}]/u.test(value.slice(leadEnd, lastStop))) return whole;
  const body = value.slice(leadEnd);
  if ((body.match(/[\p{L}\p{N}]/gu)?.length ?? 0) < 20) return whole;
  return { lead: value.slice(0, leadEnd), body };
}

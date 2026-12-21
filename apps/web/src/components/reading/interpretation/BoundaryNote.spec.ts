import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { BoundaryNote } from "./BoundaryNote";

describe("BoundaryNote", () => {
  it.each([undefined, null, "", " \n "])("omits the warning for %s", (safetyNote) => {
    expect(renderToStaticMarkup(createElement(BoundaryNote, { safetyNote }))).toBe("");
  });

  it("keeps a real safety note visible once in full", () => {
    const safetyNote = "先核实眼前的风险。可以向可信赖的人寻求支持。";
    const html = renderToStaticMarkup(createElement(BoundaryNote, { safetyNote }));
    expect(html).toContain('id="reading-boundary"');
    expect(html.split(safetyNote)).toHaveLength(2);
  });
});

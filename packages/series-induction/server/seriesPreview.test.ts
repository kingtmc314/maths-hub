import { describe, expect, it } from "vitest";
import katex from "katex";
import { termToLatexPreview } from "../client/src/lib/seriesTypes";
import { compileExpression, latexToExpression, safeReplaceLatexVar } from "./seriesMath";

// These round trips exercise the actual frontend formatter, not a lookalike.
describe("frontend previews preserve mathematical meaning", () => {
  it("keeps both partial-fraction factors inside the denominator with clean textbook grouping", () => {
    expect(termToLatexPreview("1/((2*r-1)*(2*r+1))")).toBe(
      "\\frac{1}{(2r-1)(2r+1)}"
    );
    expect(termToLatexPreview("r^2")).toBe("r^{2}");
    expect(termToLatexPreview("2*r-1")).toBe("2r-1");
  });
  it.each([
    "r",
    "r^2",
    "r^3",
    "r*(r+1)",
    "1/(r*(r+1))",
    "1/(r*(r+2))",
    "1/((2*r-1)*(2*r+1))",
    "2^r",
    "(r+1)/(r+2)",
    "-r^2",
    "(-r)^2",
    "2^(r+1)",
    "1/(r+1/(r+2))",
    "(r+1)/(r-1)",
    "2n+1",
    "n+1",
  ])("renders %s with an exact-value-preserving parse tree", expression => {
    const latex = termToLatexPreview(expression);
    expect(() =>
      katex.renderToString(latex, { throwOnError: true })
    ).not.toThrow();
    // Formula parsing restricts variables to n; substitute r by n safely without touching commands.
    const roundTrip = compileExpression(
      latexToExpression(safeReplaceLatexVar(latex, "r", "n")),
      "formula"
    );
    const original = compileExpression(expression);
    for (const n of [2, 5, 9]) {
      expect(
        roundTrip
          .evaluateExact({ n })
          .equals(original.evaluateExact({ r: n, n }))
      ).toBe(true);
    }
  });
  it.each([
    "1/(r*(r+",
    "r; r=4",
    "\\href{evil}{r}",
    "unknown(r)",
    "r".repeat(2001),
  ])(
    "does not invent a preview for incomplete or unsupported input %s",
    expression => {
      expect(termToLatexPreview(expression)).toBe("\\text{…}");
    }
  );
  it("keeps an empty input empty", () => {
    expect(termToLatexPreview("")).toBe("");
  });
});

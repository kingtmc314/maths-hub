import { describe, expect, it } from "vitest";
import { buildQuestionModel, evaluateQuestionExpression, parseQuestion } from "./questionImport";
import { MAX_QUESTION_FILE_BYTES, questionFileKind } from "./questionFiles";
import { dist2D, interiorAngle } from "./geometry";

const preview = (source: string) => buildQuestionModel(parseQuestion(source));
const codes = (source: string) => preview(source).issues.map(i => i.code);

describe("supported bilingual question notation", () => {
  it.each([
    "Triangle ABC: AB=3cm, BC=4cm, CA=5cm, angle ABC=90°. Right prism, height=5cm.",
    "三角形 ABC，AB=3cm，BC=4cm，CA=5cm，∠ABC=90°。直角柱，高=5cm。",
    "△ABC AB=3 BC=4 CA=5 ∠B=90 h=5 right prism",
  ])("builds the same explicitly conditioned right prism: %s", source => {
    const result = preview(source);
    expect(result.status).toBe("numeric");
    expect(result.model?.points).toHaveLength(3);
    expect(result.model?.solidType).toBe("prism");
    expect(result.model?.height).toBe(5);
    const p = result.model!.points;
    expect(dist2D(p[0], p[1])).toBeCloseTo(3);
    expect(dist2D(p[1], p[2])).toBeCloseTo(4);
    expect(dist2D(p[2], p[0])).toBeCloseTo(5);
    expect(interiorAngle(p[0], p[1], p[2])).toBeCloseTo(90);
  });
  it("builds a rectangle with shape-derived constraints", () => {
    const result = preview("rectangle ABCD AB=6 BC=4 right prism height=5");
    expect(result.status).toBe("numeric");
    expect(result.model?.sideExpressions).toEqual(["6", "4", "6", "4"]);
    expect(result.model?.angleExpressions).toEqual(["90", "90", "90", "90"]);
    expect(result.model?.points[2]).toMatchObject({ label: "C", x: 6, y: 4 });
  });
  it("builds square only from a stated square side", () => {
    expect(preview("square PQRS QR=7").model?.points).toHaveLength(4);
    expect(preview("square PQRS").model?.points).toEqual([]);
  });
  it("uses explicit coordinates in the stated label order", () => {
    const result = preview("triangle CAB A(0,0) B(3,0) C(0,4)");
    expect(result.model?.mode).toBe("coordinates");
    expect(result.model?.points.map(p => p.label)).toEqual(["C", "A", "B"]);
  });
  it("solves SAS in cyclic rather than opposite-side order", () => {
    const result = preview("triangle ABC AB=3 BC=4 angle B=90");
    expect(result.status).toBe("numeric");
    expect(dist2D(result.model!.points[2], result.model!.points[0])).toBeCloseTo(5);
  });
  it("solves ASA without inventing a scale", () => {
    expect(preview("triangle ABC AB=5 angle A=60 angle B=60").status).toBe("numeric");
    expect(preview("triangle ABC angle A=60 angle B=60 angle C=60").model?.points).toEqual([]);
  });
});

describe("conservative geometry validation", () => {
  it.each([
    ["triangle ABC AB=3 BA=4 BC=4 CA=5", "conflict"],
    ["triangle ABC AB=3 BC=4 CA=5 EF=2", "unknown-label"],
    ["rectangle ABCD AB=6 BC=4 AC=7", "unknown-label"],
    ["triangle ABC AB=1 BC=2 CA=3", "triangle-inequality"],
    ["triangle ABC AB=3 BC=4 CA=5 angle A=90", "no-triangle"],
    ["triangle ABC angle A=100 angle B=100", "angle-sum"],
    ["rectangle ABCD AB=6 BC=4 CD=7", "rectangle-sides"],
    ["square ABCD AB=6 BC=4", "square-sides"],
    ["rectangle ABCD AB=6 BC=4 angle A=80", "rectangle-angle"],
    ["triangle ABC A(0,0) B(3,0) C(0,4) AB=5", "coordinate-side"],
    ["triangle ABC A(0,0) B(3,0) C(0,4) angle B=90", "coordinate-angle"],
    ["triangle ABC A(0,0) B(1,0) C(2,0)", "degenerate"],
    ["polygon ABCD A(0,0) B(4,4) C(0,4) D(4,0)", "degenerate"],
    ["rectangle ABCD A(0,0) B(4,0) C(3,3) D(0,3)", "coordinate-shape"],
    ["triangle ABC A(0,0,0) B(3,0,1) C(0,4,0)", "nonhorizontal-base"],
    ["triangle ABA AB=3 BA=4", "labels"],
    ["triangle ABC AB=3mm BC=4cm CA=5cm", "mixed-units"],
    ["triangle ABC AB=sqrt(3) BC=4 CA=5", "unparsed-condition"],
    ["triangle ABC AB=3x BC=4 CA=5", "partial-expression"],
    ["triangle ABC AB=3√2 BC=4 CA=5", "partial-expression"],
    ["triangle ABC AB=3 BC=4 CA=5 AC>7", "inequality"],
  ])("rejects %s with %s", (source, code) => {
    expect(codes(source)).toContain(code);
    expect(preview(source).model).toBeNull();
  });
  it("deduplicates an equal reverse edge value", () => {
    expect(preview("triangle ABC AB=3 BA=3 BC=4 CA=5").status).toBe("numeric");
  });
  it("does not merge independent questions", () => {
    expect(codes("triangle ABC AB=3 BC=4 CA=5. triangle DEF DE=5 EF=6 FD=7")).toContain("multiple-questions");
  });
  it("keeps ambiguous SSA conditions without choosing an acute branch", () => {
    const result = preview("triangle ABC AB=10 BC=6 angle A=30");
    expect(result.status).toBe("incomplete");
    expect(result.issues.map(i => i.code)).toContain("ambiguous-ssa");
    expect(result.model?.points).toEqual([]);
    expect(result.model?.vertexLabels).toEqual(["A", "B", "C"]);
  });
  it("allows a uniquely determined SSA triangle", () => {
    expect(preview("triangle ABC AB=6 BC=10 angle A=30").status).toBe("numeric");
  });
  it("returns incomplete expressions without placeholder geometry", () => {
    const result = preview("triangle ABC AB=3");
    expect(result.status).toBe("incomplete");
    expect(result.model?.points).toEqual([]);
    expect(result.model?.sideExpressions).toEqual(["3", "", ""]);
  });
  it("never substitutes a default height", () => {
    const result = preview("triangle ABC AB=3 BC=4 CA=5 right prism");
    expect(result.status).toBe("numeric");
    expect(result.baseOnly).toBe(true);
    expect(result.model?.solidType).toBeNull();
    expect(result.model?.height).toBeNull();
  });
  it("does not invent general prism or pyramid positions", () => {
    for (const type of ["prism", "pyramid"]) {
      const result = preview(`triangle ABC AB=3 BC=4 CA=5 ${type} height=5`);
      expect(result.baseOnly).toBe(true);
      expect(result.model?.solidType).toBeNull();
    }
  });
  it("builds an explicitly centered pyramid", () => {
    expect(preview("triangle ABC AB=3 BC=4 CA=5 right pyramid height=5").model?.solidType).toBe("pyramid");
  });
});

describe("symbolic expressions and edits", () => {
  it("preserves k expressions without claiming solved points", () => {
    const result = preview("triangle ABC AB=3k BC=4k CA=5k right prism height=5");
    expect(result.status).toBe("symbolic");
    expect(result.model?.points).toEqual([]);
    expect(result.model?.mode).toBe("symbolic");
    expect(result.model?.sideExpressions).toEqual(["3k", "4k", "5k"]);
  });
  it("evaluates a specified numeric k without replacing expressions", () => {
    const result = preview("triangle ABC AB=3k BC=4k CA=5k k=2");
    expect(result.status).toBe("numeric");
    expect(result.model?.sideExpressions[0]).toBe("3k");
    expect(dist2D(result.model!.points[0], result.model!.points[1])).toBeCloseTo(6);
  });
  it("revalidates editable draft fields", () => {
    const draft = parseQuestion("triangle ABC AB=3 BC=4 CA=5 right prism height=5");
    expect(buildQuestionModel({ ...draft, heightExpression: "-1" }).model).toBeNull();
    expect(buildQuestionModel({ ...draft, sides: ["3", "4", "20"] }).model).toBeNull();
    expect(buildQuestionModel({ ...draft, heightExpression: "" }).baseOnly).toBe(true);
  });
  it.each([["2(k-1)", "4", 6], ["3k+1", "2", 7], ["2^3^2", "", 512], ["-2^2", "", -4], ["1/2", "", 0.5]])("safely evaluates %s", (expression, k, value) => {
    expect(evaluateQuestionExpression(expression as string, k as string)).toBe(value);
  });
  it.each(["alert(1)", "globalThis.x=1", "1;2", "1/0", "sqrt(3)", "1e3", "k", "constructor()"])("rejects unsupported or unresolved expression %s", raw => {
    expect(evaluateQuestionExpression(raw)).toBeNull();
  });
});

describe("explicit JSON schema", () => {
  it("imports rectangle schema", () => {
    const result = preview(JSON.stringify({ version: 1, labels: ["A", "B", "C", "D"], shape: "rectangle", sides: { AB: 6, BC: 4 }, solidType: "prism", rightSolid: true, height: 5 }));
    expect(result.model?.points).toHaveLength(4);
    expect(result.model?.solidType).toBe("prism");
  });
  it("imports same-frame apex coordinates and derives perpendicular height", () => {
    const result = preview(JSON.stringify({ labels: ["A", "B", "C"], points: [{ label: "A", x: 0, y: 0 }, { label: "B", x: 3, y: 0 }, { label: "C", x: 0, y: 4 }], solidType: "pyramid", apexLabel: "S", apex: { x: 0, y: 0, z: 5 } }));
    expect(result.model?.apexLabel).toBe("S");
    expect(result.model?.apexOverride).toEqual({ x: 0, y: 0, z: 5 });
    expect(result.model?.height).toBe(5);
  });
  it("rejects arrays/multiple question payloads and unknown fields", () => {
    expect(preview("[]").model).toBeNull();
    expect(preview('{"labels":["A","B","C"],"secret":1}').model).toBeNull();
  });
  it("requires full coordinates when an apex frame is provided", () => {
    expect(codes(JSON.stringify({ labels: ["A", "B", "C"], sides: { AB: 3, BC: 4, CA: 5 }, solidType: "pyramid", apex: { x: 1, y: 1, z: 5 } }))).toContain("apex-frame");
  });
  it("rejects an inconsistent apex height", () => {
    const source = JSON.stringify({ points: [{ label: "A", x: 0, y: 0 }, { label: "B", x: 3, y: 0 }, { label: "C", x: 0, y: 4 }], solidType: "pyramid", height: 7, apex: { x: 1, y: 1, z: 5 } });
    expect(codes(source)).toContain("apex-height-conflict");
  });
});

describe("local file validation", () => {
  it.each([["a.txt", "text"], ["a.JSON", "json"], ["a.PNG", "image"], ["a.jpeg", "image"], ["a.webp", "image"], ["a.pdf", "pdf"]])("accepts %s", (name, kind) => {
    expect(questionFileKind({ name, size: 10 })).toBe(kind);
  });
  it("rejects oversized, empty and unsupported files", () => {
    expect(() => questionFileKind({ name: "a.png", size: MAX_QUESTION_FILE_BYTES + 1 })).toThrow("10 MB");
    expect(() => questionFileKind({ name: "a.txt", size: 0 })).toThrow("empty");
    expect(() => questionFileKind({ name: "a.svg", size: 10 })).toThrow("Supported formats");
  });
});

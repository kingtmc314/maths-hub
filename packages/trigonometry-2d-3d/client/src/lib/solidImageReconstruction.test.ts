import { describe, expect, it } from "vitest";
import { z } from "zod";
import {
  solidImageAnalysisSchema,
  type SolidImageAnalysis,
} from "../../../shared/solidImage";
import { dist2D } from "./geometry";
import { reconstructSolidImage } from "./solidImageReconstruction";
import { evaluateQuestionExpression } from "./questionImport";
import { solvePolygon } from "./solver";

const length = (
  a: string,
  b: string,
  value: string,
  unit = "cm",
  confidence = 0.99
) => ({
  a,
  b,
  value,
  unit,
  evidence: `${a}${b}=${value} explicitly printed`,
  confidence,
});
const angle = (
  a: string,
  vertex: string,
  b: string,
  value: string,
  confidence = 0.99
) => ({
  a,
  vertex,
  b,
  value,
  evidence: `Angle ${a}${vertex}${b} explicitly marked`,
  confidence,
});
const relation = (
  kind: "perpendicular" | "parallel",
  first: string[],
  second: string[],
  confidence = 0.99
) => ({ kind, first, second, evidence: "Explicit relation mark", confidence });
const prism = (
  patch: Partial<SolidImageAnalysis> = {}
): SolidImageAnalysis => ({
  version: 1,
  solidKind: "prism",
  baseShape: "triangle",
  baseLabels: ["A", "B", "C"],
  topLabels: ["D", "E", "F"],
  apexLabel: null,
  rightPrism: true,
  apexLocation: "unknown",
  apexFootLabel: null,
  height: "6",
  parameterK: "",
  layoutEvidence:
    "Right triangular prism ABC-DEF; corresponding vertices paired in printed description",
  layoutConfidence: 0.99,
  lengths: [
    length("A", "B", "3"),
    length("B", "C", "4"),
    length("C", "A", "5"),
  ],
  angles: [],
  relations: [],
  dashedEdges: [],
  warnings: [],
  ...patch,
});
const cuboid = (patch: Partial<SolidImageAnalysis> = {}) =>
  prism({
    baseShape: "rectangle",
    baseLabels: ["A", "B", "C", "D"],
    topLabels: ["E", "F", "G", "H"],
    lengths: [length("A", "B", "3"), length("B", "C", "4")],
    ...patch,
  });
const pyramid = (patch: Partial<SolidImageAnalysis> = {}) =>
  prism({
    solidKind: "pyramid",
    rightPrism: false,
    topLabels: [],
    apexLabel: "S",
    apexLocation: "vertex",
    apexFootLabel: "A",
    height: "6",
    ...patch,
  });
const codes = (a: SolidImageAnalysis, confirmed = false) =>
  reconstructSolidImage(a, { confirmed }).issues.map(i => i.code);
const nullModel = (a: SolidImageAnalysis, code?: string) => {
  const result = reconstructSolidImage(a);
  expect(result.model).toBeNull();
  if (code) expect(result.issues.map(i => i.code)).toContain(code);
  expect(result.issues.length).toBeGreaterThan(0);
  expect(result.issues.every(i => Boolean(i.zh) && Boolean(i.en))).toBe(true);
  return result;
};

describe("strict coordinate-free analysis schema", () => {
  it("accepts the required contract and exposes a fully required JSON schema", () => {
    expect(solidImageAnalysisSchema.parse(prism())).toEqual(prism());
    const json = z.toJSONSchema(solidImageAnalysisSchema) as any;
    expect(json.additionalProperties).toBe(false);
    expect(new Set(json.required)).toEqual(
      new Set(Object.keys(json.properties))
    );
    for (const key of ["lengths", "angles", "relations", "dashedEdges"]) {
      expect(json.properties[key].items.additionalProperties).toBe(false);
      expect(new Set(json.properties[key].items.required)).toEqual(
        new Set(Object.keys(json.properties[key].items.properties))
      );
    }
  });
  it.each(Object.keys(prism()))(
    "requires property %s rather than supplying a default",
    key => {
      const payload: any = prism();
      delete payload[key];
      expect(solidImageAnalysisSchema.safeParse(payload).success).toBe(false);
      nullModel(payload, "image-schema");
    }
  );
  it.each([
    { solidKind: "cone" },
    { baseShape: "circle" },
    { layoutConfidence: 1.1 },
    { baseLabels: ["AA", "B", "C"] },
    { baseLabels: ["A'", "B", "C"] },
    { topLabels: ["d", "E", "F"] },
    { apexLabel: "SS" },
    { apexFootLabel: "A'" },
    { coordinates: [{ x: 0, y: 0, z: 0 }] },
    { points: [] },
    { lengths: [{ ...length("A", "B", "3"), x: 3 }] },
    {
      relations: [
        { ...relation("parallel", ["A", "B"], ["D", "E"]), kind: "equal" },
      ],
    },
  ])(
    "rejects illegal enum, labels, coordinates and unknown properties %j",
    patch => {
      nullModel({ ...prism(), ...patch } as any, "image-schema");
    }
  );
});

describe("explicit prism reconstruction", () => {
  it("preserves asymmetric triangle cyclic mapping and arbitrary nonalphabetical labels", () => {
    const a = prism({
      baseLabels: ["Q", "M", "Z"],
      topLabels: ["R", "P", "T"],
      lengths: [
        length("Q", "M", "5"),
        length("M", "Z", "6"),
        length("Z", "Q", "7"),
      ],
    });
    const result = reconstructSolidImage(a);
    const m = result.model!;
    expect(m.solidType).toBe("prism");
    expect(m.mode).toBe("coordinates");
    expect(m.vertexLabels).toEqual(["Q", "M", "Z"]);
    expect(m.points.map(p => p.label)).toEqual(["Q", "M", "Z"]);
    expect(m.topLabels).toEqual(["R", "P", "T"]);
    expect(m.height).toBe(6);
    expect(dist2D(m.points[0], m.points[1])).toBeCloseTo(5);
    expect(dist2D(m.points[1], m.points[2])).toBeCloseTo(6);
    expect(dist2D(m.points[2], m.points[0])).toBeCloseTo(7);
    expect(m.points[2].x).toBeCloseTo(3.8);
    expect(result.derivations.every(d => Boolean(d.en) && Boolean(d.zh))).toBe(
      true
    );
  });
  it("transfers top side measurements by index, not alphabetical or opposite-side order", () => {
    const result = reconstructSolidImage(
      prism({
        baseLabels: ["Q", "M", "Z"],
        topLabels: ["R", "P", "T"],
        lengths: [
          length("R", "P", "5"),
          length("P", "T", "6"),
          length("T", "R", "7"),
        ],
      })
    );
    expect(result.model?.sideExpressions).toEqual(["5", "6", "7"]);
    expect(
      result.derivations.filter(d => d.en.includes("top edge"))
    ).toHaveLength(3);
  });
  it("solves base SAS from explicit top angles and top lengths", () => {
    const result = reconstructSolidImage(
      prism({
        lengths: [length("D", "E", "3"), length("E", "F", "4")],
        angles: [angle("D", "E", "F", "90")],
      })
    );
    expect(result.model?.angleExpressions[1]).toBe("90");
    expect(
      dist2D(result.model!.points[2], result.model!.points[0])
    ).toBeCloseTo(5);
  });
  it("builds cuboid ABCD-EFGH with top labels preserved", () => {
    const result = reconstructSolidImage(
      cuboid({
        height: null,
        lengths: [
          length("E", "F", "3"),
          length("F", "G", "4"),
          length("D", "H", "6"),
        ],
      })
    );
    expect(result.model?.topLabels).toEqual(["E", "F", "G", "H"]);
    expect(result.model?.height).toBe(6);
    expect(result.model?.sideExpressions).toEqual(["3", "4", "3", "4"]);
    expect(result.model?.angleExpressions).toEqual(["90", "90", "90", "90"]);
    expect(result.model?.points[2]).toMatchObject({ x: 3, y: 4 });
  });
  it("preserves prime top labels", () => {
    const result = reconstructSolidImage(
      prism({
        topLabels: ["A'", "B'", "C'"],
        height: null,
        lengths: [...prism().lengths, length("B", "B'", "7")],
      })
    );
    expect(result.model?.topLabels).toEqual(["A'", "B'", "C'"]);
    expect(result.model?.height).toBe(7);
  });
  it("builds a square prism from one explicitly marked side", () => {
    const result = reconstructSolidImage(
      cuboid({ baseShape: "square", lengths: [length("G", "H", "7")] })
    );
    expect(result.model?.sideExpressions).toEqual(["7", "7", "7", "7"]);
  });
  it("uses explicit perpendicular base-edge relation as SAS, not dashed appearance", () => {
    const result = reconstructSolidImage(
      prism({
        lengths: [length("A", "B", "3"), length("B", "C", "4")],
        relations: [relation("perpendicular", ["A", "B"], ["B", "C"])],
      })
    );
    expect(result.model?.angleExpressions).toEqual(["", "90", ""]);
  });
  it.each([
    [prism({ height: null }), "image-missing-height"],
    [prism({ rightPrism: false }), "non-right-prism"],
    [prism({ topLabels: [] }), "top-labels"],
    [prism({ lengths: [length("A", "B", "3")] }), "image-incomplete-base"],
    [prism({ solidKind: "unknown" }), "unknown-solid"],
    [prism({ baseShape: "polygon" }), "unsupported-base"],
    [prism({ baseShape: "unknown" }), "unsupported-base"],
  ] as const)(
    "returns no model for incomplete or unsupported condition %#",
    (a, code) => {
      nullModel(a, code);
    }
  );
  it("does not derive a right-prism height from unspecified/default geometry", () => {
    nullModel(
      prism({ height: null, angles: [angle("A", "B", "E", "90")] }),
      "image-missing-height"
    );
  });
  it("does not choose an ambiguous SSA base", () => {
    nullModel(
      prism({
        lengths: [length("A", "B", "10"), length("B", "C", "6")],
        angles: [angle("B", "A", "C", "30")],
      }),
      "ambiguous-ssa"
    );
  });
});

describe("pyramid foot reconstruction", () => {
  it("puts S vertically above A, never the centroid", () => {
    const result = reconstructSolidImage(pyramid());
    expect(result.model?.apexLabel).toBe("S");
    expect(result.model?.mode).toBe("coordinates");
    expect(result.model?.apexOverride).toEqual({ x: 0, y: 0, z: 6 });
    expect(result.model?.solidType).toBe("pyramid");
    expect(result.model?.topLabels).toEqual([]);
  });
  it("puts arbitrary apex Q above a noninitial vertex with explicit vertical edge", () => {
    const result = reconstructSolidImage(
      pyramid({
        apexLabel: "Q",
        apexFootLabel: "C",
        height: null,
        lengths: [...prism().lengths, length("Q", "C", "8")],
      })
    );
    expect(result.model?.height).toBe(8);
    expect(result.model?.apexOverride?.x).toBe(result.model?.points[2].x);
    expect(result.model?.apexOverride?.y).toBe(result.model?.points[2].y);
    expect(result.model?.apexLabel).toBe("Q");
  });
  it("derives the mathematically unique positive height from a lateral edge and known vertex foot", () => {
    const result = reconstructSolidImage(
      pyramid({
        height: null,
        lengths: [...prism().lengths, length("S", "B", "5")],
      })
    );
    expect(result.model?.height).toBeCloseTo(4);
    expect(result.model?.apexOverride).toEqual({ x: 0, y: 0, z: 4 });
    expect(result.derivations.some(d => d.en.includes("h²=L²−r²"))).toBe(true);
  });
  it("centers an apex only when centroid is explicitly specified", () => {
    const result = reconstructSolidImage(
      pyramid({ apexLocation: "centroid", apexFootLabel: null })
    );
    const m = result.model!;
    expect(m.apexOverride?.x).toBeCloseTo(
      m.points.reduce((s, p) => s + p.x, 0) / 3
    );
    expect(m.apexOverride?.y).toBeCloseTo(
      m.points.reduce((s, p) => s + p.y, 0) / 3
    );
  });
  it("derives centered square pyramid height from one lateral edge", () => {
    const result = reconstructSolidImage(
      pyramid({
        baseShape: "square",
        baseLabels: ["A", "B", "C", "D"],
        apexLocation: "centroid",
        apexFootLabel: null,
        height: null,
        lengths: [length("A", "B", "6"), length("S", "A", "(34)^(1/2)")],
      })
    );
    expect(result.model?.height).toBeCloseTo(4);
    expect(result.model?.apexOverride?.x).toBe(3);
    expect(result.model?.apexOverride?.y).toBe(3);
  });
  it.each([
    [pyramid({ height: null }), "image-missing-height"],
    [
      pyramid({ apexLocation: "unknown", apexFootLabel: null }),
      "unknown-apex-foot",
    ],
    [pyramid({ apexFootLabel: null }), "apex-foot"],
    [pyramid({ apexFootLabel: "D" }), "apex-foot"],
    [pyramid({ apexLocation: "centroid" }), "apex-foot"],
    [pyramid({ apexLabel: null }), "apex-label"],
    [
      pyramid({ lengths: [...prism().lengths, length("S", "B", "2")] }),
      "image-lateral-height",
    ],
    [
      pyramid({
        height: null,
        lengths: [...prism().lengths, length("S", "B", "3")],
      }),
      "image-lateral-height",
    ],
  ] as const)(
    "rejects unsupported/incomplete apex configuration %#",
    (a, code) => {
      nullModel(a, code);
    }
  );
});

describe("all redundant and nonbase constraints are revalidated", () => {
  it("accepts correct redundant base/top/lateral/diagonal lengths", () => {
    const result = reconstructSolidImage(
      cuboid({
        lengths: [
          ...cuboid().lengths,
          length("C", "D", "3"),
          length("D", "A", "4"),
          length("E", "F", "3"),
          length("A", "E", "6"),
          length("C", "G", "6"),
          length("A", "C", "5"),
          length("A", "G", "61^(1/2)"),
        ],
      })
    );
    expect(result.model?.height).toBe(6);
  });
  it.each([
    [
      prism({ lengths: [...prism().lengths, length("D", "E", "4")] }),
      "image-conflict",
    ],
    [
      prism({ lengths: [...prism().lengths, length("B", "A", "4")] }),
      "image-conflict",
    ],
    [
      cuboid({ lengths: [...cuboid().lengths, length("A", "C", "6")] }),
      "image-length-conflict",
    ],
    [
      prism({ lengths: [...prism().lengths, length("A", "D", "7")] }),
      "image-height-conflict",
    ],
    [
      pyramid({ lengths: [...prism().lengths, length("S", "A", "7")] }),
      "image-height-conflict",
    ],
    [
      pyramid({
        height: null,
        lengths: [
          ...prism().lengths,
          length("S", "A", "4"),
          length("S", "B", "6"),
        ],
      }),
      "image-height-conflict",
    ],
    [
      cuboid({ lengths: [...cuboid().lengths, length("A", "G", "8")] }),
      "image-length-conflict",
    ],
    [prism({ angles: [angle("A", "B", "E", "60")] }), "image-angle-conflict"],
    [pyramid({ angles: [angle("S", "A", "B", "60")] }), "image-angle-conflict"],
    [cuboid({ angles: [angle("B", "A", "C", "90")] }), "image-angle-conflict"],
    [prism({ angles: [angle("D", "E", "F", "80")] }), "no-triangle"],
  ] as const)("rejects contradictory redundant condition %#", (a, code) => {
    nullModel(a, code);
  });
  it("accepts correct nonbase angles", () => {
    expect(
      reconstructSolidImage(
        prism({
          angles: [angle("A", "B", "E", "90"), angle("D", "E", "F", "90")],
        })
      ).model
    ).not.toBeNull();
    expect(
      reconstructSolidImage(pyramid({ angles: [angle("S", "A", "B", "90")] }))
        .model
    ).not.toBeNull();
  });
  it.each([
    { lengths: [...prism().lengths, length("A", "Z", "9")] },
    { angles: [angle("A", "B", "Z", "90")] },
    { relations: [relation("parallel", ["A", "B"], ["Z", "E"])] },
    { dashedEdges: [{ a: "A", b: "Z" }] },
  ])("does not silently drop outside labels %j", patch => {
    nullModel(prism(patch), "unknown-label");
  });
  it.each([
    { baseLabels: ["A", "A", "C"] },
    { topLabels: ["D", "D", "F"] },
    { topLabels: ["A", "E", "F"] },
    { lengths: [length("A", "A", "1")] },
    { angles: [angle("A", "A", "C", "90")] },
    { relations: [relation("parallel", ["A", "A"], ["D", "E"])] },
  ])("rejects duplicate/repeated labels %j", patch => {
    nullModel(prism(patch));
  });
  it("keeps dashed edges as metadata without assuming perpendicularity, length or confidence", () => {
    const a = prism({
      dashedEdges: [
        { a: "A", b: "C" },
        { a: "C", b: "F" },
      ],
    });
    const result = reconstructSolidImage(a);
    expect(result.model?.dashedEdges).toEqual(a.dashedEdges);
    expect(result.model?.sideExpressions).toEqual(["3", "4", "5"]);
    nullModel(
      prism({ height: null, dashedEdges: [{ a: "C", b: "F" }] }),
      "image-missing-height"
    );
  });
  it("preserves auxiliary dashed diagonals without converting them into constraints", () => {
    const result = reconstructSolidImage(
      cuboid({
        dashedEdges: [
          { a: "A", b: "G" },
          { a: "A", b: "C" },
        ],
      })
    );
    expect(result.model?.dashedEdges).toEqual([
      { a: "A", b: "G" },
      { a: "A", b: "C" },
    ]);
    expect(result.model?.height).toBe(6);
  });
});

describe("line and plane relation validation", () => {
  it("checks parallel lines/planes and perpendicular lines/planes and line-plane marks", () => {
    const result = reconstructSolidImage(
      cuboid({
        relations: [
          relation("parallel", ["A", "B"], ["H", "G"]),
          relation("parallel", ["A", "B", "C", "D"], ["E", "F", "G", "H"]),
          relation("perpendicular", ["A", "B"], ["A", "D"]),
          relation("perpendicular", ["A", "B", "F", "E"], ["A", "B", "C", "D"]),
          relation("perpendicular", ["A", "E"], ["A", "B", "C"]),
          relation("parallel", ["A", "B"], ["E", "F", "G"]),
        ],
      })
    );
    expect(result.model).not.toBeNull();
  });
  it("validates apex-foot perpendicular to base plane", () => {
    const result = reconstructSolidImage(
      pyramid({
        relations: [relation("perpendicular", ["A", "S"], ["A", "B", "C"])],
      })
    );
    expect(result.model).not.toBeNull();
  });
  it.each([
    relation("parallel", ["A", "B"], ["B", "C"]),
    relation("perpendicular", ["A", "B", "C"], ["E", "F", "G"]),
    relation("parallel", ["A", "B", "C"], ["A", "B", "F"]),
    relation("parallel", ["A", "E"], ["A", "B", "C"]),
    relation("perpendicular", ["A", "B"], ["E", "F", "G"]),
    relation("perpendicular", ["A", "B"], ["G", "H"]),
    relation("perpendicular", ["A", "B"], ["D", "H"]), // orthogonal but skew lines
    relation("parallel", ["A", "B"], ["B", "A"]), // coincident lines
    relation("parallel", ["A", "B", "C"], ["D", "C", "B"]), // coincident planes
    relation("parallel", ["A", "B"], ["A", "B", "C"]), // line contained in plane
  ])("rejects false relation %j", r => {
    nullModel(cuboid({ relations: [r] }), "image-relation-conflict");
  });
  it("rejects noncoplanar plane constraints", () => {
    nullModel(
      cuboid({
        relations: [
          relation("parallel", ["A", "B", "C", "G"], ["E", "F", "G"]),
        ],
      }),
      "image-invalid-plane"
    );
  });
  it("does not silently drop degenerate plane conditions", () => {
    // S is over A, so this still has three noncollinear vertices and is a plane.
    expect(
      reconstructSolidImage(
        pyramid({
          relations: [
            relation("perpendicular", ["A", "B", "S"], ["A", "B", "C"]),
          ],
        })
      ).model
    ).not.toBeNull();
  });
});

describe("confidence and explicit confirmation", () => {
  it.each([
    { layoutConfidence: 0.849 },
    { lengths: [...prism().lengths, length("D", "E", "3", "cm", 0.84)] },
    { angles: [angle("A", "B", "E", "90", 0.84)] },
    { relations: [relation("parallel", ["A", "B"], ["D", "E"], 0.84)] },
  ])("blocks numeric modeling for ANY low confidence field %j", patch => {
    const a = prism(patch);
    nullModel(a, "image-confirmation-required");
    expect(reconstructSolidImage(a, { confirmed: true }).model).not.toBeNull();
  });
  it("requires confidence even when low confidence redundant constraints are unnecessary to solve", () => {
    nullModel(
      prism({
        lengths: [...prism().lengths, length("A", "D", "6", "cm", 0.1)],
      }),
      "image-confirmation-required"
    );
  });
  it("allows the threshold 0.85", () => {
    expect(
      reconstructSolidImage(
        prism({
          layoutConfidence: 0.85,
          lengths: prism().lengths.map(l => ({ ...l, confidence: 0.85 })),
        })
      ).model
    ).not.toBeNull();
  });
  it("confirmation never overrides contradictions, unsupported geometry or missing information", () => {
    for (const a of [
      prism({ layoutConfidence: 0.1, rightPrism: false }),
      prism({ layoutConfidence: 0.1, height: null }),
      prism({
        layoutConfidence: 0.1,
        lengths: [...prism().lengths, length("A", "D", "8")],
      }),
    ]) {
      expect(reconstructSolidImage(a, { confirmed: true }).model).toBeNull();
    }
  });
  it("also asks confirmation for absent explicit shape/topology evidence", () => {
    nullModel(prism({ layoutEvidence: "" }), "image-confirmation-required");
  });
});

describe("numeric expressions and consistent units", () => {
  it("never returns numeric solid for unresolved k, even only in redundant constraints", () => {
    nullModel(
      prism({ lengths: [...prism().lengths, length("D", "E", "3k")] }),
      "unresolved-k"
    );
    nullModel(prism({ height: "k" }), "unresolved-k");
    nullModel(prism({ angles: [angle("A", "B", "E", "90k")] }), "unresolved-k");
  });
  it("evaluates specified k and preserves source expressions", () => {
    const result = reconstructSolidImage(
      prism({
        parameterK: "2",
        height: "3k",
        lengths: [
          length("A", "B", "3k"),
          length("B", "C", "4k"),
          length("C", "A", "5k"),
        ],
      })
    );
    expect(result.model?.parameterK).toBe("2");
    expect(result.model?.sideExpressions).toEqual(["3k", "4k", "5k"]);
    expect(
      dist2D(result.model!.points[0], result.model!.points[1])
    ).toBeCloseTo(6);
    expect(result.model?.height).toBe(6);
  });
  it.each(["sqrt(3)", "alert(1)", "1/0", "3cm", "3x", "", "0", "-1"])(
    "rejects unresolved/illegal/range expression %s",
    value => {
      nullModel(
        prism({ lengths: [...prism().lengths, length("A", "D", value)] })
      );
    }
  );
  it("rejects nonnumeric parameter k", () => {
    nullModel(prism({ parameterK: "two" }), "invalid-k");
  });
  it("rejects mixed units even in nonbase redundant length conditions", () => {
    nullModel(
      prism({ lengths: [...prism().lengths, length("D", "E", "3", "mm")] }),
      "mixed-units"
    );
  });
  it("accepts synonymous same units and dimensionless input", () => {
    expect(
      reconstructSolidImage(
        prism({
          lengths: [
            length("A", "B", "3", "cm"),
            length("B", "C", "4", "公分"),
            length("C", "A", "5", "厘米"),
          ],
        })
      ).model
    ).not.toBeNull();
    expect(
      reconstructSolidImage(
        prism({ lengths: prism().lengths.map(l => ({ ...l, unit: "" })) })
      ).model
    ).not.toBeNull();
  });
  it("does not execute or silently accept unknown units", () => {
    nullModel(
      prism({
        lengths: [length("A", "B", "3", "smoot"), ...prism().lengths.slice(1)],
      }),
      "unsupported-unit"
    );
  });
  it("rejects prototype property names rather than treating them as units", () => {
    nullModel(
      prism({
        lengths: [
          length("A", "B", "3", "constructor"),
          ...prism().lengths.slice(1),
        ],
      }),
      "unsupported-unit"
    );
  });
  it("never returns nonfinite computed volume from finite input expressions", () => {
    nullModel(
      cuboid({
        height: "10^300",
        lengths: [length("A", "B", "10^10"), length("B", "C", "10^10")],
      }),
      "image-numeric-range"
    );
  });
});

const triangle = (patch: Partial<SolidImageAnalysis> = {}): SolidImageAnalysis =>
  prism({
    solidKind: "triangle", topLabels: [], rightPrism: false, height: null,
    layoutEvidence: "Standalone triangle ABC, cyclic order explicitly printed",
    ...patch,
  });

describe("standalone triangle photo reconstruction", () => {
  it("extends the required version-1 coordinate-free schema with triangle", () => {
    expect(solidImageAnalysisSchema.parse(triangle())).toEqual(triangle());
    const json = z.toJSONSchema(solidImageAnalysisSchema) as any;
    expect(json.properties.solidKind.enum).toEqual(["triangle", "prism", "pyramid", "unknown"]);
    expect(json.properties.version.const).toBe(1);
    expect(Object.keys(json.properties)).toEqual(Object.keys(prism()));
  });
  it("solves SSS without a solid or height and retains original cyclic givens", () => {
    const a = triangle({ dashedEdges: [{ a: "A", b: "C" }] });
    const result = reconstructSolidImage(a);
    expect(result.issues.filter(i => i.severity === "error")).toEqual([]);
    expect(result.model).toMatchObject({
      mode: "constraints", solidType: null, height: null,
      sideExpressions: ["3", "4", "5"], angleExpressions: ["", "", ""],
      vertexLabels: ["A", "B", "C"], topLabels: [], dashedEdges: a.dashedEdges,
    });
    expect(JSON.parse(result.model!.source)).toEqual(a);
    expect(result.model!.points).toHaveLength(3);
    expect(result.model!.points.map(p => p.label)).toEqual(a.baseLabels);
    expect(dist2D(result.model!.points[0], result.model!.points[1])).toBeCloseTo(3);
    expect(dist2D(result.model!.points[1], result.model!.points[2])).toBeCloseTo(4);
    expect(dist2D(result.model!.points[2], result.model!.points[0])).toBeCloseTo(5);
    expect(result.model!.apexOverride).toBeNull();
    expect(result.model!.apexLabel).toBeUndefined();
  });
  it("solves SAS but does not backfill the missing original side or angles", () => {
    const result = reconstructSolidImage(triangle({
      lengths: [length("A", "B", "3"), length("B", "C", "4")],
      angles: [angle("A", "B", "C", "90")],
    }));
    expect(result.model?.sideExpressions).toEqual(["3", "4", ""]);
    expect(result.model?.angleExpressions).toEqual(["", "90", ""]);
    expect(dist2D(result.model!.points[2], result.model!.points[0])).toBeCloseTo(5);
  });
  it("solves ASA with one scale-giving side while retaining only original givens", () => {
    const result = reconstructSolidImage(triangle({
      lengths: [length("A", "B", "6")],
      angles: [angle("C", "A", "B", "30"), angle("A", "B", "C", "60")],
    }));
    expect(result.model?.sideExpressions).toEqual(["6", "", ""]);
    expect(result.model?.angleExpressions).toEqual(["30", "60", ""]);
    expect(dist2D(result.model!.points[0], result.model!.points[1])).toBeCloseTo(6);
    expect(result.model?.mode).toBe("constraints");
  });
  it("retains asymmetric, nonalphabetical cyclic mapping without opposite-side confusion", () => {
    const result = reconstructSolidImage(triangle({
      baseLabels: ["Q", "M", "Z"],
      lengths: [length("M", "Q", "5"), length("Z", "M", "6"), length("Q", "Z", "7")],
    }));
    expect(result.model?.vertexLabels).toEqual(["Q", "M", "Z"]);
    expect(result.model?.sideExpressions).toEqual(["5", "6", "7"]);
    expect(result.model?.points[2].x).toBeCloseTo(3.8);
    expect(result.model?.points.map(p => p.label)).toEqual(["Q", "M", "Z"]);
  });
  it("uses an explicit incident perpendicular mark as 90 at the shared vertex", () => {
    const a = triangle({
      lengths: [length("B", "A", "3"), length("C", "B", "4")],
      relations: [relation("perpendicular", ["B", "A"], ["C", "B"])],
    });
    const result = reconstructSolidImage(a);
    expect(result.model?.angleExpressions).toEqual(["", "90", ""]);
    expect(dist2D(result.model!.points[2], result.model!.points[0])).toBeCloseTo(5);
    expect(JSON.parse(result.model!.source).relations).toEqual(a.relations);
    expect(result.derivations.some(d => d.en.includes("shared vertex B"))).toBe(true);
  });
  it("revalidates every relation, refusing false, coincident and unsupported plane relations", () => {
    for (const r of [
      relation("parallel", ["A", "B"], ["B", "C"]),
      relation("parallel", ["A", "B"], ["B", "A"]),
      relation("perpendicular", ["A", "B"], ["B", "A"]),
    ]) nullModel(triangle({ relations: [r] }), "image-relation-conflict");
    nullModel(triangle({ relations: [relation("perpendicular", ["A", "B"], ["A", "B", "C"])] }), "triangle-unsupported-relation");
    nullModel(triangle({ angles: [angle("A", "B", "C", "80")], relations: [relation("perpendicular", ["A", "B"], ["C", "B"])] }), "image-conflict");
    nullModel(triangle({ lengths: [length("A", "B", "4"), length("B", "C", "4"), length("C", "A", "5")], relations: [relation("perpendicular", ["A", "B"], ["B", "C"])] }));
  });
  it("accepts equivalent reverse duplicate lengths/angles, keeps first spelling and all source rows", () => {
    const a = triangle({
      lengths: [...triangle().lengths, length("B", "A", "1+2", "厘米")],
      angles: [angle("A", "B", "C", "90"), angle("C", "B", "A", "45*2")],
    });
    const result = reconstructSolidImage(a);
    expect(result.model?.sideExpressions).toEqual(["3", "4", "5"]);
    expect(result.model?.angleExpressions).toEqual(["", "90", ""]);
    expect(JSON.parse(result.model!.source)).toEqual(a);
    nullModel(triangle({ lengths: [...triangle().lengths, length("B", "A", "4")] }), "image-conflict");
    nullModel(triangle({ angles: [angle("A", "B", "C", "90"), angle("C", "B", "A", "80")] }), "image-conflict");
  });
  it("accepts consistent aliases or dimensionless units without conversion guesses", () => {
    const a = triangle({ lengths: [length("A", "B", "3", "cm"), length("B", "C", "4", "公分"), length("C", "A", "5", "厘米")] });
    expect(reconstructSolidImage(a).model).not.toBeNull();
    expect(reconstructSolidImage(triangle({ lengths: triangle().lengths.map(l => ({ ...l, unit: "" })) })).model).not.toBeNull();
    nullModel(triangle({ lengths: [...triangle().lengths, length("B", "A", "3", "mm")] }), "mixed-units");
    nullModel(triangle({ lengths: [...triangle().lengths, length("B", "A", "3", "constructor")] }), "unsupported-unit");
  });
  it("refuses incomplete data, AAA with unknown scale and ambiguous SSA", () => {
    nullModel(triangle({ lengths: [length("A", "B", "3")] }), "image-incomplete-triangle");
    nullModel(triangle({ lengths: [], angles: [angle("B", "A", "C", "30"), angle("A", "B", "C", "60"), angle("A", "C", "B", "90")] }), "image-incomplete-triangle");
    nullModel(triangle({ lengths: [length("A", "B", "10"), length("B", "C", "6")], angles: [angle("B", "A", "C", "30")] }), "ambiguous-ssa");
  });
  it("accepts uniquely resolved SSA, but never accepts contradictory angle/side data", () => {
    expect(reconstructSolidImage(triangle({ lengths: [length("A", "B", "6"), length("B", "C", "10")], angles: [angle("B", "A", "C", "30")] })).model).not.toBeNull();
    nullModel(triangle({ angles: [angle("A", "B", "C", "60")] }), "no-triangle");
    nullModel(triangle({ lengths: [length("A", "B", "1"), length("B", "C", "2"), length("C", "A", "3")] }), "triangle-inequality");
    nullModel(triangle({ angles: [angle("B", "A", "C", "100"), angle("A", "B", "C", "90")] }), "angle-sum");
  });
  it("resolves explicit k, preserving expressions, and refuses any unresolved k row", () => {
    const a = triangle({ parameterK: "2", lengths: [length("A", "B", "3k"), length("B", "C", "4k"), length("C", "A", "5k")] });
    const result = reconstructSolidImage(a);
    expect(result.model?.parameterK).toBe("2");
    expect(result.model?.sideExpressions).toEqual(["3k", "4k", "5k"]);
    expect(dist2D(result.model!.points[0], result.model!.points[1])).toBeCloseTo(6);
    nullModel(triangle({ lengths: [...triangle().lengths, length("B", "A", "3k")] }), "unresolved-k");
    nullModel(triangle({ angles: [angle("A", "B", "C", "90k")] }), "unresolved-k");
    nullModel(triangle({ parameterK: "two" }), "invalid-k");
  });
  it.each([
    { layoutConfidence: 0.1 }, { layoutEvidence: "" },
    { lengths: [...triangle().lengths, length("B", "A", "3", "cm", 0.2)] },
    { angles: [angle("A", "B", "C", "90", 0.2)] },
    { relations: [relation("perpendicular", ["A", "B"], ["B", "C"], 0.2)] },
  ])("retains evidence and confidence gates for every triangle condition %j", patch => {
    const a = triangle(patch);
    nullModel(a, "image-confirmation-required");
    expect(reconstructSolidImage(a, { confirmed: true }).model).not.toBeNull();
  });
  it("confirmation cannot override missing scale, conflict or unsupported triangle topology", () => {
    for (const a of [triangle({ layoutConfidence: 0.1, lengths: [] }), triangle({ layoutConfidence: 0.1, height: "6" }), triangle({ layoutConfidence: 0.1, lengths: [...triangle().lengths, length("B", "A", "6")] })])
      expect(reconstructSolidImage(a, { confirmed: true }).model).toBeNull();
  });
  it.each([
    { topLabels: ["D", "E", "F"] }, { rightPrism: true }, { height: "6" }, { height: "" },
    { apexLabel: "S" }, { apexFootLabel: "A" }, { apexLocation: "vertex" }, { apexLocation: "centroid" },
  ] as Partial<SolidImageAnalysis>[])("never drops solid-only fields %j", patch => {
    nullModel(triangle(patch), "triangle-solid-fields");
  });
  it.each([
    { baseShape: "rectangle" }, { baseShape: "unknown" }, { baseShape: "polygon" },
    { baseLabels: ["A", "B", "C", "D"] }, { baseLabels: ["A", "A", "C"] },
  ] as Partial<SolidImageAnalysis>[])("requires exactly three distinct cyclic triangle labels %j", patch => {
    nullModel(triangle(patch), "image-labels");
  });
  it.each([
    { lengths: [...triangle().lengths, length("A", "H", "2")] },
    { angles: [angle("A", "H", "B", "90")] },
    { relations: [relation("perpendicular", ["A", "H"], ["B", "C"])] },
    { dashedEdges: [{ a: "A", b: "H" }] },
  ])("refuses helper vertices rather than dropping their conditions %j", patch => {
    nullModel(triangle(patch), "unknown-label");
  });
  it("gives clear issues for unsupported equality/root notation and unrepresented conditions", () => {
    nullModel(triangle({ lengths: [...triangle().lengths, length("B", "A", "BC")] }), "triangle-unsupported-equality");
    nullModel(triangle({ lengths: [...triangle().lengths, length("B", "A", "sqrt(9)")] }), "triangle-unsupported-root");
    nullModel(triangle({ lengths: [...triangle().lengths, length("B", "A", "√9")] }), "triangle-unsupported-root");
    nullModel(triangle({ warnings: ["Unsupported equal-side marks and auxiliary vertex H cannot be represented"] }), "triangle-unsupported-condition");
    nullModel(triangle({ relations: [{ ...relation("parallel", ["A", "B"], ["B", "C"]), kind: "equal" } as any] }), "image-schema");
    const result = reconstructSolidImage(triangle({ lengths: [length("A", "B", "9^(1/2)"), length("B", "C", "4"), length("C", "A", "5")] }));
    expect(result.model?.sideExpressions[0]).toBe("9^(1/2)");
  });
  it("cannot turn dashed lines or warnings into metric assumptions", () => {
    nullModel(triangle({ lengths: [length("A", "B", "3"), length("B", "C", "4")], dashedEdges: [{ a: "A", b: "C" }] }), "image-incomplete-triangle");
    const result = reconstructSolidImage(triangle({ warnings: ["Review faint printed digits"] }));
    expect(result.model).not.toBeNull();
    expect(result.issues.map(i => i.code)).toContain("image-warning");
  });
});

describe("triangle photo inputs remain solver givens", () => {
  it.each([
    triangle(),
    triangle({ lengths: [length("A", "B", "3"), length("B", "C", "4")], angles: [angle("A", "B", "C", "90")] }),
    triangle({ lengths: [length("A", "B", "6")], angles: [angle("C", "A", "B", "30"), angle("A", "B", "C", "60")] }),
    triangle({ lengths: [length("A", "B", "3"), length("B", "C", "4")], relations: [relation("perpendicular", ["A", "B"], ["B", "C"])] }),
    triangle({ parameterK: "2", lengths: [length("A", "B", "3k"), length("B", "C", "4k"), length("C", "A", "5k")] }),
  ])("produces solvePolygon sine/cosine/angle-sum steps from unfilled input arrays %#", a => {
    const model = reconstructSolidImage(a).model!;
    const result = solvePolygon(model.vertexLabels!, model.sideExpressions.map(v => evaluateQuestionExpression(v, model.parameterK)), model.angleExpressions.map(v => evaluateQuestionExpression(v, model.parameterK)));
    expect(result.success).toBe(true);
    expect(result.steps.length).toBeGreaterThan(0);
    expect(result.steps.every(s => Boolean(s.latex))).toBe(true);
    expect(result.sides.map(s => s.state)).toEqual(model.sideExpressions.map(s => s ? "given" : "solved"));
    expect(result.angles.map(s => s.state)).toEqual(model.angleExpressions.map(s => s ? "given" : "solved"));
  });
  it.each(["AB and BC carry equality tick marks", "Triangle is isosceles", "輔助點 H 的条件未能編碼", "相等標記", "√3 printed but unencoded"])("does not silently discard mathematical warning %s", warning => {
    nullModel(triangle({ warnings: [warning] }), "triangle-unsupported-condition");
  });
  it.each([
    { lengths: [...triangle().lengths, length("A", "A", "1")] },
    { angles: [angle("A", "A", "C", "30")] },
    { relations: [relation("perpendicular", ["A", "A"], ["B", "C"])] },
    { dashedEdges: [{ a: "A", b: "A" }] },
  ])("rejects repeated endpoints in every supplied condition %j", patch => {
    nullModel(triangle(patch), "repeated-label");
  });
  it.each(["", "0", "-1", "1/0", "alert(1)", "3cm"])("rejects invalid or nonpositive triangle expression %s", value => {
    nullModel(triangle({ lengths: [...triangle().lengths, length("B", "A", value)] }));
  });
  it("refuses finite inputs producing nonfinite triangle calculations", () => {
    nullModel(triangle({ lengths: [length("A", "B", "10^200"), length("B", "C", "10^200"), length("C", "A", "10^200")] }));
  });
});

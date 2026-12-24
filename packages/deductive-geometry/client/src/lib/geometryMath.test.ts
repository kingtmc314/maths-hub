import { describe, expect, it } from "vitest";
import {
  classifySSA,
  computePolygonMetrics,
  gcd,
  rationalizeScale,
  simplifyFraction,
  solveInversePolygon,
} from "./geometryMath";
import { P, angleSpan, rad } from "./geo";

describe("SSA ambiguous-case classifier", () => {
  it("classifies 0 solutions when opposite side r < altitude h", () => {
    // ∠A = 30°, AC = 220 => h = 110
    const res = classifySSA(30, 220, 85);
    expect(res.altitude).toBeCloseTo(110, 6);
    expect(res.count).toBe(0);
    expect(res.kind).toBe("none");
    expect(res.solutions).toHaveLength(0);
  });

  it("classifies 1 unique right-triangle solution when r = h (tangent)", () => {
    const res = classifySSA(30, 220, 110);
    expect(res.count).toBe(1);
    expect(res.kind).toBe("tangent");
    expect(res.solutions).toHaveLength(1);
    expect(res.solutions[0].angleB).toBeCloseTo(90, 6);
    expect(res.solutions[0].angleC).toBeCloseTo(60, 6);
    expect(res.solutions[0].abLength).toBeCloseTo(220 * Math.cos(rad(30)), 6);
  });

  it("classifies 2 non-congruent valid triangles when h < r < AC, both strictly on positive ray AB", () => {
    const res = classifySSA(30, 220, 160);
    expect(res.count).toBe(2);
    expect(res.kind).toBe("ambiguous");
    expect(res.solutions).toHaveLength(2);
    const [s1, s2] = res.solutions;
    // Strictly positive projection along ray AB
    expect(s1.abLength).toBeGreaterThan(0);
    expect(s2.abLength).toBeGreaterThan(s1.abLength);
    // One obtuse, one acute, supplementary at B
    expect(s1.angleB).toBeGreaterThan(90);
    expect(s2.angleB).toBeLessThan(90);
    expect(s1.angleB + s2.angleB).toBeCloseTo(180, 6);
    // Both triangles have interior angles summing to 180°
    expect(30 + s1.angleB + s1.angleC).toBeCloseTo(180, 6);
    expect(30 + s2.angleB + s2.angleC).toBeCloseTo(180, 6);
    expect(res.behindRayOffset).toBeNull();
  });

  it("classifies 1 unique solution when r >= AC and never includes a behind-ray intersection", () => {
    const atEqual = classifySSA(30, 220, 220);
    expect(atEqual.count).toBe(1);
    expect(atEqual.kind).toBe("unique-long");
    expect(atEqual.solutions).toHaveLength(1);
    expect(atEqual.solutions[0].abLength).toBeGreaterThan(0);
    expect(atEqual.behindRayOffset).toBeCloseTo(0, 6);

    const longer = classifySSA(30, 220, 250);
    expect(longer.count).toBe(1);
    expect(longer.kind).toBe("unique-long");
    expect(longer.solutions).toHaveLength(1);
    expect(longer.solutions[0].abLength).toBeGreaterThan(0);
    expect(longer.behindRayOffset).not.toBeNull();
    expect(longer.behindRayOffset!).toBeLessThan(0);
  });

  it("handles obtuse angles A >= 90° properly", () => {
    expect(classifySSA(110, 200, 180).count).toBe(0);
    expect(classifySSA(110, 200, 200).count).toBe(0);
    const valid = classifySSA(110, 200, 240);
    expect(valid.count).toBe(1);
    expect(valid.kind).toBe("unique-obtuse");
    expect(valid.solutions[0].abLength).toBeGreaterThan(0);
  });
});

describe("AtAPoint reflex angle sweep", () => {
  const ray = (o: [number, number], deg: number, len = 180): [number, number] => [
    o[0] + len * Math.cos(rad(deg)),
    o[1] + len * Math.sin(rad(deg)),
  ];

  it("sweeps -360° with zero overlap for acute, straight (180°), and reflex (>180°) third angles", () => {
    const O = P(380, 266);
    const cases: Array<[number, number, number]> = [
      [120, 130, 110], // c < 180
      [90, 90, 180],   // c === 180 boundary
      [50, 60, 250],   // c > 180 reflex!
      [35, 45, 280],   // deep reflex
    ];
    for (const [a, b, c] of cases) {
      const A = ray(O, 90);
      const B = ray(O, 90 - a);
      const C = ray(O, 90 - a - b);
      const spanA = angleSpan(O, A, B, a >= 180);
      const spanB = angleSpan(O, B, C, b >= 180);
      const spanC = angleSpan(O, C, A, c >= 180);
      expect(spanA.delta).toBeCloseTo(-a, 5);
      expect(spanB.delta).toBeCloseTo(-b, 5);
      expect(spanC.delta).toBeCloseTo(-c, 5);
      expect(spanA.delta + spanB.delta + spanC.delta).toBeCloseTo(-360, 5);
    }
  });
});

describe("Polygon metrics & Inverse Polygon Solver", () => {
  it("computes exact simplified fractions via GCD for arbitrary n >= 3 (no n <= 12 cap)", () => {
    expect(gcd(900, 7)).toBe(1);
    expect(gcd(360, 24)).toBe(24);

    const n7 = computePolygonMetrics(7);
    expect(n7.interiorSum).toBe(900);
    expect(n7.exteriorSum).toBe(360);
    expect(n7.eachInterior.isInteger).toBe(false);
    expect(n7.eachInterior.num).toBe(900);
    expect(n7.eachInterior.den).toBe(7);
    expect(n7.eachInterior.latex).toBe("\\frac{900^\\circ}{7}");
    expect(n7.eachExterior.latex).toBe("\\frac{360^\\circ}{7}");
    expect(n7.eachInterior.decimal + n7.eachExterior.decimal).toBeCloseTo(180, 9);

    const n18 = computePolygonMetrics(18);
    expect(n18.interiorSum).toBe(2880);
    expect(n18.eachInterior.plain).toBe("160°");
    expect(n18.eachExterior.plain).toBe("20°");

    const n24 = computePolygonMetrics(24);
    expect(n24.interiorSum).toBe(3960);
    expect(n24.eachInterior.plain).toBe("165°");
    expect(n24.eachExterior.plain).toBe("15°");

    const n36 = computePolygonMetrics(36);
    expect(n36.interiorSum).toBe(6120);
    expect(n36.eachInterior.plain).toBe("170°");
    expect(n36.eachExterior.plain).toBe("10°");

    const n100 = computePolygonMetrics(100);
    expect(n100.interiorSum).toBe(17640);
    expect(n100.eachInterior.latex).toBe("\\frac{882^\\circ}{5}");
    expect(n100.eachExterior.latex).toBe("\\frac{18^\\circ}{5}");
  });

  it("solves valid HKDSE inverse polygon queries across all 3 modes", () => {
    expect(solveInversePolygon("interior", 150)).toMatchObject({ valid: true, n: 12 });
    expect(solveInversePolygon("interior", 144)).toMatchObject({ valid: true, n: 10 });
    expect(solveInversePolygon("interior", 162)).toMatchObject({ valid: true, n: 20 });
    expect(solveInversePolygon("interior", 165)).toMatchObject({ valid: true, n: 24 });

    expect(solveInversePolygon("exterior", 20)).toMatchObject({ valid: true, n: 18 });
    expect(solveInversePolygon("exterior", 24)).toMatchObject({ valid: true, n: 15 });

    expect(solveInversePolygon("sum", 1800)).toMatchObject({ valid: true, n: 12 });
    expect(solveInversePolygon("sum", 2340)).toMatchObject({ valid: true, n: 15 });
  });

  it("rejects non-integer or out-of-range n with exact fractional diagnostics", () => {
    const badInt = solveInversePolygon("interior", 130);
    expect(badInt.valid).toBe(false);
    expect(badInt.n).toBeNull();
    expect(badInt.rawNFraction?.plain).toBe("36/5");
    expect(badInt.rawN).toBeCloseTo(7.2, 6);

    expect(solveInversePolygon("interior", 50).valid).toBe(false);
    expect(solveInversePolygon("interior", 180).valid).toBe(false);
    expect(solveInversePolygon("exterior", 50).valid).toBe(false);
    expect(solveInversePolygon("sum", 1000).valid).toBe(false);
  });
});

describe("Similar triangles exact rational scale ratios", () => {
  it("converts k = 1.4 to exact 7/5 and 1/k to 5/7 (never 1/1.4)", () => {
    const r = rationalizeScale(1.4);
    expect(r.kPlain).toBe("7/5");
    expect(r.kTex).toBe("\\frac{7}{5}");
    expect(r.invKPlain).toBe("5/7");
    expect(r.invKTex).toBe("\\frac{5}{7}");
    expect(r.ratioABtoDE).toBe("5 : 7");
    expect(r.areaRatioABtoDE).toBe("25 : 49");
    expect(r.relation).toBe("enlargement");
  });

  it("supports reductions (k < 1), congruence (k = 1), and enlargements (k > 1)", () => {
    const half = rationalizeScale(0.5);
    expect(half.kPlain).toBe("1/2");
    expect(half.invKPlain).toBe("2");
    expect(half.ratioABtoDE).toBe("2 : 1");
    expect(half.relation).toBe("reduction");

    const threeFifths = rationalizeScale(0.6);
    expect(threeFifths.kPlain).toBe("3/5");
    expect(threeFifths.invKPlain).toBe("5/3");
    expect(threeFifths.relation).toBe("reduction");

    const unit = rationalizeScale(1);
    expect(unit.kPlain).toBe("1");
    expect(unit.invKPlain).toBe("1");
    expect(unit.relation).toBe("congruent");

    const dbl = rationalizeScale(2);
    expect(dbl.kPlain).toBe("2");
    expect(dbl.invKPlain).toBe("1/2");
    expect(dbl.relation).toBe("enlargement");
  });

  it("simplifies decimal fractions cleanly", () => {
    const f = simplifyFraction(150, 210);
    expect(f.plain).toBe("5/7");
    expect(f.latex).toBe("\\frac{5}{7}");
  });
});

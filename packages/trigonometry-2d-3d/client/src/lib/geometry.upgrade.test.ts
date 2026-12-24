import { describe, expect, it } from "vitest";
import katex from "katex";
import {
  analyzeThreePerpendiculars,
  computeCenters,
  computeSolid,
  dihedralArcInfo,
  type NamedPoint,
} from "./geometry";
import { evaluateMathExpression, hasSymbolicK } from "./mathExpr";
import { splitTopLevelLatexLines } from "../components/KaTeXRenderer";

function dot(
  a: { x: number; y: number; z: number },
  b: { x: number; y: number; z: number }
): number {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

describe("safe math expression parser (mathExpr)", () => {
  it("evaluates radicals, constants, fractions, and trig in degrees", () => {
    expect(evaluateMathExpression("sqrt(3)")).toBeCloseTo(Math.sqrt(3), 10);
    expect(evaluateMathExpression("√2")).toBeCloseTo(Math.SQRT2, 10);
    expect(evaluateMathExpression("2*sqrt(3)")).toBeCloseTo(2 * Math.sqrt(3), 10);
    expect(evaluateMathExpression("2√3")).toBeCloseTo(2 * Math.sqrt(3), 10);
    expect(evaluateMathExpression("3/2")).toBeCloseTo(1.5, 10);
    expect(evaluateMathExpression("pi")).toBeCloseTo(Math.PI, 10);
    expect(evaluateMathExpression("2π")).toBeCloseTo(2 * Math.PI, 10);
    expect(evaluateMathExpression("sin(30)")).toBeCloseTo(0.5, 10);
    expect(evaluateMathExpression("cos(60)")).toBeCloseTo(0.5, 10);
    expect(evaluateMathExpression("tan(45)")).toBeCloseTo(1, 10);
    expect(evaluateMathExpression("cos(90)")).toBe(0);
    expect(evaluateMathExpression("(1 + sqrt(5)) / 2")).toBeCloseTo(
      (1 + Math.sqrt(5)) / 2,
      10
    );
  });

  it("supports symbolic parameter k and rejects unsafe/invalid expressions", () => {
    expect(hasSymbolicK("3k")).toBe(true);
    expect(evaluateMathExpression("3k")).toBeNull();
    expect(evaluateMathExpression("3k", { k: 4 })).toBe(12);
    expect(evaluateMathExpression("2(k-1)", { k: 5 })).toBe(8);
    expect(evaluateMathExpression("k*sqrt(2)", { k: 3 })).toBeCloseTo(
      3 * Math.SQRT2,
      10
    );
    expect(evaluateMathExpression("tan(90)")).toBeNull();
    expect(evaluateMathExpression("1/0")).toBeNull();
    expect(evaluateMathExpression("sqrt(-4)")).toBeNull();
    expect(evaluateMathExpression("alert(1)")).toBeNull();
    expect(evaluateMathExpression("process.exit(1)")).toBeNull();
    expect(evaluateMathExpression("")).toBeNull();
  });
});

describe("geometry.ts solid volume, outward normals, dihedral arms & centers", () => {
  it("computes pyramid volume using actual |apex.z - baseZ| even when baseZ is non-zero", () => {
    const elevatedSquare: NamedPoint[] = [
      { label: "A", x: 0, y: 0, z: 3 },
      { label: "B", x: 4, y: 0, z: 3 },
      { label: "C", x: 4, y: 4, z: 3 },
      { label: "D", x: 0, y: 4, z: 3 },
    ];
    // Pass stale height=5 while actual apex.z=9 gives perpendicular height |9 - 3| = 6
    const solid = computeSolid(elevatedSquare, "pyramid", 5, "V", {
      x: 2,
      y: 2,
      z: 9,
    });
    expect(solid.effectiveHeight).toBeCloseTo(6, 8);
    expect(solid.volume).toBeCloseTo((16 * 6) / 3, 8); // 32, NOT (16*5)/3 or (16*9)/3

    // Also test inverted apex below the base (z = -3 -> height | -3 - 3 | = 6)
    const inverted = computeSolid(elevatedSquare, "pyramid", 5, "V", {
      x: 2,
      y: 2,
      z: -3,
    });
    expect(inverted.effectiveHeight).toBeCloseTo(6, 8);
    expect(inverted.volume).toBeCloseTo(32, 8);
  });

  it("enforces consistent outward normals and identical dihedral angles for CW and CCW bases", () => {
    const ccwSquare: NamedPoint[] = [
      { label: "A", x: 0, y: 0 },
      { label: "B", x: 2, y: 0 },
      { label: "C", x: 2, y: 2 },
      { label: "D", x: 0, y: 2 },
    ];
    const cwSquare: NamedPoint[] = [...ccwSquare].reverse();

    // Regular square pyramid of base side 2 and height 1: base-to-lateral dihedral = arctan(1/1) = 45°
    const pyrCCW = computeSolid(ccwSquare, "pyramid", 1, "V");
    const pyrCW = computeSolid(cwSquare, "pyramid", 1, "V");

    // Check every face normal points strictly outward from interior (1, 1, 0.5)
    const interior = { x: 1, y: 1, z: 0.5 };
    for (const solid of [pyrCCW, pyrCW]) {
      for (const face of solid.faces) {
        const fc = face.vertices.reduce(
          (acc, v) => ({
            x: acc.x + v.x / face.vertices.length,
            y: acc.y + v.y / face.vertices.length,
            z: acc.z + v.z / face.vertices.length,
          }),
          { x: 0, y: 0, z: 0 }
        );
        const toFace = {
          x: fc.x - interior.x,
          y: fc.y - interior.y,
          z: fc.z - interior.z,
        };
        expect(dot(face.normal, toFace)).toBeGreaterThan(0);
      }
      // Base (0) vs every lateral face (1..4) must be 45°, never flipped to 135°
      for (let i = 1; i <= 4; i++) {
        expect(solid.dihedralMatrix[0][i]).toBeCloseTo(45, 6);
      }
    }
  });

  it("points dihedralArcInfo arms strictly inside both adjacent faces and perpendicular to shared edge", () => {
    const square: NamedPoint[] = [
      { label: "A", x: 0, y: 0 },
      { label: "B", x: 2, y: 0 },
      { label: "C", x: 2, y: 2 },
      { label: "D", x: 0, y: 2 },
    ];
    const pyr = computeSolid(square, "pyramid", 1, "V");
    const baseFace = pyr.faces[0];
    const latFace = pyr.faces[1];
    const info = dihedralArcInfo(baseFace, latFace)!;
    expect(info).not.toBeNull();
    expect(info.edgeDir).not.toBeNull();

    // Arms lie IN their respective face planes (orthogonal to face normals)
    expect(Math.abs(dot(info.armA, baseFace.normal))).toBeLessThan(1e-7);
    expect(Math.abs(dot(info.armB, latFace.normal))).toBeLessThan(1e-7);

    // Arms are perpendicular to the shared hinge edge
    expect(Math.abs(dot(info.armA, info.edgeDir!))).toBeLessThan(1e-7);
    expect(Math.abs(dot(info.armB, info.edgeDir!))).toBeLessThan(1e-7);

    // Arms point strictly INTO each face's interior (positive dot with centroid - arcCenter)
    const centA = { x: 1, y: 1, z: 0 };
    const centB = { x: 1, y: 1 / 3, z: 1 / 3 };
    expect(
      dot(info.armA, {
        x: centA.x - info.arcCenter.x,
        y: centA.y - info.arcCenter.y,
        z: centA.z - info.arcCenter.z,
      })
    ).toBeGreaterThan(0);
    expect(
      dot(info.armB, {
        x: centB.x - info.arcCenter.x,
        y: centB.y - info.arcCenter.y,
        z: centB.z - info.arcCenter.z,
      })
    ).toBeGreaterThan(0);

    // Angle between inward arms equals interior dihedral angle (45°)
    const armAngle =
      (Math.acos(Math.max(-1, Math.min(1, dot(info.armA, info.armB)))) * 180) /
      Math.PI;
    expect(armAngle).toBeCloseTo(45, 6);
    expect(info.angleDeg).toBeCloseTo(45, 6);
  });

  it("handles computeCenters gracefully for n=4 and n=5 polygons without bogus triangle-only centers", () => {
    // 1. Rectangle (n=4): cyclic, non-tangential, no orthocenter
    const rect: NamedPoint[] = [
      { label: "A", x: 0, y: 0 },
      { label: "B", x: 4, y: 0 },
      { label: "C", x: 4, y: 2 },
      { label: "D", x: 0, y: 2 },
    ];
    const rc = computeCenters(rect);
    expect(rc.centroid).toEqual({ x: 2, y: 1 });
    expect(rc.circumcenterExists).toBe(true);
    expect(rc.circumcenter!.x).toBeCloseTo(2, 6);
    expect(rc.circumcenter!.y).toBeCloseTo(1, 6);
    expect(rc.circumradius).toBeCloseTo(Math.sqrt(5), 6);
    expect(rc.incenterExists).toBe(false);
    expect(rc.incenter).toBeNull();
    expect(rc.orthocenterExists).toBe(false);
    expect(rc.orthocenter).toBeNull();
    expect(rc.eulerLine).toBeNull();

    // 2. Irregular pentagon (n=5): non-cyclic, non-tangential, no orthocenter, valid area centroid
    const pent: NamedPoint[] = [
      { label: "A", x: 0, y: 0 },
      { label: "B", x: 4, y: 0 },
      { label: "C", x: 5, y: 3 },
      { label: "D", x: 2, y: 5 },
      { label: "E", x: -1, y: 2 },
    ];
    const pc = computeCenters(pent);
    expect(pc.centroidExists).toBe(true);
    expect(Number.isFinite(pc.centroid.x)).toBe(true);
    expect(Number.isFinite(pc.centroid.y)).toBe(true);
    expect(pc.circumcenterExists).toBe(false);
    expect(pc.circumcenter).toBeNull();
    expect(pc.incenterExists).toBe(false);
    expect(pc.incenter).toBeNull();
    expect(pc.orthocenterExists).toBe(false);
    expect(pc.orthocenter).toBeNull();
    expect(pc.eulerLine).toBeNull();

    // 3. Regular pentagon (n=5): both cyclic and tangential, still no orthocenter
    const regPent: NamedPoint[] = Array.from({ length: 5 }, (_, i) => ({
      label: "ABCDE"[i],
      x: 2 * Math.cos((2 * Math.PI * i) / 5),
      y: 2 * Math.sin((2 * Math.PI * i) / 5),
    }));
    const rpc = computeCenters(regPent);
    expect(rpc.circumcenterExists).toBe(true);
    expect(rpc.circumradius).toBeCloseTo(2, 5);
    expect(rpc.incenterExists).toBe(true);
    expect(rpc.inradius).toBeCloseTo(2 * Math.cos(Math.PI / 5), 5);
    expect(rpc.orthocenterExists).toBe(false);
    expect(rpc.orthocenter).toBeNull();
  });

  it("guards Three Perpendiculars plane membership and emits valid KaTeX", () => {
    const square: NamedPoint[] = [
      { label: "A", x: 0, y: 0 },
      { label: "B", x: 4, y: 0 },
      { label: "C", x: 4, y: 4 },
      { label: "D", x: 0, y: 4 },
    ];
    const prism = computeSolid(square, "prism", 5);
    const baseFace = prism.faces[0];

    // Disjoint top edge A'B' vs base plane ABCD -> NOT applicable
    const disjoint = analyzeThreePerpendiculars(
      prism.topVerts3D[0],
      prism.topVerts3D[1],
      "A'",
      "B'",
      baseFace
    );
    expect(disjoint.applicable).toBe(false);
    expect(disjoint.status).toBe("disjoint");

    // In-plane edge AB vs base plane ABCD -> NOT applicable
    const inPlane = analyzeThreePerpendiculars(
      prism.baseVerts3D[0],
      prism.baseVerts3D[1],
      "A",
      "B",
      baseFace
    );
    expect(inPlane.applicable).toBe(false);
    expect(inPlane.status).toBe("in_plane");

    // Perpendicular lateral edge AA' vs base plane ABCD -> NOT slant
    const perp = analyzeThreePerpendiculars(
      prism.baseVerts3D[0],
      prism.topVerts3D[0],
      "A",
      "A'",
      baseFace
    );
    expect(perp.applicable).toBe(false);
    expect(perp.status).toBe("perpendicular");

    // Pyramid slant edge AV vs base plane ABCD -> APPLICABLE with valid KaTeX!
    const pyr = computeSolid(square, "pyramid", 4, "V");
    const slant = analyzeThreePerpendiculars(
      pyr.baseVerts3D[0],
      pyr.topVerts3D[0],
      "A",
      "V",
      pyr.faces[0]
    );
    expect(slant.applicable).toBe(true);
    expect(slant.status).toBe("applicable");
    expect(Math.abs(slant.oaDotN!)).toBeLessThan(1e-7);
    expect(slant.paLen! ** 2).toBeCloseTo(
      slant.poLen! ** 2 + slant.oaLen! ** 2,
      8
    );

    // Every generated KaTeX line must parse with throwOnError: true and use \overrightarrow
    for (const line of [...slant.latexStepsZh, ...slant.latexStepsEn]) {
      expect(() =>
        katex.renderToString(line, { throwOnError: true, strict: "ignore" })
      ).not.toThrow();
    }
    expect(slant.latexStepsEn.some((l) => l.includes("\\overrightarrow{VO}"))).toBe(
      true
    );
  });
});

describe("KaTeXRenderer top-level \\\\ splitter", () => {
  it("preserves \\begin{aligned}...\\end{aligned} and \\begin{cases}...\\end{cases} without breaking", () => {
    const aligned = "\\begin{aligned} a &= 3 \\\\ b &= 4 \\end{aligned}";
    const lines = splitTopLevelLatexLines(aligned);
    expect(lines).toEqual([aligned]);
    expect(() =>
      katex.renderToString(lines[0], {
        throwOnError: true,
        displayMode: true,
        strict: "ignore",
      })
    ).not.toThrow();

    const cases = "f(x) = \\begin{cases} x & x \\ge 0 \\\\ -x & x < 0 \\end{cases}";
    expect(splitTopLevelLatexLines(cases)).toEqual([cases]);
    expect(() =>
      katex.renderToString(cases, {
        throwOnError: true,
        displayMode: true,
        strict: "ignore",
      })
    ).not.toThrow();
  });

  it("splits only top-level \\\\ outside environments", () => {
    const mixed =
      "a^2 = b^2 + c^2 \\\\ \\begin{aligned} x &= 1 \\\\ y &= 2 \\end{aligned}";
    const lines = splitTopLevelLatexLines(mixed);
    expect(lines).toHaveLength(2);
    expect(lines[0]).toBe("a^2 = b^2 + c^2");
    expect(lines[1]).toBe("\\begin{aligned} x &= 1 \\\\ y &= 2 \\end{aligned}");
    for (const line of lines) {
      expect(() =>
        katex.renderToString(line, {
          throwOnError: true,
          displayMode: true,
          strict: "ignore",
        })
      ).not.toThrow();
    }
  });
});

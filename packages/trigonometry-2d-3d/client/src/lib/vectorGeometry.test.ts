import { describe, expect, it } from "vitest";
import { computeSolid, type Face3D, type NamedPoint, type Point3D } from "./geometry";
import {
  analyzePlanePair,
  getDisplayNormals,
  type PlanePairAnalysis,
  type PlaneVectorData,
  type VectorAngleChoice,
} from "./vectorGeometry";

type ValidResult = Extract<PlanePairAnalysis, { ok: true }>;

function point(x: number, y: number, z: number): Point3D {
  return { x, y, z };
}

function face(vertices: Point3D[], normal = point(99, 88, 77)): Face3D {
  return {
    name: "fixture",
    vertexLabels: vertices.map((_, i) => `V${i}`),
    vertices,
    type: "lateral",
    normal,
  };
}

const xy = face([point(0, 0, 0), point(1, 0, 0), point(0, 1, 0)]);
const tilted = face([point(0, 0, 0), point(1, 0, 0), point(0, 1, 1)]);
const xz = face([point(0, 0, 0), point(1, 0, 0), point(0, 0, 1)]);

function dot(a: Point3D, b: Point3D): number {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

function cross(a: Point3D, b: Point3D): Point3D {
  return point(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x);
}

function length(p: Point3D): number {
  return Math.hypot(p.x, p.y, p.z);
}

function valid(a = xy, b = tilted): ValidResult {
  const result = analyzePlanePair(a, b);
  expect(result.ok).toBe(true);
  if (!result.ok) throw new Error(`Unexpected invalid result: ${result.reason}`);
  return result;
}

function expectPoint(actual: Point3D, expected: Point3D, digits = 12): void {
  expect(actual.x).toBeCloseTo(expected.x, digits);
  expect(actual.y).toBeCloseTo(expected.y, digits);
  expect(actual.z).toBeCloseTo(expected.z, digits);
}

function transform(f: Face3D, scale: number, translation = point(0, 0, 0)): Face3D {
  return {
    ...f,
    vertices: f.vertices.map(p => point(
      scale * p.x + translation.x,
      scale * p.y + translation.y,
      scale * p.z + translation.z,
    )),
  };
}

function reversed(f: Face3D): Face3D {
  return { ...f, vertices: [...f.vertices].reverse(), vertexLabels: [...f.vertexLabels].reverse() };
}

function expectPlaneIdentities(plane: PlaneVectorData, source: Face3D): void {
  const [i, j, k] = plane.indices;
  expect(i).toBeLessThan(j);
  expect(j).toBeLessThan(k);
  expect(plane.origin).toEqual(source.vertices[i]);
  expect(plane.u).toEqual(point(
    source.vertices[j].x - source.vertices[i].x,
    source.vertices[j].y - source.vertices[i].y,
    source.vertices[j].z - source.vertices[i].z,
  ));
  expect(plane.v).toEqual(point(
    source.vertices[k].x - source.vertices[i].x,
    source.vertices[k].y - source.vertices[i].y,
    source.vertices[k].z - source.vertices[i].z,
  ));
  expectPoint(plane.normal, cross(plane.u, plane.v));
  expect(plane.magnitude).toBeCloseTo(length(plane.normal), 12);
  expect(length(plane.unit)).toBeCloseTo(1, 14);
  expect(dot(plane.unit, plane.u) / length(plane.u)).toBeCloseTo(0, 12);
  expect(dot(plane.unit, plane.v) / length(plane.v)).toBeCloseTo(0, 12);
  expectPoint(plane.unit, point(
    plane.normal.x / plane.magnitude,
    plane.normal.y / plane.magnitude,
    plane.normal.z / plane.magnitude,
  ));
}

function expectDisplayAngle(result: ValidResult, choice: VectorAngleChoice): void {
  const display = getDisplayNormals(result, choice);
  expect(display.first).toEqual(result.planeA.unit);
  expectPoint(display.second, point(
    display.secondSign * result.planeB.unit.x,
    display.secondSign * result.planeB.unit.y,
    display.secondSign * result.planeB.unit.z,
  ));
  expect(length(display.first)).toBeCloseTo(1, 14);
  expect(length(display.second)).toBeCloseTo(1, 14);
  const displayedDot = dot(display.first, display.second);
  if (choice === "acute") expect(displayedDot).toBeGreaterThanOrEqual(0);
  else expect(displayedDot).toBeLessThanOrEqual(0);
  expect(displayedDot).toBeCloseTo(Math.cos(display.angleDeg * Math.PI / 180), 14);
  const actualAngle = Math.acos(Math.max(-1, Math.min(1, displayedDot))) * 180 / Math.PI;
  expect(actualAngle).toBeCloseTo(display.angleDeg, 6);
  expect(display.angleDeg).toBe(choice === "acute" ? result.angleDeg : result.supplementDeg);
}

describe("analyzePlanePair vector method", () => {
  it("computes the exact z and (0,-1,1) normal fixture, without rounding before acos", () => {
    const result = valid();
    expect(result.planeA.indices).toEqual([0, 1, 2]);
    expect(result.planeB.indices).toEqual([0, 1, 2]);
    expect(result.planeA.normal).toEqual(point(0, 0, 1));
    expect(result.planeB.normal).toEqual(point(0, -1, 1));
    expect(result.planeA.magnitude).toBe(1);
    expect(result.planeB.magnitude).toBe(Math.SQRT2);
    expect(result.dot).toBe(1);
    expect(result.cosine).toBeCloseTo(1 / Math.SQRT2, 15);
    expect(result.angleDeg).toBeCloseTo(45, 12);
    expect(result.supplementDeg).toBeCloseTo(135, 12);
    expect(result.supplementDeg).toBe(180 - result.angleDeg);
    expectPlaneIdentities(result.planeA, xy);
    expectPlaneIdentities(result.planeB, tilted);
  });

  it("ignores stored face.normal even if it is zero or non-finite", () => {
    const result = valid(
      { ...xy, normal: point(0, 0, 0) },
      { ...tilted, normal: point(NaN, Infinity, -Infinity) },
    );
    expect(result.angleDeg).toBeCloseTo(45, 12);
    expect(result.planeA.normal).toEqual(point(0, 0, 1));
    expect(result.planeB.normal).toEqual(point(0, -1, 1));
  });

  it("chooses a robust noncollinear triple after leading collinear vertices", () => {
    const polygon = face([
      point(0, 0, 0), point(1, 0, 0), point(2, 0, 0), point(2, 1, 0), point(0, 1, 0),
    ]);
    const result = valid(polygon, tilted);
    expect(result.planeA.indices).toEqual([0, 2, 3]);
    expect(result.planeA.normal).toEqual(point(0, 0, 2));
    expect(result.angleDeg).toBeCloseTo(45, 12);
    expectPlaneIdentities(result.planeA, polygon);
  });

  it("allows repeated vertices and zero-length early edges when a plane still exists", () => {
    const polygon = face([
      point(0, 0, 0), point(0, 0, 0), point(1, 0, 0), point(0, 1, 0), point(0, 1, 0),
    ]);
    const result = valid(polygon, tilted);
    expect(result.planeA.indices).toEqual([0, 2, 3]);
    expectPlaneIdentities(result.planeA, polygon);
  });

  it("does not choose a barely noncollinear leading triple over a well-conditioned one", () => {
    const polygon = face([
      point(0, 0, 0), point(1, 0, 0), point(2, 1e-14, 0), point(0, 2, 0),
    ]);
    const result = valid(polygon, tilted);
    expect(result.planeA.indices).toEqual([0, 2, 3]);
    expect(result.planeA.normal).toEqual(point(0, 0, 4));
  });

  it("has a cross product perpendicular to both in-plane vectors for an oblique plane", () => {
    const oblique = face([point(3, -7, 4), point(5, -4, 8), point(2, -2, 6)]);
    const result = valid(oblique, tilted);
    expectPlaneIdentities(result.planeA, oblique);
    expectPlaneIdentities(result.planeB, tilted);
    expect(result.dot).toBeCloseTo(dot(result.planeA.normal, result.planeB.normal), 12);
    expect(result.cosine).toBeCloseTo(
      Math.abs(result.dot) / (result.planeA.magnitude * result.planeB.magnitude), 14,
    );
  });

  it.each([
    [true, false], [false, true], [true, true],
  ])("keeps 45/135 invariant under reversed winding: A=%s B=%s", (reverseA, reverseB) => {
    const result = valid(reverseA ? reversed(xy) : xy, reverseB ? reversed(tilted) : tilted);
    expect(result.angleDeg).toBeCloseTo(45, 12);
    expect(result.supplementDeg).toBeCloseTo(135, 12);
    expect(result.dot).toBe(reverseA === reverseB ? 1 : -1);
    expectDisplayAngle(result, "acute");
    expectDisplayAngle(result, "supplement");
  });

  it("is symmetric when the two faces are exchanged", () => {
    const a = valid(xy, tilted);
    const b = valid(tilted, xy);
    expect(b.planeA).toEqual(a.planeB);
    expect(b.planeB).toEqual(a.planeA);
    expect(b.dot).toBe(a.dot);
    expect(b.cosine).toBe(a.cosine);
    expect(b.angleDeg).toBe(a.angleDeg);
  });

  it.each([1e-60, 1e-12, 0.25, 7, 1e12, 1e60, -3])(
    "preserves the angle and normal scaling at uniform scale %s", scale => {
      const result = valid(transform(xy, scale), transform(tilted, scale));
      expect(result.angleDeg).toBeCloseTo(45, 12);
      expect(result.supplementDeg).toBeCloseTo(135, 12);
      expect(result.planeA.magnitude / (scale * scale)).toBeCloseTo(1, 14);
      expect(result.planeB.magnitude / (scale * scale)).toBeCloseTo(Math.SQRT2, 14);
      expect(result.dot / ((scale * scale) * (scale * scale))).toBeCloseTo(1, 14);
      expectDisplayAngle(result, "acute");
      expectDisplayAngle(result, "supplement");
    },
  );

  it("permits independent scale and translation, and planes with no shared vertices", () => {
    const result = valid(
      transform(xy, 2, point(1e12, -1e12, 1e12)),
      transform(tilted, 7, point(-91, 73, 125)),
    );
    expect(result.planeA.origin).toEqual(point(1e12, -1e12, 1e12));
    expect(result.planeA.normal).toEqual(point(0, 0, 4));
    expect(result.planeB.normal).toEqual(point(0, -49, 49));
    expect(result.dot).toBe(196);
    expect(result.angleDeg).toBeCloseTo(45, 12);
  });

  it("uses a normalized cosine and display sign even if the raw dot underflows", () => {
    const result = valid(transform(xy, 1e-100), transform(reversed(tilted), 1e-100));
    expect(result.dot === 0).toBe(true);
    expect(result.cosine).toBeCloseTo(Math.SQRT1_2, 14);
    expect(result.angleDeg).toBeCloseTo(45, 12);
    expect(getDisplayNormals(result, "acute").secondSign).toBe(-1);
    expectDisplayAngle(result, "acute");
    expectDisplayAngle(result, "supplement");
  });

  it("returns 90/90 for orthogonal planes", () => {
    const result = valid(xy, xz);
    expect(result.dot).toBe(0);
    expect(result.cosine).toBe(0);
    expect(result.angleDeg).toBe(90);
    expect(result.supplementDeg).toBe(90);
  });

  it.each([false, true])("returns 0/180 for parallel planes (antiparallel=%s)", reverseB => {
    const result = valid(xy, transform(reverseB ? reversed(xy) : xy, 3, point(7, 9, 11)));
    expect(result.dot).toBe(reverseB ? -9 : 9);
    expect(result.cosine).toBe(1);
    expect(result.angleDeg).toBe(0);
    expect(result.supplementDeg).toBe(180);
  });

  it("returns exactly 0/180 for identical oblique planes without snapping nearby angles", () => {
    const result = valid(tilted, tilted);
    expect(result.cosine).toBe(1);
    expect(result.angleDeg).toBe(0);
    expect(result.supplementDeg).toBe(180);
    const nearby = valid(xy, face([point(0, 0, 0), point(1, 0, 0), point(0, 1, 1e-6)]));
    expect(nearby.cosine).toBeLessThan(1);
    expect(nearby.angleDeg).toBeGreaterThan(0);
    expect(nearby.angleDeg).toBeCloseTo(Math.atan(1e-6) * 180 / Math.PI, 7);
  });

  it("does not mutate either face or its vertex order", () => {
    const a = structuredClone(xy);
    const b = structuredClone(tilted);
    const before = structuredClone({ a, b });
    const result = valid(a, b);
    getDisplayNormals(result, "supplement");
    expect({ a, b }).toEqual(before);
    result.planeA.origin.x = 100;
    result.planeA.u.x = 100;
    result.planeB.v.z = 100;
    expect({ a, b }).toEqual(before);
  });
});

describe("real prism and pyramid faces", () => {
  const square: NamedPoint[] = [
    { label: "A", x: -1, y: -1 }, { label: "B", x: 1, y: -1 },
    { label: "C", x: 1, y: 1 }, { label: "D", x: -1, y: 1 },
  ];

  it("computes prism base/top and lateral angles from their actual vertices", () => {
    const solid = computeSolid(square, "prism", 3, "P", null, ["E", "F", "G", "H"]);
    expect(valid(solid.faces[0], solid.faces[1]).angleDeg).toBe(0);
    expect(valid(solid.faces[0], solid.faces[2]).angleDeg).toBe(90);
    expect(valid(solid.faces[2], solid.faces[3]).angleDeg).toBe(90);
    for (const f of solid.faces) expectPlaneIdentities(valid(f, xy).planeA, f);
  });

  it("computes 45/135 for a unit-height square pyramid base and lateral face", () => {
    const solid = computeSolid(square, "pyramid", 1, "P");
    const result = valid(solid.faces[0], solid.faces[1]);
    // Base face.normal points down, whereas the raw vertex cross points up.
    expect(solid.faces[0].normal.z).toBe(-1);
    expect(result.planeA.unit.z).toBe(1);
    expect(result.angleDeg).toBeCloseTo(45, 12);
    expect(result.supplementDeg).toBeCloseTo(135, 12);
    for (const f of solid.faces) expectPlaneIdentities(valid(f, xy).planeA, f);
  });

  it("handles a freely positioned pyramid apex, not an assumed central apex", () => {
    const solid = computeSolid(square, "pyramid", 2, "P", point(-1, -1, 2));
    expect(valid(solid.faces[0], solid.faces[1]).angleDeg).toBe(90);
    expect(valid(solid.faces[0], solid.faces[4]).angleDeg).toBe(90);
    for (const f of solid.faces) {
      const result = valid(f, solid.faces[0]);
      expectPlaneIdentities(result.planeA, f);
      expectDisplayAngle(result, "acute");
      expectDisplayAngle(result, "supplement");
    }
  });

  it("validates an actual prism base whose first three vertices are collinear", () => {
    const base: NamedPoint[] = [
      { label: "A", x: 0, y: 0 }, { label: "B", x: 1, y: 0 },
      { label: "C", x: 2, y: 0 }, { label: "D", x: 2, y: 1 }, { label: "E", x: 0, y: 1 },
    ];
    const solid = computeSolid(base, "prism", 4);
    const result = valid(solid.faces[0], solid.faces[2]);
    expect(result.planeA.indices).toEqual([0, 2, 3]);
    expect(result.angleDeg).toBe(90);
  });
});

describe("invalid plane inputs and scale-relative validation", () => {
  it.each([
    [undefined, undefined], [undefined, xy], [xy, undefined],
  ])("reports missing-face (%s, %s)", (a, b) => {
    expect(analyzePlanePair(a, b)).toEqual({ ok: false, reason: "missing-face" });
  });

  it.each([
    { vertices: [] },
    { vertices: [point(0, 0, 0)] },
    { vertices: [point(0, 0, 0), point(1, 0, 0)] },
    { vertices: [point(3, 3, 3), point(3, 3, 3), point(3, 3, 3)] },
    { vertices: [point(0, 0, 0), point(1, 2, 3), point(2, 4, 6), point(-1, -2, -3)] },
  ])("rejects empty, short, coincident, or wholly collinear vertices %#", ({ vertices }) => {
    const invalid = face(vertices);
    expect(analyzePlanePair(invalid, xy)).toEqual({ ok: false, reason: "degenerate" });
    expect(analyzePlanePair(xy, invalid)).toEqual({ ok: false, reason: "degenerate" });
  });

  it.each([1e-12, 1, 1e12])("uses relative collinearity tolerance at scale %s", scale => {
    const nearlyLine = transform(face([point(0, 0, 0), point(1, 0, 0), point(2, 1e-14, 0)]), scale);
    expect(analyzePlanePair(nearlyLine, xy)).toEqual({ ok: false, reason: "degenerate" });
  });

  it.each([NaN, Infinity, -Infinity])("rejects non-finite coordinates %s, even on an unused vertex", value => {
    for (const coordinate of ["x", "y", "z"] as const) {
      const invalid = face([...xy.vertices, { ...point(0, 1, 0), [coordinate]: value }]);
      expect(analyzePlanePair(invalid, xy)).toEqual({ ok: false, reason: "non-finite" });
      expect(analyzePlanePair(xy, invalid)).toEqual({ ok: false, reason: "non-finite" });
    }
  });

  it("checks all vertices for coplanarity, not just the selected triple", () => {
    const invalid = face([...xy.vertices, point(1, 1, 0.01)]);
    expect(analyzePlanePair(invalid, tilted)).toEqual({ ok: false, reason: "non-planar" });
    expect(analyzePlanePair(tilted, invalid)).toEqual({ ok: false, reason: "non-planar" });
  });

  it.each([1e-12, 1, 1e12])("accepts sub-tolerance planar noise relative to size %s", scale => {
    const noisy = transform(face([
      point(0, 0, 0), point(1, 0, 0), point(1, 1, 0), point(0, 1, 5e-10),
    ]), scale);
    expect(analyzePlanePair(noisy, transform(xy, scale)).ok).toBe(true);
  });

  it.each([1e-12, 1, 1e12])("rejects above-tolerance nonplanarity relative to size %s", scale => {
    const warped = transform(face([
      point(0, 0, 0), point(1, 0, 0), point(1, 1, 0), point(0, 1, 1e-6),
    ]), scale);
    expect(analyzePlanePair(warped, xy)).toEqual({ ok: false, reason: "non-planar" });
  });

  it("does not make nonplanarity tolerance larger just because a face is far from the origin", () => {
    const warped = transform(face([
      point(0, 0, 0), point(1, 0, 0), point(1, 1, 0), point(0, 1, 0.001),
    ]), 1, point(1e12, -1e12, 1e12));
    expect(analyzePlanePair(warped, xy)).toEqual({ ok: false, reason: "non-planar" });
  });

  it("reports non-finite rather than NaN/Infinity when a required raw cross cannot be represented", () => {
    expect(analyzePlanePair(transform(xy, 1e200), xy)).toEqual({ ok: false, reason: "non-finite" });
  });

  it("reports non-finite rather than overflowing the required raw dot", () => {
    expect(analyzePlanePair(transform(xy, 1e80), transform(tilted, 1e80)))
      .toEqual({ ok: false, reason: "non-finite" });
  });

  it("avoids Infinity * 0 for orthogonal normals at huge but representable normal magnitudes", () => {
    const result = valid(transform(xy, 1e100), transform(xz, 1e100));
    expect(result.dot).toBe(0);
    expect(result.cosine).toBe(0);
    expect(result.angleDeg).toBe(90);
    expect(Number.isFinite(result.planeA.magnitude)).toBe(true);
    expect(Number.isFinite(result.planeB.magnitude)).toBe(true);
  });

  it("recovers a representable cross when overflowing products cancel", () => {
    const huge = face([
      point(0, 0, 0), point(1e155, 1e155, 1e155), point(1e155, 1e155, 1.01e155),
    ]);
    const result = valid(huge, xy);
    expect(Number.isFinite(result.planeA.magnitude)).toBe(true);
    expect(result.planeA.normal.x / 1e308).toBeCloseTo(1, 12);
    expect(result.planeA.normal.y / 1e308).toBeCloseTo(-1, 12);
    expect(result.planeA.normal.z).toBe(0);
    expect(result.angleDeg).toBe(90);
  });

  it("recovers a zero dot when overflowing positive and negative raw products cancel", () => {
    const otherTilt = face([point(0, 0, 0), point(1, 0, 0), point(0, -1, 1)]);
    const result = valid(transform(tilted, 1e100), transform(otherTilt, 1e100));
    expect(result.dot).toBe(0);
    expect(result.cosine).toBe(0);
    expect(result.angleDeg).toBe(90);
    expectDisplayAngle(result, "acute");
    expectDisplayAngle(result, "supplement");
  });

  it("rejects overflowing subtraction of otherwise finite extreme coordinates", () => {
    const invalid = face([point(-1e308, 0, 0), point(1e308, 0, 0), point(0, 1, 0)]);
    expect(analyzePlanePair(invalid, xy)).toEqual({ ok: false, reason: "non-finite" });
  });
});

describe("getDisplayNormals translated unit directions", () => {
  it.each(["acute", "supplement"] as const)("has dot/angle consistency for %s at 0,45,90,135,180", choice => {
    for (const b of [xy, reversed(xy), tilted, reversed(tilted), xz, reversed(xz)]) {
      expectDisplayAngle(valid(xy, b), choice);
    }
  });

  it("chooses opposite signs for acute and supplement when the raw dot is positive", () => {
    const result = valid();
    const acute = getDisplayNormals(result, "acute");
    const supplement = getDisplayNormals(result, "supplement");
    expect(acute.secondSign).toBe(1);
    expect(supplement.secondSign).toBe(-1);
    expectPoint(acute.second, point(0, -Math.SQRT1_2, Math.SQRT1_2));
    expectPoint(supplement.second, point(0, Math.SQRT1_2, -Math.SQRT1_2));
  });

  it("chooses opposite signs when the raw dot is negative", () => {
    const result = valid(xy, reversed(tilted));
    expect(result.dot).toBe(-1);
    expect(getDisplayNormals(result, "acute").secondSign).toBe(-1);
    expect(getDisplayNormals(result, "supplement").secondSign).toBe(1);
  });

  it("uses a deterministic orthogonal tie: keep B for acute, reverse B for supplement", () => {
    for (const b of [xz, reversed(xz)]) {
      const result = valid(xy, b);
      expect(getDisplayNormals(result, "acute").secondSign).toBe(1);
      expect(getDisplayNormals(result, "supplement").secondSign).toBe(-1);
      expect(getDisplayNormals(result, "acute").angleDeg).toBe(90);
      expect(getDisplayNormals(result, "supplement").angleDeg).toBe(90);
    }
  });

  it("draws unit directions rather than raw magnitude arrows or vertex positions", () => {
    const result = valid(
      transform(xy, 5, point(100, 200, 300)),
      transform(tilted, 9, point(-10, -20, -30)),
    );
    expect(result.planeA.magnitude).toBe(25);
    expect(result.planeB.magnitude).toBeCloseTo(81 * Math.SQRT2, 12);
    const display = getDisplayNormals(result, "acute");
    expect(display.first).toEqual(point(0, 0, 1));
    expectPoint(display.second, point(0, -Math.SQRT1_2, Math.SQRT1_2));
  });

  it("returns independent direction objects without changing the analysis", () => {
    const result = valid();
    const before = structuredClone(result);
    const display = getDisplayNormals(result, "supplement");
    display.first.z = 999;
    display.second.y = 999;
    expect(result).toEqual(before);
  });
});

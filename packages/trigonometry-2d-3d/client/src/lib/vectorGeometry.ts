import type { Face3D, Point3D } from "./geometry";

export type VectorAngleChoice = "acute" | "supplement";

export interface PlaneVectorData {
  /** Indices into the original face vertices, in ascending order. */
  indices: [number, number, number];
  origin: Point3D;
  u: Point3D;
  v: Point3D;
  /** The unnormalised cross product u × v, not the stored face.normal. */
  normal: Point3D;
  magnitude: number;
  unit: Point3D;
}

export type PlanePairAnalysis =
  | {
      ok: false;
      reason: "missing-face" | "degenerate" | "non-planar" | "non-finite";
    }
  | {
      ok: true;
      planeA: PlaneVectorData;
      planeB: PlaneVectorData;
      /** Signed dot product of the two unnormalised cross products. */
      dot: number;
      cosine: number;
      /** Smaller, unoriented plane angle, in [0, 90]. */
      angleDeg: number;
      /** 180 - angleDeg; this is not necessarily a solid's interior angle. */
      supplementDeg: number;
    };

type ValidPlanePair = Extract<PlanePairAnalysis, { ok: true }>;
type PlaneAnalysis =
  | { ok: true; plane: PlaneVectorData }
  | Extract<PlanePairAnalysis, { ok: false }>;

// Both tests are relative to the face's extent, never to its distance from the
// world origin. Nearly collinear faces have no numerically reliable normal.
const COLLINEAR_RELATIVE_TOLERANCE = 1e-12;
const PLANAR_RELATIVE_TOLERANCE = 1e-9;

function finitePoint(p: Point3D): boolean {
  return Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z);
}

function subtract(a: Point3D, b: Point3D): Point3D {
  return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
}

function divide(p: Point3D, divisor: number): Point3D {
  return { x: p.x / divisor, y: p.y / divisor, z: p.z / divisor };
}

function cross(a: Point3D, b: Point3D): Point3D {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  };
}

function dot(a: Point3D, b: Point3D): number {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

function magnitude(p: Point3D): number {
  // Math.hypot avoids overflowing/underflowing intermediate squared values.
  return Math.hypot(p.x, p.y, p.z);
}

function analyzePlane(face: Face3D): PlaneAnalysis {
  const { vertices } = face;
  // Validate every vertex, including vertices not used by the chosen triple.
  if (vertices.some(p => !finitePoint(p))) {
    return { ok: false, reason: "non-finite" };
  }
  if (vertices.length < 3) return { ok: false, reason: "degenerate" };

  const origin = vertices[0];
  const offsets = vertices.map(p => subtract(p, origin));
  if (offsets.some(p => !finitePoint(p))) {
    return { ok: false, reason: "non-finite" };
  }
  // Component extent remains finite even when a very large diagonal length
  // would overflow. Scaling before crossing makes the selection scale-invariant.
  const extent = offsets.reduce(
    (size, p) => Math.max(size, Math.abs(p.x), Math.abs(p.y), Math.abs(p.z)),
    0,
  );
  if (extent === 0) return { ok: false, reason: "degenerate" };
  const scaledOffsets = offsets.map(p => divide(p, extent));

  // Every noncollinear point set has a noncollinear triple containing vertex 0.
  // Choose its largest cross product, rather than trusting the first three
  // vertices (which may be repeated, collinear, or poorly conditioned).
  let indices: [number, number, number] = [0, 1, 2];
  let bestCross: Point3D = { x: 0, y: 0, z: 0 };
  let bestMagnitude = 0;
  for (let j = 1; j < vertices.length - 1; j++) {
    for (let k = j + 1; k < vertices.length; k++) {
      const candidate = cross(scaledOffsets[j], scaledOffsets[k]);
      const length = magnitude(candidate);
      if (length > bestMagnitude) {
        indices = [0, j, k];
        bestCross = candidate;
        bestMagnitude = length;
      }
    }
  }
  if (bestMagnitude <= COLLINEAR_RELATIVE_TOLERANCE) {
    return { ok: false, reason: "degenerate" };
  }

  const scaledUnit = divide(bestCross, bestMagnitude);
  if (scaledOffsets.some(p => Math.abs(dot(p, scaledUnit)) > PLANAR_RELATIVE_TOLERANCE)) {
    return { ok: false, reason: "non-planar" };
  }

  const u = offsets[indices[1]];
  const v = offsets[indices[2]];
  let normal = cross(u, v);
  // When individual products overflow before cancellation (or underflow),
  // rescale the already computed cross one factor at a time, not extent².
  if (!finitePoint(normal) || magnitude(normal) === 0) {
    normal = {
      x: (bestCross.x * extent) * extent,
      y: (bestCross.y * extent) * extent,
      z: (bestCross.z * extent) * extent,
    };
  }
  const length = magnitude(normal);
  // The public contract includes the raw cross product and its magnitude.
  // Fail explicitly if they cannot be represented as finite JS numbers.
  if (!finitePoint(normal) || !Number.isFinite(length)) {
    return { ok: false, reason: "non-finite" };
  }
  if (length === 0) return { ok: false, reason: "degenerate" };

  return {
    ok: true,
    plane: {
      indices,
      origin: { ...origin },
      u: { ...u },
      v: { ...v },
      normal,
      magnitude: length,
      unit: divide(normal, length),
    },
  };
}

/**
 * Recompute two plane normals and apply |nA · nB| / (|nA| |nB|).
 * Normalising first is the same formula, without an overflowing magnitude
 * product or premature decimal rounding. Face winding affects signed dot,
 * not the smaller plane angle. No shared edge or outward winding is required.
 */
export function analyzePlanePair(
  faceA: Face3D | undefined,
  faceB: Face3D | undefined,
): PlanePairAnalysis {
  if (!faceA || !faceB) return { ok: false, reason: "missing-face" };
  const a = analyzePlane(faceA);
  if (!a.ok) return a;
  const b = analyzePlane(faceB);
  if (!b.ok) return b;
  const planeA = a.plane;
  const planeB = b.plane;
  const unitDot = dot(planeA.unit, planeB.unit);
  let rawDot = dot(planeA.normal, planeB.normal);
  if (!Number.isFinite(rawDot)) {
    // A zero/very small normalized dot can still give a representable raw dot
    // even when the individual raw products or the magnitude product overflow.
    rawDot = (unitDot * Math.min(planeA.magnitude, planeB.magnitude)) *
      Math.max(planeA.magnitude, planeB.magnitude);
  }
  if (!Number.isFinite(rawDot)) return { ok: false, reason: "non-finite" };

  // An exactly zero direction cross identifies parallel/antiparallel normals
  // without rounding or an epsilon snap before acos, guaranteeing 0 / 180.
  const exactlyParallel = magnitude(cross(planeA.unit, planeB.unit)) === 0;
  const cosine = exactlyParallel ? 1 : Math.max(0, Math.min(1, Math.abs(unitDot)));
  const angleDeg = (Math.acos(cosine) * 180) / Math.PI;
  return {
    ok: true,
    planeA,
    planeB,
    dot: rawDot,
    cosine,
    angleDeg,
    supplementDeg: 180 - angleDeg,
  };
}

/**
 * Unit normal directions translated to a common drawing origin by the caller.
 * These are not magnitude arrows and do not infer a solid's interior angle.
 * For an orthogonal tie, acute keeps B and supplement reverses B: both are 90°.
 */
export function getDisplayNormals(
  result: ValidPlanePair,
  choice: VectorAngleChoice,
): { first: Point3D; second: Point3D; secondSign: 1 | -1; angleDeg: number } {
  // Use unit dot for its sign: a raw dot can underflow at very small scales.
  const acuteSign = dot(result.planeA.unit, result.planeB.unit) < 0 ? -1 : 1;
  const secondSign: 1 | -1 = choice === "acute" ? acuteSign : acuteSign === 1 ? -1 : 1;
  return {
    first: { ...result.planeA.unit },
    second: {
      x: secondSign * result.planeB.unit.x,
      y: secondSign * result.planeB.unit.y,
      z: secondSign * result.planeB.unit.z,
    },
    secondSign,
    angleDeg: choice === "acute" ? result.angleDeg : result.supplementDeg,
  };
}

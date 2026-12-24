/**
 * geometry.ts — Core geometric computation library
 *
 * Features:
 * - Named vertices (NamedPoint with label)
 * - 2D base polygon: edges, interior angles, area, perimeter
 * - Four special centers: centroid, circumcenter, incenter, orthocenter
 *   (exact for triangles; mathematically honest cyclic/tangential checks for n>3)
 * - 3D solid (prism / pyramid): outward-oriented faces, actual height volume,
 *   consistent dihedral angles, inward dihedral arms, Three Perpendiculars guard
 * - Face colours
 */

import { formatCleanNumber } from "./solver";

export type SolidType = "prism" | "pyramid";

export interface NamedPoint {
  label: string;
  x: number;
  y: number;
  z?: number; // optional base z (default 0)
}

export interface Point2D {
  x: number;
  y: number;
}

export interface Point3D {
  x: number;
  y: number;
  z: number;
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

export function dist2D(a: Point2D, b: Point2D): number {
  return Math.sqrt((b.x - a.x) ** 2 + (b.y - a.y) ** 2);
}

export function interiorAngle(a: Point2D, b: Point2D, c: Point2D): number {
  const ux = a.x - b.x,
    uy = a.y - b.y;
  const vx = c.x - b.x,
    vy = c.y - b.y;
  const dot = ux * vx + uy * vy;
  const mag = Math.sqrt(ux ** 2 + uy ** 2) * Math.sqrt(vx ** 2 + vy ** 2);
  if (mag < 1e-12) return 0;
  return (Math.acos(Math.max(-1, Math.min(1, dot / mag))) * 180) / Math.PI;
}

export function signedArea(pts: Point2D[]): number {
  const n = pts.length;
  let area = 0;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    area += pts[i].x * pts[j].y - pts[j].x * pts[i].y;
  }
  return area / 2;
}

export function polygonArea(pts: Point2D[]): number {
  return Math.abs(signedArea(pts));
}

// ─── Base 2D result ───────────────────────────────────────────────────────────

export interface BaseResult {
  edgeLengths: number[];
  edgeLabels: string[];
  angles: number[];
  angleLabels: string[];
  perimeter: number;
  area: number;
  isCCW: boolean;
}

export function computeBase(pts: NamedPoint[]): BaseResult {
  const n = pts.length;
  const edgeLengths: number[] = [];
  const edgeLabels: string[] = [];
  const angles: number[] = [];
  const angleLabels: string[] = [];

  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    edgeLengths.push(dist2D(pts[i], pts[j]));
    edgeLabels.push(`${pts[i].label}${pts[j].label}`);
  }

  for (let i = 0; i < n; i++) {
    const prev = pts[(i - 1 + n) % n];
    const curr = pts[i];
    const next = pts[(i + 1) % n];
    angles.push(interiorAngle(prev, curr, next));
    angleLabels.push(`∠${curr.label}`);
  }

  return {
    edgeLengths,
    edgeLabels,
    angles,
    angleLabels,
    perimeter: edgeLengths.reduce((s, v) => s + v, 0),
    area: polygonArea(pts),
    isCCW: signedArea(pts) > 0,
  };
}

// ─── Four Special Centers ─────────────────────────────────────────────────────

export interface EulerLineData {
  /** Exact for a non-degenerate triangle only. */
  ninePointCenter: Point2D | null;
  /** In an equilateral triangle O=G=H=I, so the Euler line has no unique direction. */
  isEquilateral: boolean;
  og: number | null;
  gh: number | null;
  oh: number | null;
}

export interface CentersResult {
  /** Centroid (形心) — always defined for non-empty polygons */
  centroid: Point2D;
  centroidExists: true;

  /** Circumcenter (外心) — exact for triangles and cyclic polygons */
  circumcenter: Point2D | null;
  circumcenterExists: boolean;
  circumradius: number | null;
  circumcenterNote?: string;
  circumcenterNoteEn?: string;

  /** Incenter (內心) — exact for triangles and tangential polygons */
  incenter: Point2D | null;
  incenterExists: boolean;
  inradius: number | null;
  incenterNote?: string;
  incenterNoteEn?: string;

  /** Orthocenter (垂心) — defined only for triangles */
  orthocenter: Point2D | null;
  orthocenterExists: boolean;
  orthocenterNote?: string;
  orthocenterNoteEn?: string;

  /** Euler-line data (exact for a triangle; unavailable for n > 3 polygons). */
  eulerLine: EulerLineData | null;
}

function triangleCircumcircle(
  A: Point2D,
  B: Point2D,
  C: Point2D
): { center: Point2D; radius: number } | null {
  const D = 2 * (A.x * (B.y - C.y) + B.x * (C.y - A.y) + C.x * (A.y - B.y));
  if (Math.abs(D) <= 1e-12) return null;
  const ux =
    ((A.x ** 2 + A.y ** 2) * (B.y - C.y) +
      (B.x ** 2 + B.y ** 2) * (C.y - A.y) +
      (C.x ** 2 + C.y ** 2) * (A.y - B.y)) /
    D;
  const uy =
    ((A.x ** 2 + A.y ** 2) * (C.x - B.x) +
      (B.x ** 2 + B.y ** 2) * (A.x - C.x) +
      (C.x ** 2 + C.y ** 2) * (B.x - A.x)) /
    D;
  const center = { x: ux, y: uy };
  return { center, radius: dist2D(center, A) };
}

function polygonAreaCentroid(pts: Point2D[]): Point2D {
  const n = pts.length;
  if (n === 0) return { x: 0, y: 0 };
  const sArea = signedArea(pts);
  if (Math.abs(sArea) < 1e-12) {
    return {
      x: pts.reduce((s, p) => s + p.x, 0) / n,
      y: pts.reduce((s, p) => s + p.y, 0) / n,
    };
  }
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const crossVal = pts[i].x * pts[j].y - pts[j].x * pts[i].y;
    cx += (pts[i].x + pts[j].x) * crossVal;
    cy += (pts[i].y + pts[j].y) * crossVal;
  }
  return { x: cx / (6 * sArea), y: cy / (6 * sArea) };
}

function pointToLineSignedDist(p: Point2D, a: Point2D, b: Point2D): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy);
  if (len < 1e-12) return 0;
  // Positive on the left side of directed edge a -> b
  return (dx * (p.y - a.y) - dy * (p.x - a.x)) / len;
}

/**
 * Compute the four special centers.
 * - Triangles (n = 3): all four centers + Euler line are exact.
 * - General polygons (n > 3):
 *   - Centroid G: exact polygon area centroid.
 *   - Circumcenter O: exact iff the polygon is cyclic (all vertices lie on a common circle).
 *   - Incenter I: exact iff the polygon is tangential (all sides tangent to a common incircle).
 *   - Orthocenter H & Euler line: undefined for general polygons (returned as null, exists = false).
 */
export function computeCenters(pts: NamedPoint[]): CentersResult {
  const n = pts.length;

  if (n < 3) {
    const centroid: Point2D =
      n === 0
        ? { x: 0, y: 0 }
        : {
            x: pts.reduce((s, p) => s + p.x, 0) / n,
            y: pts.reduce((s, p) => s + p.y, 0) / n,
          };
    return {
      centroid,
      centroidExists: true,
      circumcenter: null,
      circumcenterExists: false,
      circumradius: null,
      incenter: null,
      incenterExists: false,
      inradius: null,
      orthocenter: null,
      orthocenterExists: false,
      eulerLine: null,
    };
  }

  if (n === 3) {
    // ── Triangle exact formulas ──────────────────────────────────────────
    const [A, B, C] = pts;
    const centroid: Point2D = {
      x: (A.x + B.x + C.x) / 3,
      y: (A.y + B.y + C.y) / 3,
    };
    const a = dist2D(B, C); // side opposite A
    const b = dist2D(A, C); // side opposite B
    const c = dist2D(A, B); // side opposite C

    const cc = triangleCircumcircle(A, B, C);
    const circumcenter = cc?.center ?? null;
    const circumradius = cc?.radius ?? null;

    // Incenter: weighted by opposite side lengths
    const perim = a + b + c;
    let incenter: Point2D | null = null;
    let inradius: number | null = null;
    if (perim > 1e-12) {
      incenter = {
        x: (a * A.x + b * B.x + c * C.x) / perim,
        y: (a * A.y + b * B.y + c * C.y) / perim,
      };
      const area = polygonArea(pts);
      inradius = area / (perim / 2);
    }

    // Orthocenter: intersection of altitudes
    let orthocenter: Point2D | null = null;
    const bcDx = C.x - B.x,
      bcDy = C.y - B.y;
    const acDx = C.x - A.x,
      acDy = C.y - A.y;
    const det = bcDy * -acDx - -bcDx * acDy;
    if (Math.abs(det) > 1e-12) {
      const t = ((B.x - A.x) * -acDx - (B.y - A.y) * acDy) / det;
      orthocenter = {
        x: A.x + t * bcDy,
        y: A.y - t * bcDx,
      };
    }

    const eulerLine: EulerLineData | null =
      circumcenter && orthocenter
        ? (() => {
            const og = dist2D(circumcenter, centroid);
            const gh = dist2D(centroid, orthocenter);
            const oh = dist2D(circumcenter, orthocenter);
            const isEquilateral = oh < 1e-8;
            return {
              ninePointCenter: {
                x: (circumcenter.x + orthocenter.x) / 2,
                y: (circumcenter.y + orthocenter.y) / 2,
              },
              isEquilateral,
              og,
              gh,
              oh,
            };
          })()
        : null;

    return {
      centroid,
      centroidExists: true,
      circumcenter,
      circumcenterExists: circumcenter !== null,
      circumradius,
      incenter,
      incenterExists: incenter !== null,
      inradius,
      orthocenter,
      orthocenterExists: orthocenter !== null,
      eulerLine,
    };
  }

  // ── General polygon (n > 3) ───────────────────────────────────────────────
  const centroid = polygonAreaCentroid(pts);

  // 1. Cyclic check for exact circumcenter
  // Pick the triple with largest triangle area for numerical stability
  let bestTriple: [Point2D, Point2D, Point2D] | null = null;
  let bestArea = 0;
  for (let i = 0; i < n - 2; i++) {
    for (let j = i + 1; j < n - 1; j++) {
      for (let k = j + 1; k < n; k++) {
        const triArea = Math.abs(
          (pts[j].x - pts[i].x) * (pts[k].y - pts[i].y) -
            (pts[j].y - pts[i].y) * (pts[k].x - pts[i].x)
        );
        if (triArea > bestArea) {
          bestArea = triArea;
          bestTriple = [pts[i], pts[j], pts[k]];
        }
      }
    }
  }

  let circumcenter: Point2D | null = null;
  let circumradius: number | null = null;
  let circumcenterNote = "非圓內接多邊形，不存在唯一外接圓";
  let circumcenterNoteEn = "Non-cyclic polygon — no single circumcircle";
  if (bestTriple && bestArea > 1e-12) {
    const cc = triangleCircumcircle(bestTriple[0], bestTriple[1], bestTriple[2]);
    if (cc) {
      const tol = 1e-4 * Math.max(1, cc.radius);
      const allOnCircle = pts.every(
        (p) => Math.abs(dist2D(cc.center, p) - cc.radius) <= tol
      );
      if (allOnCircle) {
        circumcenter = cc.center;
        circumradius = cc.radius;
        circumcenterNote = "圓內接多邊形（精確外心）";
        circumcenterNoteEn = "Cyclic polygon (exact circumcenter)";
      }
    }
  }

  // 2. Tangential check for exact incenter
  // Intersect interior angle bisectors of two adjacent vertices, then check equal
  // inward distance to every polygon edge.
  let incenter: Point2D | null = null;
  let inradius: number | null = null;
  let incenterNote = "非切線多邊形，不存在唯一內切圓";
  let incenterNoteEn = "Non-tangential polygon — no single incircle";

  const sArea = signedArea(pts);
  const orientSign = sArea >= 0 ? 1 : -1;
  if (Math.abs(sArea) > 1e-12) {
    const bisectorRay = (idx: number): { origin: Point2D; dir: Point2D } | null => {
      const prev = pts[(idx - 1 + n) % n];
      const curr = pts[idx];
      const next = pts[(idx + 1) % n];
      const l1 = dist2D(curr, prev);
      const l2 = dist2D(curr, next);
      if (l1 < 1e-12 || l2 < 1e-12) return null;
      const u1 = { x: (prev.x - curr.x) / l1, y: (prev.y - curr.y) / l1 };
      const u2 = { x: (next.x - curr.x) / l2, y: (next.y - curr.y) / l2 };
      const bx = u1.x + u2.x;
      const by = u1.y + u2.y;
      const bl = Math.hypot(bx, by);
      if (bl < 1e-12) return null;
      return { origin: curr, dir: { x: bx / bl, y: by / bl } };
    };

    // Find a well-conditioned pair of bisectors to intersect
    let candidate: Point2D | null = null;
    for (let i = 0; i < n && !candidate; i++) {
      const r1 = bisectorRay(i);
      const r2 = bisectorRay((i + 1) % n);
      if (!r1 || !r2) continue;
      const det = r1.dir.x * -r2.dir.y - r1.dir.y * -r2.dir.x;
      if (Math.abs(det) < 1e-9) continue;
      const dx = r2.origin.x - r1.origin.x;
      const dy = r2.origin.y - r1.origin.y;
      const t = (dx * -r2.dir.y - dy * -r2.dir.x) / det;
      if (t > 0) {
        candidate = {
          x: r1.origin.x + t * r1.dir.x,
          y: r1.origin.y + t * r1.dir.y,
        };
      }
    }

    if (candidate) {
      const dists = pts.map((p, i) => {
        const q = pts[(i + 1) % n];
        return orientSign * pointToLineSignedDist(candidate!, p, q);
      });
      const minD = Math.min(...dists);
      const maxD = Math.max(...dists);
      if (minD > 1e-9 && maxD - minD <= 1e-4 * Math.max(1, maxD)) {
        incenter = candidate;
        inradius = (minD + maxD) / 2;
        incenterNote = "切線多邊形（精確內心）";
        incenterNoteEn = "Tangential polygon (exact incenter)";
      }
    }
  }

  // 3. Orthocenter & Euler line do not exist for general n > 3 polygons
  return {
    centroid,
    centroidExists: true,
    circumcenter,
    circumcenterExists: circumcenter !== null,
    circumradius,
    circumcenterNote,
    circumcenterNoteEn,
    incenter,
    incenterExists: incenter !== null,
    inradius,
    incenterNote,
    incenterNoteEn,
    orthocenter: null,
    orthocenterExists: false,
    orthocenterNote: "垂心及歐拉線僅適用於三角形",
    orthocenterNoteEn: "Orthocenter & Euler line apply only to triangles",
    eulerLine: null,
  };
}

// ─── 3D Solid ─────────────────────────────────────────────────────────────────

export interface Face3D {
  vertexLabels: string[];
  name: string;
  vertices: Point3D[];
  type: "base" | "top" | "lateral";
  lateralIndex?: number;
  normal: Point3D;
}

export interface SolidResult {
  baseVerts3D: Point3D[];
  topVerts3D: Point3D[];
  faces: Face3D[];
  lateralEdgeLengths: number[];
  lateralEdgeLabels: string[];
  volume: number;
  effectiveHeight: number;
  faceAreas: number[];
  dihedralMatrix: number[][];
}

function normalize(v: Point3D): Point3D {
  const len = Math.sqrt(v.x ** 2 + v.y ** 2 + v.z ** 2);
  if (len < 1e-12) return { x: 0, y: 0, z: 1 };
  return { x: v.x / len, y: v.y / len, z: v.z / len };
}

function cross(a: Point3D, b: Point3D): Point3D {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  };
}

function dot3(a: Point3D, b: Point3D): number {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

function sub3(a: Point3D, b: Point3D): Point3D {
  return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
}

function add3(a: Point3D, b: Point3D): Point3D {
  return { x: a.x + b.x, y: a.y + b.y, z: a.z + b.z };
}

function scale3(v: Point3D, s: number): Point3D {
  return { x: v.x * s, y: v.y * s, z: v.z * s };
}

function centroid3D(verts: Point3D[]): Point3D {
  const n = verts.length;
  if (n === 0) return { x: 0, y: 0, z: 0 };
  const sum = verts.reduce((acc, v) => add3(acc, v), { x: 0, y: 0, z: 0 });
  return { x: sum.x / n, y: sum.y / n, z: sum.z / n };
}

/** Robust face normal via Newell's method (handles arbitrary polygon vertex counts). */
function faceNormal(verts: Point3D[]): Point3D {
  if (verts.length < 3) return { x: 0, y: 0, z: 1 };
  let nx = 0,
    ny = 0,
    nz = 0;
  for (let i = 0; i < verts.length; i++) {
    const curr = verts[i];
    const next = verts[(i + 1) % verts.length];
    nx += (curr.y - next.y) * (curr.z + next.z);
    ny += (curr.z - next.z) * (curr.x + next.x);
    nz += (curr.x - next.x) * (curr.y + next.y);
  }
  const len = Math.hypot(nx, ny, nz);
  if (len < 1e-12) {
    const v1 = sub3(verts[1], verts[0]);
    const v2 = sub3(verts[2], verts[0]);
    return normalize(cross(v1, v2));
  }
  return { x: nx / len, y: ny / len, z: nz / len };
}

/**
 * Orient a unit face normal strictly OUTWARD from the solid interior.
 * Uses the signed-area winding direction as fallback if a face is coplanar with the interior point.
 */
function orientOutwardNormal(
  rawNormal: Point3D,
  faceVerts: Point3D[],
  solidInterior: Point3D,
  fallbackSign: number
): Point3D {
  const fc = centroid3D(faceVerts);
  const toFace = sub3(fc, solidInterior);
  const d = dot3(rawNormal, toFace);
  if (Math.abs(d) > 1e-9) {
    return d < 0 ? scale3(rawNormal, -1) : rawNormal;
  }
  return fallbackSign < 0 ? scale3(rawNormal, -1) : rawNormal;
}

function polyArea3D(verts: Point3D[]): number {
  if (verts.length < 3) return 0;
  let area = 0;
  const o = verts[0];
  for (let i = 1; i < verts.length - 1; i++) {
    const v1 = sub3(verts[i], o);
    const v2 = sub3(verts[i + 1], o);
    const c = cross(v1, v2);
    area += Math.sqrt(c.x ** 2 + c.y ** 2 + c.z ** 2) / 2;
  }
  return area;
}

function dihedralAngle(nA: Point3D, nB: Point3D): number {
  const d = Math.max(-1, Math.min(1, dot3(nA, nB)));
  return 180 - (Math.acos(d) * 180) / Math.PI;
}

export function computeSolid(
  pts: NamedPoint[],
  solidType: SolidType,
  height: number,
  apexLabel = "A'",
  apexPosition?: Point3D | null,
  upperLabels?: string[]
): SolidResult {
  const n = pts.length;
  const topLabels = pts.map((p, i) => upperLabels?.[i] || `${p.label}'`);
  const baseVerts3D: Point3D[] = pts.map((p) => ({
    x: p.x,
    y: p.y,
    z: p.z ?? 0,
  }));

  const baseCenter = centroid3D(baseVerts3D);
  const baseZ = baseCenter.z;

  let topVerts3D: Point3D[];
  if (solidType === "prism") {
    topVerts3D = pts.map((p) => ({
      x: p.x,
      y: p.y,
      z: (p.z ?? 0) + height,
    }));
  } else {
    // A pyramid apex may be freely repositioned. Otherwise it starts above the
    // base centroid at the requested perpendicular height.
    topVerts3D = [
      apexPosition
        ? { ...apexPosition }
        : { x: baseCenter.x, y: baseCenter.y, z: baseZ + height },
    ];
  }

  const topCenter = centroid3D(topVerts3D);
  // Strict interior reference point for outward face-normal orientation.
  const solidInterior: Point3D = {
    x: (baseCenter.x + topCenter.x) / 2,
    y: (baseCenter.y + topCenter.y) / 2,
    z: (baseCenter.z + topCenter.z) / 2,
  };

  // Consistent winding sign from base polygon signedArea and vertical extrusion direction
  const baseIsCCW = signedArea(pts) >= 0;
  const zDirection = topCenter.z >= baseZ ? 1 : -1;
  const lateralWindingSign = (baseIsCCW ? 1 : -1) * zDirection;

  const faces: Face3D[] = [];

  // Base face (oriented outward, away from the solid interior)
  const rawBaseN = normalize(faceNormal(baseVerts3D));
  const baseNOut = orientOutwardNormal(
    rawBaseN,
    baseVerts3D,
    solidInterior,
    -lateralWindingSign
  );
  faces.push({
    vertexLabels: pts.map((p) => p.label),
    name: pts.map((p) => p.label).join(""),
    vertices: [...baseVerts3D],
    type: "base",
    normal: baseNOut,
  });

  if (solidType === "prism") {
    const rawTopN = normalize(faceNormal(topVerts3D));
    const topNOut = orientOutwardNormal(
      rawTopN,
      topVerts3D,
      solidInterior,
      lateralWindingSign
    );
    faces.push({
      vertexLabels: topLabels,
      name: topLabels.join(""),
      vertices: [...topVerts3D],
      type: "top",
      normal: topNOut,
    });

    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const verts: Point3D[] = [
        baseVerts3D[i],
        baseVerts3D[j],
        topVerts3D[j],
        topVerts3D[i],
      ];
      const lLabels = [pts[i].label, pts[j].label, topLabels[j], topLabels[i]];
      const rawN = normalize(faceNormal(verts));
      const outN = orientOutwardNormal(
        rawN,
        verts,
        solidInterior,
        lateralWindingSign
      );
      faces.push({
        vertexLabels: lLabels,
        name: lLabels.join(""),
        vertices: verts,
        type: "lateral",
        lateralIndex: i + 1,
        normal: outN,
      });
    }
  } else {
    const apex = topVerts3D[0];
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const verts: Point3D[] = [baseVerts3D[i], baseVerts3D[j], apex];
      const lLabels = [pts[i].label, pts[j].label, apexLabel];
      const rawN = normalize(faceNormal(verts));
      const outN = orientOutwardNormal(
        rawN,
        verts,
        solidInterior,
        lateralWindingSign
      );
      faces.push({
        vertexLabels: lLabels,
        name: lLabels.join(""),
        vertices: verts,
        type: "lateral",
        lateralIndex: i + 1,
        normal: outN,
      });
    }
  }

  const lateralEdgeLengths: number[] = [];
  const lateralEdgeLabels: string[] = [];
  if (solidType === "prism") {
    for (let i = 0; i < n; i++) {
      const b = baseVerts3D[i];
      const t = topVerts3D[i];
      lateralEdgeLengths.push(
        Math.sqrt((t.x - b.x) ** 2 + (t.y - b.y) ** 2 + (t.z - b.z) ** 2)
      );
      lateralEdgeLabels.push(`${pts[i].label}${topLabels[i]}`);
    }
  } else {
    const apex = topVerts3D[0];
    for (let i = 0; i < n; i++) {
      const b = baseVerts3D[i];
      lateralEdgeLengths.push(
        Math.sqrt(
          (apex.x - b.x) ** 2 + (apex.y - b.y) ** 2 + (apex.z - b.z) ** 2
        )
      );
      lateralEdgeLabels.push(`${pts[i].label}${apexLabel}`);
    }
  }

  // Compute exact base area and actual perpendicular height
  const isBaseHorizontal = baseVerts3D.every(
    (v) => Math.abs(v.z - baseZ) < 1e-9
  );
  const baseArea = isBaseHorizontal ? polygonArea(pts) : polyArea3D(baseVerts3D);

  let effectiveHeight: number;
  if (solidType === "pyramid") {
    const apex = topVerts3D[0];
    effectiveHeight = isBaseHorizontal
      ? Math.abs(apex.z - baseZ)
      : Math.abs(dot3(sub3(apex, baseVerts3D[0]), baseNOut));
  } else {
    effectiveHeight = isBaseHorizontal
      ? Math.abs(height)
      : Math.abs(height * baseNOut.z);
  }

  const volume =
    solidType === "prism"
      ? baseArea * effectiveHeight
      : (baseArea * effectiveHeight) / 3;
  const faceAreas = faces.map((f) => polyArea3D(f.vertices));

  const nf = faces.length;
  const dihedralMatrix: number[][] = Array.from({ length: nf }, (_, i) =>
    Array.from({ length: nf }, (__, j) =>
      i === j ? 0 : dihedralAngle(faces[i].normal, faces[j].normal)
    )
  );

  return {
    baseVerts3D,
    topVerts3D,
    faces,
    lateralEdgeLengths,
    lateralEdgeLabels,
    volume,
    effectiveHeight,
    faceAreas,
    dihedralMatrix,
  };
}

// ─── Dihedral angle helpers for 3D visualisation ─────────────────────────────

/**
 * Find the shared edge (intersection line) between two faces.
 * Returns [pointOnLine, lineDirection] or null if no shared edge.
 */
export function findSharedEdge(
  faceA: Face3D,
  faceB: Face3D
): { p: Point3D; dir: Point3D; sharedVerts: Point3D[] } | null {
  const shared: Point3D[] = [];
  for (const va of faceA.vertices) {
    for (const vb of faceB.vertices) {
      if (
        Math.abs(va.x - vb.x) < 1e-9 &&
        Math.abs(va.y - vb.y) < 1e-9 &&
        Math.abs(va.z - vb.z) < 1e-9
      ) {
        if (
          !shared.some(
            (s) =>
              Math.abs(s.x - va.x) < 1e-9 &&
              Math.abs(s.y - va.y) < 1e-9 &&
              Math.abs(s.z - va.z) < 1e-9
          )
        ) {
          shared.push(va);
        }
      }
    }
  }
  if (shared.length < 2) return null;
  const dir = normalize(sub3(shared[1], shared[0]));
  return { p: shared[0], dir, sharedVerts: shared };
}

/**
 * Compute an inward unit arm vector lying strictly in `face`, perpendicular to `edgeDir`,
 * and pointing strictly into the interior of `face` from `arcCenter`.
 */
function inwardFaceArm(
  face: Face3D,
  arcCenter: Point3D,
  edgeDir: Point3D
): Point3D {
  const cent = centroid3D(face.vertices);
  const toInterior = sub3(cent, arcCenter);
  // cross(normal, edgeDir) lies in the face plane and is perpendicular to edgeDir
  const rawArm = cross(face.normal, edgeDir);
  const rawLen = Math.hypot(rawArm.x, rawArm.y, rawArm.z);
  let arm: Point3D;
  if (rawLen > 1e-9) {
    arm = { x: rawArm.x / rawLen, y: rawArm.y / rawLen, z: rawArm.z / rawLen };
  } else {
    // Fallback: project toInterior perpendicular to edgeDir
    arm = normalize(
      sub3(toInterior, scale3(edgeDir, dot3(toInterior, edgeDir)))
    );
  }
  if (dot3(arm, toInterior) < 0) {
    arm = scale3(arm, -1);
  }
  return arm;
}

/**
 * Compute the dihedral angle arc centre and the two inward arm directions
 * (each lying inside its respective face and perpendicular to the shared edge).
 */
export function dihedralArcInfo(
  faceA: Face3D,
  faceB: Face3D
): {
  arcCenter: Point3D;
  armA: Point3D;
  armB: Point3D;
  angleDeg: number;
  edgeDir: Point3D | null;
  sharedVerts: Point3D[];
} | null {
  const shared = findSharedEdge(faceA, faceB);

  // Compute interior dihedral angle from outward unit normals
  const d = Math.max(-1, Math.min(1, dot3(faceA.normal, faceB.normal)));
  const angleDeg = 180 - (Math.acos(d) * 180) / Math.PI;

  if (!shared) {
    const centA = centroid3D(faceA.vertices);
    const centB = centroid3D(faceB.vertices);
    const arcCenter = {
      x: (centA.x + centB.x) / 2,
      y: (centA.y + centB.y) / 2,
      z: (centA.z + centB.z) / 2,
    };
    return {
      arcCenter,
      armA: faceA.normal,
      armB: faceB.normal,
      angleDeg,
      edgeDir: null,
      sharedVerts: [],
    };
  }

  // Arc center: midpoint of shared edge
  const arcCenter = {
    x: (shared.sharedVerts[0].x + shared.sharedVerts[1].x) / 2,
    y: (shared.sharedVerts[0].y + shared.sharedVerts[1].y) / 2,
    z: (shared.sharedVerts[0].z + shared.sharedVerts[1].z) / 2,
  };

  const edgeDir = shared.dir;
  const armA = inwardFaceArm(faceA, arcCenter, edgeDir);
  const armB = inwardFaceArm(faceB, arcCenter, edgeDir);

  return {
    arcCenter,
    armA,
    armB,
    angleDeg,
    edgeDir,
    sharedVerts: shared.sharedVerts,
  };
}

// ─── Line-plane angle & Three Perpendiculars Theorem ─────────────────────────

/**
 * Compute the angle between a line (defined by two 3D points) and a plane (defined by its normal).
 * θ = arcsin(|lineDir · n|) in degrees [0, 90].
 */
export function linePlaneAngle(
  p1: Point3D,
  p2: Point3D,
  planeNormal: Point3D
): number {
  const lineDir = normalize(sub3(p2, p1));
  const n = normalize(planeNormal);
  const sinTheta = Math.abs(dot3(lineDir, n));
  return (Math.asin(Math.min(1, sinTheta)) * 180) / Math.PI;
}

export interface ThreePerpAnalysis {
  status: "applicable" | "in_plane" | "disjoint" | "perpendicular";
  applicable: boolean;
  reasonZh: string;
  reasonEn: string;
  labelP?: string;
  labelA?: string;
  ptP?: Point3D;
  ptA?: Point3D;
  ptO?: Point3D;
  poLen?: number;
  oaLen?: number;
  paLen?: number;
  oaDotN?: number;
  /** Face edges `l` lying in plane α that satisfy OA ⊥ l (and hence PA ⊥ l). */
  perpendicularEdges: string[];
  latexStepsZh: string[];
  latexStepsEn: string[];
}

/**
 * Strictly verify whether the Three Perpendiculars Theorem applies to edge (ep1, ep2)
 * relative to plane `face` (α):
 * - Exactly one endpoint A must lie ON plane α (|dist(A, α)| <= tol).
 * - The other endpoint P must lie OFF plane α (|dist(P, α)| > tol).
 * - The slant line PA must not be perpendicular to α (|OA| > tol).
 */
export function analyzeThreePerpendiculars(
  ep1: Point3D,
  ep2: Point3D,
  label1: string,
  label2: string,
  face: Face3D
): ThreePerpAnalysis {
  const PLANE_TOL = 1e-5;
  const fnUnit = normalize(face.normal);
  const fv0 = face.vertices[0];
  const dist1 = dot3(sub3(ep1, fv0), fnUnit);
  const dist2 = dot3(sub3(ep2, fv0), fnUnit);
  const onPlane1 = Math.abs(dist1) <= PLANE_TOL;
  const onPlane2 = Math.abs(dist2) <= PLANE_TOL;

  if (onPlane1 && onPlane2) {
    return {
      status: "in_plane",
      applicable: false,
      reasonZh: `稜線 ${label1}${label2} 兩個端點皆在平面 ${face.name} 內（非斜線），三垂線定理不適用。請選取一條斜交平面的稜線。`,
      reasonEn: `Both endpoints of ${label1}${label2} lie inside plane ${face.name} (not a slant line). Select an edge meeting the plane obliquely.`,
      perpendicularEdges: [],
      latexStepsZh: [],
      latexStepsEn: [],
    };
  }

  if (!onPlane1 && !onPlane2) {
    return {
      status: "disjoint",
      applicable: false,
      reasonZh: `稜線 ${label1}${label2} 的兩個端點均不在平面 ${face.name} 上（距離分別為 ${formatCleanNumber(Math.abs(dist1), 3)} 及 ${formatCleanNumber(Math.abs(dist2), 3)}），無法直接以端點作為斜足 A 套用三垂線定理。`,
      reasonEn: `Neither endpoint of ${label1}${label2} lies on plane ${face.name} (distances ${formatCleanNumber(Math.abs(dist1), 3)} and ${formatCleanNumber(Math.abs(dist2), 3)}). Three Perpendiculars requires foot A ∈ α.`,
      perpendicularEdges: [],
      latexStepsZh: [],
      latexStepsEn: [],
    };
  }

  // Exactly one endpoint lies on plane α
  const isEp1OnPlane = onPlane1;
  const ptA = isEp1OnPlane ? ep1 : ep2;
  const ptP = isEp1OnPlane ? ep2 : ep1;
  const labelA = isEp1OnPlane ? label1 : label2;
  const labelP = isEp1OnPlane ? label2 : label1;
  const distP = isEp1OnPlane ? dist2 : dist1;

  const ptO: Point3D = {
    x: ptP.x - distP * fnUnit.x,
    y: ptP.y - distP * fnUnit.y,
    z: ptP.z - distP * fnUnit.z,
  };
  const poLen = Math.abs(distP);
  const oaVec = sub3(ptA, ptO);
  const oaLen = Math.hypot(oaVec.x, oaVec.y, oaVec.z);
  const paVec = sub3(ptA, ptP);
  const paLen = Math.hypot(paVec.x, paVec.y, paVec.z);
  const oaDotN = dot3(oaVec, fnUnit);

  if (oaLen <= PLANE_TOL) {
    return {
      status: "perpendicular",
      applicable: false,
      reasonZh: `稜線 ${labelP}${labelA} 垂直於平面 ${face.name}（垂足 O 與 ${labelA} 重合，|OA| = 0），它本身已是垂線而非斜線，與平面內任意直線均垂直。`,
      reasonEn: `Edge ${labelP}${labelA} is perpendicular to plane ${face.name} (foot O coincides with ${labelA}, |OA| = 0). It is already a normal line, perpendicular to every line in α.`,
      labelP,
      labelA,
      ptP,
      ptA,
      ptO,
      poLen,
      oaLen,
      paLen,
      oaDotN,
      perpendicularEdges: [],
      latexStepsZh: [],
      latexStepsEn: [],
    };
  }

  // Check concrete face edges l ⊂ α satisfying OA ⊥ l (hence PA ⊥ l)
  const perpendicularEdges: string[] = [];
  for (let i = 0; i < face.vertices.length; i++) {
    const j = (i + 1) % face.vertices.length;
    const edgeDir = normalize(sub3(face.vertices[j], face.vertices[i]));
    const cosOA = Math.abs(dot3(normalize(oaVec), edgeDir));
    if (cosOA < 1e-4) {
      const vl1 = face.vertexLabels[i] ?? `V${i}`;
      const vl2 = face.vertexLabels[j] ?? `V${j}`;
      perpendicularEdges.push(`${vl1}${vl2}`);
    }
  }

  const f3 = (v: number) => formatCleanNumber(v, 3);
  const f4 = (v: number) => formatCleanNumber(v, 4);
  const perpEdgeNoteZh =
    perpendicularEdges.length > 0
      ? `\\text{本立體中已驗證垂直邊：} l = ${perpendicularEdges.join(",\\;")} \\Rightarrow ${labelP}${labelA} \\perp l`
      : `\\text{對平面 } \\alpha \\text{ 內任意直線 } l\\text{：若 } OA \\perp l \\Rightarrow ${labelP}${labelA} \\perp l`;
  const perpEdgeNoteEn =
    perpendicularEdges.length > 0
      ? `\\text{Verified face edge(s): } l = ${perpendicularEdges.join(",\\;")} \\Rightarrow ${labelP}${labelA} \\perp l`
      : `\\text{For any line } l \\subset \\alpha\\text{: if } OA \\perp l \\Rightarrow ${labelP}${labelA} \\perp l`;

  const latexStepsZh = [
    `\\text{步驟 1：} ${labelP}O \\perp \\alpha\\;\\text{（垂線長 } ${labelP}O = ${f3(poLen)}\\text{）}`,
    `\\overrightarrow{${labelP}O} = -(${f4(distP)})\\hat{n},\\quad \\overrightarrow{${labelP}O} \\times \\hat{n} = \\vec{0}`,
    `\\text{步驟 2：斜足 } ${labelA} \\in \\alpha\\text{，故射影 } O${labelA} \\subset \\alpha`,
    `\\overrightarrow{O${labelA}} = (${f3(oaVec.x)},\\; ${f3(oaVec.y)},\\; ${f3(oaVec.z)}),\\quad |O${labelA}| = ${f3(oaLen)}`,
    `\\overrightarrow{O${labelA}} \\cdot \\hat{n} = ${f4(oaDotN)} = 0 \\Rightarrow O${labelA} \\subset \\alpha`,
    `\\text{步驟 3：三垂線定理與畢氏驗證}`,
    perpEdgeNoteZh,
    `|${labelP}${labelA}|^2 = |${labelP}O|^2 + |O${labelA}|^2 = ${f3(poLen ** 2)} + ${f3(oaLen ** 2)} = ${f3(paLen ** 2)}`,
  ];

  const latexStepsEn = [
    `\\text{Step 1: } ${labelP}O \\perp \\alpha\\;\\text{(height } ${labelP}O = ${f3(poLen)}\\text{)}`,
    `\\overrightarrow{${labelP}O} = -(${f4(distP)})\\hat{n},\\quad \\overrightarrow{${labelP}O} \\times \\hat{n} = \\vec{0}`,
    `\\text{Step 2: Foot } ${labelA} \\in \\alpha\\text{, so projection } O${labelA} \\subset \\alpha`,
    `\\overrightarrow{O${labelA}} = (${f3(oaVec.x)},\\; ${f3(oaVec.y)},\\; ${f3(oaVec.z)}),\\quad |O${labelA}| = ${f3(oaLen)}`,
    `\\overrightarrow{O${labelA}} \\cdot \\hat{n} = ${f4(oaDotN)} = 0 \\Rightarrow O${labelA} \\subset \\alpha`,
    `\\text{Step 3: Three Perpendiculars and Pythagoras check}`,
    perpEdgeNoteEn,
    `|${labelP}${labelA}|^2 = |${labelP}O|^2 + |O${labelA}|^2 = ${f3(poLen ** 2)} + ${f3(oaLen ** 2)} = ${f3(paLen ** 2)}`,
  ];

  return {
    status: "applicable",
    applicable: true,
    reasonZh: `已驗證 ${labelA} ∈ ${face.name} 且 ${labelP}O ⊥ ${face.name}，三垂線定理適用。`,
    reasonEn: `Verified ${labelA} ∈ ${face.name} and ${labelP}O ⊥ ${face.name}; Three Perpendiculars Theorem applies.`,
    labelP,
    labelA,
    ptP,
    ptA,
    ptO,
    poLen,
    oaLen,
    paLen,
    oaDotN,
    perpendicularEdges,
    latexStepsZh,
    latexStepsEn,
  };
}

/**
 * Get all edges of a solid as pairs of vertex labels.
 */
export function getSolidEdges(
  pts: NamedPoint[],
  solidType: SolidType,
  apexLabel: string,
  upperLabels?: string[]
): Array<{ label: string; v1: string; v2: string }> {
  const n = pts.length;
  const topLabels = pts.map((p, i) => upperLabels?.[i] || `${p.label}'`);
  const edges: Array<{ label: string; v1: string; v2: string }> = [];

  // Base edges
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    edges.push({
      label: `${pts[i].label}${pts[j].label}`,
      v1: pts[i].label,
      v2: pts[j].label,
    });
  }

  if (solidType === "prism") {
    // Top edges
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      edges.push({
        label: `${topLabels[i]}${topLabels[j]}`,
        v1: topLabels[i],
        v2: topLabels[j],
      });
    }
    // Lateral edges
    for (let i = 0; i < n; i++) {
      edges.push({
        label: `${pts[i].label}${topLabels[i]}`,
        v1: pts[i].label,
        v2: topLabels[i],
      });
    }
  } else {
    // Pyramid lateral edges
    for (let i = 0; i < n; i++) {
      edges.push({
        label: `${pts[i].label}${apexLabel}`,
        v1: pts[i].label,
        v2: apexLabel,
      });
    }
  }

  return edges;
}

// ─── Colour palette ───────────────────────────────────────────────────────────

export const FACE_COLORS = [
  "#2563eb", // vivid blue    — base
  "#dc2626", // vivid red     — top
  "#16a34a", // vivid green   — lateral 1
  "#d97706", // vivid amber   — lateral 2
  "#7c3aed", // vivid purple  — lateral 3
  "#0891b2", // vivid cyan    — lateral 4
  "#db2777", // vivid pink    — lateral 5
  "#65a30d", // vivid lime    — lateral 6
  "#ea580c", // vivid orange  — lateral 7
];

export const CENTER_COLORS = {
  centroid: "#f59e0b", // amber
  circumcenter: "#6366f1", // indigo
  incenter: "#10b981", // emerald
  orthocenter: "#f43f5e", // rose
};

export function getFaceColor(index: number): string {
  return FACE_COLORS[index % FACE_COLORS.length];
}

// ─── Inverse dihedral: given target angle, find height ────────────────────────

export interface InverseDihedralResult {
  height: number | null;
  found: boolean;
  actualAngle: number;
  iterations: Array<{ h: number; angle: number }>;
  inRange: boolean;
  minAngle: number;
  maxAngle: number;
  solveTarget: "height";
}

/**
 * Given a solid's base polygon, solid type, face indices, and a target dihedral
 * angle, find the height that produces that angle using bisection.
 */
export function inverseDihedralByHeight(
  pts: NamedPoint[],
  solidType: SolidType,
  faceAIdx: number,
  faceBIdx: number,
  targetAngleDeg: number,
  apexLabel = "A'"
): InverseDihedralResult {
  const getDihedral = (h: number): number => {
    if (h <= 0) return 0;
    const result = computeSolid(pts, solidType, h, apexLabel);
    return result.dihedralMatrix[faceAIdx]?.[faceBIdx] ?? 0;
  };

  const hMin = 0.001;
  const hMax = 1000;
  const angleAtMin = getDihedral(hMin);
  const angleAtMax = getDihedral(hMax);
  const minAngle = Math.min(angleAtMin, angleAtMax);
  const maxAngle = Math.max(angleAtMin, angleAtMax);
  const inRange =
    targetAngleDeg >= minAngle - 0.5 && targetAngleDeg <= maxAngle + 0.5;

  if (!inRange) {
    return {
      height: null,
      found: false,
      actualAngle: getDihedral(5),
      iterations: [],
      inRange: false,
      minAngle,
      maxAngle,
      solveTarget: "height",
    };
  }

  const increasing = angleAtMax > angleAtMin;
  let lo = hMin,
    hi = hMax;
  const iterations: Array<{ h: number; angle: number }> = [];
  const MAX_ITER = 60;
  const TOL = 0.0001;

  for (let i = 0; i < MAX_ITER; i++) {
    const mid = (lo + hi) / 2;
    const angle = getDihedral(mid);
    iterations.push({
      h: parseFloat(mid.toFixed(6)),
      angle: parseFloat(angle.toFixed(4)),
    });
    if (Math.abs(angle - targetAngleDeg) < TOL) {
      return {
        height: parseFloat(mid.toFixed(4)),
        found: true,
        actualAngle: parseFloat(angle.toFixed(4)),
        iterations,
        inRange: true,
        minAngle,
        maxAngle,
        solveTarget: "height",
      };
    }
    if (increasing) {
      if (angle < targetAngleDeg) lo = mid;
      else hi = mid;
    } else {
      if (angle > targetAngleDeg) lo = mid;
      else hi = mid;
    }
    if (hi - lo < TOL / 10) break;
  }

  const finalH = (lo + hi) / 2;
  const finalAngle = getDihedral(finalH);
  return {
    height: parseFloat(finalH.toFixed(4)),
    found: Math.abs(finalAngle - targetAngleDeg) < 0.05,
    actualAngle: parseFloat(finalAngle.toFixed(4)),
    iterations,
    inRange: true,
    minAngle,
    maxAngle,
    solveTarget: "height",
  };
}

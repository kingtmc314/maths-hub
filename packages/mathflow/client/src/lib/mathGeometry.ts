export type Lang = "zh" | "en";

export type Point = { x: number; y: number };
export type VertexName = "A" | "B" | "C";
export type TriangleVertices = { A: Point; B: Point; C: Point };
export type TriangleKind = "equilateral" | "right" | "obtuse" | "acute";

// Bijective coordinate transform between SVG space (y-down) and Textbook Cartesian space (y-up).
// 1 Cartesian unit = 40 SVG px; origin at (360, 360).
export const MATH_ORIGIN: Point = { x: 360, y: 360 };
export const MATH_SCALE = 40;

export function svgToMath(p: Point): Point {
  return {
    x: (p.x - MATH_ORIGIN.x) / MATH_SCALE,
    y: (MATH_ORIGIN.y - p.y) / MATH_SCALE,
  };
}

export function mathToSvg(p: Point): Point {
  return {
    x: MATH_ORIGIN.x + p.x * MATH_SCALE,
    y: MATH_ORIGIN.y - p.y * MATH_SCALE,
  };
}

export function verticesSvgToMath(v: TriangleVertices): TriangleVertices {
  return { A: svgToMath(v.A), B: svgToMath(v.B), C: svgToMath(v.C) };
}

export function verticesMathToSvg(v: TriangleVertices): TriangleVertices {
  return { A: mathToSvg(v.A), B: mathToSvg(v.B), C: mathToSvg(v.C) };
}

// Default acute triangle: A(-1, 7), B(-6, 0), C(6, 0) in math space.
// Exact integer circumcenter O(0, 1), exact integer orthocenter H(-1, 5), N(-0.5, 3).
export const initialVertices: TriangleVertices = verticesMathToSvg({
  A: { x: -1, y: 7 },
  B: { x: -6, y: 0 },
  C: { x: 6, y: 0 },
});

export type TrianglePreset = {
  id: string;
  zh: string;
  en: string;
  vertices: TriangleVertices;
};

export const TRIANGLE_PRESETS: TrianglePreset[] = [
  {
    id: "acute",
    zh: "銳角",
    en: "Acute",
    vertices: initialVertices,
  },
  {
    id: "right",
    zh: "直角",
    en: "Right",
    // 6-8-10 right triangle: O(0,3), H(-4,0), I(-2,2), R=5, r=2
    vertices: verticesMathToSvg({ A: { x: -4, y: 6 }, B: { x: -4, y: 0 }, C: { x: 4, y: 0 } }),
  },
  {
    id: "obtuse",
    zh: "鈍角",
    en: "Obtuse",
    vertices: verticesMathToSvg({ A: { x: -3, y: 3 }, B: { x: -6, y: 0 }, C: { x: 6, y: 0 } }),
  },
  {
    id: "isosceles",
    zh: "等腰",
    en: "Isosceles",
    vertices: verticesMathToSvg({ A: { x: 0, y: 7 }, B: { x: -5, y: 0 }, C: { x: 5, y: 0 } }),
  },
  {
    id: "equilateral",
    zh: "正三角形",
    en: "Equilateral",
    vertices: verticesMathToSvg({ A: { x: 0, y: 4 * Math.sqrt(3) }, B: { x: -4, y: 0 }, C: { x: 4, y: 0 } }),
  },
];

// --- Vector Primitives ---
export const add = (p: Point, q: Point): Point => ({ x: p.x + q.x, y: p.y + q.y });
export const subtract = (p: Point, q: Point): Point => ({ x: p.x - q.x, y: p.y - q.y });
export const scale = (p: Point, n: number): Point => ({ x: p.x * n, y: p.y * n });
export const dot = (p: Point, q: Point): number => p.x * q.x + p.y * q.y;
export const cross = (p: Point, q: Point): number => p.x * q.y - p.y * q.x;
export const length = (p: Point): number => Math.hypot(p.x, p.y);
export const distance = (p: Point, q: Point): number => length(subtract(p, q));
export const midpoint = (p: Point, q: Point): Point => add(p, scale(subtract(q, p), 0.5));
export const finitePoint = (p: Point): boolean => Number.isFinite(p.x) && Number.isFinite(p.y);
export const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));

export function triangleSignedArea(a: Point, b: Point, c: Point): number {
  return 0.5 * cross(subtract(b, a), subtract(c, a));
}

export function triangleArea(a: Point, b: Point, c: Point): number {
  return Math.abs(triangleSignedArea(a, b, c));
}

// --- Collinearity & Triangle Validation ---
export const MIN_SIDE_SVG = 4;
export const MIN_AREA_RATIO = 0.002;

export function isTriangleCollinear(v: TriangleVertices, minSide = MIN_SIDE_SVG): boolean {
  if (!v || ![v.A, v.B, v.C].every(p => p && finitePoint(p))) return true;
  const ab = subtract(v.B, v.A);
  const ac = subtract(v.C, v.A);
  const sides = [length(ab), length(ac), distance(v.B, v.C)];
  const longest = Math.max(...sides);
  if (!Number.isFinite(longest) || Math.min(...sides) < minSide) return true;
  const normalizedArea = Math.abs(cross(scale(ab, 1 / longest), scale(ac, 1 / longest)));
  return !Number.isFinite(normalizedArea) || normalizedArea < MIN_AREA_RATIO;
}

export function projectOntoLine(point: Point, start: Point, end: Point): { foot: Point; t: number } {
  const side = subtract(end, start);
  const sideLenSq = dot(side, side);
  if (sideLenSq === 0) return { foot: start, t: 0 };
  const t = dot(subtract(point, start), side) / sideLenSq;
  return { foot: add(start, scale(side, t)), t };
}

export function angleBisectorFoot(vertex: Point, p: Point, q: Point): Point {
  const vp = distance(vertex, p);
  const vq = distance(vertex, q);
  if (vp + vq === 0) return p;
  return add(p, scale(subtract(q, p), vp / (vp + vq)));
}

export function computeCircumcircle(v: TriangleVertices): { O: Point; radius: number } | null {
  if (isTriangleCollinear(v)) return null;
  const ab = subtract(v.B, v.A);
  const ac = subtract(v.C, v.A);
  const longest = Math.max(length(ab), length(ac), distance(v.B, v.C));
  const u = scale(ab, 1 / longest);
  const w = scale(ac, 1 / longest);
  const area2 = cross(u, w);
  if (!Number.isFinite(area2) || Math.abs(area2) < MIN_AREA_RATIO) return null;
  const uu = dot(u, u);
  const ww = dot(w, w);
  const denom = 2 * area2;
  const O = add(
    v.A,
    scale({ x: (w.y * uu - u.y * ww) / denom, y: (u.x * ww - w.x * uu) / denom }, longest)
  );
  const radius = distance(O, v.A);
  if (
    !finitePoint(O) ||
    !Number.isFinite(radius) ||
    radius <= 0 ||
    ![O.x - radius, O.x + radius, O.y - radius, O.y + radius, 8 * radius].every(Number.isFinite)
  ) {
    return null;
  }
  return { O, radius };
}

export function classifyTriangle({ A, B, C }: TriangleVertices): TriangleKind {
  const sq = (p: Point, q: Point) => (p.x - q.x) ** 2 + (p.y - q.y) ** 2;
  const lengths = [sq(A, B), sq(B, C), sq(C, A)].sort((a, b) => a - b);
  const tol = lengths[2] * 1e-10;
  if (lengths[2] - lengths[0] <= tol) return "equilateral";
  const diff = lengths[2] - lengths[1] - lengths[0];
  if (Math.abs(diff) <= tol) return "right";
  return diff > 0 ? "obtuse" : "acute";
}

export type TriangleGeometry = {
  A: Point;
  B: Point;
  C: Point;
  points: Point[];
  sides: [Point, Point][];
  sideLengths: number[];
  G: Point;
  I: Point;
  O: Point;
  H: Point;
  N: Point;
  feet: Point[];
  mids: Point[];
  orthomids: Point[];
  bisectors: Point[];
  inFoot: Point;
  inradius: number;
  circumradius: number;
  nineRadius: number;
  coincident: boolean;
  eulerStart: Point;
  eulerEnd: Point;
  altitudes: [Point, Point][];
  distOG: number;
  distGH: number;
  eulerRatio: number | null;
  distAG: number;
  distGM: number;
  centroidRatio: number;
  nineRadiusRatio: number;
  maxNineResidual: number;
  midD: Point;
  midE: Point;
  lenDE: number;
  lenBC: number;
  midlineRatio: number;
  areaTriangle: number;
  areaADE: number;
  midlineAreaRatio: number;
  parallelAngleDeg: number;
};

export function computeTriangleGeometry(v: TriangleVertices): TriangleGeometry {
  const { A, B, C } = v;
  const points = [A, B, C];
  const sides: [Point, Point][] = [
    [B, C],
    [C, A],
    [A, B],
  ];
  const sideLengths = sides.map(([p, q]) => distance(p, q));
  const longest = Math.max(...sideLengths);

  // Centroid G
  const G = add(A, scale(add(subtract(B, A), subtract(C, A)), 1 / 3));

  // Incenter I
  const perimeter = sideLengths[0] + sideLengths[1] + sideLengths[2];
  const I = add(
    A,
    add(
      scale(subtract(B, A), sideLengths[1] / perimeter),
      scale(subtract(C, A), sideLengths[2] / perimeter)
    )
  );

  // Circumcenter O (scale-normalized relative formula to avoid cancellation)
  const ab = subtract(B, A);
  const ac = subtract(C, A);
  const u = scale(ab, 1 / (longest || 1));
  const w = scale(ac, 1 / (longest || 1));
  const denom = 2 * cross(u, w);
  const uu = dot(u, u);
  const ww = dot(w, w);
  const O = add(
    A,
    scale({ x: (w.y * uu - u.y * ww) / denom, y: (u.x * ww - w.x * uu) / denom }, longest)
  );

  // Orthocenter H via Euler's exact vector identity: H = A + (B - O) + (C - O)
  const H = add(A, add(subtract(B, O), subtract(C, O)));

  const feet = points.map((vertex, index) => projectOntoLine(vertex, ...sides[index]).foot);
  const mids = sides.map(([p, q]) => midpoint(p, q));
  const orthomids = points.map(vertex => midpoint(vertex, H));
  const N = midpoint(O, H);
  const bisectors = points.map((vertex, index) => angleBisectorFoot(vertex, ...sides[index]));
  const inFoot = projectOntoLine(I, B, C).foot;

  const inradius = distance(I, inFoot);
  const circumradius = distance(O, A);
  const nineRadius = circumradius / 2;

  const oh = subtract(O, H);
  const ohLength = length(oh);
  const squaredSides = sideLengths.map(s => s * s);
  const coincident =
    Math.max(...squaredSides) - Math.min(...squaredSides) <= Math.max(...squaredSides) * 1e-10 ||
    ohLength === 0;
  const direction = coincident ? null : scale(oh, 1 / ohLength);
  const eulerStart = direction ? add(H, scale(direction, -longest * 0.08)) : H;
  const eulerEnd = direction ? add(O, scale(direction, longest * 0.08)) : O;

  const altitudes = points.map((vertex, index) => {
    const d = subtract(feet[index], vertex);
    const dd = dot(d, d);
    const t = dd > 0 ? dot(subtract(H, vertex), d) / dd : 0;
    return [
      add(vertex, scale(d, Math.min(0, 1, t))),
      add(vertex, scale(d, Math.max(0, 1, t))),
    ] as [Point, Point];
  });

  const distOG = distance(O, G);
  const distGH = distance(G, H);
  const eulerRatio = coincident || distOG < 1e-9 ? null : distGH / distOG;
  const distAG = distance(A, G);
  const distGM = distance(G, mids[0]);
  const centroidRatio = distGM > 1e-9 ? distAG / distGM : 2;

  const ninePoints = [...mids, ...feet, ...orthomids];
  const maxNineResidual = Math.max(...ninePoints.map(pt => Math.abs(distance(pt, N) - nineRadius)));

  const midD = midpoint(A, B);
  const midE = midpoint(A, C);
  const lenDE = distance(midD, midE);
  const lenBC = sideLengths[0];
  const midlineRatio = lenBC > 0 ? lenDE / lenBC : 0.5;
  const areaTriangle = triangleArea(A, B, C);
  const areaADE = triangleArea(A, midD, midE);
  const midlineAreaRatio = areaTriangle > 0 ? areaADE / areaTriangle : 0.25;
  const vecBC = subtract(C, B);
  const parallelAngleDeg =
    ((Math.atan2(-vecBC.y, vecBC.x) * 180) / Math.PI + 360) % 180;

  return {
    A,
    B,
    C,
    points,
    sides,
    sideLengths,
    G,
    I,
    O,
    H,
    N,
    feet,
    mids,
    orthomids,
    bisectors,
    inFoot,
    inradius,
    circumradius,
    nineRadius,
    coincident,
    eulerStart,
    eulerEnd,
    altitudes,
    distOG,
    distGH,
    eulerRatio,
    distAG,
    distGM,
    centroidRatio,
    nineRadiusRatio: circumradius > 0 ? nineRadius / circumradius : 0.5,
    maxNineResidual,
    midD,
    midE,
    lenDE,
    lenBC,
    midlineRatio,
    areaTriangle,
    areaADE,
    midlineAreaRatio,
    parallelAngleDeg,
  };
}

export function isValidTriangle(
  v: TriangleVertices,
  mode: "centers" | "nine" | "midline" = "centers"
): boolean {
  if (isTriangleCollinear(v)) return false;
  const g = computeTriangleGeometry(v);
  const derived = [
    g.G,
    g.I,
    g.O,
    g.H,
    ...g.feet,
    ...g.mids,
    ...g.bisectors,
    g.inFoot,
    g.eulerStart,
    g.eulerEnd,
    ...g.altitudes.flat(),
  ];
  const valid =
    derived.every(finitePoint) &&
    Number.isFinite(g.inradius) &&
    Number.isFinite(g.circumradius) &&
    Number.isFinite(g.O.x - g.circumradius) &&
    Number.isFinite(g.O.x + g.circumradius) &&
    Number.isFinite(g.O.y - g.circumradius) &&
    Number.isFinite(g.O.y + g.circumradius);
  if (!valid || mode !== "nine") return valid;
  return (
    [g.N, ...g.orthomids].every(finitePoint) &&
    Number.isFinite(g.N.x - g.nineRadius) &&
    Number.isFinite(g.N.x + g.nineRadius) &&
    Number.isFinite(g.N.y - g.nineRadius) &&
    Number.isFinite(g.N.y + g.nineRadius)
  );
}

// --- Simson Line Pure Engine ---
export type SimsonGeometry = {
  O: Point;
  radius: number;
  P: Point;
  angleDegrees: number;
  sides: [Point, Point][];
  projections: { foot: Point; t: number }[];
  feet: [Point, Point, Point];
  simson: [Point, Point] | null;
  collinearityAreaSvg: number;
  collinearityAreaMath: number;
  maxLineDeviationMath: number;
};

export const normalizeAngle360 = (deg: number): number => ((deg % 360) + 360) % 360;

export function computeSimsonGeometry(
  v: TriangleVertices,
  angleDegrees: number
): SimsonGeometry | null {
  const circle = computeCircumcircle(v);
  if (!circle) return null;
  const { O, radius } = circle;
  const angle = Number.isFinite(angleDegrees) ? normalizeAngle360(angleDegrees) : 0;
  const rad = (angle * Math.PI) / 180;
  const P = add(O, { x: radius * Math.cos(rad), y: radius * Math.sin(rad) });
  const sides: [Point, Point][] = [
    [v.B, v.C],
    [v.C, v.A],
    [v.A, v.B],
  ];
  const projections = sides.map(([start, end]) => projectOntoLine(P, start, end));
  const feet = [projections[0].foot, projections[1].foot, projections[2].foot] as [
    Point,
    Point,
    Point,
  ];
  if (![P, ...feet].every(finitePoint)) return null;

  // Choose the most widely separated pair of feet (safe even when P is at a vertex)
  let first = feet[0];
  let last = feet[1];
  let middle = feet[2];
  let maxDist = distance(first, last);
  const pairs: [number, number, number][] = [
    [0, 2, 1],
    [1, 2, 0],
  ];
  for (const [i, j, k] of pairs) {
    const d = distance(feet[i], feet[j]);
    if (d > maxDist) {
      first = feet[i];
      last = feet[j];
      middle = feet[k];
      maxDist = d;
    }
  }
  let simson: [Point, Point] | null = null;
  let maxLineDeviationSvg = 0;
  if (Number.isFinite(maxDist) && maxDist > radius * 1e-12) {
    const direction = scale(subtract(last, first), 1 / maxDist);
    const extension = radius * 0.1;
    simson = [
      add(first, scale(direction, -extension)),
      add(last, scale(direction, extension)),
    ];
    maxLineDeviationSvg = Math.abs(cross(subtract(middle, first), direction));
  }
  if (simson && !simson.every(finitePoint)) return null;

  const collinearityAreaSvg = triangleArea(feet[0], feet[1], feet[2]);
  const collinearityAreaMath = collinearityAreaSvg / (MATH_SCALE * MATH_SCALE);
  const maxLineDeviationMath = maxLineDeviationSvg / MATH_SCALE;

  return {
    O,
    radius,
    P,
    angleDegrees: angle,
    sides,
    projections,
    feet,
    simson,
    collinearityAreaSvg,
    collinearityAreaMath,
    maxLineDeviationMath,
  };
}

// --- Inscribed Angle Theorem Pure Engine (Full 360° A, B, C + Major/Minor Arc + Cyclic Quad) ---
export const INSCRIBED_CENTER: Point = { x: 380, y: 225 };
export const INSCRIBED_RADIUS = 152;

export type InscribedAngles = {
  angleA: number;
  angleB: number;
  angleC: number;
};

export const INITIAL_INSCRIBED_ANGLES: InscribedAngles = {
  angleA: 145,
  angleB: 35,
  angleC: 270,
};

export type InscribedPreset = {
  id: string;
  zh: string;
  en: string;
  angles: InscribedAngles;
};

export const INSCRIBED_PRESETS: InscribedPreset[] = [
  {
    id: "major",
    zh: "優弧 110°",
    en: "Major 110°",
    angles: { angleA: 145, angleB: 35, angleC: 270 },
  },
  {
    id: "semicircle",
    zh: "半圓 180°",
    en: "Thales 180°",
    angles: { angleA: 180, angleB: 0, angleC: 245 },
  },
  {
    id: "minor",
    zh: "劣弧 250°",
    en: "Minor 250°",
    angles: { angleA: 145, angleB: 35, angleC: 90 },
  },
  {
    id: "acute",
    zh: "銳角 80°",
    en: "Acute 80°",
    angles: { angleA: 130, angleB: 50, angleC: 285 },
  },
];

export function shortestAngleDiff(a: number, b: number): number {
  return ((a - b + 540) % 360) - 180;
}

export function resolveDraggedCircleAngle(
  which: "A" | "B" | "C",
  candidateDeg: number,
  current: InscribedAngles
): InscribedAngles {
  const cand = normalizeAngle360(candidateDeg);
  const MIN_AB = 12;
  const MIN_C_GAP = 3;

  if (which === "C") {
    let nextC = cand;
    for (const anchor of [current.angleA, current.angleB]) {
      const diff = shortestAngleDiff(nextC, anchor);
      if (Math.abs(diff) < MIN_C_GAP) {
        nextC = normalizeAngle360(anchor + (diff >= 0 ? MIN_C_GAP : -MIN_C_GAP));
      }
    }
    return { ...current, angleC: nextC };
  }

  const otherAB = which === "A" ? current.angleB : current.angleA;
  let nextEndpoint = cand;
  const diffAB = shortestAngleDiff(nextEndpoint, otherAB);
  if (Math.abs(diffAB) < MIN_AB) {
    nextEndpoint = normalizeAngle360(otherAB + (diffAB >= 0 ? MIN_AB : -MIN_AB));
  }
  let nextC = current.angleC;
  const diffC = shortestAngleDiff(nextC, nextEndpoint);
  if (Math.abs(diffC) < MIN_C_GAP) {
    nextC = normalizeAngle360(nextEndpoint + (diffC >= 0 ? MIN_C_GAP : -MIN_C_GAP));
  }
  return which === "A"
    ? { angleA: nextEndpoint, angleB: current.angleB, angleC: nextC }
    : { angleA: current.angleA, angleB: nextEndpoint, angleC: nextC };
}

export type InscribedAngleGeometry = {
  O: Point;
  R: number;
  A: Point;
  B: Point;
  C: Point;
  T: Point;
  CPrime: Point;
  angleA: number;
  angleB: number;
  angleC: number;
  centralAngle: number;
  inscribedAngle: number;
  minorCentralAngle: number;
  majorCentralAngle: number;
  majorArcInscribedAngle: number;
  minorArcInscribedAngle: number;
  cOnMinorArc: boolean;
  isSemicircle: boolean;
  arcStartDeg: number;
  arcEndDeg: number;
  arcSpanDeg: number;
  interceptedArcPath: string;
  centralBisectorRad: number;
  inscribedBisectorRad: number;
  buildCentralSectorPath: (radius: number) => string;
  buildInscribedSectorPath: (radius: number) => string;
};

export function pointOnCircle(O: Point, R: number, deg: number): Point {
  const r = (deg * Math.PI) / 180;
  return { x: O.x + R * Math.cos(r), y: O.y + R * Math.sin(r) };
}

export function computeInscribedAngleGeometry(
  angles: InscribedAngles,
  O: Point = INSCRIBED_CENTER,
  R: number = INSCRIBED_RADIUS
): InscribedAngleGeometry {
  const angleA = normalizeAngle360(angles.angleA);
  const angleB = normalizeAngle360(angles.angleB);
  const angleC = normalizeAngle360(angles.angleC);

  const A = pointOnCircle(O, R, angleA);
  const B = pointOnCircle(O, R, angleB);
  const C = pointOnCircle(O, R, angleC);
  const T = pointOnCircle(O, R, normalizeAngle360(angleC + 180));

  const spanAB = normalizeAngle360(angleB - angleA) || 180;
  const spanBA = 360 - spanAB;
  const deltaCFromA = normalizeAngle360(angleC - angleA);

  const cOnArcAB = deltaCFromA > 0 && deltaCFromA < spanAB;
  const arcStartDeg = cOnArcAB ? angleB : angleA;
  const arcEndDeg = cOnArcAB ? angleA : angleB;
  const arcSpanDeg = cOnArcAB ? spanBA : spanAB;

  const centralAngle = arcSpanDeg;
  const inscribedAngle = centralAngle / 2;

  const minorCentralAngle = Math.min(spanAB, spanBA);
  const majorCentralAngle = Math.max(spanAB, spanBA);
  const majorArcInscribedAngle = minorCentralAngle / 2;
  const minorArcInscribedAngle = majorCentralAngle / 2;

  const isSemicircle = Math.abs(minorCentralAngle - 180) < 0.35;
  const cOnMinorArc = !isSemicircle && centralAngle > 180;

  const startPt = pointOnCircle(O, R, arcStartDeg);
  const endPt = pointOnCircle(O, R, arcEndDeg);
  const largeArc = arcSpanDeg > 180 ? 1 : 0;
  const interceptedArcPath = `M ${startPt.x} ${startPt.y} A ${R} ${R} 0 ${largeArc} 1 ${endPt.x} ${endPt.y}`;

  const centralMidDeg = normalizeAngle360(arcStartDeg + arcSpanDeg / 2);
  const centralBisectorRad = (centralMidDeg * Math.PI) / 180;
  const CPrime = pointOnCircle(O, R, centralMidDeg);

  const rayA = Math.atan2(A.y - C.y, A.x - C.x);
  const rayB = Math.atan2(B.y - C.y, B.x - C.x);
  const turn = ((((rayB - rayA) + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
  const inscribedBisectorRad = rayA + turn / 2;

  const buildCentralSectorPath = (radius: number) => {
    const s = pointOnCircle(O, radius, arcStartDeg);
    const e = pointOnCircle(O, radius, arcEndDeg);
    return `M ${O.x} ${O.y} L ${s.x} ${s.y} A ${radius} ${radius} 0 ${largeArc} 1 ${e.x} ${e.y} Z`;
  };

  const buildInscribedSectorPath = (radius: number) => {
    const s = { x: C.x + radius * Math.cos(rayA), y: C.y + radius * Math.sin(rayA) };
    const e = {
      x: C.x + radius * Math.cos(rayA + turn),
      y: C.y + radius * Math.sin(rayA + turn),
    };
    return `M ${C.x} ${C.y} L ${s.x} ${s.y} A ${radius} ${radius} 0 0 ${turn >= 0 ? 1 : 0} ${e.x} ${e.y} Z`;
  };

  return {
    O,
    R,
    A,
    B,
    C,
    T,
    CPrime,
    angleA,
    angleB,
    angleC,
    centralAngle,
    inscribedAngle,
    minorCentralAngle,
    majorCentralAngle,
    majorArcInscribedAngle,
    minorArcInscribedAngle,
    cOnMinorArc,
    isSemicircle,
    arcStartDeg,
    arcEndDeg,
    arcSpanDeg,
    interceptedArcPath,
    centralBisectorRad,
    inscribedBisectorRad,
    buildCentralSectorPath,
    buildInscribedSectorPath,
  };
}

// --- Radical Simplifier & Dynamic Algebraic Proof Helpers ---
export function formatRadical(n: number): {
  latex: string;
  plain: string;
  isExactInt: boolean;
} {
  if (!Number.isInteger(n) || n < 0) {
    const val = Math.sqrt(Math.max(0, n));
    const s = val.toFixed(2).replace(/\.?0+$/, "");
    return { latex: s, plain: s, isExactInt: false };
  }
  if (n === 0) return { latex: "0", plain: "0", isExactInt: true };
  let outside = 1;
  let inside = n;
  for (let d = 2; d * d <= inside; d++) {
    while (inside % (d * d) === 0) {
      outside *= d;
      inside /= d * d;
    }
  }
  if (inside === 1) {
    return { latex: String(outside), plain: String(outside), isExactInt: true };
  }
  if (outside === 1) {
    return { latex: `\\sqrt{${inside}}`, plain: `√${inside}`, isExactInt: false };
  }
  return {
    latex: `${outside}\\sqrt{${inside}}`,
    plain: `${outside}√${inside}`,
    isExactInt: false,
  };
}

export type PythagorasMetrics = {
  a: number;
  b: number;
  a2: number;
  b2: number;
  c2: number;
  c: number;
  cLatex: string;
  cPlain: string;
  cIsExactInt: boolean;
  outerSide: number;
  outerArea: number;
  triangleArea: number;
  fourTrianglesArea: number;
};

export function computePythagorasMetrics(a: number, b: number): PythagorasMetrics {
  const a2 = a * a;
  const b2 = b * b;
  const c2 = a2 + b2;
  const c = Math.sqrt(c2);
  const rad = formatRadical(c2);
  const outerSide = a + b;
  return {
    a,
    b,
    a2,
    b2,
    c2,
    c,
    cLatex: rad.latex,
    cPlain: rad.plain,
    cIsExactInt: rad.isExactInt,
    outerSide,
    outerArea: outerSide * outerSide,
    triangleArea: (a * b) / 2,
    fourTrianglesArea: 2 * a * b,
  };
}

export const PYTHAGORAS_PRESETS: { label: string; a: number; b: number }[] = [
  { label: "(3, 4, 5)", a: 3, b: 4 },
  { label: "(6, 8, 10)", a: 6, b: 8 },
  { label: "(1, 1, √2)", a: 1, b: 1 },
  { label: "(3, 5, √34)", a: 3, b: 5 },
];

export type SumOfSquaresMetrics = {
  a: number;
  b: number;
  sum: number;
  a2: number;
  ab: number;
  twoAb: number;
  b2: number;
  totalArea: number;
};

export function computeSumOfSquaresMetrics(a: number, b: number): SumOfSquaresMetrics {
  const sum = a + b;
  const a2 = a * a;
  const ab = a * b;
  const twoAb = 2 * ab;
  const b2 = b * b;
  return {
    a,
    b,
    sum,
    a2,
    ab,
    twoAb,
    b2,
    totalArea: sum * sum,
  };
}

export const SQUARES_PRESETS: { label: string; a: number; b: number }[] = [
  { label: "5 + 3", a: 5, b: 3 },
  { label: "3 + 2", a: 3, b: 2 },
  { label: "6 + 4", a: 6, b: 4 },
  { label: "4 + 4", a: 4, b: 4 },
];

export const ODD_LAYER_COLORS = [
  "#2563eb", // 1: cobalt
  "#e11d48", // 3: crimson
  "#059669", // 5: emerald
  "#d97706", // 7: amber
  "#7c3aed", // 9: violet
  "#0891b2", // 11: cyan
  "#db2777", // 13: magenta
  "#65a30d", // 15: lime
  "#ea580c", // 17: burnt orange
  "#4f46e5", // 19: indigo
];

export type OddSumMetrics = {
  n: number;
  layers: number[];
  partialSums: number[];
  lastOdd: number;
  sum: number;
  seriesText: string;
};

export function computeOddSumMetrics(nRaw: number): OddSumMetrics {
  const n = Math.max(1, Math.min(20, Math.round(nRaw)));
  const layers = Array.from({ length: n }, (_, k) => 2 * k + 1);
  const partialSums = Array.from({ length: n }, (_, k) => (k + 1) * (k + 1));
  const lastOdd = 2 * n - 1;
  const sum = n * n;
  const seriesText =
    n <= 5 ? layers.join(" + ") : `1 + 3 + 5 + \\cdots + ${lastOdd}`;
  return { n, layers, partialSums, lastOdd, sum, seriesText };
}

export function fmt(n: number, digits = 2): string {
  if (!Number.isFinite(n)) return "—";
  const rounded = Math.abs(n) < 1e-10 ? 0 : n;
  return rounded.toFixed(digits).replace(/\.?0+$/, "") || "0";
}

export function fmtFixed(n: number, digits = 2): string {
  if (!Number.isFinite(n)) return "—";
  const clean = Math.abs(n) < 1e-10 ? 0 : n;
  return clean.toFixed(digits);
}

export function fmtCoord(p: Point, digits = 2): string {
  return `(${fmt(p.x, digits)}, ${fmt(p.y, digits)})`;
}

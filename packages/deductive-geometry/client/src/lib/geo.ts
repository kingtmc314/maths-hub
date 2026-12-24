/**
 * Small geometry toolkit for the animated plates.
 * All coordinates are SVG user units, so +y points down.
 */

export type Pt = [number, number];

export const P = (x: number, y: number): Pt => [x, y];

export const add = (a: Pt, b: Pt): Pt => [a[0] + b[0], a[1] + b[1]];
export const sub = (a: Pt, b: Pt): Pt => [a[0] - b[0], a[1] - b[1]];
export const mul = (a: Pt, k: number): Pt => [a[0] * k, a[1] * k];
export const mid = (a: Pt, b: Pt): Pt => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
export const dist = (a: Pt, b: Pt): number => Math.hypot(b[0] - a[0], b[1] - a[1]);
export const lerp = (a: Pt, b: Pt, t: number): Pt => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
];

export const unit = (a: Pt, b: Pt): Pt => {
  const d = dist(a, b) || 1;
  return [(b[0] - a[0]) / d, (b[1] - a[1]) / d];
};

export const perp = (v: Pt): Pt => [-v[1], v[0]];

export const rad = (deg: number): number => (deg * Math.PI) / 180;
export const deg = (r: number): number => (r * 180) / Math.PI;

/** Direction of v -> p, in degrees, measured clockwise from +x (SVG space). */
export const angleOf = (v: Pt, p: Pt): number => deg(Math.atan2(p[1] - v[1], p[0] - v[0]));

/** Wrap an angle difference into (-180, 180]. */
export function norm180(a: number): number {
  const x = (((a + 180) % 360) + 360) % 360;
  return x - 180 === -180 ? 180 : x - 180;
}

export function rotate(p: Pt, origin: Pt, degrees: number): Pt {
  const r = rad(degrees);
  const c = Math.cos(r);
  const s = Math.sin(r);
  const dx = p[0] - origin[0];
  const dy = p[1] - origin[1];
  return [origin[0] + dx * c - dy * s, origin[1] + dx * s + dy * c];
}

const n2 = (v: number): string => (Math.round(v * 100) / 100).toString();

export function pointsAttr(points: Pt[]): string {
  return points.map((p) => `${n2(p[0])},${n2(p[1])}`).join(" ");
}

export function polyPath(points: Pt[], close = true): string {
  if (points.length === 0) return "";
  const head = `M ${n2(points[0][0])} ${n2(points[0][1])}`;
  const rest = points
    .slice(1)
    .map((p) => `L ${n2(p[0])} ${n2(p[1])}`)
    .join(" ");
  return `${head} ${rest}${close ? " Z" : ""}`;
}

/** Arc path from `start` degrees, sweeping `delta` degrees (signed). */
export function arcPath(c: Pt, r: number, start: number, delta: number): string {
  const s = rad(start);
  const e = rad(start + delta);
  const p1: Pt = [c[0] + r * Math.cos(s), c[1] + r * Math.sin(s)];
  const p2: Pt = [c[0] + r * Math.cos(e), c[1] + r * Math.sin(e)];
  const large = Math.abs(delta) > 180 ? 1 : 0;
  const sweep = delta > 0 ? 1 : 0;
  return `M ${n2(p1[0])} ${n2(p1[1])} A ${n2(r)} ${n2(r)} 0 ${large} ${sweep} ${n2(p2[0])} ${n2(p2[1])}`;
}

export type Span = { start: number; delta: number; end: number };

/** The angle sweep at vertex v between rays v->a and v->b. */
export function angleSpan(v: Pt, a: Pt, b: Pt, reflex = false): Span {
  const start = angleOf(v, a);
  let delta = norm180(angleOf(v, b) - start);
  if (reflex) delta = delta - Math.sign(delta || 1) * 360;
  return { start, delta, end: start + delta };
}

export function angleArcPath(v: Pt, a: Pt, b: Pt, r: number, reflex = false): string {
  const s = angleSpan(v, a, b, reflex);
  return arcPath(v, r, s.start, s.delta);
}

/** A point on the angle bisector of ∠(a, v, b), `r` away from v. */
export function angleLabelPos(v: Pt, a: Pt, b: Pt, r: number, reflex = false): Pt {
  const s = angleSpan(v, a, b, reflex);
  const m = rad(s.start + s.delta / 2);
  return [v[0] + r * Math.cos(m), v[1] + r * Math.sin(m)];
}

/** Tick marks across segment a-b, centred on its midpoint. */
export function tickSegments(a: Pt, b: Pt, count = 1, size = 7, gap = 7): Array<[Pt, Pt]> {
  const u = unit(a, b);
  const nv = perp(u);
  const m = mid(a, b);
  const out: Array<[Pt, Pt]> = [];
  for (let i = 0; i < count; i += 1) {
    const offset = (i - (count - 1) / 2) * gap;
    const c: Pt = [m[0] + u[0] * offset, m[1] + u[1] * offset];
    out.push([
      [c[0] - nv[0] * (size / 2), c[1] - nv[1] * (size / 2)],
      [c[0] + nv[0] * (size / 2), c[1] + nv[1] * (size / 2)],
    ]);
  }
  return out;
}

/** Chevron marks along a-b pointing in the a->b direction. */
export function parallelChevrons(a: Pt, b: Pt, count = 1, size = 9): string[] {
  const u = unit(a, b);
  const nv = perp(u);
  const m = mid(a, b);
  const out: string[] = [];
  for (let i = 0; i < count; i += 1) {
    const offset = (i - (count - 1) / 2) * (size * 0.95);
    const c: Pt = [m[0] + u[0] * offset, m[1] + u[1] * offset];
    const tip: Pt = [c[0] + u[0] * size * 0.62, c[1] + u[1] * size * 0.62];
    const back: Pt = [c[0] - u[0] * size * 0.34, c[1] - u[1] * size * 0.34];
    const l: Pt = [back[0] + nv[0] * size * 0.52, back[1] + nv[1] * size * 0.52];
    const r: Pt = [back[0] - nv[0] * size * 0.52, back[1] - nv[1] * size * 0.52];
    out.push(`M ${n2(l[0])} ${n2(l[1])} L ${n2(tip[0])} ${n2(tip[1])} L ${n2(r[0])} ${n2(r[1])}`);
  }
  return out;
}

export function rightAnglePath(v: Pt, a: Pt, b: Pt, size = 13): string {
  const u1 = unit(v, a);
  const u2 = unit(v, b);
  const p1: Pt = [v[0] + u1[0] * size, v[1] + u1[1] * size];
  const p3: Pt = [v[0] + (u1[0] + u2[0]) * size, v[1] + (u1[1] + u2[1]) * size];
  const p2: Pt = [v[0] + u2[0] * size, v[1] + u2[1] * size];
  return `M ${n2(p1[0])} ${n2(p1[1])} L ${n2(p3[0])} ${n2(p3[1])} L ${n2(p2[0])} ${n2(p2[1])}`;
}

/** Regular polygon with the first vertex at the top. */
export function regularPolygon(n: number, cx: number, cy: number, r: number, start = -90): Pt[] {
  return Array.from({ length: n }, (_, i) => {
    const a = rad(start + (360 * i) / n);
    return [cx + r * Math.cos(a), cy + r * Math.sin(a)] as Pt;
  });
}

/** Foot of the perpendicular from p to line a-b. */
export function footOfPerp(p: Pt, a: Pt, b: Pt): Pt {
  const ab = sub(b, a);
  const t = ((p[0] - a[0]) * ab[0] + (p[1] - a[1]) * ab[1]) / (ab[0] * ab[0] + ab[1] * ab[1]);
  return [a[0] + ab[0] * t, a[1] + ab[1] * t];
}

/** Intersection of two infinite lines (a,b) and (c,d). */
export function intersect(a: Pt, b: Pt, c: Pt, d: Pt): Pt {
  const r = sub(b, a);
  const s = sub(d, c);
  const den = r[0] * s[1] - r[1] * s[0];
  if (Math.abs(den) < 1e-9) return mid(a, c);
  const t = ((c[0] - a[0]) * s[1] - (c[1] - a[1]) * s[0]) / den;
  return [a[0] + r[0] * t, a[1] + r[1] * t];
}

export const fmt = (v: number, digits = 1): string => {
  const s = v.toFixed(digits);
  return s.replace(/\.0+$/, "");
};

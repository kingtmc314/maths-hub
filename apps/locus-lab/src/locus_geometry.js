/*
 * Offline Cartesian locus geometry. No dependencies.
 *
 * Geo.line({m, k, vertical}) -> unit-normal {a,b,c}, for ax+by+c=0.
 * Geo.signed(line, point), Geo.foot(line, point), Geo.distance(line, point)
 *   accept a unit-normal line (such as the result of Geo.line).
 * Geo.build(id, cfg) -> {paths, error}; IDs 1 through 7.
 * Geo.project(path, point) -> a closest point on the path. For a circle with
 *   excluded points, a 1e-5-radian exclusion margin makes the otherwise
 *   unattainable closest point practical and well-defined.
 * Geo.pathPoints(path, {xmin,xmax,ymin,ymax}) -> ordered points. Lines are
 *   clipped exactly; circles have 240 intervals. A parabola may leave the box
 *   between two visible branches, so its ordered polyline can include points
 *   outside the box. Clip the drawing to the viewport to avoid stray pixels.
 */
const Geo = (() => {
  'use strict';

  const ANGLE_EPS = 8 * Number.EPSILON;
  const ANGULAR_MARGIN = 1e-5;
  const TAU = 2 * Math.PI;
  const finite = Number.isFinite;

  function pointOK(p) {
    return !!p && finite(p.x) && finite(p.y);
  }

  function requirePoint(p, name) {
    if (!pointOK(p)) throw new Error(name + ' must be a finite point {x,y}');
    return p;
  }

  function line(L) {
    if (!L || !finite(L.k)) throw new Error('Line k must be finite');
    if (L.vertical) return { a: 1, b: 0, c: -L.k };
    if (!finite(L.m)) throw new Error('Line m must be finite');
    const h = Math.hypot(L.m, 1);
    return { a: -L.m / h, b: 1 / h, c: -L.k / h };
  }

  function signed(l, pt) {
    requirePoint(pt, 'Point');
    if (!l || !finite(l.a) || !finite(l.b) || !finite(l.c)) {
      throw new Error('Expected a line {a,b,c}');
    }
    return l.a * pt.x + l.b * pt.y + l.c;
  }

  function foot(l, pt) {
    const s = signed(l, pt);
    return { x: pt.x - s * l.a, y: pt.y - s * l.b };
  }

  function distance(l, pt) {
    return Math.abs(signed(l, pt));
  }

  function normalizeLine(a, b, c) {
    const h = Math.hypot(a, b);
    if (!(h > 0) || !finite(h) || !finite(c)) throw new Error('Degenerate line');
    return { kind: 'line', a: a / h, b: b / h, c: c / h };
  }

  function areParallel(l1, l2) {
    return Math.abs(l1.a * l2.b - l1.b * l2.a) <= ANGLE_EPS;
  }

  // Align unit normals before comparing offsets; the same geometric line can
  // have coefficients of either sign.
  function align(l1, l2) {
    const s = l1.a * l2.a + l1.b * l2.b < 0 ? -1 : 1;
    return { a: s * l2.a, b: s * l2.b, c: s * l2.c };
  }

  function build(id, cfg) {
    try {
      if (!Number.isInteger(id) || id < 1 || id > 7) {
        throw new Error('Locus id must be an integer from 1 to 7');
      }
      if (!cfg || typeof cfg !== 'object') throw new Error('Missing configuration');
      let a, b, l1, l2, l2a, mid, dx, dy, len, s, h, v, n, p;
      switch (id) {
        case 1:
          a = requirePoint(cfg.A, 'A');
          if (!finite(cfg.r) || cfg.r <= 0) throw new Error('Radius r must be positive');
          return { paths: [{ kind: 'circle', cx: a.x, cy: a.y, r: cfg.r }], error: null };
        case 2:
          a = requirePoint(cfg.A, 'A');
          b = requirePoint(cfg.B, 'B');
          dx = b.x - a.x;
          dy = b.y - a.y;
          len = Math.hypot(dx, dy);
          if (!(len > 0)) throw new Error('A and B must be distinct');
          if (!finite(len)) throw new Error('Coordinates are too large');
          mid = { x: a.x + dx / 2, y: a.y + dy / 2 };
          dx /= len;
          dy /= len;
          return { paths: [normalizeLine(dx, dy, -(dx * mid.x + dy * mid.y))], error: null };
        case 3:
          l1 = line(cfg.L1);
          if (!finite(cfg.d) || cfg.d <= 0) throw new Error('Distance d must be positive');
          return {
            paths: [
              { kind: 'line', a: l1.a, b: l1.b, c: l1.c - cfg.d },
              { kind: 'line', a: l1.a, b: l1.b, c: l1.c + cfg.d }
            ], error: null
          };
        case 4:
          l1 = line(cfg.L1);
          l2 = line(cfg.L2);
          if (!areParallel(l1, l2)) throw new Error('The two lines must be parallel');
          l2a = align(l1, l2);
          if (l1.c === l2a.c) throw new Error('The two lines must be distinct');
          return { paths: [normalizeLine(l1.a, l1.b, (l1.c + l2a.c) / 2)], error: null };
        case 5:
          l1 = line(cfg.L1);
          l2 = line(cfg.L2);
          if (areParallel(l1, l2)) throw new Error('The two lines must intersect; parallel or coincident lines are degenerate');
          return {
            paths: [
              normalizeLine(l1.a + l2.a, l1.b + l2.b, l1.c + l2.c),
              normalizeLine(l1.a - l2.a, l1.b - l2.b, l1.c - l2.c)
            ], error: null
          };
        case 6:
          a = requirePoint(cfg.A, 'A');
          b = requirePoint(cfg.B, 'B');
          dx = b.x - a.x;
          dy = b.y - a.y;
          len = Math.hypot(dx, dy);
          if (!(len > 0)) throw new Error('A and B must be distinct');
          if (!finite(len)) throw new Error('Coordinates are too large');
          return {
            paths: [{
              kind: 'circle', cx: a.x + dx / 2, cy: a.y + dy / 2,
              r: len / 2, exclude: [{ x: a.x, y: a.y }, { x: b.x, y: b.y }]
            }], error: null
          };
        case 7:
          a = requirePoint(cfg.F, 'F');
          l1 = line(cfg.L1);
          s = signed(l1, a);
          // Error bound scales with the arithmetic involved, not with an
          // arbitrary absolute distance: small but valid diagrams still work.
          if (Math.abs(s) <= 4 * Number.EPSILON *
              (Math.abs(l1.a * a.x) + Math.abs(l1.b * a.y) + Math.abs(l1.c))) {
            throw new Error('Focus F must not lie on the directrix');
          }
          h = foot(l1, a);
          v = { x: h.x + (a.x - h.x) / 2, y: h.y + (a.y - h.y) / 2 };
          n = { x: Math.sign(s) * l1.a, y: Math.sign(s) * l1.b };
          p = Math.abs(s) / 2;
          return { paths: [{ kind: 'parabola', v, t: { x: -n.y, y: n.x }, n, p }], error: null };
      }
    } catch (err) {
      return { paths: [], error: err instanceof Error ? err.message : String(err) };
    }
  }

  function wrapAngle(x) {
    return Math.atan2(Math.sin(x), Math.cos(x));
  }

  function circleProject(path, pt) {
    if (!finite(path.cx) || !finite(path.cy) || !finite(path.r) || path.r <= 0) {
      throw new Error('Invalid circle');
    }
    const target = Math.atan2(pt.y - path.cy, pt.x - path.cx);
    const excluded = Array.isArray(path.exclude) ? path.exclude.filter(pointOK).map(q =>
      Math.atan2(q.y - path.cy, q.x - path.cx)) : [];
    // The small addition makes the measured angular separation at least the
    // requested margin despite floating-point rounding at the boundary.
    const safeMargin = ANGULAR_MARGIN + 1e-12;
    const allowed = angle => excluded.every(e => Math.abs(wrapAngle(angle - e)) >= ANGULAR_MARGIN);
    let angle = target;
    if (!allowed(angle)) {
      const candidates = [];
      for (const e of excluded) candidates.push(e - safeMargin, e + safeMargin);
      let best = Infinity;
      for (const candidate of candidates) {
        if (!allowed(candidate)) continue;
        const delta = Math.abs(wrapAngle(candidate - target));
        if (delta < best) { best = delta; angle = candidate; }
      }
      if (!finite(best)) throw new Error('Exclusion margins cover the entire circle');
    }
    return { x: path.cx + path.r * Math.cos(angle), y: path.cy + path.r * Math.sin(angle) };
  }

  function parabolaPoint(path, u) {
    const w = (u / (4 * path.p)) * u;
    return { x: path.v.x + u * path.t.x + w * path.n.x,
             y: path.v.y + u * path.t.y + w * path.n.y };
  }

  function checkParabola(path) {
    if (!pointOK(path.v) || !pointOK(path.t) || !pointOK(path.n) || !finite(path.p) || path.p <= 0) {
      throw new Error('Invalid parabola');
    }
  }

  // Minimize (u-x)^2 + (u^2/(4p)-y)^2. The stationary equation is
  // u^3 + (8p^2-4py)u - 8p^2*x = 0. The global minimizer must have
  // the same sign as x: reflecting u to -u strictly improves the objective
  // otherwise. There is exactly one positive cubic root when |x| > 0.
  // At x=0, if the cubic has two symmetric global minima, choose the
  // negative-u one deterministically. Scaled, bracketed Newton iteration
  // is used rather than relying on a single local projection or seed.
  function nearestParabolaU(path, pt) {
    const dx = pt.x - path.v.x, dy = pt.y - path.v.y;
    const x = dx * path.t.x + dy * path.t.y;
    const y = dx * path.n.x + dy * path.n.y;
    const p = path.p;
    const A = 8 * p * p - 4 * p * y;
    if (x === 0) return A < 0 ? -Math.sqrt(-A) : 0;
    const C = 8 * p * p * Math.abs(x);
    if (!finite(A) || !finite(C)) throw new Error('Coordinates too large for parabola projection');
    if (C === 0) return A < 0 ? Math.sign(x) * Math.sqrt(-A) : 0;
    const scale = Math.max(1, Math.sqrt(Math.abs(A)), Math.cbrt(C));
    const aa = (A / scale) / scale;
    const cc = ((C / scale) / scale) / scale;
    let lo = aa < 0 ? Math.sqrt(-aa) : 0;
    let hi = 2;
    let z;
    if (aa >= 0) {
      z = aa > 0 ? Math.min(Math.cbrt(cc), cc / aa) : Math.cbrt(cc);
    } else {
      z = Math.max(lo, Math.cbrt(cc));
    }
    z = Math.max(lo, Math.min(hi, z));
    for (let i = 0; i < 100; i++) {
      const f = z * z * z + aa * z - cc;
      if (f === 0) break;
      if (f > 0) hi = z; else lo = z;
      const deriv = 3 * z * z + aa;
      let next = deriv > 0 ? z - f / deriv : NaN;
      if (!finite(next) || next <= lo || next >= hi) next = lo + (hi - lo) / 2;
      if (next === z) break;
      z = next;
    }
    return Math.sign(x) * z * scale;
  }

  function project(path, pt) {
    requirePoint(pt, 'Point');
    if (!path || typeof path !== 'object') throw new Error('Missing path');
    if (path.kind === 'line') return foot(path, pt);
    if (path.kind === 'circle') return circleProject(path, pt);
    if (path.kind === 'parabola') {
      checkParabola(path);
      return parabolaPoint(path, nearestParabolaU(path, pt));
    }
    throw new Error('Unknown path kind');
  }

  function checkBounds(bounds) {
    if (!bounds || !finite(bounds.xmin) || !finite(bounds.xmax) ||
        !finite(bounds.ymin) || !finite(bounds.ymax) ||
        bounds.xmin > bounds.xmax || bounds.ymin > bounds.ymax) {
      throw new Error('Invalid bounds');
    }
  }

  function clipLine(path, bounds) {
    if (!finite(path.a) || !finite(path.b) || !finite(path.c)) throw new Error('Invalid line');
    const h = Math.hypot(path.a, path.b);
    if (!(h > 0)) throw new Error('Invalid line');
    const a = path.a / h, b = path.b / h, c = path.c / h;
    const x0 = -a * c, y0 = -b * c;
    const vx = -b, vy = a;
    let lo = -Infinity, hi = Infinity;
    function slab(origin, velocity, min, max) {
      if (velocity === 0) return origin >= min && origin <= max;
      let t1 = (min - origin) / velocity;
      let t2 = (max - origin) / velocity;
      if (t1 > t2) [t1, t2] = [t2, t1];
      lo = Math.max(lo, t1);
      hi = Math.min(hi, t2);
      return lo <= hi;
    }
    if (!slab(x0, vx, bounds.xmin, bounds.xmax) ||
        !slab(y0, vy, bounds.ymin, bounds.ymax)) return [];
    // Clamp microscopic floating error at the box edges.
    const pointAt = t => ({
      x: Math.min(bounds.xmax, Math.max(bounds.xmin, x0 + t * vx)),
      y: Math.min(bounds.ymax, Math.max(bounds.ymin, y0 + t * vy))
    });
    const first = pointAt(lo), last = pointAt(hi);
    return lo === hi ? [first] : [first, last];
  }

  // Stable real roots of a quadratic; an exactly zero leading coefficient
  // is treated as linear, important for horizontal/vertical orientations.
  function quadraticRoots(a, b, c) {
    if (a === 0) return b === 0 ? [] : [-c / b];
    const scale = Math.max(Math.abs(a), Math.abs(b), Math.abs(c));
    a /= scale; b /= scale; c /= scale;
    let disc = b * b - 4 * a * c;
    const err = 32 * Number.EPSILON * (b * b + Math.abs(4 * a * c));
    if (disc < -err) return [];
    if (disc < 0) disc = 0;
    const root = Math.sqrt(disc);
    if (root === 0) return [-b / (2 * a)];
    const q = -0.5 * (b + (b >= 0 ? root : -root));
    return [q / a, c / q];
  }

  function parabolaPoints(path, bounds) {
    checkParabola(path);
    const width = bounds.xmax - bounds.xmin;
    const height = bounds.ymax - bounds.ymin;
    const magnitude = Math.max(1, Math.abs(bounds.xmin), Math.abs(bounds.xmax),
      Math.abs(bounds.ymin), Math.abs(bounds.ymax), width, height);
    const tolerance = 64 * Number.EPSILON * magnitude;
    const hits = [];
    function edge(axis, value) {
      const other = axis === 'x' ? 'y' : 'x';
      const min = axis === 'x' ? bounds.ymin : bounds.xmin;
      const max = axis === 'x' ? bounds.ymax : bounds.xmax;
      const qa = path.n[axis] / (4 * path.p);
      const qb = path.t[axis];
      const qc = path.v[axis] - value;
      for (const u of quadraticRoots(qa, qb, qc)) {
        if (!finite(u)) continue;
        const pt = parabolaPoint(path, u);
        if (!pointOK(pt) || pt[other] < min - tolerance || pt[other] > max + tolerance) continue;
        pt[axis] = value;
        if (Math.abs(pt[other] - min) <= tolerance) pt[other] = min;
        if (Math.abs(pt[other] - max) <= tolerance) pt[other] = max;
        hits.push({ u, pt });
      }
    }
    edge('x', bounds.xmin);
    edge('x', bounds.xmax);
    edge('y', bounds.ymin);
    edge('y', bounds.ymax);
    hits.sort((a, b) => a.u - b.u);
    const unique = [];
    for (const hit of hits) {
      const prev = unique[unique.length - 1];
      if (prev && Math.abs(hit.u - prev.u) <= 64 * Number.EPSILON * Math.max(1, Math.abs(hit.u), Math.abs(prev.u))) {
        // A corner belongs to two edges; retain the coordinate snapped to both.
        if (hit.pt.x === bounds.xmin || hit.pt.x === bounds.xmax) prev.pt.x = hit.pt.x;
        if (hit.pt.y === bounds.ymin || hit.pt.y === bounds.ymax) prev.pt.y = hit.pt.y;
      } else unique.push(hit);
    }
    if (unique.length === 0) return [];
    const points = [unique[0].pt];
    // Sample every interval between exact edge hits, including exterior gaps:
    // this keeps both disconnected visible branches of a parabola in order.
    // A quadratic's midpoint chord error is du^2/(16p); use it to refine.
    const chordTolerance = Math.max(width, height, 1e-12) / 4000;
    for (let i = 1; i < unique.length; i++) {
      const u0 = unique[i - 1].u, u1 = unique[i].u;
      const span = u1 - u0;
      const estimate = Math.sqrt((span / (4 * path.p)) * span / chordTolerance);
      const steps = Math.min(4096, Math.max(240, finite(estimate) ? Math.ceil(estimate) : 4096));
      for (let j = 1; j < steps; j++) {
        points.push(parabolaPoint(path, u0 + span * (j / steps)));
      }
      points.push(unique[i].pt);
    }
    return points;
  }

  function pathPoints(path, bounds) {
    checkBounds(bounds);
    if (!path || typeof path !== 'object') throw new Error('Missing path');
    if (path.kind === 'line') return clipLine(path, bounds);
    if (path.kind === 'circle') {
      if (!finite(path.cx) || !finite(path.cy) || !finite(path.r) || path.r <= 0) throw new Error('Invalid circle');
      const points = [];
      for (let i = 0; i <= 240; i++) {
        const angle = TAU * i / 240;
        points.push({ x: path.cx + path.r * Math.cos(angle), y: path.cy + path.r * Math.sin(angle) });
      }
      return points;
    }
    if (path.kind === 'parabola') return parabolaPoints(path, bounds);
    throw new Error('Unknown path kind');
  }

  return { line, signed, foot, distance, build, project, pathPoints };
})();

// A classic browser script gets both the lexical const and window.Geo. This
// export also makes the exact same dependency-free core convenient in Node.
if (typeof globalThis !== 'undefined') globalThis.Geo = Geo;
if (typeof module !== 'undefined' && module.exports) module.exports = Geo;

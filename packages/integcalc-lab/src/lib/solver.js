import {
  cn,
  ln,
  normalize,
  toTex,
  cleanLatex,
  exactIntegral,
  findAntiderivative,
  safeNerdamer,
  nerdamer,
  specialValues,
} from './cas.js';

export { cn, ln, toTex, cleanLatex };

export class MathIssue extends Error {
  constructor(code) {
    super(code);
    this.code = code;
  }
}

export function methodFor(p) {
  const parallel = p.variable === 'y'
    ? ['y-axis', 'x=h'].includes(p.axis)
    : ['x-axis', 'y=k'].includes(p.axis);
  if (!parallel) return 'shell';
  try {
    const diff = safeNerdamer((n) => n(`(${normalize(p.g || '0')})-(${normalize(p.axisValue || '0')})`).toString());
    return diff === '0' ? 'disk' : 'washer';
  } catch {
    return 'washer';
  }
}

// 16-point Gauss-Legendre nodes and weights on [-1, 1] (open quadrature: never evaluates endpoints!)
const GL16_X = [
  -0.9894009349916499, -0.9445750230732326, -0.8656312023878318, -0.7554044083550030,
  -0.6178762444026438, -0.4580167776572274, -0.2816035507792589, -0.0950125098376374,
   0.0950125098376374,  0.2816035507792589,  0.4580167776572274,  0.6178762444026438,
   0.7554044083550030,  0.8656312023878318,  0.9445750230732326,  0.9894009349916499,
];
const GL16_W = [
  0.0271524594117541, 0.0622535239386479, 0.0951585116824928, 0.1246289712555339,
  0.1495959888165767, 0.1691565193950025, 0.1826034150449236, 0.1894506104550685,
  0.1894506104550685, 0.1826034150449236, 0.1691565193950025, 0.1495959888165767,
  0.1246289712555339, 0.0951585116824928, 0.0622535239386479, 0.0271524594117541,
];

function glSub(fn, a, b) {
  const half = (b - a) / 2;
  const mid = (a + b) / 2;
  let sum = 0;
  for (let i = 0; i < 16; i++) {
    const val = fn(mid + half * GL16_X[i]);
    if (!Number.isFinite(val)) return NaN;
    sum += GL16_W[i] * val;
  }
  return half * sum;
}

/**
 * Open composite Gauss-Legendre integration with geometric refinement near
 * endpoints (accurately evaluates convergent improper integrals like 1/sqrt(x) or ln(x) on [0,1]).
 */
export function numericIntegrate(expr, variable, a, b, panels = 48) {
  const fn = (x) => ln(expr, x, variable);
  const endpointBadA = !Number.isFinite(fn(a)) || Math.abs(fn(a)) > 1e6;
  const endpointBadB = !Number.isFinite(fn(b)) || Math.abs(fn(b)) > 1e6;

  if (!endpointBadA && !endpointBadB) {
    let total = 0;
    const step = (b - a) / panels;
    for (let i = 0; i < panels; i++) {
      const part = glSub(fn, a + i * step, a + (i + 1) * step);
      if (!Number.isFinite(part)) return NaN;
      total += part;
    }
    return total;
  }

  // Geometric grading near singular endpoint(s) using tanh-sinh-like geometric slices
  const span = b - a;
  const cuts = [a];
  if (endpointBadA) {
    for (let k = 22; k >= 1; k--) {
      const pt = a + span * 0.25 * Math.pow(0.5, k);
      if (pt > a && pt < b) cuts.push(pt);
    }
  }
  const midStart = endpointBadA ? a + span * 0.25 : a;
  const midEnd = endpointBadB ? b - span * 0.25 : b;
  const midPanels = 24;
  for (let i = 1; i < midPanels; i++) {
    cuts.push(midStart + ((midEnd - midStart) * i) / midPanels);
  }
  if (endpointBadB) {
    for (let k = 1; k <= 22; k++) {
      const pt = b - span * 0.25 * Math.pow(0.5, k);
      if (pt > midStart && pt < b) cuts.push(pt);
    }
  }
  cuts.push(b);
  cuts.sort((x, y) => x - y);

  let total = 0;
  for (let i = 0; i < cuts.length - 1; i++) {
    if (cuts[i + 1] - cuts[i] < 1e-15) continue;
    const part = glSub(fn, cuts[i], cuts[i + 1]);
    if (!Number.isFinite(part)) return NaN;
    total += part;
  }
  return total;
}

// Extract inner arguments of top-level/nested abs(...) so we can split piecewise exactly
function extractAbsInners(expr) {
  const inners = [];
  const s = String(expr || '');
  const rx = /\babs\s*\(/g;
  let m;
  while ((m = rx.exec(s)) !== null) {
    let depth = 1;
    let i = m.index + m[0].length;
    const start = i;
    while (i < s.length && depth > 0) {
      if (s[i] === '(') depth++;
      else if (s[i] === ')') depth--;
      i++;
    }
    if (depth === 0) {
      inners.push(s.slice(start, i - 1));
    }
  }
  return inners;
}

// Resolve abs(inner) on an interval where inner has constant sign at midpoint `mid`
function resolveAbsAt(expr, variable, mid) {
  let s = String(expr || '');
  let safety = 0;
  while (/\babs\s*\(/.test(s) && safety++ < 10) {
    const idx = s.search(/\babs\s*\(/);
    const open = s.indexOf('(', idx);
    let depth = 1;
    let i = open + 1;
    while (i < s.length && depth > 0) {
      if (s[i] === '(') depth++;
      else if (s[i] === ')') depth--;
      i++;
    }
    if (depth !== 0) break;
    const inner = s.slice(open + 1, i - 1);
    const val = ln(inner, mid, variable);
    const repl = Number.isFinite(val) && val < 0 ? `(-(${inner}))` : `(${inner})`;
    s = s.slice(0, idx) + repl + s.slice(i);
  }
  return s;
}

function sampleRoots(expr, variable, a, b) {
  const roots = [];
  const N = 700;
  const eps = (b - a) * 1e-7;
  const a0 = a + eps;
  const b0 = b - eps;
  let prev = ln(expr, a0, variable);
  let px = a0;
  for (let i = 1; i <= N; i++) {
    const x = a0 + ((b0 - a0) * i) / N;
    const val = ln(expr, x, variable);
    if (Number.isFinite(val) && Number.isFinite(prev)) {
      if (prev * val < 0) {
        let lo = px, hi = x, fl = prev;
        for (let j = 0; j < 48; j++) {
          const m = (lo + hi) / 2;
          const v = ln(expr, m, variable);
          if (!Number.isFinite(v)) break;
          if (fl * v <= 0) hi = m;
          else { lo = m; fl = v; }
        }
        const r = (lo + hi) / 2;
        if (Math.abs(ln(expr, r, variable)) < 1e-4) roots.push(r);
      } else if (Math.abs(val) < 1e-10 && Math.abs(prev) > 1e-7) {
        roots.push(x);
      }
    }
    prev = val;
    px = x;
  }
  return roots
    .filter((x) => x > a + 1e-7 && x < b - 1e-7)
    .filter((x, i, all) => !all.slice(0, i).some((r) => Math.abs(r - x) < 1e-6));
}

function certifyRoot(expr, variable, value) {
  const candidates = [];
  const normExpr = normalize(expr);
  // Only invoke nerdamer.solveEquations on simple algebraic expressions — NEVER on transcendentals/abs!
  if (!/\b(sin|cos|tan|sec|csc|cot|asin|acos|atan|exp|log|abs|cbrt)\b/.test(normExpr) && normExpr.length < 140) {
    safeNerdamer((n) => {
      try {
        const sols = n.solveEquations(normExpr, variable);
        if (Array.isArray(sols)) candidates.push(...sols.map(String));
      } catch {}
    });
  }

  // Exact rationals p/q & rational multiples of pi
  for (let d = 1; d <= 24; d++) {
    candidates.push(`${Math.round(value * d)}/${d}`);
    candidates.push(`(${Math.round((value / Math.PI) * d)}/${d})*pi`);
  }
  // Exact square roots ±sqrt(n)/d
  for (let n = 2; n <= 24; n++) {
    const sn = Math.sqrt(n);
    if (Number.isInteger(sn)) continue;
    for (let d = 1; d <= 6; d++) {
      if (Math.abs(sn / d - Math.abs(value)) < 1e-6) {
        candidates.push(`${value < 0 ? '-' : ''}sqrt(${n})/${d}`);
      }
    }
  }
  // Exact logs log(p/q) (e.g., ln(2), ln(3), -ln(2), ln(3/2))
  const expVal = Math.exp(value);
  if (Number.isFinite(expVal) && expVal > 0 && expVal < 100) {
    for (let q = 1; q <= 12; q++) {
      const p = Math.round(expVal * q);
      if (p >= 1 && p <= 24 && Math.abs(Math.log(p / q) - value) < 1e-6) {
        candidates.push(q === 1 ? `log(${p})` : `log(${p}/${q})`);
      }
    }
  }
  // Exact powers of e (e, 1/e, e^2, sqrt(e))
  if (value > 0) {
    const lv = Math.log(value);
    for (let q = 1; q <= 4; q++) {
      const p = Math.round(lv * q);
      if (p !== 0 && Math.abs(p) <= 4 && Math.abs(Math.exp(p / q) - value) < 1e-6) {
        candidates.push(q === 1 ? `e^(${p})` : `e^(${p}/${q})`);
      }
    }
  }
  // Exact inverse trig: asin(p/q), acos(p/q), atan(p/q)
  if (Math.abs(value) <= Math.PI) {
    const sVal = Math.sin(value), cVal = Math.cos(value), tVal = Math.tan(value);
    for (let q = 1; q <= 6; q++) {
      const ps = Math.round(sVal * q);
      if (Math.abs(ps) <= q && Math.abs(Math.asin(ps / q) - value) < 1e-6) candidates.push(`asin(${ps}/${q})`);
      const pc = Math.round(cVal * q);
      if (Math.abs(pc) <= q && Math.abs(Math.acos(pc / q) - value) < 1e-6) candidates.push(`acos(${pc}/${q})`);
      if (Number.isFinite(tVal) && Math.abs(tVal) < 20) {
        const pt = Math.round(tVal * q);
        if (Math.abs(Math.atan(pt / q) - value) < 1e-6) candidates.push(`atan(${pt}/${q})`);
      }
    }
  }

  for (const c of candidates) {
    if (!c || c.includes('i')) continue;
    const cNum = cn(c);
    if (!Number.isFinite(cNum) || Math.abs(cNum - value) > 1e-7) continue;
    // Fast numeric check first
    if (Math.abs(ln(expr, cNum, variable)) > 1e-6) continue;
    // Symbolic confirmation
    const verified = safeNerdamer((n) => {
      try {
        const r = n(normExpr).sub(variable, c).toString();
        const sv = specialValues(r);
        if (n(sv).simplify().toString() === '0') return specialValues(n(c).toString());
        if (Math.abs(cn(sv)) < 1e-12) return specialValues(n(c).toString());
      } catch {}
      return null;
    });
    if (verified) return verified;
  }
  return null;
}

function splitPoints(expressions, p, a, b) {
  const points = [
    { value: a, exact: p.a },
    { value: b, exact: p.b },
  ];
  for (const expr of expressions) {
    for (const value of sampleRoots(expr, p.variable, a, b)) {
      if (!points.some((q) => Math.abs(q.value - value) < 1e-6)) {
        points.push({ value, exact: certifyRoot(expr, p.variable, value) });
      }
    }
  }
  return points.sort((x, y) => x.value - y.value);
}

function integralTex(expr, p, a = p.a, b = p.b) {
  const prettyExpr = safeNerdamer((n) => {
    try { return n(normalize(expr)).toString(); } catch { return expr; }
  }) || expr;
  return `\\int_{${toTex(a)}}^{${toTex(b)}}\\left(${toTex(prettyExpr)}\\right)\\,d${p.variable}`;
}

export async function solve(input, kind = 'area') {
  const p = {
    ...input,
    g: (input.g || '').trim() || '0',
    axisValue: input.axis?.includes('=') ? input.axisValue : '0',
  };
  const a = cn(p.a), b = cn(p.b), axis = cn(p.axisValue || '0'), v = p.variable;
  if (!Number.isFinite(a) || !Number.isFinite(b) || a >= b) throw new MathIssue('boundsError');
  if (!Number.isFinite(axis)) throw new MathIssue('axisError');

  // Check STRICT interior domain (i = 1..119) so convergent improper endpoints (like 1/sqrt(x), ln(x) at x=0) work!
  for (let i = 1; i < 120; i++) {
    const x = a + ((b - a) * i) / 120;
    const fv = ln(p.f, x, v), gv = ln(p.g, x, v);
    if (!Number.isFinite(fv) || !Number.isFinite(gv)) throw new MathIssue('domainError');
  }
  // Check near-endpoint interior points to reject functions undefined on open subintervals
  const eps = (b - a) * 1e-6;
  if (
    !Number.isFinite(ln(p.f, a + eps, v)) ||
    !Number.isFinite(ln(p.g, a + eps, v)) ||
    !Number.isFinite(ln(p.f, b - eps, v)) ||
    !Number.isFinite(ln(p.g, b - eps, v))
  ) {
    throw new MathIssue('domainError');
  }

  const method = kind === 'area' ? 'area' : methodFor(p);
  const difference = `(${p.f})-(${p.g})`;
  const k = p.axisValue || '0';
  if (method === 'shell' && a < axis && b > axis) throw new MathIssue('shellCrossError');

  const exprs = [difference, ...extractAbsInners(p.f), ...extractAbsInners(p.g)];
  if (method === 'washer' || method === 'disk') {
    exprs.push(`(${p.f})-(${k})`, `(${p.g})-(${k})`, `(${p.f})+(${p.g})-2*(${k})`);
  }

  const points = splitPoints(exprs, p, a, b);
  const segments = [];
  let totalNumeric = 0;
  let numericValid = true;

  for (let i = 0; i < points.length - 1; i++) {
    const lo = points[i], hi = points[i + 1];
    if (hi.value - lo.value < 1e-12) continue;
    const mid = (lo.value + hi.value) / 2;
    const fResolved = resolveAbsAt(p.f, v, mid);
    const gResolved = resolveAbsAt(p.g, v, mid);
    const fVal = ln(fResolved, mid, v);
    const gVal = ln(gResolved, mid, v);
    const top = fVal >= gVal ? fResolved : gResolved;
    const bot = fVal >= gVal ? gResolved : fResolved;

    let expression;
    if (method === 'area') {
      expression = `(${top})-(${bot})`;
    } else if (method === 'shell') {
      expression = `2*pi*(${mid >= axis ? `${v}-(${k})` : `(${k})-${v}`})*((${top})-(${bot}))`;
    } else {
      const fR = `(${fResolved})-(${k})`;
      const gR = `(${gResolved})-(${k})`;
      const outer = Math.abs(fVal - axis) >= Math.abs(gVal - axis) ? fR : gR;
      const inside = (fVal - axis) * (gVal - axis) <= 0
        ? '0'
        : Math.abs(fVal - axis) >= Math.abs(gVal - axis)
        ? gR
        : fR;
      expression = `pi*((${outer})^2-(${inside})^2)`;
    }

    // High-precision open quadrature check (handles improper endpoints too!)
    const segNum = numericIntegrate(expression, v, lo.value, hi.value);
    if (!Number.isFinite(segNum) || segNum < -1e-6) {
      numericValid = false;
    } else {
      // Check divergence at singular endpoints (e.g. 1/x on [0,1] grows without bound as cutoff shrinks!)
      const badLo = !Number.isFinite(ln(expression, lo.value, v));
      const badHi = !Number.isFinite(ln(expression, hi.value, v));
      if (badLo || badHi) {
        const span = hi.value - lo.value;
        const c1 = numericIntegrate(expression, v, badLo ? lo.value + span * 1e-5 : lo.value, badHi ? hi.value - span * 1e-5 : hi.value, 32);
        const c2 = numericIntegrate(expression, v, badLo ? lo.value + span * 1e-9 : lo.value, badHi ? hi.value - span * 1e-9 : hi.value, 32);
        if (!Number.isFinite(c1) || !Number.isFinite(c2) || Math.abs(c2 - c1) > Math.max(0.5, 0.25 * Math.abs(c2))) {
          throw new MathIssue('domainError');
        }
      }
      totalNumeric += segNum;
    }

    const anti = findAntiderivative(expression, v, lo.value, hi.value);
    let exact = null;
    if (lo.exact && hi.exact && anti) {
      exact = await exactIntegral(expression, v, lo.exact, hi.exact, anti);
    }
    if (exact && Number.isFinite(segNum)) {
      const actual = cn(exact.exact);
      if (
        !Number.isFinite(actual) ||
        actual < -1e-9 ||
        Math.abs(actual - segNum) > 1e-3 * Math.max(1, Math.abs(segNum))
      ) {
        exact = null;
      }
    }

    segments.push({
      lo: lo.value,
      hi: hi.value,
      loExact: lo.exact,
      hiExact: hi.exact,
      expression,
      anti,
      exact,
      numeric: segNum,
    });
  }

  const symbol = kind === 'area' ? 'A' : 'V';
  const formula = segments.every((s) => s.loExact && s.hiExact)
    ? `${symbol}=${segments.map((s) => integralTex(s.expression, p, s.loExact, s.hiExact)).join('+')}`
    : `${symbol}=${
        kind === 'area'
          ? `\\int_{${toTex(p.a)}}^{${toTex(p.b)}}\\left|${toTex(difference)}\\right|\\,d${v}`
          : method === 'shell'
          ? `2\\pi\\int_{${toTex(p.a)}}^{${toTex(p.b)}}|${v}-(${toTex(k)})|\\,\\left|${toTex(difference)}\\right|\\,d${v}`
          : `\\pi\\int_{${toTex(p.a)}}^{${toTex(p.b)}}(R(${v})^2-r(${v})^2)\\,d${v}`
      }`;

  let exact = null;
  let latex = null;
  if (segments.length > 0 && segments.every((s) => s.exact)) {
    try {
      const combinedRaw = safeNerdamer((n) => n(segments.map((s) => `(${s.exact.exact})`).join('+')).toString());
      const combinedClean = specialValues(combinedRaw);
      const finalExpr = safeNerdamer((n) => n(combinedClean).toString());
      if (finalExpr && !/\d{8,}\/\d{8,}/.test(finalExpr)) {
        exact = finalExpr;
        latex = cleanLatex(safeNerdamer((n) => n(finalExpr).toTeX()));
      }
    } catch {}
  }

  const antiTex = segments.every((s) => s.anti && s.loExact && s.hiExact)
    ? segments
        .map((s) => `\\left[${toTex(s.anti)}\\right]_{${toTex(s.loExact || p.a)}}^{${toTex(s.hiExact || p.b)}}`)
        .join('+')
    : '';

  const numeric = exact && Number.isFinite(cn(exact)) ? cn(exact) : numericValid && Number.isFinite(totalNumeric) ? totalNumeric : null;

  return {
    input: p,
    kind,
    method,
    segments,
    formula,
    exact,
    latex,
    antiTex,
    numeric,
    closed: !!exact,
  };
}

export const defaults = {
  area: { f: 'x', g: 'x^2', a: '0', b: '1', variable: 'x', axis: 'x-axis', axisValue: '0' },
  volume: { f: 'sqrt(1-x^2)', g: '0', a: '-1', b: '1', variable: 'x', axis: 'x-axis', axisValue: '0' },
};

export const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const easeInOut = (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
export const TAU = Math.PI * 2;

/** Fixed-decimal string with trailing zeros removed (never in exponent form). */
export function fmt(x, dp = 4) {
  if (!Number.isFinite(x)) return '—';
  const v = Math.abs(x) < 5e-12 ? 0 : x;
  let s = v.toFixed(dp);
  if (s.includes('.')) s = s.replace(/0+$/, '').replace(/\.$/, '');
  if (s === '-0') s = '0';
  return s;
}

export function fmtSigned(x, dp = 2) {
  const s = fmt(x, dp);
  return s.startsWith('-') ? s : `+${s}`;
}

/** Scientific-ish compact form for very small positive numbers. */
export function fmtSmall(x, dp = 6) {
  if (x === 0) return '0';
  if (Math.abs(x) >= 1e-3) return fmt(x, dp);
  return x.toExponential(3).replace('e', ' × 10^');
}

export function gcd(a, b) {
  a = Math.abs(a);
  b = Math.abs(b);
  while (b) {
    const t = a % b;
    a = b;
    b = t;
  }
  return a || 1;
}

export function decimalToFraction(x, maxDen = 64) {
  if (!Number.isFinite(x)) return null;
  for (let q = 1; q <= maxDen; q += 1) {
    const p = Math.round(x * q);
    if (Math.abs(x - p / q) < 1e-9) {
      const g = gcd(Math.abs(p), q);
      return { p: p / g, q: q / g };
    }
  }
  return null;
}

export function fractionLatex(p, q = 1) {
  if (q === 1) return `${p}`;
  const sign = p < 0 ? '-' : '';
  const ap = Math.abs(p);
  if (ap === 1) return `${sign}\\frac{1}{${q}}`;
  return `${sign}\\frac{${ap}}{${q}}`;
}

/** Exact LaTeX for a decimal control value, e.g. 0.8 → 4/5, 1.25 → 5/4. */
export function numberLatex(x, maxDen = 64) {
  const f = decimalToFraction(x, maxDen);
  if (!f) return fmt(x, 3);
  return fractionLatex(f.p, f.q);
}

/** Coefficient in front of a function name, e.g. 1 → "", -1 → "-", 0.5 → "0.5". */
export function coeffLatex(x, maxDen = 64) {
  const f = decimalToFraction(x, maxDen);
  if (!f) return fmt(x, 3);
  if (f.q === 1) {
    if (f.p === 1) return '';
    if (f.p === -1) return '-';
    return `${f.p}`;
  }
  return fractionLatex(f.p, f.q);
}

export function degOf(rad) {
  return (rad * 180) / Math.PI;
}

export function radOf(deg) {
  return (deg * Math.PI) / 180;
}

/** Wrap an angle into (−π, π]. */
export function wrapPi(a) {
  let x = a;
  while (x <= -Math.PI) x += TAU;
  while (x > Math.PI) x -= TAU;
  return x;
}

/** Choose the representative of a raw angle closest to `reference`. */
export function unwrapNear(raw, reference) {
  const k = Math.round((reference - raw) / TAU);
  return raw + k * TAU;
}

export function niceStep(range, target = 8) {
  const rough = range / target;
  const mag = 10 ** Math.floor(Math.log10(rough));
  const norm = rough / mag;
  let step;
  if (norm <= 1) step = 1;
  else if (norm <= 2) step = 2;
  else if (norm <= 5) step = 5;
  else step = 10;
  return step * mag;
}

export function polygonArea(points) {
  let s = 0;
  for (let i = 0; i < points.length; i += 1) {
    const [x1, y1] = points[i];
    const [x2, y2] = points[(i + 1) % points.length];
    s += x1 * y2 - x2 * y1;
  }
  return Math.abs(s) / 2;
}

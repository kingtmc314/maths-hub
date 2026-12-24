/**
 * Exact arithmetic in Q(sqrt2, sqrt3).
 *
 * A value is stored as (a + b√2 + c√3 + d√6) / e with integer coefficients.
 * The ring is closed under +, −, × and ÷ (the latter via the three non-trivial
 * Galois conjugates), so every trigonometric value at a multiple of 15° can be
 * produced exactly, e.g. sin(7π/12) = (√6 + √2)/4, tan(5π/12) = 2 + √3.
 */

function gcd(a, b) {
  a = Math.abs(a);
  b = Math.abs(b);
  while (b) {
    const t = a % b;
    a = b;
    b = t;
  }
  return a;
}

function gcdAll(values) {
  let g = 0;
  for (const v of values) g = gcd(g, Math.abs(v));
  return g || 1;
}

export class Exact {
  constructor(a = 0, b = 0, c = 0, d = 0, e = 1) {
    if (!Number.isInteger(a) || !Number.isInteger(b) || !Number.isInteger(c) || !Number.isInteger(d) || !Number.isInteger(e)) {
      throw new Error('Exact requires integer coefficients');
    }
    if (e === 0) throw new Error('Exact: zero denominator');
    if (e < 0) {
      a = -a;
      b = -b;
      c = -c;
      d = -d;
      e = -e;
    }
    const g = gcdAll([a, b, c, d, e]);
    this.a = a / g;
    this.b = b / g;
    this.c = c / g;
    this.d = d / g;
    this.e = e / g;
    Object.freeze(this);
  }

  static of(n, d = 1) {
    return new Exact(n, 0, 0, 0, d);
  }

  add(o) {
    return new Exact(
      this.a * o.e + o.a * this.e,
      this.b * o.e + o.b * this.e,
      this.c * o.e + o.c * this.e,
      this.d * o.e + o.d * this.e,
      this.e * o.e,
    );
  }

  sub(o) {
    return new Exact(
      this.a * o.e - o.a * this.e,
      this.b * o.e - o.b * this.e,
      this.c * o.e - o.c * this.e,
      this.d * o.e - o.d * this.e,
      this.e * o.e,
    );
  }

  neg() {
    return new Exact(-this.a, -this.b, -this.c, -this.d, this.e);
  }

  mul(o) {
    // (a1 + b1√2 + c1√3 + d1√6)(a2 + b2√2 + c2√3 + d2√6)
    const { a: a1, b: b1, c: c1, d: d1 } = this;
    const { a: a2, b: b2, c: c2, d: d2 } = o;
    return new Exact(
      a1 * a2 + 2 * b1 * b2 + 3 * c1 * c2 + 6 * d1 * d2,
      a1 * b2 + b1 * a2 + 3 * c1 * d2 + 3 * d1 * c2,
      a1 * c2 + c1 * a2 + 2 * b1 * d2 + 2 * d1 * b2,
      a1 * d2 + d1 * a2 + b1 * c2 + c1 * b2,
      this.e * o.e,
    );
  }

  scale(n, d = 1) {
    return new Exact(this.a * n, this.b * n, this.c * n, this.d * n, this.e * d);
  }

  inv() {
    if (this.isZero()) throw new Error('Exact: division by zero');
    const num = conj2(this).mul(conj3(this)).mul(conj23(this));
    const norm = this.mul(num);
    return num.scale(norm.e, norm.a);
  }

  div(o) {
    return this.mul(o.inv());
  }

  isZero() {
    return this.a === 0 && this.b === 0 && this.c === 0 && this.d === 0;
  }

  isNegative() {
    return this.toNumber() < 0;
  }

  equals(o) {
    return this.a === o.a && this.b === o.b && this.c === o.c && this.d === o.d && this.e === o.e;
  }

  toNumber() {
    return (this.a + this.b * Math.SQRT2 + this.c * Math.sqrt(3) + this.d * Math.sqrt(6)) / this.e;
  }

  /** LaTeX string; `suffix` is appended to the numerator, e.g. '\\pi'. */
  toLatex(suffix = '') {
    const { a, b, c, d, e } = this;
    const rawParts = [];
    if (a) rawParts.push({ coef: a, body: '' });
    if (d) rawParts.push({ coef: d, body: '\\sqrt{6}' });
    if (c) rawParts.push({ coef: c, body: '\\sqrt{3}' });
    if (b) rawParts.push({ coef: b, body: '\\sqrt{2}' });
    if (!rawParts.length) return '0';

    const formatTerms = (terms, unitSuffix = '') => {
      if (terms.length === 1) {
        const p = terms[0];
        const abs = Math.abs(p.coef);
        const sign = p.coef < 0 ? '-' : '';
        // Eliminate 1\pi and -1\pi when a bare unit suffix is present.
        if (abs === 1 && !p.body && unitSuffix) {
          return sign + unitSuffix;
        }
        const coef = abs === 1 && p.body ? '' : String(abs);
        return sign + coef + p.body + unitSuffix;
      }
      let out = '';
      terms.forEach((p, i) => {
        const abs = Math.abs(p.coef);
        const coef = abs === 1 && p.body ? '' : String(abs);
        const term = coef + p.body;
        if (i === 0) out += (p.coef < 0 ? '-' : '') + term;
        else out += (p.coef < 0 ? '-' : '+') + term;
      });
      // Wrap multi-term expressions in parentheses when followed by a suffix like \pi.
      return unitSuffix ? `\\left(${out}\\right)${unitSuffix}` : out;
    };

    const allNegative = rawParts.every((p) => p.coef < 0);
    if (allNegative) {
      const negated = rawParts.map((p) => ({ coef: -p.coef, body: p.body }));
      if (e === 1) {
        if (suffix && negated.length > 1) {
          return `-${formatTerms(negated, suffix)}`;
        }
        return formatTerms(rawParts, suffix);
      }
      // Factor leading '-' in front of \frac and negate ALL terms in the numerator.
      const posNum = formatTerms(negated, suffix);
      return `-\\frac{${posNum}}{${e}}`;
    }

    // Lead with a positive term when possible: (\sqrt{6} - \sqrt{2})/4 rather than (-\sqrt{2} + \sqrt{6})/4.
    const parts = rawParts.slice();
    if (parts[0].coef < 0) {
      const firstPositive = parts.findIndex((p) => p.coef > 0);
      if (firstPositive > 0) {
        const [p] = parts.splice(firstPositive, 1);
        parts.unshift(p);
      }
    }

    const num = formatTerms(parts, suffix);
    if (e === 1) return num;
    return `\\frac{${num}}{${e}}`;
  }
}

function conj2(x) {
  return new Exact(x.a, -x.b, x.c, -x.d, x.e);
}
function conj3(x) {
  return new Exact(x.a, x.b, -x.c, -x.d, x.e);
}
function conj23(x) {
  return new Exact(x.a, -x.b, -x.c, x.d, x.e);
}

/** sin 15° and cos 15°: (√6 ∓ √2)/4 */
const SIN15 = new Exact(0, -1, 0, 1, 4);
const COS15 = new Exact(0, 1, 0, 1, 4);

/** 24 rows: k = 0 … 23, angle = k · 15°. */
export const TRIG_TABLE = (() => {
  const rows = [];
  let s = new Exact(0);
  let c = new Exact(1);
  for (let k = 0; k < 24; k += 1) {
    rows.push({ sin: s, cos: c });
    const ns = s.mul(COS15).add(c.mul(SIN15));
    const nc = c.mul(COS15).sub(s.mul(SIN15));
    s = ns;
    c = nc;
  }
  return rows;
})();

/** Index k when θ = k·15°, otherwise null. */
export function specialIndex(theta) {
  const k = theta / (Math.PI / 12);
  const r = Math.round(k);
  if (Math.abs(k - r) < 1e-9) return ((r % 24) + 24) % 24;
  return null;
}

const DERIVE = {
  sin: (row) => row.sin,
  cos: (row) => row.cos,
  tan: (row) => (row.cos.isZero() ? null : row.sin.div(row.cos)),
  csc: (row) => (row.sin.isZero() ? null : row.sin.inv()),
  sec: (row) => (row.cos.isZero() ? null : row.cos.inv()),
  cot: (row) => (row.sin.isZero() ? null : row.cos.div(row.sin)),
};

/**
 * @returns {{special: boolean, value: Exact|null}} value === null means undefined.
 */
export function trigExact(name, theta) {
  const i = specialIndex(theta);
  if (i === null) return { special: false, value: null };
  return { special: true, value: DERIVE[name](TRIG_TABLE[i]) };
}

export function piParts(theta, maxDen = 12, tol = 1e-9) {
  if (!Number.isFinite(theta)) return null;
  if (Math.abs(theta) < 1e-12) return { p: 0, q: 1 };
  for (let q = 1; q <= maxDen; q += 1) {
    const p = (theta * q) / Math.PI;
    const r = Math.round(p);
    if (Math.abs(p - r) < tol) {
      const g = gcd(Math.abs(r), q);
      return { p: r / g, q: q / g };
    }
  }
  return null;
}

/** Exact LaTeX for pπ/q, reduced. Never emits 1\pi or -1\pi. */
export function piFractionLatex(p, q = 1) {
  if (!Number.isFinite(p) || !Number.isFinite(q) || q === 0) return '0';
  if (p === 0) return '0';
  let pp = Math.round(p);
  let qq = Math.round(q);
  if (pp === 0) return '0';
  if (qq < 0) {
    pp = -pp;
    qq = -qq;
  }
  const g = gcd(Math.abs(pp), qq);
  pp /= g;
  qq /= g;
  if (qq === 1) {
    if (pp === 1) return '\\pi';
    if (pp === -1) return '-\\pi';
    return `${pp}\\pi`;
  }
  const num = Math.abs(pp) === 1 ? '\\pi' : `${Math.abs(pp)}\\pi`;
  const body = `\\frac{${num}}{${qq}}`;
  return pp < 0 ? `-${body}` : body;
}

export function piLatex(theta, maxDen = 12, tol = 1e-9) {
  const parts = piParts(theta, maxDen, tol);
  if (!parts) return null;
  return piFractionLatex(parts.p, parts.q);
}

/** Safe angle formatter in LaTeX: exact multiple of π if close, else clean decimal. Never returns null/NaN. */
export function angleLatex(theta, maxDen = 24) {
  if (!Number.isFinite(theta)) return '0';
  if (Math.abs(theta) < 1e-9) return '0';
  const exact = piLatex(theta, maxDen, 1e-6);
  if (exact !== null) return exact;
  const kPi = theta / Math.PI;
  const kRounded = Math.round(kPi * 100) / 100;
  if (Math.abs(kPi - kRounded) < 1e-5 && Math.abs(kRounded) > 1e-9) {
    if (Math.abs(kRounded - 1) < 1e-9) return '\\pi';
    if (Math.abs(kRounded + 1) < 1e-9) return '-\\pi';
    const s = kRounded.toFixed(2).replace(/0+$/, '').replace(/\.$/, '');
    return `${s}\\pi`;
  }
  let s = theta.toFixed(3).replace(/0+$/, '').replace(/\.$/, '');
  if (s === '-0') s = '0';
  return s;
}

/** Unicode π label for canvas text, e.g. "3π/4", "−π/2", "2π". */
export function piText(theta, maxDen = 12) {
  if (!Number.isFinite(theta)) return '—';
  const parts = piParts(theta, maxDen, 1e-6);
  if (!parts) {
    const s = theta.toFixed(2).replace(/0+$/, '').replace(/\.$/, '');
    return s === '-0' ? '0' : s;
  }
  const { p, q } = parts;
  if (p === 0) return '0';
  const sign = p < 0 ? '−' : '';
  const ap = Math.abs(p);
  if (q === 1) return `${sign}${ap === 1 ? '' : ap}π`;
  return `${sign}${ap === 1 ? '' : ap}π/${q}`;
}

export function simplifySqrt(n) {
  if (!Number.isFinite(n) || n < 0) return null;
  const N = Math.round(n);
  if (Math.abs(n - N) > 1e-9) return null;
  if (N === 0) return { k: 0, r: 1 };
  let k = 1;
  let r = N;
  for (let i = Math.floor(Math.sqrt(N)); i >= 2; i -= 1) {
    if (N % (i * i) === 0) {
      k = i;
      r = N / (i * i);
      break;
    }
  }
  return { k, r };
}

export function sqrtLatex(n) {
  const s = simplifySqrt(n);
  if (!s) return `\\sqrt{${n}}`;
  if (s.k === 0) return '0';
  if (s.r === 1) return `${s.k}`;
  if (s.k === 1) return `\\sqrt{${s.r}}`;
  return `${s.k}\\sqrt{${s.r}}`;
}

/** Join exact terms such as sin b and −b·cos b into one exact LaTeX sum. */
export function exactSumLatex(parts) {
  const items = parts
    .filter((p) => p.exact && !p.exact.isZero())
    .map((p) => {
      const latex = p.exact.toLatex(p.suffix || '');
      return { latex, negative: latex.startsWith('-') };
    });
  if (!items.length) return '0';
  let out = items[0].latex;
  for (let i = 1; i < items.length; i += 1) {
    const it = items[i];
    out += (it.negative ? '-' : '+') + (it.negative ? it.latex.slice(1) : it.latex);
  }
  return out;
}

export const EXACT_ZERO = new Exact(0);
export const EXACT_ONE = new Exact(1);

export type Lang = 'zh' | 'en';
export type Topic = 'opening' | 'vertex' | 'axis' | 'yint' | 'xint' | 'extremum';
export type Form = 'general' | 'vertex' | 'factorised' | 'complete';
export type Step = { title: string; detail: string; formula: string };

/* ==================== EXACT RATIONAL ARITHMETIC (BigInt) ==================== */

function bigAbs(n: bigint): bigint {
  return n < 0n ? -n : n;
}

function bigGcd(a: bigint, b: bigint): bigint {
  let x = bigAbs(a);
  let y = bigAbs(b);
  while (y !== 0n) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x === 0n ? 1n : x;
}

export class Rational {
  readonly p: bigint;
  readonly q: bigint;

  constructor(p: bigint | number, q: bigint | number = 1n) {
    const bp = typeof p === 'bigint' ? p : BigInt(Math.round(p));
    const bq = typeof q === 'bigint' ? q : BigInt(Math.round(q));
    if (bq === 0n) throw new RangeError('Division by zero in Rational');
    if (bp === 0n) {
      this.p = 0n;
      this.q = 1n;
      return;
    }
    const sign = bq < 0n ? -1n : 1n;
    const g = bigGcd(bp, bq);
    this.p = (sign * bp) / g;
    this.q = bigAbs(bq) / g;
  }

  static ZERO = new Rational(0n, 1n);
  static ONE = new Rational(1n, 1n);

  static fromNumber(n: number, maxDen = 10000): Rational {
    if (!Number.isFinite(n)) return Rational.ZERO;
    if (Math.abs(n) < 1e-12) return Rational.ZERO;
    if (Number.isInteger(n)) return new Rational(BigInt(n), 1n);
    // Exact decimal representation first if short (up to 6 decimal places)
    const s = n.toFixed(6).replace(/0+$/, '').replace(/\.$/, '');
    // Check small exact denominators (like 1/3, 2/3, 1/6, 1/7, 1/12) via continued fraction
    const neg = n < 0;
    const absN = Math.abs(n);
    let h1 = 1n, h2 = 0n, k1 = 0n, k2 = 1n;
    let b = absN;
    for (let i = 0; i < 16; i++) {
      const a = BigInt(Math.floor(b));
      const h = a * h1 + h2;
      const k = a * k1 + k2;
      if (k > BigInt(maxDen)) break;
      h2 = h1; h1 = h;
      k2 = k1; k1 = k;
      const approx = Number(h1) / Number(k1);
      if (Math.abs(approx - absN) < 1e-9) {
        return new Rational(neg ? -h1 : h1, k1);
      }
      const rem = b - Number(a);
      if (rem < 1e-12) break;
      b = 1 / rem;
    }
    if (s.includes('.')) {
      const [intPart, decPart] = s.split('.');
      const scale = 10n ** BigInt(decPart.length);
      const sign = n < 0 ? -1n : 1n;
      const num = sign * (bigAbs(BigInt(intPart)) * scale + BigInt(decPart));
      return new Rational(num, scale);
    }
    return new Rational(BigInt(Math.round(n)), 1n);
  }

  /** Parse integers ("2", "-12"), decimals ("0.25", "-1.5"), or fractions ("1/3", "-5/6"). */
  static parse(raw: string | number): Rational | null {
    if (typeof raw === 'number') {
      return Number.isFinite(raw) ? Rational.fromNumber(raw) : null;
    }
    const cleaned = raw.trim().replace(/−/g, '-').replace(/\s+/g, '');
    if (!cleaned) return null;
    // Fraction p/q (also allowing decimal numerator/denominator like 1.5/2)
    if (cleaned.includes('/')) {
      const parts = cleaned.split('/');
      if (parts.length !== 2) return null;
      const left = Rational.parse(parts[0]);
      const right = Rational.parse(parts[1]);
      if (!left || !right || right.isZero()) return null;
      return left.div(right);
    }
    if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(cleaned)) return null;
    const neg = cleaned.startsWith('-');
    const body = cleaned.replace(/^[+-]/, '');
    if (body.includes('.')) {
      const [ip, dp] = body.split('.');
      const intP = ip ? BigInt(ip) : 0n;
      const decP = dp ? BigInt(dp) : 0n;
      const scale = 10n ** BigInt(dp.length);
      const num = intP * scale + decP;
      return new Rational(neg ? -num : num, scale);
    }
    const num = BigInt(body);
    return new Rational(neg ? -num : num, 1n);
  }

  isZero(): boolean { return this.p === 0n; }
  isPos(): boolean { return this.p > 0n; }
  isNeg(): boolean { return this.p < 0n; }
  isOne(): boolean { return this.p === 1n && this.q === 1n; }
  isNegOne(): boolean { return this.p === -1n && this.q === 1n; }
  isInt(): boolean { return this.q === 1n; }

  neg(): Rational { return new Rational(-this.p, this.q); }
  abs(): Rational { return new Rational(bigAbs(this.p), this.q); }
  inv(): Rational { return new Rational(this.q, this.p); }

  add(o: Rational): Rational { return new Rational(this.p * o.q + o.p * this.q, this.q * o.q); }
  sub(o: Rational): Rational { return new Rational(this.p * o.q - o.p * this.q, this.q * o.q); }
  mul(o: Rational): Rational { return new Rational(this.p * o.p, this.q * o.q); }
  div(o: Rational): Rational { return new Rational(this.p * o.q, this.q * o.p); }
  sq(): Rational { return new Rational(this.p * this.p, this.q * this.q); }
  equals(o: Rational): boolean { return this.p === o.p && this.q === o.q; }

  toNumber(): number {
    // Avoid BigInt->Number precision loss on huge numbers
    const ps = this.p.toString();
    const qs = this.q.toString();
    if (ps.length <= 15 && qs.length <= 15) return Number(this.p) / Number(this.q);
    return parseFloat(ps) / parseFloat(qs);
  }

  toLatex(): string {
    if (this.q === 1n) return this.p.toString();
    const sign = this.p < 0n ? '-' : '';
    return `${sign}\\frac{${bigAbs(this.p).toString()}}{${this.q.toString()}}`;
  }

  toText(): string {
    if (this.q === 1n) return this.p.toString();
    return `${this.p.toString()}/${this.q.toString()}`;
  }

  /** Wrap negative or fraction in parentheses when used as a substituted factor */
  toParenLatex(): string {
    if (this.p < 0n || this.q !== 1n) return `\\left(${this.toLatex()}\\right)`;
    return this.toLatex();
  }
}

/* ==================== INTEGER SURD SIMPLIFICATION ==================== */

function bigISqrt(n: bigint): bigint {
  if (n < 0n) throw new RangeError('sqrt of negative bigint');
  if (n < 2n) return n;
  let x0 = n;
  let x1 = (x0 + 1n) >> 1n;
  while (x1 < x0) {
    x0 = x1;
    x1 = (x1 + n / x1) >> 1n;
  }
  return x0;
}

/** Factor positive BigInt n = outside^2 * inside with inside square-free (fast for school-sized numbers). */
function simplifySqrtBigInt(n: bigint): { outside: bigint; inside: bigint } {
  if (n <= 0n) return { outside: 0n, inside: 0n };
  const s = bigISqrt(n);
  if (s * s === n) return { outside: s, inside: 1n };

  let outside = 1n;
  let inside = n;
  // Check factor 2
  while (inside % 4n === 0n) {
    outside *= 2n;
    inside /= 4n;
  }
  // Trial division up to reasonable bound (10^6)
  const limit = bigISqrt(inside);
  const maxCheck = limit < 100000n ? limit : 100000n;
  for (let f = 3n; f <= maxCheck; f += 2n) {
    const f2 = f * f;
    if (f2 > inside) break;
    while (inside % f2 === 0n) {
      outside *= f;
      inside /= f2;
    }
  }
  // Final perfect-square check on remainder
  const remSqrt = bigISqrt(inside);
  if (remSqrt > 1n && remSqrt * remSqrt === inside) {
    outside *= remSqrt;
    inside = 1n;
  }
  return { outside, inside };
}

/* ==================== BACKWARD-COMPATIBLE HELPERS ==================== */

export function rational(n: number | Rational): string {
  const r = n instanceof Rational ? n : Rational.fromNumber(n);
  return r.toLatex();
}

export function rationalText(n: number | Rational): string {
  const r = n instanceof Rational ? n : Rational.fromNumber(n);
  return r.toText();
}

export function decimal(n: number): { value: string; approx: boolean } {
  const rounded = Math.round(n * 100) / 100;
  return { value: String(Object.is(rounded, -0) ? 0 : rounded), approx: Math.abs(n - rounded) > 1e-8 };
}

export function decimalLatex(n: number): string {
  const d = decimal(n);
  return `${d.approx ? '\\approx ' : ''}${d.value}`;
}

export function pointLatex(x: number | Rational, y: number | Rational, approximate = false): string {
  const rx = x instanceof Rational ? x : Rational.fromNumber(x);
  const ry = y instanceof Rational ? y : Rational.fromNumber(y);
  if (!approximate) return `\\left(${rx.toLatex()},\\,${ry.toLatex()}\\right)`;
  const dx = decimal(rx.toNumber()), dy = decimal(ry.toNumber());
  return `${dx.approx || dy.approx ? '\\approx ' : ''}\\left(${dx.value},\\,${dy.value}\\right)`;
}

/* ==================== EXACT QUADRATIC ANALYSIS ==================== */

export type RootDisplay = {
  latex: string;
  text: string;
  numeric?: number; // defined for real roots
  rational?: Rational; // defined when root is rational
};

export type QuadraticAnalysis = {
  a: Rational;
  b: Rational;
  c: Rational;
  delta: Rational;
  h: Rational;
  k: Rational;
  /** Real roots sorted ascending */
  roots: number[];
  exactRealRoots: RootDisplay[];
  /** Complex conjugate roots when delta < 0 */
  complexRoots: { latex: string; text: string; combinedLatex: string } | null;
  /** Exact factorised form over Q (or R surds) when delta >= 0 */
  factorisedLatex: string | null;
  factorisedOverQ: boolean;
};

/** Clear denominators of (a, b, c) into exact coprime integers (A, B, C) with A same sign as a. */
function clearDenominators(a: Rational, b: Rational, c: Rational): { A: bigint; B: bigint; C: bigint } {
  const lcm1 = (a.q * b.q) / bigGcd(a.q, b.q);
  const L = (lcm1 * c.q) / bigGcd(lcm1, c.q);
  const A = a.p * (L / a.q);
  const B = b.p * (L / b.q);
  const C = c.p * (L / c.q);
  const g = bigGcd(bigGcd(A, B), C);
  return { A: A / g, B: B / g, C: C / g };
}

function formatSurdFraction(numInt: bigint, sign: -1 | 1, coeff: bigint, radicand: bigint, den: bigint, imaginary = false): { latex: string; text: string } {
  // Assumes den > 0 and gcd(|numInt|, coeff, den) === 1
  const iSuffix = imaginary ? 'i' : '';
  const radLatex = radicand === 1n ? (imaginary ? (coeff === 1n ? 'i' : `${coeff}i`) : `${coeff}`) : `${coeff === 1n ? '' : coeff}\\sqrt{${radicand}}${iSuffix}`;
  const radText = radicand === 1n ? (imaginary ? (coeff === 1n ? 'i' : `${coeff}i`) : `${coeff}`) : `${coeff === 1n ? '' : coeff}√${radicand}${iSuffix}`;

  if (numInt === 0n) {
    const s = sign < 0 ? '-' : '';
    const lNum = `${s}${radLatex}`;
    const tNum = `${s}${radText}`;
    if (den === 1n) return { latex: lNum, text: tNum };
    return { latex: `${s}\\frac{${radLatex}}{${den}}`, text: `${tNum}/${den}` };
  }

  const op = sign < 0 ? '-' : '+';
  // If imaginary and denominator splits nicely or keep single fraction?
  // In HKDSE, for complex roots like 1 ± 2i (den=1) or (-1 ± √3 i)/2 (den>1)
  if (den === 1n) {
    return { latex: `${numInt}${op}${radLatex}`, text: `${numInt} ${op} ${radText}` };
  }
  return {
    latex: `\\frac{${numInt}${op}${radLatex}}{${den}}`,
    text: `(${numInt} ${op} ${radText})/${den}`
  };
}

export function exactRoots(aIn: number | Rational, bIn: number | Rational, cIn: number | Rational): RootDisplay[] {
  const a = aIn instanceof Rational ? aIn : Rational.fromNumber(aIn);
  const b = bIn instanceof Rational ? bIn : Rational.fromNumber(bIn);
  const c = cIn instanceof Rational ? cIn : Rational.fromNumber(cIn);
  if (a.isZero()) return [];
  const { A, B, C } = clearDenominators(a, b, c);
  const D = B * B - 4n * A * C;
  if (D < 0n) return [];

  const dir = A < 0n ? -1n : 1n;
  let num = -B * dir;
  let den = bigAbs(2n * A);

  if (D === 0n) {
    const r = new Rational(num, den);
    return [{ latex: r.toLatex(), text: r.toText(), numeric: r.toNumber(), rational: r }];
  }

  const { outside, inside } = simplifySqrtBigInt(D);
  if (inside === 1n) {
    const r1 = new Rational(num - outside, den);
    const r2 = new Rational(num + outside, den);
    const ordered = r1.toNumber() <= r2.toNumber() ? [r1, r2] : [r2, r1];
    return ordered.map(r => ({ latex: r.toLatex(), text: r.toText(), numeric: r.toNumber(), rational: r }));
  }

  const g = bigGcd(bigGcd(num, outside), den);
  num /= g;
  const out = outside / g;
  den /= g;
  const sqrtVal = Math.sqrt(Number(inside)) * Number(out);
  const rMinus = formatSurdFraction(num, -1, out, inside, den, false);
  const rPlus = formatSurdFraction(num, 1, out, inside, den, false);
  return [
    { ...rMinus, numeric: (Number(num) - sqrtVal) / Number(den) },
    { ...rPlus, numeric: (Number(num) + sqrtVal) / Number(den) }
  ];
}

export function exactComplexRoots(aIn: number | Rational, bIn: number | Rational, cIn: number | Rational): { latex: string; text: string; combinedLatex: string } | null {
  const a = aIn instanceof Rational ? aIn : Rational.fromNumber(aIn);
  const b = bIn instanceof Rational ? bIn : Rational.fromNumber(bIn);
  const c = cIn instanceof Rational ? cIn : Rational.fromNumber(cIn);
  if (a.isZero()) return null;
  const { A, B, C } = clearDenominators(a, b, c);
  const D = B * B - 4n * A * C;
  if (D >= 0n) return null;

  const dir = A < 0n ? -1n : 1n;
  let num = -B * dir;
  let den = bigAbs(2n * A);
  const { outside, inside } = simplifySqrtBigInt(-D);

  // Split into real part h = num/den and imaginary part (outside/den)*sqrt(inside)i when both simplify nicely or den=1
  const g = bigGcd(bigGcd(num, outside), den);
  num /= g;
  const out = outside / g;
  den /= g;

  const realPart = new Rational(num, den);
  const imagCoeff = new Rational(out, den);
  // Prefer a + bi style when inside === 1 or when den === 1
  if (inside === 1n) {
    const imagLatex = imagCoeff.isOne() ? 'i' : `${imagCoeff.toLatex()}i`;
    const imagText = imagCoeff.isOne() ? 'i' : `${imagCoeff.toText()}i`;
    if (realPart.isZero()) {
      return {
        latex: `-${imagLatex},\\; ${imagLatex}`,
        text: `±${imagText}`,
        combinedLatex: `\\pm ${imagLatex}`
      };
    }
    return {
      latex: `${realPart.toLatex()} - ${imagLatex},\\; ${realPart.toLatex()} + ${imagLatex}`,
      text: `${realPart.toText()} ± ${imagText}`,
      combinedLatex: `${realPart.toLatex()} \\pm ${imagLatex}`
    };
  }

  const rMinus = formatSurdFraction(num, -1, out, inside, den, true);
  const rPlus = formatSurdFraction(num, 1, out, inside, den, true);
  const rad = `${out === 1n ? '' : out}\\sqrt{${inside}}\\,i`;
  const combinedLatex = den === 1n
    ? (num === 0n ? `\\pm ${rad}` : `${num} \\pm ${rad}`)
    : (num === 0n ? `\\pm\\frac{${rad}}{${den}}` : `\\frac{${num} \\pm ${rad}}{${den}}`);
  return {
    latex: `${rMinus.latex},\\; ${rPlus.latex}`,
    text: `${rMinus.text}, ${rPlus.text}`,
    combinedLatex
  };
}

/* ==================== CLEAN LATEX EQUATION FORMATTERS ==================== */

function coeffTermRat(r: Rational, variable: string, first = false): string {
  if (r.isZero()) return '';
  const sign = first ? (r.isNeg() ? '-' : '') : (r.isNeg() ? '-' : '+');
  const absR = r.abs();
  const mag = absR.isOne() && variable ? '' : absR.toLatex();
  return `${sign}${mag}${variable}`;
}

export function generalEquation(aIn: number | Rational, bIn: number | Rational, cIn: number | Rational): string {
  const a = aIn instanceof Rational ? aIn : Rational.fromNumber(aIn);
  const b = bIn instanceof Rational ? bIn : Rational.fromNumber(bIn);
  const c = cIn instanceof Rational ? cIn : Rational.fromNumber(cIn);
  return `y = ${coeffTermRat(a, 'x^2', true)}${coeffTermRat(b, 'x')}${coeffTermRat(c, '')}`;
}

/** Clean vertex equation: omits 1, uses - for -1, writes x^2 when h=0 (NEVER (x)^2), omits +0 when k=0, NEVER writes (x-(-2))^2. */
export function vertexEquation(aIn: number | Rational, hIn: number | Rational, kIn: number | Rational): string {
  const a = aIn instanceof Rational ? aIn : Rational.fromNumber(aIn);
  const h = hIn instanceof Rational ? hIn : Rational.fromNumber(hIn);
  const k = kIn instanceof Rational ? kIn : Rational.fromNumber(kIn);
  const factor = a.isOne() ? '' : a.isNegOne() ? '-' : a.toLatex();
  let sqPart: string;
  if (h.isZero()) {
    sqPart = 'x^2';
  } else if (h.isPos()) {
    sqPart = `\\left(x - ${h.toLatex()}\\right)^2`;
  } else {
    sqPart = `\\left(x + ${h.neg().toLatex()}\\right)^2`;
  }
  const kPart = coeffTermRat(k, '');
  return `y = ${factor}${sqPart}${kPart}`;
}

function linearFactorLatex(root: Rational): string {
  if (root.isZero()) return 'x';
  if (root.isPos()) return `\\left(x - ${root.toLatex()}\\right)`;
  return `\\left(x + ${root.neg().toLatex()}\\right)`;
}

export function factorisedEquation(aIn: number | Rational, bIn: number | Rational, cIn: number | Rational): { latex: string | null; overQ: boolean } {
  const a = aIn instanceof Rational ? aIn : Rational.fromNumber(aIn);
  const b = bIn instanceof Rational ? bIn : Rational.fromNumber(bIn);
  const c = cIn instanceof Rational ? cIn : Rational.fromNumber(cIn);
  if (a.isZero()) return { latex: null, overQ: false };
  const roots = exactRoots(a, b, c);
  if (roots.length === 0) return { latex: null, overQ: false };
  const aPrefix = a.isOne() ? '' : a.isNegOne() ? '-' : a.toLatex();

  if (roots.length === 1 && roots[0].rational) {
    const r = roots[0].rational;
    const sq = r.isZero() ? 'x^2' : `${linearFactorLatex(r)}^2`;
    return { latex: `y = ${aPrefix}${sq}`, overQ: true };
  }
  if (roots.length === 2 && roots[0].rational && roots[1].rational) {
    const [r1, r2] = [roots[0].rational, roots[1].rational];
    // Put pure x factor first if one root is 0
    if (r1.isZero()) return { latex: `y = ${aPrefix}x${linearFactorLatex(r2)}`, overQ: true };
    if (r2.isZero()) return { latex: `y = ${aPrefix}x${linearFactorLatex(r1)}`, overQ: true };
    return { latex: `y = ${aPrefix}${linearFactorLatex(r1)}${linearFactorLatex(r2)}`, overQ: true };
  }
  // Real irrational roots: show exact real factorised form y = a(x - r1)(x - r2)
  if (roots.length === 2) {
    return {
      latex: `y = ${aPrefix}\\left(x - \\left(${roots[0].latex}\\right)\\right)\\left(x - \\left(${roots[1].latex}\\right)\\right)`,
      overQ: false
    };
  }
  return { latex: null, overQ: false };
}

export function analysis(aIn: number | Rational, bIn: number | Rational, cIn: number | Rational): QuadraticAnalysis {
  const a = aIn instanceof Rational ? aIn : Rational.fromNumber(aIn);
  const b = bIn instanceof Rational ? bIn : Rational.fromNumber(bIn);
  const c = cIn instanceof Rational ? cIn : Rational.fromNumber(cIn);
  const two = new Rational(2n, 1n);
  const four = new Rational(4n, 1n);
  const delta = b.sq().sub(four.mul(a).mul(c));
  const h = b.neg().div(two.mul(a));
  const k = c.sub(b.sq().div(four.mul(a)));
  const exactRealRoots = exactRoots(a, b, c);
  const roots = exactRealRoots.map(r => r.numeric!).sort((x, y) => x - y);
  const complexRoots = delta.isNeg() ? exactComplexRoots(a, b, c) : null;
  const fac = factorisedEquation(a, b, c);
  return {
    a, b, c, delta, h, k, roots, exactRealRoots, complexRoots,
    factorisedLatex: fac.latex,
    factorisedOverQ: fac.overQ
  };
}

/* ==================== DYNAMIC COMPLETING THE SQUARE FOR ANY (a, b, c) ==================== */

export function completingTheSquareSteps(aIn: number | Rational, bIn: number | Rational, cIn: number | Rational, lang: Lang): Step[] {
  const info = analysis(aIn, bIn, cIn);
  const { a, b, c, h, k } = info;
  const zh = lang === 'zh';
  const S = (zt: string, et: string, zd: string, ed: string, formula: string): Step => ({
    title: zh ? zt : et, detail: zh ? zd : ed, formula
  });

  const two = new Rational(2n, 1n);
  const bOverA = b.div(a);
  const half = bOverA.div(two); // = -h
  const halfSq = half.sq();
  const pulledOut = a.mul(halfSq).neg(); // -a * (b/(2a))^2
  const aFactor = a.isOne() ? '' : a.isNegOne() ? '-' : a.toLatex();
  const cTail = coeffTermRat(c, '');
  const innerB = coeffTermRat(bOverA, 'x');

  if (b.isZero()) {
    return [
      S('觀察原式', 'Inspect the quadratic',
        '一次項係數 b = 0，原式已經是頂點式！',
        'Since b = 0, there is no linear x-term — it is already in vertex form!',
        generalEquation(a, b, c)),
      S('直接讀出頂點 (h, k)', 'Read vertex (h, k) directly',
        `頂點坐標為 (0, ${k.toText()})，對稱軸為 x = 0。`,
        `Vertex is (0, ${k.toText()}), axis of symmetry x = 0.`,
        `${vertexEquation(a, h, k)}\\quad\\Rightarrow\\quad (h,k) = ${pointLatex(h, k)}`)
    ];
  }

  const step1 = S(
    '從一般式出發', 'Start from general form',
    `二次項係數 a = ${a.toText()}，把含 x 的兩項分組，常數項留在括號外。`,
    `Leading coefficient a = ${a.toText()}. Group the x-terms and keep the constant outside.`,
    generalEquation(a, b, c)
  );

  const step2 = a.isOne()
    ? S('將含 x 的項分組', 'Group the x-terms',
        '因為 a = 1，直接把前兩項括起來即可。',
        'Since a = 1, directly bracket the first two terms.',
        `y = \\left(x^2 ${innerB}\\right)${cTail}`)
    : S('提出二次項係數 a', 'Factor out leading coefficient a',
        `從前兩項提出 a = ${a.toText()}，括號內 x 的係數變為 b/a = ${bOverA.toText()}。`,
        `Factor a = ${a.toText()} from the x-terms; the inner x-coefficient becomes b/a = ${bOverA.toText()}.`,
        `y = ${aFactor}\\left(x^2 ${innerB}\\right)${cTail}`);

  const sqTerm = halfSq.toLatex();
  const step3 = S(
    '括號內加、減「係數一半的平方」', 'Add & subtract (half-coefficient)² inside',
    `${bOverA.toText()} 的一半是 ${half.toText()}，其平方為 (${half.toText()})² = ${halfSq.toText()}；同時加、減它保持等式不變。`,
    `Half of ${bOverA.toText()} is ${half.toText()}, and its square is ${halfSq.toText()}. Add and subtract it inside.`,
    `y = ${aFactor}\\left(x^2 ${innerB} + ${sqTerm} - ${sqTerm}\\right)${cTail}`
  );

  const innerBinomial = h.isPos() ? `\\left(x - ${h.toLatex()}\\right)^2` : `\\left(x + ${h.neg().toLatex()}\\right)^2`;
  const pulledStr = coeffTermRat(pulledOut, '');
  const step4 = S(
    '組成完全平方並移出多餘常數', 'Form perfect square & pull out constant',
    a.isOne()
      ? `前三項合成完全平方，將 −${halfSq.toText()} 移到括號外。`
      : `前三項合成完全平方；括號內剩餘的 −${halfSq.toText()} 乘以外面的 ${a.toText()}，得到 ${pulledOut.toText()}。`,
    a.isOne()
      ? `The first three terms form a perfect square; move −${halfSq.toText()} outside.`
      : `The first three terms form a square; multiply −${halfSq.toText()} by outside ${a.toText()} to get ${pulledOut.toText()}.`,
    `y = ${aFactor}${innerBinomial}${pulledStr}${cTail}`
  );

  const step5 = S(
    '化簡並讀出頂點 (h, k)', 'Simplify and read vertex (h, k)',
    `合併常數得 k = ${k.toText()}。對照 y = a(x − h)² + k，頂點坐標為 (${h.toText()}, ${k.toText()})。`,
    `Combine constants to get k = ${k.toText()}. Comparing with y = a(x − h)² + k gives vertex (${h.toText()}, ${k.toText()}).`,
    `${vertexEquation(a, h, k)}\\quad\\Rightarrow\\quad (h,k) = ${pointLatex(h, k)}`
  );

  return [step1, step2, step3, step4, step5];
}

/* ==================== STEP-BY-STEP FEATURE DERIVATIONS (SUBSTITUTED NUMBERS!) ==================== */

export function derivation(topic: Topic, form: Form, aIn: number | Rational, bIn: number | Rational, cIn: number | Rational, lang: Lang): Step[] {
  const info = analysis(aIn, bIn, cIn);
  const { a, b, c, delta, h, k, roots, exactRealRoots, complexRoots } = info;
  const zh = lang === 'zh';
  const S = (zt: string, et: string, zd: string, ed: string, formula: string): Step => ({
    title: zh ? zt : et, detail: zh ? zd : ed, formula
  });

  const isVertexForm = form === 'vertex';
  const equation = isVertexForm ? vertexEquation(a, h, k) : generalEquation(a, b, c);
  const rootsLine = exactRealRoots.length === 2
    ? `x_1 = ${exactRealRoots[0].latex},\\quad x_2 = ${exactRealRoots[1].latex}`
    : exactRealRoots.length === 1
    ? `x = ${exactRealRoots[0].latex}`
    : (complexRoots ? `x = ${complexRoots.combinedLatex}` : '\\Delta < 0');

  if (topic === 'opening') {
    return [
      S('認出二次項係數 a', 'Identify leading coefficient a',
        '係數 a 決定拋物線的開口方向及寬窄，且必須滿足 a ≠ 0。',
        'Coefficient a controls opening direction and width, with a ≠ 0.',
        `\\color{#4f46e5}{a = ${a.toLatex()}}`),
      S('判斷正負符號', 'Check sign of a',
        a.isPos() ? 'a > 0，拋物線向上開口（微笑曲線），有極小值。' : 'a < 0，拋物線向下開口（拱橋曲線），有極大值。',
        a.isPos() ? 'Since a > 0, the parabola opens upward and has a minimum.' : 'Since a < 0, the parabola opens downward and has a maximum.',
        `a = ${a.toLatex()} ${a.isPos() ? '>' : '<'} 0`),
      S('對應函數方程', 'Connect to the equation',
        `頂點位於 (${h.toText()}, ${k.toText()})，圖像向${a.isPos() ? '上' : '下'}無限延伸。`,
        `The vertex is at (${h.toText()}, ${k.toText()}) and both arms extend ${a.isPos() ? 'upward' : 'downward'}.`,
        equation)
    ];
  }

  if (topic === 'yint') {
    const subTex = isVertexForm
      ? `y = ${a.toParenLatex()}\\left(0 ${h.isZero() ? '' : h.isPos() ? `- ${h.toLatex()}` : `+ ${h.neg().toLatex()}`}\\right)^2 ${coeffTermRat(k, '')} = ${c.toLatex()}`
      : `y = ${a.toParenLatex()}(0)^2 ${b.isZero() ? '' : `${b.isNeg() ? '-' : '+'} ${b.abs().toLatex()}(0)`} ${coeffTermRat(c, '')} = ${c.toLatex()}`;
    return [
      S('令 x = 0', 'Set x = 0',
        'y 截距是圖像與 y 軸相交時的 y 值；y 軸上所有點的 x 坐標為 0。',
        'The y-intercept is the y-value where the graph meets the y-axis (x = 0).',
        'x = 0'),
      S('代入實際數值計算', 'Substitute x = 0 with actual numbers',
        isVertexForm ? '將 x = 0 代入頂點式，先算平方再乘 a 並加 k。' : '將 x = 0 代入一般式，含 x 的項歸零，直接得常數項 c。',
        isVertexForm ? 'Substitute x = 0 into vertex form and evaluate.' : 'Substitute x = 0 into general form; all x-terms vanish leaving c.',
        subTex),
      S('寫出 y 截距與交點坐標', 'State y-intercept & intersection point',
        '注意 HKDSE 區分：y 截距是一個數值，交點才寫坐標 (0, c)。',
        'Note: y-intercept is a number; the intersection point is (0, c).',
        `\\color{#0284c7}{y\\text{-intercept} = ${c.toLatex()}},\\quad \\left(0,\\,${c.toLatex()}\\right)`)
    ];
  }

  if (topic === 'xint') {
    const steps: Step[] = [
      S('令 y = 0 建立二次方程', 'Set y = 0 to form quadratic equation',
        '圖像與 x 軸相交處的縱坐標必為 0。',
        'Points on the x-axis have y = 0.',
        `${equation.replace(/^y\s*=\s*/, '')} = 0`)
    ];
    if (!isVertexForm) {
      steps.push(S(
        '計算判別式 Δ = b² − 4ac', 'Compute discriminant Δ = b² − 4ac',
        delta.isPos() ? 'Δ > 0：有兩個相異實根（兩個 x 截距）。'
          : delta.isZero() ? 'Δ = 0：有一個重實根（拋物線與 x 軸相切於頂點）。'
          : 'Δ < 0：沒有實數 x 截距，但方程有一對共軛複數根！',
        delta.isPos() ? 'Δ > 0: two distinct real roots (two x-intercepts).'
          : delta.isZero() ? 'Δ = 0: one repeated real root (tangent to x-axis).'
          : 'Δ < 0: no real x-intercepts, but a pair of complex conjugate roots!',
        `\\Delta = ${b.toParenLatex()}^2 - 4${a.toParenLatex()}${c.toParenLatex()} = ${delta.toLatex()}`
      ));
      const twoA = new Rational(2n, 1n).mul(a);
      steps.push(S(
        delta.isNeg() ? '複數共軛根（無實數 x 截距）' : delta.isZero() ? '求重根' : '代入求根公式',
        delta.isNeg() ? 'Complex conjugate roots (no real x-intercepts)' : delta.isZero() ? 'Repeated real root' : 'Apply quadratic formula',
        delta.isNeg() ? '負數開平方引入虛數單位 i = √(−1)，圖像完全位於 x 軸上方或下方。' : '利用求根公式並化簡根式，得出精確解。',
        delta.isNeg() ? 'Square root of a negative gives imaginary unit i; the curve never crosses the x-axis.' : 'Apply the quadratic formula and simplify surds for exact roots.',
        `x = \\frac{${b.neg().toLatex()} \\pm \\sqrt{${delta.toLatex()}}}{${twoA.toLatex()}} \\implies \\color{#059669}{${rootsLine}}`
      ));
    } else {
      const rhs = k.neg().div(a);
      const sqLeft = h.isZero() ? 'x^2' : h.isPos() ? `\\left(x - ${h.toLatex()}\\right)^2` : `\\left(x + ${h.neg().toLatex()}\\right)^2`;
      steps.push(S(
        '移項並除以 a', 'Isolate the square term',
        `移項得 ${a.toText()}×(平方) = ${k.neg().toText()}，兩邊除以 a = ${a.toText()}。`,
        `Move k to the other side and divide by a = ${a.toText()}.`,
        `${sqLeft} = -\\frac{${k.toLatex()}}{${a.toLatex()}} = ${rhs.toLatex()}`
      ));
      steps.push(S(
        rhs.isNeg() ? '平方為負 → 複數根（無實數 x 截距）' : rhs.isZero() ? '開平方得重根' : '兩邊開平方求實根',
        rhs.isNeg() ? 'Negative RHS → complex roots (no real x-int)' : rhs.isZero() ? 'Repeated real root' : 'Take ± square root',
        rhs.isNeg() ? '任何實數的平方不能為負數，因此沒有實數 x 截距；在複數域則得共軛複數根。' : '解出精確 x 值。',
        rhs.isNeg() ? 'No real square is negative, so no real x-intercepts; complex roots exist over ℂ.' : 'Solve for exact x values.',
        `\\color{#059669}{${rootsLine}}`
      ));
    }
    return steps;
  }

  if (topic === 'axis') {
    const twoA = new Rational(2n, 1n).mul(a);
    return [
      S(isVertexForm ? '由頂點式讀出對稱中心 h' : '代入對稱軸公式 x = −b / (2a)',
        isVertexForm ? 'Read symmetry center h from vertex form' : 'Substitute into x = −b / (2a)',
        isVertexForm ? `在 ${vertexEquation(a, h, k)} 中，令平方括號為 0 即得對稱軸。` : `將 a = ${a.toText()}, b = ${b.toText()} 代入公式 x = −b/(2a)。`,
        isVertexForm ? `Setting the squared bracket to 0 directly yields the axis.` : `Substitute a = ${a.toText()}, b = ${b.toText()} into x = −b/(2a).`,
        isVertexForm ? `${h.isZero() ? 'x = 0' : h.isPos() ? `x - ${h.toLatex()} = 0` : `x + ${h.neg().toLatex()} = 0`} \\implies \\color{#7c3aed}{x = ${h.toLatex()}}`
          : `x = -\\frac{${b.toLatex()}}{2${a.toParenLatex()}} = -\\frac{${b.toLatex()}}{${twoA.toLatex()}} = \\color{#7c3aed}{${h.toLatex()}}`),
      S('幾何對稱性質', 'Geometric symmetry property',
        roots.length === 2
          ? '兩實根關於對稱軸左右對稱，中點 (x₁ + x₂)/2 正好等於 h！'
          : '即使沒有兩個實根，對稱軸仍存在：所有距離 h 相等的 x 有相同的 y 值。',
        roots.length === 2
          ? 'The two real roots are equidistant from the axis, so (x₁ + x₂)/2 = h.'
          : 'Even without two real roots, f(h + t) = f(h − t) holds for every real t.',
        `\\color{#7c3aed}{x = ${h.toLatex()}}`)
    ];
  }

  if (topic === 'vertex') {
    const twoA = new Rational(2n, 1n).mul(a);
    const subK = `${a.toParenLatex()}${h.toParenLatex()}^2 ${b.isZero() ? '' : `${b.isNeg() ? '-' : '+'} ${b.abs().toLatex()}${h.toParenLatex()}`} ${coeffTermRat(c, '')} = ${k.toLatex()}`;
    return [
      S(isVertexForm ? '直接由頂點式讀出 h' : '計算頂點橫坐標 h = −b / (2a)',
        isVertexForm ? 'Read h from vertex form' : 'Compute vertex x-coordinate h = −b / (2a)',
        isVertexForm ? `括號內為 ${h.isZero() ? 'x' : h.isPos() ? `x − ${h.toText()}` : `x + ${h.neg().toText()}`}，反號讀出 h = ${h.toText()}。`
          : `頂點必位於對稱軸上，代入 b = ${b.toText()}, a = ${a.toText()}。`,
        isVertexForm ? `Reverse the sign inside (x − h) to read h = ${h.toText()}.`
          : `The vertex lies on the axis of symmetry: substitute b = ${b.toText()}, a = ${a.toText()}.`,
        isVertexForm ? `\\color{#ea580c}{h = ${h.toLatex()}}` : `\\color{#ea580c}{h} = -\\frac{${b.toLatex()}}{2${a.toParenLatex()}} = -\\frac{${b.toLatex()}}{${twoA.toLatex()}} = \\color{#ea580c}{${h.toLatex()}}`),
      S(isVertexForm ? '直接讀出縱坐標 k' : '把 x = h 代入原函數求 k',
        isVertexForm ? 'Read y-coordinate k directly' : 'Substitute x = h into f(x) to get k',
        isVertexForm ? `頂點式尾端常數 k = ${k.toText()} 即頂點縱坐標。` : `將 h = ${h.toText()} 代入 f(x) 計算精確縱坐標。`,
        isVertexForm ? `The constant k = ${k.toText()} is the vertex y-coordinate.` : `Evaluate f(${h.toText()}) for exact y-coordinate k.`,
        isVertexForm ? `\\color{#ea580c}{k = ${k.toLatex()}}` : `\\color{#ea580c}{k} = f\\left(${h.toLatex()}\\right) = ${subK}`),
      S('寫出頂點坐標 (h, k)', 'Write vertex coordinates (h, k)',
        '頂點是拋物線唯一的轉折點，坐標寫作 (h, k)。',
        'The vertex is the unique turning point (h, k).',
        `\\color{#ea580c}{(h, k) = ${pointLatex(h, k)}}`)
    ];
  }

  // extremum — FIXED! No 1(x-2)^2+0, no -1(x-(-2))^2, clean x^2 when h=0!
  const sqExpr = h.isZero() ? 'x^2' : h.isPos() ? `\\left(x - ${h.toLatex()}\\right)^2` : `\\left(x + ${h.neg().toLatex()}\\right)^2`;
  const vEqClean = vertexEquation(a, h, k);
  return [
    S('平方項的非負性', 'Non-negativity of a square',
      '對任何實數 x，完全平方永遠大於或等於 0，當且僅當 x = h 時等於 0。',
      'For all real x, the squared term is ≥ 0, attaining 0 uniquely at x = h.',
      `${sqExpr} \\ge 0`),
    S(a.isPos() ? '乘以正數 a 後求極小值' : '乘以負數 a 後求極大值',
      a.isPos() ? 'Multiply by a > 0 for minimum' : 'Multiply by a < 0 for maximum',
      a.isPos()
        ? `因為 a = ${a.toText()} > 0，不等號方向不變，故 y 永遠 ≥ ${k.toText()}。`
        : `因為 a = ${a.toText()} < 0，不等號反轉，故 y 永遠 ≤ ${k.toText()}。`,
      a.isPos()
        ? `Since a = ${a.toText()} > 0, the inequality stays ≥, so y ≥ ${k.toText()}.`
        : `Since a = ${a.toText()} < 0, the inequality reverses to ≤, so y ≤ ${k.toText()}.`,
      `${vEqClean} ${a.isPos() ? '\\ge' : '\\le'} \\color{#ea580c}{${k.toLatex()}}`),
    S(a.isPos() ? '寫出極小值及對應 x' : '寫出極大值及對應 x',
      a.isPos() ? 'State minimum value & x' : 'State maximum value & x',
      `當 x = ${h.toText()} 時取得${a.isPos() ? '極小值' : '極大值'} ${k.toText()}（極值是 y 的數值，不是整個坐標）。`,
      `The ${a.isPos() ? 'minimum' : 'maximum'} value is ${k.toText()} at x = ${h.toText()} (a y-value, not a point).`,
      `${a.isPos() ? '\\min' : '\\max'}(y) = \\color{#ea580c}{${k.toLatex()}}\\quad (\\text{${zh ? '當' : 'at'} } x = ${h.toLatex()})`)
  ];
}

// ============================================================
// Rational Arithmetic — Exact fraction computation
// Represents numbers as { n: numerator, d: denominator }
// All operations preserve exactness with no floating-point drift
// ============================================================

export interface Rational {
  n: bigint; // numerator
  d: bigint; // denominator (always > 0)
}

export function gcdBigInt(a: bigint, b: bigint): bigint {
  a = a < 0n ? -a : a;
  b = b < 0n ? -b : b;
  while (b !== 0n) {
    [a, b] = [b, a % b];
  }
  return a || 1n;
}

/** Create a reduced rational from numerator and denominator */
export function rat(n: bigint | number, d: bigint | number = 1): Rational {
  if (typeof n === "number" && !Number.isFinite(n)) {
    throw new Error("Numerator must be finite");
  }
  if (typeof d === "number" && !Number.isFinite(d)) {
    throw new Error("Denominator must be finite");
  }
  const bn = BigInt(typeof n === "number" ? Math.round(n) : n);
  const bd = BigInt(typeof d === "number" ? Math.round(d) : d);
  if (bd === 0n) throw new Error("Denominator cannot be zero");
  if (bn === 0n) return { n: 0n, d: 1n };
  const g = gcdBigInt(bn, bd);
  const sign = bd < 0n ? -1n : 1n;
  return { n: (sign * bn) / g, d: (sign * bd) / g };
}

/** Parse a decimal or scientific notation string (e.g. "200", "-0.001", "1e-13", ".5") into an exact Rational */
function parseDecimalLiteral(text: string): Rational | null {
  const cleaned = text.trim().replace(/−/g, "-").replace(/,/g, "");
  const m = /^([+-]?)(?:(\d+)(?:\.(\d*))?|\.(\d+))(?:[eE]([+-]?\d+))?$/.exec(cleaned);
  if (!m) return null;
  const sign = m[1] === "-" ? -1n : 1n;
  const intPart = m[2] ?? "";
  const fracPart = m[3] ?? m[4] ?? "";
  const exp = m[5] ? Number(m[5]) : 0;
  if (!Number.isSafeInteger(exp) || Math.abs(exp) > 1000) return null;
  const digitsStr = (intPart + fracPart).replace(/^0+(?=\d)/, "") || "0";
  const digits = sign * BigInt(digitsStr);
  if (digits === 0n) return { n: 0n, d: 1n };
  const scale = fracPart.length - exp;
  if (scale >= 0) {
    return rat(digits, 10n ** BigInt(scale));
  }
  return rat(digits * 10n ** BigInt(-scale), 1n);
}

/**
 * Parse an exact rational string supporting:
 * - integers: "200", "-42"
 * - decimals: "0.001", "-.25"
 * - scientific notation: "1e-6", "2.5e4"
 * - fractions (including decimal/scientific parts): "1/3", "-7/12", "0.5/2"
 */
export function parseRational(input: string): Rational | null {
  const cleaned = input.trim().replace(/−/g, "-").replace(/\s+/g, "");
  if (!cleaned) return null;
  if (cleaned.includes("/")) {
    const parts = cleaned.split("/");
    if (parts.length !== 2) return null;
    const num = parseDecimalLiteral(parts[0]);
    const den = parseDecimalLiteral(parts[1]);
    if (!num || !den || den.n === 0n) return null;
    return div(num, den);
  }
  return parseDecimalLiteral(cleaned);
}

/**
 * Convert a finite number or exact rational/decimal/scientific string to a Rational.
 * Zero truncation, zero clamping, arbitrary magnitude, with strict non-finite guard.
 */
export function fromFloat(x: number | string, _maxDenom?: number): Rational {
  if (typeof x === "string") {
    const parsed = parseRational(x);
    if (!parsed) throw new Error(`Invalid rational literal: "${x}"`);
    return parsed;
  }
  if (!Number.isFinite(x)) {
    throw new Error(`Non-finite value cannot be converted to Rational: ${x}`);
  }
  if (x === 0) return { n: 0n, d: 1n };
  if (Number.isSafeInteger(x)) return { n: BigInt(x), d: 1n };
  const parsed = parseDecimalLiteral(String(x));
  if (!parsed) {
    throw new Error(`Failed to parse finite number to Rational: ${x}`);
  }
  return parsed;
}

export function add(p: Rational, q: Rational): Rational {
  return rat(p.n * q.d + q.n * p.d, p.d * q.d);
}

export function sub(p: Rational, q: Rational): Rational {
  return rat(p.n * q.d - q.n * p.d, p.d * q.d);
}

export function mul(p: Rational, q: Rational): Rational {
  return rat(p.n * q.n, p.d * q.d);
}

export function div(p: Rational, q: Rational): Rational {
  if (q.n === 0n) throw new Error("Division by zero");
  return rat(p.n * q.d, p.d * q.n);
}

export function neg(p: Rational): Rational {
  return p.n === 0n ? { n: 0n, d: 1n } : { n: -p.n, d: p.d };
}

export function absRat(p: Rational): Rational {
  return p.n < 0n ? { n: -p.n, d: p.d } : p;
}

export function eqRat(p: Rational, q: Rational): boolean {
  return p.n * q.d === q.n * p.d;
}

export function cmpRat(p: Rational, q: Rational): number {
  const diff = p.n * q.d - q.n * p.d;
  return diff === 0n ? 0 : diff > 0n ? 1 : -1;
}

export function isZero(p: Rational): boolean {
  return p.n === 0n;
}

export function toNumber(p: Rational): number {
  if (p.n === 0n) return 0;
  const num = Number(p.n);
  const den = Number(p.d);
  if (Number.isFinite(num) && Number.isFinite(den)) return num / den;
  const absN = p.n < 0n ? -p.n : p.n;
  const top = absN.toString();
  const bottom = p.d.toString();
  const mantissa = (digits: string) => Number(`${digits[0]}.${digits.slice(1, 17) || "0"}`);
  const sign = p.n < 0n ? -1 : 1;
  return sign * Number(`${mantissa(top) / mantissa(bottom)}e${top.length - bottom.length}`);
}

/** Format a Rational as LaTeX string */
export function ratToLatex(p: Rational): string {
  if (p.n === 0n) return "0";
  if (p.d === 1n) return p.n.toString();
  if (p.n < 0n) return `-\\frac{${(-p.n).toString()}}{${p.d.toString()}}`;
  return `\\frac{${p.n.toString()}}{${p.d.toString()}}`;
}

/** Format a Rational as plain string (for descriptions — no raw LaTeX) */
export function ratToStr(p: Rational): string {
  if (p.n === 0n) return "0";
  if (p.d === 1n) return p.n.toString();
  return `${p.n}/${p.d}`;
}

export type RatMatrix = Rational[][];

/** Convert a number[][] or string[][] to RatMatrix */
export function toRatMatrix(M: number[][] | string[][]): RatMatrix {
  return M.map((row) => row.map((v) => fromFloat(v)));
}

/** Convert a RatMatrix to number[][] */
export function fromRatMatrix(M: RatMatrix): number[][] {
  return M.map((row) => row.map(toNumber));
}

/** Format a RatMatrix row as LaTeX cells */
export function ratRowToLatex(row: Rational[]): string {
  return row.map(ratToLatex).join(" & ");
}

/** Format augmented RatMatrix as LaTeX */
export function ratAugLatex(aug: RatMatrix, n: number): string {
  const rows = aug.map((row) => {
    const left = row.slice(0, n).map(ratToLatex).join(" & ");
    const right = ratToLatex(row[n]);
    return `${left} & ${right}`;
  });
  const cols = "c".repeat(n) + "|c";
  return `\\left[\\begin{array}{${cols}} ${rows.join(" \\\\ ")} \\end{array}\\right]`;
}

/** Format a square RatMatrix as LaTeX bmatrix */
export function ratMatLatex(M: RatMatrix, bracket: "b" | "p" | "v" = "b"): string {
  const rows = M.map((row) => row.map(ratToLatex).join(" & ")).join(" \\\\ ");
  return `\\begin{${bracket}matrix} ${rows} \\end{${bracket}matrix}`;
}

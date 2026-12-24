/**
 * Exact descriptive statistics for raw, discrete-frequency, grouped and combined data.
 *
 * `parseRational` accepts integers, decimals, scientific notation, simple fractions
 * (`a/b`, `-5/6`) and mixed numbers (`2 1/4`). All rational results are reduced
 * with positive denominators.
 *
 * `parseDataset` accepts spaces, commas (including full-width `，`), semicolons (`；`),
 * Excel/CSV tabs (`\t`), `x:f` colon rows, and class intervals (`10-19`, `10–19`, `10~19`).
 *
 * Summary statistics (mean, population & sample variance/SD, quantiles, mode) are
 * computed directly from row frequencies and cumulative frequencies in O(k) time,
 * supporting total frequencies up to 10,000,000 instantaneously without flat-array
 * expansion bottlenecks.
 */

export interface Rational {
  readonly numerator: bigint;
  readonly denominator: bigint;
}

export interface FrequencyRow {
  readonly value: Rational;
  readonly frequency: number;
}

export interface IntervalRow {
  readonly lower: Rational;
  readonly upper: Rational;
  readonly lowerInclusive: boolean;
  readonly upperInclusive: boolean;
  readonly midpoint: Rational;
  readonly frequency: number;
}

export interface DiscreteDataset {
  readonly kind: 'raw' | 'frequency';
  readonly model: 'exact';
  readonly n: number;
  /** Sorted actual observations when n <= MAX_EXPANDED_SIZE; empty for huge frequency tables. */
  readonly sorted: Rational[];
  /** Sorted, combined discrete value/frequency rows, including zero rows. */
  readonly rows: FrequencyRow[];
  readonly intervals: [];
}

export interface IntervalDataset {
  readonly kind: 'interval';
  readonly model: 'midpoint';
  readonly n: number;
  /** Sorted expanded class midpoints when n <= MAX_EXPANDED_SIZE; empty for huge tables. */
  readonly sorted: Rational[];
  readonly rows: IntervalRow[];
  readonly intervals: IntervalRow[];
}

export type Dataset = DiscreteDataset | IntervalDataset;
export type DatasetKind = Dataset['kind'];

export interface Positions {
  /** One-based integer positions whose values are averaged. */
  readonly median: number[];
  readonly q1: number[];
  readonly q3: number[];
}

export interface Summary {
  readonly mean: Rational;
  readonly meanApprox: number;
  /** Population variance, with denominator n. */
  readonly variance: Rational;
  readonly varianceApprox: number;
  readonly sdLatex: string;
  readonly sdApprox: number;
  /** Sample variance, with denominator n - 1; null when n <= 1. */
  readonly sampleVariance: Rational | null;
  readonly sampleVarianceApprox: number | null;
  readonly sampleSdLatex: string | null;
  readonly sampleSdApprox: number | null;
  readonly median: Rational;
  readonly q1: Rational | null;
  readonly q3: Rational | null;
  readonly min: Rational | null;
  readonly max: Rational | null;
  readonly range: Rational | null;
  readonly iqr: Rational | null;
  readonly modes: Rational[];
  readonly modalIntervals: IntervalRow[];
  readonly positions: Positions;
}

export interface GroupInput {
  readonly label?: string;
  readonly n: number;
  readonly mean: Rational;
  /** Population standard deviation σ_k (>= 0). */
  readonly sd: Rational;
}

export interface GroupContribution {
  readonly label: string;
  readonly n: number;
  readonly mean: Rational;
  readonly sd: Rational;
  readonly variance: Rational;
  readonly sumX: Rational;
  readonly sumX2: Rational;
}

export interface CombinedGroupsResult {
  readonly groups: GroupContribution[];
  readonly totalN: number;
  readonly totalSumX: Rational;
  readonly totalSumX2: Rational;
  readonly mean: Rational;
  readonly meanApprox: number;
  readonly withinVariance: Rational;
  readonly betweenVariance: Rational;
  /** Combined population variance σ² = (Σx²)/N - x̄². */
  readonly variance: Rational;
  readonly varianceApprox: number;
  readonly sdLatex: string;
  readonly sdApprox: number;
  /** Combined sample variance s² = N/(N-1) * σ²; null if N <= 1. */
  readonly sampleVariance: Rational | null;
  readonly sampleVarianceApprox: number | null;
  readonly sampleSdLatex: string | null;
  readonly sampleSdApprox: number | null;
}

export const MAX_DATASET_SIZE = 1000;
export const MAX_TOTAL_FREQUENCY = 10_000_000;
export const MAX_EXPANDED_SIZE = 1000;
const MAX_DECIMAL_DIGITS = 200;
const MAX_DECIMAL_EXPONENT = 200;
const MAX_RADICAL_TRIAL_DIVISOR = 10_000n;

function gcd(a: bigint, b: bigint): bigint {
  a = a < 0n ? -a : a;
  b = b < 0n ? -b : b;
  while (b !== 0n) [a, b] = [b, a % b];
  return a;
}

function integerBigInt(value: bigint | number): bigint {
  if (typeof value === 'number' && !Number.isSafeInteger(value)) {
    throw new Error('Rational components must be safe integers or bigint values.');
  }
  return BigInt(value);
}

/** Construct a canonical rational number; denominator must be nonzero. */
export function rational(numerator: bigint | number, denominator: bigint | number = 1n): Rational {
  let n = integerBigInt(numerator);
  let d = integerBigInt(denominator);
  if (d === 0n) throw new Error('A rational denominator cannot be zero.');
  if (d < 0n) { n = -n; d = -d; }
  const factor = gcd(n, d);
  return { numerator: n / factor, denominator: d / factor };
}

function parseDecimalPart(raw: string): Rational {
  const s = raw.trim().replace(/\u2212/g, '-');
  const match = /^([+-]?)(?:(\d+)(?:\.(\d*))?|\.(\d+))(?:[eE]([+-]?\d+))?$/.exec(s);
  if (!match) throw new Error(`Invalid number "${s}": enter a finite decimal or fraction.`);
  const integer = match[2] ?? '0';
  const fraction = match[3] ?? match[4] ?? '';
  if (integer.length + fraction.length > MAX_DECIMAL_DIGITS) {
    throw new Error(`Numbers may contain at most ${MAX_DECIMAL_DIGITS} digits.`);
  }
  const exponent = match[5] === undefined ? 0 : Number(match[5]);
  if (!Number.isSafeInteger(exponent) || Math.abs(exponent) > MAX_DECIMAL_EXPONENT) {
    throw new Error(`Decimal exponents must be between -${MAX_DECIMAL_EXPONENT} and ${MAX_DECIMAL_EXPONENT}.`);
  }
  let numerator = BigInt(integer + fraction);
  if (match[1] === '-') numerator = -numerator;
  const scale = fraction.length - exponent;
  return scale >= 0
    ? rational(numerator, 10n ** BigInt(scale))
    : rational(numerator * 10n ** BigInt(-scale));
}

const MIXED_FRACTION_RE = /^([+-]?)(\d+)\s+(\d+)\s*\/\s*(\d+)$/;
const SIMPLE_FRACTION_RE = /^([^/]+)\/([^/]+)$/;

/**
 * Parse a signed decimal, scientific notation, simple fraction (`1/3`, `-5/6`),
 * or mixed fraction (`2 1/4`, `-1 3/4`) into a canonical Rational.
 */
export function parseRational(text: string): Rational {
  const s = text.trim().replace(/\u2212/g, '-');
  if (!s) throw new Error(`Invalid number "${s}": enter a finite decimal or fraction.`);

  const mixed = MIXED_FRACTION_RE.exec(s);
  if (mixed) {
    const [, sign, wholeStr, numStr, denStr] = mixed;
    if (wholeStr.length > MAX_DECIMAL_DIGITS || numStr.length > MAX_DECIMAL_DIGITS || denStr.length > MAX_DECIMAL_DIGITS) {
      throw new Error(`Numbers may contain at most ${MAX_DECIMAL_DIGITS} digits.`);
    }
    const den = BigInt(denStr);
    if (den === 0n) throw new Error('A rational denominator cannot be zero.');
    const magnitude = BigInt(wholeStr) * den + BigInt(numStr);
    return rational(sign === '-' ? -magnitude : magnitude, den);
  }

  const slash = SIMPLE_FRACTION_RE.exec(s);
  if (slash) {
    const left = parseDecimalPart(slash[1]);
    const right = parseDecimalPart(slash[2]);
    if (right.numerator === 0n) throw new Error('A rational denominator cannot be zero.');
    return div(left, right);
  }

  return parseDecimalPart(s);
}

export function add(a: Rational, b: Rational): Rational {
  return rational(a.numerator * b.denominator + b.numerator * a.denominator, a.denominator * b.denominator);
}
export function sub(a: Rational, b: Rational): Rational {
  return rational(a.numerator * b.denominator - b.numerator * a.denominator, a.denominator * b.denominator);
}
export function mul(a: Rational, b: Rational): Rational {
  return rational(a.numerator * b.numerator, a.denominator * b.denominator);
}
export function div(a: Rational, b: Rational): Rational {
  if (b.numerator === 0n) throw new Error('Division by zero is undefined.');
  return rational(a.numerator * b.denominator, a.denominator * b.numerator);
}
export function absRational(a: Rational): Rational {
  return a.numerator < 0n ? { numerator: -a.numerator, denominator: a.denominator } : a;
}
export function compare(a: Rational, b: Rational): -1 | 0 | 1 {
  const difference = a.numerator * b.denominator - b.numerator * a.denominator;
  return difference < 0n ? -1 : difference > 0n ? 1 : 0;
}

/** Exact LaTeX, e.g. -\\frac{1}{2}; an integer is emitted without a fraction. */
export function formatLatex(value: Rational): string {
  if (value.denominator === 1n) return value.numerator.toString();
  const sign = value.numerator < 0n ? '-' : '';
  const magnitude = value.numerator < 0n ? -value.numerator : value.numerator;
  return `${sign}\\frac{${magnitude}}{${value.denominator}}`;
}

/** Clean textbook linear transformation equation: y = x + 3, y = 2x - 5, y = -x, y = 4. */
export function formatLinearTransformLatex(a: Rational, b: Rational): string {
  const ca = rational(a.numerator, a.denominator);
  const cb = rational(b.numerator, b.denominator);
  if (ca.numerator === 0n) return `y=${formatLatex(cb)}`;

  let axPart: string;
  if (ca.numerator === 1n && ca.denominator === 1n) axPart = 'x';
  else if (ca.numerator === -1n && ca.denominator === 1n) axPart = '-x';
  else axPart = `${formatLatex(ca)}x`;

  if (cb.numerator === 0n) return `y=${axPart}`;
  if (cb.numerator > 0n) return `y=${axPart}+${formatLatex(cb)}`;
  return `y=${axPart}-${formatLatex(absRational(cb))}`;
}

/** Approximation for plotting and display; very large/small values may overflow/underflow. */
export function toNumber(value: Rational): number {
  if (value.numerator === 0n) return 0;
  const numerator = Number(value.numerator);
  const denominator = Number(value.denominator);
  if (Number.isFinite(numerator) && Number.isFinite(denominator)) return numerator / denominator;
  const negative = value.numerator < 0n;
  const n = (negative ? -value.numerator : value.numerator).toString();
  const d = value.denominator.toString();
  // Normalize before converting, avoiding Infinity / Infinity for big integers.
  const head = (digits: string) => Number(digits.slice(0, 16)) / 10 ** (Math.min(16, digits.length) - 1);
  const mantissa = head(n) / head(d);
  return (negative ? -1 : 1) * Number(`${mantissa}e${n.length - d.length}`);
}

/** Format a floating-point approximation cleanly (4 sig figs / 3 d.p. for textbook display). */
export function formatDecimalApprox(value: number): string {
  if (!Number.isFinite(value)) return String(value);
  if (Object.is(value, -0) || value === 0) return '0';
  const mag = Math.abs(value);
  if (mag >= 1e6 || mag < 1e-4) return Number(value.toPrecision(4)).toExponential(3).replace(/\.?0+e/, 'e');
  if (mag >= 1000) return Number(value.toFixed(2)).toString();
  if (mag >= 1) return Number(value.toFixed(3)).toString();
  return Number(value.toPrecision(4)).toString();
}

/** Whether a rational is an exact integer (no decimal approximation needed). */
export function isIntegerRational(value: Rational): boolean {
  return value.denominator === 1n;
}

function integerSqrt(n: bigint): bigint {
  if (n < 0n) throw new Error('A square root of a negative number is not real.');
  if (n < 2n) return n;
  let x = 1n << BigInt(Math.ceil(n.toString(2).length / 2));
  let next = (x + n / x) / 2n;
  while (next < x) { x = next; next = (x + n / x) / 2n; }
  return x;
}

/** Decompose n = outside^2 * inside with square-free inside (up to trial divisor bound). */
function extractSquareFactor(n: bigint): { outside: bigint; inside: bigint } {
  if (n === 0n) return { outside: 0n, inside: 0n };
  if (n === 1n) return { outside: 1n, inside: 1n };
  const exactRoot = integerSqrt(n);
  if (exactRoot * exactRoot === n) return { outside: exactRoot, inside: 1n };

  let outside = 1n;
  let inside = 1n;
  let rem = n;

  const strip = (p: bigint) => {
    if (rem % p !== 0n) return;
    let exp = 0;
    while (rem % p === 0n) { rem /= p; exp++; }
    if (exp >= 2) outside *= p ** BigInt(exp >> 1);
    if (exp & 1) inside *= p;
  };

  strip(2n);
  strip(3n);
  strip(5n);

  if (rem > 1n) {
    const r = integerSqrt(rem);
    if (r * r === rem) { outside *= r; rem = 1n; }
  }

  let d = 7n;
  let step = 4n;
  while (rem > 1n && d <= MAX_RADICAL_TRIAL_DIVISOR && d * d <= rem) {
    if (rem % d === 0n) {
      strip(d);
      if (rem > 1n) {
        const r = integerSqrt(rem);
        if (r * r === rem) { outside *= r; rem = 1n; break; }
      }
    }
    d += step;
    step = step === 4n ? 2n : 4n;
  }

  inside *= rem;
  return { outside, inside };
}

/**
 * Exact simplified & denominator-rationalized square-root LaTeX.
 * Examples:
 * - sqrt(8/9) -> \frac{2\sqrt{2}}{3}
 * - sqrt(1/2) -> \frac{\sqrt{2}}{2}
 * - sqrt(12)  -> 2\sqrt{3}
 * - sqrt(4/9) -> \frac{2}{3}
 */
export function sqrtLatex(value: Rational): string {
  const v = rational(value.numerator, value.denominator);
  if (v.numerator < 0n) throw new Error('A square root of a negative number is not real.');
  if (v.numerator === 0n) return '0';
  const top = extractSquareFactor(v.numerator);
  const bottom = extractSquareFactor(v.denominator);
  const radicand = top.inside * bottom.inside;
  let num = top.outside;
  let den = bottom.outside * bottom.inside;
  const factor = gcd(num, den);
  num /= factor;
  den /= factor;
  if (radicand === 1n) return formatLatex(rational(num, den));
  const radical = num === 1n ? `\\sqrt{${radicand}}` : `${num}\\sqrt{${radicand}}`;
  return den === 1n ? radical : `\\frac{${radical}}{${den}}`;
}

/** Whether sqrt(value) is an exact integer (e.g. sqrt(4) = 2, sqrt(0) = 0). */
export function isSqrtExactInteger(value: Rational): boolean {
  const v = rational(value.numerator, value.denominator);
  if (v.denominator !== 1n || v.numerator < 0n) return false;
  const r = integerSqrt(v.numerator);
  return r * r === v.numerator;
}

/** Numeric approximation of sqrt(value). */
export function sqrtApprox(value: Rational): number {
  const n = toNumber(value);
  return n < 0 ? NaN : Math.sqrt(n);
}

/** Tokenize raw ungrouped input supporting commas, full-width commas, tabs, semicolons, newlines, and mixed fractions. */
const RAW_MIXED_RE = /^[+-]?\d+\s+\d+\s*\/\s*\d+$/;
const RAW_FRAC_RE = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?\s*\/\s*[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/;

export function tokenizeRaw(text: string): string[] {
  const normalized = text.replace(/\u2212/g, '-');
  const chunks = normalized.split(/[\n\r\t,;，；]+/).map(s => s.trim()).filter(Boolean);
  const tokens: string[] = [];
  for (const chunk of chunks) {
    if (RAW_MIXED_RE.test(chunk) || RAW_FRAC_RE.test(chunk)) {
      tokens.push(chunk);
    } else {
      tokens.push(...chunk.split(/\s+/).filter(Boolean));
    }
  }
  return tokens;
}

function parseFrequency(text: string, rowNumber: number): number {
  const s = text.trim();
  if (!/^\+?\d+$/.test(s)) {
    throw new Error(`Row ${rowNumber}: frequency must be a non-negative integer.`);
  }
  const normalized = s.replace(/^\+?0*/, '') || '0';
  if (normalized.length > String(MAX_TOTAL_FREQUENCY).length || Number(normalized) > MAX_TOTAL_FREQUENCY) {
    throw new Error(`Row ${rowNumber}: frequency cannot exceed ${MAX_TOTAL_FREQUENCY}.`);
  }
  return Number(normalized);
}

function parseCell(text: string, rowNumber: number, label: string): Rational {
  try { return parseRational(text); }
  catch (error) {
    const reason = error instanceof Error ? error.message : 'Invalid number.';
    throw new Error(`Row ${rowNumber}, ${label}: ${reason}`);
  }
}

function checkTotalSize(n: number): void {
  if (n === 0) throw new Error('The dataset must contain at least one observation.');
  if (n > MAX_TOTAL_FREQUENCY) throw new Error(`The dataset cannot contain more than ${MAX_TOTAL_FREQUENCY} observations.`);
}

function discreteDataset(kind: 'raw' | 'frequency', inputRows: FrequencyRow[]): DiscreteDataset {
  const counts = new Map<string, FrequencyRow>();
  let n = 0;
  for (const row of inputRows) {
    n += row.frequency;
    if (n > MAX_TOTAL_FREQUENCY) checkTotalSize(n);
    const key = `${row.value.numerator}/${row.value.denominator}`;
    const old = counts.get(key);
    counts.set(key, { value: row.value, frequency: (old?.frequency ?? 0) + row.frequency });
  }
  checkTotalSize(n);
  const rows = [...counts.values()].sort((a, b) => compare(a.value, b.value));
  const sorted: Rational[] = [];
  if (n <= MAX_EXPANDED_SIZE) {
    for (const row of rows) for (let i = 0; i < row.frequency; i++) sorted.push(row.value);
  }
  return { kind, model: 'exact', n, sorted, rows, intervals: [] };
}

function intervalDataset(inputRows: IntervalRow[]): IntervalDataset {
  const rows = [...inputRows].sort((a, b) => compare(a.lower, b.lower));
  let n = 0;
  const sorted: Rational[] = [];
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    if (compare(row.lower, row.upper) >= 0) throw new Error('Each interval must have a lower bound smaller than its upper bound.');
    if (i > 0 && compare(rows[i - 1].upper, row.lower) > 0) throw new Error('Intervals must not overlap.');
    n += row.frequency;
    if (n > MAX_TOTAL_FREQUENCY) checkTotalSize(n);
  }
  checkTotalSize(n);
  if (n <= MAX_EXPANDED_SIZE) {
    for (const row of rows) for (let j = 0; j < row.frequency; j++) sorted.push(row.midpoint);
  }
  return { kind: 'interval', model: 'midpoint', n, sorted, rows, intervals: rows };
}

const NUMBER_TOKEN_SRC = '[+-]?(?:\\d+(?:\\.\\d*)?|\\.\\d+)(?:[eE][+-]?\\d+)?(?:\\s*\\/\\s*[+-]?\\d+)?';
const HYPHEN_RANGE_RE = new RegExp(`^(${NUMBER_TOKEN_SRC})\\s*-\\s*(${NUMBER_TOKEN_SRC})$`);

/** Parse a class interval range token such as `10-19`, `10–19`, `10~19`, `-20--10`, `[10, 20)`. */
export function parseIntervalBounds(raw: string): { lower: Rational; upper: Rational; lowerInclusive: boolean; upperInclusive: boolean } | null {
  let s = raw.trim().replace(/\u2212/g, '-').replace(/～/g, '~');
  let lowerInclusive = true;
  let upperInclusive = false;

  if (/^[\[(]/.test(s) && /[\])]$/.test(s)) {
    lowerInclusive = s.startsWith('[');
    upperInclusive = s.endsWith(']');
    s = s.slice(1, -1).trim();
  }

  // En-dash, em-dash, or tilde separators take unambiguous priority.
  const specialSep = /[–—~]/.exec(s);
  if (specialSep) {
    const left = s.slice(0, specialSep.index).trim();
    const right = s.slice(specialSep.index + 1).trim();
    if (!left || !right) return null;
    try {
      const lower = parseRational(left);
      const upper = parseRational(right);
      return { lower, upper, lowerInclusive, upperInclusive };
    } catch {
      return null;
    }
  }

  // Standard hyphen separator (handles negative bounds like -20--10 or -10-5).
  const hyphen = HYPHEN_RANGE_RE.exec(s);
  if (hyphen) {
    try {
      const lower = parseRational(hyphen[1]);
      const upper = parseRational(hyphen[2]);
      return { lower, upper, lowerInclusive, upperInclusive };
    } catch {
      return null;
    }
  }

  return null;
}

function splitFrequencyRecord(record: string): string[] {
  if (record.includes('\t')) return record.split(/\t+/);
  if (/[,，]/.test(record)) return record.split(/[,，]/);
  if (/[:：]/.test(record)) return record.split(/[:：]/);
  return [record];
}

function splitIntervalRecord(record: string): string[] {
  if (record.includes('\t')) return record.split(/\t+/);
  if (/[,，]/.test(record)) return record.split(/[,，]/);
  if (/[:：]/.test(record)) return record.split(/[:：]/);
  return [record];
}

/**
 * Parse raw values or newline/semicolon-separated frequency/interval records.
 * Supports:
 * - Raw: `1, 2; -3`, `1，2，3`, `1/3, 2/3, 1`, Excel tabs
 * - Frequency: `8, 2`, `8，2`, `8\t2`, `8:2`, `1/2:4`
 * - Interval: `0,10,2`, `0\t10\t2`, `10-19, 5`, `10–19\t5`, `10~19: 5`
 */
export function parseDataset(kind: DatasetKind, text: string): Dataset {
  if (typeof text !== 'string' || !text.trim()) throw new Error('Enter a non-empty dataset.');
  if (kind === 'raw') {
    const tokens = tokenizeRaw(text);
    if (tokens.length === 0) throw new Error('Enter at least one value.');
    if (tokens.length > MAX_DATASET_SIZE) throw new Error(`Enter at most ${MAX_DATASET_SIZE} observations.`);
    return discreteDataset('raw', tokens.map((token, i) => ({ value: parseCell(token, i + 1, 'value'), frequency: 1 })));
  }
  if (kind !== 'frequency' && kind !== 'interval') throw new Error('Unknown dataset kind.');
  const records = text.split(/[\n\r;；]+/).map(s => s.trim()).filter(Boolean);
  if (records.length === 0) throw new Error('Enter at least one row.');
  if (records.length > MAX_DATASET_SIZE) throw new Error(`Enter at most ${MAX_DATASET_SIZE} rows.`);

  if (kind === 'frequency') {
    const rows = records.map((record, i): FrequencyRow => {
      const fields = splitFrequencyRecord(record);
      if (fields.length !== 2) throw new Error(`Row ${i + 1}: expected value,frequency.`);
      return { value: parseCell(fields[0], i + 1, 'value'), frequency: parseFrequency(fields[1], i + 1) };
    });
    return discreteDataset(kind, rows);
  }

  const rows = records.map((record, i): IntervalRow => {
    const fields = splitIntervalRecord(record);
    if (fields.length === 3) {
      const lower = parseCell(fields[0], i + 1, 'lower bound');
      const upper = parseCell(fields[1], i + 1, 'upper bound');
      if (compare(lower, upper) >= 0) throw new Error(`Row ${i + 1}: lower bound must be smaller than upper bound.`);
      return {
        lower,
        upper,
        lowerInclusive: true,
        upperInclusive: false,
        midpoint: div(add(lower, upper), rational(2)),
        frequency: parseFrequency(fields[2], i + 1),
      };
    }
    if (fields.length === 2) {
      const bounds = parseIntervalBounds(fields[0]);
      if (!bounds) throw new Error(`Row ${i + 1}: expected lower,upper,frequency.`);
      if (compare(bounds.lower, bounds.upper) >= 0) {
        throw new Error(`Row ${i + 1}: lower bound must be smaller than upper bound.`);
      }
      return {
        lower: bounds.lower,
        upper: bounds.upper,
        lowerInclusive: bounds.lowerInclusive,
        upperInclusive: bounds.upperInclusive,
        midpoint: div(add(bounds.lower, bounds.upper), rational(2)),
        frequency: parseFrequency(fields[1], i + 1),
      };
    }
    // Space-separated shorthand like "10-19 5"
    const spaceMatch = /^(\S+)\s+(\+?\d+)$/.exec(record.trim());
    if (spaceMatch) {
      const bounds = parseIntervalBounds(spaceMatch[1]);
      if (bounds) {
        if (compare(bounds.lower, bounds.upper) >= 0) {
          throw new Error(`Row ${i + 1}: lower bound must be smaller than upper bound.`);
        }
        return {
          lower: bounds.lower,
          upper: bounds.upper,
          lowerInclusive: bounds.lowerInclusive,
          upperInclusive: bounds.upperInclusive,
          midpoint: div(add(bounds.lower, bounds.upper), rational(2)),
          frequency: parseFrequency(spaceMatch[2], i + 1),
        };
      }
    }
    throw new Error(`Row ${i + 1}: expected lower,upper,frequency.`);
  });
  return intervalDataset(rows);
}

/** O(k) 1-based order-statistic lookup directly from sorted frequency rows (no array expansion). */
export function valueAtOrderStatistic(dataset: DiscreteDataset, position: number): Rational {
  if (!Number.isSafeInteger(position) || position < 1 || position > dataset.n) {
    throw new Error(`Order statistic position ${position} is out of range 1..${dataset.n}.`);
  }
  let cumulative = 0;
  for (const row of dataset.rows) {
    if (row.frequency === 0) continue;
    cumulative += row.frequency;
    if (position <= cumulative) return row.value;
  }
  throw new Error(`Order statistic position ${position} could not be located.`);
}

/** Positions, 1-based, of the middle value(s) within zero-based [start,end). */
function medianPositions(start: number, end: number): number[] {
  const length = end - start;
  if (length === 0) return [];
  const middle = start + Math.floor(length / 2);
  return length % 2 ? [middle + 1] : [middle, middle + 1];
}

function valueAtPositionsFromRows(dataset: DiscreteDataset, positions: number[]): Rational | null {
  if (positions.length === 0) return null;
  if (positions.length === 1) return valueAtOrderStatistic(dataset, positions[0]);
  return div(
    add(valueAtOrderStatistic(dataset, positions[0]), valueAtOrderStatistic(dataset, positions[1])),
    rational(2),
  );
}

function groupedQuantile(dataset: IntervalDataset, numerator: number, denominator: number): Rational {
  const target = rational(BigInt(dataset.n) * BigInt(numerator), BigInt(denominator));
  let preceding = 0;
  for (let i = 0; i < dataset.intervals.length; i++) {
    const row = dataset.intervals[i];
    const endComparison = compare(target, rational(preceding + row.frequency));
    if (row.frequency > 0 && endComparison <= 0) {
      if (endComparison === 0) {
        // Skip zero-frequency rows: the plateau spans the entire distance
        // between the upper and lower bounds of consecutive nonempty classes.
        const next = dataset.intervals.slice(i + 1).find(interval => interval.frequency > 0);
        if (next && compare(row.upper, next.lower) < 0) {
          return div(add(row.upper, next.lower), rational(2));
        }
      }
      const fractionWithin = div(sub(target, rational(preceding)), rational(row.frequency));
      return add(row.lower, mul(fractionWithin, sub(row.upper, row.lower)));
    }
    preceding += row.frequency;
  }
  throw new Error('Cannot interpolate a quantile in an empty grouped dataset.');
}

/**
 * Exact O(k) summary including both Population (σ², σ) and Sample (s², s) spread.
 * `inclusive` controls the odd-n median-of-halves rule; it has no effect on even n
 * or on grouped interpolation.
 */
export function summary(dataset: Dataset, inclusive = false): Summary {
  checkTotalSize(dataset.n);
  const n = dataset.n;
  const nRat = rational(n);
  let total = rational(0);
  let squares = rational(0);

  for (const row of dataset.rows) {
    if (row.frequency === 0) continue;
    const val = 'value' in row ? row.value : row.midpoint;
    const f = rational(row.frequency);
    total = add(total, mul(f, val));
    squares = add(squares, mul(f, mul(val, val)));
  }

  const mean = div(total, nRat);
  const meanApprox = toNumber(mean);
  const variance = sub(div(squares, nRat), mul(mean, mean));
  const varianceApprox = toNumber(variance);
  const sdLatex = sqrtLatex(variance);
  const sdApprox = sqrtApprox(variance);

  const sampleVariance = n > 1 ? div(mul(variance, nRat), rational(n - 1)) : null;
  const sampleVarianceApprox = sampleVariance ? toNumber(sampleVariance) : null;
  const sampleSdLatex = sampleVariance ? sqrtLatex(sampleVariance) : null;
  const sampleSdApprox = sampleVariance ? sqrtApprox(sampleVariance) : null;

  if (dataset.kind === 'interval') {
    const maxFrequency = Math.max(...dataset.intervals.map(row => row.frequency));
    const median = groupedQuantile(dataset, 1, 2);
    const q1 = groupedQuantile(dataset, 1, 4);
    const q3 = groupedQuantile(dataset, 3, 4);
    return {
      mean, meanApprox,
      variance, varianceApprox, sdLatex, sdApprox,
      sampleVariance, sampleVarianceApprox, sampleSdLatex, sampleSdApprox,
      median, q1, q3,
      min: null, max: null, range: null, iqr: sub(q3, q1),
      modes: [],
      modalIntervals: dataset.intervals.filter(row => row.frequency === maxFrequency),
      positions: { median: [], q1: [], q3: [] },
    };
  }

  const middle = Math.floor(n / 2);
  const medianPos = medianPositions(0, n);
  const lowerEnd = middle + (inclusive && n % 2 === 1 ? 1 : 0);
  const upperStart = middle + (!inclusive && n % 2 === 1 ? 1 : 0);
  const q1Pos = medianPositions(0, lowerEnd);
  const q3Pos = medianPositions(upperStart, n);

  const median = valueAtPositionsFromRows(dataset, medianPos)!;
  const q1 = valueAtPositionsFromRows(dataset, q1Pos);
  const q3 = valueAtPositionsFromRows(dataset, q3Pos);

  const observedRows = dataset.rows.filter(row => row.frequency > 0);
  const maxFrequency = Math.max(...observedRows.map(row => row.frequency));
  const modeRows = observedRows.filter(row => row.frequency === maxFrequency);
  const modes = observedRows.length > 1 && modeRows.length === observedRows.length
    ? []
    : modeRows.map(row => row.value);

  const min = observedRows[0].value;
  const max = observedRows[observedRows.length - 1].value;

  return {
    mean, meanApprox,
    variance, varianceApprox, sdLatex, sdApprox,
    sampleVariance, sampleVarianceApprox, sampleSdLatex, sampleSdApprox,
    median, q1, q3,
    min, max, range: sub(max, min),
    iqr: q1 && q3 ? sub(q3, q1) : null,
    modes, modalIntervals: [],
    positions: { median: medianPos, q1: q1Pos, q3: q3Pos },
  };
}

/**
 * Transform all values with y = a*x + b, reordering when a < 0. For a=0,
 * the result is an exact single-valued frequency dataset, even for groups.
 */
export function transformDataset(dataset: Dataset, a: Rational, b: Rational): Dataset {
  if (a.numerator === 0n) return discreteDataset('frequency', [{ value: b, frequency: dataset.n }]);
  const transform = (x: Rational) => add(mul(a, x), b);
  if (dataset.kind !== 'interval') {
    return discreteDataset(dataset.kind, dataset.rows.map(row => ({ value: transform(row.value), frequency: row.frequency })));
  }
  const negative = a.numerator < 0n;
  const rows = dataset.intervals.map((row): IntervalRow => ({
    lower: transform(negative ? row.upper : row.lower),
    upper: transform(negative ? row.lower : row.upper),
    lowerInclusive: negative ? row.upperInclusive : row.lowerInclusive,
    upperInclusive: negative ? row.lowerInclusive : row.upperInclusive,
    midpoint: transform(row.midpoint),
    frequency: row.frequency,
  }));
  return intervalDataset(rows);
}

/** Exact substitution z-score expression; returns null if population SD is 0. */
export function zScoreLatex(x: Rational, mean: Rational, variance: Rational): string | null {
  if (variance.numerator === 0n) return null;
  if (variance.numerator < 0n) throw new Error('Variance cannot be negative.');
  return `\\frac{\\left(${formatLatex(x)}\\right)-\\left(${formatLatex(mean)}\\right)}{${sqrtLatex(variance)}}`;
}

/** Exact simplified rationalized z-score and decimal approximation. */
export function zScoreExact(x: Rational, mean: Rational, variance: Rational): {
  substitutionLatex: string;
  simplifiedLatex: string;
  approx: number;
} | null {
  if (variance.numerator === 0n) return null;
  if (variance.numerator < 0n) throw new Error('Variance cannot be negative.');
  const diff = sub(x, mean);
  const substitutionLatex = `\\frac{${formatLatex(diff)}}{${sqrtLatex(variance)}}`;
  if (diff.numerator === 0n) {
    return { substitutionLatex, simplifiedLatex: '0', approx: 0 };
  }
  const squaredZ = div(mul(diff, diff), variance);
  const magLatex = sqrtLatex(squaredZ);
  const simplifiedLatex = diff.numerator < 0n ? `-${magLatex}` : magLatex;
  const approx = toNumber(diff) / sqrtApprox(variance);
  return { substitutionLatex, simplifiedLatex, approx };
}

/**
 * Exact Combined-Group Mean & Standard Deviation calculator (HKDSE 合併組平均數與標準差).
 * Uses Σx_k = n_k x̄_k and Σx_k² = n_k (σ_k² + x̄_k²).
 */
export function combineGroups(inputs: readonly GroupInput[]): CombinedGroupsResult {
  if (inputs.length === 0) throw new Error('Provide at least one group.');
  let totalN = 0;
  let totalSumX = rational(0);
  let totalSumX2 = rational(0);

  const groups: GroupContribution[] = inputs.map((group, idx) => {
    if (!Number.isSafeInteger(group.n) || group.n <= 0) {
      throw new Error(`Group ${idx + 1}: count n must be a positive integer.`);
    }
    if (group.sd.numerator < 0n) {
      throw new Error(`Group ${idx + 1}: standard deviation cannot be negative.`);
    }
    const nRat = rational(group.n);
    const variance = mul(group.sd, group.sd);
    const meanSq = mul(group.mean, group.mean);
    const sumX = mul(nRat, group.mean);
    const sumX2 = mul(nRat, add(variance, meanSq));
    totalN += group.n;
    totalSumX = add(totalSumX, sumX);
    totalSumX2 = add(totalSumX2, sumX2);
    return {
      label: group.label || String.fromCharCode(65 + idx),
      n: group.n,
      mean: group.mean,
      sd: group.sd,
      variance,
      sumX,
      sumX2,
    };
  });

  if (totalN > MAX_TOTAL_FREQUENCY) {
    throw new Error(`Total observations cannot exceed ${MAX_TOTAL_FREQUENCY}.`);
  }

  const totalNRat = rational(totalN);
  const mean = div(totalSumX, totalNRat);
  const meanApprox = toNumber(mean);
  const variance = sub(div(totalSumX2, totalNRat), mul(mean, mean));
  const varianceApprox = toNumber(variance);
  const sdLatex = sqrtLatex(variance);
  const sdApprox = sqrtApprox(variance);

  // Within-group and between-group variance decomposition for pedagogical clarity.
  let withinSum = rational(0);
  let betweenSum = rational(0);
  for (const g of groups) {
    const nRat = rational(g.n);
    withinSum = add(withinSum, mul(nRat, g.variance));
    const diff = sub(g.mean, mean);
    betweenSum = add(betweenSum, mul(nRat, mul(diff, diff)));
  }
  const withinVariance = div(withinSum, totalNRat);
  const betweenVariance = div(betweenSum, totalNRat);

  const sampleVariance = totalN > 1 ? div(mul(variance, totalNRat), rational(totalN - 1)) : null;
  const sampleVarianceApprox = sampleVariance ? toNumber(sampleVariance) : null;
  const sampleSdLatex = sampleVariance ? sqrtLatex(sampleVariance) : null;
  const sampleSdApprox = sampleVariance ? sqrtApprox(sampleVariance) : null;

  return {
    groups,
    totalN,
    totalSumX,
    totalSumX2,
    mean,
    meanApprox,
    withinVariance,
    betweenVariance,
    variance,
    varianceApprox,
    sdLatex,
    sdApprox,
    sampleVariance,
    sampleVarianceApprox,
    sampleSdLatex,
    sampleSdApprox,
  };
}

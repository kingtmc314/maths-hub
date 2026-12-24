import {
  add, compare, div, MAX_DATASET_SIZE, mul, parseRational, rational, sqrtLatex, sub,
  type Rational,
} from './math';

export interface InputRow { value: string; frequency: string }
export interface ParsedProblem {
  rows: { value: Rational; frequency: number | null }[];
  unknownIndex: number;
  symbol: string;
  target: Rational;
  knownTotal: number;
}
export interface TrialRow {
  value: Rational;
  frequency: number;
  cumulative: number;
  start: number | null;
  end: number | null;
  selected: boolean;
}
export interface Trial {
  frequency: number;
  n: number;
  median: Rational;
  positions: number[];
  middleValues: Rational[];
  mean: Rational;
  variance: Rational;
  sdLatex: string;
  satisfies: boolean;
  rows: TrialRow[];
}
export interface SearchResult {
  valid: Trial[];
  min: Trial | null;
  max: Trial | null;
  maxSd: Trial[];
  complete: boolean;
  unbounded: boolean;
}

// Limit raw cell lengths before regexes, trimming or numeric conversion; the
// rational parser applies its own stricter digit and exponent limits as well.
const MAX_CELL_LENGTH = 512;
const MAX_ROWS = 50;
const ZERO = rational(0);
const TWO = rational(2);

type ErrorCode = 'ROWS' | 'VALUE' | 'FREQUENCY' | 'UNKNOWN' | 'TARGET' | 'SIZE' | 'LIMIT';
function fail(code: ErrorCode): never { throw new Error(code); }

function cell(text: unknown, code: ErrorCode): string {
  if (typeof text !== 'string') return fail(code);
  if (text.length > MAX_CELL_LENGTH) return fail('SIZE');
  return text.trim();
}

function valueCell(text: unknown, code: 'VALUE' | 'TARGET'): Rational {
  const input = cell(text, code);
  try { return parseRational(input); }
  catch { return fail(code); }
}

function isSymbol(text: string): boolean {
  return /^[A-Za-z]$/.test(text) || (/^\p{Script=Greek}$/u.test(text) && /^\p{Ll}$/u.test(text));
}

/** Parse, stably sort by exact value, and retain the unknown row among duplicates. */
export function parseProblem(rows: InputRow[], targetText: string): ParsedProblem {
  if (!Array.isArray(rows) || rows.length === 0) return fail('ROWS');
  if (rows.length > MAX_ROWS) return fail('ROWS');
  const target = valueCell(targetText, 'TARGET');
  let knownTotal = 0;
  let symbol = '';
  let unknownCount = 0;
  const parsed = Array.from(rows, (row, index) => {
    if (!row || typeof row !== 'object') return fail('ROWS');
    const value = valueCell(row.value, 'VALUE');
    const input = cell(row.frequency, 'FREQUENCY');
    if (isSymbol(input)) {
      unknownCount++;
      symbol = input;
      return { value, frequency: null, index };
    }
    if (!/^\+?\d+$/.test(input)) return fail('FREQUENCY');
    // Strip zeroes before conversion, so huge integer strings never lose precision.
    const digits = input.replace(/^\+?0*/, '') || '0';
    if (digits.length > 4 || (digits.length === 4 && digits > '1000')) return fail('SIZE');
    const frequency = Number(digits);
    knownTotal += frequency;
    if (knownTotal > MAX_DATASET_SIZE) return fail('SIZE');
    return { value, frequency, index };
  });
  if (unknownCount !== 1) return fail('UNKNOWN');
  parsed.sort((a, b) => compare(a.value, b.value) || a.index - b.index);
  const unknownIndex = parsed.findIndex(row => row.frequency === null);
  return {
    rows: parsed.map(({ value, frequency }) => ({ value, frequency })),
    unknownIndex, symbol, target, knownTotal,
  };
}

interface Prepared {
  knownCumulative: number[];
  knownSum: Rational;
  knownSquares: Rational;
  unknownValue: Rational;
  unknownSquare: Rational;
}

function prepare(problem: ParsedProblem): Prepared {
  let count = 0;
  let knownSum = ZERO;
  let knownSquares = ZERO;
  const knownCumulative = problem.rows.map(row => {
    const frequency = row.frequency ?? 0;
    count += frequency;
    if (frequency) {
      const weight = rational(frequency);
      knownSum = add(knownSum, mul(row.value, weight));
      knownSquares = add(knownSquares, mul(mul(row.value, row.value), weight));
    }
    return count;
  });
  const unknownValue = problem.rows[problem.unknownIndex].value;
  return { knownCumulative, knownSum, knownSquares, unknownValue, unknownSquare: mul(unknownValue, unknownValue) };
}

/** Find a 1-based order statistic without expanding the observations. */
function valueAt(problem: ParsedProblem, prepared: Prepared, frequency: number, position: number): Rational {
  let low = 0;
  let high = problem.rows.length - 1;
  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    const cumulative = prepared.knownCumulative[middle] + (middle >= problem.unknownIndex ? frequency : 0);
    if (cumulative >= position) high = middle;
    else low = middle + 1;
  }
  return problem.rows[low].value;
}

interface Middle {
  positions: number[];
  middleValues: Rational[];
  median: Rational;
}
function middleOf(problem: ParsedProblem, prepared: Prepared, frequency: number, n: number): Middle {
  const half = Math.floor(n / 2);
  const positions = n % 2 ? [half + 1] : [half, half + 1];
  const middleValues = positions.map(position => valueAt(problem, prepared, frequency, position));
  const median = middleValues.length === 1 ? middleValues[0] : div(add(middleValues[0], middleValues[1]), TWO);
  return { positions, middleValues, median };
}

function makeTrial(problem: ParsedProblem, prepared: Prepared, frequency: number, middle: Middle): Trial {
  const n = problem.knownTotal + frequency;
  const weight = rational(frequency);
  const mean = div(add(prepared.knownSum, mul(prepared.unknownValue, weight)), rational(n));
  const variance = sub(div(add(prepared.knownSquares, mul(prepared.unknownSquare, weight)), rational(n)), mul(mean, mean));
  let cumulative = 0;
  const rows = problem.rows.map((row, i): TrialRow => {
    const count = i === problem.unknownIndex ? frequency : row.frequency!;
    const start = count === 0 ? null : cumulative + 1;
    cumulative += count;
    const end = count === 0 ? null : cumulative;
    const selected = start !== null && end !== null && middle.positions.some(position => position >= start && position <= end);
    return { value: row.value, frequency: count, cumulative, start, end, selected };
  });
  return {
    frequency, n, ...middle, mean, variance, sdLatex: sqrtLatex(variance),
    satisfies: compare(middle.median, problem.target) === 0, rows,
  };
}

/** Evaluate one frequency; an empty dataset has no median and returns null. */
export function evaluateTrial(problem: ParsedProblem, frequency: number): Trial | null {
  if (!Number.isSafeInteger(frequency) || frequency < 0) return fail('FREQUENCY');
  if (frequency > MAX_DATASET_SIZE - problem.knownTotal) return fail('SIZE');
  const n = problem.knownTotal + frequency;
  if (n === 0) return null;
  const prepared = prepare(problem);
  return makeTrial(problem, prepared, frequency, middleOf(problem, prepared, frequency, n));
}

/**
 * Search [0,max]. All returned trials and extrema are within that range.
 * If complete is false, max/maxSd must not be presented as global maxima.
 * The unbounded flag refers to the mathematical problem, beyond the UI's size cap.
 */
export function searchTrials(problem: ParsedProblem, max: number): SearchResult {
  if (!Number.isSafeInteger(max) || max < 0 || max > MAX_DATASET_SIZE - problem.knownTotal) return fail('LIMIT');
  const prepared = prepare(problem);
  const unbounded = compare(prepared.unknownValue, problem.target) === 0;
  const complete = !unbounded && max >= problem.knownTotal + 1;
  const valid: Trial[] = [];
  let maxSd: Trial[] = [];
  for (let frequency = 0; frequency <= max; frequency++) {
    const n = problem.knownTotal + frequency;
    if (n === 0) continue;
    const middle = middleOf(problem, prepared, frequency, n);
    if (compare(middle.median, problem.target) !== 0) continue;
    const trial = makeTrial(problem, prepared, frequency, middle);
    valid.push(trial);
    if (maxSd.length === 0 || compare(trial.variance, maxSd[0].variance) > 0) maxSd = [trial];
    else if (compare(trial.variance, maxSd[0].variance) === 0) maxSd.push(trial);
  }
  return { valid, min: valid[0] ?? null, max: valid[valid.length - 1] ?? null, maxSd, complete, unbounded };
}

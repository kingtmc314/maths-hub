/**
 * Run without dependencies on Node 22.6+:
 *   node --experimental-strip-types --test src/math.test.ts
 */
// @ts-ignore Node's type stripper needs the .ts extension; the app need not enable TS-extension imports.
import {
  add, combineGroups, compare, div, formatDecimalApprox, formatLatex,
  formatLinearTransformLatex, MAX_DATASET_SIZE, MAX_TOTAL_FREQUENCY, mul,
  parseDataset, parseRational, rational, sqrtLatex, sub, summary, toNumber,
  transformDataset, valueAtOrderStatistic, zScoreExact, zScoreLatex,
} from './math.ts';

function equal(actual: unknown, expected: unknown, label = 'values differ'): void {
  const render = (value: unknown) => JSON.stringify(value, (_key, v) => typeof v === 'bigint' ? `${v}n` : v);
  if (render(actual) !== render(expected)) throw new Error(`${label}: expected ${render(expected)}, got ${render(actual)}`);
}
function truth(value: unknown, label: string): void {
  if (!value) throw new Error(label);
}
function throws(run: () => unknown, pattern: RegExp): void {
  try { run(); } catch (error) {
    truth(error instanceof Error && pattern.test(error.message), `Error did not match ${pattern}: ${String(error)}`);
    return;
  }
  throw new Error(`Expected an error matching ${pattern}`);
}
function nodeTest(name: string, run: () => void): void {
  try { run(); console.log(`ok - ${name}`); }
  catch (error) { console.error(`not ok - ${name}`); throw error; }
}
const environment = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env;
const optionalRunner = 'vitest';
const test: (name: string, run: () => void) => void = environment?.VITEST
  ? (await import(/* @vite-ignore */ optionalRunner)).test
  : nodeTest;
const r = rational;
const latex = formatLatex;

test('decimals and fractions are exact, canonical rationals', () => {
  equal(parseRational('-0.125'), r(-1, 8));
  equal(parseRational('+1.50'), r(3, 2));
  equal(parseRational('.5'), r(1, 2));
  equal(parseRational('1.'), r(1));
  equal(parseRational('-.03e+2'), r(-3));
  equal(parseRational('1e-3'), r(1, 1000));
  equal(parseRational('1/3'), r(1, 3));
  equal(parseRational('-5/6'), r(-5, 6));
  equal(parseRational('-3/4'), r(-3, 4));
  equal(parseRational('2 1/4'), r(9, 4));
  equal(parseRational('-1 3/4'), r(-7, 4));
  equal(parseRational('1/2'), r(1, 2));
  equal(parseRational('−5/6'), r(-5, 6));
  equal(r(0, -9), r(0));
  equal(r(2, -4), r(-1, 2));
  throws(() => parseRational('Infinity'), /finite decimal/);
  throws(() => parseRational('1/0'), /denominator/);
  throws(() => parseRational('1e100000'), /exponents/);
  throws(() => r(1, 0), /denominator/);
});

test('rational operations, radical simplification, rationalization, and approximations', () => {
  equal(add(r(1, 3), r(1, 6)), r(1, 2));
  equal(sub(r(1, 3), r(1, 2)), r(-1, 6));
  equal(mul(r(-2, 3), r(3, 4)), r(-1, 2));
  equal(div(r(1, 3), r(-2, 5)), r(-5, 6));
  equal(compare(r(-1, 2), r(-1, 3)), -1);
  throws(() => div(r(1), r(0)), /zero/);
  equal(latex(r(-3, 4)), '-\\frac{3}{4}');
  // Exact radical simplification and denominator rationalization
  equal(sqrtLatex(r(0)), '0');
  equal(sqrtLatex(r(9, 16)), '\\frac{3}{4}');
  equal(sqrtLatex(r(4, 9)), '\\frac{2}{3}');
  equal(sqrtLatex(r(8, 9)), '\\frac{2\\sqrt{2}}{3}');
  equal(sqrtLatex(r(1, 2)), '\\frac{\\sqrt{2}}{2}');
  equal(sqrtLatex(r(12)), '2\\sqrt{3}');
  equal(sqrtLatex(r(2, 3)), '\\frac{\\sqrt{6}}{3}');
  equal(sqrtLatex(r(4634, 2025)), '\\frac{\\sqrt{4634}}{45}');
  throws(() => sqrtLatex(r(-1)), /negative/);
  equal(formatDecimalApprox(Math.sqrt(8 / 9)), '0.9428');
  equal(formatDecimalApprox(Math.sqrt(2)), '1.414');
  equal(toNumber(parseRational('6.8')), 6.8);
  equal(toNumber(parseRational('-6.8')), -6.8);
  equal(toNumber(parseRational('1e-200')), 1e-200);
  equal(toNumber(r(10n ** 350n + 1n, 10n ** 350n)), 1);
  equal(toNumber(r(-(10n ** 350n + 1n), 5n * 10n ** 349n + 1n)), -2);
  equal(toNumber(r(10n ** 350n + 1n, 10n ** 200n)), 1e150);
  equal(toNumber(r(1n, 10n ** 350n + 1n)), 0);
  truth(toNumber(r(10n ** 350n + 1n)) === Infinity, 'Huge rational should overflow to Infinity');
});

test('clean linear transformation equation formatting', () => {
  equal(formatLinearTransformLatex(r(1), r(3)), 'y=x+3');
  equal(formatLinearTransformLatex(r(1), r(-3)), 'y=x-3');
  equal(formatLinearTransformLatex(r(1), r(0)), 'y=x');
  equal(formatLinearTransformLatex(r(-1), r(0)), 'y=-x');
  equal(formatLinearTransformLatex(r(-1), r(5)), 'y=-x+5');
  equal(formatLinearTransformLatex(r(2), r(-5)), 'y=2x-5');
  equal(formatLinearTransformLatex(r(1, 2), r(-3, 4)), 'y=\\frac{1}{2}x-\\frac{3}{4}');
  equal(formatLinearTransformLatex(r(0), r(4)), 'y=4');
});

test('even sample with negative values, population variance and sample variance', () => {
  const data = parseDataset('raw', '3, -3; 1 \n-1');
  equal(data.sorted.map(latex), ['-3', '-1', '1', '3']);
  const s = summary(data, false);
  equal([s.mean, s.variance, s.median, s.q1, s.q3, s.range, s.iqr].map(v => v && latex(v)), ['0', '5', '0', '-2', '2', '6', '4']);
  equal(s.sdLatex, '\\sqrt{5}');
  // Sample variance s^2 = 20 / 3, sample SD s = 2*sqrt(15)/3
  equal(s.sampleVariance, r(20, 3));
  equal(s.sampleSdLatex, '\\frac{2\\sqrt{15}}{3}');
  equal(s.positions, { median: [2, 3], q1: [1, 2], q3: [3, 4] });
  equal(s.modes, []);
  equal(summary(data, true).q1, s.q1);
});

test('odd sample quartile conventions, positions, and singleton sample SD', () => {
  const data = parseDataset('raw', '7 6 5 4 3 2 1');
  const exclusive = summary(data, false);
  const inclusive = summary(data, true);
  equal([exclusive.median, exclusive.q1, exclusive.q3].map(v => v && latex(v)), ['4', '2', '6']);
  equal(exclusive.positions, { median: [4], q1: [2], q3: [6] });
  equal([inclusive.q1, inclusive.q3].map(v => v && latex(v)), ['\\frac{5}{2}', '\\frac{11}{2}']);
  equal(inclusive.positions, { median: [4], q1: [2, 3], q3: [5, 6] });
  // Population variance = 28/7 = 4 (SD = 2); Sample variance = 28/6 = 14/3 (SD = sqrt(42)/3)
  equal(exclusive.variance, r(4));
  equal(exclusive.sdLatex, '2');
  equal(exclusive.sampleVariance, r(14, 3));
  equal(exclusive.sampleSdLatex, '\\frac{\\sqrt{42}}{3}');

  const one = parseDataset('raw', '9');
  equal([summary(one).q1, summary(one).q3], [null, null]);
  equal(summary(one).sampleVariance, null);
  equal(summary(one).sampleSdLatex, null);
  equal(summary(one).positions, { median: [1], q1: [], q3: [] });
  equal([summary(one, true).q1, summary(one, true).q3], [r(9), r(9)]);
  equal(summary(one).modes, [r(9)]);
});

test('O(k) frequency table with N = 100,000 computes exact stats instantaneously', () => {
  const t0 = Date.now();
  const data = parseDataset('frequency', '10, 25000\n20, 50000\n30, 25000');
  equal(data.n, 100000);
  equal(data.sorted.length, 0); // Must NOT expand 100,000-element flat array
  if (data.kind === 'interval') throw new Error('Expected frequency data');
  equal(valueAtOrderStatistic(data, 1), r(10));
  equal(valueAtOrderStatistic(data, 25000), r(10));
  equal(valueAtOrderStatistic(data, 25001), r(20));
  equal(valueAtOrderStatistic(data, 75000), r(20));
  equal(valueAtOrderStatistic(data, 75001), r(30));

  const s = summary(data);
  equal(s.mean, r(20));
  equal(s.median, r(20));
  equal(s.q1, r(30, 2)); // average of #25000 (10) and #25001 (20) = 15
  equal(s.q3, r(50, 2)); // average of #75000 (20) and #75001 (30) = 25
  equal(s.iqr, r(10));
  equal(s.range, r(20));
  equal(s.modes, [r(20)]);
  // Variance = (25000*100 + 50000*0 + 25000*100)/100000 = 50 -> SD = 5*sqrt(2)
  equal(s.variance, r(50));
  equal(s.sdLatex, '5\\sqrt{2}');
  equal(s.sampleVariance, r(5_000_000, 99_999));
  truth(Date.now() - t0 < 500, 'N = 100,000 summary must complete instantaneously');
});

test('enhanced parser accepts Excel tabs, full-width commas, colons, fractions, and class intervals', () => {
  // Raw with full-width commas, tabs, and fractions
  const raw = parseDataset('raw', '1/3，2/3\t1，2 1/4');
  equal(raw.n, 4);
  equal(raw.sorted.map(latex), ['\\frac{1}{3}', '\\frac{2}{3}', '1', '\\frac{9}{4}']);

  // Frequency with tabs, colons, full-width commas
  const freq = parseDataset('frequency', '5: 2\n6\t3\n7，5');
  equal(freq.n, 10);
  equal(summary(freq).mean, r(63, 10));
  equal(summary(freq).modes, [r(7)]);

  // Intervals with 10-19, 20–29, 30~39 and mixed separators
  const grouped = parseDataset('interval', '10-19, 4\n20–29\t6\n30~39: 10');
  equal(grouped.n, 20);
  if (grouped.kind !== 'interval') throw new Error('Expected interval data');
  equal(grouped.intervals.map(row => latex(row.midpoint)), ['\\frac{29}{2}', '\\frac{49}{2}', '\\frac{69}{2}']);
  const gs = summary(grouped);
  // Mean = (4*14.5 + 6*24.5 + 10*34.5)/20 = (58 + 147 + 345)/20 = 550/20 = 55/2 = 27.5
  equal(gs.mean, r(55, 2));
});

test('frequency rows combine, sort, and handle ties and zero counts', () => {
  const data = parseDataset('frequency', ' 3, 2\n -1, 3; 3.0, 1\n0, 0;2,1');
  equal(data.n, 7);
  if (data.kind === 'interval') throw new Error('Expected frequency data');
  equal(data.rows.map(row => [latex(row.value), row.frequency]), [['-1', 3], ['0', 0], ['2', 1], ['3', 3]]);
  equal(summary(data).modes.map(latex), ['-1', '3']);
  equal(summary(parseDataset('frequency', '1,2;2,2')).modes, []);
  equal(summary(parseDataset('frequency', '1,0;2,4')).modes, [r(2)]);
});

test('grouped interpolation uses pn and midpoint moments, never exact extrema', () => {
  const data = parseDataset('interval', '20,30,2\n0,10,2\n10,20,6');
  equal(data.model, 'midpoint');
  equal(data.sorted.map(latex), ['5', '5', '15', '15', '15', '15', '15', '15', '25', '25']);
  const s = summary(data);
  equal([s.mean, s.variance, s.median, s.q1, s.q3, s.iqr].map(v => v && latex(v)), ['15', '40', '15', '\\frac{65}{6}', '\\frac{115}{6}', '\\frac{25}{3}']);
  equal(s.sdLatex, '2\\sqrt{10}');
  equal([s.min, s.max, s.range], [null, null, null]);
  equal(s.positions, { median: [], q1: [], q3: [] });
  equal(s.modalIntervals.map(row => latex(row.lower)), ['10']);
  equal(summary(data, true), s);
  equal(latex(summary(parseDataset('interval', '0,10,0;10,20,4')).q1!), '\\frac{25}{2}');
  equal(summary(parseDataset('interval', '0,1,3;1,100,4')).modalIntervals.map(row => latex(row.lower)), ['1']);
});

test('grouped quantiles use the midpoint of the full empty gap under reversal', () => {
  const unequal = parseDataset('interval', '0,10,1;20,30,3');
  const unequalSummary = summary(unequal);
  const unequalReversed = summary(transformDataset(unequal, r(-1), r(0)));
  equal(unequalSummary.q1, r(15));
  equal(unequalReversed.q3, r(-15));
  equal(unequalReversed.q1, mul(r(-1), unequalSummary.q3!));
  equal(unequalReversed.iqr, unequalSummary.iqr);

  const even = parseDataset('interval', '0,10,2;20,30,2');
  const evenSummary = summary(even);
  const evenReversed = summary(transformDataset(even, r(-1), r(0)));
  equal(evenSummary.median, r(15));
  equal(evenReversed.median, r(-15));
  equal(evenSummary.iqr, r(20));
  equal(evenReversed.iqr, evenSummary.iqr);
  const scaled = summary(transformDataset(even, r(-2), r(7)));
  equal(scaled.median, r(-23));
  equal(scaled.q1, add(mul(r(-2), evenSummary.q3!), r(7)));
  equal(scaled.q3, add(mul(r(-2), evenSummary.q1!), r(7)));
  equal(scaled.iqr, r(40));

  const zeroRows = parseDataset('interval', '0,10,1;10,12,0;14,18,0;20,30,3');
  equal(summary(zeroRows).q1, r(15));
  equal(summary(transformDataset(zeroRows, r(-1), r(0))).q3, r(-15));
  const touching = parseDataset('interval', '0,10,1;10,20,3');
  equal(summary(touching).q1, r(10));
  equal(summary(transformDataset(touching, r(-1), r(0))).q3, r(-10));
});

test('negative and zero transformations reorder data correctly', () => {
  const raw = parseDataset('raw', '1 2 3 4 5');
  const reversed = transformDataset(raw, r(-2), r(1));
  equal(reversed.sorted.map(latex), ['-9', '-7', '-5', '-3', '-1']);
  equal([summary(reversed).mean, summary(reversed).q1, summary(reversed).q3].map(v => v && latex(v)), ['-5', '-8', '-2']);
  const grouped = parseDataset('interval', '0,10,2;10,20,6;20,30,2');
  const transformed = transformDataset(grouped, r(-2), r(1));
  if (transformed.kind !== 'interval') throw new Error('Expected interval data');
  equal(transformed.model, 'midpoint');
  equal(transformed.intervals.map(row => [latex(row.lower), latex(row.upper), row.lowerInclusive, row.upperInclusive, row.frequency]), [
    ['-59', '-39', false, true, 2], ['-39', '-19', false, true, 6], ['-19', '1', false, true, 2],
  ]);
  const s = summary(transformed);
  equal([s.mean, s.variance, s.q1, s.q3].map(v => v && latex(v)), ['-29', '160', '-\\frac{112}{3}', '-\\frac{62}{3}']);
  equal(s.range, null);
  const twice = transformDataset(transformed, r(-1), r(0));
  if (twice.kind !== 'interval') throw new Error('Expected interval data');
  truth(twice.intervals.every(row => row.lowerInclusive && !row.upperInclusive), 'A second reversal should restore endpoint inclusivity');
  const constant = transformDataset(grouped, r(0), r(-7, 2));
  equal(constant.kind, 'frequency');
  equal(constant.model, 'exact');
  equal(constant.n, 10);
  equal(summary(constant).variance, r(0));
  equal(summary(constant).range, r(0));
});

test('combined-group mean and standard deviation matches exact HKDSE formula', () => {
  // HKDSE classic: Group A (n=20, xbar=65, sigma=6), Group B (n=30, xbar=75, sigma=8)
  const two = combineGroups([
    { label: 'A', n: 20, mean: r(65), sd: r(6) },
    { label: 'B', n: 30, mean: r(75), sd: r(8) },
  ]);
  equal(two.totalN, 50);
  equal(two.mean, r(71));
  equal(two.totalSumX, r(3550));
  equal(two.totalSumX2, r(255890));
  equal(two.variance, r(384, 5)); // 76.8
  equal(two.withinVariance, r(264, 5)); // 52.8
  equal(two.betweenVariance, r(24)); // 24
  equal(add(two.withinVariance, two.betweenVariance), two.variance);
  equal(two.sdLatex, '\\frac{8\\sqrt{30}}{5}');

  // Cross-check against pooling two explicit raw datasets
  const g1 = parseDataset('raw', '2, 4, 6');
  const g2 = parseDataset('raw', '8, 10, 12, 14');
  const pooled = parseDataset('raw', '2, 4, 6, 8, 10, 12, 14');
  const s1 = summary(g1), s2 = summary(g2), sp = summary(pooled);
  // g1 variance = 8/3, g2 variance = 5 -> verify combineGroups with rational SDs matches exact pooled stats when SDs are rational
  const exactPool = combineGroups([
    { n: 2, mean: r(3), sd: r(1) },   // {2, 4} -> n=2, mean=3, sd=1
    { n: 2, mean: r(9), sd: r(2) },   // {7, 11} -> n=2, mean=9, sd=2
  ]);
  const explicit = summary(parseDataset('raw', '2, 4, 7, 11'));
  equal(exactPool.mean, explicit.mean);
  equal(exactPool.variance, explicit.variance);
  equal(exactPool.sdLatex, explicit.sdLatex);
  equal(exactPool.sampleVariance, explicit.sampleVariance);
  truth(s1.mean.numerator > 0n && s2.mean.numerator > 0n && sp.mean.numerator > 0n, 'sanity check');
});

test('z score uses exact simplified rationalized radical and is undefined for zero variance', () => {
  equal(zScoreLatex(r(1, 2), r(-1, 3), r(2)), '\\frac{\\left(\\frac{1}{2}\\right)-\\left(-\\frac{1}{3}\\right)}{\\sqrt{2}}');
  const exact = zScoreExact(r(6), r(4), r(2));
  equal(exact?.simplifiedLatex, '\\sqrt{2}');
  equal(zScoreLatex(r(3), r(3), r(0)), null);
  throws(() => zScoreLatex(r(0), r(0), r(-1)), /negative/);
});

test('invalid and oversized input gives clear errors', () => {
  throws(() => parseDataset('raw', ''), /non-empty/);
  throws(() => parseDataset('raw', ', , ;'), /at least one value/);
  throws(() => parseDataset('raw', '1, 2, no'), /Row 3/);
  throws(() => parseDataset('frequency', '1;2'), /expected value,frequency/);
  throws(() => parseDataset('frequency', '1,-1'), /non-negative integer/);
  throws(() => parseDataset('frequency', '1,1.5'), /non-negative integer/);
  throws(() => parseDataset('frequency', '1,0;2,0'), /at least one observation/);
  throws(() => parseDataset('frequency', `1,${MAX_TOTAL_FREQUENCY};2,1`), /more than 10000000/);
  throws(() => parseDataset('raw', Array(MAX_DATASET_SIZE + 1).fill('1').join(',')), /at most 1000/);
  throws(() => parseDataset('interval', '0,10,1;9,20,1'), /overlap/);
  throws(() => parseDataset('interval', '10,0,1'), /lower bound/);
  throws(() => parseDataset('interval', '0,Infinity,1'), /finite decimal/);
  throws(() => parseDataset('interval', '0,1,1.2'), /non-negative integer/);
});

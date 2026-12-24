import { describe, expect, it } from 'vitest';
import { compare, parseDataset, rational, summary } from './math';
import { evaluateTrial, parseProblem, searchTrials, type InputRow } from './unknown-frequency';

const row = (value: string, frequency: string): InputRow => ({ value, frequency });
const example = () => parseProblem([
  row('5', '9'), row('6', '13'), row('7', '2'), row('8', 's'), row('9', '11'),
], '7');
const frequencies = (trials: { frequency: number }[]) => trials.map(trial => trial.frequency);

describe('unknown-frequency parser', () => {
  it('sorts exact decimals stably, retaining the unknown duplicate and symbol', () => {
    const p = parseProblem([row('1.000', '2'), row('-.5', 'θ'), row('1e0', '0'), row('-0.5', '3')], '0.125');
    expect(p.rows).toEqual([
      { value: rational(-1, 2), frequency: null }, { value: rational(-1, 2), frequency: 3 },
      { value: rational(1), frequency: 2 }, { value: rational(1), frequency: 0 },
    ]);
    expect([p.unknownIndex, p.symbol, p.knownTotal]).toEqual([0, 'θ', 5]);
    expect(p.target).toEqual(rational(1, 8));
    expect(parseProblem([row('3', 'A')], '3').symbol).toBe('A');
    expect(parseProblem([row('3', 'α')], '3').symbol).toBe('α');
    expect(parseProblem([row('3', 'ϑ')], '3').symbol).toBe('ϑ');
    expect(parseProblem([row('3', 's'), row('2', '+0001')], '3').knownTotal).toBe(1);
  });

  it('accepts 50 columns and rejects 51 with ROWS, independently of total', () => {
    const fifty = Array.from({ length: 50 }, (_, i) => row(String(i), i === 12 ? 's' : '0'));
    expect(parseProblem(fifty, '2').rows).toHaveLength(50);
    expect(() => parseProblem([...fifty, row('50', '0')], '2')).toThrowError('ROWS');
  });

  it('rejects invalid cells, absent/multiple variables and oversized inputs by code', () => {
    const cases: [() => unknown, string][] = [
      [() => parseProblem([], '1'), 'ROWS'],
      [() => parseProblem(Array(2), '1'), 'ROWS'],
      [() => parseProblem([row('', 's')], '1'), 'VALUE'],
      [() => parseProblem([row('1/0', 's')], '1'), 'VALUE'],
      [() => parseProblem([row('1e201', 's')], '1'), 'VALUE'],
      [() => parseProblem([row('1', 's')], ''), 'TARGET'],
      [() => parseProblem([row('1', 's')], '1/0'), 'TARGET'],
      [() => parseProblem([row('1', '1')], '1'), 'UNKNOWN'],
      [() => parseProblem([row('1', 's'), row('2', 't')], '1'), 'UNKNOWN'],
      [() => parseProblem([row('1', ''), row('2', 's')], '1'), 'FREQUENCY'],
      [() => parseProblem([row('1', '-1'), row('2', 's')], '1'), 'FREQUENCY'],
      [() => parseProblem([row('1', '1.0'), row('2', 's')], '1'), 'FREQUENCY'],
      [() => parseProblem([row('1', '1e2'), row('2', 's')], '1'), 'FREQUENCY'],
      [() => parseProblem([row('1', 'Γ'), row('2', 's')], '1'), 'FREQUENCY'],
      [() => parseProblem([row('1', 'ab')], '1'), 'FREQUENCY'],
      [() => parseProblem([row('1', '1001'), row('2', 's')], '1'), 'SIZE'],
      [() => parseProblem([row('1', '1000'), row('2', '1'), row('3', 's')], '1'), 'SIZE'],
      [() => parseProblem([row('1', '0'.repeat(10000)), row('2', 's')], '1'), 'SIZE'],
      [() => parseProblem([row('9'.repeat(10000), 's')], '1'), 'SIZE'],
      [() => parseProblem([row('1', 's')], '0'.repeat(10000)), 'SIZE'],
      [() => parseProblem([{ value: 1, frequency: 's' } as unknown as InputRow], '1'), 'VALUE'],
      [() => parseProblem([{ value: '1', frequency: 1 } as unknown as InputRow], '1'), 'FREQUENCY'],
    ];
    for (const [fn, code] of cases) expect(fn).toThrowError(new RegExp(`^${code}$`));
  });
});

describe('exact evaluation and search', () => {
  it('solves the given example, including the exact greatest population SD', () => {
    const p = example();
    expect(p.knownTotal).toBe(35);
    const result = searchTrials(p, 36);
    expect(frequencies(result.valid)).toEqual([10, 11, 12]);
    expect([result.min?.frequency, result.max?.frequency]).toEqual([10, 12]);
    expect(frequencies(result.maxSd)).toEqual([10]);
    expect(result.maxSd[0].variance).toEqual(rational(4634, 2025));
    expect(result.maxSd[0].sdLatex).toBe('\\frac{\\sqrt{4634}}{45}');
    expect([result.complete, result.unbounded]).toEqual([true, false]);
    expect(evaluateTrial(p, 9)?.satisfies).toBe(false);
    expect(evaluateTrial(p, 10)?.satisfies).toBe(true);
  });

  it('handles different middle values, odd/even transitions, and exact means', () => {
    const p = parseProblem([row('3', 's'), row('1', '1'), row('7', '1')], '2');
    const even = evaluateTrial(p, 2)!;
    expect(even.n).toBe(4);
    expect(even.positions).toEqual([2, 3]);
    expect(even.middleValues).toEqual([rational(3), rational(3)]);
    expect([even.median, even.mean, even.variance]).toEqual([rational(3), rational(7, 2), rational(19, 4)]);
    const crossover = evaluateTrial(p, 0)!;
    expect(crossover.middleValues).toEqual([rational(1), rational(7)]);
    expect(crossover.median).toEqual(rational(4));
    expect(evaluateTrial(p, 1)?.median).toEqual(rational(3));
    const split = parseProblem([row('10', 's'), row('1', '1'), row('3', '1')], '2');
    expect(searchTrials(split, 3).valid.map(t => t.frequency)).toEqual([0]);
    expect(evaluateTrial(split, 0)?.middleValues).toEqual([rational(1), rational(3)]);
    expect(evaluateTrial(split, 0)?.satisfies).toBe(true);
  });

  it('keeps duplicate and zero rows separate, with correct selected position ranges', () => {
    const p = parseProblem([row('2', '1'), row('2', 's'), row('2', '1'), row('0', '0'), row('4', '0')], '2');
    const trial = evaluateTrial(p, 2)!;
    expect(trial.rows.map(r => [r.frequency, r.cumulative, r.start, r.end, r.selected])).toEqual([
      [0, 0, null, null, false], [1, 1, 1, 1, false], [2, 3, 2, 3, true],
      [1, 4, 4, 4, false], [0, 4, null, null, false],
    ]);
    expect(trial.positions).toEqual([2, 3]);
    const cross = evaluateTrial(p, 0)!;
    expect(cross.rows.filter(r => r.selected).map(r => [r.start, r.end])).toEqual([[1, 1], [2, 2]]);
  });

  it('returns null for empty trials, including an empty range result', () => {
    const p = parseProblem([row('3', 's'), row('8', '0')], '4');
    expect(evaluateTrial(p, 0)).toBeNull();
    expect(searchTrials(p, 0)).toEqual({ valid: [], min: null, max: null, maxSd: [], complete: false, unbounded: false });
    expect(searchTrials(p, 1)).toEqual({ valid: [], min: null, max: null, maxSd: [], complete: true, unbounded: false });
    expect(evaluateTrial(p, 1)?.n).toBe(1);
  });

  it('reports range-only results until the exact completeness threshold', () => {
    const p = parseProblem([row('0', '1'), row('1', 's')], '0');
    const before = searchTrials(p, 1);
    expect([before.complete, before.unbounded]).toEqual([false, false]);
    expect(frequencies(before.valid)).toEqual([0]);
    const after = searchTrials(p, 2);
    expect([after.complete, after.unbounded]).toEqual([true, false]);
    expect(frequencies(after.valid)).toEqual([0]);
    expect(searchTrials(example(), 11).max?.frequency).toBe(11);
    expect(searchTrials(example(), 11).complete).toBe(false);
  });

  it('flags an infinite tail even when none is within the search range', () => {
    const p = parseProblem([row('1', '5'), row('9', 't')], '9');
    const small = searchTrials(p, 2);
    expect([small.unbounded, small.complete]).toEqual([true, false]);
    expect(small.valid).toEqual([]);
    const wider = searchTrials(p, 9);
    expect(frequencies(wider.valid)).toEqual([6, 7, 8, 9]);
    expect([wider.unbounded, wider.complete]).toEqual([true, false]);
    // Extrema refer only to the requested finite range.
    expect(wider.max?.frequency).toBe(9);
  });

  it('preserves every exact maximum-SD tie', () => {
    const p = parseProblem([row('2', '1'), row('2.0', 's')], '2');
    const result = searchTrials(p, 5);
    expect(frequencies(result.maxSd)).toEqual([0, 1, 2, 3, 4, 5]);
    expect(result.maxSd.map(t => t.variance)).toEqual(Array(6).fill(rational(0)));
    const nonzero = parseProblem([
      row('-4', '2'), row('-3', '1'), row('2', '3'), row('3', '1'), row('4', 's'),
    ], '2');
    const tied = searchTrials(nonzero, 8);
    expect(frequencies(tied.valid)).toEqual([0, 1, 2, 3, 4]);
    expect(frequencies(tied.maxSd)).toEqual([2, 3]);
    expect(tied.maxSd.map(t => t.variance)).toEqual([rational(10), rational(10)]);
  });

  it('does not confuse extremely close exact values or underflowing variances', () => {
    const near = parseProblem([row('1', 's'), row('1.00000000000000000000000000000000000001', '1')], '1.00000000000000000000000000000000000001');
    expect(searchTrials(near, 2).unbounded).toBe(false);
    expect(searchTrials(near, 2).complete).toBe(true);
    expect(frequencies(searchTrials(near, 2).valid)).toEqual([0]);
    const tiny = parseProblem([row('0', 's'), row('1e-200', '1')], '0');
    const result = searchTrials(tiny, 3);
    expect(frequencies(result.maxSd)).toEqual([2]);
    expect(result.maxSd[0].variance.numerator).toBeGreaterThan(0n);
  });

  it('rejects invalid trial frequencies and search limits without coercion', () => {
    const p = example();
    for (const n of [-1, 1.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
      expect(() => evaluateTrial(p, n)).toThrowError(/^FREQUENCY$/);
      expect(() => searchTrials(p, n)).toThrowError(/^LIMIT$/);
    }
    expect(() => evaluateTrial(p, 966)).toThrowError(/^SIZE$/);
    expect(() => searchTrials(p, 966)).toThrowError(/^LIMIT$/);
    expect(() => searchTrials(p, '2' as unknown as number)).toThrowError(/^LIMIT$/);
    expect(() => evaluateTrial(p, '2' as unknown as number)).toThrowError(/^FREQUENCY$/);
    expect(evaluateTrial(p, 965)?.n).toBe(1000);
    const full = parseProblem([row('1', '1000'), row('2', 's')], '1');
    expect(searchTrials(full, 0).valid[0].n).toBe(1000);
    expect(() => searchTrials(full, 1)).toThrowError(/^LIMIT$/);
  });

  it('matches the existing expanded-dataset implementation across deterministic randomized cases', () => {
    let seed = 0x71ac3d;
    const rand = (bound: number) => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed % bound; };
    for (let iteration = 0; iteration < 180; iteration++) {
      const length = 1 + rand(7);
      const unknown = rand(length);
      const input = Array.from({ length }, (_, i) => row(String((rand(21) - 10) / 2), i === unknown ? 's' : String(rand(5))));
      const problem = parseProblem(input, String((rand(21) - 10) / 2));
      const result = searchTrials(problem, 7);
      const valid: number[] = [];
      for (let s = 0; s <= 7; s++) {
        const trial = evaluateTrial(problem, s);
        if (problem.knownTotal + s === 0) { expect(trial).toBeNull(); continue; }
        expect(trial).not.toBeNull();
        const data = parseDataset('frequency', input.map((r, i) => `${r.value},${i === unknown ? s : r.frequency}`).join(';'));
        const expected = summary(data);
        expect(trial!.median).toEqual(expected.median);
        expect(trial!.mean).toEqual(expected.mean);
        expect(trial!.variance).toEqual(expected.variance);
        expect(trial!.sdLatex).toEqual(expected.sdLatex);
        expect(trial!.positions).toEqual(expected.positions.median);
        expect(trial!.middleValues).toEqual(expected.positions.median.map(position => data.sorted[position - 1]));
        expect(trial!.satisfies).toBe(compare(expected.median, problem.target) === 0);
        if (trial!.satisfies) valid.push(s);
      }
      expect(frequencies(result.valid)).toEqual(valid);
      if (valid.length > 0) {
        const maxima = result.valid.filter(a => result.valid.every(b => compare(a.variance, b.variance) >= 0));
        expect(frequencies(result.maxSd)).toEqual(frequencies(maxima));
      }
    }
  }, 20_000);

  it('searches the full 1,000-observation range with 50 columns', () => {
    const input = Array.from({ length: 50 }, (_, i) => row(i === 25 ? '0' : String(i + 1), i === 25 ? 's' : '0'));
    const p = parseProblem(input, '0');
    const result = searchTrials(p, 1000);
    expect(result.valid).toHaveLength(1000);
    expect(result.valid[999].n).toBe(1000);
    expect(result.maxSd).toHaveLength(1000);
    expect([result.unbounded, result.complete]).toEqual([true, false]);
  }, 10_000);
});

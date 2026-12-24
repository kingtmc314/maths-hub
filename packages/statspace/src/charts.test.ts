import { beforeEach, describe, expect, it, vi } from 'vitest';
import React, { type ReactElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import Charts, { type ChartsProps } from './Charts';
import { parseDataset, rational, toNumber, transformDataset } from './math';

// The project has no DOM test environment. Drive the chart's hooks explicitly
// so SSR can exercise each construction step and the controls without adding
// a test dependency. A real React key is also checked for dataset resets.
const hooks = vi.hoisted(() => ({
  active: 'frequency',
  step: 0,
  playing: false,
  effect: undefined as undefined | (() => void | (() => void)),
}));

vi.mock('react', async importOriginal => {
  const original = await importOriginal<typeof import('react')>();
  return {
    ...original,
    useState: (initial: unknown) => {
      if (initial === 'frequency') return [hooks.active, (value: string) => { hooks.active = value; }];
      if (initial === 0) return [hooks.step, (value: number) => { hooks.step = value; }];
      if (initial === false) return [hooks.playing, (value: boolean) => { hooks.playing = value; }];
      throw new Error(`Unexpected state initializer: ${String(initial)}`);
    },
    useEffect: (effect: () => void | (() => void)) => { hooks.effect = effect; },
    useId: () => ':charts-test:',
  };
});

type ElementProps = { children?: ReactNode; className?: string; onClick?: () => void };
function findElement(node: ReactNode, predicate: (element: ReactElement<ElementProps>) => boolean): ReactElement<ElementProps> | undefined {
  if (Array.isArray(node)) {
    for (const child of node) {
      const match = findElement(child, predicate);
      if (match) return match;
    }
  } else if (React.isValidElement<ElementProps>(node)) {
    if (predicate(node)) return node;
    return findElement(node.props.children, predicate);
  }
  return undefined;
}

const base: ChartsProps = {
  lang: 'en', kind: 'frequency', values: [1, 1], intervals: [],
  summary: { min: 1, q1: 1, median: 1, q3: 1, max: 1 },
};
function render(props: ChartsProps = base): string {
  return renderToStaticMarkup(React.createElement(Charts, props));
}
function tableRows(html: string): string[][] {
  const body = html.match(/<tbody>([\s\S]*?)<\/tbody>/)?.[1] ?? '';
  return [...body.matchAll(/<tr>([\s\S]*?)<\/tr>/g)].map(row =>
    [...row[1].matchAll(/<td>([\s\S]*?)<\/td>/g)].map(cell => cell[1]));
}
function yTicks(html: string): string[] {
  return [...html.matchAll(/class="sc-tick" x="68" y="[^"]*" text-anchor="end">([^<]+)<\/text>/g)].map(match => match[1]);
}
function frequencyElement(props: ChartsProps): ReactElement<ElementProps> {
  const element = findElement(Charts(props), item => typeof item.type === 'function' && item.type.name === 'FrequencyChart');
  if (!element) throw new Error('Frequency chart was not rendered');
  return element;
}
function walkthroughElement(props: ChartsProps): ReactElement<ElementProps> {
  const frequency = frequencyElement(props);
  const chart = (frequency.type as (props: unknown) => ReactNode)(frequency.props);
  const walk = findElement(chart, item => typeof item.type === 'function' && item.type.name === 'Walkthrough');
  if (!walk) throw new Error('Walkthrough was not rendered');
  return walk;
}
function control(tree: ReactNode, text: string): ReactElement<ElementProps> {
  const button = findElement(tree, element => element.type === 'button' && Array.isArray(element.props.children)
    && element.props.children.some(child => typeof child === 'string' && child.trim() === text));
  if (!button) throw new Error(`Control ${text} not found`);
  return button;
}

beforeEach(() => {
  hooks.active = 'frequency';
  hooks.step = 0;
  hooks.playing = false;
  hooks.effect = undefined;
  vi.useRealTimers();
});

describe('Charts frequency rows', () => {
  it('retains a zero-frequency category in the axis, table, and revealed bar', () => {
    const props: ChartsProps = { ...base, frequencyRows: [{ value: 1, frequency: 2 }, { value: 2, frequency: 0 }] };
    const initial = render(props);
    expect(tableRows(initial)).toEqual([['1', '2'], ['2', '0']]);
    expect(initial).toContain('View frequencies');
    expect(initial).toContain('Step 1 of 3');
    expect(initial).toContain('<strong>2</strong><span>observations</span>');
    expect(initial).toMatch(/class="sc-tick"[^>]*>2<\/text>/);
    expect(initial).not.toContain('class="sc-discrete-bar"');
    expect(yTicks(initial)).toEqual(yTicks(render(base)));

    hooks.step = 1;
    const first = render(props);
    expect(first).toContain('Value 1 occurs 2 times');
    expect(first).toContain('1: frequency 2');
    expect(first).not.toContain('2: frequency 0');
    hooks.step = 2;
    const complete = render(props);
    expect(complete).toContain('Value 2 occurs 0 times');
    expect(complete).toMatch(/class="sc-discrete-bar"[^>]*height="0"[^>]*><title>2: frequency 0<\/title><\/rect>/);
    expect(complete).toMatch(/class="sc-bar-value"[^>]*>0<\/text>/);
    expect(complete).toContain('class="sc-reveal"');
    expect(complete).not.toMatch(/NaN|Infinity/);
  });

  it('sorts a copy of unsorted negative, zero and positive categories, including extreme finite values', () => {
    const rows = [{ value: 1e308, frequency: 0 }, { value: 0, frequency: 1 }, { value: -1e308, frequency: 0 }, { value: -3, frequency: 1 }, { value: 5, frequency: 2 }];
    const props: ChartsProps = { ...base, values: [-3, 0, 5, 5], frequencyRows: rows };
    const html = render(props);
    expect(tableRows(html)).toEqual([['-1e+308', '0'], ['-3', '1'], ['0', '1'], ['5', '2'], ['1e+308', '0']]);
    expect(rows.map(row => row.value)).toEqual([1e308, 0, -1e308, -3, 5]);
    expect(html).not.toMatch(/NaN|Infinity/);
  });

  it('keeps the old observation-based behavior when rows are omitted or the data is raw', () => {
    const expected = [['-2', '2'], ['0', '1'], ['3', '2']];
    const values = [3, -2, 0, 3, -2];
    const missingRows = { ...base, values };
    expect(tableRows(render(missingRows))).toEqual(expected);
    const raw: ChartsProps = { ...missingRows, kind: 'raw' };
    const withIrrelevantRows = { ...raw, frequencyRows: [{ value: 999, frequency: 0 }] };
    expect(render(withIrrelevantRows)).toBe(render(raw));
    expect(tableRows(render(withIrrelevantRows))).toEqual(expected);
  });

  it('does not change grouped histograms or any other chart', () => {
    const ignoredRows = [{ value: 999, frequency: 0 }, { value: 1, frequency: 2 }];
    const interval: ChartsProps = { ...base, kind: 'interval', values: [], intervals: [{ lo: -3, hi: 0, f: 2 }, { lo: 0, hi: 2, f: 0 }] };
    expect(render({ ...interval, frequencyRows: ignoredRows })).toBe(render(interval));
    const props = { ...base, frequencyRows: [{ value: 1, frequency: 2 }, { value: 2, frequency: 0 }] };
    for (const tab of ['box', 'stem', 'cumulative']) {
      hooks.active = tab;
      expect(render(props)).toBe(render(base));
    }
    hooks.active = 'cumulative';
    expect(tableRows(render(props))).toEqual([['1', '2']]);
  });

  it('handles empty rows, zero-frequency-only rows and an empty dataset without invalid axes', () => {
    // The last two row sets are intentionally inconsistent with values, to
    // exercise the plotting fallback independently of parser validation.
    const noRows = render({ ...base, frequencyRows: [] });
    expect(tableRows(noRows)).toEqual([]);
    expect(noRows).toContain('Frequency distribution');
    expect(noRows).not.toMatch(/NaN|Infinity/);
    expect(yTicks(noRows)).toEqual(['0', '0.25', '0.5', '0.75', '1']);
    hooks.step = 2;
    const zeros = render({ ...base, frequencyRows: [{ value: 1, frequency: 0 }, { value: 2, frequency: 0 }] });
    expect(tableRows(zeros)).toEqual([['1', '0'], ['2', '0']]);
    expect(zeros.match(/height="0"/g)).toHaveLength(2);
    expect(zeros).not.toMatch(/NaN|Infinity/);
    expect(yTicks(zeros)).toEqual(yTicks(noRows));
    hooks.step = 0;
    const empty = render({ ...base, values: [], frequencyRows: [] });
    expect(empty).toContain('Your chart is waiting');
    expect(empty).not.toContain('<table');
  });

  it('reveals a large zero-inclusive table in bounded batches without dropping rows', () => {
    const frequencyRows = Array.from({ length: 1000 }, (_, index) => ({ value: 999 - index, frequency: index === 0 ? 1 : 0 }));
    const props = { ...base, values: [999], frequencyRows };
    expect(tableRows(render(props))).toHaveLength(1000);
    expect(render(props)).toContain('Step 1 of 13');
    hooks.step = 12;
    const complete = render(props);
    expect(complete.match(/class="sc-discrete-bar"/g)).toHaveLength(1000);
    expect(complete).toContain('0: frequency 0');
    expect(complete).toContain('999: frequency 1');
    expect(complete).not.toMatch(/NaN|Infinity/);
  });

  it('uses transformed rows when supplied, while cumulative remains observation-based', () => {
    const original = parseDataset('frequency', '1,2;2,0;-3,1');
    const transformed = transformDataset(original, rational(-2), rational(1));
    if (transformed.kind === 'interval') throw new Error('Expected frequency data');
    const props: ChartsProps = {
      ...base, kind: transformed.kind, values: transformed.sorted.map(toNumber),
      frequencyRows: transformed.rows.map(row => ({ value: toNumber(row.value), frequency: row.frequency })),
    };
    expect(tableRows(render(props))).toEqual([['-3', '0'], ['-1', '2'], ['7', '1']]);
    hooks.active = 'cumulative';
    expect(tableRows(render(props))).toEqual([['-1', '2'], ['7', '3']]);
    const collapsed = transformDataset(original, rational(0), rational(4));
    if (collapsed.kind === 'interval') throw new Error('Expected frequency data');
    hooks.active = 'frequency';
    expect(tableRows(render({ ...props, values: collapsed.sorted.map(toNumber), frequencyRows: collapsed.rows.map(row => ({ value: toNumber(row.value), frequency: row.frequency })) }))).toEqual([['4', '3']]);
  });

  it('keys frequency playback by full row content, including zero-only changes, without changing other chart keys', () => {
    const first = { ...base, frequencyRows: [{ value: 1, frequency: 2 }, { value: 2, frequency: 0 }] };
    const changed = { ...base, frequencyRows: [{ value: 1, frequency: 2 }, { value: 3, frequency: 0 }] };
    expect(frequencyElement(first).key).not.toBe(frequencyElement(changed).key);
    expect(frequencyElement(first).key).toBe(frequencyElement({ ...first, frequencyRows: first.frequencyRows.map(row => ({ ...row })) }).key);
    hooks.step = 2;
    expect(tableRows(render(first))).toEqual([['1', '2'], ['2', '0']]);
    expect(tableRows(render(changed))).toEqual([['1', '2'], ['3', '0']]);
    hooks.active = 'cumulative';
    const chartKey = (props: ChartsProps) => findElement(Charts(props), item => typeof item.type === 'function' && item.type.name === 'CumulativeChart')?.key;
    expect(chartKey(first)).toBe(chartKey(changed));
    hooks.active = 'frequency';
    expect(frequencyElement({ ...first, kind: 'raw' }).key).toBe(frequencyElement({ ...changed, kind: 'raw' }).key);
  });

  it('advances and resets construction controls and the automatic playback timer', () => {
    const props = { ...base, frequencyRows: [{ value: 1, frequency: 2 }, { value: 2, frequency: 0 }] };
    const walk = walkthroughElement(props);
    const draw = () => (walk.type as (props: unknown) => ReactNode)(walk.props);
    let tree = draw();
    control(tree, 'Next').props.onClick?.();
    expect(hooks.step).toBe(1);
    tree = draw();
    control(tree, 'Previous').props.onClick?.();
    expect(hooks.step).toBe(0);
    tree = draw();
    control(tree, 'Play').props.onClick?.();
    expect(hooks.playing).toBe(true);

    vi.useFakeTimers();
    vi.stubGlobal('window', { setTimeout, clearTimeout });
    try {
      draw();
      hooks.effect?.();
      vi.advanceTimersByTime(2499);
      expect(hooks.step).toBe(0);
      vi.advanceTimersByTime(1);
      expect(hooks.step).toBe(1);
      expect(hooks.playing).toBe(true);
      draw();
      hooks.effect?.();
      vi.advanceTimersByTime(2499);
      expect(hooks.step).toBe(1);
      vi.advanceTimersByTime(1);
      expect(hooks.step).toBe(2);
      expect(hooks.playing).toBe(false);
      tree = draw();
      control(tree, 'Reset').props.onClick?.();
      expect(hooks.step).toBe(0);
    } finally {
      vi.unstubAllGlobals();
      vi.useRealTimers();
    }
  });
});

import { describe, expect, it } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import katex from 'katex';
import DerivationPlayer, { generateDerivationSteps, type DerivationPlayerProps } from './DerivationPlayer';
import { formatLatex, parseDataset, summary, transformDataset, rational } from './math';
import type { DatasetKind } from './math';
import type { TopicId } from './topics';

function props(topic: TopicId, kind: DatasetKind, text: string, extra: Partial<DerivationPlayerProps> = {}): DerivationPlayerProps {
  const data = parseDataset(kind, text);
  const inclusive = extra.inclusive ?? false;
  return { lang: 'en', topic, data, s: summary(data, inclusive), inclusive, zInput: '3', operation: '+', constant: '3', offset: '0', ...extra };
}
function flat(p: DerivationPlayerProps) {
  return generateDerivationSteps(p).flatMap(s => [s.title, s.description, ...s.formulas]).join('\n');
}

function expectAccurateScan(steps: ReturnType<typeof generateDerivationSteps>, prefix: string, data: DerivationPlayerProps['data'], expectedEnd: number) {
  let nextRow = 1;
  const totals: number[] = [0];
  for (const row of data.rows) totals.push(totals[totals.length - 1] + row.frequency);
  for (const step of steps) {
    if (step.title.startsWith(prefix)) {
      const range = step.title.match(/(\d+)–(\d+)$/);
      expect(range, step.title).not.toBeNull();
      const start = Number(range![1]), end = Number(range![2]);
      expect(start).toBe(nextRow);
      expect(step.formulas).toHaveLength(end - start + 1);
      expect(step.formulas.length).toBeLessThanOrEqual(8);
      step.formulas.forEach((line, offset) => {
        const index = start - 1 + offset;
        const row = data.rows[index];
        const identity = 'value' in row
          ? `x_i=${formatLatex(row.value)},`
          : `\\text{class }${row.lowerInclusive ? '[' : '('}${formatLatex(row.lower)},\\,${formatLatex(row.upper)}${row.upperInclusive ? ']' : ')'}`;
        expect(line).toContain(identity);
        expect(line).toContain(`F=${totals[index]}+${row.frequency}=${totals[index + 1]}`);
      });
      nextRow = end + 1;
    } else if (step.title.startsWith('Omitted rows ')) {
      const range = step.title.match(/^Omitted rows (\d+)–(\d+)$/)!;
      const start = Number(range[1]), end = Number(range[2]);
      expect(start).toBe(nextRow);
      expect(step.description).toContain(`${end - start + 1} rows omitted`);
      expect(step.description).toContain('rows near the target positions remain visible');
      expect(step.formulas).toHaveLength(0);
      nextRow = end + 1;
    }
  }
  expect(nextRow - 1).toBe(expectedEnd);
}

describe('derivations', () => {
  it('uses unified HKDSE notation (n, f_i, F), simplified rationalized radicals, approximations, and both population & sample SD', () => {
    const p = props('sd', 'frequency', '1,2;3,1;100,0');
    const text = flat(p);
    expect(text).toContain('n=\\sum f_i=3');
    expect(text).toContain('f_i=2');
    expect(text).toContain('\\frac{5}{3}\\approx 1.667');
    expect(text).toContain('\\frac{8}{9}\\approx 0.8889');
    expect(text).toContain('\\frac{2\\sqrt{2}}{3}\\approx 0.9428');
    // Sample variance & sample SD shown alongside
    expect(text).toContain('s^2=');
    expect(text).toContain('\\frac{4}{3}\\approx 1.333');
    expect(text).toContain('\\frac{2\\sqrt{3}}{3}\\approx 1.155');
    expect(text).not.toContain('x_i=100');
    expect(flat({ ...p, topic: 'variance' })).toContain('\\sigma^2');
    expect(flat({ ...p, topic: 'mean' })).toContain('\\sum f_ix_i=5');
  });

  it('formats linear transformations cleanly without ugly (1)x+(3) or 1x+(-3) or (-1)x+(0)', () => {
    const plus3 = flat(props('centralTransform', 'raw', '1 2 3', { operation: '+', constant: '3', offset: '0' }));
    expect(plus3).toContain('y=x+3');
    expect(plus3).not.toContain('(1)x');
    expect(plus3).not.toContain('1x+');

    const minus3 = flat(props('centralTransform', 'raw', '1 2 3', { operation: '-', constant: '3', offset: '0' }));
    expect(minus3).toContain('y=x-3');
    expect(minus3).not.toContain('+(-3)');
    expect(minus3).not.toContain('1x');

    const negX = flat(props('spreadTransform', 'raw', '1 2 3', { operation: '×', constant: '-1', offset: '0' }));
    expect(negX).toContain('y=-x');
    expect(negX).not.toContain('(-1)x');
    expect(negX).not.toContain('+(0)');

    const twoXMinus5 = flat(props('spreadTransform', 'raw', '1 2 3', { operation: '×', constant: '2', offset: '-5' }));
    expect(twoXMinus5).toContain('y=2x-5');
    expect(twoXMinus5).not.toContain('+(-5)');
  });

  it('calculates every distinct tied mode and follows the equal-frequency convention', () => {
    const tied = flat(props('mode', 'frequency', '1,3;2,1;3,3;9,0'));
    expect(tied).toContain('f_{\\max}=3');
    expect(tied).toContain('x_{1}=1');
    expect(tied).toContain('x_{2}=3');
    expect(flat(props('mode', 'raw', '1 2 3'))).toContain('No mode');
    expect(flat(props('mode', 'raw', '7 7'))).toContain('x_{1}=7');
    const grouped = flat(props('mode', 'interval', '0,1,3;1,100,4'));
    expect(grouped).toContain('not frequency density');
    expect(grouped).toContain('[1,\\,100)');
  });

  it('distinguishes true unknown grouped range from exact discrete range', () => {
    expect(flat(props('range', 'interval', '0,10,2;10,20,3'))).toContain('Actual range is unavailable');
    expect(flat(props('range', 'raw', '-3 1 4'))).toContain('4-\\left(-3\\right)=7');
  });

  it('derives discrete quartiles under both odd-count conventions and handles an empty half', () => {
    const exclusive = flat(props('iqr', 'raw', '1 2 3 4 5'));
    const inclusive = flat(props('iqr', 'raw', '1 2 3 4 5', { inclusive: true }));
    expect(exclusive).toContain('Q_1=\\frac{1+2}{2}=\\frac{3}{2}\\approx 1.5');
    expect(inclusive).toContain('Q_1=2');
    expect(exclusive).toContain('\\mathrm{IQR}=Q_3-Q_1');
    expect(exclusive).toContain('cumulative frequencies F');
    expect(flat(props('iqr', 'raw', '9'))).toContain('Interquartile range unavailable');
    expect(flat(props('iqr', 'raw', '9', { inclusive: true }))).toContain('=0');
  });

  it('explains grouped pn interpolation and the full zero-frequency plateau gap', () => {
    const ordinary = flat(props('iqr', 'interval', '0,10,2;10,20,6;20,30,2'));
    expect(ordinary).toContain('pn=\\frac{1}{4}\\times10=\\frac{5}{2}');
    expect(ordinary).toContain('Q_1=10+\\left(\\frac{1}{12}\\right)\\times10=\\frac{65}{6}\\approx 10.833');
    const gap = flat(props('iqr', 'interval', '0,10,1;10,12,0;14,18,0;20,30,3'));
    expect(gap).toContain('Target lies on a flat gap');
    expect(gap).toContain('Q_1=\\frac{10+20}{2}=15');
    const touching = flat(props('iqr', 'interval', '0,10,1;10,20,3'));
    expect(touching).not.toContain('Target lies on a flat gap');
  });

  it('finds the odd overall median and its sorted position before Q1, Q3 and IQR', () => {
    const p = props('iqr', 'raw', '5 -1 3 2 10');
    const steps = generateDerivationSteps(p);
    const position = steps.findIndex(step => step.title === 'First locate the overall median Q₂');
    const result = steps.findIndex(step => step.formulas.includes('Q_2=3'));
    const q1 = steps.findIndex(step => step.title === 'Locate the lower quartile Q₁');
    const q3 = steps.findIndex(step => step.title === 'Locate the upper quartile Q₃');
    const iqr = steps.findIndex(step => step.formulas.some(line => line.startsWith('\\mathrm{IQR}=')));
    expect(position).toBeGreaterThanOrEqual(0);
    expect(position).toBeLessThan(result);
    expect(result).toBeLessThan(q1);
    expect(q1).toBeLessThan(q3);
    expect(q3).toBeLessThan(iqr);
    expect(flat(p)).toContain('n=5,\\quad \\frac{n+1}{2}=\\frac{5+1}{2}=3');
    expect(flat(p)).toContain('x_{(3)}=3');
    const sorted = steps.filter(step => step.title.startsWith('Sorted values and cumulative frequencies F')).flatMap(step => step.formulas);
    expect(sorted.map(line => line.match(/^x_i=([^,]+)/)?.[1])).toEqual(['-1', '2', '3', '5', '10']);
  });

  it('averages even middle observations exactly, including negative fractions', () => {
    const p = props('iqr', 'raw', '2.5 -3 0.5 -1.25');
    const text = flat(p);
    expect(text).toContain('n=4,\\quad \\frac{n}{2}=\\frac{4}{2}=2,\\quad \\frac{n}{2}+1=3');
    expect(text).toContain('\\text{median positions}=(2,\\,3)');
    expect(text).toContain('x_{(2)}=-\\frac{5}{4}');
    expect(text).toContain('x_{(3)}=\\frac{1}{2}');
    expect(text).toContain('Q_2=\\frac{-\\frac{5}{4}+\\left(\\frac{1}{2}\\right)}{2}=-\\frac{3}{8}\\approx -0.375');
  });

  it('locates frequency median positions across rows and within a repeated row', () => {
    const cross = flat(props('iqr', 'frequency', '10,2;-2,1;4,1;20,0'));
    expect(cross).toContain('x_i=4,\\quad f_i=1,\\quad F=1+1=2,\\quad \\text{positions }[2,2]');
    expect(cross).toContain('x_i=10,\\quad f_i=2,\\quad F=2+2=4,\\quad \\text{positions }[3,4]');
    expect(cross).toContain('x_i=20,\\quad f_i=0,\\quad F=4+0=4,\\quad \\text{no positions}');
    expect(cross).toContain('1<2\\le 2,\\quad x_{(2)}=4');
    expect(cross).toContain('2<3\\le 4,\\quad x_{(3)}=10');
    expect(cross).toContain('Q_2=\\frac{4+10}{2}=7');
    const same = flat(props('iqr', 'frequency', '2,2'));
    expect(same).toContain('0<1\\le 2,\\quad x_{(1)}=2');
    expect(same).toContain('0<2\\le 2,\\quad x_{(2)}=2');
    expect(same).toContain('Q_2=\\frac{2+2}{2}=2');
  });

  it('derives exact IQR and SD for an N = 100,000 frequency table without flat array expansion', () => {
    const p = props('iqr', 'frequency', '10, 25000\n20, 50000\n30, 25000');
    expect(p.data.sorted).toHaveLength(0);
    const text = flat(p);
    expect(text).toContain('n=\\sum f_i=100000');
    expect(text).toContain('Q_2=\\frac{20+20}{2}=20');
    expect(text).toContain('Q_1=\\frac{10+20}{2}=15');
    expect(text).toContain('Q_3=\\frac{20+30}{2}=25');
    expect(text).toContain('\\mathrm{IQR}=Q_3-Q_1=25-15=10');
  });

  it('finds Q2 for a singleton under both quartile conventions', () => {
    for (const inclusive of [false, true]) {
      const p = props('iqr', 'raw', '9', { inclusive });
      const steps = generateDerivationSteps(p);
      const median = steps.findIndex(step => step.formulas.includes('Q_2=9'));
      const q1 = steps.findIndex(step => step.title === 'Locate the lower quartile Q₁');
      expect(median).toBeGreaterThanOrEqual(0);
      expect(median).toBeLessThan(q1);
      expect(flat(p)).toContain('\\text{median position}=1');
      if (inclusive) {
        expect(flat(p)).toContain('Q_1=9');
        expect(flat(p)).toContain('Q_3=9');
        expect(flat(p)).toContain('\\mathrm{IQR}=Q_3-Q_1=9-9=0');
      } else {
        expect(steps.filter(step => step.title === 'Quartile unavailable')).toHaveLength(2);
        expect(flat(p)).toContain('Interquartile range unavailable');
      }
    }
  });

  it('derives grouped Q2 using the exact pn target, preceding count F, boundaries and width', () => {
    const p = props('iqr', 'interval', '0,3,1;3,10,3;10,12,1');
    const steps = generateDerivationSteps(p);
    const text = flat(p);
    expect(text).toContain('Q₂, Q₁ and Q₃ are each estimated from cumulative frequencies F');
    expect(text).toContain('Individual observations within classes are unknown');
    expect(text).toContain('pn=\\frac{n}{2}=\\frac{5}{2}=\\frac{5}{2}');
    expect(text).toContain('\\text{class }[3,\\,10),\\quad F=1,\\quad f=3,\\quad F+f=4');
    expect(text).toContain('1<pn=\\frac{5}{2}\\le 4');
    expect(text).toContain('L=3,\\quad U=10,\\quad w=U-L=10-3=7');
    expect(text).toContain('\\frac{pn-F}{f}=\\frac{\\frac{5}{2}-1}{3}=\\frac{1}{2}');
    expect(text).toContain('Q_2=L+\\frac{pn-F}{f}\\times w=3+\\left(\\frac{1}{2}\\right)\\times7=\\frac{13}{2}\\approx 6.5');
    const q2 = steps.findIndex(step => step.formulas.some(line => line.startsWith('Q_2=')));
    const q1Target = steps.findIndex(step => step.formulas.some(line => line.includes('p=\\frac{1}{4}')));
    const q3Target = steps.findIndex(step => step.formulas.some(line => line.includes('p=\\frac{3}{4}')));
    const iqr = steps.findIndex(step => step.formulas.some(line => line.startsWith('\\mathrm{IQR}=')));
    expect(q2).toBeGreaterThanOrEqual(0);
    expect(q2).toBeLessThan(q1Target);
    expect(q1Target).toBeLessThan(q3Target);
    expect(q3Target).toBeLessThan(iqr);
  });

  it('uses the full Q2 plateau gap across zero-frequency classes, but interpolates at touching boundaries', () => {
    const text = flat(props('iqr', 'interval', '0,10,2;10,12,0;14,18,0;20,30,2'));
    expect(text).toContain('Q₂ lies on a flat gap');
    expect(text).toContain('\\text{class }[10,\\,12),\\quad f_i=0,\\quad F=2+0=2');
    expect(text).toContain('\\text{class }[14,\\,18),\\quad f_i=0,\\quad F=2+0=2');
    expect(text).toContain('\\text{next nonempty class }[20,\\,30),\\quad U_1=10,\\quad L_2=20');
    expect(text).toContain('Q_2=\\frac{10+20}{2}=15');
    const touching = flat(props('iqr', 'interval', '0,10,2;10,20,2'));
    expect(touching).not.toContain('Q₂ lies on a flat gap');
    expect(touching).toContain('Q_2=L+\\frac{pn-F}{f}\\times w=0+1\\times10=10');
  });

  it('uses the active transformed kind, reversed endpoint markers and transformed median', () => {
    const original = props('iqr', 'interval', '0,10,2;10,12,0;14,18,0;20,30,2');
    const active = transformDataset(original.data, rational(-2), rational(1));
    const text = flat({ ...original, data: active, s: summary(active) });
    expect(text).toContain('\\text{class }(-59,\\,-39],\\quad F=0,\\quad f=2,\\quad F+f=2');
    expect(text).toContain('\\text{next nonempty class }(-19,\\,1],\\quad U_1=-39,\\quad L_2=-19');
    expect(text).toContain('Q_2=\\frac{-39+\\left(-19\\right)}{2}=-29');
    const ordinary = props('iqr', 'interval', '0,10,2;10,20,6;20,30,2');
    const reversedGroups = transformDataset(ordinary.data, rational(-2), rational(1));
    const interpolation = flat({ ...ordinary, data: reversedGroups, s: summary(reversedGroups) });
    expect(interpolation).toContain('\\text{class }(-39,\\,-19],\\quad F=2,\\quad f=6,\\quad F+f=8');
    expect(interpolation).toContain('L=-39,\\quad U=-19,\\quad w=U-L=-19-\\left(-39\\right)=20');
    expect(interpolation).toContain('Q_2=L+\\frac{pn-F}{f}\\times w=-39+\\left(\\frac{1}{2}\\right)\\times20=-29');
    const collapsed = transformDataset(original.data, rational(0), rational(4));
    expect(collapsed.kind).toBe('frequency');
    const collapsedText = flat({ ...original, data: collapsed, s: summary(collapsed) });
    expect(collapsedText).toContain('First locate the overall median Q₂');
    expect(collapsedText).toContain('Q_2=\\frac{4+4}{2}=4');
    expect(collapsedText).not.toContain('First locate the grouped median Q₂');
  });

  it('shortens 1000 distinct values while preserving exact Q2, Q1, Q3 and IQR', () => {
    const raw = props('iqr', 'raw', Array.from({ length: 1000 }, (_, i) => String(999 - i)).join(' '));
    const rawSteps = generateDerivationSteps(raw);
    const sorted = rawSteps.filter(step => step.title.startsWith('Sorted values and cumulative frequencies F'));
    expect(sorted[0].formulas[0]).toContain('x_i=0');
    const lastSorted = sorted[sorted.length - 1].formulas;
    expect(lastSorted[lastSorted.length - 1]).toContain('x_i=999');
    const q2Result = rawSteps.findIndex(step => step.formulas.some(line => line.startsWith('Q_2=')));
    const q1Start = rawSteps.findIndex(step => step.title === 'Locate the lower quartile Q₁');
    const q3Start = rawSteps.findIndex(step => step.title === 'Locate the upper quartile Q₃');
    const iqrResult = rawSteps.findIndex(step => step.formulas.some(line => line.startsWith('\\mathrm{IQR}=')));
    expect(q2Result).toBeGreaterThan(0);
    expect(q2Result + 1).toBeLessThanOrEqual(20);
    expect(rawSteps.length).toBeLessThan(60);
    expect(q2Result).toBeLessThan(q1Start);
    expect(q1Start).toBeLessThan(q3Start);
    expect(q3Start).toBeLessThan(iqrResult);
    expectAccurateScan(rawSteps.slice(0, q2Result), 'Sorted values and cumulative frequencies F', raw.data, 1000);
    expectAccurateScan(rawSteps.slice(q1Start, q3Start), 'Cumulative frequency F, rows', raw.data, 253);
    expectAccurateScan(rawSteps.slice(q3Start, iqrResult), 'Cumulative frequency F, rows', raw.data, 753);
    const text = flat(raw);
    expect(text).toContain('Q_2=\\frac{499+500}{2}=\\frac{999}{2}\\approx 499.5');
    expect(text).toContain('Q_1=\\frac{249+250}{2}=\\frac{499}{2}\\approx 249.5');
    expect(text).toContain('Q_3=\\frac{749+750}{2}=\\frac{1499}{2}\\approx 749.5');
    expect(text).toContain('\\mathrm{IQR}=Q_3-Q_1=\\frac{1499}{2}-\\left(\\frac{499}{2}\\right)=500');
    expect(Math.max(...rawSteps.map(step => step.formulas.length))).toBeLessThanOrEqual(8);
  });

  it('preserves cumulative counts and both median rows across a long discrete zero-frequency gap', () => {
    const records = Array.from({ length: 1000 }, (_, i) => `${i},${i === 0 ? 100 : i === 401 || i === 901 ? 1 : i === 902 ? 98 : 0}`).join(';');
    const p = props('iqr', 'frequency', records);
    const steps = generateDerivationSteps(p);
    const q2Result = steps.findIndex(step => step.formulas.some(line => line.startsWith('Q_2=')));
    expect(q2Result + 1).toBeLessThanOrEqual(20);
    expect(steps.length).toBeLessThan(60);
    expectAccurateScan(steps.slice(0, q2Result), 'Sorted values and cumulative frequencies F', p.data, 1000);
    const text = flat(p);
    expect(text).toContain('Q_2=\\frac{0+401}{2}=\\frac{401}{2}\\approx 200.5');
    expect(text).toContain('\\mathrm{IQR}=Q_3-Q_1=902-0=902');
  });

  it('counts omitted nonzero and zero rows correctly in a mixed long frequency table', () => {
    const records = Array.from({ length: 1000 }, (_, i) => `${i},${i % 4 === 0 ? 0 : 1}`).join(';');
    const p = props('iqr', 'frequency', records);
    const steps = generateDerivationSteps(p);
    const q2Result = steps.findIndex(step => step.formulas.some(line => line.startsWith('Q_2=')));
    expectAccurateScan(steps.slice(0, q2Result), 'Sorted values and cumulative frequencies F', p.data, 1000);
    const text = flat(p);
    expect(text).toContain('Q_2=\\frac{499+501}{2}=500');
    expect(text).toContain('Q_1=250');
    expect(text).toContain('Q_3=750');
    expect(steps.length).toBeLessThan(60);
  });

  it('shortens a 1000-class Q2 plateau and retains its nonempty endpoints and exact estimates', () => {
    const records = Array.from({ length: 1000 }, (_, i) => `${i},${i + 1},${i === 0 || i === 999 ? 2 : 0}`).join(';');
    const p = props('iqr', 'interval', records);
    const grouped = generateDerivationSteps(p);
    const q2Result = grouped.findIndex(step => step.formulas.some(line => line.startsWith('Q_2=')));
    expect(q2Result + 1).toBeLessThanOrEqual(20);
    expect(grouped.length).toBeLessThan(60);
    expectAccurateScan(grouped.slice(0, q2Result), 'Cumulative frequencies F for Q₂', p.data, 1000);
    const q1Result = grouped.findIndex(step => step.formulas.some(line => line.startsWith('Q_1=')));
    const q3Result = grouped.findIndex(step => step.formulas.some(line => line.startsWith('Q_3=')));
    expectAccurateScan(grouped.slice(q2Result + 1, q1Result), 'Cumulative frequency F, classes', p.data, 1);
    expectAccurateScan(grouped.slice(q1Result + 1, q3Result), 'Cumulative frequency F, classes', p.data, 1000);
    const text = flat(p);
    expect(text).toContain('Q_2=\\frac{1+999}{2}=500');
    expect(text).toContain('\\mathrm{IQR}=Q_3-Q_1=\\frac{1999}{2}-\\left(\\frac{1}{2}\\right)=999');
  });

  it('retains both nonempty endpoints when long plateaus occur at Q1 or Q3', () => {
    for (const [first, last, quartile] of [[1, 3, 'Q_1'], [3, 1, 'Q_3']] as const) {
      const records = Array.from({ length: 1000 }, (_, i) => `${i},${i + 1},${i === 0 ? first : i === 999 ? last : 0}`).join(';');
      const p = props('iqr', 'interval', records);
      const steps = generateDerivationSteps(p);
      const q2 = steps.findIndex(step => step.formulas.some(line => line.startsWith('Q_2=')));
      const q1 = steps.findIndex(step => step.formulas.some(line => line.startsWith('Q_1=')));
      const q3 = steps.findIndex(step => step.formulas.some(line => line.startsWith('Q_3=')));
      const segment = quartile === 'Q_1' ? steps.slice(q2 + 1, q1) : steps.slice(q1 + 1, q3);
      expectAccurateScan(segment, 'Cumulative frequency F, classes', p.data, 1000);
      expect(flat(p)).toContain(`${quartile}=\\frac{1+999}{2}=500`);
      expect(steps.length).toBeLessThan(60);
    }
  });

  it('localizes ALL KaTeX \\text{...} strings in Chinese vs English and passes strict KaTeX', () => {
    const raw = Array.from({ length: 1000 }, (_, i) => String(i)).join(' ');
    const interval = Array.from({ length: 1000 }, (_, i) => `${i},${i + 1},${i === 0 || i === 999 ? 2 : 0}`).join(';');
    for (const lang of ['zh', 'en'] as const) for (const [kind, input] of [['raw', raw], ['interval', interval]] as const) {
      const p = props('iqr', kind, input, { lang });
      const steps = generateDerivationSteps(p);
      const allFormulas = steps.flatMap(step => step.formulas).join('\n');
      if (lang === 'zh') {
        expect(allFormulas).not.toMatch(/\\text\{(?:median|positions|no positions|class|next nonempty class|start|end|local)/);
        if (kind === 'raw') {
          expect(allFormulas).toContain('\\text{中位數位置}=(500,\\,501)');
        } else {
          expect(allFormulas).toContain('\\text{組距 }[0,\\,1)');
          expect(allFormulas).toContain('\\text{下一非空組 }[999,\\,1000)');
        }
      } else {
        if (kind === 'raw') expect(allFormulas).toContain('\\text{median positions}=(500,\\,501)');
        else expect(allFormulas).toContain('\\text{next nonempty class }[999,\\,1000)');
      }
      for (const step of steps) for (const tex of step.formulas) {
        expect(() => katex.renderToString(tex, { throwOnError: true, strict: 'error' }), tex).not.toThrow();
      }
    }
    // Also check zh mode & centralTransform have zero English \text{...}
    for (const topic of ['mode', 'range', 'centralTransform', 'spreadTransform'] as const) {
      const zhSteps = generateDerivationSteps(props(topic, 'interval', '0,10,2;10,20,3', { lang: 'zh', operation: '×', constant: '2', offset: '-5' }));
      const joined = zhSteps.flatMap(s => s.formulas).join('\n');
      expect(joined).not.toMatch(/\\text\{class|\\operatorname\{median\}|\\mathrm\{Range\}/);
      for (const step of zhSteps) for (const tex of step.formulas) {
        expect(() => katex.renderToString(tex, { throwOnError: true, strict: 'error' }), tex).not.toThrow();
      }
    }
  });

  it('keeps small scans row by row instead of inserting omissions', () => {
    const p = props('iqr', 'raw', Array.from({ length: 32 }, (_, i) => String(i)).join(' '));
    const steps = generateDerivationSteps(p);
    const q2Result = steps.findIndex(step => step.formulas.some(line => line.startsWith('Q_2=')));
    const q2Steps = steps.slice(0, q2Result);
    expect(q2Steps.some(step => step.title.startsWith('Omitted rows'))).toBe(false);
    expect(q2Steps.filter(step => step.title.startsWith('Sorted values and cumulative frequencies F'))).toHaveLength(4);
    expectAccurateScan(q2Steps, 'Sorted values and cumulative frequencies F', p.data, 32);
  });

  it('retains exact simplified z scores with decimal approximations and distinguishes invalid input from zero SD', () => {
    const z = flat(props('z', 'raw', '1 2 4', { zInput: '3' }));
    // Mean = 7/3, variance = 14/9, sigma = sqrt(14)/3, z = (2/3)/(sqrt(14)/3) = sqrt(14)/7 ≈ 0.5345
    expect(z).toContain('\\frac{\\sqrt{14}}{7}\\approx 0.5345');
    expect(flat(props('z', 'raw', '3 3', { zInput: '3' }))).toContain('Standard score is undefined');
    expect(flat(props('z', 'raw', '1 2', { zInput: '' }))).toContain('Invalid input');
  });

  it('uses the original summary for negative transformations and swaps quartiles', () => {
    const p = props('spreadTransform', 'raw', '1 2 3 4 5', { operation: '×', constant: '-2', offset: '1' });
    const text = flat(p);
    expect(text).toContain('original input and its summary');
    expect(text).toContain('y=-2x+1');
    expect(text).toContain('Q_{1,y}=\\left(-2\\right)\\times\\left(\\frac{9}{2}\\right)+1=-8');
    expect(text).toContain('R_y=|a|R_x=2\\times4=8');
    expect(text).toContain('\\sigma_y^2=a^2\\sigma_x^2=\\left(-2\\right)^2\\times2=8');
    expect(flat({ ...p, topic: 'centralTransform' })).toContain('\\bar{y}=a\\bar{x}+b=\\left(-2\\right)\\times3+1=-5');
  });

  it('handles negative interval endpoints, zero-scale collapse and zero divisor', () => {
    const base = props('spreadTransform', 'interval', '0,10,2;20,30,2', { operation: '×', constant: '-2', offset: '1' });
    expect(flat(base)).toContain('(-19,\\,1]');
    expect(flat(base)).toContain('Range remains unknown');
    const collapsed = { ...base, constant: '0', offset: '4' };
    expect(flat(collapsed)).toContain('transformed true range is 0');
    expect(flat({ ...collapsed, topic: 'centralTransform' })).toContain('new unique mode is b');
    expect(flat({ ...collapsed, topic: 'centralTransform' })).toContain('x_{1}=4');
    const bad = flat({ ...base, operation: '÷', constant: '0' });
    expect(bad).toContain('divisor cannot be zero');
    expect(bad).not.toContain('Transform each row');
    expect(flat({ ...base, operation: '÷', constant: '-2', offset: '1' })).toContain('a=-\\frac{1}{2}');
  });

  it('keeps transformed grouped data estimated and reports singleton unavailable quartiles', () => {
    const p = props('spreadTransform', 'interval', '0,2,1', { operation: '×', constant: '0', offset: '1', inclusive: false });
    const s = flat(p);
    expect(s).toContain('Interquartile range unavailable');
    expect(s).toContain('Before: available; after: unavailable');
    expect(s).toContain('\\mathrm{IQR}_x=1');
    const changed = transformDataset(p.data, rational(0), rational(1));
    expect(changed.kind).toBe('frequency');
    expect(summary(changed, false).iqr).toBeNull();
  });

  it('limits rendered lines per step for 1000 distinct values', () => {
    const p = props('variance', 'raw', Array.from({ length: 1000 }, (_, i) => String(i)).join(' '));
    const steps = generateDerivationSteps(p);
    expect(steps.length).toBeGreaterThan(200);
    expect(Math.max(...steps.map(s => s.formulas.length))).toBeLessThanOrEqual(8);
    expect(steps[steps.length - 1]?.formulas.join(' ')).toContain('\\sigma^2');
  });

  it('renders block KaTeX displayMode, immediate answer banner, and localized accessible controls', () => {
    const examples = [
      props('sd', 'frequency', '-1,2;3,1'),
      props('mode', 'interval', '0,1,3;1,100,4'),
      props('iqr', 'interval', '0,10,1;20,30,3'),
      props('iqr', 'raw', '1 2 3 4 5'),
      props('spreadTransform', 'interval', '0,10,1;20,30,3', { operation: '×', constant: '-2', offset: '1' }),
      props('centralTransform', 'raw', '1 2 2', { operation: '×', constant: '0', offset: '1' }),
      props('z', 'raw', '1 2 4'),
    ];
    for (const p of examples) for (const step of generateDerivationSteps(p)) for (const tex of step.formulas) {
      expect(() => katex.renderToString(tex, { throwOnError: true, displayMode: true, strict: 'error' }), tex).not.toThrow();
    }
    const markup = renderToStaticMarkup(React.createElement(DerivationPlayer, props('sd', 'frequency', '1,2;3,1', { lang: 'zh' })));
    expect(markup).toContain('逐步推導播放器');
    expect(markup).toContain('katex-display'); // Block displayMode KaTeX
    expect(markup).toContain('即時答案'); // Immediate answer banner shown on step 0
    expect(markup).toContain('0.9428'); // Decimal approx shown immediately
    expect(markup).toContain('上一步');
    expect(markup).toContain('下一步');
    expect(markup).toContain('跳到結果');
    expect(markup).toContain('重置');
    expect(markup).toContain('<progress');
  });
});

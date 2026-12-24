import { describe, expect, it } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import katex from 'katex';
import IqrPlayer, { generateIqrSteps, iqrPlayerKey, IqrControls, IqrLiveRegion, IqrStageView, locateIqrGroup, reduceIqrPlayback, visibleIqrIndices, type IqrPlayerProps } from './IqrPlayer';
import { add, compare, div, mul, parseDataset, parseRational, rational, sub, summary, transformDataset, type DatasetKind, type Rational } from './math';

function make(kind: DatasetKind, text: string, options: {inclusive?: boolean; lang?: 'zh' | 'en'} = {}): IqrPlayerProps {
  const data = parseDataset(kind, text);
  const inclusive = options.inclusive ?? false;
  return { lang: options.lang ?? 'en', data, s: summary(data, inclusive), inclusive, rawValues: kind === 'raw' ? text.split(/[\s,;]+/).filter(Boolean).map(parseRational) : [] };
}
function flat(p: IqrPlayerProps) {
  return generateIqrSteps(p).steps.flatMap(step => [step.title, step.description, ...step.formulas]).join('\n');
}
function stage(p: IqrPlayerProps, index: number) {
  return renderToStaticMarkup(React.createElement(IqrStageView, { props: p, model: generateIqrSteps(p), stepIndex: index }));
}
function live(p: IqrPlayerProps, index: number) {
  return renderToStaticMarkup(React.createElement(IqrLiveRegion, { props: p, model: generateIqrSteps(p), stepIndex: index }));
}
function summaryCards(markup: string): string[] {
  const section = markup.match(/<section class="iqr-row-summary"[\s\S]*?<\/section>/)?.[0];
  expect(section).toBeDefined();
  expect(markup.indexOf(section!)).toBeLessThan(markup.indexOf('<table'));
  return section!.match(/<li class="iqr-row-summary-card"[\s\S]*?<\/li>/g) ?? [];
}
function field(card: string, name: string): string {
  const start = card.indexOf(`<dt>${name}</dt><dd>`);
  expect(start, `Missing field ${name}`).toBeGreaterThanOrEqual(0);
  const contents = card.slice(start + `<dt>${name}</dt><dd>`.length);
  return contents.slice(0, contents.indexOf('</dd>'));
}
const tex = (markup: string) => markup.match(/<annotation encoding="application\/x-tex">([\s\S]*?)<\/annotation>/)?.[1];
const eq = (actual: Rational | null, expected: Rational) => expect(actual && compare(actual, expected)).toBe(0);

describe('IQR visual stage model', () => {
  it('proceeds from original order to sorting, Q2, halves, Q1, Q3 and subtraction', () => {
    const p = make('raw', '9 1 7 3 5');
    const model = generateIqrSteps(p);
    expect(model.steps.map(x => x.id)).toEqual(['prepare', 'sort', 'q2', 'halves', 'q1', 'q3', 'result']);
    expect(model.steps[2].targets.map(x => x.position)).toEqual([3]);
    expect(model.steps[4].targets.map(x => x.position)).toEqual([1, 2]);
    expect(model.steps[5].targets.map(x => x.position)).toEqual([4, 5]);
    expect(model.steps[4].formulas.join(' ')).toContain('\\frac{1+\\left(3\\right)}{2}=2');
    expect(model.steps[6].formulas.join(' ')).toContain('8-\\left(2\\right)=6');
    const original = stage(p, 0);
    expect(original.indexOf('>9<')).toBeLessThan(original.indexOf('>1<'));
    const sorted = stage(p, 1);
    expect(sorted.indexOf('>1<')).toBeLessThan(sorted.indexOf('>9<'));
    expect(stage(p, 2)).toContain('iqr-selected');
    expect(stage(p, 4)).toContain('Q1');
    expect(flat(p)).toContain('indices, not values');
    expect(flat(p)).toContain('average them');
  });
  it('uses exact odd-N inclusive/exclusive half membership and positions', () => {
    const a = make('raw', '1 2 3 4 5');
    const b = make('raw', '1 2 3 4 5', {inclusive:true});
    const x = generateIqrSteps(a), y = generateIqrSteps(b);
    expect(x.lower).toEqual({start:1,end:2}); expect(x.upper).toEqual({start:4,end:5});
    expect(y.lower).toEqual({start:1,end:3}); expect(y.upper).toEqual({start:3,end:5});
    expect(x.steps[4].targets.map(t => t.position)).toEqual([1,2]);
    expect(y.steps[4].targets.map(t => t.position)).toEqual([2]);
    expect(y.steps[5].targets.map(t => t.position)).toEqual([4]);
    expect(stage(b, 3)).toContain('iqr-both');
    expect(stage(a, 3)).not.toContain('class="iqr-cell iqr-both');
    expect(x.steps[4].formulas.join(' ')).toContain('k=2');
    expect(x.steps[5].formulas.join(' ')).toContain('\\right)+3=');
    expect(flat(b)).toContain('include the overall median in both halves');
    expect(flat(a)).toContain('exclude the overall median');
  });
  it('handles even N and repeated values without confusing values and positions', () => {
    const a = make('raw', '40 10 10 80 40 40');
    const b = make('raw', '40 10 10 80 40 40', {inclusive:true});
    expect(a.s.positions).toEqual({median:[3,4],q1:[2],q3:[5]});
    expect(b.s.positions).toEqual(a.s.positions);
    expect(generateIqrSteps(a).steps[2].targets.map(x=>x.position)).toEqual([3,4]);
    expect(generateIqrSteps(a).steps[2].formulas.join(' ')).toContain('\\frac{40+\\left(40\\right)}{2}=40');
    expect(stage(a, 2).match(/iqr-selected/g)?.length).toBe(2);
    expect(flat(a)).toContain('even n');
  });
  it('handles exclusive and inclusive singleton quartiles and IQR', () => {
    const a = make('raw', '9'), b = make('raw', '9', {inclusive:true});
    expect(a.s.q1).toBeNull(); expect(a.s.q3).toBeNull(); expect(a.s.iqr).toBeNull();
    expect(generateIqrSteps(a).steps[4].formulas).toEqual(['k=0']);
    expect(generateIqrSteps(a).steps[6].formulas).toEqual([]);
    expect(flat(a)).toContain('empty half'); expect(flat(a)).toContain('unavailable');
    eq(b.s.q1, rational(9)); eq(b.s.q3, rational(9)); eq(b.s.iqr, rational(0));
    expect(stage(b, 3)).toContain('iqr-both');
    expect(stage(b, 6)).toContain('IQR');
  });
  it('shows a complete combined frequency table with zeros and highlights both cross-row target positions', () => {
    const p = make('frequency', '1,1;2,0;3,1;3,1;4,1;5,0;6,2');
    expect(p.data.rows).toHaveLength(6);
    expect(p.s.positions.median).toEqual([3,4]);
    const markup = stage(p, 2);
    expect((markup.match(/iqr-table-selected/g) ?? []).length).toBe(2);
    expect(markup).toContain('Q2 #3'); expect(markup).toContain('Q2 #4');
    expect(markup).toContain('Cumulative frequency'); expect(markup).toContain('Ordered positions');
    expect(markup).toContain('Zero-frequency rows occupy no positions');
    expect(markup).toContain('>0</td>');
    expect(generateIqrSteps(p).steps[2].targets.map(t => t.value.numerator)).toEqual([3n,4n]);
    expect(stage(p, 3)).toContain('Lower 2–3');
    expect(stage(p, 3)).toContain('Upper 4');
  });
  it('models one repeated frequency row occupying both halves, including overlap', () => {
    const p = make('frequency', '8,5;99,0', {inclusive:true});
    expect(stage(p, 3)).toContain('Lower 1–3; Upper 3–5');
    expect(generateIqrSteps(p).steps[2].targets[0].position).toBe(3);
    eq(p.s.iqr, rational(0));
  });
  it('shows both middle rows before a complete 1000-row frequency table', () => {
    const p = make('frequency', Array.from({length:1000}, (_, i) => `${i + 1},1`).join(';'));
    const markup = stage(p, 2), cards = summaryCards(markup);
    expect(cards).toHaveLength(2);
    for (const [card, value, before, end, target] of [[cards[0], '500', '499', '500', 'Q2 #500'], [cards[1], '501', '500', '501', 'Q2 #501']]) {
      expect(tex(field(card, 'Value'))).toBe(value);
      expect(field(card, 'Frequency')).toBe('1');
      expect(field(card, 'Previous cumulative frequency')).toBe(before);
      expect(field(card, 'Row cumulative frequency')).toBe(end);
      expect(field(card, 'Target positions')).toBe(target);
    }
    expect((markup.match(/<tr/g) ?? []).length).toBe(1001); // Header plus all 1000 rows.
  });
  it('summarizes Q1 and Q3 rows, including all selected rows at the result step', () => {
    const p = make('frequency', Array.from({length:1000}, (_, i) => `${i + 1},1`).join(';'));
    for (const [index, targets] of [[4, [250, 251]], [5, [750, 751]], [6, [250, 251, 750, 751]]] as const) {
      const cards = summaryCards(stage(p, index));
      expect(cards).toHaveLength(targets.length);
      targets.forEach((position, i) => {
        const label = position < 500 ? 'Q1' : 'Q3';
        expect(tex(field(cards[i], 'Value'))).toBe(String(position));
        expect(field(cards[i], 'Previous cumulative frequency')).toBe(String(position - 1));
        expect(field(cards[i], 'Row cumulative frequency')).toBe(String(position));
        expect(field(cards[i], 'Target positions')).toBe(`${label} #${position}`);
      });
    }
    const repeated = make('frequency', '5,3;5,5');
    const cards = summaryCards(stage(repeated, 6));
    expect(cards).toHaveLength(1);
    expect(field(cards[0], 'Frequency')).toBe('8');
    expect(field(cards[0], 'Target positions')).toBe('Q1 #2, Q1 #3, Q3 #6, Q3 #7');
    const zh = {...p, lang:'zh' as const};
    expect(stage(zh, 4)).toContain('目標列摘要');
    expect(stage(zh, 4)).toContain('前一累積頻數');
  });
  it('uses real cumulative counts across long zero-frequency spans and merges repeated values', () => {
    const zeros = Array.from({length:500}, (_, i) => `${i + 2},0`).join(';');
    const p = make('frequency', `0,1;0,1;1,1;1,0;${zeros};502,1;503,2`);
    const cards = summaryCards(stage(p, 2));
    expect(cards).toHaveLength(2);
    expect(tex(field(cards[0], 'Value'))).toBe('1');
    expect(field(cards[0], 'Frequency')).toBe('1');
    expect(field(cards[0], 'Previous cumulative frequency')).toBe('2');
    expect(field(cards[0], 'Row cumulative frequency')).toBe('3');
    expect(field(cards[0], 'Target positions')).toBe('Q2 #3');
    expect(tex(field(cards[1], 'Value'))).toBe('502');
    expect(field(cards[1], 'Previous cumulative frequency')).toBe('3');
    expect(field(cards[1], 'Row cumulative frequency')).toBe('4');
    expect(field(cards[1], 'Target positions')).toBe('Q2 #4');
    const same = make('frequency', '5,1;5,2;8,1');
    const sameCards = summaryCards(stage(same, 2));
    expect(sameCards).toHaveLength(1);
    expect(field(sameCards[0], 'Frequency')).toBe('3');
    expect(field(sameCards[0], 'Target positions')).toBe('Q2 #2, Q2 #3');
  });
  it('supports large sequences while retaining every required position and original labels', () => {
    const input = Array.from({length:1000}, (_,i) => String(1000-i)).join(' ');
    const p = make('raw', input);
    const all = [...p.s.positions.median, ...p.s.positions.q1, ...p.s.positions.q3];
    const indices = visibleIqrIndices(p.data.n, all);
    expect(indices.length).toBeLessThan(40);
    for (const pos of all) expect(indices).toContain(pos-1);
    for (const index of [2,4,5,6]) {
      const markup = stage(p, index);
      for (const target of generateIqrSteps(p).steps[index].targets) {
        expect(markup).toContain(`#${target.position}`);
        expect(markup).toContain(`>${target.value.numerator}<`);
      }
    }
    expect(stage(p, 0)).toContain('Input order (not sorted ranks)');
    expect(stage(p, 0)).toContain('Only the ends of the input order');
    expect(stage(p, 2)).toContain('Intermediate positions omitted');
  });
  it('does not display a mismatched raw input order as current data', () => {
    const p = make('raw', '1 2 3');
    const stale = {...p, rawValues:[rational(1),rational(2),rational(99)]};
    expect(generateIqrSteps(stale).rawOrderValid).toBe(false);
    expect(stage(stale, 0)).toContain('waiting for synchronization');
    expect(stage(stale, 0)).not.toContain('>99<');
  });
});

describe('grouped IQR', () => {
  it('uses exact independent pN estimates, not midpoint observations or actual halves', () => {
    const p = make('interval', '0,10,2;10,20,6;20,30,2');
    const model = generateIqrSteps(p);
    expect(model.steps[2].grouped?.target).toEqual(rational(5));
    expect(model.steps[4].grouped?.target).toEqual(rational(5,2));
    expect(model.steps[5].grouped?.target).toEqual(rational(15,2));
    expect(model.steps[4].grouped?.before).toBe(2);
    expect(model.steps[4].grouped?.row.frequency).toBe(6);
    eq(p.s.q1, rational(65,6)); eq(p.s.median, rational(15)); eq(p.s.q3, rational(115,6));
    expect(flat(p)).toContain('independently at 1/4 n and 3/4 n');
    expect(flat(p)).toContain('Do not treat class midpoints as actual observations');
    expect(flat(p)).toContain('L=10,\\quad F=2,\\quad f=6');
    expect(flat(p)).toContain('\\approx');
    expect(stage(p, 4)).toContain('target class');
    expect(stage(p, 6)).toContain('estimate');
    const changed = make('interval', '0,10,2;10,20,6;20,30,2', {inclusive:true});
    expect(changed.s.q1).toEqual(p.s.q1); expect(changed.s.q3).toEqual(p.s.q3);
  });
  it('skips zero-frequency classes and uses the midpoint of the entire plateau gap', () => {
    const p = make('interval', '0,10,1;10,12,0;14,18,0;20,30,3');
    const m = generateIqrSteps(p), q1 = m.steps[4].grouped!;
    expect(q1.plateau).toBe(true); expect(q1.rowIndex).toBe(0); expect(q1.nextIndex).toBe(3);
    eq(p.s.q1, rational(15));
    expect(m.steps[4].formulas.join(' ')).toContain('\\frac{10+\\left(20\\right)}{2}=15');
    expect(stage(p, 4)).toContain('next nonempty class');
    expect((stage(p, 4).match(/iqr-table-selected/g) ?? []).length).toBe(2);
    expect(stage(p, 4)).toContain('>0</td>');
    const touching = make('interval', '0,10,1;10,20,3');
    expect(generateIqrSteps(touching).steps[4].grouped?.plateau).toBe(false);
  });
  it('summarizes both distant plateau groups with the full cumulative counts and pN', () => {
    const zeros = Array.from({length:997}, (_, i) => `${i + 1},${i + 2},0`).join(';');
    const p = make('interval', `-1,0,1;0,1,1;${zeros};998,999,6`);
    const markup = stage(p, 4), cards = summaryCards(markup);
    expect(cards).toHaveLength(2);
    expect((markup.match(/<tr/g) ?? []).length).toBe(1001);
    expect(cards[0]).toContain('Q1 · target class');
    expect(tex(field(cards[0], 'Class boundaries'))).toBe('[0,\\,1)');
    expect(field(cards[0], 'Frequency')).toBe('1');
    expect(field(cards[0], 'Previous cumulative frequency')).toBe('1');
    expect(field(cards[0], 'Row cumulative frequency')).toBe('2');
    expect(tex(field(cards[0], 'pn'))).toBe('2');
    expect(cards[1]).toContain('next nonempty class');
    expect(tex(field(cards[1], 'Class boundaries'))).toBe('[998,\\,999)');
    expect(field(cards[1], 'Frequency')).toBe('6');
    expect(field(cards[1], 'Previous cumulative frequency')).toBe('2');
    expect(field(cards[1], 'Row cumulative frequency')).toBe('8');
    expect(tex(field(cards[1], 'pn'))).toBe('2');
    eq(p.s.q1, rational(999,2));
    const data = transformDataset(p.data, rational(-2), rational(1));
    const reversed = {...p, data, s:summary(data, false)};
    const reverseCards = summaryCards(stage(reversed, 5));
    expect(tex(field(reverseCards[0], 'Class boundaries'))).toBe('(-1997,\\,-1995]');
    expect(field(reverseCards[0], 'Row cumulative frequency')).toBe('6');
    expect(tex(field(reverseCards[1], 'Class boundaries'))).toBe('(-1,\\,1]');
    expect(field(reverseCards[1], 'Previous cumulative frequency')).toBe('6');
    expect(field(reverseCards[1], 'Row cumulative frequency')).toBe('7');
    expect(tex(field(reverseCards[1], 'pn'))).toBe('6');
    eq(reversed.s.q3, rational(-998));
  });
  it('explains touching endpoints as a shared boundary, including after a negative transform', () => {
    const p = make('interval', '0,10,1;10,20,3');
    const q1 = generateIqrSteps(p).steps[4];
    expect(q1.grouped?.touchingBoundary).toBe(true);
    expect(q1.grouped?.plateau).toBe(false);
    expect(q1.description).toContain('cumulative-frequency end of the preceding nonempty class');
    expect(q1.description).toContain('estimated value is the shared boundary');
    expect(q1.description).toContain('does not imply that an actual observation belongs to the preceding class');
    eq(p.s.q1, rational(10));
    expect(tex(field(summaryCards(stage(p, 4))[0], 'Class boundaries'))).toBe('[0,\\,10)');
    const zh = {...p, lang:'zh' as const};
    expect(generateIqrSteps(zh).steps[4].description).toContain('達前一非空組的累積頻數終點');
    expect(generateIqrSteps(zh).steps[4].description).toContain('估計值為兩組共用組界');
    const data = transformDataset(p.data, rational(-2), rational(1));
    const reversed = {...p, data, s:summary(data, false)};
    const q3 = generateIqrSteps(reversed).steps[5];
    expect(q3.grouped?.touchingBoundary).toBe(true);
    expect(q3.description).toContain('estimated value is the shared boundary');
    expect(tex(field(summaryCards(stage(reversed, 5))[0], 'Class boundaries'))).toBe('(-39,\\,-19]');
    expect(tex(field(summaryCards(stage(reversed, 5))[0], 'pn'))).toBe('3');
    eq(reversed.s.q3, rational(-19));
  });
  it('preserves negative transformed interval openness, reversal, and plateau estimates', () => {
    const base = make('interval', '0,10,1;10,12,0;14,18,0;20,30,3');
    const data = transformDataset(base.data, rational(-2), rational(1));
    const p = {...base, data, s:summary(data, false)};
    expect(data.kind).toBe('interval');
    if (data.kind !== 'interval') throw new Error('Expected interval data');
    expect(data.intervals[0].lowerInclusive).toBe(false);
    expect(data.intervals[0].upperInclusive).toBe(true);
    expect(stage(p, 2)).toContain('(-59,');
    expect(stage(p, 2)).toContain('-39]');
    const q3 = locateIqrGroup(data, 'q3');
    expect(q3.plateau).toBe(true); eq(p.s.q3, rational(-29));
    expect(generateIqrSteps(p).steps[5].formulas.join(' ')).toContain('=-29');
    expect(flat(p)).toContain('Q3');
  });
  it('never exposes the interval dataset midpoint array as raw observations', () => {
    const p = make('interval', '0,100,2;200,300,2');
    const marked = stage(p, 0);
    expect(marked).not.toContain('iqr-number-line');
    expect(marked).not.toContain('>50<');
    expect(marked).toContain('Class');
  });
  it('matches math.ts across zero-frequency, plateau and negative-transform combinations', () => {
    for (let a=0; a<=3; a++) for (let b=0; b<=3; b++) for (let c=0; c<=3; c++) {
      if (a+b+c===0) continue;
      const original = parseDataset('interval', `0,2,${a};3,5,${b};7,11,${c}`);
      for (const data of [original, transformDataset(original,rational(-2),rational(1))]) {
        if (data.kind !== 'interval') throw new Error('Expected grouped data');
        const result = summary(data);
        for (const q of ['q2','q1','q3'] as const) {
          const g = locateIqrGroup(data,q);
          const calculated = g.plateau && g.nextIndex !== null
            ? div(add(g.row.upper,data.intervals[g.nextIndex].lower),rational(2))
            : add(g.row.lower,mul(div(sub(g.target,rational(g.before)),rational(g.row.frequency)),g.width));
          eq(q === 'q2' ? result.median : q === 'q1' ? result.q1 : result.q3, calculated);
        }
      }
    }
  });
});

describe('synchronization, accessibility and playback', () => {
  it('changes the semantic key for data, convention, language, raw order, and transformed active data', () => {
    const p = make('raw', '3 1 2');
    const changed = make('raw', '3 1 4');
    expect(iqrPlayerKey(p)).not.toBe(iqrPlayerKey(changed));
    expect(iqrPlayerKey(p)).not.toBe(iqrPlayerKey({...p,lang:'zh'}));
    expect(iqrPlayerKey(p)).not.toBe(iqrPlayerKey({...p,inclusive:true,s:summary(p.data,true)}));
    expect(iqrPlayerKey(p)).not.toBe(iqrPlayerKey({...p,rawValues:[...p.rawValues].reverse()}));
    const d = transformDataset(p.data, rational(-2), rational(1));
    const transformed = {...p,data:d,s:summary(d,false),rawValues:p.rawValues.map(x=>add(rational(1),mul(rational(-2),x)))};
    expect(iqrPlayerKey(p)).not.toBe(iqrPlayerKey(transformed));
    expect(generateIqrSteps(transformed).steps[2].targets[0].value).toEqual(rational(-3));
    expect(stage(transformed,0).indexOf('>-5<')).toBeLessThan(stage(transformed,0).indexOf('>-1<'));
    // Irrelevant rawValues do not cause a reset for frequency or interval datasets.
    const f = make('frequency', '1,1;2,1');
    expect(iqrPlayerKey(f)).toBe(iqrPlayerKey({...f,rawValues:[rational(999)]}));
  });
  it('implements manual navigation, pause, reset, jump, final stop, and replay', () => {
    let s = {step:0,playing:false};
    s=reduceIqrPlayback(s,{type:'play',reducedMotion:false}); expect(s).toEqual({step:0,playing:true});
    s=reduceIqrPlayback(s,{type:'tick'}); expect(s).toEqual({step:1,playing:true});
    s=reduceIqrPlayback(s,{type:'back'}); expect(s).toEqual({step:0,playing:false});
    s=reduceIqrPlayback(s,{type:'next'}); expect(s.step).toBe(1);
    s=reduceIqrPlayback(s,{type:'result'}); expect(s).toEqual({step:6,playing:false});
    s=reduceIqrPlayback(s,{type:'play',reducedMotion:false}); expect(s).toEqual({step:0,playing:true});
    s=reduceIqrPlayback(s,{type:'pause'}); expect(s.playing).toBe(false);
    s=reduceIqrPlayback({step:5,playing:true},{type:'tick'}); expect(s).toEqual({step:6,playing:false});
    expect(reduceIqrPlayback(s,{type:'next'}).step).toBe(6);
    expect(reduceIqrPlayback(s,{type:'reset'})).toEqual({step:0,playing:false});
  });
  it('disables autoplay under reduced motion, stops ongoing play and preserves manual navigation', () => {
    expect(reduceIqrPlayback({step:2,playing:false},{type:'play',reducedMotion:true})).toEqual({step:2,playing:false});
    expect(reduceIqrPlayback({step:2,playing:true},{type:'reduce'})).toEqual({step:2,playing:false});
    expect(reduceIqrPlayback({step:2,playing:false},{type:'next'})).toEqual({step:3,playing:false});
    const markup = renderToStaticMarkup(React.createElement(IqrControls,{lang:'en',state:{step:2,playing:false},reducedMotion:true,dispatch:()=>{},onPlay:()=>{}}));
    expect(markup).toContain('Autoplay is disabled');
    expect(markup).toMatch(/disabled=""[^>]*>Play animation/);
    expect(markup).toMatch(/<button type="button">Next<\/button>/);
  });
  it('provides localised SSR, semantic progress, labeled regions and non-color-only target indications', () => {
    for (const lang of ['en','zh'] as const) {
      const p = make('raw', '5 1 3', {lang});
      const markup = renderToStaticMarkup(React.createElement(IqrPlayer,p));
      expect(markup).toContain('<progress');
      expect(markup).toContain('aria-valuetext');
      expect(markup).toContain('aria-live="polite"');
      expect(markup).toContain('aria-label=');
      for (const text of lang === 'en' ? ['Previous','Next','Reset','Jump to result','Animation progress'] : ['上一步','下一步','重設','跳到結果','動畫進度']) expect(markup).toContain(text);
      expect(stage(p,4)).toContain('Q1');
    }
  });
  it('keeps the persistent live message short and outside the complete table and sequence', () => {
    const p = make('frequency', Array.from({length:1000}, (_, i) => `${i + 1},1`).join(';'));
    const markup = renderToStaticMarkup(React.createElement(IqrPlayer, p));
    const announcement = markup.match(/<div class="iqr-sr-only" aria-live="polite" aria-atomic="true">[\s\S]*?<\/div>/)?.[0];
    expect(announcement).toBeDefined();
    expect(announcement).toContain('Prepare the data');
    expect(announcement).not.toContain('<table');
    expect(markup.indexOf(announcement!)).toBeLessThan(markup.indexOf('<table'));
    expect(markup).toContain('<table');
    for (const index of [0,1,2,3,4,5,6]) {
      const message = live(p, index);
      expect(message.length).toBeLessThan(1000);
      expect(message).not.toContain('<table');
      expect(message).not.toContain('iqr-number-line');
      expect(message).not.toContain('iqr-row-summary');
      expect(message).toContain(generateIqrSteps(p).steps[index].title);
    }
    expect(live(p, 2)).toContain('Q2 position 500 has value 500');
    expect(live(p, 2)).toContain('Q2 position 501 has value 501');
    expect(live(p, 2)).toContain('Q2 value = 1001/2');
    const grouped = make('interval', '0,10,1;10,20,3');
    expect(live(grouped, 4)).toContain('pn = 1');
    expect(live(grouped, 4)).toContain('Q1 estimate = 10');
    expect(live(grouped, 4)).toContain('shared boundary');
  });
  it('makes input and ordered scrollable sequences keyboard-focusable labeled regions', () => {
    for (const lang of ['en','zh'] as const) {
      const p = make('raw', '3 1 2', {lang});
      for (const index of [0,1]) {
        const markup = stage(p, index);
        const label = lang === 'en' ? index === 0 ? 'Input sequence, scrollable' : 'Ordered sequence, scrollable' : index === 0 ? '原輸入數列，可捲動' : '排序後數列，可捲動';
        expect(markup).toContain(`<div class="iqr-number-line" role="region" tabindex="0" aria-label="${label}">`);
      }
    }
  });
  it('all generated formulas are valid exact KaTeX', () => {
    const examples = [make('raw','1 2 3 4 5'),make('raw','9'),make('raw','0.1 0.2 0.7 1.3'),make('frequency','-2,2;0,0;3,2'),make('interval','0,10,2;10,20,6;20,30,2'),make('interval','0,10,1;10,12,0;20,30,3')];
    for (const example of examples) for (const s of generateIqrSteps(example).steps) for (const formula of s.formulas) {
      expect(() => katex.renderToString(formula,{throwOnError:true,strict:'ignore'}),formula).not.toThrow();
    }
  });
});

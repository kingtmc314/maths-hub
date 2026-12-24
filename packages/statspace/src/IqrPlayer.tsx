import { useCallback, useEffect, useMemo, useReducer } from 'react';
import katex from 'katex';
import {
  add, compare, div, formatDecimalApprox, formatLatex, isIntegerRational, mul,
  rational, sub, toNumber, valueAtOrderStatistic,
  type Dataset, type DiscreteDataset, type IntervalDataset, type IntervalRow, type Rational, type Summary,
} from './math';
import type { Language } from './topics';
import { prefersReducedMotion, useReducedMotion } from './useReducedMotion';
import './iqr-player.css';

export interface IqrPlayerProps {
  lang: Language;
  /** The currently active dataset and its matching summary, including any transformation. */
  data: Dataset;
  s: Summary;
  inclusive: boolean;
  /** Transformed input order for raw datasets only. */
  rawValues: Rational[];
}

type Quartile = 'q2' | 'q1' | 'q3';
export type IqrStepId = 'prepare' | 'sort' | 'q2' | 'halves' | 'q1' | 'q3' | 'result';
export interface IqrTarget { quartile: Quartile; position: number; value: Rational }
export interface IqrGroupedTarget {
  quartile: Quartile;
  target: Rational;
  rowIndex: number;
  before: number;
  row: IntervalRow;
  width: Rational;
  /** A gap is defined by consecutive nonempty classes, across any empty classes. */
  nextIndex: number | null;
  plateau: boolean;
  /** pn is at the cumulative end and the next nonempty class touches it. */
  touchingBoundary: boolean;
}
export interface IqrStep {
  id: IqrStepId;
  title: string;
  description: string;
  formulas: string[];
  targets: IqrTarget[];
  grouped: IqrGroupedTarget | null;
}
export interface IqrModel {
  steps: IqrStep[];
  /** 1-based inclusive ranges; an empty range has start > end. */
  lower: { start: number; end: number };
  upper: { start: number; end: number };
  rawOrderValid: boolean;
}

const f = formatLatex;
const paren = (value: Rational) => `\\left(${f(value)}\\right)`;
const qTex: Record<Quartile, string> = { q2: 'Q_2', q1: 'Q_1', q3: 'Q_3' };
const qLabel: Record<Quartile, string> = { q2: 'Q2', q1: 'Q1', q3: 'Q3' };
const intervalTex = (row: IntervalRow) => `${row.lowerInclusive ? '[' : '('}${f(row.lower)},\\,${f(row.upper)}${row.upperInclusive ? ']' : ')'}`;
const valueFor = (s: Summary, q: Quartile) => q === 'q2' ? s.median : q === 'q1' ? s.q1 : s.q3;
const posFor = (s: Summary, q: Quartile) => q === 'q2' ? s.positions.median : s.positions[q];
const quantileFraction: Record<Quartile, [number, number]> = { q2: [1, 2], q1: [1, 4], q3: [3, 4] };

function valWithApprox(v: Rational): string {
  return isIntegerRational(v) ? f(v) : `${f(v)}\\approx ${formatDecimalApprox(toNumber(v))}`;
}

/** Locate pn exactly, using the same boundary and full-gap convention as math.ts. */
export function locateIqrGroup(data: IntervalDataset, quartile: Quartile): IqrGroupedTarget {
  const [num, den] = quantileFraction[quartile];
  const target = rational(BigInt(data.n) * BigInt(num), den);
  let before = 0;
  for (let index = 0; index < data.intervals.length; index++) {
    const row = data.intervals[index];
    const atEnd = compare(target, rational(before + row.frequency));
    if (row.frequency > 0 && atEnd <= 0) {
      const candidate = data.intervals.findIndex((next, i) => i > index && next.frequency > 0);
      const plateau = atEnd === 0 && candidate !== -1 && compare(row.upper, data.intervals[candidate].lower) < 0;
      const touchingBoundary = atEnd === 0 && candidate !== -1 && compare(row.upper, data.intervals[candidate].lower) === 0;
      return { quartile, target, rowIndex: index, before, row, width: sub(row.upper, row.lower), nextIndex: plateau ? candidate : null, plateau, touchingBoundary };
    }
    before += row.frequency;
  }
  throw new Error('Cannot locate a quantile in an empty grouped dataset.');
}

/** Include all required positions when abbreviating a large ordered sequence. */
export function visibleIqrIndices(n: number, requiredPositions: readonly number[]): number[] {
  if (n <= 60) return Array.from({ length: n }, (_, i) => i);
  const indices = new Set<number>();
  for (let i = 0; i < Math.min(8, n); i++) indices.add(i);
  for (let i = Math.max(0, n - 8); i < n; i++) indices.add(i);
  for (const position of requiredPositions) {
    for (let offset = -1; offset <= 1; offset++) {
      const i = position - 1 + offset;
      if (i >= 0 && i < n) indices.add(i);
    }
  }
  return [...indices].sort((a, b) => a - b);
}

function orderedRawIsValid(data: Dataset, rawValues: Rational[]): boolean {
  if (data.kind !== 'raw') return true;
  if (rawValues.length !== data.n) return false;
  const ordered = [...rawValues].sort(compare);
  return ordered.every((v, i) => compare(v, data.sorted[i]) === 0);
}

function discreteTargets(data: Dataset, s: Summary, q: Quartile): IqrTarget[] {
  if (data.kind === 'interval') return [];
  const discrete = data as DiscreteDataset;
  return posFor(s, q).map(position => ({ quartile: q, position, value: valueAtOrderStatistic(discrete, position) }));
}

function discreteFormula(data: Dataset, s: Summary, q: Quartile): string[] {
  if (data.kind === 'interval') return [];
  const discrete = data as DiscreteDataset;
  const positions = posFor(s, q);
  const value = valueFor(s, q);
  if (!positions.length || !value) return [];
  const pos = positions.map(p => `x_{(${p})}`).join(',\\quad ');
  if (positions.length === 1) return [`${qTex[q]}=${pos}=${valWithApprox(value)}`];
  const [a, b] = positions.map(p => valueAtOrderStatistic(discrete, p));
  return [`${qTex[q]}=\\frac{x_{(${positions[0]})}+x_{(${positions[1]})}}{2}=\\frac{${f(a)}+${paren(b)}}{2}=${valWithApprox(value)}`];
}

/** Calculate local middle positions, then translate them into the ordered list. */
function positionFormulas(data: Dataset, s: Summary, q: Quartile, lowerEnd: number, upperStart: number): string[] {
  if (data.kind === 'interval') return [];
  const offset = q === 'q3' ? upperStart - 1 : 0;
  const k = q === 'q2' ? data.n : q === 'q1' ? lowerEnd : data.n - offset;
  if (!k) return ['k=0'];
  const local = k % 2 ? [(k + 1) / 2] : [k / 2, k / 2 + 1];
  const selection = k % 2
    ? `k=${k},\\quad \\frac{k+1}{2}=\\frac{${k}+1}{2}=${local[0]}`
    : `k=${k},\\quad \\frac{k}{2}=${local[0]},\\quad \\frac{k}{2}+1=${local[1]}`;
  const global = posFor(s, q).join(',\\;');
  return [selection, `\\operatorname{pos}=\\left(${local.join(',\\;')}\\right)+${offset}=\\left(${global}\\right)`];
}

function groupedFormulas(data: IntervalDataset, s: Summary, q: Quartile, g: IqrGroupedTarget): string[] {
  const [num, den] = quantileFraction[q];
  const result = valueFor(s, q)!;
  const lead = `p=\\frac{${num}}{${den}},\\quad n=${data.n},\\quad pn=\\frac{${num}}{${den}}\\times ${data.n}=${f(g.target)}`;
  const parameters = `L=${f(g.row.lower)},\\quad F=${g.before},\\quad f=${g.row.frequency},\\quad w=${f(g.row.upper)}-${paren(g.row.lower)}=${f(g.width)}`;
  if (g.plateau && g.nextIndex !== null) {
    const next = data.intervals[g.nextIndex];
    return [lead, parameters, `${qTex[q]}\\approx\\frac{${f(g.row.upper)}+${paren(next.lower)}}{2}=${valWithApprox(result)}`];
  }
  return [lead, parameters, `${qTex[q]}\\approx L+\\frac{pn-F}{f}w=${f(g.row.lower)}+\\frac{${f(g.target)}-${g.before}}{${g.row.frequency}}\\times${paren(g.width)}=${valWithApprox(result)}`];
}

/** Generate every stage from the current dataset and the authoritative summary. */
export function generateIqrSteps(props: IqrPlayerProps): IqrModel {
  const { lang, data, s, inclusive, rawValues } = props;
  const t = (zh: string, en: string) => lang === 'zh' ? zh : en;
  const middle = Math.floor(data.n / 2);
  const lower = { start: 1, end: middle + (inclusive && data.n % 2 === 1 ? 1 : 0) };
  const upper = { start: middle + (!inclusive && data.n % 2 === 1 ? 1 : 0) + 1, end: data.n };
  const isGrouped = data.kind === 'interval';
  const qStep = (q: Quartile): IqrStep => {
    const grouped = data.kind === 'interval' ? locateIqrGroup(data, q) : null;
    const name = qLabel[q];
    const positions = posFor(s, q);
    const desc = grouped
      ? grouped.plateau
        ? t(`${name} 的 pn 剛好落在平坦空隙；跳過零頻數組，取前後非空組之間整個空隙的中點。這是估計值。`, `${name}: pn falls on a flat gap. Skip zero-frequency classes and take the midpoint of the entire gap between the two nonempty classes. This is an estimate.`)
        : grouped.touchingBoundary
          ? t(`${name} 的 pn 剛好達前一非空組的累積頻數終點，估計值為兩組共用組界；這不表示某個真實觀察值屬於前一組。`, `${name}: pn reaches the cumulative-frequency end of the preceding nonempty class; the estimated value is the shared boundary. This does not imply that an actual observation belongs to the preceding class.`)
          : t(`${name} 的 pn 對應下表突出的非空組。假設組內均勻分布，以組界和頻數內插；這是估計值。`, `${name}: pn identifies the highlighted nonempty class. Interpolate using the class boundaries and frequencies, assuming a uniform distribution within the class; this is an estimate.`)
      : !positions.length
        ? t(`${name} 的半組為空，沒有位置或四分位數。`, `${name} has an empty half, so its position and quartile do not exist.`)
        : positions.length === 2
          ? t(`${name} 的目標是排序後第 ${positions.join(' 和第 ')} 項；序號不是數值，讀出兩項的值再求平均。`, `${name} uses ordered positions ${positions.join(' and ')}. Positions are indices, not values: read the two values and average them.`)
          : t(`${name} 的目標是排序後第 ${positions[0]} 項；序號不是數值，讀出該項的值。`, `${name} uses ordered position ${positions[0]}. The position is an index, not the value; read its value.`);
    return {
      id: q,
      title: q === 'q2' ? t('先找整組中位數 Q2', 'First find the overall median Q2') : q === 'q1' ? (isGrouped ? t('按 1/4 n 估計 Q1', 'Estimate Q1 at 1/4 n') : t('找下半組的 Q1', 'Find Q1 of the lower half')) : (isGrouped ? t('按 3/4 n 估計 Q3', 'Estimate Q3 at 3/4 n') : t('找上半組的 Q3', 'Find Q3 of the upper half')),
      description: desc,
      formulas: grouped ? groupedFormulas(data as IntervalDataset, s, q, grouped) : [...positionFormulas(data, s, q, lower.end, upper.start), ...discreteFormula(data, s, q)],
      targets: discreteTargets(data, s, q), grouped,
    };
  };
  const range = (r: { start: number; end: number }) => r.start > r.end ? t('空', 'empty') : `${r.start}–${r.end}`;
  const halfDescription = isGrouped
    ? t('已先估計 Q2。組內個別觀察值未知，不能真的把數值分半；Q1 和 Q3 分別按 1/4 n 和 3/4 n 獨立估計。', 'Q2 was estimated first. Individual observations in each class are unknown, so we cannot literally split the values into halves; Q1 and Q3 are estimated independently at 1/4 n and 3/4 n.')
    : t(`按整體排序分組：下半組位置 ${range(lower)}；上半組位置 ${range(upper)}。${data.n % 2 ? inclusive ? '奇數項時，整體中位數同時包含於兩半。' : '奇數項時，整體中位數排除於兩半。' : '偶數項時，兩半各有一半數據，不需包含或排除中位數。'}`,
      `Split the ordered list: lower positions ${range(lower)}; upper positions ${range(upper)}. ${data.n % 2 ? inclusive ? 'For odd n, include the overall median in both halves.' : 'For odd n, exclude the overall median from both halves.' : 'For even n, the halves have equal size; the include/exclude rule makes no difference.'}`);
  const resultFormula = s.q1 && s.q3 && s.iqr
    ? [`\\mathrm{IQR}${isGrouped ? '\\approx ' : '='}Q_3-Q_1=${f(s.q3)}-${paren(s.q1)}=${valWithApprox(s.iqr)}`] : [];
  const steps: IqrStep[] = [
    { id: 'prepare', title: t('準備資料', 'Prepare the data'), description: data.kind === 'raw' ? t('先看目前數據的原輸入次序；重複數值均逐項計算。', 'First inspect the current observations in input order; count every repeated value.') : isGrouped ? t('每列是一個組距和頻數 fᵢ，組內實際觀察值未知。', 'Each row is a class and its frequency fᵢ; actual observations inside classes are unknown.') : t('每個頻數 fᵢ 代表該數值出現的次數；相同數值已合併，零頻數列保留。', 'Frequency fᵢ is the number of occurrences; identical values are combined and zero-frequency rows are retained.'), formulas: [`n=${data.n}`], targets: [], grouped: null },
    { id: 'sort', title: t('由小至大排序', 'Sort from smallest to largest'), description: isGrouped ? t('按組界排列，並逐組累加頻數 F。不要把組中點當作真實觀察值。', 'Order by class boundaries and accumulate frequencies F. Do not treat class midpoints as actual observations.') : data.kind === 'raw' ? t('由小至大排列每一項；相同數值仍各佔一個序號。', 'Sort each observation; equal values still occupy separate positions.') : t('數值由小至大排列，依頻數 fᵢ 及累積頻數 F 確定每列涵蓋的排序序號。', 'Order values and use frequency fᵢ and cumulative frequency F to determine the positions covered by each row.'), formulas: [], targets: [], grouped: null },
    qStep('q2'),
    { id: 'halves', title: isGrouped ? t('理解組距估算', 'Understand grouped estimation') : t('分出上下半組', 'Split into lower and upper halves'), description: halfDescription, formulas: [], targets: [], grouped: null },
    qStep('q1'), qStep('q3'),
    { id: 'result', title: t('計算四分位距', 'Calculate the interquartile range'), description: s.iqr ? isGrouped ? t('用估計的 Q3 減去估計的 Q1，IQR 也是估計值。', 'Subtract estimated Q1 from estimated Q3; the IQR is also an estimate.') : t('用上四分位數 Q3 的值減去下四分位數 Q1 的值。', 'Subtract the value of the lower quartile Q1 from the upper quartile Q3.') : t('Q1 和 Q3 不存在，因此四分位距不適用。', 'Q1 and Q3 do not exist, so the interquartile range is unavailable.'), formulas: resultFormula, targets: [...discreteTargets(data, s, 'q1'), ...discreteTargets(data, s, 'q3')], grouped: null },
  ];
  return { steps, lower, upper, rawOrderValid: orderedRawIsValid(data, rawValues) };
}

/** Semantic identity resets the player immediately, even before effects run. */
export function iqrPlayerKey({ data, s, inclusive, lang, rawValues }: IqrPlayerProps): string {
  const key = (v: Rational | null) => v ? `${v.numerator}/${v.denominator}` : '-';
  const rows = data.kind === 'interval'
    ? data.intervals.map(r => [key(r.lower), key(r.upper), r.lowerInclusive, r.upperInclusive, r.frequency])
    : data.rows.map(r => [key(r.value), r.frequency]);
  return JSON.stringify([lang, inclusive, data.kind, data.n, rows, data.kind === 'raw' ? rawValues.map(key) : [], key(s.median), key(s.q1), key(s.q3), key(s.iqr), s.positions]);
}

export interface IqrPlaybackState { step: number; playing: boolean }
export type IqrAction = { type: 'play'; reducedMotion: boolean } | { type: 'pause' | 'next' | 'back' | 'reset' | 'result' | 'tick' | 'reduce' };
export const INITIAL_IQR_STATE: IqrPlaybackState = { step: 0, playing: false };
/** Pure control transitions; manual navigation is allowed even with reduced motion. */
export function reduceIqrPlayback(state: IqrPlaybackState, action: IqrAction): IqrPlaybackState {
  const last = 6;
  switch (action.type) {
    case 'play': return action.reducedMotion ? { ...state, playing: false } : { step: state.step === last ? 0 : state.step, playing: true };
    case 'pause': case 'reduce': return { ...state, playing: false };
    case 'next': return { step: Math.min(last, state.step + 1), playing: false };
    case 'back': return { step: Math.max(0, state.step - 1), playing: false };
    case 'reset': return INITIAL_IQR_STATE;
    case 'result': return { step: last, playing: false };
    case 'tick': return state.playing ? { step: Math.min(last, state.step + 1), playing: state.step + 1 < last } : state;
  }
}

function MathText({ tex, block = false }: { tex: string; block?: boolean }) {
  const html = useMemo(() => katex.renderToString(tex, { throwOnError: false, displayMode: block, strict: 'ignore' }), [tex, block]);
  return <span className="iqr-math" dangerouslySetInnerHTML={{ __html: html }} />;
}

function halfName(position: number, model: IqrModel): 'lower' | 'upper' | 'both' | '' {
  const low = position >= model.lower.start && position <= model.lower.end;
  const high = position >= model.upper.start && position <= model.upper.end;
  return low && high ? 'both' : low ? 'lower' : high ? 'upper' : '';
}

function Sequence({ props, model, stepIndex }: { props: IqrPlayerProps; model: IqrModel; stepIndex: number }) {
  const { data, s, rawValues, lang } = props;
  const t = (zh: string, en: string) => lang === 'zh' ? zh : en;
  if (data.kind !== 'raw') return null;
  if (stepIndex === 0 && !model.rawOrderValid) return <p className="iqr-note">{t('原輸入次序與目前數據不一致；請等待輸入同步。', 'Input order does not match the current data; waiting for synchronization.')}</p>;
  const original = stepIndex === 0;
  const values = original ? rawValues : data.sorted;
  const required = original ? [] : [...s.positions.median, ...s.positions.q1, ...s.positions.q3, model.lower.end, model.upper.start];
  const indices = visibleIqrIndices(data.n, required);
  const targets = model.steps[stepIndex].targets;
  return <>
    <p className="iqr-viz-caption">{original ? t('原輸入次序（不是排序位置）', 'Input order (not sorted ranks)') : t('排序後的序號與數值', 'Ordered positions and values')}</p>
    {targets.length > 0 && <div className="iqr-target-summary" aria-label={t('目標位置對應的數值', 'Target positions and values')}>
      {targets.map(target => <span key={`${target.quartile}-${target.position}`} className="iqr-target-chip">{qLabel[target.quartile]} · #{target.position} → <MathText tex={f(target.value)}/></span>)}
    </div>}
    <div className="iqr-number-line" role="region" tabIndex={0} aria-label={original ? t('原輸入數列，可捲動', 'Input sequence, scrollable') : t('排序後數列，可捲動', 'Ordered sequence, scrollable')}>
      {indices.map((i, j) => {
        const position = i + 1;
        const half = !original && stepIndex >= 3 ? halfName(position, model) : '';
        const selected = targets.filter(target => target.position === position);
        const markers = selected.map(target => qLabel[target.quartile]).join(' / ');
        const halfText = half === 'both' ? t('上下半', 'both halves') : half === 'lower' ? t('下半', 'lower') : half === 'upper' ? t('上半', 'upper') : '';
        return <span className="iqr-cell-group" key={i}>
          {j > 0 && i - indices[j - 1] > 1 && <span className="iqr-ellipsis" aria-label={t('中間項目省略', 'Intermediate positions omitted')}>…</span>}
          <span className={`iqr-cell ${half ? `iqr-${half}` : ''} ${selected.length ? 'iqr-selected' : ''}`}>
            <span className="iqr-position">{t(`第 ${position} 項`, `#${position}`)}</span>
            <span className="iqr-value"><MathText tex={f(values[i])}/></span>
            {(halfText || markers) && <span className="iqr-cell-tag">{[halfText, markers].filter(Boolean).join(' · ')}</span>}
          </span>
        </span>;
      })}
    </div>
    {data.n > 60 && <p className="iqr-note">{original ? t('原輸入次序僅顯示首尾；省略處以「…」標示。', 'Only the ends of the input order are shown; gaps are marked with “…”.') : t('資料較多，僅顯示首尾、分組邊界及所有所需位置；省略處以「…」標示。', 'For large datasets, only the ends, split boundaries and all required positions are shown; gaps are marked with “…”.')}</p>}
  </>;
}

function intersect(start: number, end: number, range: { start: number; end: number }): string | null {
  const a = Math.max(start, range.start), b = Math.min(end, range.end);
  return a <= b ? a === b ? `${a}` : `${a}–${b}` : null;
}

function DataTable({ props, model, stepIndex }: { props: IqrPlayerProps; model: IqrModel; stepIndex: number }) {
  const { data, lang } = props;
  const t = (zh: string, en: string) => lang === 'zh' ? zh : en;
  if (data.kind === 'raw') return null;
  const step = model.steps[stepIndex];
  let cumulative = 0;
  const grouped = data.kind === 'interval';
  const rows = data.rows.map((row, index) => {
    const before = cumulative;
    cumulative += row.frequency;
    return {
      row, index, before, cumulative,
      rowTargets: step.targets.filter(target => target.position > before && target.position <= cumulative),
      mainGroup: step.grouped?.rowIndex === index,
      nextGroup: step.grouped?.nextIndex === index,
    };
  });
  const selectedRows = rows.filter(({ rowTargets, mainGroup, nextGroup }) => rowTargets.length || mainGroup || nextGroup);
  return <>
    {selectedRows.length > 0 && <section className="iqr-row-summary" aria-label={t('目標列摘要', 'Target row summary')}>
      <h5>{t('目標列摘要', 'Target row summary')}</h5>
      <ul className="iqr-row-summary-list">{selectedRows.map(({ row, index, before, cumulative: end, rowTargets, mainGroup, nextGroup }) => <li className="iqr-row-summary-card" key={index}>
        <strong>{mainGroup ? `${qLabel[step.grouped!.quartile]} · ${t('目標組', 'target class')}` : nextGroup ? t('平坦空隙後的下一非空組', 'next nonempty class after the flat gap') : t('選中頻數列', 'Selected frequency row')}</strong>
        <dl>
          <div><dt>{grouped ? t('組界', 'Class boundaries') : t('數值', 'Value')}</dt><dd><MathText tex={'value' in row ? f(row.value) : intervalTex(row)}/></dd></div>
          <div><dt>{t('頻數', 'Frequency')}</dt><dd>{row.frequency}</dd></div>
          <div><dt>{t('前一累積頻數', 'Previous cumulative frequency')}</dt><dd>{before}</dd></div>
          <div><dt>{t('本列累積頻數', 'Row cumulative frequency')}</dt><dd>{end}</dd></div>
          {step.grouped ? <div><dt>pn</dt><dd><MathText tex={f(step.grouped.target)}/></dd></div> : <div><dt>{t('目標序號', 'Target positions')}</dt><dd>{rowTargets.map(target => `${qLabel[target.quartile]} #${target.position}`).join(', ')}</dd></div>}
        </dl>
      </li>)}</ul>
    </section>}
    <div className="iqr-table-scroll" role="region" tabIndex={0} aria-label={t('完整頻數表，可捲動', 'Complete frequency table, scrollable')}>
      <table className="iqr-table"><caption>{grouped ? t('按組界排列的組距及累積頻數', 'Classes ordered by boundary and cumulative frequency') : t('按數值排列的頻數及累積頻數', 'Values ordered with frequency and cumulative frequency')}</caption>
        <thead><tr><th scope="col">{grouped ? t('組距', 'Class') : t('數值', 'Value')}</th><th scope="col">{t('頻數', 'Frequency')}</th><th scope="col">{t('累積頻數', 'Cumulative frequency')}</th>{!grouped && <th scope="col">{t('排序序號', 'Ordered positions')}</th>}{!grouped && stepIndex >= 3 && <th scope="col">{t('半組所含的整體序號', 'Half membership (overall positions)')}</th>}<th scope="col">{t('目標', 'Target')}</th></tr></thead>
        <tbody>{rows.map(({ row, index, before, cumulative: end, rowTargets, mainGroup, nextGroup }) => {
          const low = row.frequency ? intersect(before + 1, end, model.lower) : null;
          const high = row.frequency ? intersect(before + 1, end, model.upper) : null;
          const label = 'value' in row ? f(row.value) : intervalTex(row);
          return <tr key={index} className={rowTargets.length || mainGroup || nextGroup ? 'iqr-table-selected' : ''}>
            <th scope="row"><MathText tex={label}/></th><td>{row.frequency}</td><td>{end}</td>
            {!grouped && <td>{row.frequency ? before + 1 === end ? `${end}` : `${before + 1}–${end}` : '—'}</td>}
            {!grouped && stepIndex >= 3 && <td>{[low && `${t('下', 'Lower')} ${low}`, high && `${t('上', 'Upper')} ${high}`].filter(Boolean).join('; ') || '—'}</td>}
            <td>{rowTargets.map(x => `${qLabel[x.quartile]} #${x.position}`).join(', ') || (mainGroup ? `${qLabel[step.grouped!.quartile]} · ${t('目標組', 'target')}` : nextGroup ? t('下一非空組', 'next nonempty') : '—')}</td>
          </tr>;
        })}</tbody>
      </table>
    </div>
    {!grouped && stepIndex >= 2 && <p className="iqr-note">{t('每個目標序號對應首次達到該序號的正頻數列；兩個序號可能跨兩列。零頻數不佔序號。', 'Each position maps to the first positive-frequency row whose cumulative count reaches it; two positions can cross rows. Zero-frequency rows occupy no positions.')}</p>}
  </>;
}

/** A stable, concise live region; detailed visualizations and formula markup stay outside it. */
export function IqrLiveRegion({ props, model, stepIndex }: { props: IqrPlayerProps; model: IqrModel; stepIndex: number }) {
  const { lang, data, s } = props;
  const t = (zh: string, en: string) => lang === 'zh' ? zh : en;
  const step = model.steps[stepIndex];
  const plain = (value: Rational) => value.denominator === 1n ? `${value.numerator}` : `${value.numerator}/${value.denominator}`;
  const targets = step.targets.map(target => t(`${qLabel[target.quartile]} 第 ${target.position} 項的值為 ${plain(target.value)}。`, `${qLabel[target.quartile]} position ${target.position} has value ${plain(target.value)}.`));
  const q = step.id === 'q2' || step.id === 'q1' || step.id === 'q3' ? step.id : null;
  const result = q ? valueFor(s, q) : step.id === 'result' ? s.iqr : null;
  const resultLabel = q ? qLabel[q] : 'IQR';
  return <div className="iqr-sr-only" aria-live="polite" aria-atomic="true">
    {step.title}. {step.description} {step.grouped && `pn = ${plain(step.grouped.target)}. `}{targets.join(' ')} {result && `${resultLabel} ${data.kind === 'interval' ? t('估計值', 'estimate') : t('的值', 'value')} = ${plain(result)}.`}
  </div>;
}

/** Separately renderable stage, useful for SSR and presentation tests. */
export function IqrStageView({ props, model, stepIndex }: { props: IqrPlayerProps; model: IqrModel; stepIndex: number }) {
  const { lang, data } = props;
  const t = (zh: string, en: string) => lang === 'zh' ? zh : en;
  const step = model.steps[stepIndex];
  return <div className="iqr-stage" key={`${step.id}`}>
    <h4 className="iqr-stage-title">{step.title}</h4>
    <p className="iqr-description">{step.description}</p>
    {data.kind !== 'interval' && stepIndex >= 3 && <p className="iqr-legend"><span className="iqr-legend-low">{t('下半', 'Lower half')}</span><span className="iqr-legend-high">{t('上半', 'Upper half')}</span><span className="iqr-legend-both">{t('同時屬於兩半', 'In both halves')}</span><span className="iqr-legend-target">{t('目標', 'Target')}</span></p>}
    <div className="iqr-visual"><Sequence props={props} model={model} stepIndex={stepIndex}/><DataTable props={props} model={model} stepIndex={stepIndex}/></div>
    {step.grouped && <p className="iqr-note">{t('L：選中組的下界；F：此組之前的累積頻數；f：此組頻數；w：組寬。', 'L: lower boundary of the selected class; F: cumulative frequency before it; f: class frequency; w: class width.')}</p>}
    {data.kind !== 'interval' && (step.id === 'q2' || step.id === 'q1' || step.id === 'q3') && <p className="iqr-note">{t('k 是整組或所選半組的項數；先找該範圍的局部中間位置，再加上此範圍之前的項數，得到整體排序的序號。', 'k is the size of the whole list or selected half. Find its local middle position(s), then add the number of observations before that range to obtain the ordered position(s).')}</p>}
    {step.formulas.map((tex, i) => <div className="iqr-formula" key={i}><MathText tex={tex} block /></div>)}
  </div>;
}

export function IqrControls({ lang, state, reducedMotion, dispatch, onPlay }: { lang: Language; state: IqrPlaybackState; reducedMotion: boolean; dispatch: (action: IqrAction) => void; onPlay: () => void }) {
  const t = (zh: string, en: string) => lang === 'zh' ? zh : en;
  return <>
    <div className="iqr-controls" role="group" aria-label={t('動畫控制', 'Animation controls')}>
      <button type="button" className="iqr-primary" disabled={reducedMotion} onClick={state.playing ? () => dispatch({ type: 'pause' }) : onPlay}>{state.playing ? t('暫停', 'Pause') : t('播放動畫', 'Play animation')}</button>
      <button type="button" disabled={state.step === 0} onClick={() => dispatch({ type: 'back' })}>{t('上一步', 'Previous')}</button>
      <button type="button" disabled={state.step === 6} onClick={() => dispatch({ type: 'next' })}>{t('下一步', 'Next')}</button>
      <button type="button" onClick={() => dispatch({ type: 'reset' })}>{t('重設', 'Reset')}</button>
      <button type="button" onClick={() => dispatch({ type: 'result' })}>{t('跳到結果', 'Jump to result')}</button>
    </div>
    {reducedMotion && <p className="iqr-note" role="status">{t('已依減少動態效果設定停用自動播放；仍可手動逐步瀏覽。', 'Autoplay is disabled because reduced motion is preferred; manual steps remain available.')}</p>}
  </>;
}

function IqrPlayerContent(props: IqrPlayerProps) {
  const { lang, data, s } = props;
  const t = (zh: string, en: string) => lang === 'zh' ? zh : en;
  const model = useMemo(() => generateIqrSteps(props), [props.lang, props.data, props.s, props.inclusive, props.rawValues]);
  const [state, dispatch] = useReducer(reduceIqrPlayback, INITIAL_IQR_STATE);
  const stopOnReduce = useCallback(() => dispatch({ type: 'reduce' }), []);
  const reducedMotion = useReducedMotion(stopOnReduce);
  useEffect(() => {
    if (!state.playing || reducedMotion) return;
    const timer = window.setTimeout(() => dispatch(prefersReducedMotion() ? { type: 'reduce' } : { type: 'tick' }), 2500);
    return () => window.clearTimeout(timer);
  }, [state.playing, state.step, reducedMotion]);
  const play = () => {
    const preference = prefersReducedMotion();
    dispatch({ type: 'play', reducedMotion: preference || reducedMotion });
  };
  const stepId = model.steps[state.step].id;
  // Always display final answers immediately — never hide behind "?". Highlight active step's card.
  const outputs: { key: Quartile | 'iqr'; label: string; value: Rational | null; active: boolean }[] = [
    { key: 'q2', label: 'Q2', value: s.median, active: stepId === 'q2' },
    { key: 'q1', label: 'Q1', value: s.q1, active: stepId === 'q1' },
    { key: 'q3', label: 'Q3', value: s.q3, active: stepId === 'q3' },
    { key: 'iqr', label: 'IQR', value: s.iqr, active: stepId === 'result' },
  ];
  return <section className="iqr-player" aria-label={t('四分位距位置動畫', 'Interquartile range position animation')} lang={lang === 'zh' ? 'zh-Hant' : 'en'}>
    <header className="iqr-header">
      <div>
        <h3>{t('一步一步找出四分位距', 'Find the IQR, step by step')}</h3>
        <p>{t('先 Q2，再 Q1、Q3，最後相減', 'Q2 first, then Q1 and Q3, then subtract')}</p>
      </div>
      <span className="iqr-step-count">{t('步驟', 'Step')} {state.step + 1} / {model.steps.length}</span>
    </header>
    <div className="iqr-body">
      <div className="iqr-results iqr-results-top" aria-label={data.kind === 'interval' ? t('估計結果', 'Estimated results') : t('計算結果', 'Results')}>
        {outputs.map(output => <div className={`iqr-result ${output.active ? 'iqr-result-active' : ''}`} key={output.key}>
          <span>{output.label}{data.kind === 'interval' ? t('（估計）', ' (est.)') : ''}</span>
          <strong>
            {output.value ? (
              <>
                <MathText tex={f(output.value)} />
                {!isIntegerRational(output.value) && <small className="iqr-approx"> ≈ {formatDecimalApprox(toNumber(output.value))}</small>}
              </>
            ) : t('不適用', 'Unavailable')}
          </strong>
        </div>)}
      </div>
      <progress className="iqr-progress" max={model.steps.length} value={state.step + 1} aria-label={t('動畫進度', 'Animation progress')} aria-valuetext={t(`步驟 ${state.step + 1}，共 ${model.steps.length} 步`, `Step ${state.step + 1} of ${model.steps.length}`)}/>
      <IqrLiveRegion props={props} model={model} stepIndex={state.step}/>
      <IqrStageView props={props} model={model} stepIndex={state.step}/>
      <IqrControls lang={lang} state={state} reducedMotion={reducedMotion} dispatch={dispatch} onPlay={play}/>
      <p className="iqr-note">{data.kind === 'interval' ? t('組距結果均為估計；pn 用於累積頻數 F，不代表已知的個別觀察值。', 'All grouped results are estimates; pn refers to cumulative frequency F, not a known individual observation.') : t('排序位置是序號，不是數值。偶數個目標項時，先讀出兩個數值再求平均。', 'An ordered position is an index, not a value. When there are two middle observations, average their values.')}</p>
    </div>
  </section>;
}

/** Keyed remount prevents old steps/results or an active timer leaking across inputs. */
export default function IqrPlayer(props: IqrPlayerProps) {
  return <IqrPlayerContent key={iqrPlayerKey(props)} {...props}/>;
}

import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw, Sigma } from 'lucide-react';
import katex from 'katex';
import {
  absRational, add, compare, div, formatDecimalApprox, formatLatex,
  formatLinearTransformLatex, isIntegerRational, isSqrtExactInteger, mul,
  parseRational, rational, sub, summary, toNumber, transformDataset,
  valueAtOrderStatistic, zScoreExact,
  type Dataset, type DiscreteDataset, type IntervalRow, type Rational, type Summary,
} from './math';
import type { Language, TopicId } from './topics';
import { prefersReducedMotion, useReducedMotion } from './useReducedMotion';
import './derivation.css';

export interface DerivationPlayerProps {
  lang: Language;
  topic: TopicId;
  /** For transform topics, always pass the original, untransformed input dataset. */
  data: Dataset;
  /** For transform topics, always pass the summary of that original dataset. */
  s: Summary;
  inclusive: boolean;
  zInput: string;
  operation: string;
  constant: string;
  offset: string;
}

export interface DerivationStep {
  title: string;
  description: string;
  /** Separate lines keep large datasets and long exact numbers scrollable. */
  formulas: string[];
}

const PAGE = 8;
const IQR_FULL_SCAN_LIMIT = 32;
const f = formatLatex;
const r = rational;
const paren = (x: Rational) => `\\left(${f(x)}\\right)`;
const smartParen = (x: Rational) => (x.numerator < 0n || x.denominator !== 1n) ? paren(x) : f(x);
const intervalLabel = (row: IntervalRow) => `${row.lowerInclusive ? '[' : '('}${f(row.lower)},\\,${f(row.upper)}${row.upperInclusive ? ']' : ')'}`;
const positiveRows = (data: Dataset) => data.rows.filter(row => row.frequency > 0);

function withApprox(val: Rational, approx: number): string {
  return isIntegerRational(val) ? f(val) : `${f(val)}\\approx ${formatDecimalApprox(approx)}`;
}

function withSqrtApprox(variance: Rational, sdLatex: string, sdApprox: number): string {
  return isSqrtExactInteger(variance) ? sdLatex : `${sdLatex}\\approx ${formatDecimalApprox(sdApprox)}`;
}

function formatLinearSub(a: Rational, xTex: string, b: Rational): string {
  const ca = rational(a.numerator, a.denominator);
  const cb = rational(b.numerator, b.denominator);
  if (ca.numerator === 0n) return f(cb);
  let term: string;
  if (ca.numerator === 1n && ca.denominator === 1n) term = xTex;
  else if (ca.numerator === -1n && ca.denominator === 1n) term = `-${xTex}`;
  else term = `${smartParen(ca)}\\times${xTex}`;
  if (cb.numerator === 0n) return term;
  if (cb.numerator > 0n) return `${term}+${f(cb)}`;
  return `${term}-${f(absRational(cb))}`;
}

/** Pure generator: all displayed arithmetic uses the same exact O(k) rational model as math.ts. */
export function generateDerivationSteps(props: DerivationPlayerProps): DerivationStep[] {
  const { lang, topic, data, s, inclusive, zInput, operation, constant, offset } = props;
  const t = (zh: string, en: string) => lang === 'zh' ? zh : en;
  const steps: DerivationStep[] = [];
  const push = (zh: string, en: string, descZh: string, descEn: string, formulas: string[] = []) => {
    steps.push({ title: t(zh, en), description: t(descZh, descEn), formulas });
  };
  const batches = <T,>(rows: readonly T[], build: (item: T, index: number) => string, zh: string, en: string, descZh: string, descEn: string) => {
    for (let start = 0; start < rows.length; start += PAGE) {
      const end = Math.min(start + PAGE, rows.length);
      push(`${zh} ${start + 1}–${end}`, `${en} ${start + 1}–${end}`, descZh, descEn, rows.slice(start, end).map((row, i) => build(row, start + i)));
    }
  };

  const iqrScan = (scan: readonly string[], focus: readonly number[], zh: string, en: string, descZh: string, descEn: string) => {
    if (scan.length <= IQR_FULL_SCAN_LIMIT) {
      batches(scan, line => line, zh, en, descZh, descEn);
      return;
    }
    const keep = new Set<number>();
    const addWindow = (index: number, radius: number) => {
      for (let i = Math.max(0, index - radius); i <= Math.min(scan.length - 1, index + radius); i++) keep.add(i);
    };
    for (let i = 0; i < Math.min(3, scan.length); i++) keep.add(i);
    for (let i = Math.max(0, scan.length - 2); i < scan.length; i++) keep.add(i);
    focus.forEach(index => addWindow(index, 2));
    let start = 0;
    while (start < scan.length) {
      const retained = keep.has(start);
      let end = start + 1;
      while (end < scan.length && keep.has(end) === retained) end++;
      if (retained) {
        for (let page = start; page < end; page += PAGE) {
          const pageEnd = Math.min(page + PAGE, end);
          push(`${zh} ${page + 1}–${pageEnd}`, `${en} ${page + 1}–${pageEnd}`, descZh, descEn, scan.slice(page, pageEnd));
        }
      } else {
        const count = end - start;
        push(`省略第 ${start + 1}–${end} 列`, `Omitted rows ${start + 1}–${end}`,
          `為方便閱讀省略 ${count} 列；目標位置附近的列仍會顯示，顯示的累積頻數 F 仍計入所有省略列。`,
          `${count} rows omitted for readability; rows near the target positions remain visible, and displayed cumulative frequencies F still include all omitted rows.`);
      }
      start = end;
    }
  };

  const rowValue = (row: Dataset['rows'][number]) => 'value' in row ? row.value : row.midpoint;
  const estimated = data.kind === 'interval';
  const rows = positiveRows(data);
  const classPrefix = t('\\text{組距 }', '\\text{class }');
  const classWord = t('\\text{組距}', '\\text{class}');

  const prep = () => {
    push('認識資料與 HKDSE 符號', 'Understand the data and HKDSE notation',
      estimated
        ? 'n 是總頻數，fᵢ 是各組頻數，mᵢ 是組中點，F 是累積頻數。組內實際觀察值未知；以組中點估算平均數和方差。頻數為 0 的列不影響計算。'
        : 'n 是總頻數（總項數），xᵢ 是數值，fᵢ 是對應頻數，F 是累積頻數；重複數值已合併，頻數為 0 的列不影響計算。',
      estimated
        ? 'n is the total frequency, fᵢ the class frequency, mᵢ the class midpoint, and F the cumulative frequency. Means and variances use the midpoint model. Zero-frequency rows do not contribute.'
        : 'n is the total frequency, xᵢ a value, fᵢ its frequency, and F cumulative frequency. Repeated values are combined; zero-frequency rows do not contribute.',
      [`n=\\sum f_i=${data.n}`]);
  };

  const mean = () => {
    batches(rows, row => {
      const value = rowValue(row);
      const midpoint = 'midpoint' in row ? `m_i=\\frac{${f(row.lower)}+${smartParen(row.upper)}}{2}=${f(value)},\\quad ` : `x_i=${f(value)},\\quad `;
      return `${midpoint}f_i=${row.frequency},\\quad f_i${estimated ? 'm_i' : 'x_i'}=${row.frequency}\\times ${smartParen(value)}=${f(mul(r(row.frequency), value))}`;
    }, '逐列計算加權值', 'Weighted values, rows',
    '每列先找數值（或組中點），再乘以頻數 fᵢ；每項均保留精確值。',
    'For each row find the value (or class midpoint), then multiply by its frequency fᵢ; every term is exact.');
    const total = mul(s.mean, r(data.n));
    push('加總並除以總頻數 n', 'Add and divide by total frequency n',
      estimated ? '將以上各列的 fᵢmᵢ 相加，再除以 n，所得平均數是組中點估計。' : '將以上各列的 fᵢxᵢ 相加，再除以總頻數 n。',
      estimated ? 'Add the fᵢmᵢ terms above and divide by n. This mean is a midpoint estimate.' : 'Add the fᵢxᵢ terms above and divide by total frequency n.',
      [
        `\\sum f_i${estimated ? 'm_i' : 'x_i'}=${f(total)}`,
        `\\bar{x}=\\frac{\\sum f_i${estimated ? 'm_i' : 'x_i'}}{n}=\\frac{${f(total)}}{${data.n}}=${withApprox(s.mean, s.meanApprox)}`,
      ]);
  };

  const variance = () => {
    batches(rows, row => {
      const value = rowValue(row);
      const deviation = sub(value, s.mean);
      const squared = mul(deviation, deviation);
      const weighted = mul(r(row.frequency), squared);
      return `${estimated ? 'm_i' : 'x_i'}=${f(value)},\\; f_i=${row.frequency}:\\quad ${smartParen(value)}-${smartParen(s.mean)}=${f(deviation)},\\quad ${row.frequency}\\times${paren(deviation)}^2=${row.frequency}\\times${smartParen(squared)}=${f(weighted)}`;
    }, '逐列計算平方離差', 'Squared deviations, rows',
    '離差 = 數值（或組中點）− 平均數；平方後乘頻數 fᵢ。',
    'Deviation = value (or midpoint) minus mean; square it and multiply by frequency fᵢ.');
    const sumSquares = mul(s.variance, r(data.n));
    const formulas = [
      `\\sum f_i(${estimated ? 'm_i' : 'x_i'}-\\bar{x})^2=${f(sumSquares)}`,
      `\\sigma^2=\\frac{\\sum f_i(${estimated ? 'm_i' : 'x_i'}-\\bar{x})^2}{n}=\\frac{${f(sumSquares)}}{${data.n}}=${withApprox(s.variance, s.varianceApprox)}`,
    ];
    if (s.sampleVariance !== null && s.sampleVarianceApprox !== null) {
      formulas.push(`s^2=\\frac{\\sum f_i(${estimated ? 'm_i' : 'x_i'}-\\bar{x})^2}{n-1}=\\frac{${f(sumSquares)}}{${data.n - 1}}=${withApprox(s.sampleVariance, s.sampleVarianceApprox)}`);
    }
    push('求總體方差 σ² 與樣本方差 s²', 'Find population variance σ² and sample variance s²',
      'HKDSE 卷一／二預設使用總體方差 σ²（分母為 n）；同時列出樣本方差 s²（分母為 n−1）以作比較。',
      'HKDSE Paper 1/2 default to population variance σ² (denominator n); sample variance s² (denominator n−1) is shown alongside for comparison.',
      formulas);
  };

  const sd = () => {
    const formulas = [
      `\\sigma=\\sqrt{\\sigma^2}=\\sqrt{${f(s.variance)}}=${withSqrtApprox(s.variance, s.sdLatex, s.sdApprox)}`,
    ];
    if (s.sampleVariance !== null && s.sampleSdLatex !== null && s.sampleSdApprox !== null) {
      formulas.push(`s=\\sqrt{s^2}=\\sqrt{${f(s.sampleVariance)}}=${withSqrtApprox(s.sampleVariance, s.sampleSdLatex, s.sampleSdApprox)}`);
    }
    push('方差開平方並有理化', 'Take the square root and simplify the radical',
      estimated
        ? '取非負平方根並化簡最簡根式與分母有理化；同時顯示約數。HKDSE 預設採用總體標準差 σ（除以 n），組距結果為組中點估計。'
        : '取非負平方根並化簡最簡根式與分母有理化，還原至原數據單位；HKDSE 預設採用總體標準差 σ（除以 n），樣本標準差 s（除以 n−1）並列參考。',
      estimated
        ? 'Take the non-negative square root, simplify & rationalize the radical, and show the decimal approximation. HKDSE defaults to population SD σ (divide by n); grouped values are midpoint estimates.'
        : 'Take the non-negative square root, simplify & rationalize the radical, and show the decimal approximation. HKDSE defaults to population SD σ (divide by n); sample SD s (divide by n−1) is shown alongside.',
      formulas);
  };

  const showMode = (d: Dataset, result: Summary) => {
    const observed = positiveRows(d);
    const max = Math.max(...observed.map(row => row.frequency));
    batches(observed, row => `${'value' in row ? `x_i=${f(row.value)}` : `${classPrefix}${intervalLabel(row)}`},\\quad f_i=${row.frequency}`,
      '比較各列頻數', 'Compare frequencies, rows', '只比較正頻數 fᵢ；每列列出數值（或組距）及其頻數。', 'Compare positive frequencies fᵢ; each row lists a value (or class) and its count.');
    push('找最大頻數', 'Find the maximum frequency',
      d.kind === 'interval' ? '按組頻數而非頻數密度選眾數組。不等組距時，最高頻數組未必是直方圖最高柱；無法確定精確眾數。' : '列出所有並列最高者；若多個不同數值的頻數全相同，依教學慣例視為無眾數。',
      d.kind === 'interval' ? 'Modal classes are selected by frequency, not frequency density. With unequal widths, the highest-frequency class need not be the tallest histogram bar; the exact mode is unknown.' : 'Include all ties at the maximum. If every distinct value has the same frequency, this app follows the no-mode convention.',
      [`f_{\\max}=${max}`]);
    const answers = d.kind === 'interval' ? result.modalIntervals.map(intervalLabel) : result.modes.map(f);
    if (!answers.length) {
      push('沒有眾數', 'No mode', '所有出現過的不同數值頻數相同，因此按本應用的慣例沒有眾數。', 'All observed distinct values have equal frequency, so the app’s convention gives no mode.');
    } else {
      batches(answers, (answer, i) => `${d.kind === 'interval' ? classWord : 'x'}_{${i + 1}}=${answer}`,
        d.kind === 'interval' ? '眾數組' : '眾數', d.kind === 'interval' ? 'Modal classes' : 'Modes',
        '每一項均達到最大頻數；並列項全部保留。', 'Every listed item reaches the maximum frequency; all ties are retained.');
    }
  };

  const median = () => {
    if (data.kind !== 'interval') {
      const discrete = data as DiscreteDataset;
      const positions = s.positions.median;
      const odd = discrete.n % 2 === 1;
      push('先找整體中位數 Q₂', 'First locate the overall median Q₂',
        odd ? '將全部實際觀察值由小至大排序，n 為奇數，取正中間一項；位置從 1 開始。' : '將全部實際觀察值由小至大排序，n 為偶數，取中間兩項；位置從 1 開始。',
        odd ? 'Sort all actual observations in ascending order. n is odd, so take the single middle observation; positions start at 1.' : 'Sort all actual observations in ascending order. n is even, so take the two middle observations; positions start at 1.',
        odd
          ? [`n=${discrete.n},\\quad \\frac{n+1}{2}=\\frac{${discrete.n}+1}{2}=${positions[0]}`, t(`\\text{中位數位置}=${positions[0]}`, `\\text{median position}=${positions[0]}`)]
          : [`n=${discrete.n},\\quad \\frac{n}{2}=\\frac{${discrete.n}}{2}=${positions[0]},\\quad \\frac{n}{2}+1=${positions[1]}`, t(`\\text{中位數位置}=(${positions.join(',\\,')})`, `\\text{median positions}=(${positions.join(',\\,')})`)]);
      let cumulative = 0;
      const focus: number[] = [];
      const scan = discrete.rows.map((row, index) => {
        const prior = cumulative;
        cumulative += row.frequency;
        if (positions.some(position => prior < position && position <= cumulative)) focus.push(index);
        const covered = row.frequency > 0
          ? t(`\\text{位置 }[${prior + 1},${cumulative}]`, `\\text{positions }[${prior + 1},${cumulative}]`)
          : t('\\text{無位置}', '\\text{no positions}');
        return `x_i=${f(row.value)},\\quad f_i=${row.frequency},\\quad F=${prior}+${row.frequency}=${cumulative},\\quad ${covered}`;
      });
      iqrScan(scan, focus, '按排序累加頻數 F', 'Sorted values and cumulative frequencies F, rows',
        '各列按實際數值遞增排列；累積頻數 F 表示到該數值為止的總項數。零頻數不佔任何位置。',
        'Rows are sorted by actual value; cumulative frequency F counts observations up to that row. A zero-frequency row occupies no positions.');
      let before = 0;
      const located: string[] = [];
      for (const row of discrete.rows) {
        const end = before + row.frequency;
        for (const position of positions) if (before < position && position <= end) {
          located.push(`${before}<${position}\\le ${end},\\quad x_{(${position})}=${f(row.value)}`);
        }
        before = end;
      }
      push('用累積頻數 F 定位 Q₂', 'Locate Q₂ using cumulative frequencies F',
        '目標位置大於前一累積頻數 F，且不超過本列累積頻數時，便取該列實際數值。',
        'A target position takes the actual value of the row whose previous cumulative frequency F is smaller and current F is at least that position.', located);
      const posVals = positions.map(p => valueAtOrderStatistic(discrete, p));
      const terms = positions.map((position, i) => `x_{(${position})}=${f(posVals[i])}`);
      const expression = positions.length === 1
        ? withApprox(s.median, toNumber(s.median))
        : `\\frac{${f(posVals[0])}+${smartParen(posVals[1])}}{2}=${withApprox(s.median, toNumber(s.median))}`;
      push('求整體中位數 Q₂', 'Calculate the overall median Q₂',
        odd ? '取排序後正中間的實際觀察值。' : '將排序後中間兩個實際觀察值相加再除以 2；保留精確分數。',
        odd ? 'Take the actual observation at the middle sorted position.' : 'Add the two middle actual observations and divide by 2, retaining the exact fraction.',
        [...terms, `Q_2=${expression}`]);
      return;
    }

    const target = div(r(data.n), r(2));
    push('先找組距中位數 Q₂', 'First locate the grouped median Q₂',
      'Q₂、Q₁、Q₃ 各自按累積頻數 F 估計；組內個別觀察值未知。先以 pn = n/2 定位 Q₂，再作組內線性內插。',
      'Q₂, Q₁ and Q₃ are each estimated from cumulative frequencies F. Individual observations within classes are unknown. First locate Q₂ at pn = n/2, then interpolate.',
      [`n=${data.n},\\quad p=\\frac{1}{2},\\quad pn=\\frac{n}{2}=\\frac{${data.n}}{2}=${f(target)}`]);
    let before = 0;
    for (let i = 0; i < data.intervals.length; i++) {
      const row = data.intervals[i];
      const end = before + row.frequency;
      if (row.frequency > 0 && compare(target, r(end)) <= 0) {
        const nextIndex = data.intervals.findIndex((item, index) => index > i && item.frequency > 0);
        const next = nextIndex < 0 ? undefined : data.intervals[nextIndex];
        const plateau = compare(target, r(end)) === 0 && next && compare(row.upper, next.lower) < 0;
        let running = 0;
        const lastTarget = plateau ? nextIndex : i;
        const scanEnd = lastTarget + 1 > IQR_FULL_SCAN_LIMIT ? Math.min(data.intervals.length, lastTarget + 3) : lastTarget + 1;
        const scan = data.intervals.slice(0, scanEnd).map(item => {
          const previous = running;
          running += item.frequency;
          return `${classPrefix}${intervalLabel(item)},\\quad f_i=${item.frequency},\\quad F=${previous}+${item.frequency}=${running}`;
        });
        iqrScan(scan, plateau ? [i, nextIndex] : [i], '逐組累加頻數 F 以找 Q₂', 'Cumulative frequencies F for Q₂, classes',
          '按組距次序累加頻數 fᵢ 得累積頻數 F，找首個涵蓋目標的非空組；若有平坦空隙，顯示相關零頻數組及下一個非空組。',
          'Add frequencies fᵢ in class order to get cumulative frequency F and find the first nonempty class reaching the target; for a flat gap, show relevant empty classes and the next nonempty class.');
        push('用累積頻數 F 定位 Q₂ 的組距', 'Locate the class for Q₂ using cumulative frequencies F',
          'F 是本組之前的累積頻數，f 是本組頻數；目標大於 F 且不超過 F+f。',
          'F is the cumulative frequency before this class and f is its frequency; the target exceeds F and is at most F+f.',
          [`${classPrefix}${intervalLabel(row)},\\quad F=${before},\\quad f=${row.frequency},\\quad F+f=${end}`, `${before}<pn=${f(target)}\\le ${end}`]);
        if (plateau && next) {
          push('Q₂ 落在平坦空隙', 'Q₂ lies on a flat gap',
            '目標恰為本非空組的累積頻數終點；下一非空組與本組有空隙。依本應用慣例取整個空隙兩端的中點作估計。',
            'The target equals the end of this nonempty class and the next nonempty class is separated by a gap. By convention, estimate using the midpoint of the entire gap.',
            [
              `${t('\\text{下一非空組 }', '\\text{next nonempty class }')}${intervalLabel(next)},\\quad U_1=${f(row.upper)},\\quad L_2=${f(next.lower)}`,
              `Q_2=\\frac{${f(row.upper)}+${smartParen(next.lower)}}{2}=${withApprox(s.median, toNumber(s.median))}`,
            ]);
        } else {
          const width = sub(row.upper, row.lower);
          const within = div(sub(target, r(before)), r(row.frequency));
          push('在組內線性內插 Q₂', 'Interpolate Q₂ within the class',
            '假設組內均勻分佈：以下組界 L 加上組內比例 (pn−F)/f 乘以組寬 w；所得只是估計。',
            'Assume a uniform distribution within the class: add the within-class fraction (pn−F)/f times width w to lower boundary L. The result is an estimate.',
            [
              `L=${f(row.lower)},\\quad U=${f(row.upper)},\\quad w=U-L=${f(row.upper)}-${smartParen(row.lower)}=${f(width)}`,
              `\\frac{pn-F}{f}=\\frac{${f(target)}-${before}}{${row.frequency}}=${f(within)}`,
              `Q_2=L+\\frac{pn-F}{f}\\times w=${f(row.lower)}+${smartParen(within)}\\times${smartParen(width)}=${withApprox(s.median, toNumber(s.median))}`,
            ]);
        }
        return;
      }
      before = end;
    }
  };

  const quartile = (which: 'q1' | 'q3') => {
    const label = which === 'q1' ? 'Q_1' : 'Q_3';
    const value = s[which];
    if (data.kind !== 'interval') {
      const discrete = data as DiscreteDataset;
      const positions = s.positions[which];
      push(which === 'q1' ? '尋找下四分位數 Q₁' : '尋找上四分位數 Q₃', which === 'q1' ? 'Locate the lower quartile Q₁' : 'Locate the upper quartile Q₃',
        `資料先按大小排列。${discrete.n % 2 ? (inclusive ? '奇數項時，兩半均包含整體中位數。' : '奇數項時，兩半均排除整體中位數。') : '偶數項時平分成兩半。'}在相應半組取中位數。`,
        `Sort the observations. ${discrete.n % 2 ? (inclusive ? 'With odd n, both halves include the overall median.' : 'With odd n, both halves exclude the overall median.') : 'With even n, split into equal halves.'} Take the median of the relevant half.`,
        [`n=${discrete.n}`]);
      const middle = Math.floor(discrete.n / 2);
      const lowerEnd = middle + (inclusive && discrete.n % 2 === 1 ? 1 : 0);
      const upperStart = middle + (!inclusive && discrete.n % 2 === 1 ? 1 : 0);
      const start = which === 'q1' ? 1 : upperStart + 1;
      const end = which === 'q1' ? lowerEnd : discrete.n;
      const length = Math.max(0, end - start + 1);
      if (length) {
        const local = length % 2 ? [Math.floor(length / 2) + 1] : [length / 2, length / 2 + 1];
        push('找半組的中間位置', 'Find the middle of the half',
          '半組起訖序號為 a、b；先找半組局部中間位置，再加上前置偏移量得整體排序位置。',
          'Half and overall positions are both one-based; find the local middle of the half and translate it to the overall ordered position.',
          [
            t(`[\\text{起},\\text{訖}]=[${start},${end}],\\quad k=${end}-${start}+1=${length}`, `[\\text{start},\\text{end}]=[${start},${end}],\\quad k=${end}-${start}+1=${length}`),
            t(`\\text{局部位置}=(${local.join(',\\,')}),\\quad \\text{整體位置}=(${local.join(',\\,')})+${start - 1}=(${positions.join(',\\,')})`,
              `\\text{local middle}=(${local.join(',\\,')}),\\quad \\text{overall position}=(${local.join(',\\,')})+${start - 1}=(${positions.join(',\\,')})`),
          ]);
      }
      if (!value || positions.length === 0) {
        push('四分位數不可用', 'Quartile unavailable', '所選方法下此半組沒有數據，不能求出四分位數。', 'The relevant half is empty under this convention, so the quartile is unavailable.');
        return;
      }
      let cumulative = 0;
      const located: string[] = [];
      const scan: string[] = [];
      const fullScan: string[] = [];
      const focus: number[] = [];
      for (const [index, row] of discrete.rows.entries()) {
        const prior = cumulative;
        cumulative += row.frequency;
        const line = `x_i=${f(row.value)},\\quad f_i=${row.frequency},\\quad F=${prior}+${row.frequency}=${cumulative}`;
        fullScan.push(line);
        if (prior < Math.max(...positions) && row.frequency > 0) {
          scan.push(line);
        }
        for (const position of positions) if (prior < position && position <= cumulative) {
          located.push(`${prior}<${position}\\le ${cumulative},\\quad x_{(${position})}=${f(row.value)},\\quad f_i=${row.frequency}`);
          focus.push(index);
        }
      }
      const scanEnd = Math.min(fullScan.length, Math.max(...focus) + 3);
      const displayedScan = scanEnd > IQR_FULL_SCAN_LIMIT ? fullScan.slice(0, scanEnd) : scan;
      iqrScan(displayedScan, focus, '逐列累加頻數 F', 'Cumulative frequency F, rows',
        '按數值由小至大累加頻數 fᵢ 得累積頻數 F，直到涵蓋所需位置。',
        'Add frequencies fᵢ in ascending value order to obtain F until target positions are covered.');
      push('用累積頻數 F 定位', 'Locate using cumulative frequencies F',
        '位置大於前一累積頻數 F 且不超過本列累積頻數時，取本列數值。',
        'A position belongs to a row when it exceeds the previous cumulative frequency F and is at most the current F.', located);
      const posVals = positions.map(p => valueAtOrderStatistic(discrete, p));
      const terms = positions.map((p, i) => `x_{(${p})}=${f(posVals[i])}`);
      const expression = positions.length === 1
        ? withApprox(value, toNumber(value))
        : `\\frac{${f(posVals[0])}+${smartParen(posVals[1])}}{2}=${withApprox(value, toNumber(value))}`;
      push('讀取位置上的數值', 'Read the values at those positions',
        positions.length === 2 ? '位置是由小至大排列後的序號；將兩個位置的數值求平均。' : '位置是由小至大排列後的序號；取該位置的數值。',
        positions.length === 2 ? 'Positions index the sorted observations; average the two values, not the positions.' : 'The position indexes the sorted observations; read the value there.',
        [...terms, `${label}=${expression}`]);
      return;
    }

    const numerator = which === 'q1' ? 1 : 3;
    const target = div(mul(r(data.n), r(numerator)), r(4));
    let before = 0;
    for (let i = 0; i < data.intervals.length; i++) {
      const row = data.intervals[i];
      const end = before + row.frequency;
      if (row.frequency > 0 && compare(target, r(end)) <= 0) {
        const nextIndex = data.intervals.findIndex((item, index) => index > i && item.frequency > 0);
        const next = nextIndex < 0 ? undefined : data.intervals[nextIndex];
        const plateau = compare(target, r(end)) === 0 && next && compare(row.upper, next.lower) < 0;
        let running = 0;
        const lastTarget = plateau ? nextIndex : i;
        const scanEnd = lastTarget + 1 > IQR_FULL_SCAN_LIMIT ? Math.min(data.intervals.length, lastTarget + 3) : lastTarget + 1;
        const scan = data.intervals.slice(0, scanEnd).map(item => {
          const previous = running;
          running += item.frequency;
          return `${classPrefix}${intervalLabel(item)},\\quad f_i=${item.frequency},\\quad F=${previous}+${item.frequency}=${running}`;
        });
        iqrScan(scan, plateau ? [i, nextIndex] : [i], '逐組累加頻數 F', 'Cumulative frequency F, classes',
          '依組距次序累加頻數 fᵢ 得累積頻數 F，直至找到目標所在組。',
          'Add frequencies fᵢ in class order to get F until reaching the target class.');
        push('找累積頻數位置 pn', 'Find the cumulative-frequency target pn',
          'p 為所求分位比例，目標位置採 pn；F 是該組之前的累積頻數，f 是該組頻數。',
          'p is the desired quantile proportion and target is pn; F is the cumulative frequency before the class and f its frequency.',
          [`p=\\frac{${numerator}}{4},\\quad pn=\\frac{${numerator}}{4}\\times${data.n}=${f(target)}`, `${classPrefix}${intervalLabel(row)},\\quad F=${before},\\quad f=${row.frequency},\\quad F+f=${end}`]);
        if (plateau && next) {
          push('目標落在平坦空隙', 'Target lies on a flat gap',
            '目標恰在此組累積頻數終點；下一個非空組與本組有空隙，取空隙中點作估計。',
            'The target equals the end of this class and the next nonempty class is separated by a gap; estimate using the gap midpoint.',
            [`${label}=\\frac{${f(row.upper)}+${smartParen(next.lower)}}{2}=${withApprox(value!, toNumber(value!))}`]);
        } else {
          const width = sub(row.upper, row.lower);
          const within = div(sub(target, r(before)), r(row.frequency));
          push('在組內線性內插', 'Interpolate within the class',
            '假設組內均勻分佈：下界 L 加上組內比例 (pn−F)/f 乘以組距 w；結果只是估計。',
            'Assume a uniform distribution within the class: lower boundary L plus within-class proportion (pn−F)/f times width w. This is an estimate.',
            [
              `L=${f(row.lower)},\\quad w=${f(row.upper)}-${smartParen(row.lower)}=${f(width)}`,
              `\\frac{pn-F}{f}=\\frac{${f(target)}-${before}}{${row.frequency}}=${f(within)}`,
              `${label}=${f(row.lower)}+${smartParen(within)}\\times${smartParen(width)}=${withApprox(value!, toNumber(value!))}`,
            ]);
        }
        return;
      }
      before = end;
    }
  };

  prep();
  switch (topic) {
    case 'mean': mean(); break;
    case 'median': median(); break;
    case 'q1': median(); quartile('q1'); break;
    case 'q3': median(); quartile('q3'); break;
    case 'mode': showMode(data, s); break;
    case 'range':
      if (s.min === null || s.max === null || s.range === null) {
        push('實際分佈域不可得', 'Actual range is unavailable', '組距與頻數沒有提供實際最大值及最小值；組界跨度或組中點跨度不能當作真實分佈域。', 'Class intervals and frequencies do not reveal the actual minimum and maximum. The span of class boundaries or midpoints is not the true range.');
      } else {
        push('找最小值與最大值', 'Find the minimum and maximum', '按大小排列後讀取兩端的實際觀察值。', 'Read the two ends of the sorted actual observations.', [`x_{\\min}=${f(s.min)},\\quad x_{\\max}=${f(s.max)}`]);
        push('最大值減最小值', 'Subtract minimum from maximum', '分佈域是全部觀察值的跨度。', 'The range is the span of all observed values.', [`${t('\\text{分佈域}', '\\mathrm{Range}')}=${f(s.max)}-${smartParen(s.min)}=${withApprox(s.range, toNumber(s.range))}`]);
      }
      break;
    case 'iqr':
      median();
      quartile('q1');
      quartile('q3');
      if (s.q1 === null || s.q3 === null || s.iqr === null) {
        push('四分位數間距不可用', 'Interquartile range unavailable', '因至少一個四分位數不可用，不能計算 Q₃−Q₁。', 'At least one quartile is unavailable, so Q₃−Q₁ cannot be calculated.');
      } else {
        push('上四分位數減下四分位數', 'Subtract the lower quartile',
          estimated ? '組距資料的 Q₁、Q₂、Q₃ 各自按累積頻數 F 估計；四分位數間距亦是估計。' : '四分位數間距是 Q₃ 減 Q₁。',
          estimated ? 'For grouped data Q₁, Q₂ and Q₃ are each cumulative-frequency estimates; the IQR is also an estimate.' : 'The interquartile range is Q₃ minus Q₁.',
          [`\\mathrm{IQR}=Q_3-Q_1=${f(s.q3)}-${smartParen(s.q1)}=${withApprox(s.iqr, toNumber(s.iqr))}`]);
      }
      break;
    case 'variance': mean(); variance(); break;
    case 'sd': mean(); variance(); sd(); break;
    case 'z': {
      mean(); variance(); sd();
      let x: Rational;
      try { x = parseRational(zInput); } catch {
        push('輸入無效', 'Invalid input', '請輸入有效數字或分數作為要比較的 x。', 'Enter a valid decimal or fraction for the value x to compare.');
        break;
      }
      const diff = sub(x, s.mean);
      push('計算與平均數的距離', 'Calculate the deviation from the mean', 'x 是要比較的數值；先用 x 減平均數 x̄。', 'x is the value to compare; first subtract the mean x̄.',
        [`x=${f(x)},\\quad x-\\bar{x}=${f(x)}-${smartParen(s.mean)}=${withApprox(diff, toNumber(diff))}`]);
      const zRes = zScoreExact(x, s.mean, s.variance);
      if (!zRes) {
        push('標準分未定義', 'Standard score is undefined', '標準差 σ 為 0，不能以 0 作除數，因此標準分未定義。', 'The standard deviation σ is 0; division by zero is undefined, so there is no z-score.', ['\\sigma=0']);
      } else {
        const approxTail = Math.abs(zRes.approx - Math.round(zRes.approx)) < 1e-12 && !zRes.simplifiedLatex.includes('\\sqrt') && !zRes.simplifiedLatex.includes('\\frac')
          ? ''
          : `\\approx ${formatDecimalApprox(zRes.approx)}`;
        const simplifiedPart = zRes.simplifiedLatex !== zRes.substitutionLatex ? `=${zRes.simplifiedLatex}` : '';
        push('除以總體標準差 σ 並化簡', 'Divide by population SD σ and simplify',
          '正的 z 表示高於平均數，負的表示低於平均數；同時保留有理化精確值與小數約數。',
          'Positive z is above the mean, negative z is below it; both the rationalized exact value and decimal approximation are shown.',
          [`z=\\frac{x-\\bar{x}}{\\sigma}=${zRes.substitutionLatex}${simplifiedPart}${approxTail}`]);
      }
      break;
    }
    case 'centralTransform':
    case 'spreadTransform': {
      let a: Rational, b: Rational;
      try {
        const k = parseRational(constant);
        if (operation === '+') { a = r(1); b = k; }
        else if (operation === '-') { a = r(1); b = sub(r(0), k); }
        else if (operation === '×') { a = k; b = parseRational(offset); }
        else if (operation === '÷') { a = div(r(1), k); b = parseRational(offset); }
        else throw new Error('Invalid operation');
      } catch {
        push('變換未定義', 'Transformation is undefined', '請輸入有效常數（可填分數）；除數不能為零。乘除後的加數也必須有效。', 'Enter valid constants (fractions allowed); a divisor cannot be zero. The offset after multiplication or division must also be valid.');
        break;
      }
      const transformed = transformDataset(data, a, b);
      const next = summary(transformed, inclusive);
      const neg = a.numerator < 0n, zero = a.numerator === 0n;
      const scale = absRational(a);
      const cleanEq = formatLinearTransformLatex(a, b);
      push('確定線性變換 y = ax + b', 'Identify the linear transformation y = ax + b',
        'x 代表原資料數值，y 是變換後數值；a 是倍數，b 是平移量。以下比較從原始輸入資料出發。',
        'x is a value in the original input, y its transformed value; a is the scale and b the shift. The comparison starts from the original input and its summary.',
        [`y=ax+b,\\quad a=${f(a)},\\quad b=${f(b)}`, cleanEq]);
      const mapRows: readonly Dataset['rows'][number][] = data.rows;
      batches(mapRows, row => {
        if ('value' in row) {
          return `x_i=${f(row.value)},\\quad y_i=${formatLinearSub(a, smartParen(row.value), b)}=${f(add(mul(a, row.value), b))},\\quad f_i=${row.frequency}`;
        }
        if (zero) return `${classPrefix}${intervalLabel(row)}\\longrightarrow y=${f(b)},\\quad f_i=${row.frequency}`;
        const lower = add(mul(a, neg ? row.upper : row.lower), b);
        const upper = add(mul(a, neg ? row.lower : row.upper), b);
        const mapped: IntervalRow = { lower, upper, midpoint: add(mul(a, row.midpoint), b), frequency: row.frequency, lowerInclusive: neg ? row.upperInclusive : row.lowerInclusive, upperInclusive: neg ? row.lowerInclusive : row.upperInclusive };
        return `${classPrefix}${intervalLabel(row)}\\longrightarrow ${intervalLabel(mapped)},\\quad m_y=${formatLinearSub(a, smartParen(row.midpoint), b)}=${f(mapped.midpoint)},\\quad f_i=${row.frequency}`;
      }, '逐列變換資料', 'Transform each row, rows',
      zero ? 'a=0：所有觀察值都變為 b；即使原來是組距資料，也變成精確的單值頻數資料。' : neg ? 'a<0：次序反轉；組距上下界與端點開閉一併對調，頻數 fᵢ 不變。' : '把線性變換代入每個數值（或組界），頻數 fᵢ 維持不變。',
      zero ? 'a=0: every observation becomes b. Even grouped data becomes an exact single-valued frequency dataset.' : neg ? 'a<0 reverses order; class endpoints and inclusion swap, while frequencies fᵢ stay unchanged.' : 'Apply the linear transformation to each value (or class boundary), retaining frequencies fᵢ.');
      if (topic === 'centralTransform') {
        const medSymY = t('\\text{中位數}(y)', '\\operatorname{median}(y)');
        const medSymX = t('\\text{中位數}(x)', '\\operatorname{median}(x)');
        push('變換平均數與中位數', 'Transform mean and median',
          data.kind === 'interval' && !zero ? '依原資料的中點平均與內插中位數計算；結果仍為估計。' : '平均數與中位數各自代入同一個線性變換 y = ax + b。',
          data.kind === 'interval' && !zero ? 'The original midpoint mean and interpolated median transform accordingly; results remain estimates.' : 'Apply the same linear transformation y = ax + b to the mean and the median.',
          [
            `\\bar{y}=a\\bar{x}+b=${formatLinearSub(a, smartParen(s.mean), b)}=${withApprox(next.mean, next.meanApprox)}`,
            `${medSymY}=a\\cdot ${medSymX}+b=${formatLinearSub(a, smartParen(s.median), b)}=${withApprox(next.median, toNumber(next.median))}`,
          ]);
        push('判斷眾數', 'Determine the mode',
          zero ? '所有值重合，新的唯一眾數為 b。' : data.kind === 'interval' ? '非零倍數保留每組頻數 fᵢ；組距可能反向。眾數組按頻數判斷。' : '非零倍數是一一對應：頻數不變，所有並列眾數各自變換；無眾數維持無眾數。',
          zero ? 'All values coincide, so the new unique mode is b.' : data.kind === 'interval' ? 'A nonzero scale preserves each class frequency fᵢ, although classes can reverse.' : 'A nonzero scale is one-to-one: frequencies are preserved, all tied modes transform, and no mode remains no mode.');
        showMode(transformed, next);
      } else {
        if (neg) {
          push('負倍數反轉四分位數', 'Negative scaling reverses quartiles',
            'a < 0 令順序反轉，因此新 Q₁ 來自原 Q₃，新 Q₃ 來自原 Q₁。',
            'a < 0 reverses order: new Q₁ comes from old Q₃ and new Q₃ comes from old Q₁.',
            s.q1 !== null && s.q3 !== null && next.q1 !== null && next.q3 !== null
              ? [
                `Q_{1,y}=${formatLinearSub(a, smartParen(s.q3), b)}=${f(next.q1)}`,
                `Q_{3,y}=${formatLinearSub(a, smartParen(s.q1), b)}=${f(next.q3)}`,
              ] : []);
        }
        if (s.range !== null && next.range !== null) {
          push('變換分佈域', 'Transform the range', '平移 (+b) 不影響跨度；倍率為 |a|。', 'A shift (+b) does not change the span; the scale factor is |a|.',
            [`R_y=|a|R_x=${smartParen(scale)}\\times${smartParen(s.range)}=${f(next.range)}`]);
        } else if (zero && next.range !== null) {
          push('變換後分佈域', 'Range after transformation', '原組距的實際分佈域未知，但 a=0 使所有觀察值恰好等於 b，因此變換後的真實分佈域是 0。', 'The true original range is unknown for grouped data, but a=0 makes every observation exactly b, so the transformed true range is 0.', [`R_y=${f(next.range)}`]);
        } else {
          push('分佈域仍然未知', 'Range remains unknown', '原組距資料沒有實際極值；非零變換後的實際分佈域亦不可得。', 'Grouped data does not reveal actual extrema; the true range remains unknown after a nonzero transformation.');
        }
        if (s.iqr !== null && next.iqr !== null) {
          push('變換四分位數間距 IQR', 'Transform the interquartile range IQR',
            zero ? '平移抵消；a=0 令所有值相同，變換後 IQR = 0。' : '平移 (+b) 抵消，正或負倍率都以 |a| 伸縮四分位數間距。',
            zero ? 'Shifts cancel; a=0 makes every value equal, so the transformed IQR is 0.' : 'Shifts (+b) cancel, and scaling changes IQR by |a|.',
            [`\\mathrm{IQR}_y=|a|\\,\\mathrm{IQR}_x=${smartParen(scale)}\\times${smartParen(s.iqr)}=${withApprox(next.iqr, toNumber(next.iqr))}`]);
        } else {
          const before = s.iqr === null ? t('變換前不可用', 'Before: unavailable') : t('變換前可以計算', 'Before: available');
          const after = next.iqr === null ? t('變換後不可用', 'after: unavailable') : t('變換後可以計算', 'after: available');
          push('四分位數間距不可用', 'Interquartile range unavailable',
            `${before}；${after}。組距乘零會轉為離散資料，單項資料若排除中位數則半組為空。`,
            `${before}; ${after}. Multiplying grouped data by zero converts it to discrete data; a one-observation half is empty under the exclusive convention.`,
            [...(s.iqr === null ? [] : [`\\mathrm{IQR}_x=${f(s.iqr)}`]), ...(next.iqr === null ? [] : [`\\mathrm{IQR}_y=${f(next.iqr)}`])]);
        }
        push('變換方差 σ²', 'Transform the variance σ²', '每個離差乘 a；平方離差因此乘 a²，平移 (+b) 完全無影響。', 'Each deviation scales by a, so squared deviations scale by a²; shifting (+b) has zero effect.',
          [`\\sigma_y^2=a^2\\sigma_x^2=${paren(a)}^2\\times${smartParen(s.variance)}=${withApprox(next.variance, next.varianceApprox)}`]);
        push('變換標準差 σ', 'Transform the standard deviation σ', '標準差非負，所以倍率用 |a|；平移 (+b) 不變，同時顯示最簡根式與約數。', 'Standard deviation is non-negative, so its scale factor is |a|; shifting (+b) has no effect, showing both simplified radical and decimal.',
          [`\\sigma_y=|a|\\sigma_x=${smartParen(scale)}\\times${s.sdLatex}=${withSqrtApprox(next.variance, next.sdLatex, next.sdApprox)}`]);
      }
      break;
    }
    default:
      push('此題型使用互動圖表探索', 'Use the interactive visual workbench for this topic', '本播放器支援平均數、中位數、眾數、分佈域、四分位數、IQR、方差、標準差、標準分及線性變換。', 'This player supports mean, median, mode, range, quartiles, IQR, variance, SD, z-score, and linear transformations.');
  }
  return steps;
}

function MathLine({ tex }: { tex: string }) {
  const html = useMemo(() => katex.renderToString(tex, { throwOnError: false, displayMode: true, strict: 'ignore' }), [tex]);
  return <div className="derivation-formula" dangerouslySetInnerHTML={{ __html: html }} />;
}

function InlineMath({ tex }: { tex: string }) {
  const html = useMemo(() => katex.renderToString(tex, { throwOnError: false, displayMode: false, strict: 'ignore' }), [tex]);
  return <span className="derivation-inline-math" dangerouslySetInnerHTML={{ __html: html }} />;
}

function instantAnswerLatex(props: DerivationPlayerProps): { label: string; primaryTex: string; secondaryTex?: string } | null {
  const { lang, topic, data, s, zInput } = props;
  const t = (zh: string, en: string) => lang === 'zh' ? zh : en;
  switch (topic) {
    case 'mean':
      return { label: t('平均數', 'Mean'), primaryTex: `\\bar{x}=${withApprox(s.mean, s.meanApprox)}` };
    case 'median':
      return { label: t('中位數', 'Median'), primaryTex: `Q_2=${withApprox(s.median, toNumber(s.median))}` };
    case 'q1':
      return { label: t('下四分位數', 'Lower quartile'), primaryTex: s.q1 ? `Q_1=${withApprox(s.q1, toNumber(s.q1))}` : `Q_1=\\text{${t('不適用', 'N/A')}}` };
    case 'q3':
      return { label: t('上四分位數', 'Upper quartile'), primaryTex: s.q3 ? `Q_3=${withApprox(s.q3, toNumber(s.q3))}` : `Q_3=\\text{${t('不適用', 'N/A')}}` };
    case 'iqr':
      return { label: t('四分位數間距', 'IQR'), primaryTex: s.iqr ? `\\mathrm{IQR}=${withApprox(s.iqr, toNumber(s.iqr))}` : `\\mathrm{IQR}=\\text{${t('不適用', 'N/A')}}` };
    case 'range':
      return { label: t('分佈域', 'Range'), primaryTex: s.range ? `${t('\\text{分佈域}', '\\mathrm{Range}')}=${withApprox(s.range, toNumber(s.range))}` : `${t('\\text{分佈域未知}', '\\text{Unknown}')}` };
    case 'mode': {
      const vals = data.kind === 'interval' ? s.modalIntervals.map(intervalLabel) : s.modes.map(f);
      return { label: data.kind === 'interval' ? t('眾數組', 'Modal class') : t('眾數', 'Mode'), primaryTex: vals.length ? vals.join(',\\; ') : `\\text{${t('無眾數', 'No mode')}}` };
    }
    case 'variance':
      return {
        label: t('總體方差 (HKDSE) / 樣本方差', 'Population σ² (HKDSE) / Sample s²'),
        primaryTex: `\\sigma^2=${withApprox(s.variance, s.varianceApprox)}`,
        secondaryTex: s.sampleVariance !== null && s.sampleVarianceApprox !== null
          ? `s^2=${withApprox(s.sampleVariance, s.sampleVarianceApprox)}`
          : `s^2=\\text{${t('未定義 (n=1)', 'N/A (n=1)')}}`,
      };
    case 'sd':
      return {
        label: t('總體標準差 (HKDSE) / 樣本標準差', 'Population σ (HKDSE) / Sample s'),
        primaryTex: `\\sigma=${withSqrtApprox(s.variance, s.sdLatex, s.sdApprox)}`,
        secondaryTex: s.sampleVariance !== null && s.sampleSdLatex !== null && s.sampleSdApprox !== null
          ? `s=${withSqrtApprox(s.sampleVariance, s.sampleSdLatex, s.sampleSdApprox)}`
          : `s=\\text{${t('未定義 (n=1)', 'N/A (n=1)')}}`,
      };
    case 'z': {
      try {
        const x = parseRational(zInput);
        const z = zScoreExact(x, s.mean, s.variance);
        if (!z) return { label: t('標準分', 'z-score'), primaryTex: `z=\\text{${t('未定義 (σ=0)', 'Undefined (σ=0)')}}` };
        return { label: t('標準分', 'z-score'), primaryTex: `z=${z.simplifiedLatex}\\approx ${formatDecimalApprox(z.approx)}` };
      } catch {
        return null;
      }
    }
    default:
      return null;
  }
}

export default function DerivationPlayer(props: DerivationPlayerProps) {
  const { lang, topic, data, s, inclusive, zInput, operation, constant, offset } = props;
  const steps = useMemo(() => generateDerivationSteps(props), [lang, topic, data, s, inclusive, zInput, operation, constant, offset]);
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const reduced = useReducedMotion(setPlaying);
  const currentIndex = Math.min(index, steps.length - 1);
  const step = steps[currentIndex];
  const answer = useMemo(() => instantAnswerLatex(props), [lang, topic, data, s, zInput]);
  const t = (zh: string, en: string) => lang === 'zh' ? zh : en;

  useEffect(() => { setIndex(0); setPlaying(false); }, [lang, topic, data, s, inclusive, zInput, operation, constant, offset]);
  useEffect(() => { if (reduced) setPlaying(false); }, [reduced]);
  useEffect(() => {
    if (!playing || reduced) return;
    if (currentIndex >= steps.length - 1) { setPlaying(false); return; }
    const timer = window.setTimeout(() => { if (prefersReducedMotion()) { setPlaying(false); return; } setIndex(currentIndex + 1); }, 2500);
    return () => window.clearTimeout(timer);
  }, [playing, reduced, currentIndex, steps.length]);

  const manual = (next: number) => { setPlaying(false); setIndex(Math.max(0, Math.min(next, steps.length - 1))); };

  return <section className="panel play-panel derivation-player" aria-label={t('逐步推導播放器', 'Step-by-step derivation player')}>
    <div className="panel-head">
      <div className="panel-title">
        <span className="panel-icon"><Sigma size={16} aria-hidden="true" /></span>
        <div>
          <h3>{t('教科書逐步推導', 'Textbook step-by-step derivation')}</h3>
          <small>{t('統一採用 HKDSE 符號 n · fᵢ · F', 'UNIFIED HKDSE NOTATION n · fᵢ · F')}</small>
        </div>
      </div>
      <span className="step-count">{t('步驟', 'STEP')} {currentIndex + 1} / {steps.length}</span>
    </div>
    <div className="panel-body">
      {answer && <div className="derivation-answer-banner" aria-label={t('即時精確答案', 'Immediate exact answer')}>
        <div className="derivation-answer-label">{t('即時答案', 'ANSWER')} · {answer.label}</div>
        <div className="derivation-answer-values">
          <span className="derivation-answer-primary"><InlineMath tex={answer.primaryTex} /></span>
          {answer.secondaryTex && <span className="derivation-answer-secondary"><InlineMath tex={answer.secondaryTex} /></span>}
        </div>
      </div>}
      <progress className="derivation-progress" max={steps.length} value={currentIndex + 1} aria-label={t('推導進度', 'Derivation progress')} />
      <div className="derivation-stage" key={currentIndex} aria-live="polite" aria-atomic="true">
        <h4 className="step-title">{step.title}</h4>
        <p className="step-desc">{step.description}</p>
        {step.formulas.length > 0 && <div className="derivation-formulas">{step.formulas.map((line, i) => <MathLine key={i} tex={line} />)}</div>}
      </div>
      <div className="controls derivation-controls">
        <button className="primary-btn" disabled={reduced} title={reduced ? t('已啟用減少動態效果，請手動逐步瀏覽。', 'Reduced motion is enabled; navigate steps manually.') : undefined} onClick={() => { if (prefersReducedMotion()) return; if (!playing && currentIndex === steps.length - 1) setIndex(0); setPlaying(!playing); }}>
          {playing ? <Pause size={13} aria-hidden="true" /> : <Play size={13} aria-hidden="true" />}{playing ? t('暫停', 'Pause') : t('播放', 'Play')}
        </button>
        <button className="secondary-btn" disabled={currentIndex === 0} onClick={() => manual(currentIndex - 1)}><ChevronLeft size={14} aria-hidden="true" />{t('上一步', 'Previous')}</button>
        <button className="secondary-btn" disabled={currentIndex === steps.length - 1} onClick={() => manual(currentIndex + 1)}>{t('下一步', 'Next')}<ChevronRight size={14} aria-hidden="true" /></button>
        <button className="secondary-btn" disabled={currentIndex === steps.length - 1} onClick={() => manual(steps.length - 1)}>{t('跳到結果', 'Go to result')}</button>
        <button className="secondary-btn" onClick={() => manual(0)}><RotateCcw size={13} aria-hidden="true" />{t('重置', 'Reset')}</button>
      </div>
      {reduced && <p className="format-hint">{t('已依照減少動態效果設定關閉自動播放；可手動瀏覽每一步。', 'Autoplay is disabled to respect reduced motion; navigate each step manually.')}</p>}
    </div>
  </section>;
}

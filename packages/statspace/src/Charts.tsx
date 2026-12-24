import { useEffect, useId, useState, type ReactNode, type KeyboardEvent } from 'react';
import { prefersReducedMotion, useReducedMotion } from './useReducedMotion';
import './charts.css';

type Language = 'zh' | 'en';
type DataKind = 'raw' | 'frequency' | 'interval';
type Interval = { lo: number; hi: number; f: number };
type Summary = {
  min: number | null;
  q1: number | null;
  median: number | null;
  q3: number | null;
  max: number | null;
};

export type ChartsProps = {
  lang: Language;
  kind: DataKind;
  values: number[];
  /** Complete discrete-frequency rows, including zero-frequency categories. */
  frequencyRows?: { value: number; frequency: number }[];
  intervals: Interval[];
  summary: Summary;
  /** When available, derive from the original exact values, before conversion to number. */
  stemEligible?: boolean;
  /** Optional identity of the exact input data/summary, including transformations. */
  dataVersion?: string | number;
};

type Tab = 'frequency' | 'box' | 'stem' | 'cumulative';
type Point = { value: number; count: number };

type Copy = { [K in keyof typeof translations.en]: K extends 'tabs' ? readonly string[] : string };

const translations = {
  en: {
    eyebrow: 'VISUAL EXPLORER',
    title: 'See the shape of your data',
    intro: 'Four ways to look at the same distribution.',
    tabs: ['Frequency', 'Box plot', 'Stem & leaf', 'Cumulative'],
    tabList: 'Choose a chart',
    frequencyTitle: 'Frequency distribution',
    histogramTitle: 'Frequency-density histogram',
    frequencyDescription: 'Each bar shows how often a value appears.',
    histogramDescription: 'Bar area represents frequency; height is frequency ÷ class width.',
    barLabels: 'Numbers above the bars show frequency.',
    boxTitle: 'Box plot',
    boxDescription: 'The box spans the quartiles; whiskers extend to the minimum and maximum.',
    stemTitle: 'Stem-and-leaf plot',
    stemDescription: 'Every leaf is one observation. Read each row from left to right.',
    cumulativeTitle: 'Cumulative frequency',
    cumulativeDescription: 'The step rises at each observed value and stays flat between values.',
    groupedCumulativeDescription: 'Within each class the line is interpolated, assuming observations are uniformly distributed. It stays flat across empty classes and gaps.',
    groupedBadge: 'GROUPED DATA',
    estimateBadge: 'INTERPOLATED ESTIMATE',
    frequencyAxis: 'Frequency',
    densityAxis: 'Frequency density',
    cumulativeAxis: 'Cumulative frequency',
    valueAxis: 'Value',
    classAxis: 'Class boundary',
    count: 'frequency',
    cumulativeCount: 'cumulative frequency',
    density: 'density',
    n: 'observations',
    noData: 'Your chart is waiting',
    noDataDescription: 'Add some data to see its distribution take shape.',
    invalidClasses: 'Check the class intervals',
    invalidClassesDescription: 'Classes need finite, increasing boundaries and non-negative safe integer frequencies, and they must not overlap.',
    unavailable: 'Not available for grouped data',
    unavailableBox: 'Class intervals do not reveal the exact observations or the five-number summary. A box plot would imply precision the data do not provide.',
    unavailableStem: 'Class intervals do not reveal the individual observations, so their stems and leaves are unknown.',
    missingSummary: 'Five-number summary unavailable',
    missingSummaryDescription: 'A box plot needs a minimum, lower quartile, median, upper quartile and maximum.',
    integersOnly: 'Whole numbers only',
    integersDescription: 'A stem-and-leaf plot needs integer observations. Decimal values cannot be shown as single-digit leaves.',
    stem: 'Stem',
    leaf: 'Leaves',
    stemKey: 'Key: 2 | 3 = 23; −2 | 3 = −23; −0 | 4 = −4.',
    stemOrder: 'For negative stems, leaves run in descending order so values remain in ascending order.',
    min: 'Min',
    q1: 'Lower quartile',
    median: 'Median',
    q3: 'Upper quartile',
    max: 'Max',
    scroll: 'Scroll horizontally to see the full chart',
    classDetails: 'View class details',
    frequencyDetails: 'View frequencies',
    cumulativeDetails: 'View cumulative counts',
    class: 'Class',
    value: 'Value',
    atBoundary: 'At upper boundary',
    exactCounts: 'Totals after completed classes come from the frequency table; the line within a class is an estimate, not individual observations.',
    stepDetail: 'Each plotted point is the cumulative count at that value.',
    chartDescription: 'A chart with labelled axes and values.',
    approx: 'Plot coordinates and displayed numerical values may be approximate.',
    playback: 'Construction walkthrough', play: 'Play', pause: 'Pause', previous: 'Previous', next: 'Next', reset: 'Reset',
    progress: 'Step', of: 'of', replay: 'Replay',
    reducedMotion: 'Autoplay is disabled because reduced motion is preferred; manual steps remain available.',
    invalidSummary: 'Invalid five-number summary', invalidSummaryDescription: 'The five values must be ordered from minimum to maximum.',
    unsafeIntegers: 'A stem-and-leaf plot requires safely represented integers. Decimals and integers outside the safe numerical range cannot be reliably split into stems and leaves.',
    unsafePlot: 'Cannot safely draw these values', unsafePlotDescription: 'The numerical range or density exceeds safe plotting precision. Change the data or use the exact calculations instead.',
    invalidValues: 'Invalid observations', invalidValuesDescription: 'All observations must be finite numbers.',
  },
  zh: {
    eyebrow: '數據視覺探索',
    title: '看見數據的形狀',
    intro: '用四種方式，探索同一組數據的分佈。',
    tabs: ['頻數分佈', '框線圖', '幹葉圖', '累積頻數'],
    tabList: '選擇圖表',
    frequencyTitle: '頻數分佈',
    histogramTitle: '頻數密度直方圖',
    frequencyDescription: '每條柱顯示該數值出現的次數。',
    histogramDescription: '柱形面積代表頻數；高度為頻數 ÷ 組距寬度。',
    barLabels: '柱形上方的數字代表頻數。',
    boxTitle: '框線圖',
    boxDescription: '箱體橫跨上下四分位數，鬚線延伸至最小值和最大值。',
    stemTitle: '幹葉圖',
    stemDescription: '每片葉代表一個觀察值。每行由左至右讀取。',
    cumulativeTitle: '累積頻數',
    cumulativeDescription: '階梯在每個觀察值處上升，數值之間維持水平。',
    groupedCumulativeDescription: '組內按數據均勻分佈的假設作線性內插；空組及組距之間的空隙則維持水平。',
    groupedBadge: '分組數據',
    estimateBadge: '組內內插估計',
    frequencyAxis: '頻數',
    densityAxis: '頻數密度',
    cumulativeAxis: '累積頻數',
    valueAxis: '數值',
    classAxis: '組界',
    count: '頻數',
    cumulativeCount: '累積頻數',
    density: '密度',
    n: '個觀察值',
    noData: '圖表正在等你',
    noDataDescription: '加入數據，即可看見分佈的形狀。',
    invalidClasses: '請檢查組距',
    invalidClassesDescription: '每組的組界必須為有限數值並按大小遞增，頻數須為安全範圍內的非負整數，組距亦不可重疊。',
    unavailable: '分組數據不適用',
    unavailableBox: '組距未能顯示確切的個別數值或五數摘要；繪製框線圖會讓人誤以為資料具有這些精確數值。',
    unavailableStem: '組距未能顯示個別觀察值，因此無法確定數據的幹和葉。',
    missingSummary: '未有完整的五數摘要',
    missingSummaryDescription: '框線圖需要最小值、下四分位數、中位數、上四分位數及最大值。',
    integersOnly: '只適用於整數',
    integersDescription: '幹葉圖需要整數觀察值，不能以單位數的葉表示小數。',
    stem: '幹',
    leaf: '葉',
    stemKey: '圖例：2 | 3 = 23；−2 | 3 = −23；−0 | 4 = −4。',
    stemOrder: '負數的幹會以遞減次序排列葉，令數值仍按由小至大排列。',
    min: '最小值',
    q1: '下四分位數',
    median: '中位數',
    q3: '上四分位數',
    max: '最大值',
    scroll: '左右滑動以查看完整圖表',
    classDetails: '查看組別詳情',
    frequencyDetails: '查看頻數',
    cumulativeDetails: '查看累積頻數',
    class: '組別',
    value: '數值',
    atBoundary: '上組界處',
    exactCounts: '完成各組後的累積總數來自頻數表；組內連線是估計，並非個別觀察值。',
    stepDetail: '每個圖上數點代表該數值處的累積頻數。',
    chartDescription: '圖表已標示座標軸及數值。',
    approx: '圖形座標及顯示的數值可能為近似值。',
    playback: '分步構圖', play: '播放', pause: '暫停', previous: '前一步', next: '下一步', reset: '重置',
    progress: '步驟', of: '/', replay: '重新播放',
    reducedMotion: '已依減少動態效果設定停用自動播放；仍可手動逐步瀏覽。',
    invalidSummary: '五數摘要次序不正確', invalidSummaryDescription: '五個數值必須由最小值至最大值依次排列。',
    unsafeIntegers: '幹葉圖需要能安全表示的整數；小數及超出數值安全範圍的整數無法可靠地拆成幹與葉。',
    unsafePlot: '無法安全繪製這些數值', unsafePlotDescription: '數值範圍或密度超出圖表可安全處理的精度，請更改數據或參考精確計算結果。',
    invalidValues: '觀察值無效', invalidValuesDescription: '所有觀察值必須為有限數值。',
  },
} as const;

// Tick labels are abbreviated; all plotted numbers are floating-point approximations.
function tick(value: number): string {
  if (Object.is(value, -0) || value === 0) return '0';
  return Number(value.toPrecision(6)).toString();
}

function exact(value: number): string {
  return Object.is(value, -0) ? '0' : String(value);
}

function makePoints(values: number[]): Point[] {
  const sorted = values.filter(Number.isFinite).slice().sort((a, b) => a - b);
  const points: Point[] = [];
  for (const value of sorted) {
    const last = points[points.length - 1];
    if (last && last.value === value) last.count += 1;
    else points.push({ value, count: 1 });
  }
  return points;
}

function domain(min: number, max: number, pad = 0): [number, number] {
  if (min === max) {
    const delta = Math.max(Math.abs(min) * 0.1, 1);
    return [min - delta, max + delta];
  }
  const delta = (max - min) * pad;
  return [min - delta, max + delta];
}

function Frame({ title, description, badge, children }: {
  title: string; description: string; badge?: string; children: ReactNode;
}) {
  return <div className="sc-panel-content">
    <div className="sc-chart-heading">
      <div><h3>{title}</h3><p>{description}</p></div>
      {badge && <span className="sc-badge">{badge}</span>}
    </div>
    {children}
  </div>;
}

function Message({ title, description }: { title: string; description: string }) {
  return <div className="sc-message">
    <div className="sc-message-icon" aria-hidden="true"><span /><span /><span /></div>
    <div><h3>{title}</h3><p>{description}</p></div>
  </div>;
}

function Icon({ tab }: { tab: Tab }) {
  if (tab === 'frequency') return <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3 16V9h3v7M8.5 16V4h3v12M14 16v-5h3v5M2 16.5h16" /></svg>;
  if (tab === 'box') return <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M2 10h4m8 0h4M2 7v6m16-6v6M6 5h8v10H6zM10 5v10" /></svg>;
  if (tab === 'stem') return <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M7 3v14M3 5h1M3 10h1M3 15h1M10 5h6M10 10h4M10 15h7" /></svg>;
  return <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3 3v14h14M4 14h3v-3h3V8h3V5h4" /></svg>;
}

function YAxis({ max, top, bottom, left, right, label }: { max: number; top: number; bottom: number; left: number; right: number; label: string }) {
  const ticks = Array.from({ length: 5 }, (_, i) => max * (i / 4));
  return <g>
    {ticks.map((v, i) => {
      const y = bottom - (bottom - top) * i / 4;
      return <g key={i}><line className="sc-grid" x1={left} x2={right} y1={y} y2={y} /><text className="sc-tick" x={left - 12} y={y + 4} textAnchor="end">{tick(v)}</text></g>;
    })}
    <line className="sc-axis" x1={left} x2={left} y1={top} y2={bottom} />
    <line className="sc-axis" x1={left} x2={right} y1={bottom} y2={bottom} />
    <text className="sc-axis-label" transform={`translate(17 ${(top + bottom) / 2}) rotate(-90)`} textAnchor="middle">{label}</text>
  </g>;
}

function NumericXAxis({ min, max, left, right, bottom, label }: { min: number; max: number; left: number; right: number; bottom: number; label: string }) {
  const values = Array.from({ length: 5 }, (_, i) => min + (max - min) * (i / 4));
  let precision = 6;
  let labels = values.map(v => Number(v.toPrecision(precision)).toString());
  while (precision < 17 && new Set(labels).size < new Set(values).size) {
    precision += 1;
    labels = values.map(v => Number(v.toPrecision(precision)).toString());
  }
  return <g>
    {values.map((v, i) => {
      const x = left + (right - left) * i / 4;
      return <g key={i}><line className="sc-axis" x1={x} x2={x} y1={bottom} y2={bottom + 5} /><text className="sc-tick" x={x} y={bottom + 21} textAnchor="middle">{labels[i]}</text></g>;
    })}
    <text className="sc-axis-label" x={(left + right) / 2} y={bottom + 53} textAnchor="middle">{label}</text>
  </g>;
}

function SvgShell({ id, title, description, width, children }: { id: string; title: string; description: string; width: number; children: ReactNode }) {
  return <svg className="sc-svg" style={{ width: `${width}px` }} viewBox={`0 0 ${width} 340`} role="img" aria-labelledby={`${id}-title ${id}-desc`}>
    <title id={`${id}-title`}>{title}</title><desc id={`${id}-desc`}>{description}</desc>{children}
  </svg>;
}

type WalkStep = { title: string; description: string };

// At most twelve batches, keeping large datasets practical while still revealing
// one observation, value or class per step for smaller datasets.
function batches(length: number): { start: number; end: number }[] {
  const size = Math.max(1, Math.ceil(length / 12));
  return Array.from({ length: Math.ceil(length / size) }, (_, i) => ({ start: i * size, end: Math.min((i + 1) * size, length) }));
}

function Walkthrough({ steps, t, children }: { steps: WalkStep[]; t: Copy; children: (step: number) => ReactNode }) {
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  const reduced = useReducedMotion(setPlaying);
  const last = steps.length - 1;
  useEffect(() => {
    if (!playing || reduced || step >= last) return;
    const timer = window.setTimeout(() => {
      if (prefersReducedMotion()) { setPlaying(false); return; }
      const next = step + 1;
      setStep(next);
      if (next >= last) setPlaying(false);
    }, 2500);
    return () => window.clearTimeout(timer);
  }, [playing, reduced, step, last]);
  const move = (next: number) => { setPlaying(false); setStep(Math.max(0, Math.min(last, next))); };
  return <>
    <div className="sc-walkthrough" aria-label={t.playback}>
      <div className="sc-walk-top"><span className="sc-walk-label">{t.playback}</span><span className="sc-step-count">{t.progress} {step + 1} {t.of} {steps.length}</span></div>
      <progress className="sc-progress" max={steps.length} value={step + 1} aria-label={`${t.progress} ${step + 1} ${t.of} ${steps.length}`} />
      <div className="sc-walk-copy" aria-live="polite" aria-atomic="true"><strong>{steps[step].title}</strong><p>{steps[step].description}</p></div>
      <div className="sc-controls" role="group" aria-label={t.playback}>
        <button className="sc-control sc-control-primary" type="button" disabled={reduced} title={reduced ? t.reducedMotion : undefined} onClick={() => { if (prefersReducedMotion()) return; if (playing) { setPlaying(false); return; } if (step === last) setStep(0); setPlaying(true); }}><span aria-hidden="true">{playing ? 'Ⅱ' : '▶'}</span> {playing ? t.pause : step === last ? t.replay : t.play}</button>
        <button className="sc-control" type="button" onClick={() => move(step - 1)} disabled={step === 0}><span aria-hidden="true">←</span> {t.previous}</button>
        <button className="sc-control" type="button" onClick={() => move(step + 1)} disabled={step === last}><span aria-hidden="true">→</span> {t.next}</button>
        <button className="sc-control" type="button" onClick={() => move(0)}><span aria-hidden="true">↺</span> {t.reset}</button>
      </div>
      {reduced && <p className="sc-approx" role="status">{t.reducedMotion}</p>}
    </div>
    {children(step)}
    <p className="sc-approx">{t.approx}</p>
  </>;
}

function FrequencyChart({ points, classes, grouped, t, id, lang }: { points: Point[]; classes: Interval[]; grouped: boolean; t: Copy; id: string; lang: Language }) {
  const zh = lang === 'zh';
  const longest = points.reduce((m, p) => Math.max(m, exact(p.value).length), 0);
  const width = grouped ? 740 : Math.max(740, 120 + points.length * Math.max(62, longest * 8 + 20));
  const left = 80, right = width - 36, top = 30, bottom = 268;
  const maxDensity = grouped ? Math.max(...classes.map(c => c.f / (c.hi - c.lo))) : Math.max(...points.map(p => p.count));
  const ymax = maxDensity > 0 ? maxDensity * 1.18 : 1;
  const y = (value: number) => bottom - value / ymax * (bottom - top);
  const [xmin, xmax] = grouped ? domain(classes[0].lo, Math.max(...classes.map(c => c.hi))) : [0, 1];
  const x = (value: number) => left + (value - xmin) / (xmax - xmin) * (right - left);
  const band = (right - left) / Math.max(points.length, 1);
  const ranges = batches(grouped ? classes.length : points.length);
  const steps: WalkStep[] = [{
    title: zh ? '先畫座標軸' : 'Draw the axes first',
    description: grouped
      ? (zh ? '橫軸是組界，縱軸是頻數密度；不等組距也要按實際寬度畫。' : 'The horizontal axis shows class boundaries; the vertical axis shows frequency density. Draw each class to its actual width.')
      : (zh ? '橫軸列出不同數值，縱軸表示各數值的頻數。' : 'List distinct values on the horizontal axis and frequency on the vertical axis.'),
  }, ...ranges.map(({ start, end }) => {
    const extra = end - start - 1;
    const suffix = extra ? (zh ? ` 同時加入另外 ${extra} ${grouped ? '組' : '個數值'}。` : ` Also add ${extra} more ${grouped ? 'classes' : 'values'}.`) : '';
    if (grouped) {
      const c = classes[start], classWidth = c.hi - c.lo, density = c.f / classWidth;
      return {
        title: zh ? `畫第 ${start + 1}${extra ? `–${end}` : ''} 組` : `Draw ${extra ? 'classes' : 'class'} ${start + 1}${extra ? `–${end}` : ''}`,
        description: zh
          ? `${exact(c.lo)}–${exact(c.hi)}：頻數 f=${exact(c.f)}，組距約 ${tick(classWidth)}；柱高＝f÷組距≈${tick(density)}，面積＝組距×柱高＝頻數 ${exact(c.f)}。${suffix}`
          : `${exact(c.lo)}–${exact(c.hi)}: frequency f=${exact(c.f)}, width ≈ ${tick(classWidth)}; height = f ÷ width ≈ ${tick(density)}, and area = width × height = frequency ${exact(c.f)}.${suffix}`,
      };
    }
    const point = points[start];
    return { title: zh ? `畫第 ${start + 1}${extra ? `–${end}` : ''} 條柱` : `Draw ${extra ? 'bars' : 'bar'} ${start + 1}${extra ? `–${end}` : ''}`,
      description: (zh ? `數值 ${exact(point.value)} 出現 ${point.count} 次；在該數值上畫高度 ${point.count} 的柱。` : `Value ${exact(point.value)} occurs ${point.count} times, so draw a bar of height ${point.count}.`) + suffix };
  })];
  return <Frame title={grouped ? t.histogramTitle : t.frequencyTitle} description={grouped ? t.histogramDescription : t.frequencyDescription} badge={grouped ? t.groupedBadge : undefined}>
    <Walkthrough steps={steps} t={t}>{step => {
      const shown = step ? ranges[step - 1].end : 0;
      const batchStart = step ? ranges[step - 1].start : 0;
      return <>
        <div className="sc-chart-scroll" tabIndex={0} aria-label={t.scroll}>
          <SvgShell id={id} title={grouped ? t.histogramTitle : t.frequencyTitle} description={t.chartDescription} width={width}>
            <YAxis max={ymax} top={top} bottom={bottom} left={left} right={right} label={grouped ? t.densityAxis : t.frequencyAxis} />
            {grouped ? <>
              <NumericXAxis min={xmin} max={xmax} left={left} right={right} bottom={bottom} label={t.classAxis} />
              {classes.slice(0, shown).map((c, i) => {
                const density = c.f / (c.hi - c.lo), bx = x(c.lo), bw = x(c.hi) - bx, by = y(density);
                return <g className={i >= batchStart ? 'sc-reveal' : ''} key={`${c.lo}-${c.hi}-${i}`}>
                  <rect className="sc-hist-bar" x={bx} y={by} width={Math.max(0, bw)} height={bottom - by}><title>{`${exact(c.lo)} – ${exact(c.hi)}: ${t.count} ${exact(c.f)}, ${t.density} ≈ ${tick(density)}`}</title></rect>
                  {c.f === 0 && <line className="sc-zero-class" x1={bx} x2={bx + bw} y1={bottom - 1} y2={bottom - 1}><title>{`${exact(c.lo)} – ${exact(c.hi)}: ${t.count} 0`}</title></line>}
                  {c.f > 0 && bw >= 35 && <text className="sc-bar-value" x={bx + bw / 2} y={Math.max(top + 11, by - 7)} textAnchor="middle">{exact(c.f)}</text>}
                </g>;
              })}
            </> : <>
              {points.map((p, i) => <text key={p.value} className="sc-tick" x={left + band * i + band / 2} y={bottom + 22} textAnchor="middle">{exact(p.value)}</text>)}
              <text className="sc-axis-label" x={(left + right) / 2} y={bottom + 53} textAnchor="middle">{t.valueAxis}</text>
              {points.slice(0, shown).map((p, i) => {
                const bx = left + band * i + band / 2, bw = Math.min(52, band * 0.64), by = y(p.count);
                return <g className={i >= batchStart ? 'sc-reveal' : ''} key={p.value}>
                  <rect className="sc-discrete-bar" x={bx - bw / 2} y={by} width={bw} height={bottom - by} rx="5"><title>{`${exact(p.value)}: ${t.count} ${p.count}`}</title></rect>
                  <text className="sc-bar-value" x={bx} y={Math.max(top + 11, by - 7)} textAnchor="middle">{p.count}</text>
                </g>;
              })}
            </>}
          </SvgShell>
        </div>
        <p className="sc-scroll-hint">↔ {t.scroll}</p>
        {grouped ? <><p className="sc-caption"><span className="sc-caption-dot" />{t.barLabels}</p><details className="sc-details"><summary>{t.classDetails}</summary><div className="sc-table-scroll"><table><thead><tr><th>{t.class}</th><th>{t.count}</th><th>{t.density} (≈)</th></tr></thead><tbody>{classes.map((c, i) => <tr key={i}><td>{exact(c.lo)} – {exact(c.hi)}</td><td>{exact(c.f)}</td><td>{tick(c.f / (c.hi - c.lo))}</td></tr>)}</tbody></table></div></details></> : <details className="sc-details"><summary>{t.frequencyDetails}</summary><div className="sc-table-scroll"><table><thead><tr><th>{t.value}</th><th>{t.count}</th></tr></thead><tbody>{points.map(p => <tr key={p.value}><td>{exact(p.value)}</td><td>{p.count}</td></tr>)}</tbody></table></div></details>}
      </>;
    }}</Walkthrough>
  </Frame>;
}

function BoxChart({ summary, t, id, lang }: { summary: Summary; t: Copy; id: string; lang: Language }) {
  const { min, q1, median, q3, max } = summary;
  if ([min, q1, median, q3, max].some(v => v === null || !Number.isFinite(v))) return <Message title={t.missingSummary} description={t.missingSummaryDescription} />;
  const entries = [
    { label: t.min, value: min as number }, { label: t.q1, value: q1 as number },
    { label: t.median, value: median as number }, { label: t.q3, value: q3 as number }, { label: t.max, value: max as number },
  ];
  if (entries.some((entry, i) => i > 0 && entry.value < entries[i - 1].value)) return <Message title={t.invalidSummary} description={t.invalidSummaryDescription} />;
  const zh = lang === 'zh';
  const steps: WalkStep[] = [
    { title: zh ? '先畫數值軸' : 'Draw the number line', description: zh ? `以 ${exact(min as number)} 至 ${exact(max as number)} 的觀察範圍安排刻度。` : `Set the scale around the observed range ${exact(min as number)} to ${exact(max as number)}.` },
    { title: zh ? '畫四分位箱體' : 'Draw the quartile box', description: zh ? `由下四分位數 Q₁＝${exact(q1 as number)} 畫至上四分位數 Q₃＝${exact(q3 as number)}。` : `Draw the box from lower quartile Q₁ = ${exact(q1 as number)} to upper quartile Q₃ = ${exact(q3 as number)}.` },
    { title: zh ? '標出中位數' : 'Mark the median', description: zh ? `在中位數 ${exact(median as number)} 處畫線。` : `Draw a line at the median, ${exact(median as number)}.` },
    { title: zh ? '畫左鬚線' : 'Draw the lower whisker', description: zh ? `由 Q₁＝${exact(q1 as number)} 連至實際最小值 ${exact(min as number)}。` : `Connect Q₁ = ${exact(q1 as number)} to the observed minimum ${exact(min as number)}.` },
    { title: zh ? '畫右鬚線' : 'Draw the upper whisker', description: zh ? `由 Q₃＝${exact(q3 as number)} 連至實際最大值 ${exact(max as number)}。此圖的鬚線代表極值，不是離群值界線。` : `Connect Q₃ = ${exact(q3 as number)} to the observed maximum ${exact(max as number)}. These whiskers show extrema, not outlier fences.` },
  ];
  const [xmin, xmax] = domain(min as number, max as number, 0.12);
  const left = 70, right = 690, y = 155;
  const x = (v: number) => left + (v - xmin) / (xmax - xmin) * (right - left);
  const visibleAt = [3, 1, 2, 1, 4];
  return <Frame title={t.boxTitle} description={t.boxDescription}>
    <Walkthrough steps={steps} t={t}>{step => <>
      <div className="sc-chart-scroll sc-box-scroll" tabIndex={0} aria-label={t.scroll}>
        <SvgShell id={id} title={t.boxTitle} description={`${t.boxDescription} ${entries.filter((_, i) => step >= visibleAt[i]).map(e => `${e.label}: ${exact(e.value)}`).join('; ')}`} width={760}>
          <line className="sc-axis" x1={left} x2={right} y1={250} y2={250} />
          <NumericXAxis min={xmin} max={xmax} left={left} right={right} bottom={250} label={t.valueAxis} />
          {step >= 3 && <g className={step === 3 ? 'sc-reveal' : ''}><line className="sc-box-whisker" x1={x(min as number)} x2={x(q1 as number)} y1={y} y2={y} /><line className="sc-box-whisker" x1={x(min as number)} x2={x(min as number)} y1={y - 26} y2={y + 26} /></g>}
          {step >= 4 && <g className={step === 4 ? 'sc-reveal' : ''}><line className="sc-box-whisker" x1={x(q3 as number)} x2={x(max as number)} y1={y} y2={y} /><line className="sc-box-whisker" x1={x(max as number)} x2={x(max as number)} y1={y - 26} y2={y + 26} /></g>}
          {step >= 1 && <rect className={`sc-box-body ${step === 1 ? 'sc-reveal' : ''}`} x={x(q1 as number)} y={y - 38} width={Math.max(0, x(q3 as number) - x(q1 as number))} height={76} rx="3" />}
          {step >= 2 && <line className={`sc-box-median ${step === 2 ? 'sc-reveal' : ''}`} x1={x(median as number)} x2={x(median as number)} y1={y - 38} y2={y + 38} />}
        </SvgShell>
      </div>
      <p className="sc-scroll-hint">↔ {t.scroll}</p>
      <div className="sc-five-numbers">{entries.map((e, i) => <div key={e.label} className={i === 2 ? 'sc-five-median' : ''}><span>{e.label}</span><strong>{step >= visibleAt[i] ? exact(e.value) : '—'}</strong></div>)}</div>
    </>}</Walkthrough>
  </Frame>;
}

function stemParts(n: number): { stem: string; leaf: number } {
  const magnitude = Math.floor(Math.abs(n) / 10);
  return { stem: n < 0 ? `−${magnitude}` : String(magnitude), leaf: Math.abs(n) % 10 };
}

function StemChart({ values, t, lang, eligible }: { values: number[]; t: Copy; lang: Language; eligible?: boolean }) {
  if (eligible === false || values.some(v => !Number.isSafeInteger(v))) return <Message title={t.integersOnly} description={t.unsafeIntegers} />;
  const zh = lang === 'zh', ranges = batches(values.length);
  const steps: WalkStep[] = [{ title: zh ? '準備幹與葉' : 'Set up stems and leaves', description: zh ? '按數值由小到大處理；十位及以上是幹，個位是葉，每個觀察值都要保留。' : 'Work from smallest to largest. The tens and higher digits form the stem, the units digit is the leaf; retain every observation.' },
    ...ranges.map(({ start, end }) => {
      const n = values[start], { stem, leaf } = stemParts(n), extra = end - start - 1;
      return { title: zh ? `加入第 ${start + 1}${extra ? `–${end}` : ''} 個觀察值` : `Add observation${extra ? 's' : ''} ${start + 1}${extra ? `–${end}` : ''}`,
        description: (zh ? `${exact(n)} 拆成 ${stem}｜${leaf}；在幹 ${stem} 後加入葉 ${leaf}。` : `Split ${exact(n)} as ${stem} | ${leaf}; append leaf ${leaf} to stem ${stem}.`) + (extra ? (zh ? ` 同時加入另外 ${extra} 個觀察值。` : ` Also add ${extra} more observations.`) : '') };
    })];
  return <Frame title={t.stemTitle} description={t.stemDescription}>
    <Walkthrough steps={steps} t={t}>{step => {
      const shown = step ? ranges[step - 1].end : 0, batchStart = step ? ranges[step - 1].start : 0;
      const rows = new Map<string, { leaf: number; index: number }[]>();
      values.slice(0, shown).forEach((n, index) => { const { stem, leaf } = stemParts(n); const row = rows.get(stem) || []; row.push({ leaf, index }); rows.set(stem, row); });
      return <>
        <div className="sc-stem-wrap"><table className="sc-stem-table"><thead><tr><th scope="col">{t.stem}</th><th scope="col">{t.leaf}</th></tr></thead><tbody>
          {Array.from(rows, ([stem, leaves]) => <tr key={stem}><th scope="row">{stem}</th><td>{leaves.map(item => <span className={item.index >= batchStart ? 'sc-reveal' : ''} key={item.index}>{item.leaf}</span>)}</td></tr>)}
        </tbody></table></div>
        <div className="sc-key"><span className="sc-key-label">↳</span><div><strong>{t.stemKey}</strong><p>{t.stemOrder}</p></div></div>
      </>;
    }}</Walkthrough>
  </Frame>;
}

function CumulativeChart({ points, classes, grouped, t, id, lang }: { points: Point[]; classes: Interval[]; grouped: boolean; t: Copy; id: string; lang: Language }) {
  const zh = lang === 'zh';
  const width = 740, left = 80, right = width - 36, top = 30, bottom = 268;
  const total = grouped ? classes.reduce((s, c) => s + c.f, 0) : points.reduce((s, p) => s + p.count, 0);
  const ymax = total > 0 ? total * 1.16 : 1;
  const [xmin, xmax] = grouped ? domain(classes[0].lo, Math.max(...classes.map(c => c.hi))) : domain(points[0].value, points[points.length - 1].value, 0.08);
  const x = (v: number) => left + (v - xmin) / (xmax - xmin) * (right - left);
  const y = (v: number) => bottom - v / ymax * (bottom - top);
  let cumulative = 0;
  const marks = grouped ? classes.map(c => { const before = cumulative; cumulative += c.f; return { value: c.hi, lo: c.lo, frequency: c.f, before, count: cumulative }; })
    : points.map(p => { const before = cumulative; cumulative += p.count; return { value: p.value, lo: p.value, frequency: p.count, before, count: cumulative }; });
  const ranges = batches(marks.length);
  const steps: WalkStep[] = [{ title: zh ? '由零開始' : 'Start at zero', description: grouped
    ? (zh ? `在第一組下界 ${exact(classes[0].lo)} 處從累積頻數 0 開始。` : `Start at cumulative frequency 0 at the first lower boundary, ${exact(classes[0].lo)}.`)
    : (zh ? '在最小觀察值之前，累積頻數是 0。' : 'Before the smallest observed value, cumulative frequency is 0.') },
    ...ranges.map(({ start, end }) => {
      const m = marks[start], extra = end - start - 1;
      const example = grouped
        ? (zh ? `完成 ${exact(m.lo)}–${exact(m.value)} 組：${exact(m.before)}＋${exact(m.frequency)}＝${exact(m.count)}；按組內均勻分佈假設連線，空組及組間空隙維持水平。` : `After class ${exact(m.lo)}–${exact(m.value)}: ${exact(m.before)} + ${exact(m.frequency)} = ${exact(m.count)}. Connect assuming uniformity within the class; empty classes and gaps are flat.`)
        : (zh ? `在 ${exact(m.value)} 處加上頻數 ${exact(m.frequency)}：${exact(m.before)}＋${exact(m.frequency)}＝${exact(m.count)}；兩個數值之間保持水平。` : `At ${exact(m.value)}, add frequency ${exact(m.frequency)}: ${exact(m.before)} + ${exact(m.frequency)} = ${exact(m.count)}. Stay flat between values.`);
      return { title: zh ? `加入第 ${start + 1}${extra ? `–${end}` : ''} ${grouped ? '組' : '個數值'}` : `Add ${grouped ? 'class' : 'value'} ${start + 1}${extra ? `–${end}` : ''}`,
        description: example + (extra ? (zh ? ` 同時加入另外 ${extra} ${grouped ? '組' : '個數值'}。` : ` Also add ${extra} more ${grouped ? 'classes' : 'values'}.`) : '') };
    })];
  return <Frame title={t.cumulativeTitle} description={grouped ? t.groupedCumulativeDescription : t.cumulativeDescription} badge={grouped ? t.estimateBadge : undefined}>
    <Walkthrough steps={steps} t={t}>{step => {
      const shown = step ? ranges[step - 1].end : 0, batchStart = step ? ranges[step - 1].start : 0;
      let previousLabelX = -Infinity;
      return <>
        <div className="sc-chart-scroll" tabIndex={0} aria-label={t.scroll}>
          <SvgShell id={id} title={t.cumulativeTitle} description={t.chartDescription} width={width}>
            <YAxis max={ymax} top={top} bottom={bottom} left={left} right={right} label={t.cumulativeAxis} />
            <NumericXAxis min={xmin} max={xmax} left={left} right={right} bottom={bottom} label={grouped ? t.classAxis : t.valueAxis} />
            {grouped && <circle className="sc-cumulative-point" cx={x(classes[0].lo)} cy={y(0)} r="4"><title>{`${exact(classes[0].lo)}: 0`}</title></circle>}
            {marks.slice(0, shown).map((m, i) => {
              const startX = i === 0 ? (grouped ? x(classes[0].lo) : left) : x(marks[i - 1].value);
              const d = grouped ? `M ${startX} ${y(m.before)} L ${x(m.lo)} ${y(m.before)} L ${x(m.value)} ${y(m.count)}` : `M ${startX} ${y(m.before)} L ${x(m.value)} ${y(m.before)} L ${x(m.value)} ${y(m.count)}`;
              const px = x(m.value), py = y(m.count), showLabel = px - previousLabelX > 46;
              if (showLabel) previousLabelX = px;
              return <g key={`${m.value}-${i}`}><path className={`sc-cumulative-line ${i >= batchStart ? 'sc-draw-line' : ''}`} pathLength="1" d={d} /><g className={i >= batchStart ? 'sc-reveal' : ''}><circle className="sc-cumulative-point" cx={px} cy={py} r="4.5"><title>{`${exact(m.value)}: ${t.cumulativeCount} ${exact(m.count)}`}</title></circle>{showLabel && <text className="sc-point-label" x={px} y={Math.max(top + 9, py - 11)} textAnchor="middle">{exact(m.count)}</text>}</g></g>;
            })}
            {!grouped && shown === marks.length && <path className="sc-cumulative-line sc-draw-line" pathLength="1" d={`M ${x(marks[marks.length - 1].value)} ${y(total)} L ${right} ${y(total)}`} />}
          </SvgShell>
        </div>
        <p className="sc-scroll-hint">↔ {t.scroll}</p>
        <p className="sc-caption"><span className="sc-caption-dot sc-caption-dot-purple" />{grouped ? t.exactCounts : t.stepDetail}</p>
        <details className="sc-details"><summary>{t.cumulativeDetails}</summary><div className="sc-table-scroll"><table><thead><tr><th>{grouped ? t.classAxis : t.value}</th><th>{t.cumulativeCount}</th></tr></thead><tbody>{grouped && <tr><td>{exact(classes[0].lo)}</td><td>0</td></tr>}{marks.map((m, i) => <tr key={i}><td>{exact(m.value)}</td><td>{exact(m.count)}</td></tr>)}</tbody></table></div></details>
      </>;
    }}</Walkthrough>
  </Frame>;
}

export default function Charts({ lang, kind, values, frequencyRows, intervals, summary, stemEligible, dataVersion }: ChartsProps) {
  const t: Copy = translations[lang];
  const [active, setActive] = useState<Tab>('frequency');
  const uid = useId();
  const tabs: Tab[] = ['frequency', 'box', 'stem', 'cumulative'];
  const rawPoints = makePoints(values);
  const points = kind === 'frequency' && rawPoints.length === 0 && frequencyRows !== undefined
    ? frequencyRows.filter(row => Number.isFinite(row.value) && row.frequency > 0)
      .map(row => ({ value: row.value, count: row.frequency }))
      .sort((a, b) => a.value < b.value ? -1 : a.value > b.value ? 1 : 0)
    : rawPoints;
  // Only the frequency chart uses the complete table; other charts continue
  // to describe actual observations. Do not mutate the caller's row order.
  const frequencyPoints = kind === 'frequency' && frequencyRows !== undefined
    ? frequencyRows.map(row => ({ value: row.value, count: row.frequency }))
      .sort((a, b) => a.value < b.value ? -1 : a.value > b.value ? 1 : 0)
    : points;
  const sortedValues = values.filter(Number.isFinite).slice().sort((a, b) => a - b);
  const classes = intervals.filter(c => Number.isFinite(c.lo) && Number.isFinite(c.hi) && Number.isSafeInteger(c.f) && c.hi > c.lo && c.f >= 0).slice().sort((a, b) => a.lo - b.lo || a.hi - b.hi);
  const grouped = kind === 'interval';
  const invalidValues = !grouped && values.some(v => !Number.isFinite(v));
  const total = grouped ? classes.reduce((sum, c) => sum + c.f, 0) : points.reduce((sum, p) => sum + p.count, 0);
  const invalidClasses = grouped && (classes.length !== intervals.length || !Number.isSafeInteger(total) || classes.some((c, i) => i > 0 && c.lo < classes[i - 1].hi));
  const hasData = total > 0 && !invalidClasses && !invalidValues;
  const badDomain = (min: number, max: number, padding = 0) => {
    const [lo, hi] = domain(min, max, padding);
    return !Number.isFinite(lo) || !Number.isFinite(hi) || !(hi > lo) || !Number.isFinite(hi - lo);
  };
  const unsafePlot = hasData && (
    (grouped && active === 'frequency' && (badDomain(classes[0].lo, classes[classes.length - 1].hi) || classes.some(c => {
      const width = c.hi - c.lo, density = c.f / width;
      return !Number.isFinite(width) || !(width > 0) || !Number.isFinite(density * 1.18) || (c.f > 0 && density === 0);
    }))) ||
    (active === 'cumulative' && (grouped ? badDomain(classes[0].lo, classes[classes.length - 1].hi) : badDomain(points[0].value, points[points.length - 1].value, 0.08))) ||
    (active === 'box' && !grouped && summary.min !== null && summary.max !== null && Number.isFinite(summary.min) && Number.isFinite(summary.max) && summary.min <= summary.max && badDomain(summary.min, summary.max, 0.12))
  );
  // Key by numeric content, not array identity: resets synchronously before a new dataset is drawn.
  const dataKey = JSON.stringify([active, kind, values, intervals, summary, stemEligible, dataVersion,
    ...(active === 'frequency' && kind === 'frequency' && frequencyRows !== undefined ? [frequencyRows] : [])]);
  function handleTabKey(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    let next = index;
    if (event.key === 'ArrowRight') next = (index + 1) % tabs.length;
    else if (event.key === 'ArrowLeft') next = (index + tabs.length - 1) % tabs.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = tabs.length - 1;
    else return;
    event.preventDefault();
    setActive(tabs[next]);
    document.getElementById(`${uid}-tab-${tabs[next]}`)?.focus();
  }
  return <section className="sc-root" aria-label={t.title}>
    <div className="sc-header"><div><div className="sc-eyebrow"><span />{t.eyebrow}</div><h2>{t.title}</h2><p>{t.intro}</p></div>{hasData && <div className="sc-count"><strong>{exact(total)}</strong><span>{t.n}</span></div>}</div>
    <div className="sc-card">
      <div className="sc-tabs" role="tablist" aria-label={t.tabList}>{tabs.map((tab, i) => <button type="button" role="tab" id={`${uid}-tab-${tab}`} aria-controls={`${uid}-panel`} aria-selected={active === tab} tabIndex={active === tab ? 0 : -1} onClick={() => setActive(tab)} onKeyDown={e => handleTabKey(e, i)} className={`sc-tab ${active === tab ? 'is-active' : ''}`} key={tab}><Icon tab={tab} /><span>{t.tabs[i]}</span></button>)}</div>
      <div className="sc-panel" role="tabpanel" id={`${uid}-panel`} aria-labelledby={`${uid}-tab-${active}`} tabIndex={0}>
        {invalidClasses ? <Message title={t.invalidClasses} description={t.invalidClassesDescription} />
          : invalidValues ? <Message title={t.invalidValues} description={t.invalidValuesDescription} />
          : !hasData ? <Message title={t.noData} description={t.noDataDescription} />
          : unsafePlot ? <Message title={t.unsafePlot} description={t.unsafePlotDescription} />
          : active === 'frequency' ? <FrequencyChart key={dataKey} points={frequencyPoints} classes={classes} grouped={grouped} t={t} lang={lang} id={`${uid}-frequency`} />
          : active === 'box' ? grouped ? <Message title={t.unavailable} description={t.unavailableBox} /> : <BoxChart key={dataKey} summary={summary} t={t} lang={lang} id={`${uid}-box`} />
          : active === 'stem' ? grouped ? <Message title={t.unavailable} description={t.unavailableStem} /> : sortedValues.length === 0 ? <Message title={lang === 'zh' ? '數據量過大，不適用幹葉圖' : 'Too many observations for stem-and-leaf'} description={lang === 'zh' ? '幹葉圖每片葉代表一個觀察值，適用於 n ≤ 1,000 的整數數據。' : 'Each leaf represents one observation; stem-and-leaf plots apply to integer datasets with n ≤ 1,000.'} /> : <StemChart key={dataKey} values={sortedValues} t={t} lang={lang} eligible={stemEligible} />
          : <CumulativeChart key={dataKey} points={points} classes={classes} grouped={grouped} t={t} lang={lang} id={`${uid}-cumulative`} />}
      </div>
    </div>
  </section>;
}

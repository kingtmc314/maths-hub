import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight, BarChart3, BookOpen, Check, CircleHelp, Database, FileUp,
  Info, Layers3, Lightbulb, Pause, Play, RotateCcw, Sigma, SkipBack,
  SkipForward, SlidersHorizontal, Sparkles, TrendingUp, Users,
} from 'lucide-react';
import katex from 'katex';
import Charts from './Charts';
import CombinedGroupsLab from './CombinedGroupsLab';
import DataRepresentation from './DataRepresentation';
import DerivationPlayer from './DerivationPlayer';
import ExamReference from './ExamReference';
import IqrPlayer from './IqrPlayer';
import UnknownFrequencyExplorer from './UnknownFrequencyExplorer';
import VersionHistory from './VersionHistory';
import VisualStudio, { type VisualTab } from './VisualStudio';
import { prefersReducedMotion, useReducedMotion } from './useReducedMotion';
import { getTopic, topics, type Language, type StudioMode, type TopicId } from './topics';
import {
  add, compare, div, formatDecimalApprox, formatLatex, formatLinearTransformLatex,
  isIntegerRational, isSqrtExactInteger, mul, parseDataset, parseRational,
  rational, sub, summary, tokenizeRaw, toNumber, transformDataset,
  valueAtOrderStatistic, zScoreExact,
  type Dataset, type DatasetKind, type DiscreteDataset, type Rational, type Summary,
} from './math';

const SAMPLES: Record<DatasetKind, string> = {
  raw: '12, 5, 8, 9, 14, 7, 8, 11, 6',
  frequency: '5, 1\n6, 1\n7, 1\n8, 2\n9, 1\n11, 1\n12, 1\n14, 1',
  interval: '10-19, 4\n20-29, 9\n30-39, 12\n40-49, 5',
};

const HKDSE_PRESETS: { id: string; zh: string; en: string; kind: DatasetKind; text: string }[] = [
  { id: 'exam', zh: '考試分數', en: 'Exam Scores', kind: 'raw', text: '58, 64, 71, 74, 74, 79, 82, 85, 91' },
  { id: 'freq', zh: '頻數表', en: 'Freq Table', kind: 'frequency', text: '5: 3\n6: 7\n7: 12\n8: 5\n9: 3' },
  { id: 'grouped', zh: '組距 10-19', en: 'Intervals 10-19', kind: 'interval', text: '10-19, 4\n20-29, 9\n30-39, 12\n40-49, 5' },
  { id: 'outlier', zh: '離群偏態', en: 'Outliers', kind: 'raw', text: '12, 14, 15, 16, 17, 18, 19, 21, 58' },
  { id: 'fraction', zh: '分數 1/3', en: 'Fractions', kind: 'raw', text: '1/3, 2/3, 1, 4/3, 2' },
];

const positionsTopics: TopicId[] = ['median', 'q1', 'q3'];
const overviewTopics: TopicId[] = ['mean', 'median', 'mode', 'range', 'q1', 'q3', 'iqr', 'variance', 'sd', 'z'];
const themeNames: Record<DatasetKind, [string, string]> = {
  raw: ['不分組', 'Ungrouped'],
  frequency: ['頻數表', 'Frequency'],
  interval: ['組距表', 'Intervals'],
};

const stored = <T,>(key: string, fallback: T): T => {
  try {
    const x = localStorage.getItem(key);
    return x ? (JSON.parse(x) as T) : fallback;
  } catch {
    return fallback;
  }
};
export const persist = (key: string, value: unknown): void => {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* Storage unavailable */ }
};

function modeFromHash(hash: string): { mode: StudioMode; topic: TopicId } {
  const clean = hash.replace(/^#/, '');
  if (clean === 'combined') return { mode: 'combined', topic: 'sd' };
  if (clean === 'unknownFrequency' || clean === 'unknown') return { mode: 'unknown', topic: 'unknownFrequency' };
  if (clean === 'charts' || clean === 'graphs') return { mode: 'graphs', topic: 'charts' };
  if (clean === 'centralTransform' || clean === 'spreadTransform' || clean === 'transform') {
    return { mode: 'transform', topic: clean === 'centralTransform' ? 'centralTransform' : 'spreadTransform' };
  }
  if (clean === 'iqr' || clean === 'boxplot') return { mode: 'boxplot', topic: 'iqr' };
  if (topics.some(t => t.id === clean)) {
    return { mode: 'overview', topic: clean as TopicId };
  }
  return { mode: 'overview', topic: 'sd' };
}

function MathText({ tex, block = false }: { tex: string; block?: boolean }) {
  const html = useMemo(
    () => katex.renderToString(tex, { throwOnError: false, displayMode: block, strict: 'ignore' }),
    [tex, block],
  );
  return <span className={block ? 'math math-block' : 'math'} dangerouslySetInnerHTML={{ __html: html }} />;
}

function Logo() {
  return <span className="brand-symbol" aria-hidden="true"><i /><i /><i /><i /></span>;
}

function useT(lang: Language) {
  return (zh: string, en: string) => (lang === 'zh' ? zh : en);
}

function chineseError(message: string): string {
  const row = message.match(/Row (\d+)/)?.[1];
  const prefix = row ? `第 ${row} 行：` : '';
  if (/non-empty|at least one|dataset must contain/.test(message)) return '請先輸入至少一個有效數據。';
  if (/at most 200 digits/.test(message)) return `${prefix}每個數字最多可有 200 位數字。`;
  if (/exponents must be between/.test(message)) return `${prefix}數字的科學記號指數須介乎 -200 至 200。`;
  if (/denominator cannot be zero|Division by zero/.test(message)) return `${prefix}分數分母不可為零。`;
  if (/at most|cannot contain more|cannot exceed/.test(message)) return `${prefix}超出支援上限（最多 1,000 列，總頻數最多 10,000,000）。`;
  if (/frequency must/.test(message)) return `${prefix}頻數必須是非負整數。`;
  if (/expected value,frequency/.test(message)) return `${prefix}請按「數值, 頻數」或「數值: 頻數」格式輸入（支援 Tab）。`;
  if (/expected lower,upper,frequency/.test(message)) return `${prefix}請按「下界, 上界, 頻數」或「10-19, 頻數」格式輸入。`;
  if (/overlap/.test(message)) return '各組距不可重疊。';
  if (/lower bound/.test(message)) return `${prefix}下界必須小於上界，並使用有效數字。`;
  if (/Invalid number|number/.test(message)) return `${prefix}請輸入有效的數字或分數（例如 1/3、-5/6、2.5）。`;
  return '請檢查輸入格式、數據及頻數。';
}

function fmt(r: Rational | null | undefined): string {
  return r ? formatLatex(r) : '\\text{—}';
}

function intervalLabel(row: Dataset['intervals'][number]): string {
  return `${row.lowerInclusive ? '[' : '('}${formatLatex(row.lower)},\\,${formatLatex(row.upper)}${row.upperInclusive ? ']' : ')'}`;
}

function resultFor(id: TopicId, data: Dataset, s: Summary, z: string | null): string | null {
  switch (id) {
    case 'mean': return fmt(s.mean);
    case 'median': return fmt(s.median);
    case 'mode': return data.kind === 'interval' ? s.modalIntervals.map(intervalLabel).join(',\\quad ') : s.modes.length ? s.modes.map(fmt).join(',\\quad ') : null;
    case 'range': return s.range ? fmt(s.range) : null;
    case 'q1': return s.q1 ? fmt(s.q1) : null;
    case 'q3': return s.q3 ? fmt(s.q3) : null;
    case 'iqr': return s.iqr ? fmt(s.iqr) : null;
    case 'variance': return fmt(s.variance);
    case 'sd': return s.sdLatex;
    case 'z': return z;
    default: return null;
  }
}

function modeLabel(id: TopicId, d: Dataset, lang: Language) {
  const t = useT(lang);
  if (id === 'mode' && d.kind === 'interval') return t('最高頻數的眾數組', 'Highest-frequency modal class');
  if (id === 'mode') return t('眾數', 'Mode');
  return getTopic(id).label[lang];
}

function KpiGrid({
  lang,
  data,
  s,
  activeTopic,
  onSelectTopic,
}: {
  lang: Language;
  data: Dataset;
  s: Summary;
  activeTopic: TopicId;
  onSelectTopic: (id: TopicId) => void;
}) {
  const t = useT(lang);
  const modeStr = data.kind === 'interval'
    ? s.modalIntervals.map(intervalLabel).join(',\\; ')
    : s.modes.length ? s.modes.map(fmt).join(',\\; ') : null;
  const hkdseTip = t(
    'HKDSE 卷一／二預設用總體標準差 σ（除以 n），樣本標準差 s 除以 n−1。',
    'HKDSE Paper 1/2 default to population SD σ (divide by n); sample SD s divides by n−1.',
  );

  return (
    <section className="kpi-grid" aria-label={t('即時統計摘要', 'Instant summary statistics')}>
      <button type="button" className={`kpi-card kpi-emerald ${activeTopic === 'mean' ? 'selected' : ''}`} onClick={() => onSelectTopic('mean')}>
        <span className="kpi-label">{t('平均數 x̄', 'Mean x̄')}</span>
        <div className="kpi-val">
          <MathText tex={fmt(s.mean)} />
          {!isIntegerRational(s.mean) && <small>≈ {formatDecimalApprox(s.meanApprox)}</small>}
        </div>
        <span className="kpi-sub">{data.kind === 'interval' ? t('組中點估算', 'Midpoint est.') : t('精確平衡點', 'Exact fulcrum')}</span>
      </button>

      <button type="button" className={`kpi-card kpi-violet ${activeTopic === 'median' ? 'selected' : ''}`} onClick={() => onSelectTopic('median')}>
        <span className="kpi-label">{t('中位數 Q₂', 'Median Q₂')}</span>
        <div className="kpi-val">
          <MathText tex={fmt(s.median)} />
          {!isIntegerRational(s.median) && <small>≈ {formatDecimalApprox(toNumber(s.median))}</small>}
        </div>
        <span className="kpi-sub">
          {s.positions.median.length ? t(`第 ${s.positions.median.join('、')} 項`, `pos #${s.positions.median.join(', #')}`) : t('組距內插', 'Interpolated')}
        </span>
      </button>

      <button type="button" className={`kpi-card kpi-blue ${activeTopic === 'mode' ? 'selected' : ''}`} onClick={() => onSelectTopic('mode')}>
        <span className="kpi-label">{data.kind === 'interval' ? t('眾數組', 'Modal Class') : t('眾數 Mode', 'Mode')}</span>
        <div className="kpi-val">
          {modeStr ? <MathText tex={modeStr} /> : <span className="kpi-na">{t('無眾數', 'None')}</span>}
        </div>
        <span className="kpi-sub">{t('最高頻數項', 'Highest freq')}</span>
      </button>

      <button type="button" className={`kpi-card kpi-rose ${activeTopic === 'range' ? 'selected' : ''}`} onClick={() => onSelectTopic('range')}>
        <span className="kpi-label">{t('分佈域 Range', 'Range')}</span>
        <div className="kpi-val">
          {s.range ? (
            <>
              <MathText tex={fmt(s.range)} />
              {!isIntegerRational(s.range) && <small>≈ {formatDecimalApprox(toNumber(s.range))}</small>}
            </>
          ) : <span className="kpi-na">{t('組距未知', 'Unknown')}</span>}
        </div>
        <span className="kpi-sub">
          {s.min && s.max ? `[${formatDecimalApprox(toNumber(s.min))}, ${formatDecimalApprox(toNumber(s.max))}]` : t('實際極值未知', 'Extrema unknown')}
        </span>
      </button>

      <button type="button" className={`kpi-card kpi-violet ${activeTopic === 'iqr' ? 'selected' : ''}`} onClick={() => onSelectTopic('iqr')}>
        <span className="kpi-label">{t('四分位距 IQR', 'IQR (Q₃−Q₁)')}</span>
        <div className="kpi-val">
          {s.iqr ? (
            <>
              <MathText tex={fmt(s.iqr)} />
              {!isIntegerRational(s.iqr) && <small>≈ {formatDecimalApprox(toNumber(s.iqr))}</small>}
            </>
          ) : <span className="kpi-na">{t('不適用', 'N/A')}</span>}
        </div>
        <span className="kpi-sub">
          {s.q1 && s.q3 ? `Q₁=${formatDecimalApprox(toNumber(s.q1))} · Q₃=${formatDecimalApprox(toNumber(s.q3))}` : '—'}
        </span>
      </button>

      <button type="button" className={`kpi-card kpi-amber ${activeTopic === 'sd' ? 'selected' : ''}`} onClick={() => onSelectTopic('sd')} title={hkdseTip}>
        <span className="kpi-label">{t('總體標準差 σ', 'Pop SD σ')} <em className="kpi-badge-hkdse">HKDSE</em></span>
        <div className="kpi-val">
          <MathText tex={s.sdLatex} />
          {!isSqrtExactInteger(s.variance) && <small>≈ {formatDecimalApprox(s.sdApprox)}</small>}
        </div>
        <span className="kpi-sub">
          σ² = <MathText tex={fmt(s.variance)} />{!isIntegerRational(s.variance) ? ` ≈ ${formatDecimalApprox(s.varianceApprox)}` : ''}
        </span>
      </button>

      <button type="button" className={`kpi-card kpi-rose-amber ${activeTopic === 'variance' ? 'selected' : ''}`} onClick={() => onSelectTopic('variance')} title={hkdseTip}>
        <span className="kpi-label">
          {t('樣本標準差 s', 'Sample SD s')}
          <span className="kpi-tip-dot" title={hkdseTip} aria-label={hkdseTip}>?</span>
        </span>
        <div className="kpi-val">
          {s.sampleSdLatex && s.sampleVariance && s.sampleSdApprox !== null ? (
            <>
              <MathText tex={s.sampleSdLatex} />
              {!isSqrtExactInteger(s.sampleVariance) && <small>≈ {formatDecimalApprox(s.sampleSdApprox)}</small>}
            </>
          ) : <span className="kpi-na">{t('未定義', 'N/A')}</span>}
        </div>
        <span className="kpi-sub">
          {s.sampleVariance && s.sampleVarianceApprox !== null
            ? <>s² = <MathText tex={fmt(s.sampleVariance)} />{!isIntegerRational(s.sampleVariance) ? ` ≈ ${formatDecimalApprox(s.sampleVarianceApprox)}` : ''}</>
            : t('需 n ≥ 2', 'Needs n ≥ 2')}
        </span>
      </button>

      <div className="kpi-card kpi-slate">
        <span className="kpi-label">{t('總頻數 n', 'Total Count n')}</span>
        <div className="kpi-val kpi-n-val">{data.n.toLocaleString()}</div>
        <span className="kpi-sub">
          {data.kind === 'interval' ? `${data.intervals.length} ${t('組距', 'classes')}` : `${data.rows.length} ${t('不同數值', 'distinct')}`} · {data.model === 'midpoint' ? t('估算', 'Est.') : t('精確', 'Exact')}
        </span>
      </div>
    </section>
  );
}

function DataEditor({
  lang, kind, setKind, texts, setTexts, inclusive, setInclusive, data, error, transformed, suspended, onReturn, onLoadPreset,
}: {
  lang: Language;
  kind: DatasetKind;
  setKind: (k: DatasetKind) => void;
  texts: Record<DatasetKind, string>;
  setTexts: (v: Record<DatasetKind, string>) => void;
  inclusive: boolean;
  setInclusive: (v: boolean) => void;
  data: Dataset | null;
  error: string | null;
  transformed: boolean;
  suspended: boolean;
  onReturn: () => void;
  onLoadPreset: (k: DatasetKind, text: string) => void;
}) {
  const t = useT(lang);
  const inputRef = useRef<HTMLInputElement>(null);
  const setText = (v: string) => setTexts({ ...texts, [kind]: v });
  const hints: Record<DatasetKind, [string, string]> = {
    raw: ['支援逗號 / 全形，/ Tab / 分數如 1/3、-5/6、2 1/4。', 'Supports commas, full-width ，, Excel tabs, and fractions like 1/3, -5/6, 2 1/4.'],
    frequency: ['支援 8, 2 / 8:2 / Excel Tab；總頻數支援至 10,000,000！', 'Supports 8, 2 / 8:2 / Excel tabs; total frequency n up to 10,000,000!'],
    interval: ['支援 10-19, 5 / 10–19: 5 / 10~19 Tab 5 / 0, 10, 2（自動算組中點）。', 'Supports 10-19, 5 / 10–19: 5 / 10~19, 5 / 0, 10, 2 (auto midpoints).'],
  };

  return (
    <section className="panel compact-editor" aria-label={t('數據工作區', 'Data workspace')}>
      <div className="ce-top">
        <div className="ce-brand-row">
          <span className="panel-icon"><Database size={14} /></span>
          <h3>{t('數據工作區', 'Data Workspace')}</h3>
        </div>
        <div className="input-tabs ce-kind-tabs" role="group" aria-label={t('數據類型', 'Data type')}>
          {(Object.keys(themeNames) as DatasetKind[]).map(k => (
            <button key={k} type="button" className={kind === k ? 'active' : ''} aria-pressed={kind === k} onClick={() => setKind(k)}>
              {themeNames[k][lang === 'zh' ? 0 : 1]}
            </button>
          ))}
        </div>
      </div>

      <div className="preset-strip" role="group" aria-label={t('HKDSE 一鍵預設範例', 'HKDSE one-click presets')}>
        {HKDSE_PRESETS.map(p => (
          <button key={p.id} type="button" className="preset-chip" onClick={() => onLoadPreset(p.kind, p.text)}>
            {lang === 'zh' ? p.zh : p.en}
          </button>
        ))}
      </div>

      <label className="sr-only" htmlFor="data-input">{t('輸入或貼上數據', 'Type or paste data')}</label>
      <textarea
        id="data-input"
        spellCheck={false}
        className="data-input ce-textarea"
        value={texts[kind]}
        onChange={e => setText(e.target.value)}
        aria-invalid={!!error}
        aria-describedby={error ? 'format-hint data-input-error' : 'format-hint'}
      />
      <p className="format-hint" id="format-hint">{hints[kind][lang === 'zh' ? 0 : 1]}</p>

      <div className="ce-toolbar">
        <div className="ce-toolbar-left">
          {error ? (
            <span className="validation-inline" id="data-input-error" role="alert">{lang === 'zh' ? chineseError(error) : error}</span>
          ) : (
            <span className="valid-line"><Check size={12} /> {t('精確有理數已同步', 'Exact rational synced')}</span>
          )}
        </div>
        <div className="ce-toolbar-right">
          <label className="file-button">
            <FileUp size={11} /> {t('匯入 CSV', 'CSV')}
            <input
              ref={inputRef}
              type="file"
              accept=".txt,.csv,.tsv,text/plain,text/csv"
              hidden
              onChange={async e => {
                const el = e.currentTarget;
                const file = el.files?.[0];
                if (file) { setText(await file.text()); el.value = ''; }
              }}
            />
          </label>
          <select
            className="ce-select"
            id="quartile-method"
            aria-label={t('奇數項四分位數方法', 'Odd-n quartile convention')}
            title={t('奇數項四分位數慣例（組距資料使用 pn 內插）', 'Odd-n quartile convention (intervals use p × n interpolation)')}
            value={inclusive ? 'include' : 'exclude'}
            onChange={e => setInclusive(e.target.value === 'include')}
          >
            <option value="exclude">{t('奇數項：排除中位數', 'Odd n: exclude median')}</option>
            <option value="include">{t('奇數項：包含中位數', 'Odd n: include median')}</option>
          </select>
        </div>
      </div>
      <span className="sr-only">{t('組距資料使用 p × n 內插估算。', 'intervals use p × n interpolation.')}</span>

      {transformed && (
        <div className="info-box ce-banner">
          <Info size={13} />
          <span>
            {data
              ? t('已套用跨頁線性變換 y = ax + b；上方顯示原始數據。', 'Cross-page transformation active; original input shown above.')
              : t('跨頁數據變換已啟用，輸入有效資料後會套用。', 'Cross-page transformation enabled.')}{' '}
            <button type="button" className="text-reset" onClick={onReturn}>{t('返回原始數據', 'Return to original')}</button>
          </span>
        </div>
      )}
      {suspended && (
        <div className="info-box warning ce-banner" role="status">
          <Info size={13} />
          <span>
            {t('變換常數無效，跨頁套用已暫停。', 'Transform constants invalid; cross-page use paused.')}{' '}
            <button type="button" className="text-reset" onClick={onReturn}>{t('取消套用', 'Cancel')}</button>
          </span>
        </div>
      )}

      <details className="ce-raw-details">
        <summary>{t('展開原始輸入表', 'Inspect raw input table')} ({data ? `n = ${data.n.toLocaleString()}` : '—'})</summary>
        <DataRepresentation lang={lang} kind={kind} text={texts[kind]} data={data} />
      </details>
    </section>
  );
}

function GroupTable({ dataset, targets, stage, lang }: { dataset: Dataset; targets: number[]; stage: number; lang: Language }) {
  const t = useT(lang);
  let cumulative = 0;
  const rows = dataset.kind === 'interval'
    ? dataset.intervals.map(r => ({ label: intervalLabel(r), f: r.frequency }))
    : dataset.rows.map(r => ({ label: fmt(r.value), f: r.frequency }));
  return (
    <div style={{ width: '100%', maxHeight: 200, overflow: 'auto' }}>
      <table className="frequency-list">
        <thead>
          <tr>
            <th>{dataset.kind === 'interval' ? t('組距', 'Class') : t('數值', 'Value')}</th>
            <th>{t('頻數 fᵢ', 'Frequency fᵢ')}</th>
            <th>{t('累積頻數 F', 'Cumulative F')}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => {
            const before = cumulative;
            cumulative += r.f;
            const selected = stage >= 2 && r.f > 0 && targets.some(target => before < target && target <= cumulative);
            return (
              <tr key={i} className={selected ? 'selected' : ''}>
                <td><MathText tex={r.label} /></td>
                <td>{r.f}</td>
                <td>{cumulative}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function PositionPlayer({
  lang, topic, data, s, inclusive, rawValues,
}: {
  lang: Language; topic: TopicId; data: Dataset; s: Summary; inclusive: boolean; rawValues: Rational[];
}) {
  const t = useT(lang);
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  const reduced = useReducedMotion(setPlaying);
  useEffect(() => { setStep(0); setPlaying(false); }, [topic, data, inclusive]);
  useEffect(() => {
    if (!playing || reduced) return;
    if (step >= 3) { setPlaying(false); return; }
    const timer = window.setTimeout(() => {
      if (prefersReducedMotion()) { setPlaying(false); return; }
      setStep(v => v + 1);
    }, 2500);
    return () => clearTimeout(timer);
  }, [playing, step, reduced]);

  const key = topic === 'q1' ? 'q1' : topic === 'q3' ? 'q3' : 'median';
  const positions = s.positions[key];
  const output = resultFor(topic, data, s, null);
  const outRat = topic === 'q1' ? s.q1 : topic === 'q3' ? s.q3 : s.median;
  const quarter = topic === 'q1' ? 1 : topic === 'q3' ? 3 : 2;
  const pN = div(mul(rational(data.n), rational(quarter)), rational(4));
  const target = toNumber(pN);
  const shownValues = data.kind === 'raw' && step === 0 ? rawValues : data.sorted;
  const middle = Math.floor(data.n / 2);
  const lowerEnd = middle + (inclusive && data.n % 2 ? 1 : 0);
  const upperStart = middle + (!inclusive && data.n % 2 ? 1 : 0);
  const start = topic === 'q3' ? upperStart : 0;
  const end = topic === 'q1' ? lowerEnd : data.n;
  const count = end - start;

  let beforeGroup = 0;
  let selectedInterval: Dataset['intervals'][number] | undefined;
  let nextLower: Rational | undefined;
  let plateau = false;
  if (data.kind === 'interval') {
    for (let index = 0; index < data.intervals.length; index++) {
      const row = data.intervals[index];
      if (row.frequency > 0 && compare(pN, rational(beforeGroup + row.frequency)) <= 0) {
        selectedInterval = row;
        const next = data.intervals.slice(index + 1).find(candidate => candidate.frequency > 0);
        plateau = compare(pN, rational(beforeGroup + row.frequency)) === 0 && !!next && compare(row.upper, next.lower) < 0;
        if (plateau && next) nextLower = next.lower;
        break;
      }
      beforeGroup += row.frequency;
    }
  }

  const stages = [
    [t('準備數據', 'Prepare the data'), t(`n = ${data.n}，代表數據的總頻數；重複數值也要逐項計算。`, `n = ${data.n} is the total number of observations; repeated values each count.`)],
    [t('由小至大排序', 'Sort from smallest to largest'), data.kind === 'interval'
      ? t('先按組界排列，逐組將頻數 fᵢ 相加，得到累積頻數 F。', 'Order classes by boundaries and add frequencies fᵢ to obtain cumulative frequencies F.')
      : topic === 'median'
        ? t('排列所有數值；相同數值按其頻數 fᵢ 重複。', 'Order all values, repeating each according to its frequency fᵢ.')
        : t(`將排序後的數據分成兩半；本頁${inclusive ? '包含' : '排除'}奇數項的整體中位數，選取${topic === 'q1' ? '較小' : '較大'}的一半。`, `Split ordered data into halves; for odd n we ${inclusive ? 'include' : 'exclude'} the overall median.`)],
    [t('找出位置', 'Locate the position'), data.kind === 'interval'
      ? t('p 是分位比例；pn 是目標累積頻數 F。利用累積頻數表找出目標所在組。', 'p is the proportion; pn is the target cumulative frequency F.')
      : positions.length
        ? t(`由所選範圍的中間位置，找到排序中的第 ${positions.join('、')} 項。位置是序號，不是數值。`, `Locate observation ${positions.join(' and ')} in the ordered list. Positions are indices, not values.`)
        : t('所選半組沒有數據，沒有四分位數位置。', 'The selected half is empty, so no quartile position exists.')],
    [t('讀取答案', 'Read the answer'), data.kind === 'interval'
      ? (plateau ? t('目標落在累積頻數平坦空隙；取空隙中點作估計。', 'Target lies on a cumulative-frequency plateau; take gap midpoint.')
        : t('假設組內均勻分佈，按組距比例線性內插；答案為估計值。', 'Assume uniform distribution inside the class and interpolate.'))
      : positions.length === 0 ? t('半組為空，四分位數不適用。', 'The half is empty, so the quartile is unavailable.')
        : positions.length === 2 ? t('讀出兩個位置的數值，相加除以 2。', 'Read the values at both positions, add them and divide by 2.')
          : t('讀出該位置的數值，即為答案。', 'Read the value at that position to obtain the answer.')],
  ];

  const intervalFormula = selectedInterval ? (plateau && nextLower
    ? `\\frac{${fmt(selectedInterval.upper)}+\\left(${fmt(nextLower)}\\right)}{2}=${output}`
    : `${fmt(selectedInterval.lower)}+\\frac{${fmt(pN)}-${beforeGroup}}{${selectedInterval.frequency}}\\left(${fmt(selectedInterval.upper)}-\\left(${fmt(selectedInterval.lower)}\\right)\\right)=${output}`) : '';

  const visibleIndexes = data.kind === 'raw'
    ? data.sorted.map((_, i) => i).filter(i => data.n <= 60 || i < 10 || i >= data.n - 6 || positions.some(p => Math.abs((p - 1) - i) <= 2))
    : [];
  const localPositionFormula = count === 0 ? '' : count % 2
    ? `\\frac{k+1}{2}=\\frac{${count}+1}{2}=${(count + 1) / 2}`
    : `\\frac{k}{2}=${count / 2},\\quad \\frac{k}{2}+1=${count / 2 + 1}`;

  const discretePosVals = data.kind !== 'interval'
    ? positions.map(p => valueAtOrderStatistic(data as DiscreteDataset, p))
    : [];

  return (
    <div className="panel play-panel">
      <div className="panel-head">
        <div className="panel-title">
          <span className="panel-icon"><Play size={15} fill="currentColor" /></span>
          <div>
            <h3>{t('一步一步，看懂位置', 'See the position, step by step')}</h3>
            <small>INTERACTIVE POSITION WALKTHROUGH</small>
          </div>
        </div>
        <span className="step-count">{t('步驟', 'STEP')} {step + 1} / 4</span>
      </div>
      <div className="panel-body">
        {/* Final answer shown IMMEDIATELY — never hidden behind "?" */}
        <div className="result-card result-card-immediate">
          <div>
            <div className="result-label">{data.kind === 'interval' ? t('即時估計答案', 'IMMEDIATE ESTIMATE') : t('即時精確答案', 'IMMEDIATE EXACT ANSWER')}</div>
            <div className="result-name">{modeLabel(topic, data, lang)}</div>
          </div>
          <div className="result-value">
            {output ? (
              <>
                <MathText tex={output} />
                {outRat && !isIntegerRational(outRat) && <small className="result-approx"> ≈ {formatDecimalApprox(toNumber(outRat))}</small>}
              </>
            ) : t('不適用', 'N/A')}
          </div>
        </div>

        <div className="step-track">{[0, 1, 2, 3].map(i => <span key={i} className={i <= step ? 'done' : ''} />)}</div>
        <h4 className="step-title">{stages[step][0]}</h4>
        <p className="step-desc">{stages[step][1]}</p>

        <div className="number-stage">
          {data.kind === 'raw' ? (
            <div className="number-line">
              {visibleIndexes.map((i, j) => {
                const isTarget = step >= 2 && positions.includes(i + 1);
                const half = step === 1 && topic === 'q1' && i < lowerEnd ? 'lower' : step === 1 && topic === 'q3' && i >= upperStart ? 'upper' : '';
                const prior = visibleIndexes[j - 1];
                return (
                  <span key={`${step === 0 ? 'original' : 'sorted'}-${i}`} className={`number-cell ${isTarget ? 'highlight' : ''} ${half}`}>
                    {prior !== undefined && i - prior > 1 && <span className="position">···</span>}
                    <span className="position">{t('第', '#')}{i + 1}{t('項', '')}</span>
                    <span className="number"><MathText tex={fmt(shownValues[i])} /></span>
                  </span>
                );
              })}
            </div>
          ) : (
            <GroupTable dataset={data} targets={data.kind === 'interval' ? [target] : positions} stage={step} lang={lang} />
          )}
        </div>

        {step === 2 && data.kind !== 'interval' && count > 0 && (
          <div className="formula-panel"><MathText tex={localPositionFormula} block /></div>
        )}
        {step === 2 && data.kind === 'interval' && (
          <div className="formula-panel"><MathText tex={`p=\\frac{${quarter}}{4},\\quad n=${data.n},\\quad pn=\\frac{${quarter}}{4}\\times ${data.n}=${fmt(pN)}`} block /></div>
        )}
        {step === 3 && data.kind === 'interval' && selectedInterval && (
          <div className="formula-panel"><MathText tex={intervalFormula} block /></div>
        )}
        {step === 3 && data.kind !== 'interval' && positions.length > 0 && (
          <div className="formula-panel">
            <MathText
              tex={positions.length === 2
                ? `\\frac{${fmt(discretePosVals[0])}+\\left(${fmt(discretePosVals[1])}\\right)}{2}=${output}`
                : `x_{(${positions[0]})}=${output}`}
              block
            />
          </div>
        )}

        <div className="controls">
          <button
            className="primary-btn"
            disabled={reduced}
            title={reduced ? t('已啟用減少動態效果，請手動逐步瀏覽。', 'Reduced motion is enabled; navigate steps manually.') : undefined}
            onClick={() => { if (prefersReducedMotion()) return; if (step === 3) setStep(0); setPlaying(!playing); }}
          >
            {playing ? <Pause size={13} fill="currentColor" /> : <Play size={13} fill="currentColor" />}
            {playing ? t('暫停', 'Pause') : t('播放動畫', 'Play animation')}
          </button>
          <button className="secondary-btn" disabled={step === 0} onClick={() => { setPlaying(false); setStep(Math.max(step - 1, 0)); }}>
            <SkipBack size={13} />{t('上一步', 'Back')}
          </button>
          <button className="secondary-btn" disabled={step === 3} onClick={() => { setPlaying(false); setStep(Math.min(step + 1, 3)); }}>
            <SkipForward size={13} />{t('下一步', 'Next')}
          </button>
          <button className="icon-btn" aria-label={t('重設動畫', 'Reset animation')} title={t('重設', 'Reset')} onClick={() => { setPlaying(false); setStep(0); }}>
            <RotateCcw size={14} />
          </button>
        </div>
        {reduced && <p className="format-hint" role="status">{t('已依減少動態效果設定停用自動播放；仍可手動逐步瀏覽。', 'Autoplay is disabled because reduced motion is preferred; manual steps remain available.')}</p>}
      </div>
    </div>
  );
}

function transformParams(operation: string, constant: string, offset: string): { a: Rational; b: Rational } | null {
  try {
    const k = parseRational(constant);
    let a = rational(1), b = rational(0);
    if (operation === '+') b = k;
    if (operation === '-') b = sub(rational(0), k);
    if (operation === '×') a = k;
    if (operation === '÷') a = div(rational(1), k);
    if (operation === '×' || operation === '÷') b = parseRational(offset);
    return { a, b };
  } catch {
    return null;
  }
}

function TransformPanel({
  lang, data, original, transformed, changed, params,
  operation, setOperation, constant, setConstant, offset, setOffset, active, setActive,
}: {
  lang: Language;
  data: Dataset;
  original: Summary;
  transformed: Dataset | null;
  changed: Summary | null;
  params: { a: Rational; b: Rational } | null;
  operation: string;
  setOperation: (v: string) => void;
  constant: string;
  setConstant: (v: string) => void;
  offset: string;
  setOffset: (v: string) => void;
  active: boolean;
  setActive: (v: boolean) => void;
}) {
  const t = useT(lang);
  const error = params ? '' : t('請輸入有效常數（支援分數）；除數不能為零。', 'Enter a valid constant (fractions allowed); divisor cannot be zero.');
  const cleanEq = params ? formatLinearTransformLatex(params.a, params.b) : '\\text{—}';

  const quickTransforms = [
    { label: 'x + 5', op: '+', c: '5', o: '0' },
    { label: 'x − 3', op: '-', c: '3', o: '0' },
    { label: '2x', op: '×', c: '2', o: '0' },
    { label: '2x − 5', op: '×', c: '2', o: '-5' },
    { label: '−x', op: '×', c: '-1', o: '0' },
    { label: '½x + 3', op: '÷', c: '2', o: '3' },
  ];

  const rows: { name: string; rule: string; before: string | null; beforeApprox?: string; after: string | null; afterApprox?: string; kind: 'centre' | 'spread' }[] = [
    {
      name: t('平均數 x̄', 'Mean x̄'), rule: 'ax̄ + b', kind: 'centre',
      before: fmt(original.mean), beforeApprox: isIntegerRational(original.mean) ? undefined : formatDecimalApprox(original.meanApprox),
      after: changed ? fmt(changed.mean) : null, afterApprox: changed && !isIntegerRational(changed.mean) ? formatDecimalApprox(changed.meanApprox) : undefined,
    },
    {
      name: t('中位數 Q₂', 'Median Q₂'), rule: 'aQ₂ + b', kind: 'centre',
      before: fmt(original.median), beforeApprox: isIntegerRational(original.median) ? undefined : formatDecimalApprox(toNumber(original.median)),
      after: changed ? fmt(changed.median) : null, afterApprox: changed && !isIntegerRational(changed.median) ? formatDecimalApprox(toNumber(changed.median)) : undefined,
    },
    {
      name: t('分佈域 Range', 'Range'), rule: '|a|R', kind: 'spread',
      before: original.range ? fmt(original.range) : null,
      after: changed?.range ? fmt(changed.range) : null,
    },
    {
      name: t('四分位距 IQR', 'IQR'), rule: '|a|·IQR', kind: 'spread',
      before: original.iqr ? fmt(original.iqr) : null,
      after: changed?.iqr ? fmt(changed.iqr) : null,
    },
    {
      name: t('總體方差 σ²', 'Pop Variance σ²'), rule: 'a²σ²', kind: 'spread',
      before: fmt(original.variance), beforeApprox: isIntegerRational(original.variance) ? undefined : formatDecimalApprox(original.varianceApprox),
      after: changed ? fmt(changed.variance) : null, afterApprox: changed && !isIntegerRational(changed.variance) ? formatDecimalApprox(changed.varianceApprox) : undefined,
    },
    {
      name: t('總體標準差 σ', 'Pop SD σ'), rule: '|a|σ', kind: 'spread',
      before: original.sdLatex, beforeApprox: isSqrtExactInteger(original.variance) ? undefined : formatDecimalApprox(original.sdApprox),
      after: changed?.sdLatex ?? null, afterApprox: changed && !isSqrtExactInteger(changed.variance) ? formatDecimalApprox(changed.sdApprox) : undefined,
    },
  ];

  return (
    <div className="panel play-panel">
      <div className="panel-head">
        <div className="panel-title">
          <span className="panel-icon"><Sparkles size={15} /></span>
          <div>
            <h3>{t('線性變換工作台 y = ax + b', 'Linear Transform Workbench (y = ax + b)')}</h3>
            <small>{t('即時比較集中趨勢（跟隨 +b）與離差（不受 +b 影響）', 'COMPARE CENTRE (SHIFTS WITH +b) VS SPREAD (INVARIANT TO +b)')}</small>
          </div>
        </div>
        <button type="button" className={`secondary-btn ${active ? 'btn-active-pill' : ''}`} disabled={!params && !active} onClick={() => setActive(!active)}>
          {active ? t('已套用至全站 · 按此還原', 'Applied globally · Reset') : t('套用至其他分頁', 'Apply across studio')}
        </button>
      </div>
      <div className="panel-body">
        <div className="preset-strip" role="group" aria-label={t('常用變換快捷按鈕', 'Quick transforms')}>
          {quickTransforms.map(qt => (
            <button
              key={qt.label}
              type="button"
              className="preset-chip"
              onClick={() => { setOperation(qt.op); setConstant(qt.c); setOffset(qt.o); }}
            >
              y = {qt.label}
            </button>
          ))}
        </div>

        <div className="transform-row-inline">
          <div className="transform-fields">
            <span>y = x</span>
            <select className="select-control" value={operation} style={{ width: 64 }} onChange={e => setOperation(e.target.value)} aria-label={t('運算', 'Operation')}>
              {['+', '-', '×', '÷'].map(op => <option key={op}>{op}</option>)}
            </select>
            <input id="transform-constant" className="numeric-control" style={{ width: 78 }} inputMode="decimal" value={constant} onChange={e => setConstant(e.target.value)} aria-label={t('常數', 'Constant')} />
            {(operation === '×' || operation === '÷') && (
              <>
                <span className="tf-plus">+</span>
                <input id="transform-offset" className="numeric-control" style={{ width: 78 }} inputMode="decimal" value={offset} onChange={e => setOffset(e.target.value)} aria-label={t('平移常數 b', 'Shift offset b')} />
              </>
            )}
          </div>
          <div className="tf-eq-badge">
            <MathText tex={cleanEq} />
          </div>
        </div>

        {error && <div className="validation" role="alert">{error}</div>}

        <div className="tf-table-wrap">
          <table className="frequency-list tf-compare-table">
            <thead>
              <tr>
                <th>{t('統計量', 'Measure')}</th>
                <th>{t('規律', 'Rule')}</th>
                <th>{t('變換前 (x)', 'Before (x)')}</th>
                <th>{t('變換後 (y)', 'After (y)')}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(r => (
                <tr key={r.name} className={r.kind === 'centre' ? 'tf-row-centre' : 'tf-row-spread'}>
                  <td><strong>{r.name}</strong></td>
                  <td><span className="tf-rule-pill">{r.rule}</span></td>
                  <td>
                    {r.before ? <><MathText tex={r.before} />{r.beforeApprox && <small className="tf-approx"> ≈ {r.beforeApprox}</small>}</> : t('不適用', 'N/A')}
                  </td>
                  <td>
                    {r.after ? <><MathText tex={r.after} />{r.afterApprox && <small className="tf-approx"> ≈ {r.afterApprox}</small>}</> : t('不適用', 'N/A')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {data.kind === 'interval' && <p className="format-hint">{t('組距資料的相關結果為估計值；確切分佈域未知。', 'Grouped results are midpoint/interpolated estimates; exact range is unknown.')}</p>}
      </div>
    </div>
  );
}

function App() {
  const [lang, setLang] = useState<Language>(() => stored('statspace-lang', 'zh'));
  const initialHash = typeof window === 'undefined' ? '' : window.location.hash;
  const initialRoute = modeFromHash(initialHash);
  const [studioMode, setStudioMode] = useState<StudioMode>(initialRoute.mode);
  const [topic, setTopic] = useState<TopicId>(initialRoute.topic);
  const [graphsSubTab, setGraphsSubTab] = useState<'charts' | 'exam'>('charts');
  const [kind, setKind] = useState<DatasetKind>(() => stored('statspace-kind', 'raw'));
  const [texts, setTexts] = useState<Record<DatasetKind, string>>(() => ({ ...SAMPLES, ...stored('statspace-inputs', {}) }));
  const [inclusive, setInclusive] = useState<boolean>(() => stored('statspace-inclusive', false));
  const [zInput, setZInput] = useState('10');
  const [historyOpen, setHistoryOpen] = useState(false);
  const [operation, setOperation] = useState('×');
  const [constant, setConstant] = useState('2');
  const [offset, setOffset] = useState('-5');
  const [transformActive, setTransformActive] = useState(false);

  const t = useT(lang);
  const current = getTopic(topic);

  useEffect(() => { document.documentElement.lang = lang === 'zh' ? 'zh-Hant' : 'en'; }, [lang]);
  useEffect(() => { persist('statspace-lang', lang); }, [lang]);
  useEffect(() => { persist('statspace-kind', kind); }, [kind]);
  useEffect(() => { persist('statspace-inputs', texts); }, [texts]);
  useEffect(() => { persist('statspace-inclusive', inclusive); }, [inclusive]);

  const computation = useMemo(() => {
    try {
      const d = parseDataset(kind, texts[kind]);
      return { data: d, s: summary(d, inclusive), error: null };
    } catch (e) {
      return { data: null, s: null, error: e instanceof Error ? e.message : 'Invalid data' };
    }
  }, [kind, texts, inclusive]);

  const baseData = computation.data, baseSummary = computation.s, error = computation.error;
  const parameters = useMemo(() => transformParams(operation, constant, offset), [operation, constant, offset]);
  const transformedPreview = useMemo(
    () => (baseData && parameters ? transformDataset(baseData, parameters.a, parameters.b) : null),
    [baseData, parameters],
  );
  const transformedSummary = useMemo(
    () => (transformedPreview ? summary(transformedPreview, inclusive) : null),
    [transformedPreview, inclusive],
  );

  const activeData = useMemo(
    () => (baseData && transformActive && parameters ? transformDataset(baseData, parameters.a, parameters.b) : baseData),
    [baseData, transformActive, parameters],
  );
  const activeSummary = useMemo(
    () => (activeData ? summary(activeData, inclusive) : null),
    [activeData, inclusive],
  );

  const isTransformMode = studioMode === 'transform';
  const data = isTransformMode ? baseData : activeData;
  const s = isTransformMode ? baseSummary : activeSummary;

  let zError = '', zInputInvalid = false;
  let zResult: ReturnType<typeof zScoreExact> = null;
  if (topic === 'z' && s) {
    try {
      const xVal = parseRational(zInput);
      if (s.variance.numerator === 0n) {
        zError = t('標準差 σ = 0，標準分未定義。', 'SD σ = 0, so z-score is undefined.');
      } else {
        zResult = zScoreExact(xVal, s.mean, s.variance);
      }
    } catch {
      zInputInvalid = true;
      zError = t('請輸入有效數值或分數 x。', 'Enter a valid number or fraction for x.');
    }
  }

  const rawValues = useMemo(() => {
    if (!baseData || kind !== 'raw') return [];
    try {
      const original = tokenizeRaw(texts.raw).map(parseRational);
      return transformActive && parameters && !isTransformMode
        ? original.map(x => add(mul(parameters.a, x), parameters.b))
        : original;
    } catch {
      return [];
    }
  }, [baseData, kind, texts.raw, transformActive, parameters, isTransformMode]);

  const switchMode = (nextMode: StudioMode) => {
    setStudioMode(nextMode);
    if (nextMode === 'boxplot') {
      setTopic('iqr');
      window.history?.replaceState?.(null, '', '#iqr');
    } else if (nextMode === 'transform') {
      if (topic !== 'centralTransform' && topic !== 'spreadTransform') setTopic('spreadTransform');
      window.history?.replaceState?.(null, '', '#spreadTransform');
    } else if (nextMode === 'unknown') {
      setTopic('unknownFrequency');
      window.history?.replaceState?.(null, '', '#unknownFrequency');
    } else if (nextMode === 'combined') {
      window.history?.replaceState?.(null, '', '#combined');
    } else if (nextMode === 'graphs') {
      setTopic('charts');
      window.history?.replaceState?.(null, '', '#charts');
    } else {
      if (!overviewTopics.includes(topic)) setTopic('sd');
      window.history?.replaceState?.(null, '', `#${overviewTopics.includes(topic) ? topic : 'sd'}`);
    }
  };

  const selectOverviewTopic = (id: TopicId) => {
    setTopic(id);
    if (studioMode !== 'overview' && studioMode !== 'boxplot') {
      setStudioMode('overview');
    }
    window.history?.replaceState?.(null, '', `#${id}`);
  };

  const handleLoadPreset = (presetKind: DatasetKind, text: string) => {
    setKind(presetKind);
    setTexts(prev => ({ ...prev, [presetKind]: text }));
    setTransformActive(false);
  };

  const plotValues = data && s
    ? [
      ...(data.kind === 'interval' ? data.intervals.flatMap(r => [r.lower, r.upper]) : data.rows.map(r => r.value)),
      ...[s.min, s.q1, s.median, s.q3, s.max].filter((r): r is Rational => r !== null),
    ]
    : [];
  const represented = new Map<number, Rational>();
  const plotSafe = plotValues.every(r => {
    const n = toNumber(r);
    if (!Number.isFinite(n) || (n === 0 && r.numerator !== 0n)) return false;
    const prior = represented.get(n);
    if (prior && compare(prior, r) !== 0) return false;
    represented.set(n, r);
    return true;
  });

  const chartData = data && s ? {
    lang,
    kind: data.kind,
    values: data.kind === 'interval' ? [] : data.sorted.map(toNumber),
    intervals: data.intervals.map(r => ({ lo: toNumber(r.lower), hi: toNumber(r.upper), f: r.frequency })),
    frequencyRows: data.kind === 'frequency' ? data.rows.map(r => ({ value: toNumber(r.value), frequency: r.frequency })) : undefined,
    stemEligible: data.kind !== 'interval' && data.rows.every(r => r.value.denominator === 1n),
    dataVersion: JSON.stringify([data.kind, data.n, s.mean, s.variance], (_k, v) => (typeof v === 'bigint' ? v.toString() : v)),
    summary: {
      min: s.min ? toNumber(s.min) : null,
      q1: s.q1 ? toNumber(s.q1) : null,
      median: toNumber(s.median),
      q3: s.q3 ? toNumber(s.q3) : null,
      max: s.max ? toNumber(s.max) : null,
    },
  } : null;

  const navPills: { id: StudioMode; zh: string; en: string; icon: typeof Sigma }[] = [
    { id: 'overview', zh: '數據總覽與步驟', en: 'Overview & Steps', icon: Sigma },
    { id: 'boxplot', zh: '盒鬚圖與分位數', en: 'Boxplot & IQR', icon: Layers3 },
    { id: 'transform', zh: '線性變換 ax+b', en: 'Linear ax+b', icon: TrendingUp },
    { id: 'unknown', zh: '未知頻數推算', en: 'Unknown Freq', icon: SlidersHorizontal },
    { id: 'combined', zh: '合併組標準差', en: 'Combined SD', icon: Users },
    { id: 'graphs', zh: '圖表與公式', en: 'Graphs & Exam', icon: BarChart3 },
  ];

  const defaultVisualTab: VisualTab = studioMode === 'boxplot' ? 'boxplot' : (kind === 'interval' ? 'histogram' : 'boxplot');
  const transformEqText = parameters ? formatLinearTransformLatex(parameters.a, parameters.b).replace(/\\frac\{([^}]+)\}\{([^}]+)\}/g, '$1/$2') : '';

  return (
    <div className="studio-shell">
      {/* Compact 46px Single-Row Studio Header */}
      <header className="studio-header">
        <a
          className="studio-brand"
          href="#sd"
          onClick={e => { e.preventDefault(); switchMode('overview'); }}
        >
          <Logo />
          <span className="studio-brand-text">Stat<span>Space</span></span>
        </a>

        <nav className="studio-nav" aria-label={t('功能分頁導覽', 'Studio modes')}>
          {navPills.map(pill => {
            const Icon = pill.icon;
            return (
              <button
                key={pill.id}
                type="button"
                className={`studio-pill ${studioMode === pill.id ? 'active' : ''}`}
                aria-current={studioMode === pill.id ? 'page' : undefined}
                onClick={() => switchMode(pill.id)}
              >
                <Icon size={13} aria-hidden="true" />
                <span>{lang === 'zh' ? pill.zh : pill.en}</span>
              </button>
            );
          })}
        </nav>

        <div className="studio-actions">
          <button
            type="button"
            className="version-trigger"
            onClick={() => setHistoryOpen(true)}
            aria-label={t('查看版本歷程', 'View version history')}
          >
            v2.0
          </button>
          <button
            type="button"
            className="language"
            onClick={() => setLang(lang === 'zh' ? 'en' : 'zh')}
            aria-label={lang === 'zh' ? 'Switch to English' : '切換至中文'}
          >
            {lang === 'zh' ? '繁中 / EN' : 'EN / 繁中'}
          </button>
        </div>
      </header>

      {/* Main 1-Page Locked Studio Body */}
      <main className="studio-body">
        {studioMode === 'unknown' ? (
          <div className="studio-single-scroll">
            <h1 className="sr-only">{t('未知頻數極值', 'Unknown frequency')}</h1>
            <UnknownFrequencyExplorer lang={lang} />
          </div>
        ) : studioMode === 'combined' ? (
          <CombinedGroupsLab lang={lang} />
        ) : (
          <div className="studio-grid">
            {/* LEFT COLUMN (~40%): Compact DataEditor + Instant All-Stats KPI Grid */}
            <aside className="studio-left">
              <DataEditor
                lang={lang}
                kind={kind}
                setKind={setKind}
                texts={texts}
                setTexts={setTexts}
                inclusive={inclusive}
                setInclusive={setInclusive}
                data={baseData}
                error={error}
                transformed={transformActive && !!parameters}
                suspended={transformActive && !parameters}
                onReturn={() => setTransformActive(false)}
                onLoadPreset={handleLoadPreset}
              />

              {data && s && (
                <KpiGrid
                  lang={lang}
                  data={data}
                  s={s}
                  activeTopic={topic}
                  onSelectTopic={id => {
                    if (id === 'iqr') {
                      setStudioMode('boxplot');
                      setTopic('iqr');
                      window.history?.replaceState?.(null, '', '#iqr');
                    } else {
                      selectOverviewTopic(id);
                    }
                  }}
                />
              )}
            </aside>

            {/* RIGHT COLUMN (~60%): Vibrant Visual Studio + Intuition Tip + Textbook Workbench */}
            <section className="studio-right" aria-label={t('互動圖像與推導區', 'Interactive visual and derivation studio')}>
              {!data || !s ? (
                <div className="panel">
                  <div className="empty">
                    <CircleHelp size={22} />
                    <p>{t('請先在數據工作區輸入有效資料。', 'Enter valid data in the workspace to begin.')}</p>
                  </div>
                </div>
              ) : studioMode === 'graphs' ? (
                <>
                  <div className="sub-pill-bar" role="tablist">
                    <button type="button" role="tab" aria-selected={graphsSubTab === 'charts'} className={`sub-pill ${graphsSubTab === 'charts' ? 'active' : ''}`} onClick={() => setGraphsSubTab('charts')}>
                      {t('分步互動構圖 (四合一)', 'Interactive Chart Walkthroughs')}
                    </button>
                    <button type="button" role="tab" aria-selected={graphsSubTab === 'exam'} className={`sub-pill ${graphsSubTab === 'exam' ? 'active' : ''}`} onClick={() => setGraphsSubTab('exam')}>
                      {t('HKDSE 試題參考與公式表', 'HKDSE Exam & Formula Sheet')}
                    </button>
                  </div>
                  {graphsSubTab === 'charts' && chartData ? (
                    plotSafe ? <Charts {...chartData} /> : (
                      <div className="input-error">
                        {t('數據精度超出圖表可安全呈現的範圍；左側精確計算結果仍可用。', 'Values exceed safe graphing precision; exact calculations remain available.')}
                      </div>
                    )
                  ) : (
                    <>
                      <section className="panel formula-sheet-card">
                        <div className="panel-head">
                          <div className="panel-title">
                            <span className="panel-icon"><BookOpen size={15} /></span>
                            <div>
                              <h3>{t('HKDSE 統計核心公式速查', 'HKDSE Essential Statistics Formula Sheet')}</h3>
                              <small>{t('統一符號：n = 總頻數 · fᵢ = 頻數 · F = 累積頻數', 'UNIFIED NOTATION: n = TOTAL · fᵢ = FREQUENCY · F = CUMULATIVE')}</small>
                            </div>
                          </div>
                        </div>
                        <div className="panel-body formula-sheet-grid">
                          {topics.filter(item => ['mean', 'median', 'iqr', 'variance', 'sd', 'z', 'spreadTransform'].includes(item.id)).map(item => (
                            <div key={item.id} className="formula-sheet-item">
                              <strong>{item.label[lang]}</strong>
                              <MathText tex={item.formula[lang]} block />
                            </div>
                          ))}
                        </div>
                      </section>
                      <ExamReference
                        lang={lang}
                        topic={topic === 'charts' ? 'charts' : topic}
                        onLoadExample={(exampleKind, text) => {
                          setKind(exampleKind);
                          setTexts(old => ({ ...old, [exampleKind]: text }));
                          setTransformActive(false);
                          setStudioMode('overview');
                        }}
                      />
                    </>
                  )}
                </>
              ) : studioMode === 'transform' ? (
                <>
                  <VisualStudio
                    lang={lang}
                    data={data}
                    s={s}
                    defaultTab="boxplot"
                    compareData={transformedPreview}
                    compareSummary={transformedSummary}
                    transformLabel={transformEqText}
                  />
                  <div className="intuition-tip">
                    <Lightbulb size={15} />
                    <div>
                      <strong>{t('直覺提示：為何 +b 不改標準差，×a 卻改？', 'Intuition Tip: Why +b keeps SD unchanged while ×a scales it')}</strong>
                      <p>{getTopic('spreadTransform').intuition[lang]}</p>
                    </div>
                  </div>
                  <TransformPanel
                    lang={lang}
                    data={data}
                    original={s}
                    transformed={transformedPreview}
                    changed={transformedSummary}
                    params={parameters}
                    operation={operation}
                    setOperation={setOperation}
                    constant={constant}
                    setConstant={setConstant}
                    offset={offset}
                    setOffset={setOffset}
                    active={transformActive}
                    setActive={setTransformActive}
                  />
                  <div className="sub-pill-bar">
                    <button type="button" className={`sub-pill ${topic === 'centralTransform' ? 'active' : ''}`} onClick={() => setTopic('centralTransform')}>
                      {t('集中趨勢變換推導', 'Centre transform steps')}
                    </button>
                    <button type="button" className={`sub-pill ${topic === 'spreadTransform' ? 'active' : ''}`} onClick={() => setTopic('spreadTransform')}>
                      {t('離差變換推導 (σ, IQR)', 'Spread transform steps (σ, IQR)')}
                    </button>
                  </div>
                  <DerivationPlayer
                    lang={lang}
                    topic={topic === 'centralTransform' ? 'centralTransform' : 'spreadTransform'}
                    data={data}
                    s={s}
                    inclusive={inclusive}
                    zInput={zInput}
                    operation={operation}
                    constant={constant}
                    offset={offset}
                  />
                </>
              ) : studioMode === 'boxplot' ? (
                <>
                  <VisualStudio lang={lang} data={data} s={s} defaultTab="boxplot" />
                  <div className="intuition-tip">
                    <Lightbulb size={15} />
                    <div>
                      <strong>{t('直覺提示 · 盒鬚圖與 IQR', 'Intuition Tip · Boxplot & IQR')}</strong>
                      <p>{getTopic('iqr').intuition[lang]}</p>
                    </div>
                  </div>
                  <IqrPlayer lang={lang} data={data} s={s} inclusive={inclusive} rawValues={rawValues} />
                  <DerivationPlayer
                    lang={lang}
                    topic="iqr"
                    data={data}
                    s={s}
                    inclusive={inclusive}
                    zInput={zInput}
                    operation={operation}
                    constant={constant}
                    offset={offset}
                  />
                </>
              ) : (
                /* OVERVIEW & TEXTBOOK STEPS MODE */
                <>
                  <VisualStudio lang={lang} data={data} s={s} defaultTab={defaultVisualTab} />

                  <div className="sub-pill-bar" role="tablist" aria-label={t('選擇統計量步驟', 'Select statistic derivation')}>
                    {overviewTopics.map(tid => {
                      const item = getTopic(tid);
                      return (
                        <button
                          key={tid}
                          type="button"
                          role="tab"
                          aria-selected={topic === tid}
                          className={`sub-pill ${topic === tid ? 'active' : ''}`}
                          onClick={() => selectOverviewTopic(tid)}
                        >
                          {item.shortLabel[lang]}
                        </button>
                      );
                    })}
                  </div>

                  <div className="intuition-tip">
                    <Lightbulb size={15} />
                    <div>
                      <strong>{t('直覺提示', 'Intuition Tip')} · {current.label[lang]}</strong>
                      <p>{current.intuition[lang]}</p>
                    </div>
                  </div>

                  {topic === 'z' && (
                    <section className="panel z-bar-card">
                      <label className="z-bar-label" htmlFor="z-input">
                        <span>{t('輸入比較數值 x（支援分數）：', 'Value x to standardize (fractions ok):')}</span>
                        <input
                          className="numeric-control z-bar-input"
                          id="z-input"
                          value={zInput}
                          onChange={e => setZInput(e.target.value)}
                          inputMode="decimal"
                          aria-invalid={zInputInvalid}
                          aria-describedby={zError ? 'z-input-error' : undefined}
                        />
                      </label>
                      {zResult && !zError && (
                        <div className="z-bar-answer">
                          <MathText tex={`z = ${zResult.simplifiedLatex} \\approx ${formatDecimalApprox(zResult.approx)}`} />
                        </div>
                      )}
                      {zError && <p className="validation" id="z-input-error" role="alert">{zError}</p>}
                    </section>
                  )}

                  {positionsTopics.includes(topic) && (
                    <PositionPlayer lang={lang} topic={topic} data={data} s={s} inclusive={inclusive} rawValues={rawValues} />
                  )}

                  <DerivationPlayer
                    lang={lang}
                    topic={topic}
                    data={data}
                    s={s}
                    inclusive={inclusive}
                    zInput={zInput}
                    operation={operation}
                    constant={constant}
                    offset={offset}
                  />

                  {(topic === 'median' || topic === 'sd') && (
                    <div className="quick-jump-row">
                      <button type="button" className="secondary-btn" onClick={() => switchMode('unknown')}>
                        {t('前往「未知頻數極值」互動推算', 'Open Unknown Frequency Explorer')} <ArrowRight size={13} />
                      </button>
                      <button type="button" className="secondary-btn" onClick={() => switchMode('combined')}>
                        {t('前往「合併組標準差」計算機', 'Open Combined-Group SD Calculator')} <ArrowRight size={13} />
                      </button>
                    </div>
                  )}
                </>
              )}
            </section>
          </div>
        )}
      </main>

      {historyOpen && <VersionHistory lang={lang} onClose={() => setHistoryOpen(false)} />}
    </div>
  );
}

export default App;

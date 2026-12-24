import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Lightbulb,
  Play,
  Plus,
  RotateCcw,
  Scale,
  Sparkles,
  Square,
  Trash2,
} from 'lucide-react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { Language } from '../App';
import {
  analyzeDiscreteDistribution,
  BINOMIAL_SCENARIOS,
  binomialQueryLatex,
  binomialStatsLatex,
  buildDiscreteCdf,
  computeBinomialDistribution,
  DISCRETE_PRESETS,
  discreteEvLatex,
  discreteSdLatex,
  discreteVarLatex,
  formatCleanDecimal,
  normalizeDiscreteRows,
  parseProbabilityInput,
  parseRealInput,
  queryBinomial,
  sampleFromCdf,
  type BinomialQueryMode,
  type DiscreteRow,
} from '../lib/distributions';
import MathFormula, { InlineMath } from './MathFormula';
import './EVDistributionLab.css';

type LabMode = 'discrete' | 'binomial';
type DiscreteRightTab = 'chart' | 'lln';

interface LlnPoint {
  trial: number;
  mean: number;
  theory: number;
}

interface LlnState {
  trials: number;
  sum: number;
  sumSq: number;
  points: LlnPoint[];
  running: boolean;
  target: number;
}

function fmtNum(v: number, maxDecimals = 4): string {
  if (!Number.isFinite(v)) return '—';
  if (Math.abs(v) < 1e-12) return '0';
  if (Math.abs(v) > 0 && Math.abs(v) < 1e-4) return v.toExponential(3);
  if (Math.abs(v) >= 1e7) return v.toExponential(3);
  return v.toLocaleString('en-HK', { maximumFractionDigits: maxDecimals });
}

function fmtPct(p: number, digits = 3): string {
  if (!Number.isFinite(p)) return '—';
  const pct = p * 100;
  if (pct > 0 && pct < 0.001) return `${pct.toExponential(2)}%`;
  return `${pct.toFixed(digits)}%`;
}

function LlnTooltip({ active, payload, label, zh }: any) {
  if (!active || !payload?.length) return null;
  return (
    <div className="tooltip-box">
      <strong>{zh ? `第 ${Number(label).toLocaleString()} 次試驗` : `Trial #${Number(label).toLocaleString()}`}</strong>
      {payload.map((entry: any, i: number) => (
        <div key={i} style={{ color: entry.color, marginTop: 3 }}>
          {entry.name}: <strong>{fmtNum(Number(entry.value), 4)}</strong>
        </div>
      ))}
    </div>
  );
}

export default function EVDistributionLab({ lang }: { lang: Language }) {
  const zh = lang === 'zh';
  const tr = (z: string, e: string) => (zh ? z : e);

  const [labMode, setLabMode] = useState<LabMode>('discrete');
  const [rightTab, setRightTab] = useState<DiscreteRightTab>('chart');

  // Mode A: Discrete distribution state
  const [presetId, setPresetId] = useState<string>(DISCRETE_PRESETS[0].id);
  const [rows, setRows] = useState<DiscreteRow[]>(() => DISCRETE_PRESETS[0].rows.map((r) => ({ ...r })));
  const [hoveredDiscreteIdx, setHoveredDiscreteIdx] = useState<number | null>(null);
  const rowSeq = useRef(100);

  // LLN simulation state
  const [lln, setLln] = useState<LlnState>({
    trials: 0,
    sum: 0,
    sumSq: 0,
    points: [],
    running: false,
    target: 0,
  });
  const llnCancelRef = useRef(false);
  const llnRunIdRef = useRef(0);

  // Mode B: Binomial B(n, p) state
  const [binN, setBinN] = useState<number>(12);
  const [binP, setBinP] = useState<number>(0.4);
  const [binPRaw, setBinPRaw] = useState<string>('0.4');
  const [binK, setBinK] = useState<number>(5);
  const [binQueryMode, setBinQueryMode] = useState<BinomialQueryMode>('le');
  const [hoveredBinK, setHoveredBinK] = useState<number | null>(null);

  const stats = useMemo(() => analyzeDiscreteDistribution(rows), [rows]);
  const distKey = useMemo(() => rows.map((r) => `${r.xRaw}:${r.pRaw}`).join('|'), [rows]);

  // Reset LLN simulation whenever distribution changes
  useEffect(() => {
    llnCancelRef.current = true;
    llnRunIdRef.current++;
    setLln({ trials: 0, sum: 0, sumSq: 0, points: [], running: false, target: 0 });
  }, [distKey]);

  useEffect(() => {
    return () => {
      llnCancelRef.current = true;
      llnRunIdRef.current++;
    };
  }, []);

  // Keep binK within [0, binN]
  useEffect(() => {
    if (binK > binN) setBinK(binN);
  }, [binN, binK]);

  const binDist = useMemo(() => computeBinomialDistribution(binN, binP), [binN, binP]);
  const binQuery = useMemo(() => queryBinomial(binDist, binK, binQueryMode), [binDist, binK, binQueryMode]);

  function loadPreset(id: string) {
    const preset = DISCRETE_PRESETS.find((p) => p.id === id);
    if (!preset) return;
    setPresetId(id);
    setRows(preset.rows.map((r) => ({ ...r })));
    setHoveredDiscreteIdx(null);
  }

  function updateRow(id: string, field: 'labelZh' | 'xRaw' | 'pRaw', value: string) {
    setPresetId('custom');
    setRows((prev) =>
      prev.map((r) =>
        r.id === id
          ? field === 'labelZh'
            ? { ...r, labelZh: value, labelEn: value }
            : { ...r, [field]: value }
          : r,
      ),
    );
  }

  function addRow() {
    if (rows.length >= 12) return;
    setPresetId('custom');
    const nextNum = rows.length + 1;
    setRows((prev) => [
      ...prev,
      {
        id: `r-${++rowSeq.current}`,
        labelZh: `結果 ${nextNum}`,
        labelEn: `Case ${nextNum}`,
        xRaw: String(nextNum),
        pRaw: '0',
      },
    ]);
  }

  function removeRow(id: string) {
    if (rows.length <= 2) return;
    setPresetId('custom');
    setRows((prev) => prev.filter((r) => r.id !== id));
  }

  function handleNormalize() {
    setPresetId('custom');
    setRows((prev) => normalizeDiscreteRows(prev));
  }

  function runLln(addCount: number) {
    if (!stats.valid || lln.running) return;
    const cdf = buildDiscreteCdf(stats.rows);
    const theoryMean = stats.mean;
    const runId = ++llnRunIdRef.current;
    llnCancelRef.current = false;

    const startTrials = lln.trials;
    const targetTrials = startTrials + addCount;
    let currentTrials = startTrials;
    let sum = lln.sum;
    let sumSq = lln.sumSq;
    const existingPoints = [...lln.points];

    // Smooth chunking: ~15-25 visual animation frames
    const batchSize = addCount <= 100 ? 10 : addCount <= 1000 ? 50 : 400;
    const sampleStride = Math.max(1, Math.floor(targetTrials / 140));

    setLln((prev) => ({ ...prev, running: true, target: targetTrials }));

    const step = () => {
      if (llnCancelRef.current || llnRunIdRef.current !== runId) {
        setLln((prev) => ({ ...prev, running: false }));
        return;
      }

      const end = Math.min(targetTrials, currentTrials + batchSize);
      for (let i = currentTrials + 1; i <= end; i++) {
        const val = sampleFromCdf(cdf);
        sum += val;
        sumSq += val * val;
        // Record denser early points (first 20 trials) and uniform stride thereafter
        if (i <= 20 || i % sampleStride === 0 || i === end || i === targetTrials) {
          existingPoints.push({ trial: i, mean: sum / i, theory: theoryMean });
        }
      }
      currentTrials = end;

      // Keep total chart points bounded to <= 220 for crisp smooth rendering
      let displayPoints = existingPoints;
      if (existingPoints.length > 220) {
        const stepIdx = existingPoints.length / 200;
        const thinned: LlnPoint[] = [];
        for (let k = 0; k < 199; k++) {
          thinned.push(existingPoints[Math.floor(k * stepIdx)]);
        }
        thinned.push(existingPoints[existingPoints.length - 1]);
        displayPoints = thinned;
      }

      const finished = currentTrials >= targetTrials;
      setLln({
        trials: currentTrials,
        sum,
        sumSq,
        points: displayPoints,
        running: !finished,
        target: targetTrials,
      });

      if (!finished) {
        requestAnimationFrame(() => setTimeout(step, 0));
      }
    };

    requestAnimationFrame(() => setTimeout(step, 0));
  }

  function cancelLln() {
    llnCancelRef.current = true;
    llnRunIdRef.current++;
    setLln((prev) => ({ ...prev, running: false }));
  }

  function resetLln() {
    cancelLln();
    setLln({ trials: 0, sum: 0, sumSq: 0, points: [], running: false, target: 0 });
  }

  // Discrete SVG chart geometry
  const discreteChart = useMemo(() => {
    if (!stats.valid || stats.rows.length === 0) return null;
    // Aggregate duplicate x values for bar plotting while preserving order
    const byX = new Map<number, { x: number; p: number; labels: string[] }>();
    for (const r of stats.rows) {
      const existing = byX.get(r.x);
      const lbl = (zh ? r.labelZh : r.labelEn) || formatCleanDecimal(r.x, 2);
      if (existing) {
        existing.p += r.p;
        existing.labels.push(lbl);
      } else {
        byX.set(r.x, { x: r.x, p: r.p, labels: [lbl] });
      }
    }
    const sorted = [...byX.values()].sort((a, b) => a.x - b.x);
    const minX = sorted[0].x;
    const maxX = sorted[sorted.length - 1].x;
    const span = maxX - minX;

    // Detect extreme skew/outlier span (e.g. Mark Six $8M vs -$10) where linear x-axis would crush bars
    let minGap = Infinity;
    for (let i = 1; i < sorted.length; i++) {
      const g = sorted[i].x - sorted[i - 1].x;
      if (g > 0 && g < minGap) minGap = g;
    }
    const useCategorical = sorted.length > 2 && span > 0 && minGap < Infinity && span / minGap > 40;

    const W = 680;
    const H = 232;
    const padL = 48;
    const padR = 20;
    const padT = 26;
    const padB = 38;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;
    const maxP = Math.max(0.05, ...sorted.map((s) => s.p)) * 1.15;

    const domainMin = span === 0 ? minX - 1 : Math.min(minX, stats.mean - stats.sd) - span * 0.12;
    const domainMax = span === 0 ? maxX + 1 : Math.max(maxX, stats.mean + stats.sd) + span * 0.12;

    const mapLinearX = (val: number) =>
      padL + ((val - domainMin) / Math.max(1e-9, domainMax - domainMin)) * plotW;

    const mapCatX = (val: number) => {
      if (sorted.length === 1) return padL + plotW / 2;
      const step = plotW / sorted.length;
      if (val <= sorted[0].x) return padL + step * 0.5;
      if (val >= sorted[sorted.length - 1].x) return padL + step * (sorted.length - 0.5);
      for (let i = 0; i < sorted.length - 1; i++) {
        if (val >= sorted[i].x && val <= sorted[i + 1].x) {
          const frac = (val - sorted[i].x) / Math.max(1e-9, sorted[i + 1].x - sorted[i].x);
          return padL + (i + 0.5 + frac) * step;
        }
      }
      return padL + plotW / 2;
    };

    const toX = useCategorical ? mapCatX : mapLinearX;
    const toY = (p: number) => padT + plotH - (p / maxP) * plotH;

    const barWidth = useCategorical
      ? Math.min(52, (plotW / sorted.length) * 0.56)
      : Math.max(
          16,
          Math.min(
            50,
            sorted.length === 1
              ? 50
              : ((minGap < Infinity ? (minGap / (domainMax - domainMin)) * plotW : plotW / sorted.length) * 0.62),
          ),
        );

    const bars = sorted.map((item, idx) => {
      const cx = useCategorical ? padL + (idx + 0.5) * (plotW / sorted.length) : mapLinearX(item.x);
      const y = toY(item.p);
      return {
        idx,
        x: item.x,
        p: item.p,
        label: item.labels.join(', '),
        cx,
        y,
        h: Math.max(2, padT + plotH - y),
        w: barWidth,
      };
    });

    const meanX = Math.max(padL, Math.min(W - padR, toX(stats.mean)));
    const sdLeftX = Math.max(padL, Math.min(W - padR, toX(stats.mean - stats.sd)));
    const sdRightX = Math.max(padL, Math.min(W - padR, toX(stats.mean + stats.sd)));

    const yTicks = [0, 0.25, 0.5, 0.75, 1].map((frac) => ({
      val: maxP * frac,
      y: padT + plotH * (1 - frac),
    }));

    return { W, H, padL, padR, padT, padB, plotW, plotH, maxP, bars, meanX, sdLeftX, sdRightX, yTicks, useCategorical };
  }, [stats, zh]);

  // Binomial SVG chart geometry
  const binChart = useMemo(() => {
    const W = 680;
    const H = 244;
    const padL = 48;
    const padR = 16;
    const padT = 26;
    const padB = 34;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;
    const count = binDist.n + 1;
    const step = plotW / count;
    const barW = Math.max(4, Math.min(36, step * 0.74));
    const maxP = Math.max(0.05, binDist.maxPmf) * 1.15;

    const toX = (kVal: number) => padL + (kVal + 0.5) * step;
    const toY = (p: number) => padT + plotH - (p / maxP) * plotH;

    const meanX = Math.max(padL, Math.min(W - padR, toX(binDist.mean)));
    const sdLeftX = Math.max(padL, Math.min(W - padR, toX(binDist.mean - binDist.sd)));
    const sdRightX = Math.max(padL, Math.min(W - padR, toX(binDist.mean + binDist.sd)));
    const xLabelStride = binDist.n <= 15 ? 1 : binDist.n <= 28 ? 2 : 5;

    const yTicks = [0, 0.25, 0.5, 0.75, 1].map((frac) => ({
      val: maxP * frac,
      y: padT + plotH * (1 - frac),
    }));

    return { W, H, padL, padR, padT, padB, plotW, plotH, step, barW, maxP, toX, toY, meanX, sdLeftX, sdRightX, xLabelStride, yTicks };
  }, [binDist]);

  const activePreset = DISCRETE_PRESETS.find((p) => p.id === presetId);
  const hoveredBar =
    discreteChart && hoveredDiscreteIdx !== null
      ? discreteChart.bars[hoveredDiscreteIdx] ?? null
      : null;

  const llnSampleMean = lln.trials > 0 ? lln.sum / lln.trials : null;
  const llnSampleSd =
    lln.trials > 1
      ? Math.sqrt(Math.max(0, (lln.sumSq - (lln.sum * lln.sum) / lln.trials) / (lln.trials - 1)))
      : null;

  // Binomial intuition copy
  const binIntuition = useMemo(() => {
    const { n, p, mean, sd, modes } = binDist;
    const skewZh =
      p < 0.35
        ? '右偏（正偏）— 成功次數集中於較小值'
        : p > 0.65
          ? '左偏（負偏）— 成功次數集中於較大值'
          : '近似對稱 — 峰值位於平均值附近';
    const skewEn =
      p < 0.35
        ? 'Right-skewed — mass concentrates at lower counts'
        : p > 0.65
          ? 'Left-skewed — mass concentrates at higher counts'
          : 'Nearly symmetric — peak sits near the mean';
    const bellReady = n * p >= 5 && n * (1 - p) >= 5;
    const opZh = binQueryMode === 'eq' ? `剛好 ${binK} 次` : binQueryMode === 'le' ? `最多 ${binK} 次` : `最少 ${binK} 次`;
    const opEn = binQueryMode === 'eq' ? `exactly ${binK}` : binQueryMode === 'le' ? `at most ${binK}` : `at least ${binK}`;
    return zh
      ? `重複 ${n} 次獨立試驗（每次成功概率 ${(p * 100).toFixed(1)}%），預期成功 μ = ${fmtNum(mean, 2)} 次（標準差 σ ≈ ${fmtNum(sd, 2)}），最可能結果為 ${modes.join(' 或 ')} 次。圖形呈${skewZh}。出現「${opZh}成功」的概率為 ${fmtPct(binQuery.probability, 2)}。${bellReady ? '由於 np ≥ 5 且 n(1−p) ≥ 5，分布已十分接近鐘形常態曲線！' : ''}`
      : `In ${n} independent trials (p = ${(p * 100).toFixed(1)}%), expect μ = ${fmtNum(mean, 2)} successes (σ ≈ ${fmtNum(sd, 2)}), peaking at k = ${modes.join(' or ')}. Shape: ${skewEn}. Getting ${opEn} successes has probability ${fmtPct(binQuery.probability, 2)}.${bellReady ? ' Since np ≥ 5 and n(1−p) ≥ 5, it closely resembles a bell-shaped Normal curve!' : ''}`;
  }, [binDist, binK, binQueryMode, binQuery.probability, zh]);

  const hoveredBinBar = hoveredBinK !== null ? binDist.bars[hoveredBinK] ?? null : null;

  return (
    <div className="studio-split">
      {/* LEFT PANE: Controls & Presets */}
      <div className="studio-left">
        <div className="card studio-card">
          <div className="segmented" role="tablist" aria-label={tr('選擇分布模式', 'Distribution mode')}>
            <button
              type="button"
              role="tab"
              aria-selected={labMode === 'discrete'}
              className={labMode === 'discrete' ? 'active' : ''}
              onClick={() => setLabMode('discrete')}
            >
              {tr('離散分布 (xᵢ, pᵢ)', 'Discrete (xᵢ, pᵢ)')}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={labMode === 'binomial'}
              className={labMode === 'binomial' ? 'active' : ''}
              onClick={() => setLabMode('binomial')}
            >
              {tr('二項分布 B(n, p)', 'Binomial B(n, p)')}
            </button>
          </div>

          {labMode === 'discrete' ? (
            <>
              <div className="studio-section-head" style={{ marginTop: 12 }}>
                <div>
                  <span className="tiny-label">{tr('HKDSE 精選情境', 'CURATED HKDSE PRESETS')}</span>
                </div>
              </div>
              <div className="ev-preset-bar">
                {DISCRETE_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    className={`ev-preset-chip ${presetId === preset.id ? 'active' : ''}`}
                    onClick={() => loadPreset(preset.id)}
                  >
                    {zh ? preset.nameZh : preset.nameEn}
                  </button>
                ))}
              </div>
              {activePreset && (
                <p className="ev-preset-desc">{zh ? activePreset.descZh : activePreset.descEn}</p>
              )}

              <div className="studio-divider" />

              <div className="row between" style={{ marginBottom: 4 }}>
                <strong style={{ fontSize: 12.5, color: '#1e3c31' }}>
                  {tr('概率分布表 (xᵢ, pᵢ)', 'Probability Table (xᵢ, pᵢ)')}
                </strong>
                <span style={{ fontSize: 10, color: '#7a9185' }}>
                  {tr('支援 0.25 · 1/4 · 25%', 'Accepts 0.25 · 1/4 · 25%')}
                </span>
              </div>

              <div className="ev-table-head">
                <span>{tr('項目名稱', 'Label')}</span>
                <span>{tr('結果 xᵢ', 'Outcome xᵢ')}</span>
                <span>{tr('概率 pᵢ', 'Prob pᵢ')}</span>
                <span />
              </div>

              <div className="ev-row-list">
                {rows.map((row, idx) => {
                  const xBad = parseRealInput(row.xRaw) === null;
                  const pBad = parseProbabilityInput(row.pRaw) === null;
                  return (
                    <div className="ev-row" key={row.id}>
                      <input
                        type="text"
                        value={zh ? row.labelZh ?? '' : row.labelEn ?? ''}
                        placeholder={tr(`結果 ${idx + 1}`, `Case ${idx + 1}`)}
                        aria-label={tr(`第 ${idx + 1} 項名稱`, `Row ${idx + 1} label`)}
                        onChange={(e) => updateRow(row.id, 'labelZh', e.currentTarget.value)}
                      />
                      <input
                        type="text"
                        inputMode="decimal"
                        className={xBad ? 'ev-invalid' : ''}
                        value={row.xRaw}
                        aria-label={tr(`第 ${idx + 1} 項結果 x`, `Row ${idx + 1} outcome x`)}
                        onChange={(e) => updateRow(row.id, 'xRaw', e.currentTarget.value)}
                      />
                      <input
                        type="text"
                        className={pBad ? 'ev-invalid' : ''}
                        value={row.pRaw}
                        aria-label={tr(`第 ${idx + 1} 項概率 p`, `Row ${idx + 1} probability p`)}
                        onChange={(e) => updateRow(row.id, 'pRaw', e.currentTarget.value)}
                      />
                      <button
                        type="button"
                        className="ev-row-del"
                        disabled={rows.length <= 2}
                        aria-label={tr('刪除此項', 'Delete row')}
                        onClick={() => removeRow(row.id)}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  );
                })}
              </div>

              <div className={`ev-sum-bar ${stats.isNormalized ? 'ev-sum-ok' : 'ev-sum-warn'}`}>
                <span className="ev-sum-val">
                  {stats.isNormalized ? <CheckCircle2 size={14} /> : <AlertTriangle size={14} />}
                  Σpᵢ = {stats.sumP.toFixed(4)}
                  {stats.isNormalized ? ' ✓' : tr('（須等於 1）', ' (must equal 1)')}
                </span>
                {!stats.isNormalized && (
                  <button type="button" className="soft-btn studio-btn-sm" onClick={handleNormalize}>
                    <Scale size={12} /> {tr('一鍵正規化', 'Normalize')}
                  </button>
                )}
              </div>

              <div className="ev-row-actions">
                <button
                  type="button"
                  className="outline-btn studio-btn-sm"
                  disabled={rows.length >= 12}
                  onClick={addRow}
                >
                  <Plus size={13} /> {tr('新增結果', 'Add row')}
                </button>
                <button type="button" className="outline-btn studio-btn-sm" onClick={handleNormalize}>
                  <Scale size={12} /> {tr('正規化 Σpᵢ=1', 'Normalize')}
                </button>
                <button
                  type="button"
                  className="outline-btn studio-btn-sm"
                  onClick={() => loadPreset(DISCRETE_PRESETS[0].id)}
                >
                  <RotateCcw size={12} /> {tr('重設', 'Reset')}
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="studio-section-head" style={{ marginTop: 12 }}>
                <span className="tiny-label">{tr('經典二項分布情境', 'CLASSIC BINOMIAL SCENARIOS')}</span>
              </div>
              <div className="ev-preset-bar">
                {BINOMIAL_SCENARIOS.map((sc) => (
                  <button
                    key={sc.id}
                    type="button"
                    className={`ev-preset-chip ${binN === sc.n && Math.abs(binP - sc.p) < 1e-4 && binK === sc.k && binQueryMode === sc.mode ? 'active' : ''}`}
                    onClick={() => {
                      setBinN(sc.n);
                      setBinP(sc.p);
                      setBinPRaw(String(sc.p));
                      setBinK(sc.k);
                      setBinQueryMode(sc.mode);
                    }}
                  >
                    {zh ? sc.nameZh : sc.nameEn}
                  </button>
                ))}
              </div>

              <div className="stack-sm" style={{ marginTop: 12 }}>
                <div className="ev-slider-block">
                  <div className="ev-slider-top">
                    <label htmlFor="bin-n-num">
                      {tr('試驗次數', 'Trials')} <InlineMath latex="n" />
                    </label>
                    <input
                      id="bin-n-num"
                      type="number"
                      min={1}
                      max={40}
                      step={1}
                      className="ev-slider-num"
                      value={binN}
                      onChange={(e) => {
                        const v = Math.max(1, Math.min(40, Math.round(Number(e.currentTarget.value) || 1)));
                        setBinN(v);
                      }}
                    />
                  </div>
                  <input
                    type="range"
                    className="ev-range"
                    min={1}
                    max={40}
                    step={1}
                    value={binN}
                    aria-label={tr('試驗次數 n 滑桿', 'Trials n slider')}
                    onChange={(e) => setBinN(Number(e.currentTarget.value))}
                  />
                  <div className="ev-slider-ends">
                    <span>1</span>
                    <span>20</span>
                    <span>40</span>
                  </div>
                </div>

                <div className="ev-slider-block">
                  <div className="ev-slider-top">
                    <label htmlFor="bin-p-input">
                      {tr('單次成功概率', 'Success prob')} <InlineMath latex="p" />
                    </label>
                    <input
                      id="bin-p-input"
                      type="text"
                      className="ev-slider-num"
                      value={binPRaw}
                      title={tr('可輸入小數、分數或百分比', 'Accepts decimals, fractions, or %')}
                      onChange={(e) => {
                        const raw = e.currentTarget.value;
                        setBinPRaw(raw);
                        const parsed = parseProbabilityInput(raw);
                        if (parsed !== null && parsed >= 0.01 && parsed <= 0.99) {
                          setBinP(parsed);
                        }
                      }}
                      onBlur={() => setBinPRaw(formatCleanDecimal(binP, 4))}
                    />
                  </div>
                  <input
                    type="range"
                    className="ev-range"
                    min={0.01}
                    max={0.99}
                    step={0.01}
                    value={binP}
                    aria-label={tr('成功概率 p 滑桿', 'Success probability p slider')}
                    onChange={(e) => {
                      const val = Number(e.currentTarget.value);
                      setBinP(val);
                      setBinPRaw(val.toFixed(2));
                    }}
                  />
                  <div className="ev-slider-ends">
                    <span>0.01 (1%)</span>
                    <span>0.50 (50%)</span>
                    <span>0.99 (99%)</span>
                  </div>
                </div>

                <div className="ev-slider-block">
                  <div className="ev-slider-top">
                    <label htmlFor="bin-k-num">
                      {tr('目標區間查詢', 'Highlight Event')} (<InlineMath latex={`k = ${binK}`} />)
                    </label>
                    <input
                      id="bin-k-num"
                      type="number"
                      min={0}
                      max={binN}
                      step={1}
                      className="ev-slider-num"
                      value={binK}
                      onChange={(e) => {
                        const v = Math.max(0, Math.min(binN, Math.round(Number(e.currentTarget.value) || 0)));
                        setBinK(v);
                      }}
                    />
                  </div>
                  <div className="segmented" role="group" aria-label={tr('區間類型', 'Query type')}>
                    <button
                      type="button"
                      className={binQueryMode === 'eq' ? 'active' : ''}
                      onClick={() => setBinQueryMode('eq')}
                    >
                      P(X = k)
                    </button>
                    <button
                      type="button"
                      className={binQueryMode === 'le' ? 'active' : ''}
                      onClick={() => setBinQueryMode('le')}
                    >
                      P(X ≤ k)
                    </button>
                    <button
                      type="button"
                      className={binQueryMode === 'ge' ? 'active' : ''}
                      onClick={() => setBinQueryMode('ge')}
                    >
                      P(X ≥ k)
                    </button>
                  </div>
                  <input
                    type="range"
                    className="ev-range"
                    min={0}
                    max={binN}
                    step={1}
                    value={binK}
                    aria-label={tr('目標次數 k 滑桿', 'Target k slider')}
                    onChange={(e) => setBinK(Number(e.currentTarget.value))}
                  />
                  <div className="ev-slider-ends">
                    <span>0</span>
                    <span>μ ≈ {fmtNum(binDist.mean, 1)}</span>
                    <span>{binN}</span>
                  </div>
                </div>

                <div className="ev-intuition-box">
                  <strong>
                    <Lightbulb size={14} /> {tr('白話直覺解讀', 'Plain-Language Intuition')}
                  </strong>
                  <span>{binIntuition}</span>
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {/* RIGHT PANE: Visuals, LLN Simulator & KaTeX Formulas */}
      <div className="studio-right">
        {labMode === 'discrete' ? (
          <div className="stack-sm">
            {/* Persistent 4-KPI Bar */}
            <div className="ev-kpi-grid">
              <div className="ev-kpi ev-kpi-amber">
                <div className="ev-kpi-label">
                  <span>{tr('期望值 μ = E(X)', 'Mean μ = E(X)')}</span>
                </div>
                <div className="ev-kpi-value">{stats.valid ? fmtNum(stats.mean, 4) : '—'}</div>
                <div className="ev-kpi-sub">{tr('分布重心 · 長期平均', 'Balance point · long-run avg')}</div>
              </div>
              <div className="ev-kpi ev-kpi-violet">
                <div className="ev-kpi-label">
                  <span>{tr('方差 Var(X)', 'Variance Var(X)')}</span>
                </div>
                <div className="ev-kpi-value">{stats.valid ? fmtNum(stats.variance, 4) : '—'}</div>
                <div className="ev-kpi-sub">E(X²) − [E(X)]²</div>
              </div>
              <div className="ev-kpi ev-kpi-emerald">
                <div className="ev-kpi-label">
                  <span>{tr('標準差 σ', 'Std Dev σ')}</span>
                </div>
                <div className="ev-kpi-value">{stats.valid ? fmtNum(stats.sd, 4) : '—'}</div>
                <div className="ev-kpi-sub">{tr('離散程度指標', 'Spread around μ')}</div>
              </div>
              <div className="ev-kpi">
                <div className="ev-kpi-label">
                  <span>{tr('二階矩 E(X²)', 'Second Moment E(X²)')}</span>
                </div>
                <div className="ev-kpi-value">{stats.valid ? fmtNum(stats.expectedX2, 4) : '—'}</div>
                <div className="ev-kpi-sub">Σ xᵢ² pᵢ</div>
              </div>
            </div>

            {/* Right Pane Sub-tabs */}
            <div className="card studio-card">
              <div className="row between" style={{ flexWrap: 'wrap', gap: 8 }}>
                <div className="segmented studio-subtabs" role="tablist">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={rightTab === 'chart'}
                    className={rightTab === 'chart' ? 'active' : ''}
                    onClick={() => setRightTab('chart')}
                  >
                    <BarChart3 size={13} /> {tr('分布圖與公式', 'Chart & KaTeX')}
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={rightTab === 'lln'}
                    className={rightTab === 'lln' ? 'active' : ''}
                    onClick={() => setRightTab('lln')}
                  >
                    <Activity size={13} /> {tr('大數法則收斂模擬', 'LLN Convergence')}
                  </button>
                </div>
                {rightTab === 'chart' && (
                  <div className="legend">
                    <span className="legend-item">
                      <i className="legend-dot" /> P(X = xᵢ)
                    </span>
                    <span className="legend-item">
                      <i className="legend-dash" style={{ borderColor: '#d97706' }} /> μ = E(X)
                    </span>
                    <span className="legend-item">
                      <i
                        style={{
                          width: 12,
                          height: 8,
                          borderRadius: 2,
                          background: 'rgba(99, 102, 241, 0.16)',
                          border: '1px solid rgba(99, 102, 241, 0.4)',
                          display: 'inline-block',
                        }}
                      />{' '}
                      μ ± σ
                    </span>
                  </div>
                )}
              </div>

              {rightTab === 'chart' ? (
                <>
                  {discreteChart ? (
                    <div className="ev-svg-wrap">
                      <svg
                        className="ev-svg"
                        viewBox={`0 0 ${discreteChart.W} ${discreteChart.H}`}
                        role="img"
                        aria-label={tr('離散概率分布棒形圖', 'Discrete probability distribution bar chart')}
                      >
                        <defs>
                          <linearGradient id="evBarGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#16a382" />
                            <stop offset="100%" stopColor="#147a61" />
                          </linearGradient>
                          <linearGradient id="evBarHover" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#0ea5e9" />
                            <stop offset="100%" stopColor="#0f766e" />
                          </linearGradient>
                          <filter id="evMeanGlow" x="-40%" y="-10%" width="180%" height="120%">
                            <feGaussianBlur stdDeviation="2.5" result="blur" />
                            <feMerge>
                              <feMergeNode in="blur" />
                              <feMergeNode in="SourceGraphic" />
                            </feMerge>
                          </filter>
                        </defs>

                        {/* Gridlines & Y ticks */}
                        {discreteChart.yTicks.map((tick, i) => (
                          <g key={i}>
                            <line
                              x1={discreteChart.padL}
                              y1={tick.y}
                              x2={discreteChart.W - discreteChart.padR}
                              y2={tick.y}
                              stroke="#ebf1ec"
                              strokeDasharray={i === 0 ? undefined : '3 4'}
                            />
                            <text
                              x={discreteChart.padL - 7}
                              y={tick.y + 3}
                              textAnchor="end"
                              fontSize="10"
                              fill="#82998d"
                            >
                              {(tick.val * 100).toFixed(0)}%
                            </text>
                          </g>
                        ))}

                        {/* Shaded μ ± σ band */}
                        {stats.sd > 0 && discreteChart.sdRightX > discreteChart.sdLeftX && (
                          <g>
                            <rect
                              x={discreteChart.sdLeftX}
                              y={discreteChart.padT}
                              width={discreteChart.sdRightX - discreteChart.sdLeftX}
                              height={discreteChart.plotH}
                              fill="rgba(79, 70, 229, 0.085)"
                              rx="4"
                            />
                            <line
                              x1={discreteChart.sdLeftX}
                              y1={discreteChart.padT}
                              x2={discreteChart.sdLeftX}
                              y2={discreteChart.padT + discreteChart.plotH}
                              stroke="rgba(79, 70, 229, 0.35)"
                              strokeDasharray="2 3"
                            />
                            <line
                              x1={discreteChart.sdRightX}
                              y1={discreteChart.padT}
                              x2={discreteChart.sdRightX}
                              y2={discreteChart.padT + discreteChart.plotH}
                              stroke="rgba(79, 70, 229, 0.35)"
                              strokeDasharray="2 3"
                            />
                            <text
                              x={(discreteChart.sdLeftX + discreteChart.sdRightX) / 2}
                              y={discreteChart.padT + 12}
                              textAnchor="middle"
                              fontSize="9.5"
                              fontWeight="700"
                              fill="#4f46e5"
                            >
                              μ ± σ
                            </text>
                          </g>
                        )}

                        {/* Probability Bars */}
                        {discreteChart.bars.map((bar) => {
                          const isHovered = hoveredDiscreteIdx === bar.idx;
                          return (
                            <g
                              key={bar.idx}
                              onMouseEnter={() => setHoveredDiscreteIdx(bar.idx)}
                              onMouseLeave={() => setHoveredDiscreteIdx(null)}
                            >
                              <rect
                                className="ev-bar-rect"
                                x={bar.cx - bar.w / 2}
                                y={bar.y}
                                width={bar.w}
                                height={bar.h}
                                rx="4"
                                fill={isHovered ? 'url(#evBarHover)' : 'url(#evBarGrad)'}
                                opacity={hoveredDiscreteIdx === null || isHovered ? 0.94 : 0.65}
                              />
                              <text
                                x={bar.cx}
                                y={Math.max(discreteChart.padT + 10, bar.y - 5)}
                                textAnchor="middle"
                                fontSize="9.5"
                                fontWeight="700"
                                fill="#245344"
                              >
                                {bar.p >= 0.005 ? `${(bar.p * 100).toFixed(1)}%` : '<0.5%'}
                              </text>
                              <text
                                x={bar.cx}
                                y={discreteChart.padT + discreteChart.plotH + 15}
                                textAnchor="middle"
                                fontSize="10.5"
                                fontWeight="700"
                                fill="#355547"
                              >
                                {fmtNum(bar.x, 2)}
                              </text>
                              <text
                                x={bar.cx}
                                y={discreteChart.padT + discreteChart.plotH + 28}
                                textAnchor="middle"
                                fontSize="9"
                                fill="#849a8e"
                              >
                                {bar.label.length > 8 ? `${bar.label.slice(0, 7)}…` : bar.label}
                              </text>
                            </g>
                          );
                        })}

                        {/* Glowing vertical dashed Mean μ = E(X) line */}
                        <g filter="url(#evMeanGlow)">
                          <line
                            x1={discreteChart.meanX}
                            y1={discreteChart.padT - 6}
                            x2={discreteChart.meanX}
                            y2={discreteChart.padT + discreteChart.plotH}
                            stroke="#d97706"
                            strokeWidth="2.4"
                            strokeDasharray="6 4"
                          />
                        </g>
                        <g transform={`translate(${Math.min(discreteChart.W - 72, Math.max(discreteChart.padL + 46, discreteChart.meanX))}, ${discreteChart.padT - 13})`}>
                          <rect x="-46" y="-10" width="92" height="19" rx="9.5" fill="#d97706" />
                          <text x="0" y="3" textAnchor="middle" fontSize="10" fontWeight="800" fill="#fff">
                            μ = {fmtNum(stats.mean, 2)}
                          </text>
                        </g>
                      </svg>

                      <div className="ev-hover-bar">
                        {hoveredBar ? (
                          <>
                            <span>
                              <strong>{hoveredBar.label}</strong> (x = {fmtNum(hoveredBar.x, 4)})
                            </span>
                            <span>
                              p = <strong>{fmtPct(hoveredBar.p, 4)}</strong>
                            </span>
                            <span>
                              x·p = <strong>{fmtNum(hoveredBar.x * hoveredBar.p, 4)}</strong>
                            </span>
                            <span>
                              (x−μ)²·p ={' '}
                              <strong>
                                {fmtNum((hoveredBar.x - stats.mean) ** 2 * hoveredBar.p, 4)}
                              </strong>
                            </span>
                          </>
                        ) : (
                          <span>
                            {discreteChart.useCategorical
                              ? tr(
                                  '因數值跨度極大，已自動採用等距排列顯示各柱；將游標移至任何柱上查看貢獻值。',
                                  'Wide outlier range detected — using evenly spaced bars; hover any bar for term details.',
                                )
                              : tr(
                                  '將游標移至任何柱上，檢視該結果對 E(X) 與 Var(X) 的逐項貢獻。',
                                  'Hover over any bar to inspect its individual contribution to E(X) and Var(X).',
                                )}
                          </span>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="chart-placeholder" style={{ height: 180 }}>
                      <AlertTriangle size={22} color="#d97706" />
                      <span>
                        {tr(
                          '請先修正無效輸入或按「一鍵正規化」使 Σpᵢ = 1。',
                          'Fix invalid inputs or click Normalize so Σpᵢ = 1.',
                        )}
                      </span>
                    </div>
                  )}

                  {/* Color-coded step-by-step KaTeX formulas */}
                  <div className="ev-formula-stack">
                    <MathFormula
                      lang={lang}
                      compact
                      accent="amber"
                      label={tr('期望值 E(X) 逐項代入', 'Expected Value E(X) Step-by-Step')}
                      latex={discreteEvLatex(stats)}
                    />
                    <MathFormula
                      lang={lang}
                      compact
                      accent="violet"
                      label={tr('方差 Var(X) 兩種等價定義', 'Variance Var(X) Both Definitions')}
                      latex={discreteVarLatex(stats)}
                    />
                    <MathFormula
                      lang={lang}
                      compact
                      accent="emerald"
                      label={tr('標準差 σ', 'Standard Deviation σ')}
                      latex={discreteSdLatex(stats)}
                    />
                  </div>
                </>
              ) : (
                /* LLN Convergence Simulator Sub-tab */
                <div style={{ marginTop: 10 }}>
                  <div className="ev-lln-controls">
                    <button
                      type="button"
                      className="primary-btn studio-btn-sm"
                      disabled={!stats.valid || lln.running}
                      onClick={() => runLln(100)}
                    >
                      <Play size={12} /> {tr('模擬 +100 次', 'Run +100')}
                    </button>
                    <button
                      type="button"
                      className="primary-btn studio-btn-sm"
                      disabled={!stats.valid || lln.running}
                      onClick={() => runLln(1000)}
                    >
                      <Play size={12} /> {tr('模擬 +1,000 次', 'Run +1,000')}
                    </button>
                    <button
                      type="button"
                      className="primary-btn studio-btn-sm"
                      disabled={!stats.valid || lln.running}
                      onClick={() => runLln(10000)}
                    >
                      <Sparkles size={12} /> {tr('模擬 +10,000 次', 'Run +10,000')}
                    </button>
                    {lln.running ? (
                      <button type="button" className="outline-btn studio-btn-sm" onClick={cancelLln}>
                        <Square size={11} /> {tr('停止', 'Cancel')}
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="outline-btn studio-btn-sm"
                        disabled={lln.trials === 0}
                        onClick={resetLln}
                      >
                        <RotateCcw size={12} /> {tr('重設', 'Reset')}
                      </button>
                    )}
                  </div>

                  {lln.running && lln.target > 0 && (
                    <div className="ev-progress-bar" aria-label={tr('模擬進度', 'Simulation progress')}>
                      <div
                        className="ev-progress-fill"
                        style={{ width: `${Math.min(100, (lln.trials / lln.target) * 100)}%` }}
                      />
                    </div>
                  )}

                  <div className="ev-lln-stats">
                    <div className="ev-lln-stat">
                      <span>{tr('累積試驗次數 N', 'Total Trials N')}</span>
                      <strong>{lln.trials.toLocaleString()}</strong>
                    </div>
                    <div className="ev-lln-stat">
                      <span>{tr('樣本平均 x̄_N', 'Sample Mean x̄_N')}</span>
                      <strong style={{ color: '#147a61' }}>
                        {llnSampleMean !== null ? fmtNum(llnSampleMean, 4) : '—'}
                      </strong>
                    </div>
                    <div className="ev-lln-stat">
                      <span>{tr('理論期望 μ = E(X)', 'Theoretical μ')}</span>
                      <strong style={{ color: '#b45309' }}>
                        {stats.valid ? fmtNum(stats.mean, 4) : '—'}
                      </strong>
                    </div>
                    <div className="ev-lln-stat">
                      <span>{tr('絕對誤差 |x̄_N − μ|', 'Error |x̄_N − μ|')}</span>
                      <strong>
                        {llnSampleMean !== null && stats.valid
                          ? fmtNum(Math.abs(llnSampleMean - stats.mean), 4)
                          : '—'}
                      </strong>
                    </div>
                  </div>

                  {lln.points.length > 0 && stats.valid ? (
                    <div className="chart-area" style={{ height: 245, marginTop: 12 }}>
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={lln.points} margin={{ top: 10, right: 16, left: 4, bottom: 2 }}>
                          <CartesianGrid stroke="#ecf2ee" vertical={false} />
                          <XAxis
                            dataKey="trial"
                            tick={{ fontSize: 10, fill: '#7f958a' }}
                            tickLine={false}
                            axisLine={false}
                            tickFormatter={(v) => (v >= 1000 ? `${(v / 1000).toFixed(1)}k` : String(v))}
                          />
                          <YAxis
                            width={54}
                            tick={{ fontSize: 10, fill: '#7f958a' }}
                            tickLine={false}
                            axisLine={false}
                            domain={['auto', 'auto']}
                            tickFormatter={(v) => fmtNum(v, 2)}
                          />
                          <Tooltip content={<LlnTooltip zh={zh} />} />
                          <ReferenceLine
                            y={stats.mean}
                            stroke="#d97706"
                            strokeWidth={2}
                            strokeDasharray="6 4"
                            label={{
                              value: `μ = ${fmtNum(stats.mean, 2)}`,
                              position: 'insideTopRight',
                              fill: '#b45309',
                              fontSize: 10,
                              fontWeight: 700,
                            }}
                          />
                          <Line
                            type="monotone"
                            dataKey="mean"
                            name={tr('樣本平均 x̄_N', 'Running Mean x̄_N')}
                            stroke="#147a61"
                            strokeWidth={2.2}
                            dot={false}
                            isAnimationActive={false}
                          />
                        </LineChart>
                      </ResponsiveContainer>
                    </div>
                  ) : (
                    <div className="chart-placeholder" style={{ height: 220 }}>
                      <Activity size={24} />
                      <span>
                        {tr(
                          '點擊上方按鈕開始蒙地卡羅抽樣，觀察樣本平均 x̄_N 如何收斂至理論期望值 E(X)！',
                          'Click Run above to watch the running sample mean x̄_N converge toward theoretical E(X)!',
                        )}
                      </span>
                    </div>
                  )}

                  <p className="chart-note" style={{ marginTop: 8 }}>
                    {llnSampleSd !== null && stats.valid
                      ? tr(
                          `大數法則 (LLN)：當 N 趨向無限大時，樣本平均 x̄_N 依概率收斂至 μ = ${fmtNum(stats.mean, 4)}。目前樣本標準差 s_N ≈ ${fmtNum(llnSampleSd, 4)}（理論 σ ≈ ${fmtNum(stats.sd, 4)}）。`,
                          `Law of Large Numbers: as N grows, x̄_N converges to μ = ${fmtNum(stats.mean, 4)}. Current sample SD s_N ≈ ${fmtNum(llnSampleSd, 4)} (theoretical σ ≈ ${fmtNum(stats.sd, 4)}).`,
                        )
                      : tr(
                          '大數法則指出：獨立重複抽樣次數愈多，樣本平均值愈接近理論期望值 E(X)，且標準誤約為 σ / √N。',
                          'By the Law of Large Numbers, the running sample mean converges to E(X) with standard error σ / √N.',
                        )}
                  </p>
                </div>
              )}
            </div>
          </div>
        ) : (
          /* Mode B: Binomial B(n, p) Right Pane */
          <div className="stack-sm">
            <div className="ev-kpi-grid">
              <div className="ev-kpi ev-kpi-emerald">
                <div className="ev-kpi-label">
                  <span>
                    {binQueryMode === 'eq'
                      ? `P(X = ${binK})`
                      : binQueryMode === 'le'
                        ? `P(X ≤ ${binK})`
                        : `P(X ≥ ${binK})`}
                  </span>
                </div>
                <div className="ev-kpi-value">{fmtPct(binQuery.probability, 3)}</div>
                <div className="ev-kpi-sub">≈ {binQuery.probability.toFixed(6)}</div>
              </div>
              <div className="ev-kpi ev-kpi-amber">
                <div className="ev-kpi-label">
                  <span>{tr('期望值 μ = np', 'Mean μ = np')}</span>
                </div>
                <div className="ev-kpi-value">{fmtNum(binDist.mean, 3)}</div>
                <div className="ev-kpi-sub">
                  {binDist.n} × {formatCleanDecimal(binDist.p, 3)}
                </div>
              </div>
              <div className="ev-kpi ev-kpi-violet">
                <div className="ev-kpi-label">
                  <span>{tr('標準差 σ', 'Std Dev σ')}</span>
                </div>
                <div className="ev-kpi-value">{fmtNum(binDist.sd, 4)}</div>
                <div className="ev-kpi-sub">Var = {fmtNum(binDist.variance, 3)}</div>
              </div>
              <div className="ev-kpi">
                <div className="ev-kpi-label">
                  <span>{tr('最可能次數 Mode', 'Mode')}</span>
                </div>
                <div className="ev-kpi-value">{binDist.modes.join(', ')}</div>
                <div className="ev-kpi-sub">
                  {tr('峰值', 'Peak')} {fmtPct(binDist.maxPmf, 2)}
                </div>
              </div>
            </div>

            <div className="card studio-card">
              <div className="row between" style={{ flexWrap: 'wrap', gap: 8 }}>
                <div>
                  <strong style={{ fontSize: 13.5, color: '#1d3c32' }}>
                    {tr('二項分布概率質量函數', 'Binomial PMF')} ·{' '}
                    <InlineMath latex={`X \\sim B(${binDist.n},\\,${formatCleanDecimal(binDist.p, 2)})`} />
                  </strong>
                  <p className="section-sub" style={{ marginTop: 2 }}>
                    {tr('點擊任意柱條可直接設定目標值 k', 'Click any bar to set target k directly')}
                  </p>
                </div>
                <div className="legend">
                  <span className="legend-item">
                    <i className="legend-dot" /> {tr('選取事件', 'Highlighted')}
                  </span>
                  <span className="legend-item">
                    <i className="legend-dot" style={{ background: '#cde0d6' }} /> {tr('其餘結果', 'Other')}
                  </span>
                  <span className="legend-item">
                    <i className="legend-dash" style={{ borderColor: '#d97706' }} /> μ = np
                  </span>
                </div>
              </div>

              <div className="ev-svg-wrap">
                <svg
                  className="ev-svg"
                  viewBox={`0 0 ${binChart.W} ${binChart.H}`}
                  role="img"
                  aria-label={tr('二項分布棒形圖', 'Binomial distribution bar chart')}
                >
                  <defs>
                    <linearGradient id="binHiGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#10b981" />
                      <stop offset="100%" stopColor="#147a61" />
                    </linearGradient>
                  </defs>

                  {binChart.yTicks.map((tick, i) => (
                    <g key={i}>
                      <line
                        x1={binChart.padL}
                        y1={tick.y}
                        x2={binChart.W - binChart.padR}
                        y2={tick.y}
                        stroke="#ebf1ec"
                        strokeDasharray={i === 0 ? undefined : '3 4'}
                      />
                      <text
                        x={binChart.padL - 7}
                        y={tick.y + 3}
                        textAnchor="end"
                        fontSize="10"
                        fill="#82998d"
                      >
                        {(tick.val * 100).toFixed(0)}%
                      </text>
                    </g>
                  ))}

                  {/* Shaded μ ± σ band */}
                  {binChart.sdRightX > binChart.sdLeftX && (
                    <rect
                      x={binChart.sdLeftX}
                      y={binChart.padT}
                      width={binChart.sdRightX - binChart.sdLeftX}
                      height={binChart.plotH}
                      fill="rgba(79, 70, 229, 0.08)"
                      rx="4"
                    />
                  )}

                  {/* Bars */}
                  {binDist.bars.map((bar) => {
                    const cx = binChart.toX(bar.k);
                    const y = binChart.toY(bar.pmf);
                    const h = Math.max(1.5, binChart.padT + binChart.plotH - y);
                    const isHi = binQuery.highlightedKeys.has(bar.k);
                    const isHov = hoveredBinK === bar.k;
                    return (
                      <g
                        key={bar.k}
                        onClick={() => setBinK(bar.k)}
                        onMouseEnter={() => setHoveredBinK(bar.k)}
                        onMouseLeave={() => setHoveredBinK(null)}
                      >
                        <rect
                          className="ev-bar-rect"
                          x={cx - binChart.barW / 2}
                          y={y}
                          width={binChart.barW}
                          height={h}
                          rx={binDist.n > 25 ? 2 : 4}
                          fill={isHi ? 'url(#binHiGrad)' : '#d2e2d9'}
                          stroke={isHov ? '#0f172a' : 'none'}
                          strokeWidth={isHov ? 1.5 : 0}
                        />
                        {(bar.k % binChart.xLabelStride === 0 || bar.k === binK) && (
                          <text
                            x={cx}
                            y={binChart.padT + binChart.plotH + 16}
                            textAnchor="middle"
                            fontSize="10"
                            fontWeight={bar.k === binK ? '800' : '600'}
                            fill={bar.k === binK ? '#147a61' : '#738c7f'}
                          >
                            {bar.k}
                          </text>
                        )}
                      </g>
                    );
                  })}

                  {/* Glowing Mean μ = np line */}
                  <line
                    x1={binChart.meanX}
                    y1={binChart.padT - 5}
                    x2={binChart.meanX}
                    y2={binChart.padT + binChart.plotH}
                    stroke="#d97706"
                    strokeWidth="2.2"
                    strokeDasharray="6 4"
                  />
                  <g
                    transform={`translate(${Math.min(binChart.W - 60, Math.max(binChart.padL + 44, binChart.meanX))}, ${binChart.padT - 12})`}
                  >
                    <rect x="-42" y="-9" width="84" height="18" rx="9" fill="#d97706" />
                    <text x="0" y="3" textAnchor="middle" fontSize="9.5" fontWeight="800" fill="#fff">
                      μ = {fmtNum(binDist.mean, 2)}
                    </text>
                  </g>
                </svg>

                <div className="ev-hover-bar">
                  {hoveredBinBar ? (
                    <>
                      <span>
                        <strong>k = {hoveredBinBar.k}</strong>
                      </span>
                      <span>
                        P(X = {hoveredBinBar.k}) = <strong>{fmtPct(hoveredBinBar.pmf, 4)}</strong>
                      </span>
                      <span>
                        P(X ≤ {hoveredBinBar.k}) = <strong>{fmtPct(hoveredBinBar.cdf, 4)}</strong>
                      </span>
                      <span>
                        P(X ≥ {hoveredBinBar.k}) ={' '}
                        <strong>
                          {fmtPct(
                            Math.max(0, 1 - (hoveredBinBar.k > 0 ? binDist.bars[hoveredBinBar.k - 1].cdf : 0)),
                            4,
                          )}
                        </strong>
                      </span>
                    </>
                  ) : (
                    <span>
                      {tr(
                        `目前選取 k = ${binK} · 將游標移至任何柱條查看單點及累積概率，點擊即可切換 k。`,
                        `Selected k = ${binK} · Hover any bar for PMF/CDF values, or click to set k.`,
                      )}
                    </span>
                  )}
                </div>
              </div>

              <div className="ev-formula-stack">
                <MathFormula
                  lang={lang}
                  compact
                  accent="emerald"
                  label={tr('HKDSE 二項概率公式（nCr 記法）', 'Exact Binomial Probability Formula (nCr)')}
                  latex={binomialQueryLatex(binDist, binQuery)}
                />
                <MathFormula
                  lang={lang}
                  compact
                  accent="amber"
                  label={tr('期望值與標準差公式', 'Mean & Standard Deviation')}
                  latex={binomialStatsLatex(binDist)}
                />
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

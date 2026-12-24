import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  BarChart3,
  ChartNoAxesCombined,
  CircleHelp,
  Dices,
  RotateCcw,
  Shuffle,
  Sigma,
  Sparkles,
  Square,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  analyzeBet,
  quickPick,
  simulate,
  simulateAsync,
  singleEntryProbabilities,
  TIERS,
  type Bet,
  type PrizeTable,
  type SimulationResult,
  type Stake,
} from '../lib/lottery';
import type { Language } from '../App';
import LiveDraw from './LiveDraw';
import { LotteryFormulaPanel } from './FormulaPanels';

type Mode = 'single' | 'multiple' | 'banker';
type RightTab = 'mc' | 'exact' | 'draw';

const baseNumbers = [3, 8, 12, 19, 27, 36];
const basePrizes: PrizeTable = { 1: 8000000, 2: 800000, 3: 60000, 4: 9600, 5: 640, 6: 320, 7: 40 };
const defaultBet: Bet = { kind: 'single', numbers: baseNumbers, stake: 10 };
const initialResult = simulate(defaultBet, { draws: 100, prizes: basePrizes });
const namesZh = ['頭獎', '二獎', '三獎', '四獎', '五獎', '六獎', '七獎'];
const namesEn = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th'];
const matchesZh = [
  '6 個正選',
  '5 個正選 + 特別號',
  '5 個正選',
  '4 個正選 + 特別號',
  '4 個正選',
  '3 個正選 + 特別號',
  '3 個正選',
];
const matchesEn = [
  '6 main',
  '5 main + bonus',
  '5 main',
  '4 main + bonus',
  '4 main',
  '3 main + bonus',
  '3 main',
];

const short = (v: number) => {
  const a = Math.abs(v);
  return a >= 1e9
    ? `${(v / 1e9).toFixed(1)}B`
    : a >= 1e6
      ? `${(v / 1e6).toFixed(1)}M`
      : a >= 1e3
        ? `${(v / 1e3).toFixed(1)}k`
        : Number(v.toFixed(1)).toString();
};
const number = (v: number, digits = 2) =>
  Number.isFinite(v)
    ? v.toLocaleString('en-HK', { minimumFractionDigits: digits, maximumFractionDigits: digits })
    : '—';
const money = (v: number) => `${v < 0 ? '−' : ''}HK$${number(Math.abs(v))}`;
const countFmt = (v: number) =>
  v >= 1000 ? number(v, 0) : v >= 1 ? number(v, 2) : v === 0 ? '0' : v.toPrecision(3);
const percent = (v: number) =>
  v === 0 ? '0%' : v < 0.001 ? `${v.toPrecision(3)}%` : `${number(v, 3)}%`;
const singleResults = singleEntryProbabilities();

function PlotTooltip({ active, payload, label, unit = '', suffix = '' }: any) {
  if (!active || !payload?.length) return null;
  return (
    <div className="tooltip-box">
      <strong>{label}</strong>
      {payload.map((p: any, i: number) => {
        const value = Number(p.value);
        return (
          <div key={i} style={{ color: p.color, marginTop: 4 }}>
            {p.name}:{' '}
            {p.value == null
              ? '—'
              : `${unit}${value !== 0 && Math.abs(value) < 1 ? value.toPrecision(4) : number(value, 2)}${suffix}`}
          </div>
        );
      })}
    </div>
  );
}

export default function Lottery({ lang, active = true }: { lang: Language; active?: boolean }) {
  const zh = lang === 'zh';
  const tr = (z: string, e: string) => (zh ? z : e);

  const [mode, setMode] = useState<Mode>('single');
  const [numbers, setNumbers] = useState<number[]>(baseNumbers);
  const [bankers, setBankers] = useState<number[]>([3, 8]);
  const [legs, setLegs] = useState<number[]>([12, 19, 27, 36, 44]);
  const [role, setRole] = useState<'banker' | 'leg'>('banker');
  const [stake, setStake] = useState<Stake>(10);
  const [pool, setPool] = useState(8000000);
  const [shares, setShares] = useState(1);
  const [otherPrizes, setOtherPrizes] = useState<Record<2 | 3 | 4 | 5 | 6 | 7, number>>({
    2: 800000,
    3: 60000,
    4: 9600,
    5: 640,
    6: 320,
    7: 40,
  });

  const [rightTab, setRightTab] = useState<RightTab>('mc');
  const [drawCount, setDrawCount] = useState('100');
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number }>({ done: 0, total: 0 });
  const [error, setError] = useState('');
  const [chartMode, setChartMode] = useState<'hits' | 'payout' | 'share'>('hits');
  const abortRef = useRef<AbortController | null>(null);

  const initialKey = JSON.stringify([defaultBet, basePrizes]);
  const [simState, setSimState] = useState<{ key: string; value: SimulationResult } | null>({
    key: initialKey,
    value: initialResult,
  });

  const prizes = useMemo<PrizeTable>(() => ({ 1: pool / shares, ...otherPrizes }), [pool, shares, otherPrizes]);
  const bet: Bet | null = useMemo(() => {
    if (mode === 'single' && numbers.length === 6) return { kind: 'single', numbers, stake };
    if (mode === 'multiple' && numbers.length >= 7) return { kind: 'multiple', numbers, stake };
    if (
      mode === 'banker' &&
      bankers.length >= 1 &&
      bankers.length <= 5 &&
      legs.length >= 1 &&
      bankers.length + legs.length >= 7
    ) {
      return { kind: 'banker', bankers, legs, stake };
    }
    return null;
  }, [mode, numbers, bankers, legs, stake]);

  const analysis = useMemo(() => (bet ? analyzeBet(bet, prizes) : null), [bet, prizes]);
  const key = JSON.stringify([bet, prizes]);
  const simulation = simState?.key === key ? simState.value : null;

  // Cancel any in-flight async simulation when unmounting or changing bet/prizes
  useEffect(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setBusy(false);
    setProgress({ done: 0, total: 0 });
  }, [key]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      abortRef.current = null;
    };
  }, []);

  const graph =
    simulation?.series.draws.map((draw, i) => ({
      draw,
      actual: simulation.series.cumulativeNet[i],
      theory: simulation.series.theoreticalCumulativeNet[i],
      mean: simulation.series.runningMeanNet[i],
      ev: simulation.analysis.expectedNetPerDraw,
    })) ?? [];
  const averageGraph = graph.filter((point) => point.draw > 0);
  const payoutActual = simulation ? TIERS.reduce((a, t) => a + simulation.actualTierPayouts[t], 0) : 0;
  const payoutTheory = simulation ? TIERS.reduce((a, t) => a + simulation.theoreticalTierPayouts[t], 0) : 0;
  const bars = TIERS.map((t, i) => ({
    name: zh ? namesZh[i] : namesEn[i],
    actual: simulation
      ? chartMode === 'hits'
        ? simulation.actualTierHits[t]
        : chartMode === 'payout'
          ? simulation.actualTierPayouts[t]
          : payoutActual
            ? (simulation.actualTierPayouts[t] / payoutActual) * 100
            : null
      : null,
    theory: simulation
      ? chartMode === 'hits'
        ? simulation.theoreticalTierHits[t]
        : chartMode === 'payout'
          ? simulation.theoreticalTierPayouts[t]
          : payoutTheory
            ? (simulation.theoreticalTierPayouts[t] / payoutTheory) * 100
            : null
      : null,
  }));

  function switchMode(m: Mode) {
    setMode(m);
    setError('');
    if (m === 'single') setNumbers(baseNumbers);
    if (m === 'multiple') setNumbers([...baseNumbers, 44]);
  }

  function toggle(n: number) {
    if (mode === 'banker') {
      if (bankers.includes(n)) {
        setBankers(bankers.filter((x) => x !== n));
        return;
      }
      if (legs.includes(n)) {
        setLegs(legs.filter((x) => x !== n));
        return;
      }
      if (role === 'banker') {
        if (bankers.length < 5) setBankers([...bankers, n].sort((a, b) => a - b));
      } else {
        setLegs([...legs, n].sort((a, b) => a - b));
      }
    } else if (numbers.includes(n)) {
      setNumbers(numbers.filter((x) => x !== n));
    } else if (mode !== 'single' || numbers.length < 6) {
      setNumbers([...numbers, n].sort((a, b) => a - b));
    }
  }

  function randomPick() {
    if (mode === 'banker') {
      const b = Math.max(1, Math.min(5, bankers.length || 1));
      const l = Math.max(7 - b, legs.length || 0);
      const picked = quickPick(Math.min(49, b + l));
      for (let i = picked.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [picked[i], picked[j]] = [picked[j], picked[i]];
      }
      setBankers(picked.slice(0, b).sort((a, b) => a - b));
      setLegs(picked.slice(b).sort((a, b) => a - b));
    } else {
      setNumbers(quickPick(mode === 'single' ? 6 : Math.max(7, numbers.length)));
    }
  }

  async function runSimulation() {
    const draws = Number(drawCount);
    if (!bet) {
      setError(tr('請先選擇符合規則的號碼。', 'Choose a valid set of numbers first.'));
      return;
    }
    if (!Number.isInteger(draws) || draws < 1 || draws > 100000) {
      setError(tr('模擬次數須為 1 至 100,000 的整數。', 'Enter a whole number between 1 and 100,000.'));
      return;
    }
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setError('');
    setBusy(true);
    setProgress({ done: 0, total: draws });

    const runKey = key;
    try {
      const result = await simulateAsync(
        bet,
        { draws, prizes },
        {
          batchSize: draws <= 2000 ? 500 : 2500,
          signal: controller.signal,
          onProgress: (done, total) => setProgress({ done, total }),
        },
      );
      if (result && !controller.signal.aborted) {
        setSimState({ key: runKey, value: result });
      }
    } catch {
      if (!controller.signal.aborted) {
        setError(tr('無法完成模擬，請檢查輸入。', 'Could not complete simulation. Check your inputs.'));
      }
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
        setBusy(false);
      }
    }
  }

  function cancelSimulation() {
    abortRef.current?.abort();
    abortRef.current = null;
    setBusy(false);
  }

  const selectedCount = mode === 'banker' ? bankers.length + legs.length : numbers.length;
  const nLabel = zh ? '個號碼' : 'numbers';

  return (
    <div className="studio-split">
      {/* LEFT PANE: Entry Builder & Prize Assumptions */}
      <div className="studio-left">
        <div className="stack-sm">
          <section className="card studio-card lottery-picker">
            <div className="row between" style={{ marginBottom: 10 }}>
              <div>
                <div className="tiny-label">01 / {tr('建立投注', 'BUILD YOUR ENTRY')}</div>
                <h2 className="section-title" style={{ marginTop: 3 }}>
                  {tr('六合彩選號 (1–49)', 'Mark Six Entry (1–49)')}
                </h2>
              </div>
              <span className="math-pill">
                <Dices size={12} style={{ display: 'inline', verticalAlign: '-2px', marginRight: 3 }} />
                6 / 49
              </span>
            </div>

            <div className="segmented" role="group" aria-label={tr('投注方式', 'Entry type')}>
              <button type="button" className={mode === 'single' ? 'active' : ''} onClick={() => switchMode('single')}>
                {tr('單式', 'Single')}
              </button>
              <button
                type="button"
                className={mode === 'multiple' ? 'active' : ''}
                onClick={() => switchMode('multiple')}
              >
                {tr('複式', 'Multiple')}
              </button>
              <button type="button" className={mode === 'banker' ? 'active' : ''} onClick={() => switchMode('banker')}>
                {tr('膽拖', 'Banker')}
              </button>
            </div>

            <div className="row between" style={{ marginTop: 10, gap: 8 }}>
              <span className="section-sub" style={{ margin: 0 }}>
                {mode === 'single'
                  ? tr('選擇 6 個號碼', 'Choose 6 numbers')
                  : mode === 'multiple'
                    ? tr('選擇 7 至 49 個號碼', 'Choose 7–49 numbers')
                    : tr('1–5 個膽，連同拖合共 ≥ 7 個', '1–5 bankers; ≥ 7 total')}
              </span>
              <button type="button" className="outline-btn studio-btn-sm" onClick={randomPick}>
                <Shuffle size={12} /> {tr('隨機', 'Quick pick')}
              </button>
            </div>

            {mode === 'banker' && (
              <div className="row gap-8" style={{ marginTop: 8 }}>
                <span className="tiny-label">{tr('點選：', 'PICK:')}</span>
                <button
                  type="button"
                  className={role === 'banker' ? 'soft-btn studio-btn-sm' : 'outline-btn studio-btn-sm'}
                  onClick={() => setRole('banker')}
                  style={
                    role === 'banker'
                      ? { background: '#fbf0e4', borderColor: '#f7e2c9', color: '#bc814b' }
                      : {}
                  }
                >
                  {tr('膽', 'Banker')} ({bankers.length}/5)
                </button>
                <button
                  type="button"
                  className={role === 'leg' ? 'soft-btn studio-btn-sm' : 'outline-btn studio-btn-sm'}
                  onClick={() => setRole('leg')}
                >
                  {tr('拖', 'Leg')} ({legs.length})
                </button>
              </div>
            )}

            <div className="number-grid studio-number-grid">
              {Array.from({ length: 49 }, (_, i) => i + 1).map((n) => {
                const selected =
                  mode === 'banker' ? bankers.includes(n) || legs.includes(n) : numbers.includes(n);
                const cls =
                  mode === 'banker'
                    ? bankers.includes(n)
                      ? 'banker'
                      : legs.includes(n)
                        ? 'leg'
                        : ''
                    : selected
                      ? 'selected'
                      : '';
                return (
                  <button
                    key={n}
                    type="button"
                    aria-label={`${tr('號碼', 'Number')} ${n}${mode === 'banker' && bankers.includes(n) ? tr(' 膽', ' banker') : ''}`}
                    aria-pressed={selected}
                    className={`number-ball ${cls}`}
                    onClick={() => toggle(n)}
                  >
                    {String(n).padStart(2, '0')}
                  </button>
                );
              })}
            </div>

            <div className="selection-meta">
              <span>
                {tr('已選', 'Selected')} <strong>{selectedCount}</strong> {nLabel}
                {mode === 'single' ? ' / 6' : ''}
              </span>
              <button
                type="button"
                className="row gap-8"
                style={{ border: 0, background: 'none', color: '#8a9c92', fontSize: 11 }}
                onClick={() => {
                  setNumbers([]);
                  setBankers([]);
                  setLegs([]);
                }}
              >
                <RotateCcw size={11} /> {tr('清除', 'Clear')}
              </button>
            </div>

            <div className="studio-divider" />

            <div className="stake-row">
              <div>
                <strong style={{ fontSize: 12 }}>{tr('每注金額', 'Unit stake')}</strong>
                <p className="section-sub" style={{ marginTop: 1 }}>
                  {tr('派彩按比例計算', 'Payout scales with stake')}
                </p>
              </div>
              <div className="segmented" style={{ width: 150 }} aria-label={tr('每注金額', 'Unit stake')}>
                <button type="button" className={stake === 10 ? 'active' : ''} onClick={() => setStake(10)}>
                  HK$10
                </button>
                <button type="button" className={stake === 5 ? 'active' : ''} onClick={() => setStake(5)}>
                  HK$5
                </button>
              </div>
            </div>

            <div className="calc-strip" style={{ marginTop: 10, padding: '10px 12px' }}>
              <div>
                <small>{tr('投注組合 N', 'ENTRIES N')}</small>
                <strong>{analysis ? number(analysis.entryCount, 0) : '—'}</strong>
              </div>
              <div>
                <small>{tr('每期總成本', 'COST / DRAW')}</small>
                <strong>{analysis ? money(analysis.costPerDraw) : '—'}</strong>
              </div>
            </div>

            {!bet && (
              <p className="notice" style={{ color: '#cf5a4c', marginTop: 8 }}>
                {tr('請按以上規則完成選號。', 'Complete your selection using the rules above.')}
              </p>
            )}
            {mode === 'single' && stake === 5 && (
              <p className="notice" style={{ marginTop: 6 }}>
                {tr(
                  'HK$5 單式只作數學模擬；馬會半注適用於複式及膽拖。',
                  'HK$5 single is for mathematical comparison only; HKJC partial units apply to multiple/banker.',
                )}
              </p>
            )}
          </section>

          <section className="card studio-card lottery-assumptions">
            <details className="math-disclosure" style={{ border: 0, background: 'transparent' }}>
              <summary style={{ padding: '4px 2px', fontSize: 12 }}>
                <CircleHelp size={14} />
                <span>
                  {tr(
                    `02 / 獎金假設（頭獎 ${money(pool / shares)}）`,
                    `02 / Prize Assumptions (1st: ${money(pool / shares)})`,
                  )}
                </span>
              </summary>
              <div style={{ paddingTop: 10 }}>
                <div className="assumption-grid">
                  <div className="field">
                    <label htmlFor="pool">{tr('頭獎獎池', '1st prize pool')} (HK$)</label>
                    <input
                      id="pool"
                      type="number"
                      min="0"
                      max="1000000000000"
                      value={pool}
                      onChange={(e) => setPool(Math.max(0, Math.min(1e12, Number(e.target.value) || 0)))}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="shares">{tr('頭獎中獎份數', '1st winner shares')}</label>
                    <input
                      id="shares"
                      type="number"
                      min="1"
                      max="100000"
                      step="1"
                      value={shares}
                      onChange={(e) =>
                        setShares(Math.max(1, Math.min(100000, Math.floor(Number(e.target.value) || 1))))
                      }
                    />
                  </div>
                  {([2, 3, 4, 5, 6, 7] as const).map((t) => (
                    <div className="field" key={t}>
                      <label htmlFor={`prize-${t}`}>
                        {zh ? namesZh[t - 1] : `${namesEn[t - 1]} prize`} (HK$)
                      </label>
                      <input
                        id={`prize-${t}`}
                        type="number"
                        min="0"
                        max="1000000000000"
                        value={otherPrizes[t]}
                        onChange={(e) =>
                          setOtherPrizes({
                            ...otherPrizes,
                            [t]: Math.max(0, Math.min(1e12, Number(e.target.value) || 0)),
                          })
                        }
                      />
                    </div>
                  ))}
                </div>
                <p className="notice" style={{ marginTop: 8 }}>
                  {tr(
                    '頭獎按獎池 ÷ 份數計算；一至三獎實際受獎池影響，此處為固定假設。',
                    '1st prize = pool ÷ shares. Fixed educational assumptions, not dividend forecasts.',
                  )}
                </p>
              </div>
            </details>
          </section>
        </div>
      </div>

      {/* RIGHT PANE: KPI Bar + Sub-tabbed MC / Exact Odds & Formulas / 3D Live Draw */}
      <div className="studio-right">
        <div className="stack-sm">
          {/* 4-KPI Theoretical Summary */}
          <div className="ev-kpi-grid">
            <div className="ev-kpi ev-kpi-emerald">
              <div className="ev-kpi-label">{tr('至少中獎概率 P(≥1獎)', 'Exact P(≥1 Prize)')}</div>
              <div className="ev-kpi-value">
                {analysis ? percent(analysis.anyPrizeProbability * 100) : '—'}
              </div>
              <div className="ev-kpi-sub">
                {analysis
                  ? tr(
                      `預期中獎注數 E = ${countFmt(analysis.totalExpectedHits)}`,
                      `Expected hits E = ${countFmt(analysis.totalExpectedHits)}`,
                    )
                  : '—'}
              </div>
            </div>
            <div className="ev-kpi ev-kpi-amber">
              <div className="ev-kpi-label">{tr('每期淨期望值 EV', 'Net EV / Draw')}</div>
              <div
                className="ev-kpi-value"
                style={{
                  color: analysis && analysis.expectedNetPerDraw < 0 ? '#c44d3e' : '#147a61',
                }}
              >
                {analysis ? money(analysis.expectedNetPerDraw) : '—'}
              </div>
              <div className="ev-kpi-sub">{tr('預期派彩 − 成本', 'Gross return − cost')}</div>
            </div>
            <div className="ev-kpi">
              <div className="ev-kpi-label">{tr('預期總派彩', 'Expected Gross')}</div>
              <div className="ev-kpi-value">
                {analysis ? money(analysis.expectedPayoutPerDraw) : '—'}
              </div>
              <div className="ev-kpi-sub">{tr('未扣成本 · 每期', 'Before cost · per draw')}</div>
            </div>
            <div className="ev-kpi ev-kpi-violet">
              <div className="ev-kpi-label">{tr('理論回報率 RTP', 'Theoretical RTP')}</div>
              <div className="ev-kpi-value">
                {analysis ? `${number((analysis.expectedPayoutPerDraw / analysis.costPerDraw) * 100, 2)}%` : '—'}
              </div>
              <div className="ev-kpi-sub">{tr('預期派彩 ÷ 成本', 'Gross ÷ cost')}</div>
            </div>
          </div>

          {/* Right Pane Sub-tabs */}
          <div className="card studio-card">
            <div className="row between" style={{ flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
              <div className="segmented studio-subtabs" role="tablist">
                <button
                  type="button"
                  role="tab"
                  aria-selected={rightTab === 'mc'}
                  className={rightTab === 'mc' ? 'active' : ''}
                  onClick={() => setRightTab('mc')}
                >
                  <ChartNoAxesCombined size={13} /> {tr('蒙地卡羅模擬', 'Monte Carlo')}
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={rightTab === 'exact'}
                  className={rightTab === 'exact' ? 'active' : ''}
                  onClick={() => setRightTab('exact')}
                >
                  <Sigma size={13} /> {tr('精確概率與公式', 'Exact Odds & KaTeX')}
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={rightTab === 'draw'}
                  className={rightTab === 'draw' ? 'active' : ''}
                  onClick={() => setRightTab('draw')}
                >
                  <Dices size={13} /> {tr('3D 攪珠機', 'Live Draw')}
                </button>
              </div>
            </div>

            {rightTab === 'mc' && (
              <div className="stack-sm">
                {/* Non-blocking chunked simulation controls */}
                <div className="chart-actions">
                  {[1, 100, 10000, 100000].map((n) => (
                    <button
                      key={n}
                      type="button"
                      className={`outline-btn studio-btn-sm ${drawCount === String(n) ? 'active' : ''}`}
                      disabled={busy}
                      onClick={() => setDrawCount(String(n))}
                    >
                      {number(n, 0)}
                    </button>
                  ))}
                  <input
                    className="count-input"
                    type="number"
                    min="1"
                    max="100000"
                    step="1"
                    value={drawCount}
                    disabled={busy}
                    onChange={(e) => setDrawCount(e.target.value)}
                    aria-label={tr('自訂模擬次數', 'Custom draw count')}
                    placeholder={tr('自訂', 'Custom')}
                  />
                  {busy ? (
                    <button type="button" className="outline-btn studio-btn-sm" onClick={cancelSimulation}>
                      <Square size={12} /> {tr('取消模擬', 'Cancel')}
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="primary-btn studio-btn-sm"
                      onClick={runSimulation}
                      disabled={!bet}
                    >
                      <Sparkles size={13} /> {tr('開始模擬', 'Simulate')}
                    </button>
                  )}
                </div>

                {busy && progress.total > 0 && (
                  <div>
                    <div className="row between" style={{ fontSize: 11, color: '#157a5f', fontWeight: 700 }}>
                      <span>
                        {tr('分批運算中（介面保持流暢）…', 'Running async batches…')}{' '}
                        {progress.done.toLocaleString()} / {progress.total.toLocaleString()}
                      </span>
                      <span>{Math.round((progress.done / progress.total) * 100)}%</span>
                    </div>
                    <div className="ev-progress-bar">
                      <div
                        className="ev-progress-fill"
                        style={{ width: `${Math.min(100, (progress.done / progress.total) * 100)}%` }}
                      />
                    </div>
                  </div>
                )}

                {error && (
                  <p className="notice" style={{ color: '#cf5a4c', margin: 0 }} role="alert">
                    {error}
                  </p>
                )}

                {simulation ? (
                  <>
                    <div className="row between" style={{ flexWrap: 'wrap', gap: 8 }}>
                      <span className="section-sub" style={{ margin: 0 }}>
                        {tr('已模擬', 'Simulated')}{' '}
                        <strong style={{ color: '#2b4d3e' }}>{number(simulation.draws, 0)}</strong>{' '}
                        {tr('期', 'draws')} · {tr('實際總盈虧', 'Actual net')}{' '}
                        <strong style={{ color: simulation.totalNet < 0 ? '#c44d3e' : '#147a61' }}>
                          {money(simulation.totalNet)}
                        </strong>
                      </span>
                      <div className="legend">
                        <span className="legend-item">
                          <i className="legend-dot" /> {tr('模擬結果', 'Simulation')}
                        </span>
                        <span className="legend-item">
                          <i className="legend-dash" /> {tr('理論期望值', 'Theoretical EV')}
                        </span>
                      </div>
                    </div>

                    {/* Two compact charts side-by-side on wide screens, stacked neatly on narrow */}
                    <div className="studio-chart-grid">
                      <div className="studio-subcard">
                        <div className="tiny-label">{tr('累計淨盈虧走勢', 'CUMULATIVE NET PROFIT / LOSS')}</div>
                        <div className="chart-area" style={{ height: 180, marginTop: 6 }}>
                          <ResponsiveContainer width="100%" height="100%">
                            <LineChart data={graph} margin={{ top: 6, right: 8, left: 0, bottom: 0 }}>
                              <CartesianGrid stroke="#eef3ef" vertical={false} />
                              <XAxis dataKey="draw" tick={{ fontSize: 10, fill: '#8ba095' }} tickLine={false} axisLine={false} tickFormatter={short} />
                              <YAxis width={50} tick={{ fontSize: 10, fill: '#8ba095' }} tickLine={false} axisLine={false} tickFormatter={short} />
                              <Tooltip content={<PlotTooltip unit="HK$" />} />
                              <Line type="monotone" dataKey="actual" name={tr('實際累計', 'Actual net')} stroke="#16866b" strokeWidth={2} dot={false} isAnimationActive={false} />
                              <Line type="monotone" dataKey="theory" name={tr('理論累計 EV', 'Theoretical EV')} stroke="#d97706" strokeWidth={1.6} strokeDasharray="5 4" dot={false} isAnimationActive={false} />
                            </LineChart>
                          </ResponsiveContainer>
                        </div>
                      </div>

                      <div className="studio-subcard">
                        <div className="tiny-label">{tr('大數法則：每期平均淨盈虧', 'LLN: RUNNING AVERAGE NET / DRAW')}</div>
                        <div className="chart-area" style={{ height: 180, marginTop: 6 }}>
                          <ResponsiveContainer width="100%" height="100%">
                            <LineChart data={averageGraph} margin={{ top: 6, right: 8, left: 0, bottom: 0 }}>
                              <CartesianGrid stroke="#eef3ef" vertical={false} />
                              <XAxis dataKey="draw" tick={{ fontSize: 10, fill: '#8ba095' }} tickLine={false} axisLine={false} tickFormatter={short} />
                              <YAxis width={50} tick={{ fontSize: 10, fill: '#8ba095' }} tickLine={false} axisLine={false} tickFormatter={short} />
                              <Tooltip content={<PlotTooltip unit="HK$" />} />
                              <Line dataKey="mean" name={tr('平均淨盈虧', 'Average net')} stroke="#16866b" strokeWidth={2} dot={simulation.draws === 1 ? { r: 3.5 } : false} isAnimationActive={false} />
                              <Line dataKey="ev" name={tr('理論 EV', 'Theoretical EV')} stroke="#d97706" strokeWidth={1.6} strokeDasharray="5 4" dot={simulation.draws === 1 ? { r: 3.5 } : false} isAnimationActive={false} />
                            </LineChart>
                          </ResponsiveContainer>
                        </div>
                      </div>
                    </div>

                    {/* Prize breakdown bar chart */}
                    <div className="studio-subcard">
                      <div className="row between" style={{ flexWrap: 'wrap', gap: 8 }}>
                        <div className="tiny-label">
                          <BarChart3 size={12} style={{ display: 'inline', verticalAlign: '-2px', marginRight: 4 }} />
                          {tr('各獎項命中與派彩比較', 'PRIZE TIER BREAKDOWN')}
                        </div>
                        <div className="segmented" style={{ padding: 2 }}>
                          <button type="button" style={{ padding: '4px 8px', fontSize: 11 }} className={chartMode === 'hits' ? 'active' : ''} onClick={() => setChartMode('hits')}>
                            {tr('命中注數', 'Hits')}
                          </button>
                          <button type="button" style={{ padding: '4px 8px', fontSize: 11 }} className={chartMode === 'payout' ? 'active' : ''} onClick={() => setChartMode('payout')}>
                            {tr('派彩', 'Payout')}
                          </button>
                          <button type="button" style={{ padding: '4px 8px', fontSize: 11 }} className={chartMode === 'share' ? 'active' : ''} onClick={() => setChartMode('share')}>
                            {tr('佔比 %', 'Share %')}
                          </button>
                        </div>
                      </div>
                      <div className="chart-area" style={{ height: 175, marginTop: 6 }}>
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={bars} margin={{ top: 6, right: 8, left: 0, bottom: 0 }}>
                            <CartesianGrid stroke="#eef3ef" vertical={false} />
                            <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#7f958a' }} tickLine={false} axisLine={false} />
                            <YAxis width={46} tick={{ fontSize: 10, fill: '#8ba095' }} tickLine={false} axisLine={false} tickFormatter={short} />
                            <Tooltip filterNull={false} content={<PlotTooltip unit={chartMode === 'payout' ? 'HK$' : ''} suffix={chartMode === 'share' ? '%' : ''} />} />
                            <Bar dataKey="actual" name={tr('實際', 'Actual')} fill="#16866b" radius={[4, 4, 0, 0]} maxBarSize={22} isAnimationActive={false} />
                            <Bar dataKey="theory" name={tr('理論', 'Theoretical')} fill="#e5a967" radius={[4, 4, 0, 0]} maxBarSize={22} isAnimationActive={false} />
                          </BarChart>
                        </ResponsiveContainer>
                      </div>

                      <details style={{ marginTop: 8 }}>
                        <summary style={{ color: '#157a5f', fontSize: 11, fontWeight: 700, cursor: 'pointer' }}>
                          {tr('展開各獎項模擬詳細數據表', 'Expand detailed simulation prize table')}
                        </summary>
                        <div className="table-scroll" style={{ marginTop: 6 }}>
                          <table className="results-table">
                            <thead>
                              <tr>
                                <th>{tr('獎項', 'Prize')}</th>
                                <th>{tr('實際命中', 'Actual hits')}</th>
                                <th>{tr('預期命中', 'Expected hits')}</th>
                                <th>{tr('實際派彩', 'Actual payout')}</th>
                                <th>{tr('預期派彩', 'Expected payout')}</th>
                              </tr>
                            </thead>
                            <tbody>
                              {TIERS.map((t, i) => (
                                <tr key={t}>
                                  <td>{zh ? namesZh[i] : namesEn[i]}</td>
                                  <td>{number(simulation.actualTierHits[t], 0)}</td>
                                  <td>{countFmt(simulation.theoreticalTierHits[t])}</td>
                                  <td>{money(simulation.actualTierPayouts[t])}</td>
                                  <td>{money(simulation.theoreticalTierPayouts[t])}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </details>
                    </div>
                  </>
                ) : (
                  <div className="chart-placeholder" style={{ height: 210 }}>
                    <Activity size={24} />
                    <span>{tr('選好號碼並點擊「開始模擬」，即可查看收斂曲線與派彩分布。', 'Select a valid bet and click Simulate to view convergence charts.')}</span>
                  </div>
                )}
              </div>
            )}

            {rightTab === 'exact' && (
              <div className="stack-sm">
                {/* Explicit Mathematical Distinction Banner for Multiple / Banker Bets */}
                {analysis && analysis.entryCount > 1 && (
                  <div className="ev-intuition-box">
                    <strong>
                      {tr(
                        `複式／膽拖辨析（共 ${number(analysis.entryCount, 0)} 注）：「至少中獎概率」≠「預期中獎注數」`,
                        `Multi-Bet Distinction (${number(analysis.entryCount, 0)} entries): P(win ≥ 1) ≠ Expected Hits`,
                      )}
                    </strong>
                    <span>
                      {tr(
                        `每期至少中一個獎的精確概率為 ${percent(analysis.anyPrizeProbability * 100)}（永遠 ≤ 100%，計入各注共球相依性）；若誤用 N·p 則得預期命中注數 ${countFmt(analysis.totalExpectedHits)}（當注數極多時可大於 1，絕非概率！）；若是 ${number(analysis.entryCount, 0)} 張互相獨立隨機單式票，1−(1−p)ᴺ ≈ ${percent(analysis.independentAnyPrizeProbability * 100)}。`,
                        `Exact probability of winning at least one prize is ${percent(analysis.anyPrizeProbability * 100)} (always ≤ 100%, accounting for ticket dependence). By contrast, N·p = ${countFmt(analysis.totalExpectedHits)} is the expected number of winning entries (can exceed 1, never a probability!). For ${number(analysis.entryCount, 0)} independent random single tickets, 1−(1−p)ᴺ ≈ ${percent(analysis.independentAnyPrizeProbability * 100)}.`,
                      )}
                    </span>
                  </div>
                )}

                <div className="table-scroll">
                  <table className="results-table">
                    <thead>
                      <tr>
                        <th>{tr('獎項', 'Prize')}</th>
                        <th>{tr('中獎條件', 'Match')}</th>
                        <th>{tr('單注概率 Pᵢ', 'Single Pᵢ')}</th>
                        <th>{tr('本注至少中 1 注 P(Xᵢ≥1)', 'Exact P(Xᵢ ≥ 1)')}</th>
                        <th>{tr('預期命中注數 E(Xᵢ)', 'Expected Hits E(Xᵢ)')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {TIERS.map((t, i) => (
                        <tr key={t}>
                          <td>{zh ? namesZh[i] : namesEn[i]}</td>
                          <td>{zh ? matchesZh[i] : matchesEn[i]}</td>
                          <td title={`${singleResults[t].favorableCombinations.toLocaleString()} / ${singleResults[t].totalCombinations.toLocaleString()}`}>
                            <strong>{percent(singleResults[t].probability * 100)}</strong>
                            <div className="section-sub" style={{ margin: 0 }}>
                              {number(singleResults[t].favorableCombinations, 0)} / {number(singleResults[t].totalCombinations, 0)}
                            </div>
                          </td>
                          <td style={{ color: '#147a61', fontWeight: 700 }}>
                            {analysis ? percent(analysis.tiers[t].atLeastOneProbability * 100) : '—'}
                          </td>
                          <td>{analysis ? countFmt(analysis.tiers[t].expectedHits) : '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <LotteryFormulaPanel lang={lang} bet={bet} />
              </div>
            )}

            {rightTab === 'draw' && (
              <LiveDraw lang={lang} bet={bet} prizes={prizes} active={active && rightTab === 'draw'} defaultSpeed="classroom" />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

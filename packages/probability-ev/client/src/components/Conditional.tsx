import { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  GitBranch,
  Plus,
  RotateCcw,
  Scale,
  Sigma,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { Language } from '../App';
import {
  analyzeBayes,
  balanceLastPrior,
  BAYES_PRESETS,
  bayesTheoremLatex,
  normalizePriors,
  totalProbabilityLatex,
  type PartitionInput,
} from '../lib/conditional';
import { parseProbabilityInput } from '../lib/distributions';
import MathFormula, { InlineMath } from './MathFormula';
import './Conditional.css';

const PART_COLORS = ['#157a5f', '#2563eb', '#d97706', '#7c3aed'] as const;

function fmtPct(v: number | null, digits = 2): string {
  if (v === null || !Number.isFinite(v)) return '—';
  const pct = v * 100;
  if (pct > 0 && pct < 0.005) return `${pct.toExponential(2)}%`;
  return `${pct.toFixed(digits)}%`;
}

function fmtDec(v: number | null, digits = 4): string {
  if (v === null || !Number.isFinite(v)) return '—';
  if (v > 0 && v < 1e-4) return v.toExponential(2);
  return v.toFixed(digits);
}

export default function Conditional({ lang }: { lang: Language }) {
  const zh = lang === 'zh';
  const tr = (z: string, e: string) => (zh ? z : e);

  const [presetId, setPresetId] = useState<string>(BAYES_PRESETS[0].id);
  const [partitions, setPartitions] = useState<PartitionInput[]>(() =>
    BAYES_PRESETS[0].partitions.map((p) => ({ ...p })),
  );
  const [eventBZh, setEventBZh] = useState(BAYES_PRESETS[0].eventBZh);
  const [eventBEn, setEventBEn] = useState(BAYES_PRESETS[0].eventBEn);
  const [eventNotBZh, setEventNotBZh] = useState(BAYES_PRESETS[0].eventNotBZh);
  const [eventNotBEn, setEventNotBEn] = useState(BAYES_PRESETS[0].eventNotBEn);
  const [targetIdx, setTargetIdx] = useState<number>(BAYES_PRESETS[0].defaultTargetIndex);
  const [conditionedEvent, setConditionedEvent] = useState<'B' | "B'">('B');
  const [rightTab, setRightTab] = useState<'tree' | 'derivation'>('tree');
  const seqRef = useRef(10);

  const analysis = useMemo(() => analyzeBayes(partitions), [partitions]);
  const safeTargetIdx = Math.min(targetIdx, Math.max(0, partitions.length - 1));
  const targetPart = analysis.partitions[safeTargetIdx];
  const activePreset = BAYES_PRESETS.find((p) => p.id === presetId);

  const targetPosterior = targetPart
    ? conditionedEvent === 'B'
      ? targetPart.posteriorGivenB
      : targetPart.posteriorGivenNotB
    : null;
  const totalConditionProb = conditionedEvent === 'B' ? analysis.pB : analysis.pNotB;

  function loadPreset(id: string) {
    const p = BAYES_PRESETS.find((item) => item.id === id);
    if (!p) return;
    setPresetId(id);
    setPartitions(p.partitions.map((item) => ({ ...item })));
    setEventBZh(p.eventBZh);
    setEventBEn(p.eventBEn);
    setEventNotBZh(p.eventNotBZh);
    setEventNotBEn(p.eventNotBEn);
    setTargetIdx(p.defaultTargetIndex);
    setConditionedEvent('B');
  }

  function updatePartition(id: string, patch: Partial<PartitionInput>) {
    setPresetId('custom');
    setPartitions((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  }

  function addPartition() {
    if (partitions.length >= 4) return;
    setPresetId('custom');
    const nextNum = partitions.length + 1;
    setPartitions((prev) => [
      ...prev,
      {
        id: `p-${++seqRef.current}`,
        labelZh: `類別 ${nextNum}`,
        labelEn: `Case ${nextNum}`,
        priorRaw: '0',
        condBRaw: '20%',
      },
    ]);
  }

  function removePartition(id: string) {
    if (partitions.length <= 2) return;
    setPresetId('custom');
    setPartitions((prev) => {
      const next = prev.filter((p) => p.id !== id);
      if (targetIdx >= next.length) setTargetIdx(next.length - 1);
      return next;
    });
  }

  // Responsive SVG probability tree coordinates — ZERO horizontal overflow on 1024×768 iPad!
  const k = analysis.partitions.length;
  const svgW = 720;
  const leafCount = k * 2;
  const rowPitch = k <= 2 ? 78 : k === 3 ? 62 : 52;
  const topPad = 36;
  const bottomPad = 18;
  const svgH = topPad + leafCount * rowPitch + bottomPad;

  const startX = 48;
  const startY = topPad + ((leafCount - 1) * rowPitch) / 2;
  const stage1X = 228;
  const stage2X = 446;
  const outcomeX = 520;
  const outcomeW = 190;

  return (
    <div className="studio-split">
      {/* LEFT PANE: Presets & Partition Inputs */}
      <div className="studio-left">
        <div className="card studio-card">
          <div className="row between" style={{ gap: 8 }}>
            <div>
              <span className="tiny-label">{tr('HKDSE 貝葉斯經典題庫', 'HKDSE BAYES PRESETS')}</span>
            </div>
            <span className="math-pill">{k} {tr('個互斥分枝', 'partitions')}</span>
          </div>

          <div className="cond-preset-bar">
            {BAYES_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                className={`cond-preset-chip ${presetId === preset.id ? 'active' : ''}`}
                onClick={() => loadPreset(preset.id)}
              >
                {zh ? preset.nameZh : preset.nameEn}
              </button>
            ))}
          </div>

          {activePreset && (
            <p className="cond-preset-desc">{zh ? activePreset.descZh : activePreset.descEn}</p>
          )}

          <div className="studio-divider" />

          <div className="row between" style={{ gap: 6 }}>
            <strong style={{ fontSize: 12.5, color: '#1c3c31' }}>
              {tr('設定先驗與條件概率', 'Priors & Conditionals')}
            </strong>
            <span style={{ fontSize: 10, color: '#779083' }}>
              {tr('支援 1/50 · 0.02 · 2%', '1/50 · 0.02 · 2%')}
            </span>
          </div>

          <div className="cond-part-list">
            {partitions.map((part, idx) => {
              const priorVal = parseProbabilityInput(part.priorRaw);
              const condVal = parseProbabilityInput(part.condBRaw);
              const isTarget = idx === safeTargetIdx;
              const accent = PART_COLORS[idx % PART_COLORS.length];
              return (
                <div
                  key={part.id}
                  className={`cond-part-card ${isTarget ? 'target' : ''}`}
                >
                  <div className="cond-part-top">
                    <button
                      type="button"
                      className="cond-part-badge"
                      style={isTarget ? { background: accent, color: '#fff' } : { color: accent }}
                      title={tr('設為貝葉斯目標事件', 'Select as Bayes target')}
                      onClick={() => setTargetIdx(idx)}
                    >
                      A{idx + 1}
                    </button>
                    <input
                      type="text"
                      className="cond-part-name"
                      value={zh ? part.labelZh : part.labelEn}
                      aria-label={tr(`事件 A${idx + 1} 名稱`, `Partition A${idx + 1} label`)}
                      onChange={(e) =>
                        updatePartition(
                          part.id,
                          zh
                            ? { labelZh: e.currentTarget.value }
                            : { labelEn: e.currentTarget.value },
                        )
                      }
                    />
                    <button
                      type="button"
                      className="ev-row-del"
                      disabled={partitions.length <= 2}
                      aria-label={tr(`移除 A${idx + 1}`, `Remove A${idx + 1}`)}
                      onClick={() => removePartition(part.id)}
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>

                  <div className="cond-part-inputs">
                    <div className="cond-field">
                      <label htmlFor={`cond-prior-${part.id}`}>
                        <span>
                          <InlineMath latex={`P(A_${idx + 1})`} />
                        </span>
                        <span className="cond-field-pct">{fmtPct(priorVal, 1)}</span>
                      </label>
                      <input
                        id={`cond-prior-${part.id}`}
                        type="text"
                        className={priorVal === null ? 'invalid' : ''}
                        value={part.priorRaw}
                        aria-invalid={priorVal === null}
                        onChange={(e) => updatePartition(part.id, { priorRaw: e.currentTarget.value })}
                      />
                    </div>
                    <div className="cond-field">
                      <label htmlFor={`cond-b-${part.id}`}>
                        <span>
                          <InlineMath latex={`P(B\\mid A_${idx + 1})`} />
                        </span>
                        <span className="cond-field-pct">{fmtPct(condVal, 1)}</span>
                      </label>
                      <input
                        id={`cond-b-${part.id}`}
                        type="text"
                        className={condVal === null ? 'invalid' : ''}
                        value={part.condBRaw}
                        aria-invalid={condVal === null}
                        onChange={(e) => updatePartition(part.id, { condBRaw: e.currentTarget.value })}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Auto-sum check ΣP(A_i) = 1 */}
          <div className={`ev-sum-bar ${analysis.priorsValid ? 'ev-sum-ok' : 'ev-sum-warn'}`}>
            <span className="ev-sum-val">
              {analysis.priorsValid ? <CheckCircle2 size={14} /> : <AlertTriangle size={14} />}
              ΣP(Aᵢ) = {analysis.priorSum.toFixed(4)}
              {analysis.priorsValid ? ' ✓' : tr('（須等於 1）', ' (must = 1)')}
            </span>
            {!analysis.priorsValid && (
              <div className="row" style={{ gap: 5 }}>
                <button
                  type="button"
                  className="soft-btn studio-btn-sm"
                  onClick={() => setPartitions((prev) => balanceLastPrior(prev))}
                >
                  {tr('補滿末項', 'Balance last')}
                </button>
                <button
                  type="button"
                  className="soft-btn studio-btn-sm"
                  onClick={() => setPartitions((prev) => normalizePriors(prev))}
                >
                  <Scale size={11} /> {tr('正規化', 'Normalize')}
                </button>
              </div>
            )}
          </div>

          <div className="ev-row-actions">
            <button
              type="button"
              className="outline-btn studio-btn-sm"
              disabled={partitions.length >= 4}
              onClick={addPartition}
            >
              <Plus size={13} /> {tr('新增分枝 (最多 4)', 'Add partition (max 4)')}
            </button>
            <button
              type="button"
              className="outline-btn studio-btn-sm"
              onClick={() => loadPreset(BAYES_PRESETS[0].id)}
            >
              <RotateCcw size={12} /> {tr('重設', 'Reset')}
            </button>
          </div>
        </div>
      </div>

      {/* RIGHT PANE: Bayesian Answer + Responsive SVG Tree / KaTeX Derivation */}
      <div className="studio-right">
        <div className="stack-sm">
          {/* Persistent Bayesian Answer Hero */}
          <section className="cond-answer-hero" aria-live="polite">
            <div className="cond-hero-top">
              <div>
                <div className="tiny-label" style={{ color: '#157a5f', display: 'flex', alignItems: 'center', gap: 5 }}>
                  <Sparkles size={12} /> {tr('貝葉斯定理逆推結果', 'BAYES’ THEOREM POSTERIOR')}
                </div>
                <div className="cond-hero-controls" style={{ marginTop: 6 }}>
                  <span style={{ fontSize: 11, fontWeight: 700, color: '#456858' }}>
                    {tr('條件事件：', 'Given:')}
                  </span>
                  <div className="segmented" style={{ padding: 2 }}>
                    <button
                      type="button"
                      className={conditionedEvent === 'B' ? 'active' : ''}
                      style={{ padding: '4px 9px', fontSize: 11 }}
                      onClick={() => setConditionedEvent('B')}
                    >
                      B ({zh ? eventBZh : eventBEn})
                    </button>
                    <button
                      type="button"
                      className={conditionedEvent === "B'" ? 'active' : ''}
                      style={{ padding: '4px 9px', fontSize: 11 }}
                      onClick={() => setConditionedEvent("B'")}
                    >
                      B&apos; ({zh ? eventNotBZh : eventNotBEn})
                    </button>
                  </div>
                </div>
                <div className="cond-hero-controls" style={{ marginTop: 6 }}>
                  <span style={{ fontSize: 11, fontWeight: 700, color: '#456858' }}>
                    {tr('目標分枝：', 'Target:')}
                  </span>
                  {analysis.partitions.map((p, idx) => (
                    <button
                      key={p.id}
                      type="button"
                      className={`cond-target-pill ${idx === safeTargetIdx ? 'active' : ''}`}
                      style={
                        idx === safeTargetIdx
                          ? { background: PART_COLORS[idx % PART_COLORS.length], borderColor: PART_COLORS[idx % PART_COLORS.length] }
                          : undefined
                      }
                      onClick={() => setTargetIdx(idx)}
                    >
                      A{idx + 1} · {zh ? p.labelZh : p.labelEn}
                    </button>
                  ))}
                </div>
              </div>

              <div className="cond-hero-metric">
                <div className="cond-hero-metric-label">
                  <InlineMath latex={`P(A_{${safeTargetIdx + 1}} \\mid ${conditionedEvent})`} />
                </div>
                <div className="cond-hero-metric-val">
                  {!analysis.valid
                    ? '—'
                    : totalConditionProb === 0
                      ? tr('未定義', 'Undefined')
                      : fmtPct(targetPosterior, 2)}
                </div>
                <div style={{ fontSize: 10.5, color: '#587c6a', marginTop: 2 }}>
                  <InlineMath latex={`P(${conditionedEvent}) = ${fmtDec(totalConditionProb, 4)}`} />
                </div>
              </div>
            </div>

            {/* Visual posterior share bar */}
            {analysis.valid && totalConditionProb !== null && totalConditionProb > 0 && (
              <div className="cond-share-bar-wrap">
                <div className="cond-share-bar" role="img" aria-label={tr('後驗概率佔比條', 'Posterior share bar')}>
                  {analysis.partitions.map((p, idx) => {
                    const post = conditionedEvent === 'B' ? p.posteriorGivenB ?? 0 : p.posteriorGivenNotB ?? 0;
                    return (
                      <div
                        key={p.id}
                        className="cond-share-seg"
                        style={{
                          width: `${post * 100}%`,
                          background: PART_COLORS[idx % PART_COLORS.length],
                          opacity: idx === safeTargetIdx ? 1 : 0.45,
                        }}
                        title={`P(A${idx + 1} | ${conditionedEvent}) = ${(post * 100).toFixed(2)}%`}
                        onClick={() => setTargetIdx(idx)}
                      />
                    );
                  })}
                </div>
                <div className="cond-share-legend">
                  {analysis.partitions.map((p, idx) => {
                    const post = conditionedEvent === 'B' ? p.posteriorGivenB : p.posteriorGivenNotB;
                    return (
                      <span
                        key={p.id}
                        style={{ fontWeight: idx === safeTargetIdx ? 800 : 500, cursor: 'pointer' }}
                        onClick={() => setTargetIdx(idx)}
                      >
                        <i className="cond-share-dot" style={{ background: PART_COLORS[idx % PART_COLORS.length] }} />
                        P(A{idx + 1}|{conditionedEvent}) = {fmtPct(post, 2)}
                      </span>
                    );
                  })}
                </div>
              </div>
            )}
          </section>

          {/* Main Right Card with Sub-tabs */}
          <section className="card studio-card">
            <div className="row between" style={{ flexWrap: 'wrap', gap: 8 }}>
              <div className="segmented studio-subtabs" role="tablist">
                <button
                  type="button"
                  role="tab"
                  aria-selected={rightTab === 'tree'}
                  className={rightTab === 'tree' ? 'active' : ''}
                  onClick={() => setRightTab('tree')}
                >
                  <GitBranch size={13} /> {tr('條件概率樹狀圖', 'Probability Tree')}
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={rightTab === 'derivation'}
                  className={rightTab === 'derivation' ? 'active' : ''}
                  onClick={() => setRightTab('derivation')}
                >
                  <Sigma size={13} /> {tr('全概率與貝葉斯推導', 'KaTeX Derivation')}
                </button>
              </div>
              <span style={{ fontSize: 10.5, color: '#789083' }}>
                {tr('點擊樹狀圖分枝即可切換目標後驗概率', 'Click any branch to switch target posterior')}
              </span>
            </div>

            {rightTab === 'tree' ? (
              <div className="cond-tree-svg-wrap">
                <svg
                  className="cond-tree-svg"
                  viewBox={`0 0 ${svgW} ${svgH}`}
                  role="img"
                  aria-label={tr('條件概率樹狀圖', 'Conditional probability tree diagram')}
                >
                  {/* Column Headers */}
                  <text x={stage1X} y={18} textAnchor="middle" fontSize="10" fontWeight="800" fill="#7c9689" letterSpacing="0.08em">
                    {tr('第一階段 (先驗分枝)', 'STAGE 1 (PRIORS)')}
                  </text>
                  <text x={stage2X} y={18} textAnchor="middle" fontSize="10" fontWeight="800" fill="#7c9689" letterSpacing="0.08em">
                    {tr('第二階段 (B / B\')', 'STAGE 2 (B / B\')')}
                  </text>
                  <text x={outcomeX + outcomeW / 2} y={18} textAnchor="middle" fontSize="10" fontWeight="800" fill="#7c9689" letterSpacing="0.08em">
                    {tr('聯合概率', 'JOINT PROBABILITY')}
                  </text>

                  {/* Branches */}
                  {analysis.partitions.map((part, idx) => {
                    const yTop = topPad + idx * 2 * rowPitch + rowPitch * 0.5;
                    const yBot = topPad + (idx * 2 + 1) * rowPitch + rowPitch * 0.5;
                    const yMid = (yTop + yBot) / 2;
                    const accent = PART_COLORS[idx % PART_COLORS.length];
                    const isTargetPart = idx === safeTargetIdx;
                    const isTopTarget = isTargetPart && conditionedEvent === 'B';
                    const isBotTarget = isTargetPart && conditionedEvent === "B'";
                    const isTopInDenom = conditionedEvent === 'B';
                    const isBotInDenom = conditionedEvent === "B'";

                    const mid1X = (startX + stage1X) / 2;
                    const mid1Y = (startY + yMid) / 2;
                    const mid2X = (stage1X + stage2X) / 2;
                    const mid2TopY = (yMid + yTop) / 2;
                    const mid2BotY = (yMid + yBot) / 2;

                    return (
                      <g key={part.id}>
                        {/* Edge: Start -> A_i */}
                        <path
                          d={`M ${startX + 20} ${startY} C ${startX + 95} ${startY}, ${stage1X - 90} ${yMid}, ${stage1X - 24} ${yMid}`}
                          fill="none"
                          stroke={isTargetPart ? accent : '#c4dad0'}
                          strokeWidth={isTargetPart ? 3 : 1.8}
                        />
                        {/* Prior Pill */}
                        <g transform={`translate(${mid1X}, ${mid1Y})`}>
                          <rect
                            x="-40"
                            y="-10"
                            width="80"
                            height="20"
                            rx="6"
                            fill="#fff"
                            stroke={isTargetPart ? accent : '#ddeae2'}
                            strokeWidth={isTargetPart ? 1.4 : 1}
                          />
                          <text x="0" y="3.5" textAnchor="middle" fontSize="10" fontWeight="700" fill={isTargetPart ? accent : '#4f6d5f'}>
                            P(A{idx + 1})={fmtPct(part.prior, 1)}
                          </text>
                        </g>

                        {/* Edge: A_i -> B */}
                        <path
                          d={`M ${stage1X + 24} ${yMid} C ${stage1X + 85} ${yMid}, ${stage2X - 75} ${yTop}, ${stage2X - 20} ${yTop}`}
                          fill="none"
                          stroke={isTopTarget ? accent : isTopInDenom ? '#7dbba4' : '#d5e4dc'}
                          strokeWidth={isTopTarget ? 3 : isTopInDenom ? 2 : 1.5}
                        />
                        {/* Edge: A_i -> B' */}
                        <path
                          d={`M ${stage1X + 24} ${yMid} C ${stage1X + 85} ${yMid}, ${stage2X - 75} ${yBot}, ${stage2X - 20} ${yBot}`}
                          fill="none"
                          stroke={isBotTarget ? accent : isBotInDenom ? '#7dbba4' : '#d5e4dc'}
                          strokeWidth={isBotTarget ? 3 : isBotInDenom ? 2 : 1.5}
                        />

                        {/* Conditional Pill: B | A_i */}
                        <g transform={`translate(${mid2X}, ${mid2TopY})`}>
                          <rect
                            x="-48"
                            y="-10"
                            width="96"
                            height="20"
                            rx="6"
                            fill="#fff"
                            stroke={isTopTarget ? accent : '#e1ece5'}
                            strokeWidth={isTopTarget ? 1.4 : 1}
                          />
                          <text x="0" y="3.5" textAnchor="middle" fontSize="9.8" fontWeight="700" fill={isTopTarget ? accent : '#567466'}>
                            P(B|A{idx + 1})={fmtPct(part.condB, 1)}
                          </text>
                        </g>

                        {/* Conditional Pill: B' | A_i */}
                        <g transform={`translate(${mid2X}, ${mid2BotY})`}>
                          <rect
                            x="-48"
                            y="-10"
                            width="96"
                            height="20"
                            rx="6"
                            fill="#fff"
                            stroke={isBotTarget ? accent : '#e1ece5'}
                            strokeWidth={isBotTarget ? 1.4 : 1}
                          />
                          <text x="0" y="3.5" textAnchor="middle" fontSize="9.8" fontWeight="700" fill={isBotTarget ? accent : '#567466'}>
                            P(B&apos;|A{idx + 1})={fmtPct(part.condNotB, 1)}
                          </text>
                        </g>

                        {/* Stage 1 Node A_i */}
                        <g
                          className="cond-tree-clickable"
                          transform={`translate(${stage1X}, ${yMid})`}
                          onClick={() => setTargetIdx(idx)}
                        >
                          <circle
                            r="22"
                            fill={isTargetPart ? accent : '#eef7f2'}
                            stroke={accent}
                            strokeWidth={isTargetPart ? 2.5 : 1.5}
                          />
                          <text x="0" y="-1" textAnchor="middle" fontSize="11.5" fontWeight="800" fill={isTargetPart ? '#fff' : accent}>
                            A{idx + 1}
                          </text>
                          <text x="0" y="11" textAnchor="middle" fontSize="8.5" fontWeight="600" fill={isTargetPart ? '#e8faf2' : '#5f7e70'}>
                            {(zh ? part.labelZh : part.labelEn).slice(0, 5)}
                          </text>
                        </g>

                        {/* Stage 2 Node B + Joint Outcome Box */}
                        <g
                          className="cond-tree-clickable"
                          onClick={() => {
                            setTargetIdx(idx);
                            setConditionedEvent('B');
                          }}
                        >
                          <line x1={stage2X + 18} y1={yTop} x2={outcomeX} y2={yTop} stroke={isTopTarget ? accent : '#d0e0d7'} strokeWidth="1.5" />
                          <circle
                            cx={stage2X}
                            cy={yTop}
                            r="17"
                            fill={isTopTarget ? accent : isTopInDenom ? '#e6f6ee' : '#f5f8f6'}
                            stroke={isTopTarget ? accent : isTopInDenom ? '#7ec0a6' : '#d5e2db'}
                            strokeWidth="1.5"
                          />
                          <text x={stage2X} y={yTop + 4} textAnchor="middle" fontSize="11.5" fontWeight="800" fill={isTopTarget ? '#fff' : '#264d3e'}>
                            B
                          </text>
                          <rect
                            x={outcomeX}
                            y={yTop - 16}
                            width={outcomeW}
                            height="32"
                            rx="8"
                            fill={isTopTarget ? '#e9f7ef' : isTopInDenom ? '#f5fbf8' : '#fafcfa'}
                            stroke={isTopTarget ? accent : isTopInDenom ? '#bfe0cf' : '#e6eee9'}
                            strokeWidth={isTopTarget ? 1.8 : 1}
                          />
                          <text x={outcomeX + 10} y={yTop + 4} fontSize="10.5" fontWeight="600" fill="#527061">
                            P(A{idx + 1} ∩ B)
                          </text>
                          <text x={outcomeX + outcomeW - 10} y={yTop + 4} textAnchor="end" fontSize="11.5" fontWeight="800" fill={isTopTarget ? accent : '#1d4f3e'}>
                            {fmtDec(part.jointB, 4)} ({fmtPct(part.jointB, 2)})
                          </text>
                        </g>

                        {/* Stage 2 Node B' + Joint Outcome Box */}
                        <g
                          className="cond-tree-clickable"
                          onClick={() => {
                            setTargetIdx(idx);
                            setConditionedEvent("B'");
                          }}
                        >
                          <line x1={stage2X + 18} y1={yBot} x2={outcomeX} y2={yBot} stroke={isBotTarget ? accent : '#d0e0d7'} strokeWidth="1.5" />
                          <circle
                            cx={stage2X}
                            cy={yBot}
                            r="17"
                            fill={isBotTarget ? accent : isBotInDenom ? '#e6f6ee' : '#f5f8f6'}
                            stroke={isBotTarget ? accent : isBotInDenom ? '#7ec0a6' : '#d5e2db'}
                            strokeWidth="1.5"
                          />
                          <text x={stage2X} y={yBot + 4} textAnchor="middle" fontSize="11.5" fontWeight="800" fill={isBotTarget ? '#fff' : '#264d3e'}>
                            B&apos;
                          </text>
                          <rect
                            x={outcomeX}
                            y={yBot - 16}
                            width={outcomeW}
                            height="32"
                            rx="8"
                            fill={isBotTarget ? '#e9f7ef' : isBotInDenom ? '#f5fbf8' : '#fafcfa'}
                            stroke={isBotTarget ? accent : isBotInDenom ? '#bfe0cf' : '#e6eee9'}
                            strokeWidth={isBotTarget ? 1.8 : 1}
                          />
                          <text x={outcomeX + 10} y={yBot + 4} fontSize="10.5" fontWeight="600" fill="#527061">
                            P(A{idx + 1} ∩ B&apos;)
                          </text>
                          <text x={outcomeX + outcomeW - 10} y={yBot + 4} textAnchor="end" fontSize="11.5" fontWeight="800" fill={isBotTarget ? accent : '#1d4f3e'}>
                            {fmtDec(part.jointNotB, 4)} ({fmtPct(part.jointNotB, 2)})
                          </text>
                        </g>
                      </g>
                    );
                  })}

                  {/* Start Root Node */}
                  <g transform={`translate(${startX}, ${startY})`}>
                    <circle r="21" fill="#17382e" />
                    <text x="0" y="4" textAnchor="middle" fontSize="10.5" fontWeight="800" fill="#fff">
                      {tr('起點', 'Start')}
                    </text>
                  </g>
                </svg>
              </div>
            ) : (
              /* KaTeX Derivation Sub-tab */
              <div className="ev-formula-stack" style={{ marginTop: 10 }}>
                <MathFormula
                  lang={lang}
                  compact
                  accent="indigo"
                  label={tr(`1. 全概率公式 — 求 P(${conditionedEvent})`, `1. Law of Total Probability — P(${conditionedEvent})`)}
                  description={tr(
                    `將所有以 ${conditionedEvent} 結尾的路徑聯合概率相加。`,
                    `Sum the joint probabilities of all paths ending in ${conditionedEvent}.`,
                  )}
                  latex={totalProbabilityLatex(analysis, conditionedEvent)}
                />
                <MathFormula
                  lang={lang}
                  compact
                  accent="emerald"
                  label={tr(
                    `2. 貝葉斯定理 — 求 P(A${safeTargetIdx + 1} | ${conditionedEvent})`,
                    `2. Bayes’ Theorem — P(A${safeTargetIdx + 1} | ${conditionedEvent})`,
                  )}
                  description={tr(
                    `以目標路徑聯合概率 P(A${safeTargetIdx + 1} ∩ ${conditionedEvent}) 除以全概率 P(${conditionedEvent})。`,
                    `Divide the target joint path P(A${safeTargetIdx + 1} ∩ ${conditionedEvent}) by P(${conditionedEvent}).`,
                  )}
                  latex={bayesTheoremLatex(analysis, safeTargetIdx, conditionedEvent, lang)}
                />

                <div className="table-scroll" style={{ marginTop: 4 }}>
                  <table className="results-table">
                    <thead>
                      <tr>
                        <th>{tr('分枝', 'Partition')}</th>
                        <th>P(Aᵢ)</th>
                        <th>P(B | Aᵢ)</th>
                        <th>P(B&apos; | Aᵢ)</th>
                        <th>P(Aᵢ ∩ B)</th>
                        <th>P(Aᵢ | B)</th>
                        <th>P(Aᵢ | B&apos;)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {analysis.partitions.map((p, idx) => (
                        <tr
                          key={p.id}
                          style={idx === safeTargetIdx ? { background: '#eef9f2', fontWeight: 700 } : undefined}
                        >
                          <td>
                            A{idx + 1} · {zh ? p.labelZh : p.labelEn}
                          </td>
                          <td>{fmtPct(p.prior, 2)}</td>
                          <td>{fmtPct(p.condB, 2)}</td>
                          <td>{fmtPct(p.condNotB, 2)}</td>
                          <td>{fmtDec(p.jointB, 4)}</td>
                          <td style={{ color: '#147a61', fontWeight: 700 }}>{fmtPct(p.posteriorGivenB, 2)}</td>
                          <td>{fmtPct(p.posteriorGivenNotB, 2)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}

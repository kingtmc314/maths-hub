import { useMemo, useState } from 'react';
import { ArrowRight, CheckCircle2, Layers, RefreshCw, Shuffle, Sparkles } from 'lucide-react';
import {
  factorialBig,
  formatBigInt,
  nCrBig,
  nPrBig,
  rationalToCompactPlain,
  rationalToDecimal,
  rationalToPercent,
  type BigRational,
  type ExpressionPattern,
  type Lang,
} from '../lib/mathEngine';
import KatexRenderer from './KatexRenderer';

const BALL_PALETTE = [
  { bg: 'radial-gradient(circle at 30% 24%, #93c5fd 0%, #2563eb 52%, #1e3a8a 100%)', ring: '#1d4ed8' },
  { bg: 'radial-gradient(circle at 30% 24%, #5eead4 0%, #0d9488 52%, #134e4a 100%)', ring: '#0f766e' },
  { bg: 'radial-gradient(circle at 30% 24%, #fcd34d 0%, #d97706 52%, #78350f 100%)', ring: '#b45309' },
  { bg: 'radial-gradient(circle at 30% 24%, #fda4af 0%, #e11d48 52%, #881337 100%)', ring: '#be123c' },
  { bg: 'radial-gradient(circle at 30% 24%, #c4b5fd 0%, #7c3aed 52%, #4c1d95 100%)', ring: '#6d28d9' },
  { bg: 'radial-gradient(circle at 30% 24%, #86efac 0%, #16a34a 52%, #14532d 100%)', ring: '#15803d' },
];

const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L'];

function ballStyle(idx: number) {
  return BALL_PALETTE[idx % BALL_PALETTE.length];
}

function generateSamplePermutations(items: number[], maxCount = 6): number[][] {
  if (items.length === 0) return [[]];
  const out: number[][] = [];
  const used = new Array(items.length).fill(false);
  const current: number[] = [];
  const dfs = () => {
    if (out.length >= maxCount) return;
    if (current.length === items.length) {
      out.push([...current]);
      return;
    }
    for (let i = 0; i < items.length; i++) {
      if (used[i]) continue;
      used[i] = true;
      current.push(items[i]);
      dfs();
      current.pop();
      used[i] = false;
      if (out.length >= maxCount) return;
    }
  };
  dfs();
  return out;
}

function approxLog2BigInt(n: bigint): number {
  if (n <= 1n) return 0;
  const s = n.toString(2);
  return s.length - 1;
}

function shortBig(n: bigint): string {
  const s = formatBigInt(n);
  if (s.length <= 18) return s;
  const raw = n.toString();
  return `${raw[0]}.${raw.slice(1, 4)} × 10^${raw.length - 1}`;
}

export function CombinatoricsExplorer({
  n,
  r,
  focus,
  lang,
}: {
  n: number;
  r: number;
  focus: 'comb' | 'perm' | 'fact';
  lang: Lang;
}) {
  const tr = (zh: string, en: string) => (lang === 'zh' ? zh : en);
  const safeN = Math.max(1, n);
  const safeR = Math.max(0, Math.min(safeN, r));
  const poolSize = Math.min(safeN, 12);
  const visR = Math.min(safeR, Math.min(poolSize, 5));

  const [sampleShift, setSampleShift] = useState(0);
  const [activePermIdx, setActivePermIdx] = useState(0);
  const [swappedInBubble, setSwappedInBubble] = useState(false);

  // Pick visR distinct indices from the visible pool
  const pickedIndices = useMemo(() => {
    const res: number[] = [];
    for (let i = 0; i < visR; i++) {
      res.push((sampleShift + i) % poolSize);
    }
    return res.sort((a, b) => a - b);
  }, [visR, sampleShift, poolSize]);

  // Sample permutations of the visible picked balls (up to 5)
  const permItems = useMemo(() => pickedIndices.slice(0, Math.min(visR, 5)), [pickedIndices, visR]);
  const samplePerms = useMemo(() => generateSamplePermutations(permItems, 6), [permItems]);
  const currentPerm = samplePerms[activePermIdx % Math.max(1, samplePerms.length)] ?? permItems;

  const bubbleOrder = useMemo(() => {
    if (!swappedInBubble || pickedIndices.length < 2) return pickedIndices;
    return [pickedIndices[1], pickedIndices[0], ...pickedIndices.slice(2)];
  }, [pickedIndices, swappedInBubble]);

  const exactP = useMemo(() => nPrBig(safeN, safeR), [safeN, safeR]);
  const exactC = useMemo(() => nCrBig(safeN, safeR), [safeN, safeR]);
  const exactRFact = useMemo(() => factorialBig(safeR), [safeR]);

  const isComb = focus === 'comb';
  const showOverflow = safeR > visR;

  return (
    <section className="cx-card" aria-label={tr('排列與組合互動視覺探索', 'Interactive Permutation vs Combination Explorer')}>
      <div className="cx-head">
        <div className="cx-head-left">
          <span className={`viz-chip ${isComb ? 'viz-chip-indigo' : 'viz-chip-teal'}`}>
            <Layers size={11} />
            {isComb
              ? tr('核心原理：為何組合要除以 r!？', 'Core Intuition: Why Divide by r! in C(n,r)?')
              : tr('核心原理：次序決定排列數 P(n,r)', 'Core Intuition: Why Order Multiplies in P(n,r)')}
          </span>
          <span className="cx-head-sub">
            {tr(
              `從 n = ${safeN} 個彩球抽出 r = ${safeR} 個：直觀對比「計次序」與「不計次序」`,
              `Pick r = ${safeR} glossy balls from n = ${safeN}: Ordered Slots vs Unordered Set`,
            )}
          </span>
        </div>
        <div className="viz-actions">
          {poolSize > visR && visR > 0 && (
            <button
              type="button"
              className="viz-mini-btn"
              onClick={() => {
                setSampleShift(s => (s + 1) % poolSize);
                setActivePermIdx(0);
              }}
            >
              <Shuffle size={12} /> {tr('換一組彩球', 'New Sample')}
            </button>
          )}
          {pickedIndices.length >= 2 && (
            <button
              type="button"
              className="viz-mini-btn"
              onClick={() => {
                setActivePermIdx(i => (i + 1) % Math.max(1, samplePerms.length));
                setSwappedInBubble(s => !s);
              }}
            >
              <RefreshCw size={12} /> {tr('交換次序測試', 'Swap Order')}
            </button>
          )}
        </div>
      </div>

      {/* Interactive Pool Strip */}
      <div className="cx-pool-strip">
        <span className="cx-pool-label">
          {tr(`總池 n = ${safeN}`, `Pool n = ${safeN}`)}
          {safeN > poolSize && <small>{tr(`（顯示前 ${poolSize} 球）`, ` (first ${poolSize} shown)`)}</small>}
        </span>
        <div className="cx-ball-row">
          {Array.from({ length: poolSize }, (_, idx) => {
            const selected = pickedIndices.includes(idx);
            const st = ballStyle(idx);
            return (
              <span
                key={idx}
                className={`cx-ball ${selected ? 'cx-ball-active' : 'cx-ball-dim'}`}
                style={selected ? { background: st.bg, boxShadow: `0 3px 8px ${st.ring}44, inset 0 1px 2px rgba(255,255,255,0.65)` } : undefined}
                title={`${LETTERS[idx] ?? idx + 1} (#${idx + 1})`}
              >
                <span>{LETTERS[idx] ?? idx + 1}</span>
              </span>
            );
          })}
          {safeN > poolSize && <span className="cx-ellipsis">⋯ {safeN}</span>}
        </div>
      </div>

      {/* Side-by-Side Ordered Slots vs Unordered Group Comparison */}
      <div className="cx-compare-grid">
        {/* LEFT: Ordered Slots (nPr) */}
        <div className={`cx-side cx-side-perm ${!isComb ? 'cx-side-focus' : ''}`}>
          <div className="cx-side-top">
            <strong className="cx-side-title-teal">
              {tr('有序排列（計次序）', 'Ordered Slots (Order Matters)')}
            </strong>
            <span className="cx-math-pill cx-pill-teal">
              <KatexRenderer latex={focus === 'fact' ? `${safeN}!` : `{}^{${safeN}}P_{${safeR}}`} />
            </span>
          </div>

          {safeR === 0 ? (
            <div className="cx-zero-note">{tr('0 個空位：只有 1 種空排列', '0 slots: 1 empty arrangement')}</div>
          ) : (
            <>
              <div className="cx-slots-track">
                {currentPerm.map((ballIdx, slotIdx) => {
                  const st = ballStyle(ballIdx);
                  return (
                    <div key={slotIdx} className="cx-slot-unit">
                      {slotIdx > 0 && <span className="cx-slot-mul">×</span>}
                      <div className="cx-slot-box">
                        <span className="cx-slot-choices">{safeN - slotIdx} {tr('選', 'opt')}</span>
                        <span className="cx-ball cx-ball-md" style={{ background: st.bg }}>
                          <span>{LETTERS[ballIdx] ?? ballIdx + 1}</span>
                        </span>
                        <small>{tr(`位 ${slotIdx + 1}`, `Pos ${slotIdx + 1}`)}</small>
                      </div>
                    </div>
                  );
                })}
                {safeR > currentPerm.length && (
                  <div className="cx-slot-unit">
                    <span className="cx-slot-mul">×⋯×</span>
                    <div className="cx-slot-box cx-slot-box-tail">
                      <span className="cx-slot-choices">{safeN - safeR + 1} {tr('選', 'opt')}</span>
                      <span className="cx-tail-dots">+{safeR - currentPerm.length}</span>
                      <small>{tr(`位 ${safeR}`, `Pos ${safeR}`)}</small>
                    </div>
                  </div>
                )}
              </div>

              {/* Clickable Mini Permutation Fan-out Chips */}
              {samplePerms.length > 1 && (
                <div className="cx-perm-fanout">
                  <span className="cx-fanout-label">
                    {tr(
                      `同一組球的 ${shortBig(exactRFact)} 種不同排法（點按預覽）：`,
                      `${shortBig(exactRFact)} distinct orderings of the same group (click):`,
                    )}
                  </span>
                  <div className="cx-perm-chips">
                    {samplePerms.map((perm, idx) => (
                      <button
                        key={idx}
                        type="button"
                        className={`cx-perm-chip ${idx === activePermIdx % samplePerms.length ? 'active' : ''}`}
                        onClick={() => setActivePermIdx(idx)}
                      >
                        ({perm.map(b => LETTERS[b] ?? b + 1).join('')})
                      </button>
                    ))}
                    {exactRFact > BigInt(samplePerms.length) && (
                      <span className="cx-perm-more">
                        +{shortBig(exactRFact - BigInt(samplePerms.length))} {tr('種', 'more')}
                      </span>
                    )}
                  </div>
                </div>
              )}
            </>
          )}
          <div className="cx-side-foot">
            <span>{tr('精確排列數', 'Exact Permutations')}</span>
            <strong>{shortBig(exactP)}</strong>
          </div>
        </div>

        {/* CENTER: Collapse Bridge (÷ r! / × r!) */}
        <div className="cx-bridge">
          <div className={`cx-bridge-badge ${isComb ? 'cx-bridge-indigo' : 'cx-bridge-teal'}`}>
            <span className="cx-bridge-op">{isComb ? '÷' : '×'} {safeR}!</span>
            <small>{isComb ? tr('消除重複次序', 'Collapse order') : tr('乘以內部互排', 'Permute inside')}</small>
            <ArrowRight size={14} className={isComb ? '' : 'cx-arrow-flip'} />
          </div>
          <span className="cx-bridge-num">
            {safeR}! = {shortBig(exactRFact)}
          </span>
        </div>

        {/* RIGHT: Unordered Set Bubble (nCr) */}
        <div className={`cx-side cx-side-comb ${isComb ? 'cx-side-focus' : ''}`}>
          <div className="cx-side-top">
            <strong className="cx-side-title-indigo">
              {tr('無序組合（不計次序）', 'Unordered Group (Order Ignored)')}
            </strong>
            <span className="cx-math-pill cx-pill-indigo">
              <KatexRenderer latex={`{}^{${safeN}}C_{${safeR}}`} />
            </span>
          </div>

          <div className="cx-bubble-stage">
            <div className={`cx-set-bubble ${swappedInBubble ? 'cx-bubble-pulse' : ''}`}>
              <span className="cx-curly">{'{'}</span>
              {bubbleOrder.length === 0 ? (
                <span className="cx-empty-set">∅</span>
              ) : (
                bubbleOrder.map(ballIdx => {
                  const st = ballStyle(ballIdx);
                  return (
                    <span key={ballIdx} className="cx-ball cx-ball-lg" style={{ background: st.bg }}>
                      <span>{LETTERS[ballIdx] ?? ballIdx + 1}</span>
                    </span>
                  );
                })
              )}
              {showOverflow && <span className="cx-tail-dots">+{safeR - visR}</span>}
              <span className="cx-curly">{'}'}</span>
            </div>

            <div className={`cx-same-banner ${swappedInBubble ? 'swapped' : ''}`}>
              <CheckCircle2 size={13} />
              <span>
                {swappedInBubble
                  ? tr(`交換位置後仍是同 1 個集合！這 ${shortBig(exactRFact)} 種排法只算 1 次。`, `Still the EXACT same set! All ${shortBig(exactRFact)} orderings collapse to 1.`)
                  : tr(`無論怎樣調換組內 ${safeR} 球次序，集合不變 → 除以 ${safeR}!`, `Any internal swap yields the identical set → divide by ${safeR}!`)}
              </span>
            </div>
          </div>

          <div className="cx-side-foot">
            <span>{tr('精確組合數', 'Exact Combinations')}</span>
            <strong>{shortBig(exactC)}</strong>
          </div>
        </div>
      </div>

      {/* Color-Coded Formula <-> Visual Bridge Footer */}
      <div className="cx-formula-bridge">
        <span className="cx-fb-chip cx-fb-indigo">
          <KatexRenderer latex={`{}^{${safeN}}C_{${safeR}}`} />
        </span>
        <span className="cx-fb-op">=</span>
        <span className="cx-fb-chip cx-fb-teal">
          <KatexRenderer latex={`{}^{${safeN}}P_{${safeR}}`} />
        </span>
        <span className="cx-fb-op">÷</span>
        <span className="cx-fb-chip cx-fb-amber">
          <KatexRenderer latex={`${safeR}!`} />
        </span>
        <span className="cx-fb-eq-note">
          ({shortBig(exactC)} = {shortBig(exactP)} ÷ {shortBig(exactRFact)})
        </span>
      </div>
    </section>
  );
}

/** Companion Right-Hand Reference Card: Probability Scale + Exact BigInt Identities */
export function CombinatoricsInsightsCard({
  pattern,
  value,
  isInteger,
  isProbability,
  lang,
}: {
  pattern: ExpressionPattern;
  value: BigRational;
  isInteger: boolean;
  isProbability: boolean;
  lang: Lang;
}) {
  const tr = (zh: string, en: string) => (lang === 'zh' ? zh : en);

  // Extract (n, r) when pattern is C / P / fact
  const nr =
    pattern.kind === 'single_comb' || pattern.kind === 'single_perm'
      ? { n: pattern.n, r: pattern.r, kind: pattern.kind }
      : pattern.kind === 'single_fact'
        ? { n: pattern.n, r: pattern.n, kind: 'single_fact' as const }
        : null;

  const singleOutcomeProb = useMemo(() => {
    if (!isInteger || value.num <= 0n) return null;
    const pRat: BigRational = { num: 1n, den: value.num };
    const coinBits = approxLog2BigInt(value.num);
    return {
      decimal: rationalToDecimal(pRat, 6),
      percent: rationalToPercent(pRat),
      coinBits,
    };
  }, [isInteger, value]);

  const probPct = useMemo(() => {
    if (!isProbability || value.den === 0n) return 0;
    return Math.max(0, Math.min(100, Number((value.num * 10000n) / value.den) / 100));
  }, [isProbability, value]);

  const identities = useMemo(() => {
    if (!nr) return [];
    const { n, r, kind } = nr;
    const rows: Array<{ label: string; latex: string; accent: 'indigo' | 'teal' | 'amber' }> = [];
    if (kind === 'single_comb') {
      rows.push({
        label: tr('對稱性質（選與不選等價）', 'Symmetry Identity'),
        latex: `{}^{${n}}C_{${r}} = {}^{${n}}C_{${n - r}} = ${formatBigInt(nCrBig(n, r))}`,
        accent: 'indigo',
      });
      if (n >= 1 && r >= 1 && r < n) {
        const left = nCrBig(n - 1, r - 1);
        const right = nCrBig(n - 1, r);
        rows.push({
          label: tr('帕斯卡恆等式（含或不含特定元素）', "Pascal's Identity"),
          latex: `{}^{${n}}C_{${r}} = {}^{${n - 1}}C_{${r - 1}} + {}^{${n - 1}}C_{${r}} = ${shortBig(left)} + ${shortBig(right)}`,
          accent: 'teal',
        });
      }
      rows.push({
        label: tr('排列組合換算關係', 'P–C Conversion'),
        latex: `{}^{${n}}P_{${r}} = {}^{${n}}C_{${r}} \\times ${r}!`,
        accent: 'amber',
      });
    } else {
      rows.push({
        label: tr('與組合之關係', 'Link to Combinations'),
        latex: `{}^{${n}}P_{${r}} = {}^{${n}}C_{${r}} \\times ${r}!`,
        accent: 'teal',
      });
      if (n - r >= 0) {
        rows.push({
          label: tr('階乘商式定義', 'Factorial Quotient'),
          latex: `{}^{${n}}P_{${r}} = \\frac{${n}!}{${n - r}!}`,
          accent: 'indigo',
        });
      }
    }
    return rows;
  }, [nr, lang]);

  return (
    <aside className="insight-card" aria-label={tr('精確性質與概率直覺', 'Exact Identities & Probability Scale')}>
      <div className="insight-head">
        <Sparkles size={13} />
        <span>{tr('HKDSE 關鍵性質與概率直覺', 'Key HKDSE Identities & Intuition')}</span>
      </div>

      {/* Probability Gauge */}
      {isProbability && !isInteger ? (
        <div className="insight-block">
          <div className="insight-block-head">
            <span>{tr('事件概率尺規', 'Probability Meter')}</span>
            <strong>{probPct.toFixed(2)}%</strong>
          </div>
          <div className="insight-gauge-track">
            <div className="insight-gauge-fill" style={{ width: `${Math.max(2, probPct)}%` }} />
          </div>
          <div className="insight-kv-row">
            <div>
              <small>{tr('反面概率 1 − P', 'Complement 1 − P')}</small>
              <strong>{rationalToCompactPlain({ num: value.den - value.num, den: value.den })}</strong>
            </div>
            <div>
              <small>{tr('勝算比 Odds', 'Odds Ratio')}</small>
              <strong>{shortBig(value.num)} : {shortBig(value.den - value.num)}</strong>
            </div>
          </div>
        </div>
      ) : singleOutcomeProb ? (
        <div className="insight-block">
          <div className="insight-block-head">
            <span>{tr('隨機抽中指定 1 組的概率', 'Chance of 1 Specific Outcome')}</span>
            <strong>1 / {shortBig(value.num)}</strong>
          </div>
          <div className="insight-kv-row">
            <div>
              <small>{tr('精確百分率', 'Percentage')}</small>
              <strong>{singleOutcomeProb.percent}</strong>
            </div>
            <div>
              <small>{tr('資訊尺度直覺', 'Coin-Flip Equivalent')}</small>
              <strong>
                {singleOutcomeProb.coinBits > 0
                  ? tr(`≈ 連擲 ${singleOutcomeProb.coinBits} 次硬幣全正面`, `≈ ${singleOutcomeProb.coinBits} heads in a row`)
                  : tr('必然唯一結果', 'Certain (1 outcome)')}
              </strong>
            </div>
          </div>
        </div>
      ) : null}

      {/* Exact Identities */}
      {identities.length > 0 && (
        <div className="insight-id-list">
          {identities.map((item, i) => (
            <div key={i} className={`insight-id-item insight-id-${item.accent}`}>
              <small>{item.label}</small>
              <div className="insight-id-math">
                <KatexRenderer latex={item.latex} />
              </div>
            </div>
          ))}
        </div>
      )}

      {/* General expression quick guide if no (n,r) */}
      {identities.length === 0 && (
        <div className="insight-id-list">
          <div className="insight-id-item insight-id-teal">
            <small>{tr('審題口訣：何時用 P 或 C？', 'Decision Rule: P vs C')}</small>
            <p className="insight-tip-p">
              {tr(
                '將已選對象互換位置：若屬於「新結果」→ 用排列 P 或空位乘法；若「無分別」→ 用組合 C 除以 r!。',
                'Swap two chosen items: creates a new outcome → Permutation P; identical outcome → Combination C (÷ r!).',
              )}
            </p>
          </div>
          <div className="insight-id-item insight-id-amber">
            <small>{tr('大數精確分數引擎', 'Exact BigInt Rational Engine')}</small>
            <p className="insight-tip-p">
              {tr(
                '所有中間分數均以最大公因數 GCD 約簡，避免浮點數誤差，支援最高 170!。',
                'Every intermediate step stays an exact GCD-reduced BigInt rational with zero floating-point drift up to 170!.',
              )}
            </p>
          </div>
        </div>
      )}
    </aside>
  );
}

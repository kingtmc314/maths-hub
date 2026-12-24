import { useState } from 'react';
import { Lock, RefreshCw, Shuffle } from 'lucide-react';
import {
  formatBigInt,
  rationalToCompactPlain,
  rationalToDecimal,
  rationalToPercent,
  type BayesExactResult,
  type BigRational,
  type ConditionalVennResult,
  type Lang,
  type ScenarioCaseRow,
} from '../lib/mathEngine';
import KatexRenderer from './KatexRenderer';

function ratioToPercentNum(r: BigRational): number {
  if (r.den === 0n) return 0;
  const scaled = Number((r.num * 10000n) / r.den);
  return Math.max(0, Math.min(100, scaled / 100));
}

function shortRatLabel(r: BigRational): string {
  const s = rationalToCompactPlain(r);
  if (s.length <= 12) return s;
  return rationalToDecimal(r, 4);
}

// ── 1. Slot Filling & Bundling Diagram (空位法 / 捆綁法) ──
export function SlotFillingDiagram({
  mode,
  n,
  r,
  countA = 0,
  countB = 0,
  emojiA = '🔵',
  emojiB = '🟢',
  labelA = 'A',
  labelB = 'B',
  lang,
}: {
  mode: 'perm' | 'bundle' | 'fixed_ends' | 'fixed_head' | 'fixed_tail';
  n: number;
  r: number;
  countA?: number;
  countB?: number;
  emojiA?: string;
  emojiB?: string;
  labelA?: string;
  labelB?: string;
  lang: Lang;
}) {
  const tr = (zh: string, en: string) => (lang === 'zh' ? zh : en);
  const [bundlePos, setBundlePos] = useState(0);
  const [innerFlip, setInnerFlip] = useState(false);

  // Bundling mode (捆綁法)
  if (mode === 'bundle') {
    const showA = Math.min(countA, 5);
    const showB = Math.min(countB, 6);
    const units = countB + 1;
    const shownUnits = showB + 1;
    const safePos = bundlePos % Math.max(1, shownUnits);
    const aItems = Array.from({ length: showA }, (_, i) => (innerFlip ? showA - i : i + 1));

    const slots: Array<{ type: 'bundle' } | { type: 'B'; idx: number }> = [];
    let bIdx = 1;
    for (let u = 0; u < shownUnits; u++) {
      if (u === safePos) {
        slots.push({ type: 'bundle' });
      } else {
        slots.push({ type: 'B', idx: bIdx++ });
      }
    }

    return (
      <div className="viz-card">
        <div className="viz-head">
          <div className="viz-title-group">
            <span className="viz-chip viz-chip-teal">{tr('捆綁法視圖', 'Bundling Visual')}</span>
            <span className="viz-legend">
              <i className="dot dot-teal" /> {tr(`外部單元 (${units}!)`, `Outer (${units}!)`)}
              <i className="dot dot-amber" /> {tr(`捆綁內部 (${countA}!)`, `Bundle (${countA}!)`)}
            </span>
          </div>
          <div className="viz-actions">
            <button
              type="button"
              className="viz-mini-btn"
              onClick={() => setBundlePos(p => (p + 1) % Math.max(1, shownUnits))}
            >
              <Shuffle size={12} /> {tr('移動捆綁位置', 'Move Bundle')}
            </button>
            {countA > 1 && (
              <button
                type="button"
                className="viz-mini-btn"
                onClick={() => setInnerFlip(f => !f)}
              >
                <RefreshCw size={12} /> {tr('內部交換', 'Swap Inside')}
              </button>
            )}
          </div>
        </div>

        <div className="slot-row">
          {slots.map((slot, idx) =>
            slot.type === 'bundle' ? (
              <div key="bundle" className="bundle-super-unit">
                <div className="bundle-super-tag">
                  🔗 {tr(`超級單元 · 內部 ${countA}!`, `Super-Unit · ${countA}!`)}
                </div>
                <div className="bundle-super-items">
                  {aItems.map(num => (
                    <span key={num} className="viz-token viz-token-amber">
                      <span>{emojiA}</span>
                      <small>{labelA.slice(0, 2)}{num}</small>
                    </span>
                  ))}
                  {countA > showA && <span className="viz-overflow">+{countA - showA}</span>}
                </div>
                <span className="slot-pos-tag">{tr(`單元 ${idx + 1}`, `Unit ${idx + 1}`)}</span>
              </div>
            ) : (
              <div key={`b-${slot.idx}`} className="slot-box slot-box-teal">
                <span className="viz-token viz-token-teal">
                  <span>{emojiB}</span>
                  <small>{labelB.slice(0, 2)}{slot.idx}</small>
                </span>
                <span className="slot-pos-tag">{tr(`單元 ${idx + 1}`, `Unit ${idx + 1}`)}</span>
              </div>
            ),
          )}
          {countB > showB && <span className="viz-overflow">+{countB - showB} {labelB}</span>}
        </div>

        <div className="viz-formula-strip">
          <span className="strip-pill strip-teal">
            {tr(`外排 ${units} 個單元`, `${units} outer units`)}: <KatexRenderer latex={`${units}!`} />
          </span>
          <span className="strip-op">×</span>
          <span className="strip-pill strip-amber">
            {tr(`捆綁內 ${countA} 個互排`, `${countA} inside bundle`)}: <KatexRenderer latex={`${countA}!`} />
          </span>
        </div>
      </div>
    );
  }

  // Fixed Ends / Fixed Head / Fixed Tail
  if (mode === 'fixed_ends' || mode === 'fixed_head' || mode === 'fixed_tail') {
    const total = countA + countB;
    const maxSlots = Math.min(total, 7);
    const truncated = total > maxSlots;

    const slotMeta = Array.from({ length: maxSlots }, (_, idx) => {
      const isFirst = idx === 0;
      const isLast = idx === maxSlots - 1;
      const locked =
        (mode === 'fixed_ends' && (isFirst || isLast)) ||
        (mode === 'fixed_head' && isFirst) ||
        (mode === 'fixed_tail' && isLast);
      const posLabel = truncated && isLast ? total : idx + 1;
      let choice = '';
      if (mode === 'fixed_ends') {
        if (isFirst) choice = String(countA);
        else if (isLast) choice = String(Math.max(0, countA - 1));
        else choice = String(Math.max(1, total - 1 - idx));
      } else if (mode === 'fixed_head') {
        choice = isFirst ? String(countA) : String(Math.max(1, total - idx));
      } else {
        choice = isLast ? String(countA) : String(Math.max(1, total - 1 - idx));
      }
      return { idx, locked, posLabel, choice, showEllipsisBefore: truncated && isLast };
    });

    return (
      <div className="viz-card">
        <div className="viz-head">
          <div className="viz-title-group">
            <span className="viz-chip viz-chip-rose">{tr('特殊位置優先（空位法）', 'Pinned Slots First')}</span>
            <span className="viz-legend">
              <i className="dot dot-rose" /> {tr(`鎖定位置（限 ${labelA}）`, `Locked (${labelA} only)`)}
              <i className="dot dot-teal" /> {tr('餘下自由排列', 'Remaining free')}
            </span>
          </div>
        </div>
        <div className="slot-row">
          {slotMeta.map(s => (
            <div key={s.idx} className="slot-with-sep">
              {s.showEllipsisBefore && <span className="slot-ellipsis">⋯</span>}
              <div className={`slot-box ${s.locked ? 'slot-box-rose' : 'slot-box-teal'}`}>
                <span className={`slot-choice-pill ${s.locked ? 'pill-rose' : 'pill-teal'}`}>
                  {s.choice} {tr('選', 'opt')}
                </span>
                <div className="slot-icon-mid">
                  {s.locked ? <><Lock size={13} /> {emojiA}</> : <span>{emojiA}/{emojiB}</span>}
                </div>
                <span className="slot-pos-tag">{tr(`第 ${s.posLabel} 位`, `Pos ${s.posLabel}`)}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // Standard Permutation / Factorial Slot Filling (空位法)
  const displaySlots = Math.min(r, 6);
  const truncated = r > displaySlots;
  const items = Array.from({ length: displaySlots }, (_, i) => {
    const isLastEllipsis = truncated && i === displaySlots - 1;
    const slotNum = isLastEllipsis ? r : i + 1;
    const choices = n - slotNum + 1;
    return { slotNum, choices, isLastEllipsis };
  });

  return (
    <div className="viz-card">
      <div className="viz-head">
        <div className="viz-title-group">
          <span className="viz-chip viz-chip-teal">{tr('空位法（次序重要）', 'Slot Filling (Order Matters)')}</span>
          <span className="viz-subtitle">
            {tr(`從 ${n} 個相異物件依次填入 ${r} 個位置`, `Fill ${r} distinct slots from ${n} objects`)}
          </span>
        </div>
      </div>

      {r === 0 ? (
        <div className="viz-empty-box">
          {tr('0 個空位：只有 1 種「甚麼都不排」的空排列。', '0 slots: exactly 1 empty arrangement.')}
        </div>
      ) : (
        <div className="slot-row">
          {items.map((item, idx) => (
            <div key={item.slotNum} className="slot-with-sep">
              {idx > 0 && <span className="slot-times">{item.isLastEllipsis ? '× ⋯ ×' : '×'}</span>}
              <div className="slot-box slot-box-teal">
                <span className="slot-choice-pill pill-teal">{item.choices}</span>
                <div className="slot-choice-sub">{tr('種選擇', 'choices')}</div>
                <span className="slot-pos-tag">{tr(`第 ${item.slotNum} 位`, `Slot ${item.slotNum}`)}</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ── 2. Insertion Gap Diagram (插空法) ──────────────────────
export function InsertionGapDiagram({
  countA,
  countB,
  emojiA = '👨‍🏫',
  emojiB = '🧑‍🎓',
  labelA = 'A',
  labelB = 'B',
  lang,
}: {
  countA: number;
  countB: number;
  emojiA?: string;
  emojiB?: string;
  labelA?: string;
  labelB?: string;
  lang: Lang;
}) {
  const tr = (zh: string, en: string) => (lang === 'zh' ? zh : en);
  const [stage, setStage] = useState<'all' | 'sep' | 'gaps'>('all');
  const [seed, setSeed] = useState(0);

  const showB = Math.min(countB, 6);
  const totalGaps = countB + 1;
  const shownGaps = showB + 1;
  const showA = Math.min(countA, shownGaps);

  // Pick `showA` distinct gap indices deterministically from `seed`
  const chosenGaps: number[] = [];
  if (showA > 0) {
    const indices = Array.from({ length: shownGaps }, (_, i) => i);
    // Rotate & spread cleanly based on seed
    const offset = seed % shownGaps;
    const rotated = [...indices.slice(offset), ...indices.slice(0, offset)];
    // Spread nicely if seed === 0
    if (seed === 0 && showA <= shownGaps) {
      for (let i = 0; i < showA; i++) {
        const idx = Math.floor((i * shownGaps) / showA);
        if (!chosenGaps.includes(idx)) chosenGaps.push(idx);
      }
      for (let i = 0; i < shownGaps && chosenGaps.length < showA; i++) {
        if (!chosenGaps.includes(i)) chosenGaps.push(i);
      }
    } else {
      chosenGaps.push(...rotated.slice(0, showA));
    }
  }

  return (
    <div className="viz-card">
      <div className="viz-head">
        <div className="viz-title-group">
          <span className="viz-chip viz-chip-amber">{tr('插空法互動圖解', 'Insertion Method Visual')}</span>
          <span className="viz-legend">
            <i className="dot dot-teal" /> {tr(`分隔 ${labelB} (${countB}!)`, `Separators ${labelB} (${countB}!)`)}
            <i className="dot dot-amber" /> {tr(`${totalGaps} 個空位選 ${countA} 個`, `Pick ${countA} of ${totalGaps} gaps`)}
          </span>
        </div>
        <div className="viz-actions">
          <button
            type="button"
            className={`viz-mini-btn ${stage === 'sep' ? 'active' : ''}`}
            onClick={() => setStage('sep')}
          >
            {tr('1. 先排分隔', '1. Separators')}
          </button>
          <button
            type="button"
            className={`viz-mini-btn ${stage === 'gaps' ? 'active' : ''}`}
            onClick={() => setStage('gaps')}
          >
            {tr('2. 標出空位', '2. Mark Gaps')}
          </button>
          <button
            type="button"
            className={`viz-mini-btn ${stage === 'all' ? 'active' : ''}`}
            onClick={() => setStage('all')}
          >
            {tr('3. 插入完成', '3. Insert')}
          </button>
          {stage === 'all' && countA > 0 && countA < totalGaps && (
            <button
              type="button"
              className="viz-mini-btn"
              onClick={() => setSeed(s => s + 1)}
            >
              <Shuffle size={12} /> {tr('換空位', 'Shuffle')}
            </button>
          )}
        </div>
      </div>

      <div className="gap-track">
        {Array.from({ length: shownGaps }, (_, gIdx) => {
          const aPos = chosenGaps.indexOf(gIdx);
          const isChosen = stage === 'all' && aPos >= 0;
          const showGapBox = stage !== 'sep';
          return (
            <div key={gIdx} className="gap-pair">
              {showGapBox && (
                <div className={`gap-slot ${isChosen ? 'gap-slot-filled' : 'gap-slot-open'}`}>
                  <span className="gap-index">{tr(`空${gIdx + 1}`, `G${gIdx + 1}`)}</span>
                  {isChosen ? (
                    <div className="gap-inserted-item">
                      <span className="gap-arrow">↑</span>
                      <span>{emojiA}</span>
                      <small>{labelA.slice(0, 2)}{aPos + 1}</small>
                    </div>
                  ) : (
                    <span className="gap-underscore">_</span>
                  )}
                </div>
              )}
              {gIdx < showB && (
                <div className="gap-sep-card">
                  <span>{emojiB}</span>
                  <small>{labelB.slice(0, 2)}{gIdx + 1}</small>
                </div>
              )}
            </div>
          );
        })}
        {countB > showB && <span className="viz-overflow">⋯ ({totalGaps} {tr('空位', 'gaps')})</span>}
      </div>

      <div className="viz-formula-strip">
        <span className="strip-pill strip-teal">
          {tr(`先排 ${countB} 個${labelB}`, `${countB} ${labelB}`)}: <KatexRenderer latex={`${countB}!`} />
        </span>
        <span className="strip-op">×</span>
        <span className="strip-pill strip-amber">
          {tr(`${totalGaps} 空位有序插 ${countA} 個`, `Insert ${countA} in ${totalGaps} gaps`)}:{' '}
          <KatexRenderer latex={`{}^{${totalGaps}}P_{${countA}}`} />
        </span>
      </div>
    </div>
  );
}

// ── 3. Combination / Disjoint Cases Diagram ────────────────
export function CombinationGridDiagram({
  n,
  r,
  assignRoles = false,
  cases,
  disjointTerms,
  labelA = 'A',
  labelB = 'B',
  emojiA = '🔵',
  emojiB = '🟢',
  lang,
}: {
  n?: number;
  r?: number;
  assignRoles?: boolean;
  cases?: ScenarioCaseRow[];
  disjointTerms?: { latex: string; value: BigRational }[];
  labelA?: string;
  labelB?: string;
  emojiA?: string;
  emojiB?: string;
  lang: Lang;
}) {
  const tr = (zh: string, en: string) => (lang === 'zh' ? zh : en);
  const [swapped, setSwapped] = useState(false);

  // Disjoint Sum from Calculator Expression (e.g. C(6,2)*C(4,1) + C(6,3))
  if (disjointTerms && disjointTerms.length > 1) {
    return (
      <div className="viz-card">
        <div className="viz-head">
          <div className="viz-title-group">
            <span className="viz-chip viz-chip-indigo">{tr('加法原理（互斥分類相加）', 'Addition Principle (Disjoint Cases)')}</span>
            <span className="viz-subtitle">{tr('各情況互不重疊 → 把方法數相加', 'Mutually exclusive cases → add counts')}</span>
          </div>
        </div>
        <div className="case-strip-row">
          {disjointTerms.map((term, idx) => (
            <div key={idx} className="case-strip-group">
              {idx > 0 && <span className="case-plus-op">+</span>}
              <div className={`case-pill-card ${idx % 2 === 0 ? 'case-teal' : 'case-amber'}`}>
                <span className="case-badge">{tr(`情況 ${idx + 1}`, `Case ${idx + 1}`)}</span>
                <div className="case-math"><KatexRenderer latex={term.latex} /></div>
                <div className="case-val">= {rationalToCompactPlain(term.value)}</div>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // Scenario Multi-Case Combination (e.g., Exactly k / At Most k)
  if (cases && cases.length > 0) {
    return (
      <div className="viz-card">
        <div className="viz-head">
          <div className="viz-title-group">
            <span className="viz-chip viz-chip-indigo">
              {cases.length > 1
                ? tr('分類討論（互斥情況相加）', 'Disjoint Case Breakdown')
                : tr('分組組合（乘法原理）', 'Group Selection (Multiply)')}
            </span>
          </div>
          {assignRoles && r !== undefined && (
            <span className="viz-chip viz-chip-amber">
              {tr(`再乘 ${r}! 分配職位`, `Then × ${r}! assign roles`)}
            </span>
          )}
        </div>
        <div className="case-strip-row">
          {cases.map((c, idx) => (
            <div key={idx} className="case-strip-group">
              {idx > 0 && <span className="case-plus-op">+</span>}
              <div className={`case-pill-card ${idx % 2 === 0 ? 'case-teal' : 'case-amber'}`}>
                <span className="case-badge">
                  {emojiA}×{c.aChosen} &nbsp; {emojiB}×{c.bChosen}
                </span>
                <div className="case-math"><KatexRenderer latex={c.latex} /></div>
                <div className="case-val">= {formatBigInt(c.ways)}</div>
              </div>
            </div>
          ))}
        </div>
        <div className="viz-caption">
          {tr(
            `同一情況內「${labelA}選法 × ${labelB}選法」；不同人數分配互不重疊，直接相加。`,
            `Multiply ${labelA} × ${labelB} within each case; add across disjoint cases.`,
          )}
        </div>
      </div>
    );
  }

  // Single Combination C(n, r)
  const safeN = n ?? 0;
  const safeR = r ?? 0;
  const showPool = Math.min(safeN, 12);
  const shownR = Math.min(safeR, showPool);
  const sampleItems = Array.from({ length: Math.min(safeR, 4) }, (_, i) => String.fromCharCode(65 + i));
  const displayedSet = swapped && sampleItems.length >= 2
    ? [sampleItems[1], sampleItems[0], ...sampleItems.slice(2)]
    : sampleItems;

  return (
    <div className="viz-card">
      <div className="viz-head">
        <div className="viz-title-group">
          <span className="viz-chip viz-chip-indigo">{tr('組合視圖（不計次序）', 'Combination Visual (Order Ignored)')}</span>
          <span className="viz-subtitle">
            {tr(`從 ${safeN} 個物件中選 ${safeR} 個成一組`, `Choose ${safeR} of ${safeN} as an unordered set`)}
          </span>
        </div>
        {sampleItems.length >= 2 && (
          <button type="button" className="viz-mini-btn" onClick={() => setSwapped(s => !s)}>
            <RefreshCw size={12} /> {tr('交換次序測試', 'Test Swap')}
          </button>
        )}
      </div>

      <div className="comb-split">
        <div className="comb-pool">
          <div className="comb-sub-label">{tr(`總池 n = ${safeN}`, `Pool n = ${safeN}`)}</div>
          <div className="comb-dots">
            {Array.from({ length: showPool }, (_, idx) => (
              <span
                key={idx}
                className={`comb-dot ${idx < shownR ? 'comb-dot-picked' : ''}`}
              >
                {idx + 1}
              </span>
            ))}
            {safeN > showPool && <span className="viz-overflow">⋯ {safeN}</span>}
          </div>
        </div>
        <div className="comb-arrow">→</div>
        <div className="comb-set-box">
          <div className="comb-sub-label">{tr(`無序小組 r = ${safeR}`, `Unordered Set r = ${safeR}`)}</div>
          <div className="comb-brace-row">
            <span className="comb-brace">{'{'}</span>
            {displayedSet.length > 0 ? (
              displayedSet.map(ch => (
                <span key={ch} className="comb-member-chip">{ch}</span>
              ))
            ) : (
              <span className="comb-member-chip">∅</span>
            )}
            {safeR > 4 && <span className="viz-overflow">+{safeR - 4}</span>}
            <span className="comb-brace">{'}'}</span>
          </div>
          <div className="comb-swap-note">
            {swapped
              ? tr(`交換成員後仍是同一組！所以要 ÷ ${safeR}!`, `Still the EXACT same set after swapping! Hence ÷ ${safeR}!`)
              : tr(`每組有 ${safeR}! 種寫法，組合只算 1 次`, `Each set has ${safeR}! orderings, counted once`)}
          </div>
        </div>
      </div>
    </div>
  );
}

// ── 4. Complement Bar Diagram (餘事法 1 - P(A')) ───────────
export function ComplementBarDiagram({
  goodPct,
  badPct,
  totalText,
  badText,
  goodText,
  title,
  lang,
}: {
  goodPct: number;
  badPct: number;
  totalText: string;
  badText: string;
  goodText: string;
  title?: string;
  lang: Lang;
}) {
  const tr = (zh: string, en: string) => (lang === 'zh' ? zh : en);
  const clampedGood = Math.max(0, Math.min(100, goodPct));
  const clampedBad = Math.max(0, Math.min(100, badPct));

  return (
    <div className="viz-card">
      <div className="viz-head">
        <div className="viz-title-group">
          <span className="viz-chip viz-chip-teal">{title || tr('餘事法圖解（總數 − 反面）', 'Complement Visual (Total − Bad)')}</span>
        </div>
        <span className="viz-legend">
          <i className="dot dot-teal" /> {tr('目標事件', 'Target')} ({clampedGood.toFixed(1)}%)
          <i className="dot dot-rose" /> {tr('扣除反面', 'Excluded')} ({clampedBad.toFixed(1)}%)
        </span>
      </div>

      <div className="comp-bar-wrap">
        <div className="comp-bar-track">
          {clampedGood > 0 && (
            <div className="comp-seg comp-seg-good" style={{ width: `${Math.max(clampedGood, 4)}%` }}>
              {clampedGood >= 18 && <span>{goodText}</span>}
            </div>
          )}
          {clampedBad > 0 && (
            <div className="comp-seg comp-seg-bad" style={{ width: `${Math.max(clampedBad, 4)}%` }}>
              {clampedBad >= 18 && <span className="line-through">{badText}</span>}
            </div>
          )}
        </div>
        <div className="comp-equation-pills">
          <div className="comp-pill comp-pill-navy">
            <small>{tr('全體總數', 'Total Ω')}</small>
            <strong>{totalText}</strong>
          </div>
          <span className="comp-op">−</span>
          <div className="comp-pill comp-pill-rose">
            <small>{tr('反面（扣除）', 'Complement')}</small>
            <strong className="line-through">{badText}</strong>
          </div>
          <span className="comp-op">=</span>
          <div className="comp-pill comp-pill-teal">
            <small>{tr('符合條件', 'Target Answer')}</small>
            <strong>{goodText}</strong>
          </div>
        </div>
      </div>
    </div>
  );
}

// ── 5. Circular Table SVG (圓形排列) ───────────────────────
export function CircularDiagramSVG({
  countA,
  countB,
  emojiA,
  emojiB,
  lang,
}: {
  countA: number;
  countB: number;
  emojiA: string;
  emojiB: string;
  lang: Lang;
}) {
  const tr = (zh: string, en: string) => (lang === 'zh' ? zh : en);
  const total = Math.max(1, countA + countB);
  const shown = Math.min(total, 10);
  const seats = Array.from({ length: shown }, (_, i) => {
    const angle = (2 * Math.PI * i) / shown - Math.PI / 2;
    const cx = 190 + 74 * Math.cos(angle);
    const cy = 104 + 74 * Math.sin(angle);
    const isA = i < countA;
    return { i, cx, cy, isAnchor: i === 0, emoji: isA ? emojiA : emojiB };
  });

  return (
    <div className="viz-card">
      <div className="viz-head">
        <div className="viz-title-group">
          <span className="viz-chip viz-chip-amber">{tr('圓形排列（固定基準消除旋轉）', 'Circular Table (Fix 1 Anchor)')}</span>
        </div>
      </div>
      <svg viewBox="0 0 380 208" className="viz-svg-compact" role="img" aria-label={tr('圓形排列圖', 'Circular arrangement diagram')}>
        <circle cx={190} cy={104} r={52} fill="#F4EFE4" stroke="#D4C9B0" strokeWidth={1.8} />
        <circle cx={190} cy={104} r={74} fill="none" stroke="#CBD5E1" strokeDasharray="4 4" strokeWidth={1.4} />
        <text x={190} y={99} textAnchor="middle" fontSize={11.5} fontWeight={700} fill="#1E293B">
          {tr(`固定 1 位`, 'Fix 1 Anchor')}
        </text>
        <text x={190} y={116} textAnchor="middle" fontSize={11} fill="#0F766E" fontWeight={700}>
          ({total} − 1)! = {total - 1}!
        </text>
        {seats.map(s => (
          <g key={s.i}>
            <circle
              cx={s.cx}
              cy={s.cy}
              r={16}
              fill={s.isAnchor ? '#FEF3C7' : '#FFFFFF'}
              stroke={s.isAnchor ? '#B45309' : '#0F766E'}
              strokeWidth={s.isAnchor ? 2.2 : 1.5}
            />
            <text x={s.cx} y={s.cy + 5} textAnchor="middle" fontSize={14}>
              {s.emoji}
            </text>
            {s.isAnchor && (
              <g>
                <rect x={s.cx + 20} y={s.cy - 11} width={66} height={20} rx={10} fill="#FEF3C7" stroke="#D97706" strokeWidth={1} />
                <text x={s.cx + 53} y={s.cy + 2.5} textAnchor="middle" fontSize={9.5} fontWeight={700} fill="#92400E">
                  📌 {tr('基準', 'Anchor')}
                </text>
              </g>
            )}
          </g>
        ))}
      </svg>
    </div>
  );
}

// ── 6. Bayes Tree SVG (Zero foreignObject, Zero Clipping!) ─
function SvgPill({
  cx,
  cy,
  text,
  fill,
  stroke,
  textColor,
  fontSize = 11,
  minWidth = 56,
}: {
  cx: number;
  cy: number;
  text: string;
  fill: string;
  stroke: string;
  textColor: string;
  fontSize?: number;
  minWidth?: number;
}) {
  const estWidth = Math.max(minWidth, text.length * (fontSize * 0.62) + 16);
  const h = fontSize + 10;
  return (
    <g>
      <rect
        x={cx - estWidth / 2}
        y={cy - h / 2}
        width={estWidth}
        height={h}
        rx={h / 2}
        fill={fill}
        stroke={stroke}
        strokeWidth={1.2}
      />
      <text
        x={cx}
        y={cy + fontSize * 0.34}
        textAnchor="middle"
        fontSize={fontSize}
        fontWeight={700}
        fontFamily="JetBrains Mono, ui-monospace, monospace"
        fill={textColor}
      >
        {text}
      </text>
    </g>
  );
}

export function BayesTreeSVG({
  result,
  labelA = 'A',
  labelAc = "A'",
  labelB = 'B',
  labelBc = "B'",
  lang,
}: {
  result: BayesExactResult;
  labelA?: string;
  labelAc?: string;
  labelB?: string;
  labelBc?: string;
  lang: Lang;
}) {
  const tr = (zh: string, en: string) => (lang === 'zh' ? zh : en);
  const W = 680;
  const H = 278;

  const root = { x: 42, y: 139 };
  const midA = { x: 215, y: 74 };
  const midAc = { x: 215, y: 204 };

  const leaves = [
    { x: 410, y: 36, parent: midA, label: labelB, cond: result.pBgivenA, joint: result.pAandB, kind: 'target' as const },
    { x: 410, y: 112, parent: midA, label: labelBc, cond: result.pBcGivenA, joint: result.pAandBc, kind: 'muted' as const },
    { x: 410, y: 166, parent: midAc, label: labelB, cond: result.pBgivenAc, joint: result.pAcAndB, kind: 'competing' as const },
    { x: 410, y: 242, parent: midAc, label: labelBc, cond: result.pBcGivenAc, joint: result.pAcAndBc, kind: 'muted' as const },
  ];

  const targetSharePct = ratioToPercentNum(result.pAgivenB);
  const competingSharePct = ratioToPercentNum(result.pAcGivenB);

  // Natural frequency out of 10,000
  const pop = 10000n;
  const nfTruePos = Number((result.pAandB.num * pop * 10n + result.pAandB.den / 2n) / result.pAandB.den) / 10;
  const nfFalsePos = Number((result.pAcAndB.num * pop * 10n + result.pAcAndB.den / 2n) / result.pAcAndB.den) / 10;
  const nfTotalPos = Math.round((nfTruePos + nfFalsePos) * 10) / 10;

  return (
    <div className="viz-card">
      <div className="viz-head">
        <div className="viz-title-group">
          <span className="viz-chip viz-chip-teal">{tr('貝葉斯概率樹狀圖', "Bayes' Probability Tree")}</span>
          <span className="viz-legend">
            <i className="dot dot-teal" /> {tr('目標路徑 A ∩ B', 'Target A ∩ B')}
            <i className="dot dot-amber" /> {tr("另一路徑 A' ∩ B", "Competing A' ∩ B")}
          </span>
        </div>
      </div>

      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="bayes-svg"
        role="img"
        aria-label={tr('貝葉斯概率樹狀圖', "Bayes' theorem probability tree")}
      >
        <rect x={1} y={1} width={W - 2} height={H - 2} rx={12} fill="#FAF8F3" stroke="#E5DFD3" strokeWidth={1} />

        {/* Stage headers */}
        <text x={root.x} y={20} textAnchor="middle" fontSize={10} fontWeight={700} fill="#64748B">
          {tr('起點', 'Start')}
        </text>
        <text x={midA.x} y={20} textAnchor="middle" fontSize={10} fontWeight={700} fill="#64748B">
          {tr('階段 1：先驗', 'Stage 1: Prior')}
        </text>
        <text x={410} y={20} textAnchor="middle" fontSize={10} fontWeight={700} fill="#64748B">
          {tr('階段 2：條件', 'Stage 2: Given')}
        </text>
        <text x={562} y={20} textAnchor="middle" fontSize={10} fontWeight={700} fill="#64748B">
          {tr('聯合概率（路徑積）', 'Joint Probability')}
        </text>

        {/* Level 1 edges */}
        <line x1={root.x + 14} y1={root.y} x2={midA.x - 16} y2={midA.y} stroke="#0F766E" strokeWidth={2.4} />
        <line x1={root.x + 14} y1={root.y} x2={midAc.x - 16} y2={midAc.y} stroke="#B45309" strokeWidth={2.4} />

        {/* Level 1 probability pills */}
        <SvgPill
          cx={(root.x + midA.x) / 2}
          cy={(root.y + midA.y) / 2 - 2}
          text={shortRatLabel(result.pA)}
          fill="#E6F4F1"
          stroke="#0F766E"
          textColor="#0F766E"
        />
        <SvgPill
          cx={(root.x + midAc.x) / 2}
          cy={(root.y + midAc.y) / 2 + 2}
          text={shortRatLabel(result.pAc)}
          fill="#FEF3C7"
          stroke="#B45309"
          textColor="#92400E"
        />

        {/* Level 2 edges, labels, leaf nodes & joint outcome badges */}
        {leaves.map((lf, idx) => {
          const stroke = lf.kind === 'target' ? '#0F766E' : lf.kind === 'competing' ? '#B45309' : '#CBD5E1';
          const sw = lf.kind === 'muted' ? 1.5 : 2.6;
          const pillFill = lf.kind === 'target' ? '#E6F4F1' : lf.kind === 'competing' ? '#FEF3C7' : '#F1F5F9';
          const pillText = lf.kind === 'target' ? '#0F766E' : lf.kind === 'competing' ? '#92400E' : '#64748B';
          const jointPrefix = idx === 0 ? 'A∩B' : idx === 1 ? "A∩B'" : idx === 2 ? "A'∩B" : "A'∩B'";
          const jointVal = shortRatLabel(lf.joint);
          return (
            <g key={idx}>
              <line
                x1={lf.parent.x + 16}
                y1={lf.parent.y}
                x2={lf.x - 15}
                y2={lf.y}
                stroke={stroke}
                strokeWidth={sw}
              />
              <SvgPill
                cx={(lf.parent.x + lf.x) / 2}
                cy={(lf.parent.y + lf.y) / 2}
                text={shortRatLabel(lf.cond)}
                fill={pillFill}
                stroke={stroke}
                textColor={pillText}
                fontSize={10.5}
                minWidth={50}
              />
              <circle
                cx={lf.x}
                cy={lf.y}
                r={14}
                fill={lf.kind === 'target' ? '#0F766E' : lf.kind === 'competing' ? '#D97706' : '#E2E8F0'}
              />
              <text
                x={lf.x}
                y={lf.y + 4}
                textAnchor="middle"
                fontSize={11}
                fontWeight={700}
                fill={lf.kind === 'muted' ? '#475569' : '#FFFFFF'}
              >
                {lf.label.length > 3 ? (idx % 2 === 0 ? 'B' : "B'") : lf.label}
              </text>

              {/* Connector dashed line to joint pill */}
              <line
                x1={lf.x + 16}
                y1={lf.y}
                x2={456}
                y2={lf.y}
                stroke={stroke}
                strokeDasharray="3 3"
                strokeWidth={1.2}
              />
              {/* Joint outcome pill */}
              <rect
                x={458}
                y={lf.y - 14}
                width={206}
                height={28}
                rx={8}
                fill={lf.kind === 'target' ? '#E6F4F1' : lf.kind === 'competing' ? '#FEF3C7' : '#FFFFFF'}
                stroke={stroke}
                strokeWidth={lf.kind === 'muted' ? 1 : 1.6}
              />
              <text
                x={470}
                y={lf.y + 4}
                fontSize={10.5}
                fontWeight={700}
                fill={pillText}
              >
                P({jointPrefix}) =
              </text>
              <text
                x={654}
                y={lf.y + 4}
                textAnchor="end"
                fontSize={11}
                fontWeight={700}
                fontFamily="JetBrains Mono, ui-monospace, monospace"
                fill={pillText}
              >
                {jointVal}
              </text>
            </g>
          );
        })}

        {/* Root & Level 1 circles drawn on top */}
        <circle cx={root.x} cy={root.y} r={14} fill="#1A2540" />
        <text x={root.x} y={root.y + 4.5} textAnchor="middle" fontSize={12} fontWeight={700} fill="#F5E6B8">
          Ω
        </text>

        <circle cx={midA.x} cy={midA.y} r={16} fill="#1A2540" stroke="#0F766E" strokeWidth={2} />
        <text x={midA.x} y={midA.y + 4} textAnchor="middle" fontSize={11.5} fontWeight={700} fill="#FFFFFF">
          {labelA.length > 3 ? 'A' : labelA}
        </text>

        <circle cx={midAc.x} cy={midAc.y} r={16} fill="#475569" stroke="#B45309" strokeWidth={2} />
        <text x={midAc.x} y={midAc.y + 4} textAnchor="middle" fontSize={11.5} fontWeight={700} fill="#FFFFFF">
          {labelAc.length > 3 ? "A'" : labelAc}
        </text>
      </svg>

      {/* Posterior proportion bar & 10,000-person natural frequency */}
      <div className="bayes-posterior-bar">
        <div className="bayes-post-head">
          <span>
            {tr('已知 B 發生後，兩條路徑的佔比：', 'Given B occurred — share of each path:')}
          </span>
          <strong>
            P(A | B) = {rationalToPercent(result.pAgivenB, 2)}
          </strong>
        </div>
        <div className="comp-bar-track">
          {targetSharePct > 0 && (
            <div className="comp-seg comp-seg-good" style={{ width: `${Math.max(targetSharePct, 3)}%` }}>
              {targetSharePct >= 16 && <span>A∩B ({targetSharePct.toFixed(1)}%)</span>}
            </div>
          )}
          {competingSharePct > 0 && (
            <div className="comp-seg comp-seg-amber" style={{ width: `${Math.max(competingSharePct, 3)}%` }}>
              {competingSharePct >= 16 && <span>A&apos;∩B ({competingSharePct.toFixed(1)}%)</span>}
            </div>
          )}
        </div>
        <div className="bayes-nf-note">
          {tr(
            `👥 10,000 人直覺對照：約 ${nfTotalPos} 人觸發 B（其中 ${nfTruePos} 人屬 A，${nfFalsePos} 人屬 A'）→ ${nfTruePos} ÷ ${nfTotalPos} ≈ ${rationalToPercent(result.pAgivenB, 2)}`,
            `👥 Out of 10,000 cases: ~${nfTotalPos} trigger B (${nfTruePos} from A vs ${nfFalsePos} from A') → ${nfTruePos} ÷ ${nfTotalPos} ≈ ${rationalToPercent(result.pAgivenB, 2)}`,
          )}
        </div>
      </div>
    </div>
  );
}

// ── 7. Interactive Venn Diagram SVG (Zero foreignObject!) ──
export function VennDiagramSVG({
  result,
  lang,
}: {
  result: ConditionalVennResult;
  lang: Lang;
}) {
  const tr = (zh: string, en: string) => (lang === 'zh' ? zh : en);
  const [focus, setFocus] = useState<'all' | 'AgivenB' | 'BgivenA' | 'union'>('AgivenB');
  const disjoint = result.isMutuallyExclusive;

  const cxA = disjoint ? 168 : 206;
  const cxB = disjoint ? 372 : 334;
  const cy = 122;
  const r = disjoint ? 74 : 84;

  return (
    <div className="viz-card">
      <div className="viz-head">
        <div className="viz-title-group">
          <span className="viz-chip viz-chip-indigo">{tr('溫氏圖（樣本空間分割）', 'Venn Diagram')}</span>
          {result.isIndependent && (
            <span className="viz-chip viz-chip-teal">{tr('✓ 獨立事件', '✓ Independent')}</span>
          )}
          {result.isMutuallyExclusive && (
            <span className="viz-chip viz-chip-amber">{tr('✓ 互斥事件', '✓ Mutually Exclusive')}</span>
          )}
        </div>
        <div className="viz-actions">
          {(['AgivenB', 'BgivenA', 'union', 'all'] as const).map(f => (
            <button
              key={f}
              type="button"
              className={`viz-mini-btn ${focus === f ? 'active' : ''}`}
              onClick={() => setFocus(f)}
            >
              {f === 'AgivenB'
                ? 'P(A|B)'
                : f === 'BgivenA'
                  ? 'P(B|A)'
                  : f === 'union'
                    ? 'P(A∪B)'
                    : tr('全部', 'All')}
            </button>
          ))}
        </div>
      </div>

      <svg
        viewBox="0 0 540 242"
        className="bayes-svg"
        role="img"
        aria-label={tr('事件 A 與 B 的溫氏圖', 'Venn diagram of events A and B')}
      >
        <defs>
          <clipPath id="clip-circle-a">
            <circle cx={cxA} cy={cy} r={r} />
          </clipPath>
        </defs>

        {/* Sample Space Box */}
        <rect x={14} y={10} width={512} height={222} rx={14} fill="#FAF8F3" stroke="#D5CEBE" strokeWidth={1.5} />
        <text x={30} y={32} fontSize={12} fontWeight={800} fill="#1A2540">Ω (P = 1)</text>

        {/* Circle A */}
        <circle
          cx={cxA}
          cy={cy}
          r={r}
          fill={focus === 'AgivenB' ? 'rgba(99, 102, 241, 0.06)' : 'rgba(67, 56, 202, 0.14)'}
          stroke={focus === 'BgivenA' || focus === 'union' || focus === 'all' ? '#4338CA' : '#A5B4FC'}
          strokeWidth={focus === 'BgivenA' ? 2.8 : 2}
        />

        {/* Circle B */}
        <circle
          cx={cxB}
          cy={cy}
          r={r}
          fill={focus === 'BgivenA' ? 'rgba(15, 118, 110, 0.06)' : 'rgba(15, 118, 110, 0.16)'}
          stroke={focus === 'AgivenB' || focus === 'union' || focus === 'all' ? '#0F766E' : '#99F6E4'}
          strokeWidth={focus === 'AgivenB' ? 2.8 : 2}
        />

        {/* Intersection highlight via clipPath */}
        {!disjoint && (
          <circle
            cx={cxB}
            cy={cy}
            r={r}
            clipPath="url(#clip-circle-a)"
            fill={focus === 'AgivenB' || focus === 'BgivenA' ? 'rgba(180, 83, 9, 0.34)' : 'rgba(180, 83, 9, 0.18)'}
          />
        )}

        {/* Set Labels */}
        <text x={cxA - r + 16} y={cy - r + 18} fontSize={14} fontWeight={800} fill="#3730A3">A</text>
        <text x={cxB + r - 16} y={cy - r + 18} textAnchor="end" fontSize={14} fontWeight={800} fill="#0F766E">B</text>

        {/* Region probability pills */}
        <text x={disjoint ? cxA : cxA - 36} y={cy - 10} textAnchor="middle" fontSize={10} fontWeight={600} fill="#4338CA">
          A \ B
        </text>
        <SvgPill
          cx={disjoint ? cxA : cxA - 36}
          cy={cy + 10}
          text={shortRatLabel(result.pAOnly)}
          fill="#FFFFFF"
          stroke="#4338CA"
          textColor="#3730A3"
          fontSize={11}
        />

        {!disjoint ? (
          <>
            <text x={270} y={cy - 10} textAnchor="middle" fontSize={10} fontWeight={700} fill="#92400E">
              A ∩ B
            </text>
            <SvgPill
              cx={270}
              cy={cy + 10}
              text={shortRatLabel(result.pAandB)}
              fill="#FEF3C7"
              stroke="#B45309"
              textColor="#92400E"
              fontSize={11}
            />
          </>
        ) : (
          <SvgPill
            cx={270}
            cy={cy}
            text="A ∩ B = ∅"
            fill="#FEF3C7"
            stroke="#D97706"
            textColor="#92400E"
            fontSize={10.5}
          />
        )}

        <text x={disjoint ? cxB : cxB + 36} y={cy - 10} textAnchor="middle" fontSize={10} fontWeight={600} fill="#0F766E">
          B \ A
        </text>
        <SvgPill
          cx={disjoint ? cxB : cxB + 36}
          cy={cy + 10}
          text={shortRatLabel(result.pBOnly)}
          fill="#FFFFFF"
          stroke="#0F766E"
          textColor="#0F766E"
          fontSize={11}
        />

        {/* Outside (Neither) pill */}
        <text x={450} y={200} textAnchor="middle" fontSize={9.5} fontWeight={600} fill="#64748B">
          (A ∪ B)&apos;
        </text>
        <SvgPill
          cx={450}
          cy={216}
          text={shortRatLabel(result.pNeither)}
          fill="#FFFFFF"
          stroke="#94A3B8"
          textColor="#475569"
          fontSize={10.5}
          minWidth={52}
        />
      </svg>
    </div>
  );
}

import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Copy, Delete, Sparkles } from 'lucide-react';
import { useLang } from '../contexts/LangContext';
import KatexRenderer from '../components/KatexRenderer';
import { IntuitionTip, StepDerivationList } from '../components/StudioParts';
import {
  CombinationGridDiagram,
  ComplementBarDiagram,
} from '../components/VisualDiagrams';
import {
  CombinatoricsExplorer,
  CombinatoricsInsightsCard,
} from '../components/CombinatoricsExplorer';
import {
  MAX_FACTORIAL_N,
  clampR,
  evaluateExpression,
  rationalToCompactPlain,
  rationalToDecimal,
  type BigRational,
} from '../lib/mathEngine';

interface CalcPreset {
  id: string;
  tagZh: string;
  tagEn: string;
  titleZh: string;
  titleEn: string;
  expr: string;
}

const CALC_PRESETS: CalcPreset[] = [
  {
    id: 'poker',
    tagZh: '組合',
    tagEn: 'Comb',
    titleZh: '撲克 5 張牌',
    titleEn: '5-Card Poker Hand',
    expr: 'C(52,5)',
  },
  {
    id: 'marksix',
    tagZh: '組合',
    tagEn: 'Comb',
    titleZh: '六合彩 49 選 6',
    titleEn: 'Mark Six (49 choose 6)',
    expr: 'C(49,6)',
  },
  {
    id: 'disjoint',
    tagZh: '加法原理',
    tagEn: 'Disjoint Sum',
    titleZh: '互斥分類相加',
    titleEn: 'Disjoint Committee Sum',
    expr: 'C(6,2)*C(4,1) + C(6,3)',
  },
  {
    id: 'complement',
    tagZh: '餘事法',
    tagEn: 'Complement',
    titleZh: '至少中 1 個號碼',
    titleEn: 'At Least 1 Match',
    expr: '1 - C(48,6)/C(49,6)',
  },
  {
    id: 'adjacent_prob',
    tagZh: '捆綁概率',
    tagEn: 'Bundle Prob',
    titleZh: '兩人不相鄰概率',
    titleEn: 'Non-Adjacent Prob',
    expr: '(P(5,5) - 2*P(4,4)) / P(5,5)',
  },
  {
    id: 'bigint',
    tagZh: '精確大數',
    tagEn: 'Exact BigInt',
    titleZh: '大數精確 C(100,50)',
    titleEn: 'Exact BigInt C(100,50)',
    expr: 'C(100,50)',
  },
];

const KEYPAD_KEYS = [
  { label: 'C(n,r)', insert: 'C( , )' },
  { label: 'P(n,r)', insert: 'P( , )' },
  { label: '!', insert: '!' },
  { label: '×', insert: ' * ' },
  { label: '÷', insert: ' / ' },
  { label: '+', insert: ' + ' },
  { label: '−', insert: ' - ' },
  { label: '( )', insert: '()' },
  { label: '^', insert: '^' },
  { label: '%', insert: '%' },
  { label: '1 −', insert: '1 - ' },
];

type QuickOp = 'C' | 'P' | 'fact' | 'circ';

function ratPct(r: BigRational): number {
  if (r.den === 0n) return 0;
  return Math.max(0, Math.min(100, Number((r.num * 10000n) / r.den) / 100));
}

export default function CalculatorTab({ incomingExpr }: { incomingExpr?: { expr: string; nonce: number } }) {
  const { lang } = useLang();
  const tr = (zh: string, en: string) => (lang === 'zh' ? zh : en);

  const [inputMode, setInputMode] = useState<'expr' | 'quick'>('expr');
  const [expr, setExpr] = useState('C(52,5)');
  const [quickOp, setQuickOp] = useState<QuickOp>('C');
  const [qN, setQN] = useState(52);
  const [qR, setQR] = useState(5);
  const [copied, setCopied] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (incomingExpr?.expr) {
      setInputMode('expr');
      setExpr(incomingExpr.expr);
    }
  }, [incomingExpr]);

  const activeExpr = useMemo(() => {
    if (inputMode === 'expr') return expr;
    const safeN = Math.max(0, Math.min(MAX_FACTORIAL_N, Math.floor(qN)));
    const safeR = clampR(safeN, qR);
    if (quickOp === 'C') return `C(${safeN},${safeR})`;
    if (quickOp === 'P') return `P(${safeN},${safeR})`;
    if (quickOp === 'fact') return `${safeN}!`;
    return `(${Math.max(1, safeN)} - 1)!`;
  }, [inputMode, expr, quickOp, qN, qR]);

  const evalOutcome = useMemo(() => {
    try {
      return { ok: true as const, data: evaluateExpression(activeExpr, lang) };
    } catch (e: unknown) {
      return { ok: false as const, error: e instanceof Error ? e.message : String(e) };
    }
  }, [activeExpr, lang]);

  const insertToken = (snippet: string) => {
    const el = inputRef.current;
    if (!el) {
      setExpr(prev => prev + snippet);
      return;
    }
    const start = el.selectionStart ?? expr.length;
    const end = el.selectionEnd ?? expr.length;
    const next = expr.slice(0, start) + snippet + expr.slice(end);
    setExpr(next);
    const cursor = snippet === 'C( , )' || snippet === 'P( , )' ? start + 2 : snippet === '()' ? start + 1 : start + snippet.length;
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(cursor, cursor);
    });
  };

  const handleCopy = () => {
    if (!evalOutcome.ok) return;
    navigator.clipboard?.writeText(rationalToCompactPlain(evalOutcome.data.value)).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  // Dynamic Intuition Tip based on AST pattern
  const tip = useMemo(() => {
    if (!evalOutcome.ok) {
      return {
        body: tr(
          '輸入完整算式即可即時以 BigInt 精確計算。支援 C(n,r)、nCr、P(n,r)、nPr、n!、分數、小數與百分數 %，且 n 最高支援至 170！',
          'Enter any counting or probability expression for instant exact BigInt evaluation. Supports C(n,r), nCr, P(n,r), nPr, n!, fractions, decimals, and %, up to n = 170.',
        ),
        formula: '{}^{n}P_{r} = {}^{n}C_{r} \\times r!',
      };
    }
    const p = evalOutcome.data.pattern;
    switch (p.kind) {
      case 'single_comb':
        return {
          body: tr(
            `組合只在乎「選了誰」，不在乎「先後次序」。同一組 ${p.r} 個成員有 ${p.r}! 種排列，所以必須把排列數除以 ${p.r}! 去除重複。`,
            `Combinations only care WHO is chosen, not the order. Each group of ${p.r} has ${p.r}! orderings, so divide the permutation count by ${p.r}!.`,
          ),
          formula: `{}^{${p.n}}C_{${p.r}} = \\frac{{}^{${p.n}}P_{${p.r}}}{${p.r}!}`,
        };
      case 'single_perm':
      case 'single_fact':
        return {
          body: tr(
            '排列中「交換兩個位置」會產生新結果。每填好一個空位，下一個位置的可用選擇便少 1，用乘法原理連續相乘。',
            'In permutations, swapping two items creates a new outcome. Each filled slot leaves 1 fewer choice for the next slot — multiply the stage counts.',
          ),
          formula: '{}^{n}P_{r} = n(n-1)\\cdots(n-r+1)',
        };
      case 'complement':
        return {
          body: tr(
            '遇到「至少 1 個」時，正面分類相加往往步驟繁多；改用餘事法「1 − 一個也沒有」，一步到位又不易漏算！',
            'For "at least one" problems, direct casework is tedious. Use the complement trick 1 − P(none) to solve cleanly in one subtraction!',
          ),
          formula: "P(A) = 1 - P(A')",
        };
      case 'disjoint_sum':
        return {
          body: tr(
            '先分清楚「同時完成多步」用乘法（×），「互斥的不同情況」用加法（+）。切勿把重疊的情況直接相加！',
            'Use Multiplication (×) for sequential stages within one case, and Addition (+) across mutually exclusive cases.',
          ),
          formula: '|A \\cup B| = |A| + |B| \\quad (A \\cap B = \\emptyset)',
        };
      case 'prob_ratio':
        return {
          body: tr(
            '計算古典概率時，分子（有利結果）與分母（樣本空間）必須採用一致的計數基準：兩者同時計次序，或同時不計次序。',
            'In classical probability, numerator and denominator must use the SAME sample space convention — either both ordered or both unordered.',
          ),
          formula: 'P(E) = \\frac{N(E)}{N(\\Omega)}',
        };
      default:
        return {
          body: tr(
            '交換兩個人算不算新結果？算 → 用排列 P；不算 → 用組合 C。所有分數均以 BigInt 精確約至最簡。',
            'Does swapping two people create a new outcome? Yes → Permutation P; No → Combination C. All results stay exact BigInt rationals.',
          ),
          formula: '{}^{n}P_{r} = {}^{n}C_{r} \\times r!',
        };
    }
  }, [evalOutcome, lang]);

  return (
    <div className="studio-two-col">
      {/* ── LEFT PANE: Controls & HKDSE Presets ── */}
      <section className="pane-left" aria-label={tr('計算器控制面板', 'Calculator controls')}>
        <div className="seg-switch">
          <button
            type="button"
            className={inputMode === 'expr' ? 'active' : ''}
            onClick={() => setInputMode('expr')}
          >
            {tr('自由算式（支援加減乘除）', 'Expression (+ − × ÷)')}
          </button>
          <button
            type="button"
            className={inputMode === 'quick' ? 'active' : ''}
            onClick={() => setInputMode('quick')}
          >
            {tr('快速 nPr / nCr / n!', 'Quick n, r')}
          </button>
        </div>

        {inputMode === 'expr' ? (
          <div className="panel-box">
            <div className="panel-label-row">
              <label htmlFor="calc-expr-input" className="panel-label">
                {tr('輸入精確計數或概率算式', 'Exact Counting / Probability Expression')}
              </label>
              <button
                type="button"
                className="tiny-ghost-btn"
                onClick={() => { setExpr(''); inputRef.current?.focus(); }}
                title={tr('清除', 'Clear')}
              >
                <Delete size={13} /> {tr('清除', 'Clear')}
              </button>
            </div>
            <input
              ref={inputRef}
              id="calc-expr-input"
              type="text"
              className="expr-input"
              value={expr}
              onChange={e => setExpr(e.target.value)}
              placeholder={tr('例：C(6,2)*C(4,1) + C(6,3) 或 1 - C(48,6)/C(49,6)', 'e.g. C(6,2)*C(4,1) + C(6,3)')}
              spellCheck={false}
              autoComplete="off"
            />
            <div className="keypad-row" role="group" aria-label={tr('快捷數學符號鍵盤', 'Math symbol keypad')}>
              {KEYPAD_KEYS.map(k => (
                <button
                  key={k.label}
                  type="button"
                  className="key-chip"
                  onClick={() => insertToken(k.insert)}
                >
                  {k.label}
                </button>
              ))}
            </div>
            <p className="field-hint">
              {tr(
                '支援：C(52,5)、52C5、52nCr5、P(5,3)、5!、(5-2)!、小數 0.25、百分數 12.5%、負次方 (2/3)^-2（n ≤ 170）',
                'Supports: C(52,5), 52C5, 52nCr5, P(5,3), 5!, (5-2)!, decimals 0.25, 12.5%, powers (2/3)^-2 (n ≤ 170)',
              )}
            </p>
          </div>
        ) : (
          <div className="panel-box">
            <div className="panel-label">{tr('選擇運算類型', 'Operation')}</div>
            <div className="op-chip-grid">
              {(
                [
                  { id: 'C', label: tr('組合', 'Comb'), latex: '{}^{n}C_{r}' },
                  { id: 'P', label: tr('排列', 'Perm'), latex: '{}^{n}P_{r}' },
                  { id: 'fact', label: tr('階乘', 'Fact'), latex: 'n!' },
                  { id: 'circ', label: tr('圓排列', 'Circ'), latex: '(n-1)!' },
                ] as const
              ).map(op => (
                <button
                  key={op.id}
                  type="button"
                  className={`op-chip ${quickOp === op.id ? 'active' : ''}`}
                  onClick={() => setQuickOp(op.id)}
                >
                  <span className="op-chip-math"><KatexRenderer latex={op.latex} /></span>
                  <small>{op.label}</small>
                </button>
              ))}
            </div>

            <div className="slider-field">
              <div className="slider-head">
                <label htmlFor="quick-n">{tr('總數 n（0–170）', 'Total n (0–170)')}</label>
                <input
                  id="quick-n"
                  type="number"
                  min={quickOp === 'circ' ? 1 : 0}
                  max={MAX_FACTORIAL_N}
                  value={qN}
                  onChange={e => {
                    const nextN = Math.max(quickOp === 'circ' ? 1 : 0, Math.min(MAX_FACTORIAL_N, parseInt(e.target.value, 10) || 0));
                    setQN(nextN);
                    setQR(prev => clampR(nextN, prev));
                  }}
                  className="num-pill-input"
                />
              </div>
              <input
                type="range"
                min={quickOp === 'circ' ? 1 : 0}
                max={60}
                value={Math.min(60, qN)}
                onChange={e => {
                  const nextN = Number(e.target.value);
                  setQN(nextN);
                  setQR(prev => clampR(nextN, prev));
                }}
                className="studio-range"
              />
            </div>

            {(quickOp === 'C' || quickOp === 'P') && (
              <div className="slider-field">
                <div className="slider-head">
                  <label htmlFor="quick-r">{tr(`選取數 r（自動限制 0–${qN}）`, `Choose r (clamped 0–${qN})`)}</label>
                  <input
                    id="quick-r"
                    type="number"
                    min={0}
                    max={qN}
                    value={clampR(qN, qR)}
                    onChange={e => setQR(clampR(qN, parseInt(e.target.value, 10) || 0))}
                    className="num-pill-input"
                  />
                </div>
                <input
                  type="range"
                  min={0}
                  max={Math.min(60, qN)}
                  value={Math.min(60, clampR(qN, qR))}
                  onChange={e => setQR(clampR(qN, Number(e.target.value)))}
                  className="studio-range"
                />
              </div>
            )}
          </div>
        )}

        {/* Curated HKDSE Presets */}
        <div className="panel-box">
          <div className="panel-label-row">
            <span className="panel-label">
              <Sparkles size={13} /> {tr('HKDSE 精選範例（一鍵載入）', 'HKDSE Presets (One-Click)')}
            </span>
          </div>
          <div className="preset-grid">
            {CALC_PRESETS.map(p => (
              <button
                key={p.id}
                type="button"
                className={`preset-card ${activeExpr.replace(/\s+/g, '') === p.expr.replace(/\s+/g, '') ? 'active' : ''}`}
                onClick={() => {
                  setInputMode('expr');
                  setExpr(p.expr);
                }}
              >
                <div className="preset-top">
                  <strong>{tr(p.titleZh, p.titleEn)}</strong>
                  <span className="preset-tag">{tr(p.tagZh, p.tagEn)}</span>
                </div>
                <code className="preset-code">{p.expr}</code>
              </button>
            ))}
          </div>
        </div>

        <IntuitionTip body={tip.body} formula={tip.formula} lang={lang} />
      </section>

      {/* ── RIGHT PANE: Exact Result + Visual Diagram + Steps ── */}
      <section className="pane-right" aria-label={tr('計算結果與視覺推導', 'Result and visual derivation')}>
        {!evalOutcome.ok ? (
          <div className="error-banner" role="alert">
            <strong>{tr('算式未能解析', 'Could not evaluate expression')}</strong>
            <p>{evalOutcome.error}</p>
          </div>
        ) : (
          <>
            {/* Hero Exact Result Card */}
            <div className="hero-result-card">
              <div className="hero-result-top">
                <div className="hero-badges">
                  <span className="badge-exact">
                    {tr('精確 BigInt 結果', 'Exact BigInt')}
                  </span>
                  {evalOutcome.data.isProbability && !evalOutcome.data.isInteger && (
                    <span className="badge-prob">{tr('有效概率 0 ≤ P ≤ 1', 'Valid Probability')}</span>
                  )}
                </div>
                <button type="button" className="copy-btn" onClick={handleCopy}>
                  {copied ? <><Check size={13} /> {tr('已複製', 'Copied')}</> : <><Copy size={13} /> {tr('複製結果', 'Copy')}</>}
                </button>
              </div>

              <div className="hero-equation-scroll">
                <KatexRenderer display latex={evalOutcome.data.fullEquationLatex} />
              </div>

              <div className="hero-meta-row">
                {!evalOutcome.data.isInteger && (
                  <>
                    <div className="meta-chip">
                      <span>{tr('小數近似', 'Decimal')}</span>
                      <strong>{evalOutcome.data.decimal}</strong>
                    </div>
                    {evalOutcome.data.isProbability && (
                      <div className="meta-chip meta-chip-teal">
                        <span>{tr('百分率', 'Percentage')}</span>
                        <strong>{evalOutcome.data.percent}</strong>
                      </div>
                    )}
                  </>
                )}
                {evalOutcome.data.isInteger && evalOutcome.data.value.num >= 10n ** 9n && (
                  <div className="meta-chip">
                    <span>{tr('科學記數 / 位數', 'Sci / Digits')}</span>
                    <strong>
                      {evalOutcome.data.decimal} ({evalOutcome.data.value.num.toString().length} {tr('位', 'digits')})
                    </strong>
                  </div>
                )}
                {evalOutcome.data.isInteger && evalOutcome.data.value.num < 10n ** 9n && (
                  <div className="meta-chip meta-chip-teal">
                    <span>{tr('精確整數', 'Exact Integer')}</span>
                    <strong>{evalOutcome.data.exactPlain}</strong>
                  </div>
                )}
              </div>
            </div>

            {/* Matched Interactive Visual Explorer */}
            {evalOutcome.data.pattern.kind === 'single_perm' && (
              <CombinatoricsExplorer
                n={evalOutcome.data.pattern.n}
                r={evalOutcome.data.pattern.r}
                focus="perm"
                lang={lang}
              />
            )}
            {evalOutcome.data.pattern.kind === 'single_fact' && (
              <CombinatoricsExplorer
                n={evalOutcome.data.pattern.n}
                r={evalOutcome.data.pattern.n}
                focus="fact"
                lang={lang}
              />
            )}
            {evalOutcome.data.pattern.kind === 'single_comb' && (
              <CombinatoricsExplorer
                n={evalOutcome.data.pattern.n}
                r={evalOutcome.data.pattern.r}
                focus="comb"
                lang={lang}
              />
            )}
            {evalOutcome.data.pattern.kind === 'complement' && (
              <ComplementBarDiagram
                goodPct={ratPct(evalOutcome.data.pattern.targetValue)}
                badPct={ratPct(evalOutcome.data.pattern.compValue)}
                totalText="1 (100%)"
                badText={rationalToCompactPlain(evalOutcome.data.pattern.compValue)}
                goodText={rationalToCompactPlain(evalOutcome.data.pattern.targetValue)}
                title={tr("餘事法視覺對照（1 − P(A')）", "Complement Visual (1 − P(A'))")}
                lang={lang}
              />
            )}
            {evalOutcome.data.pattern.kind === 'disjoint_sum' && (
              <CombinationGridDiagram
                disjointTerms={evalOutcome.data.pattern.terms}
                lang={lang}
              />
            )}
            {evalOutcome.data.pattern.kind === 'prob_ratio' && (
              <ComplementBarDiagram
                goodPct={ratPct(evalOutcome.data.pattern.prob)}
                badPct={100 - ratPct(evalOutcome.data.pattern.prob)}
                totalText={`N(Ω) = ${rationalToCompactPlain(evalOutcome.data.pattern.denVal)}`}
                badText={tr('其餘結果', 'Other outcomes')}
                goodText={`N(E) = ${rationalToCompactPlain(evalOutcome.data.pattern.numVal)} (${rationalToDecimal(evalOutcome.data.pattern.prob, 4)})`}
                title={tr('古典概率樣本空間比例', 'Sample Space Proportion')}
                lang={lang}
              />
            )}

            {/* Balanced 2-Column Lower Textbook Workspace */}
            <div className="calc-lower-grid">
              <StepDerivationList steps={evalOutcome.data.steps} lang={lang} />
              <CombinatoricsInsightsCard
                pattern={evalOutcome.data.pattern}
                value={evalOutcome.data.value}
                isInteger={evalOutcome.data.isInteger}
                isProbability={evalOutcome.data.isProbability}
                lang={lang}
              />
            </div>
          </>
        )}
      </section>
    </div>
  );
}

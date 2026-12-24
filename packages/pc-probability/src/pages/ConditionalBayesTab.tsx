import { useEffect, useMemo, useState } from 'react';
import { Sparkles } from 'lucide-react';
import { useLang } from '../contexts/LangContext';
import KatexRenderer from '../components/KatexRenderer';
import { IntuitionTip, StepDerivationList } from '../components/StudioParts';
import { BayesTreeSVG, ComplementBarDiagram, VennDiagramSVG } from '../components/VisualDiagrams';
import {
  MAX_FACTORIAL_N,
  bayesTheoremExact,
  clampR,
  conditionalVennExact,
  formatBigInt,
  parseProbabilityInput,
  rationalToCompactPlain,
  rationalToLatex,
  rationalToPercent,
  samplingProbabilityExact,
  type SamplingRule,
} from '../lib/mathEngine';

export type ProbSubMode = 'bayes' | 'venn' | 'sampling';

interface BayesPreset {
  id: string;
  titleZh: string;
  titleEn: string;
  tagZh: string;
  tagEn: string;
  pA: string;
  pBgA: string;
  pBgAc: string;
  labelAZh: string;
  labelAEn: string;
  labelBZh: string;
  labelBEn: string;
}

const BAYES_PRESETS: BayesPreset[] = [
  {
    id: 'medical',
    titleZh: '醫學檢測假陽性',
    titleEn: 'Medical False Positive',
    tagZh: '經典悖論',
    tagEn: 'Base-Rate',
    pA: '1%',
    pBgA: '95%',
    pBgAc: '5%',
    labelAZh: '患病',
    labelAEn: 'Disease',
    labelBZh: '陽性',
    labelBEn: 'Pos',
  },
  {
    id: 'factory',
    titleZh: '兩廠次品溯源',
    titleEn: 'Two-Factory Defect',
    tagZh: '分數 + 小數',
    tagEn: 'Frac+Dec',
    pA: '2/5',
    pBgA: '0.03',
    pBgAc: '0.05',
    labelAZh: '甲廠',
    labelAEn: 'Fac A',
    labelBZh: '次品',
    labelBEn: 'Defect',
  },
  {
    id: 'rain',
    titleZh: '落雨與遲到',
    titleEn: 'Rain & Late Arrival',
    tagZh: '百分數',
    tagEn: 'Percent',
    pA: '30%',
    pBgA: '40%',
    pBgAc: '10%',
    labelAZh: '落雨',
    labelAEn: 'Rain',
    labelBZh: '遲到',
    labelBEn: 'Late',
  },
  {
    id: 'spam',
    titleZh: '郵件過濾器',
    titleEn: 'Spam Classifier',
    tagZh: '1/10 · 0.9',
    tagEn: 'Mixed',
    pA: '1/10',
    pBgA: '0.9',
    pBgAc: '0.2',
    labelAZh: '垃圾',
    labelAEn: 'Spam',
    labelBZh: '攔截',
    labelBEn: 'Flag',
  },
];

const VENN_PRESETS = [
  { id: 'indep', titleZh: '獨立事件檢驗', titleEn: 'Independent Events', pA: '3/5', pB: '1/2', pAB: '3/10' },
  { id: 'disjoint', titleZh: '互斥事件（不重疊）', titleEn: 'Mutually Exclusive', pA: '0.3', pB: '0.4', pAB: '0' },
  { id: 'overlap', titleZh: '一般相交與條件概率', titleEn: 'General Overlap', pA: '50%', pB: '40%', pAB: '15%' },
];

const SAMPLING_PRESETS = [
  { id: 'marksix1', titleZh: '六合彩至少中 1 號', titleEn: 'Mark Six ≥ 1 Match', n: 49, a: 1, r: 6, rule: 'at_least_one' as SamplingRule, k: 1 },
  { id: 'pokerAce', titleZh: '5 張撲克至少 1 張 A', titleEn: 'Poker ≥ 1 Ace', n: 52, a: 4, r: 5, rule: 'at_least_one' as SamplingRule, k: 1 },
  { id: 'balls2', titleZh: '10 球抽 3 恰 2 紅', titleEn: '2 Red of 3 Drawn', n: 10, a: 5, r: 3, rule: 'exactly_k' as SamplingRule, k: 2 },
];

function ParsedBadge({ raw, lang }: { raw: string; lang: 'zh' | 'en' }) {
  try {
    const r = parseProbabilityInput(raw, lang);
    return <span className="parsed-ok">= {rationalToCompactPlain(r)}</span>;
  } catch {
    return <span className="parsed-bad">{lang === 'zh' ? '格式／範圍有誤' : 'Invalid [0,1]'}</span>;
  }
}

export default function ConditionalBayesTab({
  incomingMode,
}: {
  incomingMode?: { mode: ProbSubMode; nonce: number };
}) {
  const { lang } = useLang();
  const tr = (zh: string, en: string) => (lang === 'zh' ? zh : en);

  const [subMode, setSubMode] = useState<ProbSubMode>('bayes');

  // Bayes state (accepts decimal, %, or fraction)
  const [pAStr, setPAStr] = useState('1%');
  const [pBgAStr, setPBgAStr] = useState('95%');
  const [pBgAcStr, setPBgAcStr] = useState('5%');
  const [activeBayesId, setActiveBayesId] = useState<string | null>('medical');

  // Venn state
  const [vPA, setVPA] = useState('50%');
  const [vPB, setVPB] = useState('40%');
  const [vPAB, setVPAB] = useState('15%');

  // Sampling / Complement state
  const [sN, setSN] = useState(52);
  const [sA, setSA] = useState(4);
  const [sR, setSR] = useState(5);
  const [sRule, setSRule] = useState<SamplingRule>('at_least_one');
  const [sK, setSK] = useState(1);

  useEffect(() => {
    if (incomingMode?.mode) {
      setSubMode(incomingMode.mode);
    }
  }, [incomingMode]);

  const bayesOutcome = useMemo(() => {
    try {
      return { ok: true as const, data: bayesTheoremExact(pAStr, pBgAStr, pBgAcStr, lang) };
    } catch (e: unknown) {
      return { ok: false as const, error: e instanceof Error ? e.message : String(e) };
    }
  }, [pAStr, pBgAStr, pBgAcStr, lang]);

  const vennOutcome = useMemo(() => {
    try {
      return { ok: true as const, data: conditionalVennExact(vPA, vPB, vPAB, lang) };
    } catch (e: unknown) {
      return { ok: false as const, error: e instanceof Error ? e.message : String(e) };
    }
  }, [vPA, vPB, vPAB, lang]);

  const samplingOutcome = useMemo(() => {
    try {
      return { ok: true as const, data: samplingProbabilityExact(sN, sA, sR, sRule, sK, lang) };
    } catch (e: unknown) {
      return { ok: false as const, error: e instanceof Error ? e.message : String(e) };
    }
  }, [sN, sA, sR, sRule, sK, lang]);

  const intuition = useMemo(() => {
    if (subMode === 'bayes') {
      return {
        body: tr(
          '為什麼準確率 95% 的檢測，驗出陽性後真正患病率仍可能只有 16%？因為患病率（先驗 P(A) = 1%）很低，健康人數龐大，假陽性人數往往比真陽性更多！貝葉斯定理就是用「真陽性 ÷ 所有陽性」修正直覺。',
          'Why can a 95% accurate test give only ~16% chance of disease after a positive result? When prior prevalence P(A) = 1% is rare, false positives from the huge healthy group outnumber true positives!',
        ),
        formula: "P(A \\mid B) = \\frac{P(B \\mid A)P(A)}{P(B \\mid A)P(A) + P(B \\mid A')P(A')}",
      };
    }
    if (subMode === 'venn') {
      return {
        body: tr(
          '條件概率 P(A | B) 就是把整個樣本空間 Ω 縮小到事件 B 內，再看交集 A ∩ B 佔 B 的幾分之幾。切記區分「獨立」P(A∩B) = P(A)P(B) 與「互斥」P(A∩B) = 0！',
          'Conditional probability P(A | B) shrinks the universe Ω down to B and measures the share of A ∩ B inside B. Never confuse Independence (P(A∩B)=P(A)P(B)) with Mutual Exclusivity (P(A∩B)=0)!',
        ),
        formula: 'P(A \\mid B) = \\frac{P(A \\cap B)}{P(B)}',
      };
    }
    return {
      body: tr(
        '不放回抽樣中，「至少抽中 1 件目標」的對立事件是「全部 r 件皆非目標」，直接用 1 − 餘事件概率可避開冗長的分類相加！',
        'In sampling without replacement, the complement of "at least 1 target" is "all r items are non-target" — subtract once from 1 instead of summing many cases!',
      ),
      formula: "P(\\text{" + tr('至少 1 件', 'at\\ least\\ 1') + "}) = 1 - \\frac{{}^{n-a}C_{r}}{{}^{n}C_{r}}",
    };
  }, [subMode, lang]);

  return (
    <div className="studio-two-col">
      {/* ── LEFT PANE: Sub-Mode, Exact Inputs & Presets ── */}
      <section className="pane-left" aria-label={tr('條件概率與貝葉斯控制', 'Conditional & Bayes controls')}>
        <div className="seg-switch seg-switch-3">
          <button type="button" className={subMode === 'bayes' ? 'active' : ''} onClick={() => setSubMode('bayes')}>
            {tr('貝葉斯定理', "Bayes' Theorem")}
          </button>
          <button type="button" className={subMode === 'venn' ? 'active' : ''} onClick={() => setSubMode('venn')}>
            {tr('條件與溫氏圖', 'Cond. & Venn')}
          </button>
          <button type="button" className={subMode === 'sampling' ? 'active' : ''} onClick={() => setSubMode('sampling')}>
            {tr('抽樣與餘事法', 'Complement')}
          </button>
        </div>

        {/* ── Bayes Inputs ── */}
        {subMode === 'bayes' && (
          <>
            <div className="panel-box">
              <div className="panel-label">
                {tr('輸入概率（支援小數 0.02、百分數 2% 或分數 1/50）', 'Enter Probabilities (0.02, 2%, or 1/50)')}
              </div>

              <div className="prob-input-stack">
                <div className="prob-input-row">
                  <div className="prob-input-head">
                    <label htmlFor="bayes-pa">
                      <strong>P(A)</strong> · {tr('先驗概率（如患病率）', 'Prior Probability')}
                    </label>
                    <ParsedBadge raw={pAStr} lang={lang} />
                  </div>
                  <input
                    id="bayes-pa"
                    type="text"
                    className="prob-text-input"
                    value={pAStr}
                    onChange={e => { setPAStr(e.target.value); setActiveBayesId(null); }}
                    placeholder="1% / 0.01 / 1/100"
                  />
                </div>

                <div className="prob-input-row">
                  <div className="prob-input-head">
                    <label htmlFor="bayes-pbga">
                      <strong>P(B | A)</strong> · {tr('真陽性／靈敏度', 'True Positive / Sensitivity')}
                    </label>
                    <ParsedBadge raw={pBgAStr} lang={lang} />
                  </div>
                  <input
                    id="bayes-pbga"
                    type="text"
                    className="prob-text-input"
                    value={pBgAStr}
                    onChange={e => { setPBgAStr(e.target.value); setActiveBayesId(null); }}
                    placeholder="95% / 0.95 / 19/20"
                  />
                </div>

                <div className="prob-input-row">
                  <div className="prob-input-head">
                    <label htmlFor="bayes-pbgac">
                      <strong>P(B | A&apos;)</strong> · {tr('假陽性率', 'False Positive Rate')}
                    </label>
                    <ParsedBadge raw={pBgAcStr} lang={lang} />
                  </div>
                  <input
                    id="bayes-pbgac"
                    type="text"
                    className="prob-text-input"
                    value={pBgAcStr}
                    onChange={e => { setPBgAcStr(e.target.value); setActiveBayesId(null); }}
                    placeholder="5% / 0.05 / 1/20"
                  />
                </div>
              </div>
            </div>

            <div className="panel-box">
              <div className="panel-label">
                <Sparkles size={13} /> {tr('經典貝葉斯預設範例', 'Classic Bayes Scenarios')}
              </div>
              <div className="preset-grid">
                {BAYES_PRESETS.map(p => (
                  <button
                    key={p.id}
                    type="button"
                    className={`preset-card ${activeBayesId === p.id ? 'active' : ''}`}
                    onClick={() => {
                      setPAStr(p.pA);
                      setPBgAStr(p.pBgA);
                      setPBgAcStr(p.pBgAc);
                      setActiveBayesId(p.id);
                    }}
                  >
                    <div className="preset-top">
                      <strong>{tr(p.titleZh, p.titleEn)}</strong>
                      <span className="preset-tag">{tr(p.tagZh, p.tagEn)}</span>
                    </div>
                    <code className="preset-code">
                      {p.pA} · {p.pBgA} · {p.pBgAc}
                    </code>
                  </button>
                ))}
              </div>
            </div>
          </>
        )}

        {/* ── Venn Inputs ── */}
        {subMode === 'venn' && (
          <>
            <div className="panel-box">
              <div className="panel-label">
                {tr('輸入事件概率（支援小數、% 或分數）', 'Event Probabilities (Decimal, %, or Fraction)')}
              </div>
              <div className="prob-input-stack">
                <div className="prob-input-row">
                  <div className="prob-input-head">
                    <label htmlFor="venn-pa"><strong>P(A)</strong></label>
                    <ParsedBadge raw={vPA} lang={lang} />
                  </div>
                  <input id="venn-pa" type="text" className="prob-text-input" value={vPA} onChange={e => setVPA(e.target.value)} />
                </div>
                <div className="prob-input-row">
                  <div className="prob-input-head">
                    <label htmlFor="venn-pb"><strong>P(B)</strong></label>
                    <ParsedBadge raw={vPB} lang={lang} />
                  </div>
                  <input id="venn-pb" type="text" className="prob-text-input" value={vPB} onChange={e => setVPB(e.target.value)} />
                </div>
                <div className="prob-input-row">
                  <div className="prob-input-head">
                    <label htmlFor="venn-pab"><strong>P(A ∩ B)</strong> · {tr('兩者同時發生', 'Intersection')}</label>
                    <ParsedBadge raw={vPAB} lang={lang} />
                  </div>
                  <input id="venn-pab" type="text" className="prob-text-input" value={vPAB} onChange={e => setVPAB(e.target.value)} />
                </div>
              </div>
            </div>

            <div className="panel-box">
              <div className="panel-label"><Sparkles size={13} /> {tr('溫氏圖快速範例', 'Venn Presets')}</div>
              <div className="preset-grid preset-grid-1">
                {VENN_PRESETS.map(p => (
                  <button
                    key={p.id}
                    type="button"
                    className={`preset-card ${vPA === p.pA && vPB === p.pB && vPAB === p.pAB ? 'active' : ''}`}
                    onClick={() => { setVPA(p.pA); setVPB(p.pB); setVPAB(p.pAB); }}
                  >
                    <div className="preset-top">
                      <strong>{tr(p.titleZh, p.titleEn)}</strong>
                      <code className="preset-code">A={p.pA}, B={p.pB}, A∩B={p.pAB}</code>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </>
        )}

        {/* ── Sampling & Complement Inputs ── */}
        {subMode === 'sampling' && (
          <>
            <div className="panel-box">
              <div className="panel-label">{tr('不放回抽樣參數（支援 n ≤ 170）', 'Sampling Without Replacement (n ≤ 170)')}</div>
              <div className="sampling-grid">
                <label className="mini-num-field">
                  <span>{tr('總物件 n', 'Total n')}</span>
                  <input
                    type="number"
                    min={1}
                    max={MAX_FACTORIAL_N}
                    value={sN}
                    onChange={e => {
                      const nextN = Math.max(1, Math.min(MAX_FACTORIAL_N, parseInt(e.target.value, 10) || 1));
                      setSN(nextN);
                      setSA(prev => clampR(nextN, prev));
                      setSR(prev => clampR(nextN, prev));
                    }}
                  />
                </label>
                <label className="mini-num-field">
                  <span>{tr('目標數 a', 'Targets a')}</span>
                  <input
                    type="number"
                    min={0}
                    max={sN}
                    value={clampR(sN, sA)}
                    onChange={e => setSA(clampR(sN, parseInt(e.target.value, 10) || 0))}
                  />
                </label>
                <label className="mini-num-field">
                  <span>{tr('抽出數 r', 'Draw r')}</span>
                  <input
                    type="number"
                    min={1}
                    max={sN}
                    value={Math.max(1, clampR(sN, sR))}
                    onChange={e => setSR(Math.max(1, clampR(sN, parseInt(e.target.value, 10) || 1)))}
                  />
                </label>
              </div>

              <div className="constraint-chip-grid" style={{ marginTop: 10 }}>
                {(
                  [
                    { id: 'at_least_one', zh: '✂️ 至少 1 件（餘事法）', en: '✂️ At least 1' },
                    { id: 'exactly_k', zh: '🎯 恰好 k 件', en: '🎯 Exactly k' },
                    { id: 'all_target', zh: '✨ 全部 r 件皆目標', en: '✨ All target' },
                  ] as const
                ).map(rl => (
                  <button
                    key={rl.id}
                    type="button"
                    className={`constraint-chip ${sRule === rl.id ? 'active' : ''}`}
                    onClick={() => setSRule(rl.id)}
                  >
                    {tr(rl.zh, rl.en)}
                  </button>
                ))}
              </div>

              {sRule === 'exactly_k' && (
                <div className="inline-k-row">
                  <span>{tr('恰好抽中目標數 k：', 'Exactly k targets:')}</span>
                  <input
                    type="number"
                    min={0}
                    max={Math.min(sA, sR)}
                    value={clampR(Math.min(sA, sR), sK)}
                    onChange={e => setSK(clampR(Math.min(sA, sR), parseInt(e.target.value, 10) || 0))}
                    className="num-pill-input"
                  />
                </div>
              )}
            </div>

            <div className="panel-box">
              <div className="panel-label"><Sparkles size={13} /> {tr('DSE 抽樣概率預設', 'Sampling Presets')}</div>
              <div className="preset-grid preset-grid-1">
                {SAMPLING_PRESETS.map(p => (
                  <button
                    key={p.id}
                    type="button"
                    className={`preset-card ${sN === p.n && sA === p.a && sR === p.r && sRule === p.rule ? 'active' : ''}`}
                    onClick={() => { setSN(p.n); setSA(p.a); setSR(p.r); setSRule(p.rule); setSK(p.k); }}
                  >
                    <div className="preset-top">
                      <strong>{tr(p.titleZh, p.titleEn)}</strong>
                      <code className="preset-code">n={p.n}, a={p.a}, r={p.r}</code>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </>
        )}

        <IntuitionTip body={intuition.body} formula={intuition.formula} lang={lang} />
      </section>

      {/* ── RIGHT PANE: Tree / Venn / Complement Visual + Exact Derivation ── */}
      <section className="pane-right" aria-label={tr('概率圖解與精確推導', 'Probability diagram and derivation')}>
        {subMode === 'bayes' &&
          (!bayesOutcome.ok ? (
            <div className="error-banner" role="alert">
              <strong>{tr('輸入驗證錯誤', 'Input Validation Error')}</strong>
              <p>{bayesOutcome.error}</p>
            </div>
          ) : (
            <>
              <div className="hero-result-card">
                <div className="hero-result-top">
                  <div className="hero-badges">
                    <span className="badge-exact">{tr('貝葉斯後驗概率（精確分數）', 'Exact Bayes Posterior')}</span>
                    <span className="badge-subtle">{tr('延伸課題', 'Enrichment')}</span>
                  </div>
                  <span className="hero-big-count">
                    {bayesOutcome.data.percent}
                  </span>
                </div>
                <div className="hero-equation-scroll">
                  <KatexRenderer display latex={bayesOutcome.data.latex} />
                </div>
                <div className="hero-meta-row">
                  <div className="meta-chip meta-chip-teal">
                    <span>{tr('小數值', 'Decimal')}</span>
                    <strong>{bayesOutcome.data.decimal}</strong>
                  </div>
                  <div className="meta-chip">
                    <span>{tr('全概率 P(B)', 'Total P(B)')}</span>
                    <strong>
                      <KatexRenderer latex={rationalToLatex(bayesOutcome.data.pB)} /> ({rationalToPercent(bayesOutcome.data.pB, 2)})
                    </strong>
                  </div>
                  <div className="meta-chip">
                    <span>{tr("對立後驗 P(A'|B)", "Complement P(A'|B)")}</span>
                    <strong>{rationalToPercent(bayesOutcome.data.pAcGivenB, 2)}</strong>
                  </div>
                </div>
              </div>

              <BayesTreeSVG result={bayesOutcome.data} lang={lang} />
              <StepDerivationList steps={bayesOutcome.data.steps} lang={lang} />
            </>
          ))}

        {subMode === 'venn' &&
          (!vennOutcome.ok ? (
            <div className="error-banner" role="alert">
              <strong>{tr('概率範圍衝突', 'Invalid Probability Bounds')}</strong>
              <p>{vennOutcome.error}</p>
            </div>
          ) : (
            <>
              <div className="hero-result-card">
                <div className="hero-result-top">
                  <div className="hero-badges">
                    <span className="badge-exact">{tr('條件概率與集合運算', 'Conditional & Set Probabilities')}</span>
                    <span className="badge-subtle">
                      {vennOutcome.data.isIndependent
                        ? tr('獨立事件', 'Independent')
                        : tr('非獨立事件', 'Dependent')}
                    </span>
                  </div>
                </div>
                <div className="venn-metrics-grid">
                  <div className="venn-metric-tile tile-teal">
                    <small>P(A | B)</small>
                    <div className="tile-math">
                      {vennOutcome.data.pAgivenB ? (
                        <KatexRenderer display latex={rationalToLatex(vennOutcome.data.pAgivenB)} />
                      ) : (
                        '—'
                      )}
                    </div>
                    <span>{vennOutcome.data.pAgivenB ? rationalToPercent(vennOutcome.data.pAgivenB, 2) : 'P(B)=0'}</span>
                  </div>
                  <div className="venn-metric-tile tile-indigo">
                    <small>P(B | A)</small>
                    <div className="tile-math">
                      {vennOutcome.data.pBgivenA ? (
                        <KatexRenderer display latex={rationalToLatex(vennOutcome.data.pBgivenA)} />
                      ) : (
                        '—'
                      )}
                    </div>
                    <span>{vennOutcome.data.pBgivenA ? rationalToPercent(vennOutcome.data.pBgivenA, 2) : 'P(A)=0'}</span>
                  </div>
                  <div className="venn-metric-tile tile-amber">
                    <small>P(A ∪ B)</small>
                    <div className="tile-math">
                      <KatexRenderer display latex={rationalToLatex(vennOutcome.data.pAorB)} />
                    </div>
                    <span>{rationalToPercent(vennOutcome.data.pAorB, 2)}</span>
                  </div>
                </div>
              </div>

              <VennDiagramSVG result={vennOutcome.data} lang={lang} />
              <StepDerivationList steps={vennOutcome.data.steps} lang={lang} />
            </>
          ))}

        {subMode === 'sampling' &&
          (!samplingOutcome.ok ? (
            <div className="error-banner" role="alert">
              <strong>{tr('抽樣參數錯誤', 'Sampling Error')}</strong>
              <p>{samplingOutcome.error}</p>
            </div>
          ) : (
            <>
              <div className="hero-result-card">
                <div className="hero-result-top">
                  <div className="hero-badges">
                    <span className="badge-exact">{tr('精確組合概率', 'Exact Combinatorial Probability')}</span>
                  </div>
                  <span className="hero-big-count">{samplingOutcome.data.percent}</span>
                </div>
                <div className="hero-equation-scroll">
                  <KatexRenderer display latex={samplingOutcome.data.latex} />
                </div>
                <div className="hero-meta-row">
                  <div className="meta-chip meta-chip-teal">
                    <span>{tr('小數近似', 'Decimal')}</span>
                    <strong>{samplingOutcome.data.decimal}</strong>
                  </div>
                  <div className="meta-chip">
                    <span>{tr('有利結果 / 總結果', 'Favourable / Total')}</span>
                    <strong>
                      {formatBigInt(samplingOutcome.data.favourable)} / {formatBigInt(samplingOutcome.data.total)}
                    </strong>
                  </div>
                </div>
              </div>

              <ComplementBarDiagram
                goodPct={Number((samplingOutcome.data.prob.num * 10000n) / samplingOutcome.data.prob.den) / 100}
                badPct={100 - Number((samplingOutcome.data.prob.num * 10000n) / samplingOutcome.data.prob.den) / 100}
                totalText={formatBigInt(samplingOutcome.data.total)}
                badText={formatBigInt(samplingOutcome.data.total - samplingOutcome.data.favourable)}
                goodText={formatBigInt(samplingOutcome.data.favourable)}
                title={
                  sRule === 'at_least_one'
                    ? tr("餘事法比例（1 − P(E')）", "Complement Proportion (1 − P(E'))")
                    : tr('有利結果佔樣本空間比例', 'Favourable Share of Sample Space')
                }
                lang={lang}
              />

              <StepDerivationList steps={samplingOutcome.data.steps} lang={lang} />
            </>
          ))}
      </section>
    </div>
  );
}

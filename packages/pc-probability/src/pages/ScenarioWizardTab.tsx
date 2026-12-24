import { useEffect, useMemo, useState } from 'react';
import { Sparkles } from 'lucide-react';
import { useLang } from '../contexts/LangContext';
import KatexRenderer from '../components/KatexRenderer';
import { IntuitionTip, StepDerivationList } from '../components/StudioParts';
import {
  CircularDiagramSVG,
  CombinationGridDiagram,
  ComplementBarDiagram,
  InsertionGapDiagram,
  SlotFillingDiagram,
} from '../components/VisualDiagrams';
import {
  clampR,
  formatBigInt,
  formatBigIntLatex,
  rationalToLatex,
  rationalToPercent,
  rationalToSmartDecimal,
  solveScenario,
  type LineConstraint,
  type ScenarioAction,
  type SelectConstraint,
} from '../lib/mathEngine';

type ThemeKey = 'school' | 'office' | 'dining' | 'cards';

interface ThemeDef {
  id: ThemeKey;
  titleZh: string;
  titleEn: string;
  nameAZh: string;
  nameAEn: string;
  emojiA: string;
  nameBZh: string;
  nameBEn: string;
  emojiB: string;
}

const THEMES: Record<ThemeKey, ThemeDef> = {
  school: {
    id: 'school',
    titleZh: '校園合照',
    titleEn: 'School Photo',
    nameAZh: '老師',
    nameAEn: 'Teacher',
    emojiA: '👨‍🏫',
    nameBZh: '學生',
    nameBEn: 'Student',
    emojiB: '🧑‍🎓',
  },
  office: {
    id: 'office',
    titleZh: '辦公室委員會',
    titleEn: 'Office Committee',
    nameAZh: '經理',
    nameAEn: 'Manager',
    emojiA: '👔',
    nameBZh: '員工',
    nameBEn: 'Staff',
    emojiB: '💼',
  },
  dining: {
    id: 'dining',
    titleZh: '茶餐廳點餐',
    titleEn: 'Cha Chaan Teng',
    nameAZh: '主食',
    nameAEn: 'Main',
    emojiA: '🍛',
    nameBZh: '飲品',
    nameBEn: 'Drink',
    emojiB: '🥤',
  },
  cards: {
    id: 'cards',
    titleZh: '撲克抽牌',
    titleEn: 'Playing Cards',
    nameAZh: '紅牌',
    nameAEn: 'Red Card',
    emojiA: '♥️',
    nameBZh: '黑牌',
    nameBEn: 'Black Card',
    emojiB: '♠️',
  },
};

export type WizardPresetId =
  | 'bundling'
  | 'insertion'
  | 'fixed_ends'
  | 'complement_comm'
  | 'select_assign'
  | 'circular';

interface WizardPreset {
  id: WizardPresetId;
  tagZh: string;
  tagEn: string;
  titleZh: string;
  titleEn: string;
  theme: ThemeKey;
  countA: number;
  countB: number;
  action: ScenarioAction;
  selectCount: number;
  lineConstraints: LineConstraint[];
  selectConstraint: SelectConstraint;
  constraintK: number;
  showProb: boolean;
}

const WIZARD_PRESETS: WizardPreset[] = [
  {
    id: 'bundling',
    tagZh: '捆綁法',
    tagEn: 'Bundling',
    titleZh: '老師必須相鄰',
    titleEn: 'Teachers Adjacent',
    theme: 'school',
    countA: 3,
    countB: 4,
    action: 'line',
    selectCount: 3,
    lineConstraints: ['adjacent'],
    selectConstraint: 'none',
    constraintK: 1,
    showProb: false,
  },
  {
    id: 'insertion',
    tagZh: '插空法',
    tagEn: 'Insertion',
    titleZh: '老師互不相鄰',
    titleEn: 'Non-Adjacent Teachers',
    theme: 'school',
    countA: 3,
    countB: 4,
    action: 'line',
    selectCount: 3,
    lineConstraints: ['non_adjacent'],
    selectConstraint: 'none',
    constraintK: 1,
    showProb: false,
  },
  {
    id: 'fixed_ends',
    tagZh: '固定首尾',
    tagEn: 'Fixed Ends',
    titleZh: '經理站在兩端',
    titleEn: 'Managers at Both Ends',
    theme: 'office',
    countA: 3,
    countB: 4,
    action: 'line',
    selectCount: 3,
    lineConstraints: ['fixed_ends'],
    selectConstraint: 'none',
    constraintK: 1,
    showProb: false,
  },
  {
    id: 'complement_comm',
    tagZh: '餘事法',
    tagEn: 'Complement',
    titleZh: '委員會至少 1 經理',
    titleEn: 'At Least 1 Manager',
    theme: 'office',
    countA: 4,
    countB: 5,
    action: 'select',
    selectCount: 4,
    lineConstraints: [],
    selectConstraint: 'at_least',
    constraintK: 1,
    showProb: true,
  },
  {
    id: 'select_assign',
    tagZh: '先選後排',
    tagEn: 'Select & Assign',
    titleZh: '選 1 師 2 生再分工',
    titleEn: '1 Teacher + 2 Students Roles',
    theme: 'school',
    countA: 3,
    countB: 5,
    action: 'selectArrange',
    selectCount: 3,
    lineConstraints: [],
    selectConstraint: 'exactly',
    constraintK: 1,
    showProb: false,
  },
  {
    id: 'circular',
    tagZh: '圓排列',
    tagEn: 'Circular',
    titleZh: '6 人圍坐圓桌',
    titleEn: '6 Around Circular Table',
    theme: 'school',
    countA: 2,
    countB: 4,
    action: 'circle',
    selectCount: 3,
    lineConstraints: [],
    selectConstraint: 'none',
    constraintK: 1,
    showProb: false,
  },
];

export default function ScenarioWizardTab({
  incomingPreset,
}: {
  incomingPreset?: { id: WizardPresetId; nonce: number };
}) {
  const { lang } = useLang();
  const tr = (zh: string, en: string) => (lang === 'zh' ? zh : en);

  const [themeKey, setThemeKey] = useState<ThemeKey>('school');
  const [countA, setCountA] = useState(3);
  const [countB, setCountB] = useState(4);
  const [action, setAction] = useState<ScenarioAction>('line');
  const [selectCount, setSelectCount] = useState(4);
  const [lineConstraints, setLineConstraints] = useState<LineConstraint[]>(['non_adjacent']);
  const [selectConstraint, setSelectConstraint] = useState<SelectConstraint>('at_least');
  const [constraintK, setConstraintK] = useState(1);
  const [showProb, setShowProb] = useState(false);
  const [activePresetId, setActivePresetId] = useState<WizardPresetId | null>('insertion');

  const applyPreset = (p: WizardPreset) => {
    setThemeKey(p.theme);
    setCountA(p.countA);
    setCountB(p.countB);
    setAction(p.action);
    setSelectCount(p.selectCount);
    setLineConstraints(p.lineConstraints);
    setSelectConstraint(p.selectConstraint);
    setConstraintK(p.constraintK);
    setShowProb(p.showProb);
    setActivePresetId(p.id);
  };

  useEffect(() => {
    if (incomingPreset?.id) {
      const found = WIZARD_PRESETS.find(p => p.id === incomingPreset.id);
      if (found) applyPreset(found);
    }
  }, [incomingPreset]);

  const theme = THEMES[themeKey];
  const total = countA + countB;
  const safeR = clampR(total, selectCount);

  const toggleLineConstraint = (c: LineConstraint) => {
    setActivePresetId(null);
    setLineConstraints(prev => {
      if (prev.includes(c)) return prev.filter(x => x !== c);
      // Avoid obvious mutually exclusive fixed-ends overlap unless user explicitly combines
      if (c === 'adjacent') return [...prev.filter(x => x !== 'non_adjacent'), c];
      if (c === 'non_adjacent') return [...prev.filter(x => x !== 'adjacent'), c];
      return [...prev, c];
    });
  };

  const solution = useMemo(
    () =>
      solveScenario(
        {
          countA,
          countB,
          action,
          selectCount: safeR,
          lineConstraints,
          selectConstraint,
          constraintK,
          nameAZh: theme.nameAZh,
          nameAEn: theme.nameAEn,
          nameBZh: theme.nameBZh,
          nameBEn: theme.nameBEn,
        },
        lang,
      ),
    [countA, countB, action, safeR, lineConstraints, selectConstraint, constraintK, theme, lang],
  );

  const intuition = useMemo(() => {
    if (action === 'circle') {
      return {
        body: tr(
          '圓形排列沒有起點與終點：把整個圓桌旋轉算同一種坐法。只要固定其中 1 人作參考點，餘下 (n−1) 人便化為直線排列 (n−1)!（註：圓排列屬 HKDSE 延伸學習）。',
          'A circular table has no fixed start/end: rotating everyone counts as the same seating. Anchor 1 person to reduce the rest to (n−1)! (enrichment topic).',
        ),
        formula: '(n - 1)!',
      };
    }
    if (action === 'line') {
      if (lineConstraints.includes('non_adjacent')) {
        return {
          body: tr(
            `插空法關鍵：先排無限制的 ${countB} 個${theme.nameBZh}，兩端連中間共產生 ${countB} + 1 = ${countB + 1} 個空位！記住不要漏算最左和最右兩個空位。`,
            `Insertion key: arrange the ${countB} unrestricted ${theme.nameBEn} items first to form ${countB} + 1 = ${countB + 1} gaps — never forget the two outer end gaps!`,
          ),
          formula: `B! \\times {}^{B+1}P_{A}`,
        };
      }
      if (lineConstraints.includes('adjacent')) {
        return {
          body: tr(
            `捆綁法兩步曲：先把 ${countA} 個${theme.nameAZh}綁成 1 個整體外排 (${countB}+1)!，再記得乘回捆綁內部的 ${countA}! —— 漏乘內部階乘是 DSE 最常見失分位！`,
            `Bundling two-step: tie ${countA} ${theme.nameAEn} into 1 super-unit for (${countB}+1)! outer orders, then ALWAYS multiply by ${countA}! internal orders.`,
          ),
          formula: '(B + 1)! \\times A!',
        };
      }
      if (lineConstraints.includes('fixed_ends') || lineConstraints.includes('fixed_head') || lineConstraints.includes('fixed_tail')) {
        return {
          body: tr(
            '「特殊位置優先」原則：先把有限制的位置（首位／尾位）填好，餘下沒有條件的空位便可以安心直接用階乘全排！',
            'Always fill constrained slots FIRST (ends/head/tail); once pinned, the remaining unrestricted items permute freely via factorial.',
          ),
          formula: '{}^{A}P_{2} \\times (n - 2)!',
        };
      }
      return {
        body: tr(
          '直線排隊時「每個位置都不同」，交換兩人就是新排法。空位法從左到右每填一位，可選人數減 1。',
          'In a line, every position is distinct so swapping two people yields a new outcome. Multiply descending choices slot by slot.',
        ),
        formula: '{}^{n}P_{n} = n!',
      };
    }
    if (selectConstraint === 'at_least') {
      return {
        body: tr(
          '遇到「至少 k 個」，用餘事法「總數 − 少於 k 個」往往只需減去 1 或 2 種情況，比逐一列舉更快捷穩妥！',
          'For "at least k", subtracting the complement (fewer than k) from the total usually requires just 1–2 terms and prevents missed cases.',
        ),
        formula: '{}^{n}C_{r} - \\sum_{i<k} {}^{A}C_{i}\\,{}^{B}C_{r-i}',
      };
    }
    if (action === 'selectArrange') {
      return {
        body: tr(
          '「先選後排」黃金法則：先用組合 C 控制各類人數，選出 r 人後，最後才統一乘 r! 分配不同職位，徹底杜絕重複計數！',
          'Golden "Select then Assign" rule: use combinations C to enforce group quotas first, then multiply by r! once at the end to assign roles.',
        ),
        formula: '{}^{A}C_{k} \\times {}^{B}C_{r-k} \\times r!',
      };
    }
    return {
      body: tr(
        '只選成員組成小組、不設職位分工時，次序不重要，用組合 C。組內成員選法相乘，不同人數情況相加。',
        'When forming a committee without distinct roles, order does not matter — use C. Multiply within a case; add across disjoint cases.',
      ),
      formula: '{}^{A}C_{k} \\times {}^{B}C_{r-k}',
    };
  }, [action, lineConstraints, selectConstraint, countA, countB, theme, lang]);

  const aLabel = tr(theme.nameAZh, theme.nameAEn);
  const bLabel = tr(theme.nameBZh, theme.nameBEn);

  const compGoodPct =
    solution.complementTotal && solution.complementTotal > 0n
      ? Number((solution.count * 10000n) / solution.complementTotal) / 100
      : 100;
  const compBadPct =
    solution.complementTotal && solution.complementTotal > 0n && solution.complementBad !== undefined
      ? Number((solution.complementBad * 10000n) / solution.complementTotal) / 100
      : 0;

  return (
    <div className="studio-two-col">
      {/* ── LEFT PANE: Unified Interactive Scenario Builder ── */}
      <section className="pane-left" aria-label={tr('情境精靈設定', 'Scenario wizard controls')}>
        {/* Presets */}
        <div className="panel-box">
          <div className="panel-label">
            <Sparkles size={13} /> {tr('DSE 經典題型預設', 'Classic HKDSE Scenarios')}
          </div>
          <div className="preset-grid">
            {WIZARD_PRESETS.map(p => (
              <button
                key={p.id}
                type="button"
                className={`preset-card ${activePresetId === p.id ? 'active' : ''}`}
                onClick={() => applyPreset(p)}
              >
                <div className="preset-top">
                  <strong>{tr(p.titleZh, p.titleEn)}</strong>
                  <span className="preset-tag">{tr(p.tagZh, p.tagEn)}</span>
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Context Theme & Counts */}
        <div className="panel-box">
          <div className="panel-label">{tr('1. 故事主題與兩類人數', '1. Story Theme & Group Counts')}</div>
          <div className="theme-pill-row">
            {(Object.values(THEMES) as ThemeDef[]).map(th => (
              <button
                key={th.id}
                type="button"
                className={`theme-pill ${themeKey === th.id ? 'active' : ''}`}
                onClick={() => { setThemeKey(th.id); setActivePresetId(null); }}
              >
                <span>{th.emojiA}{th.emojiB}</span> {tr(th.titleZh, th.titleEn)}
              </button>
            ))}
          </div>

          <div className="stepper-grid">
            <div className="stepper-card">
              <div className="stepper-label">
                <span>{theme.emojiA}</span> {aLabel} (A)
              </div>
              <div className="stepper-controls">
                <button
                  type="button"
                  onClick={() => { setCountA(v => Math.max(0, v - 1)); setActivePresetId(null); }}
                  aria-label="Decrease A"
                >−</button>
                <span className="stepper-val">{countA}</span>
                <button
                  type="button"
                  onClick={() => { setCountA(v => Math.min(15, v + 1)); setActivePresetId(null); }}
                  aria-label="Increase A"
                >+</button>
              </div>
            </div>

            <div className="stepper-card">
              <div className="stepper-label">
                <span>{theme.emojiB}</span> {bLabel} (B)
              </div>
              <div className="stepper-controls">
                <button
                  type="button"
                  onClick={() => { setCountB(v => Math.max(0, v - 1)); setActivePresetId(null); }}
                  aria-label="Decrease B"
                >−</button>
                <span className="stepper-val">{countB}</span>
                <button
                  type="button"
                  onClick={() => { setCountB(v => Math.min(15, v + 1)); setActivePresetId(null); }}
                  aria-label="Increase B"
                >+</button>
              </div>
            </div>
          </div>
        </div>

        {/* Action & Rules */}
        <div className="panel-box">
          <div className="panel-label">{tr('2. 動作與限制條件', '2. Action & Constraints')}</div>
          <div className="action-pill-grid">
            {(
              [
                { id: 'line', zh: '直線排列 P', en: 'Line P' },
                { id: 'select', zh: '組合選取 C', en: 'Choose C' },
                { id: 'selectArrange', zh: '先選後排 C×P', en: 'Choose & Assign' },
                { id: 'circle', zh: '圓排列 (n-1)!', en: 'Circular' },
              ] as const
            ).map(a => (
              <button
                key={a.id}
                type="button"
                className={`action-pill ${action === a.id ? 'active' : ''}`}
                onClick={() => { setAction(a.id); setActivePresetId(null); }}
              >
                {tr(a.zh, a.en)}
              </button>
            ))}
          </div>

          {action === 'line' && (
            <div className="constraint-chip-grid">
              {(
                [
                  { id: 'adjacent', zh: '🔗 必須相鄰（捆綁法）', en: '🔗 Adjacent (Bundle)' },
                  { id: 'non_adjacent', zh: '↕️ 不能相鄰（插空法）', en: '↕️ Non-Adjacent (Gaps)' },
                  { id: 'fixed_ends', zh: '🔒 兩端皆 A', en: '🔒 A at Both Ends' },
                  { id: 'fixed_head', zh: '🥇 首位為 A', en: '🥇 A First' },
                  { id: 'fixed_tail', zh: '🏁 尾位為 A', en: '🏁 A Last' },
                ] as const
              ).map(c => {
                const active = lineConstraints.includes(c.id);
                return (
                  <button
                    key={c.id}
                    type="button"
                    className={`constraint-chip ${active ? 'active' : ''}`}
                    onClick={() => toggleLineConstraint(c.id)}
                  >
                    {tr(c.zh, c.en)}
                  </button>
                );
              })}
            </div>
          )}

          {(action === 'select' || action === 'selectArrange') && (
            <>
              <div className="slider-field" style={{ marginTop: 10 }}>
                <div className="slider-head">
                  <label htmlFor="wiz-r">{tr(`選取人數 r（0–${total}）`, `Selection size r (0–${total})`)}</label>
                  <span className="mono-badge">r = {safeR}</span>
                </div>
                <input
                  id="wiz-r"
                  type="range"
                  min={1}
                  max={Math.max(1, total)}
                  value={Math.max(1, safeR)}
                  onChange={e => { setSelectCount(Number(e.target.value)); setActivePresetId(null); }}
                  className="studio-range"
                />
              </div>

              <div className="constraint-chip-grid">
                {(
                  [
                    { id: 'none', zh: '無限制', en: 'No rule' },
                    { id: 'at_least', zh: '✂️ 至少 k（餘事法）', en: '✂️ At least k' },
                    { id: 'exactly', zh: '🎯 恰好 k', en: '🎯 Exactly k' },
                    { id: 'at_most', zh: '📊 至多 k', en: '📊 At most k' },
                  ] as const
                ).map(sc => (
                  <button
                    key={sc.id}
                    type="button"
                    className={`constraint-chip ${selectConstraint === sc.id ? 'active' : ''}`}
                    onClick={() => { setSelectConstraint(sc.id); setActivePresetId(null); }}
                  >
                    {tr(sc.zh, sc.en)}
                  </button>
                ))}
              </div>

              {selectConstraint !== 'none' && (
                <div className="inline-k-row">
                  <span>
                    {selectConstraint === 'at_least'
                      ? tr(`至少選 k 個${aLabel}：`, `At least k ${aLabel}:`)
                      : selectConstraint === 'exactly'
                        ? tr(`恰好選 k 個${aLabel}：`, `Exactly k ${aLabel}:`)
                        : tr(`至多選 k 個${aLabel}：`, `At most k ${aLabel}:`)}
                  </span>
                  <div className="stepper-controls">
                    <button
                      type="button"
                      onClick={() => setConstraintK(v => Math.max(selectConstraint === 'at_least' ? 1 : 0, v - 1))}
                    >−</button>
                    <span className="stepper-val">{constraintK}</span>
                    <button
                      type="button"
                      onClick={() => setConstraintK(v => Math.min(Math.min(countA, safeR), v + 1))}
                    >+</button>
                  </div>
                </div>
              )}
            </>
          )}

          {action !== 'circle' && (
            <label className="prob-toggle-row">
              <input
                type="checkbox"
                checked={showProb}
                onChange={e => setShowProb(e.target.checked)}
              />
              <span>
                {tr('同時顯示隨機概率 P(E) = 有利數 ÷ 樣本空間', 'Also show exact probability P(E) = N(E) / N(Ω)')}
              </span>
            </label>
          )}
        </div>

        <IntuitionTip body={intuition.body} formula={intuition.formula} lang={lang} />
      </section>

      {/* ── RIGHT PANE: Visual Diagram + Exact Result + Steps ── */}
      <section className="pane-right" aria-label={tr('情境視覺推導與結果', 'Scenario visualization and result')}>
        {!solution.valid ? (
          <div className="error-banner" role="alert">
            <strong>{tr('條件不適用或有衝突', 'Constraint Conflict / Impossible Case')}</strong>
            <p>{solution.error}</p>
          </div>
        ) : (
          <>
            {/* Hero Result Card */}
            <div className="hero-result-card">
              <div className="hero-result-top">
                <div className="hero-badges">
                  <span className="badge-exact">{solution.methodBadge}</span>
                  <span className="badge-subtle">
                    {theme.emojiA} {countA} {aLabel} + {theme.emojiB} {countB} {bLabel}
                  </span>
                </div>
                <span className="hero-big-count">
                  {formatBigInt(solution.count)} <small>{tr('種', 'ways')}</small>
                </span>
              </div>

              <div className="hero-equation-scroll">
                <KatexRenderer display latex={solution.formulaLatex} />
              </div>

              {showProb && action !== 'circle' && (
                <div className="hero-prob-strip">
                  <div className="hero-prob-math">
                    <KatexRenderer
                      latex={`P(E) = \\frac{${formatBigIntLatex(solution.count)}}{${formatBigIntLatex(solution.sampleSpace)}} = ${rationalToLatex(solution.probability)}`}
                    />
                  </div>
                  <div className="hero-prob-meta">
                    <span>≈ {rationalToSmartDecimal(solution.probability, 5)}</span>
                    <strong>({rationalToPercent(solution.probability, 2)})</strong>
                  </div>
                </div>
              )}
            </div>

            {/* Matched Visual Diagram */}
            {action === 'circle' && (
              <CircularDiagramSVG
                countA={countA}
                countB={countB}
                emojiA={theme.emojiA}
                emojiB={theme.emojiB}
                lang={lang}
              />
            )}

            {action === 'line' && lineConstraints.includes('non_adjacent') && (
              <InsertionGapDiagram
                countA={countA}
                countB={countB}
                emojiA={theme.emojiA}
                emojiB={theme.emojiB}
                labelA={aLabel}
                labelB={bLabel}
                lang={lang}
              />
            )}

            {action === 'line' && lineConstraints.includes('adjacent') && !lineConstraints.includes('non_adjacent') && (
              <SlotFillingDiagram
                mode="bundle"
                n={total}
                r={total}
                countA={countA}
                countB={countB}
                emojiA={theme.emojiA}
                emojiB={theme.emojiB}
                labelA={aLabel}
                labelB={bLabel}
                lang={lang}
              />
            )}

            {action === 'line' &&
              !lineConstraints.includes('adjacent') &&
              !lineConstraints.includes('non_adjacent') && (
                <SlotFillingDiagram
                  mode={
                    lineConstraints.includes('fixed_ends')
                      ? 'fixed_ends'
                      : lineConstraints.includes('fixed_head')
                        ? 'fixed_head'
                        : lineConstraints.includes('fixed_tail')
                          ? 'fixed_tail'
                          : 'perm'
                  }
                  n={total}
                  r={total}
                  countA={countA}
                  countB={countB}
                  emojiA={theme.emojiA}
                  emojiB={theme.emojiB}
                  labelA={aLabel}
                  labelB={bLabel}
                  lang={lang}
                />
              )}

            {(action === 'select' || action === 'selectArrange') &&
              selectConstraint === 'at_least' &&
              solution.complementTotal !== undefined &&
              solution.complementBad !== undefined && (
                <ComplementBarDiagram
                  goodPct={compGoodPct}
                  badPct={compBadPct}
                  totalText={formatBigInt(solution.complementTotal)}
                  badText={formatBigInt(solution.complementBad)}
                  goodText={formatBigInt(solution.count)}
                  lang={lang}
                />
              )}

            {(action === 'select' || action === 'selectArrange') && selectConstraint !== 'at_least' && (
              <CombinationGridDiagram
                n={total}
                r={safeR}
                assignRoles={action === 'selectArrange'}
                cases={solution.cases}
                labelA={aLabel}
                labelB={bLabel}
                emojiA={theme.emojiA}
                emojiB={theme.emojiB}
                lang={lang}
              />
            )}

            {/* Color-Coded Step-by-Step Derivation */}
            <StepDerivationList steps={solution.steps} lang={lang} />
          </>
        )}
      </section>
    </div>
  );
}

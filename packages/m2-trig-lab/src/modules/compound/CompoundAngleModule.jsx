import { useState } from 'react';
import { useLang } from '../../i18n/LanguageContext.jsx';
import { PitfallCard, Segmented, StepNav, Toggle } from '../../components/ui/Panel.jsx';
import { Slider } from '../../components/ui/Slider.jsx';
import { Tex } from '../../components/ui/Math.jsx';
import { InspectorPane, IntuitionTip, KpiPill, StagePane, StudioGrid } from '../../components/ui/StudioLayout.jsx';
import { CompoundCanvas, isAcuteProof } from './CompoundCanvas.jsx';
import { MultipleAngleCanvas, multiplePair } from './MultipleAngleCanvas.jsx';
import { fmt } from '../../lib/format.js';
import { trigExact } from '../../lib/exact.js';

const DOUBLE_STEPS = [
  {
    zh: '① 把 B 換成 A',
    en: '① Replace B by A',
    tex: '\\sin(A+B)=\\sin A\\cos B+\\cos A\\sin B',
    noteZh: '二倍角不是新公式，而是複角公式在 B = A 時的特例。',
    noteEn: 'Double-angle formulae come directly from setting B = A in the compound-angle formulae.',
  },
  {
    zh: '② 正弦二倍角',
    en: '② Double-angle sine',
    tex: '\\sin 2A = 2\\sin A\\cos A',
    noteZh: '兩項 sin A cos A 相同合併成 2 sin A cos A。',
    noteEn: 'Both terms equal sin A cos A, combining to 2 sin A cos A.',
  },
  {
    zh: '③ 餘弦二倍角（三種形式）',
    en: '③ Double-angle cosine (three forms)',
    tex: '\\cos 2A = \\cos^2 A - \\sin^2 A = 1 - 2\\sin^2 A = 2\\cos^2 A - 1',
    noteZh: '由 cos²A + sin²A = 1 轉換。題目給 sin A 選 1−2sin²A；給 cos A 選 2cos²A−1。',
    noteEn: 'Pick 1−2sin²A when sin A is given, or 2cos²A−1 when cos A is given.',
  },
  {
    zh: '④ 正切二倍角',
    en: '④ Double-angle tangent',
    tex: '\\tan 2A = \\dfrac{2\\tan A}{1 - \\tan^2 A}',
    noteZh: '注意定義域：分母 1 − tan²A ≠ 0（排除 A = π/4 + kπ/2）及 tan A 有定義。',
    noteEn: 'Domain check: exclude both tan²A = 1 (A = π/4 + kπ/2) and tan A asymptotes.',
  },
];

const TRIPLE_STEPS = [
  {
    zh: '① 把 3A 拆成 2A + A',
    en: '① Split 3A into 2A + A',
    tex: '\\sin 3A = \\sin(2A+A) = \\sin 2A\\cos A + \\cos 2A\\sin A',
    noteZh: '降階策略：先拆成二倍角加單角，再代入二倍角公式。',
    noteEn: 'Reduce order by splitting 3A = 2A + A, then substitute double-angle identities.',
  },
  {
    zh: '② 代入二倍角並全化成 sin A',
    en: '② Substitute double angles in terms of sin A',
    tex: '= 2\\sin A(1-\\sin^2 A) + (1-2\\sin^2 A)\\sin A = 3\\sin A - 4\\sin^3 A',
    noteZh: '口訣「三正減四正三次」：A = 90° 快速驗證 3(1)−4(1) = −1 = sin 270°。',
    noteEn: 'Quick check at A = 90°: 3(1) − 4(1) = −1 = sin 270°.',
  },
  {
    zh: '③ 餘弦三倍角',
    en: '③ Triple-angle cosine',
    tex: '\\cos 3A = 4\\cos^3 A - 3\\cos A',
    noteZh: '係數 3 與 4 對調：「四餘三次減三餘」。',
    noteEn: 'Coefficients 3 and 4 swap places: 4 cos³A − 3 cos A.',
  },
  {
    zh: '④ 正切三倍角',
    en: '④ Triple-angle tangent',
    tex: '\\tan 3A = \\dfrac{3\\tan A - \\tan^3 A}{1 - 3\\tan^2 A}',
    noteZh: '定義域為 A ≠ π/6 + kπ/3（避免 3A = π/2 + kπ）。',
    noteEn: 'Domain: A ≠ π/6 + kπ/3 (avoiding 3A = π/2 + kπ).',
  },
];

const COMPOUND_PRESETS = [
  { a: 30, b: 15, op: '+', tagZh: '銳角 45°', tagEn: 'Acute 45°' },
  { a: 45, b: 30, op: '+', tagZh: '銳角 75°', tagEn: 'Acute 75°' },
  { a: 45, b: 30, op: '-', tagZh: '銳角差 15°', tagEn: 'Diff 15°' },
  { a: 210, b: 45, op: '+', tagZh: 'QIII 255°', tagEn: 'QIII 255°' },
  { a: 150, b: 45, op: '-', tagZh: 'QII 105°', tagEn: 'QII 105°' },
  { a: 300, b: 45, op: '+', tagZh: 'QIV 345°', tagEn: 'QIV 345°' },
];

function wrapParenIfNeg(tex) {
  return tex.startsWith('-') ? `\\left(${tex}\\right)` : tex;
}

export function CompoundAngleModule() {
  const { t, lang } = useLang();
  const [view, setView] = useState('compound');
  const [op, setOp] = useState('+');
  const [A, setA] = useState(45);
  const [B, setB] = useState(30);
  const [snap15, setSnap15] = useState(true);
  const [step, setStep] = useState(3);
  const [multFn, setMultFn] = useState('sin');
  const [multDeg, setMultDeg] = useState(30);
  const [tab, setTab] = useState('controls');

  const sign = op === '-' ? -1 : 1;
  const sumDeg = A + sign * B;
  const rad = (d) => (d * Math.PI) / 180;
  const acute = isAcuteProof(A, B, op);

  // Exact trig evaluations (verified via fixed Exact.toLatex!)
  const exSinSum = trigExact('sin', rad(sumDeg));
  const exCosSum = trigExact('cos', rad(sumDeg));
  const exTanSum = trigExact('tan', rad(sumDeg));
  const exSinA = trigExact('sin', rad(A));
  const exCosA = trigExact('cos', rad(A));
  const exSinB = trigExact('sin', rad(B));
  const exCosB = trigExact('cos', rad(B));
  const allSpecial = exSinA.special && exSinB.special;

  const lhsSin = Math.sin(rad(sumDeg));
  const rhsSin = Math.sin(rad(A)) * Math.cos(rad(B)) + sign * Math.cos(rad(A)) * Math.sin(rad(B));
  const lhsCos = Math.cos(rad(sumDeg));
  const rhsCos = Math.cos(rad(A)) * Math.cos(rad(B)) - sign * Math.sin(rad(A)) * Math.sin(rad(B));

  const compoundSteps =
    op === '+'
      ? [
          {
            zh: '① 建立直角三角形 OFP',
            en: '① Build right triangle OFP',
            tex: 'OP = 1,\\quad OF = \\cos B,\\quad FP = \\sin B',
            noteZh: '從 P 向角 A 的射線作垂線得垂足 F，斜邊 OP = 1。',
            noteEn: 'Drop perpendicular from P to ray A at foot F; hypotenuse OP = 1 gives OF = cos B, FP = sin B.',
          },
          {
            zh: '② 把 OF 投影到兩軸',
            en: '② Project OF onto the axes',
            tex: 'OS = \\cos A\\cos B,\\qquad FS = \\sin A\\cos B',
            noteZh: '藍色水平段 cos A cos B，琥珀色垂直段 sin A cos B。',
            noteEn: 'Blue horizontal cos A cos B; amber vertical sin A cos B.',
          },
          {
            zh: '③ 把 FP 投影到兩軸',
            en: '③ Project FP onto the axes',
            tex: 'FR = -\\sin A\\sin B,\\qquad PR = \\cos A\\sin B',
            noteZh: 'FP 垂直於 OF，逆時針轉 90° 後方向為 (−sin A, cos A)，紫色段向左減去 sin A sin B。',
            noteEn: 'FP is perpendicular to OF along (−sin A, cos A), shifting x by −sin A sin B (violet) and y by +cos A sin B (teal).',
          },
          {
            zh: '④ 拼合兩組投影得複角和公式',
            en: '④ Combine projections for A + B',
            tex: '\\cos(A+B)=\\cos A\\cos B-\\sin A\\sin B,\\\\ \\sin(A+B)=\\sin A\\cos B+\\cos A\\sin B',
            noteZh: 'cos 兩段相減，sin 兩段相加；任意角向量分解亦完全相同！',
            noteEn: 'Cosine subtracts the horizontal parts; sine adds the vertical parts — identical in all quadrants.',
          },
        ]
      : [
          {
            zh: '① 建立直角三角形 OFP（負旋轉 −B）',
            en: '① Build right triangle OFP (angle −B)',
            tex: 'OP = 1,\\quad OF = \\cos B,\\quad FP = \\sin B',
            noteZh: '從角 A 的射線順時針退回角 B 到點 P，垂足 F 仍滿足 OF = cos B。',
            noteEn: 'Rotate clockwise by B from ray A to P; foot F still has OF = cos B and FP = sin B.',
          },
          {
            zh: '② 把 OF 投影到兩軸',
            en: '② Project OF onto the axes',
            tex: 'OS = \\cos A\\cos B,\\qquad FS = \\sin A\\cos B',
            noteZh: '先到達基準點 F = (cos A cos B, sin A cos B)。',
            noteEn: 'Start from F = (cos A cos B, sin A cos B).',
          },
          {
            zh: '③ 順時針垂直段 FP 的投影',
            en: '③ Project clockwise perpendicular FP',
            tex: 'FR = +\\sin A\\sin B,\\qquad PR = -\\cos A\\sin B',
            noteZh: '順時針轉 90° 方向為 (+sin A, −cos A)：水平向右加 sin A sin B，垂直向下減 cos A sin B！',
            noteEn: 'Clockwise perpendicular direction is (+sin A, −cos A): x gains +sin A sin B, y drops by −cos A sin B.',
          },
          {
            zh: '④ 拼合得複角差公式',
            en: '④ Combine projections for A − B',
            tex: '\\cos(A-B)=\\cos A\\cos B+\\sin A\\sin B,\\\\ \\sin(A-B)=\\sin A\\cos B-\\cos A\\sin B',
            noteZh: '把 +B 換成 −B：cos 變加號，sin 變減號。',
            noteEn: 'Replacing +B by −B flips cosine to plus and sine to minus.',
          },
        ];

  const activeSteps = view === 'compound' ? compoundSteps : view === 'double' ? DOUBLE_STEPS : TRIPLE_STEPS;
  const pair = multiplePair(view === 'triple' ? 'triple' : 'double', multFn);
  const multRad = rad(multDeg);
  const multLhs = pair.lhs(multRad);
  const multRhs = pair.rhs(multRad);

  return (
    <StudioGrid>
      {/* Left: Visual Stage */}
      <StagePane
        header={
          <>
            <div className="flex flex-wrap items-center gap-1.5">
              <Segmented
                size="sm"
                value={view}
                onChange={(v) => {
                  setView(v);
                  setStep(v === 'compound' ? 3 : 0);
                }}
                options={[
                  { value: 'compound', label: t('複角 A±B', 'A ± B') },
                  { value: 'double', label: t('二倍角 2A', 'Double 2A') },
                  { value: 'triple', label: t('三倍角 3A', 'Triple 3A') },
                ]}
              />
              {view === 'compound' ? (
                <Segmented
                  size="sm"
                  value={op}
                  onChange={setOp}
                  options={[
                    { value: '+', label: 'A + B', color: '#0E7C7B' },
                    { value: '-', label: 'A − B', color: '#E4572E' },
                  ]}
                />
              ) : (
                <Segmented
                  size="sm"
                  value={multFn}
                  onChange={setMultFn}
                  options={[
                    { value: 'sin', label: 'sin', color: '#2563EB' },
                    { value: 'cos', label: 'cos', color: '#E4572E' },
                  ]}
                />
              )}
            </div>
            <StepNav
              step={Math.min(step, activeSteps.length - 1)}
              total={activeSteps.length}
              onPrev={() => setStep((s) => Math.max(0, s - 1))}
              onNext={() => setStep((s) => Math.min(activeSteps.length - 1, s + 1))}
              onReset={() => setStep(0)}
              resetLabel={t('重設', 'Reset')}
              prevLabel={t('上一步', 'Back')}
              nextLabel={t('下一步', 'Next')}
              doneLabel={t('完成', 'Done')}
            />
          </>
        }
        footer={
          view === 'compound' ? (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <KpiPill
                label={`sin(${A}° ${op === '+' ? '+' : '−'} ${B}°) = sin ${sumDeg}°`}
                value={
                  exSinSum.special && exSinSum.value ? (
                    <Tex tex={exSinSum.value.toLatex()} />
                  ) : (
                    fmt(lhsSin, 5)
                  )
                }
                sub={`LHS ${fmt(lhsSin, 4)} = RHS ${fmt(rhsSin, 4)} ✓`}
                color="#2563EB"
              />
              <KpiPill
                label={`cos(${A}° ${op === '+' ? '+' : '−'} ${B}°) = cos ${sumDeg}°`}
                value={
                  exCosSum.special && exCosSum.value ? (
                    <Tex tex={exCosSum.value.toLatex()} />
                  ) : (
                    fmt(lhsCos, 5)
                  )
                }
                sub={`LHS ${fmt(lhsCos, 4)} = RHS ${fmt(rhsCos, 4)} ✓`}
                color="#E4572E"
              />
              <KpiPill
                label={`tan(${sumDeg}°)`}
                value={
                  exTanSum.special ? (
                    exTanSum.value ? (
                      <Tex tex={exTanSum.value.toLatex()} />
                    ) : (
                      <span className="text-coral">{t('未定義', 'Undefined')}</span>
                    )
                  ) : Math.abs(lhsCos) < 1e-10 ? (
                    t('未定義', 'Undefined')
                  ) : (
                    fmt(lhsSin / lhsCos, 5)
                  )
                }
                sub={acute ? t('銳角矩形模式', 'Acute proof view') : t('任意角單位圓模式', 'General circle view')}
                color="#6D4AFF"
              />
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-2">
              <KpiPill label="LHS" value={fmt(multLhs, 6)} sub={pair.lhsTex.replace(/\\/g, '')} color="#2563EB" />
              <KpiPill label="RHS" value={fmt(multRhs, 6)} sub={pair.rhsTex.replace(/\\/g, '')} color="#E4572E" />
              <KpiPill
                label="|LHS − RHS|"
                value={Math.abs(multLhs - multRhs) < 1e-9 ? '0 ✓' : Math.abs(multLhs - multRhs).toExponential(2)}
                sub={`x = ${multDeg}°`}
                color="#0E7C7B"
              />
            </div>
          )
        }
      >
        {view === 'compound' ? (
          <CompoundCanvas Adeg={A} Bdeg={B} op={op} step={Math.min(step, 3)} lang={lang} />
        ) : (
          <MultipleAngleCanvas mode={view} fn={multFn} angle={multRad} lang={lang} />
        )}
      </StagePane>

      {/* Right: Tabbed Inspector */}
      <InspectorPane
        tabs={[
          { id: 'controls', label: t('控制與精確值', 'Controls'), dotColor: '#0E7C7B' },
          { id: 'steps', label: t('推導步驟', 'Steps'), badge: `${Math.min(step + 1, activeSteps.length)}/${activeSteps.length}`, dotColor: '#2563EB' },
          { id: 'pitfalls', label: t('公式與陷阱', 'Sheet & Traps'), dotColor: '#B45309' },
        ]}
        activeTab={tab}
        onTabChange={setTab}
      >
        {tab === 'controls' ? (
          view === 'compound' ? (
            <>
              <div className="rounded-lg border border-rule-soft bg-paper/70 px-3 py-2 text-center text-[12px]">
                <Tex
                  tex={
                    op === '+'
                      ? '\\sin(A+B)=\\sin A\\cos B+\\cos A\\sin B'
                      : '\\sin(A-B)=\\sin A\\cos B-\\cos A\\sin B'
                  }
                />
                <div className="mt-1">
                  <Tex
                    tex={
                      op === '+'
                        ? '\\cos(A+B)=\\cos A\\cos B-\\sin A\\sin B'
                        : '\\cos(A-B)=\\cos A\\cos B+\\sin A\\sin B'
                    }
                  />
                </div>
              </div>

              <div className="space-y-2.5 rounded-lg border border-rule-soft bg-white p-2.5">
                <Slider
                  label={t('角度 A', 'Angle A')}
                  value={A}
                  min={-180}
                  max={360}
                  step={snap15 ? 15 : 1}
                  onChange={setA}
                  display={`${A}°`}
                  accent="#B45309"
                />
                <Slider
                  label={t('角度 B', 'Angle B')}
                  value={B}
                  min={-180}
                  max={360}
                  step={snap15 ? 15 : 1}
                  onChange={setB}
                  display={`${B}°`}
                  accent="#0E7C7B"
                />
                <div className="flex items-center justify-between pt-0.5">
                  <Toggle checked={snap15} onChange={setSnap15} label={t('吸附 15° 特殊角', 'Snap 15° special')} color="#0E7C7B" compact />
                  <span className="num text-[10.5px] font-semibold text-ink">
                    A {op === '+' ? '+' : '−'} B = {sumDeg}°
                  </span>
                </div>
              </div>

              {/* Presets */}
              <div>
                <div className="eyebrow mb-1 text-[8.5px]">{t('精選組合（含銳角與任意象限）', 'Curated Presets')}</div>
                <div className="grid grid-cols-2 gap-1">
                  {COMPOUND_PRESETS.map((p) => {
                    const active = A === p.a && B === p.b && op === p.op;
                    return (
                      <button
                        key={`${p.a}${p.op}${p.b}`}
                        type="button"
                        onClick={() => {
                          setA(p.a);
                          setB(p.b);
                          setOp(p.op);
                        }}
                        className={`rounded-md border px-2 py-1 text-left text-[10px] transition-colors ${
                          active
                            ? 'border-signal bg-signal text-white'
                            : 'border-rule bg-white text-graphite hover:border-signal/40 hover:text-signal'
                        }`}
                      >
                        <span className="num font-semibold">
                          {p.a}°{p.op === '+' ? '+' : '−'}
                          {p.b}°
                        </span>
                        <span className={`ml-1 ${active ? 'text-white/80' : 'text-mute'}`}>{t(p.tagZh, p.tagEn)}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Exact Substitution Verification Card */}
              {allSpecial && exSinA.value && exCosA.value && exSinB.value && exCosB.value && exSinSum.value && exCosSum.value ? (
                <div className="rounded-lg border border-signal/30 bg-signal-soft/30 p-2.5 space-y-1.5">
                  <div className="eyebrow text-[8.5px] text-signal">
                    {t('精確根式展開驗證', 'Exact Radical Expansion')}
                  </div>
                  <div className="overflow-x-auto text-[11px]">
                    <Tex
                      tex={`\\sin(${A}^\\circ ${op} ${B}^\\circ) = ${wrapParenIfNeg(exSinA.value.toLatex())}${wrapParenIfNeg(exCosB.value.toLatex())} ${op} ${wrapParenIfNeg(exCosA.value.toLatex())}${wrapParenIfNeg(exSinB.value.toLatex())} = ${exSinSum.value.toLatex()}`}
                    />
                  </div>
                  <div className="overflow-x-auto text-[11px]">
                    <Tex
                      tex={`\\cos(${A}^\\circ ${op} ${B}^\\circ) = ${wrapParenIfNeg(exCosA.value.toLatex())}${wrapParenIfNeg(exCosB.value.toLatex())} ${op === '+' ? '-' : '+'} ${wrapParenIfNeg(exSinA.value.toLatex())}${wrapParenIfNeg(exSinB.value.toLatex())} = ${exCosSum.value.toLatex()}`}
                    />
                  </div>
                </div>
              ) : null}

              <IntuitionTip title={t('為甚麼任意角都成立？', 'Why it works for ALL angles')}>
                {acute
                  ? t(
                      '目前角度在第一象限，圖中直接用矩形對邊相等證明。試試把 A 拖超過 90°（如 210° + 45° = 255°），畫布會自動切換成單位圓向量正交分解！',
                      'Angles are acute, showing the rectangle proof. Drag A past 90° (e.g. 210° + 45° = 255°) to see the general-angle unit-circle vector decomposition!',
                    )
                  : t(
                      '任意角向量分解：任何角度 P 都可沿單位向量 u_A 與垂直向量 u_A⊥ 寫成 (cos B)u_A ± (sin B)u_A⊥，因此複角公式在全部四個象限與負角均嚴格成立！',
                      'General vector proof: decomposing u_(A±B) along u_A and its perpendicular u_A⊥ proves the exact same compound-angle formulae in every quadrant!',
                    )}
              </IntuitionTip>
            </>
          ) : (
            <>
              <div className="rounded-lg border border-rule-soft bg-paper/70 px-3 py-2 text-center text-[13px]">
                <Tex tex={`${pair.lhsTex} = ${pair.rhsTex}`} />
              </div>
              <div className="rounded-lg border border-rule-soft bg-white p-2.5">
                <Slider
                  label={t('測試角度 x', 'Test angle x')}
                  value={multDeg}
                  min={-180}
                  max={180}
                  step={15}
                  onChange={setMultDeg}
                  display={`${multDeg}°`}
                  accent="#0E7C7B"
                />
              </div>
              <IntuitionTip title={t('視覺核對技巧', 'Visual Check Tip')} tone="blue">
                {t(
                  '圖中藍實線是左邊（倍角），橙虛線是右邊（多項式展開）。兩條線完全重疊，代表對任意實數 x 皆恆等！切換到「推導步驟」看完整證明。',
                  'Blue solid = LHS, coral dashed = RHS. Complete overlap verifies the identity for all real x. Switch to the Steps tab for the derivation.',
                )}
              </IntuitionTip>
            </>
          )
        ) : tab === 'steps' ? (
          <div className="space-y-1.5">
            {activeSteps.map((s, i) => {
              const curStep = Math.min(step, activeSteps.length - 1);
              const current = i === curStep;
              const done = i < curStep;
              return (
                <button
                  key={i}
                  type="button"
                  onClick={() => setStep(i)}
                  className={`w-full rounded-lg border p-2.5 text-left transition-all ${
                    current
                      ? 'border-signal/60 bg-signal-soft/45 shadow-xs'
                      : done
                        ? 'border-rule bg-white'
                        : 'border-dashed border-rule bg-paper/45 opacity-65 hover:opacity-100'
                  }`}
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <h4 className="text-[11.5px] font-semibold text-ink">{t(s.zh, s.en)}</h4>
                    <span className="num text-[8.5px] text-mute">
                      {i + 1}/{activeSteps.length}
                    </span>
                  </div>
                  <div className="mt-1 overflow-x-auto rounded bg-white/80 px-2 py-1 text-[11.5px]">
                    <Tex tex={s.tex} />
                  </div>
                  <p className="mt-1 text-[10.5px] leading-relaxed text-graphite">{t(s.noteZh, s.noteEn)}</p>
                </button>
              );
            })}
          </div>
        ) : (
          <>
            <div className="rounded-lg border border-rule bg-white p-2.5 space-y-1.5">
              <div className="eyebrow text-[8.5px]">{t('複角與倍角總表', 'Formula Reference')}</div>
              <div className="space-y-1 overflow-x-auto text-[11.5px]">
                <div><Tex tex="\sin(A\pm B) = \sin A\cos B \pm \cos A\sin B" /></div>
                <div><Tex tex="\cos(A\pm B) = \cos A\cos B \mp \sin A\sin B" /></div>
                <div><Tex tex="\tan(A\pm B) = \dfrac{\tan A \pm \tan B}{1 \mp \tan A\tan B}" /></div>
                <div><Tex tex="\sin 2A = 2\sin A\cos A,\quad \sin 3A = 3\sin A - 4\sin^3 A" /></div>
                <div><Tex tex="\cos 2A = 2\cos^2 A - 1 = 1 - 2\sin^2 A,\quad \cos 3A = 4\cos^3 A - 3\cos A" /></div>
              </div>
            </div>
            <PitfallCard
              title={t('DSE 常犯錯誤', 'HKDSE Exam Pitfalls')}
              items={[
                t(
                  '餘弦複角正負號相反：cos(A + B) 是減號，cos(A − B) 是加號，絕不可寫成 sin A + sin B 的線性展開！',
                  'Opposite sign in cosine: cos(A + B) has a minus, cos(A − B) has a plus.',
                ),
                t(
                  'sin 3A 與 cos 3A 係數倒轉：記住 sin 3A = 3sinA − 4sin³A，cos 3A = 4cos³A − 3cosA。',
                  'Swapping 3 and 4 in triple angles: sin 3A = 3sinA − 4sin³A, while cos 3A = 4cos³A − 3cosA.',
                ),
                t(
                  '正切倍角／複角分母負號與定義域：tan(A+B) 分母是 1 − tanA tanB，需避開分母為零的角度。',
                  'Sign and domain of tangent: tan(A+B) has 1 − tanA tanB in the denominator; exclude undefined angles.',
                ),
              ]}
            />
          </>
        )}
      </InspectorPane>
    </StudioGrid>
  );
}

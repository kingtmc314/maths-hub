import { useState } from 'react';
import { useLang } from '../../i18n/LanguageContext.jsx';
import { PitfallCard, Segmented, Toggle } from '../../components/ui/Panel.jsx';
import { NumberField, Slider } from '../../components/ui/Slider.jsx';
import { Tex } from '../../components/ui/Math.jsx';
import { InspectorPane, IntuitionTip, StagePane, StudioGrid } from '../../components/ui/StudioLayout.jsx';
import { ExamCanvas } from './ExamCanvas.jsx';
import { solveLinearTrig, solveQuadraticTrig, valLatex } from './trigSolver.js';
import { fmt } from '../../lib/format.js';

const LINEAR_PRESETS = [
  { id: '345', label: '3sin + 4cos = 2.5', a: 3, b: 4, c: 2.5 },
  { id: 'q2', label: '−sin + √3 cos = 1', a: -1, b: Math.sqrt(3), c: 1 },
  { id: 'q4', label: 'sin − cos = 1', a: 1, b: -1, c: 1 },
  { id: 'q3', label: '−√3 sin − cos = 1', a: -Math.sqrt(3), b: -1, c: 1 },
  { id: 'nosol', label: '3sin + 4cos = 6 (無解)', a: 3, b: 4, c: 6 },
];

const QUAD_PRESETS = [
  { id: '4roots', label: '2cos²x + sinx − 2 = 0', sub: 'cos2', a: 2, b: 1, c: -2 },
  { id: 'dse', label: '2cos²x + 3sinx − 3 = 0', sub: 'cos2', a: 2, b: 3, c: -3 },
  { id: 'reject', label: '2cos²x − 5sinx − 4 = 0', sub: 'cos2', a: 2, b: -5, c: -4 },
  { id: 'sin2', label: '2sin²x − cosx − 1 = 0', sub: 'sin2', a: 2, b: -1, c: -1 },
  { id: 'nosol', label: 'cos²x + 2sinx + 3 = 0', sub: 'cos2', a: 1, b: 2, c: 3 },
];

const SURD_CHIPS = [
  { label: '−√3', val: -Math.sqrt(3) },
  { label: '−√2', val: -Math.SQRT2 },
  { label: '√2', val: Math.SQRT2 },
  { label: '√3', val: Math.sqrt(3) },
];

export function TrigEquationSolver({ topSwitcher }) {
  const { t, lang } = useLang();
  const [eqType, setEqType] = useState('linear'); // 'linear' | 'cos2' | 'sin2'
  const [a, setA] = useState(3);
  const [b, setB] = useState(4);
  const [c, setC] = useState(2.5);
  const [unit, setUnit] = useState('rad'); // 'rad' | 'deg'
  const [include2Pi, setInclude2Pi] = useState(false);
  const [focusIdx, setFocusIdx] = useState(0);
  const [tab, setTab] = useState('steps');

  const isLinear = eqType === 'linear';
  const result = isLinear
    ? solveLinearTrig(a, b, c, { include2Pi })
    : solveQuadraticTrig(a, b, c, { subtype: eqType, include2Pi });

  const switchType = (next) => {
    setEqType(next);
    setFocusIdx(0);
    if (next === 'linear') {
      setA(3);
      setB(4);
      setC(2.5);
    } else if (next === 'cos2') {
      setA(2);
      setB(1);
      setC(-2);
    } else {
      setA(2);
      setB(-1);
      setC(-1);
    }
  };

  return (
    <StudioGrid>
      <StagePane
        header={
          <>
            <div className="flex flex-wrap items-center gap-1.5">
              {topSwitcher}
              <Segmented
                size="sm"
                value={eqType}
                onChange={switchType}
                options={[
                  { value: 'linear', label: 'a sin + b cos = c', color: '#0E7C7B' },
                  { value: 'cos2', label: 'a cos² + b sin + c = 0', color: '#2563EB' },
                  { value: 'sin2', label: 'a sin² + b cos + c = 0', color: '#6D4AFF' },
                ]}
              />
            </div>
            <div className="flex items-center gap-1.5">
              <Segmented
                size="sm"
                value={unit}
                onChange={setUnit}
                options={[
                  { value: 'rad', label: include2Pi ? '[0, 2π]' : '[0, 2π)' },
                  { value: 'deg', label: include2Pi ? '[0°, 360°]' : '[0°, 360°)' },
                ]}
              />
            </div>
          </>
        }
        footer={
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="eyebrow text-[8.5px]">{t('實數解', 'Solutions')}</span>
                {result.status === 'no-solution' ? (
                  <span className="rounded-md border border-coral/40 bg-coral/10 px-2 py-0.5 text-[11px] font-semibold text-coral">
                    {t('無實數解 (No real solution)', 'No real solution (∅)')}
                  </span>
                ) : result.status === 'identity' ? (
                  <span className="rounded-md border border-signal/40 bg-signal-soft/50 px-2 py-0.5 text-[11px] font-semibold text-signal">
                    {t('恆等式：所有實數 x 皆成立', 'Identity: all real x')}
                  </span>
                ) : (
                  result.roots.map((r, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setFocusIdx(idx)}
                      className="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold transition-all"
                      style={{
                        borderColor: focusIdx === idx ? r.color : `${r.color}40`,
                        background: focusIdx === idx ? r.color : `${r.color}0E`,
                        color: focusIdx === idx ? '#fff' : r.color,
                      }}
                    >
                      <Tex tex={unit === 'deg' ? r.latexDeg : r.latexRad} />
                      <span className={`num text-[9.5px] ${focusIdx === idx ? 'text-white/80' : 'text-graphite'}`}>
                        ({unit === 'deg' ? r.radLabel : r.degText})
                      </span>
                    </button>
                  ))
                )}
              </div>
              {isLinear && result.R > 1e-9 ? (
                <span className="num text-[10px] text-graphite">
                  R = <Tex tex={result.RTex} /> · α ≈ {fmt(result.alphaDeg, 1)}° ({result.quadrant.key})
                </span>
              ) : null}
            </div>
          </div>
        }
      >
        <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-rule-soft bg-paper/65 px-2.5 py-1.5">
          <div className="overflow-x-auto text-[13px] font-semibold text-ink">
            <Tex tex={result.eqTex} />
          </div>
          {result.status === 'solved' && result.roots[focusIdx] ? (
            <span className="num text-[10px] text-signal">
              ✓ |f(x{focusIdx + 1})| = {result.roots[focusIdx].residual.toExponential(1)}
            </span>
          ) : null}
        </div>
        <ExamCanvas
          kind={isLinear ? 'solver-linear' : 'solver-quad'}
          a={a}
          b={b}
          c={c}
          subtype={eqType}
          result={result}
          unit={unit}
          focusIdx={focusIdx}
          lang={lang}
        />
      </StagePane>

      <InspectorPane
        tabs={[
          { id: 'controls', label: t('係數輸入', 'Equation'), dotColor: '#0E7C7B' },
          { id: 'steps', label: t('逐步推導', 'Steps'), badge: result.steps.length, dotColor: '#2563EB' },
          { id: 'pitfalls', label: t('陷阱', 'Pitfalls'), dotColor: '#B45309' },
        ]}
        activeTab={tab}
        onTabChange={setTab}
      >
        {tab === 'controls' ? (
          <>
            <div className="space-y-2 rounded-lg border border-rule-soft bg-white p-2.5">
              {/* a */}
              <div>
                <Slider label="a" value={a} min={-6} max={6} step={0.5} onChange={setA} display={fmt(a, 3)} accent="#2563EB" />
                <div className="mt-1 flex items-center justify-between gap-1">
                  <div className="flex gap-1">
                    {SURD_CHIPS.map((s) => (
                      <button
                        key={s.label}
                        type="button"
                        onClick={() => setA(s.val)}
                        className="num rounded border border-rule bg-paper/70 px-1.5 py-0.5 text-[9.5px] text-graphite hover:border-blue hover:text-blue"
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>
                  <div className="w-[118px]">
                    <NumberField label="a=" value={Number(a.toFixed(4))} onChange={setA} min={-20} max={20} step={0.1} accent="#2563EB" />
                  </div>
                </div>
              </div>

              {/* b */}
              <div className="border-t border-rule-soft pt-2">
                <Slider label="b" value={b} min={-6} max={6} step={0.5} onChange={setB} display={fmt(b, 3)} accent="#E4572E" />
                <div className="mt-1 flex items-center justify-between gap-1">
                  <div className="flex gap-1">
                    {SURD_CHIPS.map((s) => (
                      <button
                        key={s.label}
                        type="button"
                        onClick={() => setB(s.val)}
                        className="num rounded border border-rule bg-paper/70 px-1.5 py-0.5 text-[9.5px] text-graphite hover:border-coral hover:text-coral"
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>
                  <div className="w-[118px]">
                    <NumberField label="b=" value={Number(b.toFixed(4))} onChange={setB} min={-20} max={20} step={0.1} accent="#E4572E" />
                  </div>
                </div>
              </div>

              {/* c */}
              <div className="border-t border-rule-soft pt-2">
                <Slider label="c" value={c} min={-8} max={8} step={0.5} onChange={setC} display={fmt(c, 3)} accent="#6D4AFF" />
                <div className="mt-1 flex items-center justify-between gap-2">
                  <Toggle checked={include2Pi} onChange={setInclude2Pi} label={t('包含端點 2π', 'Include 2π')} color="#0E7C7B" compact />
                  <div className="w-[118px]">
                    <NumberField label="c=" value={Number(c.toFixed(4))} onChange={setC} min={-20} max={20} step={0.1} accent="#6D4AFF" />
                  </div>
                </div>
              </div>
            </div>

            {/* Presets */}
            <div>
              <div className="eyebrow mb-1 text-[8.5px]">{t('HKDSE M2 經典題型預設', 'Curated HKDSE Presets')}</div>
              <div className="flex flex-wrap gap-1">
                {(isLinear ? LINEAR_PRESETS : QUAD_PRESETS).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      if (p.sub) setEqType(p.sub);
                      setA(p.a);
                      setB(p.b);
                      setC(p.c);
                      setFocusIdx(0);
                    }}
                    className="num rounded-md border border-rule bg-white px-2 py-1 text-[10px] font-medium text-graphite transition-colors hover:border-signal/50 hover:text-signal"
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            <IntuitionTip title={t('求解核心思維', 'Core Solving Strategy')} tone={isLinear ? 'teal' : 'blue'}>
              {isLinear
                ? t(
                    '遇到 a sin x + b cos x = c，立刻化成 R sin(x + α) = c！先看 |c| ≤ R 判斷有冇解，再用 (a, b) 的象限定出 α，絕不平方兩邊（平方會產生增根）！',
                    'For a sin x + b cos x = c, rewrite as R sin(x + α) = c. Check |c| ≤ R first and fix α by (a, b)’s quadrant — never square both sides (that creates extraneous roots).',
                  )
                : t(
                    '遇到平方項加一次項，用 cos²x + sin²x = 1 把平方項換成跟一次項相同的函數，再設 u 解二次方程，最後切記篩除 |u| > 1 的無效根！',
                    'Convert the squared term using sin²x + cos²x = 1 to match the linear term, solve the quadratic in u, and explicitly reject any root with |u| > 1.',
                  )}
            </IntuitionTip>
          </>
        ) : tab === 'steps' ? (
          <>
            <div className="space-y-1.5">
              {result.steps.map((s, idx) => (
                <div key={idx} className="rounded-lg border border-rule bg-white p-2.5">
                  <div className="flex items-baseline justify-between gap-2">
                    <h4 className="text-[11.5px] font-semibold text-ink">{t(s.zh, s.en)}</h4>
                    <span className="num text-[8.5px] text-mute">
                      {idx + 1}/{result.steps.length}
                    </span>
                  </div>
                  <div className="mt-1 overflow-x-auto rounded bg-paper/75 px-2 py-1 text-[11.5px]">
                    <Tex tex={s.tex} />
                  </div>
                  <p className="mt-1 text-[10.5px] leading-relaxed text-graphite">{t(s.noteZh, s.noteEn)}</p>
                </div>
              ))}
            </div>
            {!isLinear && result.uBranches && result.uBranches.length > 0 ? (
              <div className="rounded-lg border border-rule-soft bg-paper/60 p-2 space-y-1">
                <div className="eyebrow text-[8.5px]">{t('分支值域檢查', 'Branch Range Check')}</div>
                {result.uBranches.map((br, i) => (
                  <div key={i} className="flex items-center justify-between text-[10.5px]">
                    <span className="font-semibold" style={{ color: br.valid ? br.color : '#8B9AA0' }}>
                      <Tex tex={`${eqType === 'cos2' ? '\\sin x' : '\\cos x'} = ${br.uTex}`} />
                    </span>
                    <span className={`num text-[10px] font-semibold ${br.valid ? 'text-signal' : 'text-coral'}`}>
                      {br.valid ? t('有效 (|u| ≤ 1) ✓', 'Valid ✓') : t('捨去 (|u| > 1) ✗', 'Rejected ✗')}
                    </span>
                  </div>
                ))}
              </div>
            ) : null}
          </>
        ) : (
          <PitfallCard
            title={t('解三角方程考評局常犯錯誤', 'Trig Equation Exam Pitfalls')}
            items={
              isLinear
                ? [
                    t(
                      '兩邊平方來解 a sin x + b cos x = c：平方會混入負號分支的增根！標準做法永遠是輔角公式 R sin(x + α)。',
                      'Squaring both sides of a sin x + b cos x = c introduces extraneous roots. Always use the auxiliary angle method.',
                    ),
                    t(
                      '忘記判斷 (a, b) 的象限：例如 −sin x + √3 cos x 中 a < 0, b > 0，α 在第二象限 (120°)，不是 −60°！',
                      'Ignoring quadrant of (a, b): for −sin x + √3 cos x, a < 0 and b > 0 place α in Quadrant II (120°), not −60°.',
                    ),
                    t(
                      '未檢查 |c| > R 就盲目按計算機，或在範圍平移後漏掉加 2π 回到 [0, 2π) 的根！',
                      'Forgetting to shift x = β − α back into [0, 2π) by adding 2π when β − α < 0.',
                    ),
                  ]
                : [
                    t(
                      '未明確寫出「|u| > 1，捨去 (rejected)」：HKDSE M2 評分標準要求明示捨去理由。',
                      'Failing to state "rejected since |sin x| ≤ 1" — HKDSE marking schemes award a method mark for this.',
                    ),
                    t(
                      '解 sin x = k 時只寫主值 arcsin(k)，漏了第二象限分支 π − arcsin(k)！',
                      'Stopping at the principal arcsin(k) and missing the second branch π − arcsin(k).',
                    ),
                    t(
                      '區間端點 [0, 2π) vs [0, 2π]：x = 0 是解時，要看題目是否包含 2π（360°）。',
                      'Endpoint check: when x = 0 is a root, check whether 2π (360°) is included in the given domain.',
                    ),
                  ]
            }
          />
        )}
      </InspectorPane>
    </StudioGrid>
  );
}

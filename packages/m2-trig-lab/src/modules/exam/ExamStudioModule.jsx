import { useState } from 'react';
import { useLang } from '../../i18n/LanguageContext.jsx';
import { PitfallCard, Segmented, StepNav } from '../../components/ui/Panel.jsx';
import { NumberField, Slider } from '../../components/ui/Slider.jsx';
import { Tex } from '../../components/ui/Math.jsx';
import { InspectorPane, IntuitionTip, KpiPill, StagePane, StudioGrid } from '../../components/ui/StudioLayout.jsx';
import { ExamCanvas } from './ExamCanvas.jsx';
import { IdentitySimulator } from './IdentitySimulator.jsx';
import { TrigEquationSolver } from './TrigEquationSolver.jsx';
import { hypotLatex, quadrantInfo, valLatex } from './trigSolver.js';
import { degOf, fmt } from '../../lib/format.js';
import { piLatex, piText } from '../../lib/exact.js';

const P = Math.PI;
const TAU = P * 2;

function StepList({ steps, step, setStep, t }) {
  return (
    <div className="space-y-1.5">
      {steps.map((s, i) => {
        const current = i === step;
        const done = i < step;
        return (
          <button
            key={i}
            type="button"
            onClick={() => setStep(i)}
            className={`w-full rounded-lg border p-2.5 text-left transition-all ${
              current
                ? 'border-signal/60 bg-signal-soft/45'
                : done
                  ? 'border-rule bg-white'
                  : 'border-dashed border-rule bg-paper/45 opacity-65 hover:opacity-100'
            }`}
          >
            <div className="flex items-baseline justify-between gap-2">
              <h4 className="text-[11.5px] font-semibold text-ink">{t(s.zh, s.en)}</h4>
              <span className="num text-[8.5px] text-mute">
                {i + 1}/{steps.length}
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
  );
}

/* ------------------------------------------------------------------ */
/* 1. Auxiliary Angle (ALL 4 QUADRANTS + SURDS + 100% DYNAMIC!)       */
/* ------------------------------------------------------------------ */
const AUX_PRESETS = [
  { id: '34', label: '3, 4 (QI)', a: 3, b: 4 },
  { id: '1s3', label: '1, √3 (QI)', a: 1, b: Math.sqrt(3) },
  { id: 'm11', label: '−1, 1 (QII)', a: -1, b: 1 },
  { id: 'm34', label: '−3, 4 (QII)', a: -3, b: 4 },
  { id: 'ms3m1', label: '−√3, −1 (QIII)', a: -Math.sqrt(3), b: -1 },
  { id: '3m4', label: '3, −4 (QIV)', a: 3, b: -4 },
];

const AUX_SURDS = [
  { label: '−√3', val: -Math.sqrt(3) },
  { label: '−√2', val: -Math.SQRT2 },
  { label: '√2', val: Math.SQRT2 },
  { label: '√3', val: Math.sqrt(3) },
];

function AuxiliaryProblem({ topSwitcher }) {
  const { t, lang } = useLang();
  const [step, setStep] = useState(4);
  const [a, setA] = useState(1);
  const [b, setB] = useState(Math.sqrt(3));
  const [focus, setFocus] = useState('max');
  const [tab, setTab] = useState('steps');

  const R = Math.hypot(a, b);
  const isZero = R < 1e-9;
  let alpha = isZero ? 0 : Math.atan2(b, a);
  if (alpha < -1e-12) alpha += TAU;
  if (Math.abs(alpha - TAU) < 1e-10 || Math.abs(alpha) < 1e-10) alpha = 0;

  const alphaDeg = degOf(alpha);
  const alphaPi = piLatex(alpha, 12, 1e-5);
  const quad = quadrantInfo(a, b);
  const refAngle = Math.abs(a) < 1e-10 ? P / 2 : Math.atan(Math.abs(b / a));
  const refDeg = degOf(refAngle);

  const xMax = ((P / 2 - alpha) % TAU + TAU) % TAU;
  const xMin = ((3 * P) / 2 - alpha + TAU) % TAU;

  const aTex = valLatex(a);
  const bTex = valLatex(b);
  const RTex = hypotLatex(a, b);
  const RApprox = Math.abs(R - Math.round(R)) > 1e-6 ? ` \\approx ${fmt(R, 4)}` : '';
  const eqLhsTex = `${Math.abs(a - 1) < 1e-9 ? '' : Math.abs(a + 1) < 1e-9 ? '-' : aTex}\\sin x ${b >= 0 ? '+' : '-'} ${Math.abs(Math.abs(b) - 1) < 1e-9 ? '' : valLatex(Math.abs(b))}\\cos x`;
  const alphaDispTex = alphaPi ? `${alphaPi} = ${fmt(alphaDeg, 1)}^\\circ` : `${fmt(alphaDeg, 2)}^\\circ \\approx ${fmt(alpha, 4)}\\text{ rad}`;

  const steps = isZero
    ? [
        {
          zh: '① 退化情況 a = b = 0',
          en: '① Degenerate case a = b = 0',
          tex: '0\\sin x + 0\\cos x \\equiv 0',
          noteZh: '當 a 與 b 同為 0 時，振幅 R = 0，輔角 α 無定義。請調動任一係數。',
          noteEn: 'When a = b = 0, amplitude R = 0 and α is undefined. Adjust either coefficient.',
        },
      ]
    : [
        {
          zh: '① 展開輔角目標式',
          en: '① Expand the auxiliary target form',
          tex: 'R\\sin(x+\\alpha) = (R\\cos\\alpha)\\sin x + (R\\sin\\alpha)\\cos x',
          noteZh: `把 R sin(x + α) 展開，與 ${fmt(a, 2)} sin x + ${fmt(b, 2)} cos x 逐項比對係數。`,
          noteEn: `Expand R sin(x + α) to match coefficients with ${fmt(a, 2)} sin x + ${fmt(b, 2)} cos x.`,
        },
        {
          zh: '② 對比係數（保留正負號！）',
          en: '② Match coefficients (keep signs!)',
          tex: `R\\cos\\alpha = ${aTex},\\qquad R\\sin\\alpha = ${bTex}`,
          noteZh: `cos α 與 a 同號（${a >= 0 ? '正' : '負'}），sin α 與 b 同號（${b >= 0 ? '正' : '負'}），直接鎖定 α 的象限！`,
          noteEn: `cos α takes the sign of a (${a >= 0 ? '+' : '−'}) and sin α takes the sign of b (${b >= 0 ? '+' : '−'}), pinning down the quadrant of α.`,
        },
        {
          zh: '③ 平方相加求振幅 R',
          en: '③ Square and add to compute R',
          tex: `R = \\sqrt{(${aTex})^2 + (${bTex})^2} = ${RTex}${RApprox}`,
          noteZh: `R 必須取正根（振幅 > 0）。當前係數給出 R = ${fmt(R, 4)}。`,
          noteEn: `Take the positive root for amplitude R > 0. With current coefficients, R = ${fmt(R, 4)}.`,
        },
        {
          zh: '④ 按象限定出輔角 α ∈ [0, 2π)',
          en: '④ Determine α ∈ [0, 2π) from quadrant',
          tex:
            Math.abs(a) < 1e-9
              ? `\\cos\\alpha = 0,\\;\\sin\\alpha = ${b > 0 ? '1' : '-1'} \\;\\Rightarrow\\; \\alpha = ${alphaDispTex}`
              : `\\tan\\alpha = \\frac{${bTex}}{${aTex}},\\;\\alpha_{\\text{ref}} \\approx ${fmt(refDeg, 2)}^\\circ \\;\\Rightarrow\\; \\alpha = ${alphaDispTex}`,
          noteZh: `(a, b) 位於${quad.zh}，所以從參考角 ${fmt(refDeg, 2)}° 轉換得 α = ${fmt(alphaDeg, 2)}°。`,
          noteEn: `(a, b) is in ${quad.en}, converting reference angle ${fmt(refDeg, 2)}° to α = ${fmt(alphaDeg, 2)}°.`,
        },
        {
          zh: '⑤ 讀出精確極值與出現位置',
          en: '⑤ Read off exact extrema & locations',
          tex: `\\max = ${RTex}\\text{ at }x \\approx ${piText(xMax, 12)},\\quad \\min = -${RTex}\\text{ at }x \\approx ${piText(xMin, 12)}`,
          noteZh: `合成波為 ${fmt(R, 3)} sin(x + ${fmt(alphaDeg, 1)}°)，最大值 = ${fmt(R, 4)}、最小值 = ${fmt(-R, 4)}，絕非 a + b = ${fmt(a + b, 3)}！`,
          noteEn: `Combined wave has max = ${fmt(R, 4)} and min = ${fmt(-R, 4)} — NEVER a + b = ${fmt(a + b, 3)}!`,
        },
      ];

  return (
    <StudioGrid>
      <StagePane
        header={
          <>
            <div className="flex flex-wrap items-center gap-1.5">{topSwitcher}</div>
            <div className="flex items-center gap-1.5">
              <Segmented
                size="sm"
                value={focus}
                onChange={setFocus}
                options={[
                  { value: 'max', label: t('看最大值', 'Max'), color: '#0E7C7B' },
                  { value: 'min', label: t('看最小值', 'Min'), color: '#E4572E' },
                ]}
              />
              <StepNav
                step={Math.min(step, steps.length - 1)}
                total={steps.length}
                onPrev={() => setStep((s) => Math.max(0, s - 1))}
                onNext={() => setStep((s) => Math.min(steps.length - 1, s + 1))}
                onReset={() => setStep(0)}
                resetLabel={t('重設', 'Reset')}
                prevLabel={t('上一步', 'Back')}
                nextLabel={t('下一步', 'Next')}
                doneLabel={t('完成', 'Done')}
              />
            </div>
          </>
        }
        footer={
          <div className="grid grid-cols-3 gap-2">
            <KpiPill
              label={t('振幅 R', 'Amplitude R')}
              value={isZero ? '0' : <Tex tex={RTex} />}
              sub={`≈ ${fmt(R, 4)}`}
              color="#0E7C7B"
            />
            <KpiPill
              label={t('輔角 α', 'Auxiliary α')}
              value={isZero ? '—' : alphaPi ? <Tex tex={alphaPi} /> : `${fmt(alphaDeg, 2)}°`}
              sub={`${fmt(alphaDeg, 1)}° · ${t(quad.zh, quad.en)}`}
              color={quad.color}
            />
            <KpiPill
              label={focus === 'max' ? t('最大值位置', 'Max at x') : t('最小值位置', 'Min at x')}
              value={isZero ? '—' : piText(focus === 'max' ? xMax : xMin, 12)}
              sub={isZero ? '—' : `${fmt(degOf(focus === 'max' ? xMax : xMin), 1)}°`}
              color="#6D4AFF"
            />
          </div>
        }
      >
        <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-rule-soft bg-paper/65 px-2.5 py-1.5">
          <div className="overflow-x-auto text-[12.5px] font-semibold">
            <Tex tex={isZero ? '0 = 0' : `${eqLhsTex} = ${RTex}\\sin\\!\\left(x + ${alphaPi || `${fmt(alphaDeg, 2)}^\\circ`}\\right)`} />
          </div>
          <span className="num rounded-full border px-2 py-0.5 text-[9.5px] font-bold" style={{ borderColor: `${quad.color}40`, color: quad.color, background: `${quad.color}10` }}>
            {t(quad.zh, quad.en)}
          </span>
        </div>
        <ExamCanvas kind="aux" a={a} b={b} focusPoint={focus} lang={lang} />
      </StagePane>

      <InspectorPane
        tabs={[
          { id: 'controls', label: t('係數 / 象限', 'Controls'), dotColor: '#2563EB' },
          { id: 'steps', label: t('推導步驟', 'Steps'), badge: steps.length, dotColor: '#0E7C7B' },
          { id: 'pitfalls', label: t('陷阱', 'Pitfalls'), dotColor: '#B45309' },
        ]}
        activeTab={tab}
        onTabChange={setTab}
      >
        {tab === 'controls' ? (
          <>
            <div className="space-y-2.5 rounded-lg border border-rule-soft bg-white p-2.5">
              <div>
                <Slider label="a (sin x 係數)" value={a} min={-8} max={8} step={0.5} onChange={setA} display={fmt(a, 3)} accent="#2563EB" />
                <div className="mt-1 flex items-center justify-between gap-1">
                  <div className="flex gap-1">
                    {AUX_SURDS.map((s) => (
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
                  <div className="w-[116px]">
                    <NumberField label="a=" value={Number(a.toFixed(4))} onChange={setA} min={-15} max={15} step={0.5} accent="#2563EB" />
                  </div>
                </div>
              </div>
              <div className="border-t border-rule-soft pt-2">
                <Slider label="b (cos x 係數)" value={b} min={-8} max={8} step={0.5} onChange={setB} display={fmt(b, 3)} accent="#E4572E" />
                <div className="mt-1 flex items-center justify-between gap-1">
                  <div className="flex gap-1">
                    {AUX_SURDS.map((s) => (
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
                  <div className="w-[116px]">
                    <NumberField label="b=" value={Number(b.toFixed(4))} onChange={setB} min={-15} max={15} step={0.5} accent="#E4572E" />
                  </div>
                </div>
              </div>
            </div>

            <div>
              <div className="eyebrow mb-1 text-[8.5px]">{t('四象限經典預設（含根式）', 'All-Quadrant Surd Presets')}</div>
              <div className="grid grid-cols-2 gap-1">
                {AUX_PRESETS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      setA(p.a);
                      setB(p.b);
                    }}
                    className={`num rounded-md border px-2 py-1 text-[10px] font-medium transition-colors ${
                      Math.abs(a - p.a) < 1e-6 && Math.abs(b - p.b) < 1e-6
                        ? 'border-signal bg-signal text-white'
                        : 'border-rule bg-white text-graphite hover:border-signal/50 hover:text-signal'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            <IntuitionTip title={t('右上角向量圖直覺', 'Corner Phasor Intuition')}>
              {t(
                '觀察畫布右上角的 (a, b) 向量小圖：向量長度就是振幅 R，向量與正 x 軸夾角就是輔角 α！只要看 (a, b) 落在哪個象限，永不會搞錯 α 的角度！',
                'Look at the mini (a, b) vector inset: its length is amplitude R and its angle from +x is α. Reading the quadrant of (a, b) prevents quadrant mistakes every time.',
              )}
            </IntuitionTip>
          </>
        ) : tab === 'steps' ? (
          <StepList steps={steps} step={Math.min(step, steps.length - 1)} setStep={setStep} t={t} />
        ) : (
          <PitfallCard
            title={t('輔角公式常犯錯誤', 'Auxiliary Angle Pitfalls')}
            items={[
              t('把最大值寫成 a + b：實際振幅是 R = √(a² + b²)，兩個波的波峰不會同時出現！', 'Writing max = a + b: the true amplitude is R = √(a² + b²) because sin and cos peak at different x.'),
              t('忽略 (a, b) 象限只按 tan⁻¹(b/a)：例如 (−√3, −1) 在第三象限，α = 210°，不是 30°！', 'Using tan⁻¹(b/a) blindly: (−√3, −1) is in QIII, so α = 210° (7π/6), NOT 30°!'),
              t('誤寫 R < 0：標準輔角形式規定 R > 0，負號交由 α 所在象限吸收。', 'Setting R < 0: keep R > 0 and let the quadrant of α absorb the signs.'),
            ]}
          />
        )}
      </InspectorPane>
    </StudioGrid>
  );
}

/* ------------------------------------------------------------------ */
/* 2. General Solution Classic                                        */
/* ------------------------------------------------------------------ */
function GeneralProblem({ topSwitcher }) {
  const { t, lang } = useLang();
  const [step, setStep] = useState(4);
  const [focus, setFocus] = useState('π/2');
  const [tab, setTab] = useState('steps');

  const steps = [
    {
      zh: '① 統一成 sin x',
      en: '① Reduce to sin x',
      tex: '\\cos^2x = 1 - \\sin^2x',
      noteZh: '用平方恆等式把 cos²x 換成 1 − sin²x。',
      noteEn: 'Eliminate cos²x using the Pythagorean identity.',
    },
    {
      zh: '② 整理成二次方程',
      en: '② Form quadratic in sin x',
      tex: '2(1-\\sin^2x)+3\\sin x-3=0\\;\\Rightarrow\\;2\\sin^2x-3\\sin x+1=0',
      noteZh: '移項整理成標準二次方程。',
      noteEn: 'Expand and collect terms on one side.',
    },
    {
      zh: '③ 因式分解',
      en: '③ Factorise',
      tex: '(2\\sin x - 1)(\\sin x - 1) = 0',
      noteZh: '兩個因式給出兩條分支：sin x = ½ 或 sin x = 1。',
      noteEn: 'Handle both factors: sin x = ½ or sin x = 1.',
    },
    {
      zh: '④ 在 [0, 2π) 解兩分支',
      en: '④ Solve on [0, 2π)',
      tex: 'x = \\tfrac{\\pi}{6},\\;\\tfrac{5\\pi}{6},\\;\\tfrac{\\pi}{2}',
      noteZh: 'sin x = ½ 在 I、II 象限各有一解；sin x = 1 得 x = π/2。',
      noteEn: 'Three distinct roots inside [0, 2π).',
    },
    {
      zh: '⑤ 寫出通解',
      en: '⑤ General solution',
      tex: 'x = n\\pi + (-1)^n\\tfrac{\\pi}{6},\\quad 2n\\pi + \\tfrac{\\pi}{2}\\quad (n\\in\\mathbb{Z})',
      noteZh: 'HKDSE 常用通解寫法，並檢查端點 2π 不在 [0, 2π) 內。',
      noteEn: 'Standard HKDSE general solution; note 2π is excluded.',
    },
  ];

  return (
    <StudioGrid>
      <StagePane
        header={
          <>
            <div className="flex flex-wrap items-center gap-1.5">{topSwitcher}</div>
            <StepNav
              step={step}
              total={steps.length}
              onPrev={() => setStep((s) => Math.max(0, s - 1))}
              onNext={() => setStep((s) => Math.min(steps.length - 1, s + 1))}
              onReset={() => setStep(0)}
              resetLabel={t('重設', 'Reset')}
              prevLabel={t('上一步', 'Back')}
              nextLabel={t('下一步', 'Next')}
              doneLabel={t('完成', 'Done')}
            />
          </>
        }
        footer={
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <span className="eyebrow text-[8.5px]">{t('高亮根', 'Inspect root')}</span>
              {['π/6', 'π/2', '5π/6'].map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setFocus(r)}
                  className={`num rounded border px-2 py-0.5 text-[10.5px] font-semibold ${
                    focus === r ? 'border-signal bg-signal text-white' : 'border-rule bg-white text-graphite'
                  }`}
                >
                  x = {r}
                </button>
              ))}
            </div>
            <span className="num text-[10.5px] font-semibold text-signal">f({focus}) = 0 ✓</span>
          </div>
        }
      >
        <div className="mb-1.5 rounded-lg border border-rule-soft bg-paper/65 px-2.5 py-1.5 text-[12.5px]">
          <Tex tex="2\cos^2x+3\sin x-3=0,\qquad 0\le x<2\pi" />
        </div>
        <ExamCanvas kind="general" focusRoot={focus} lang={lang} />
      </StagePane>

      <InspectorPane
        tabs={[
          { id: 'steps', label: t('解題步驟', 'Steps'), badge: steps.length, dotColor: '#0E7C7B' },
          { id: 'pitfalls', label: t('考評陷阱', 'Pitfalls'), dotColor: '#B45309' },
        ]}
        activeTab={tab}
        onTabChange={setTab}
      >
        {tab === 'steps' ? (
          <StepList steps={steps} step={step} setStep={setStep} t={t} />
        ) : (
          <PitfallCard
            title={t('通解常見錯誤', 'General Solution Pitfalls')}
            items={[
              t('只解其中一個因式分支而遺漏另一個。', 'Solving only one factor branch and missing the other.'),
              t('忘記區間開閉端點：0 ≤ x < 2π 不包含 2π。', 'Endpoint slip: 0 ≤ x < 2π excludes 2π.'),
              t('兩邊同除 sin x 或 cos x 導致丟根；應移項因式分解。', 'Dividing both sides by sin x or cos x loses roots; always factorise.'),
            ]}
          />
        )}
      </InspectorPane>
    </StudioGrid>
  );
}

/* ------------------------------------------------------------------ */
/* 3. Identity Proof Example                                          */
/* ------------------------------------------------------------------ */
function IdentityProblem({ topSwitcher }) {
  const { t, lang } = useLang();
  const [step, setStep] = useState(4);
  const [theta, setTheta] = useState(P / 4);
  const [tab, setTab] = useState('steps');
  const hole = Math.abs(Math.sin(theta) * Math.cos(theta)) < 1e-9;

  const steps = [
    {
      zh: '① 通分合併',
      en: '① Common denominator',
      tex: '\\frac{\\sin3\\theta\\cos\\theta-\\cos3\\theta\\sin\\theta}{\\sin\\theta\\cos\\theta}',
      noteZh: '分子立即呈現 sin(A−B) 結構！',
      noteEn: 'The numerator immediately matches sin(A−B).',
    },
    {
      zh: '② 複角公式化簡分子',
      en: '② Compound angle identity',
      tex: '= \\frac{\\sin(3\\theta-\\theta)}{\\sin\\theta\\cos\\theta} = \\frac{\\sin2\\theta}{\\sin\\theta\\cos\\theta}',
      noteZh: '由 3θ 降至 2θ，比硬拆三倍角快得多。',
      noteEn: 'Collapses 3θ to 2θ cleanly — far faster than expanding triple angles.',
    },
    {
      zh: '③ 分子二倍角展開',
      en: '③ Double-angle numerator',
      tex: '= \\frac{2\\sin\\theta\\cos\\theta}{\\sin\\theta\\cos\\theta}',
      noteZh: '出現與分母完全相同的公因式 sinθ cosθ。',
      noteEn: 'Matches the denominator factor sin θ cos θ.',
    },
    {
      zh: '④ 約分並註明定義域',
      en: '④ Cancel with domain condition',
      tex: '= 2 \\qquad (\\theta \\ne \\tfrac{k\\pi}{2})',
      noteZh: 'θ = kπ/2 處為 0/0 空心洞，其餘處恆等於 2。',
      noteEn: 'Holes at θ = kπ/2 where expression is 0/0; identically 2 elsewhere.',
    },
  ];

  return (
    <StudioGrid>
      <StagePane
        header={
          <>
            <div className="flex flex-wrap items-center gap-1.5">{topSwitcher}</div>
            <StepNav
              step={Math.min(step, steps.length - 1)}
              total={steps.length}
              onPrev={() => setStep((s) => Math.max(0, s - 1))}
              onNext={() => setStep((s) => Math.min(steps.length - 1, s + 1))}
              onReset={() => setStep(0)}
              resetLabel={t('重設', 'Reset')}
              prevLabel={t('上一步', 'Back')}
              nextLabel={t('下一步', 'Next')}
              doneLabel={t('完成', 'Done')}
            />
          </>
        }
        footer={
          <div className="flex flex-wrap items-center gap-3">
            <div className="min-w-[180px] flex-1">
              <Slider label={t('測試 θ', 'Test θ')} value={theta} min={0} max={TAU} step={P / 12} onChange={setTheta} display={piText(theta)} accent="#2563EB" />
            </div>
            <span className={`num rounded border px-2 py-1 text-[10.5px] font-bold ${hole ? 'border-coral/40 bg-coral/10 text-coral' : 'border-signal/40 bg-signal-soft/40 text-signal'}`}>
              {hole ? t('0/0 未定義（洞）', '0/0 Undefined (hole)') : 'LHS = 2.0000 ✓'}
            </span>
          </div>
        }
      >
        <div className="mb-1.5 rounded-lg border border-rule-soft bg-paper/65 px-2.5 py-1.5 text-[12.5px]">
          <Tex tex="\frac{\sin3\theta}{\sin\theta}-\frac{\cos3\theta}{\cos\theta}=2 \qquad (\theta\ne \tfrac{k\pi}{2})" />
        </div>
        <ExamCanvas kind="identity" theta={theta} lang={lang} />
      </StagePane>

      <InspectorPane
        tabs={[
          { id: 'steps', label: t('證明步驟', 'Steps'), badge: steps.length, dotColor: '#0E7C7B' },
          { id: 'pitfalls', label: t('考評陷阱', 'Pitfalls'), dotColor: '#B45309' },
        ]}
        activeTab={tab}
        onTabChange={setTab}
      >
        {tab === 'steps' ? (
          <StepList steps={steps} step={Math.min(step, steps.length - 1)} setStep={setStep} t={t} />
        ) : (
          <PitfallCard
            title={t('恆等式常見錯誤', 'Identity Proof Pitfalls')}
            items={[
              t('約分時忽略 sinθ cosθ ≠ 0 的定義域限制。', 'Cancelling without noting sin θ cos θ ≠ 0.'),
              t('過早展開 sin 3θ = 3sinθ − 4sin³θ 令算式膨脹，先通分用複角公式更直接。', 'Expanding sin 3θ too early instead of combining fractions first.'),
            ]}
          />
        )}
      </InspectorPane>
    </StudioGrid>
  );
}

/* ------------------------------------------------------------------ */
/* 4. Calculus with Trig                                              */
/* ------------------------------------------------------------------ */
function CalculusProblem({ topSwitcher }) {
  const { t, lang } = useLang();
  const [mode, setMode] = useState('tangent');
  const [step, setStep] = useState(3);
  const [x0, setX0] = useState(P / 4);
  const [h, setH] = useState(0.8);
  const [upper, setUpper] = useState(P / 2);
  const [tab, setTab] = useState('controls');

  const y0 = x0 * Math.sin(x0);
  const m = Math.sin(x0) + x0 * Math.cos(x0);
  const x1 = Math.min(x0 + h, TAU);
  const secant = (x1 * Math.sin(x1) - y0) / (x1 - x0 || 1);
  const area = Math.sin(upper) - upper * Math.cos(upper);

  const steps =
    mode === 'tangent'
      ? [
          { zh: '① 乘積法則求導', en: '① Product rule', tex: '\\frac{d}{dx}(x\\sin x)=\\sin x+x\\cos x', noteZh: '切勿漏掉第一項 sin x！', noteEn: 'Do not drop the sin x term!' },
          { zh: '② 代入切點 x₀（弧度）', en: '② Evaluate at x₀ (rad)', tex: `m = \\sin(${fmt(x0, 3)}) + ${fmt(x0, 3)}\\cos(${fmt(x0, 3)}) = ${fmt(m, 4)}`, noteZh: '微積分中所有角度皆須以弧度計算。', noteEn: 'Always evaluate derivatives in radians.' },
          { zh: '③ 切線點斜式', en: '③ Tangent equation', tex: `y - ${fmt(y0, 3)} = ${fmt(m, 4)}(x - ${fmt(x0, 3)})`, noteZh: '拖動 h → 0 觀察紫虛線割線趨近橙實線切線。', noteEn: 'Shrink h → 0 to watch the purple secant converge to the coral tangent.' },
        ]
      : [
          { zh: '① 分部積分', en: '① Integration by parts', tex: '\\int x\\sin x\\,dx = -x\\cos x + \\int\\cos x\\,dx', noteZh: '設 u = x, dv = sin x dx。', noteEn: 'Take u = x and dv = sin x dx.' },
          { zh: '② 求原函數', en: '② Antiderivative', tex: '= -x\\cos x + \\sin x + C', noteZh: '定積分上下限相減時 C 會消去。', noteEn: 'C cancels in definite integrals.' },
          { zh: '③ 代入上下限 [0, b]', en: '③ Evaluate on [0, b]', tex: `\\int_0^{${fmt(upper, 3)}} x\\sin x\\,dx = \\sin b - b\\cos b = ${fmt(area, 5)}`, noteZh: '當 b = π/2 時，精確面積恰為 1！', noteEn: 'At b = π/2, the exact area is 1!' },
        ];

  return (
    <StudioGrid>
      <StagePane
        header={
          <>
            <div className="flex flex-wrap items-center gap-1.5">{topSwitcher}</div>
            <Segmented
              size="sm"
              value={mode}
              onChange={(v) => {
                setMode(v);
                setStep(2);
              }}
              options={[
                { value: 'tangent', label: t('切線斜率', 'Tangent'), color: '#E4572E' },
                { value: 'area', label: t('定積分面積', 'Integral'), color: '#0E7C7B' },
              ]}
            />
          </>
        }
        footer={
          mode === 'tangent' ? (
            <div className="grid grid-cols-3 gap-2">
              <KpiPill label={t('切點 P', 'Point P')} value={`(${fmt(x0, 2)}, ${fmt(y0, 3)})`} color="#2563EB" />
              <KpiPill label={t('切線斜率 m', 'Tangent m')} value={fmt(m, 4)} sub="sin x₀ + x₀ cos x₀" color="#E4572E" />
              <KpiPill label={t('割線斜率', 'Secant')} value={fmt(secant, 4)} sub={`h = ${fmt(h, 2)}`} color="#6D4AFF" />
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              <KpiPill label={t('精確積分', 'Exact integral')} value={`sin b − b cos b`} sub={`= ${fmt(area, 6)}`} color="#0E7C7B" />
              <KpiPill label={t('上限 b', 'Upper limit b')} value={piText(upper, 12)} sub={`${fmt(upper, 4)} rad`} color="#6D4AFF" />
            </div>
          )
        }
      >
        <ExamCanvas kind="calculus" mode={mode} x0={x0} h={h} upper={upper} lang={lang} />
      </StagePane>

      <InspectorPane
        tabs={[
          { id: 'controls', label: t('互動控制', 'Controls'), dotColor: '#2563EB' },
          { id: 'steps', label: t('微積分步驟', 'Steps'), badge: steps.length, dotColor: '#0E7C7B' },
          { id: 'pitfalls', label: t('陷阱', 'Pitfalls'), dotColor: '#B45309' },
        ]}
        activeTab={tab}
        onTabChange={setTab}
      >
        {tab === 'controls' ? (
          mode === 'tangent' ? (
            <div className="space-y-2.5 rounded-lg border border-rule-soft bg-white p-2.5">
              <Slider label="x₀" value={x0} min={0.2} max={TAU - 1.3} step={0.05} onChange={setX0} display={fmt(x0, 3)} accent="#E4572E" />
              <Slider label="h" value={h} min={0.02} max={1.2} step={0.02} onChange={setH} display={fmt(h, 2)} accent="#6D4AFF" />
              <button
                type="button"
                onClick={() => setH(0.02)}
                className="w-full rounded-md border border-violet/35 bg-violet/5 px-2.5 py-1.5 text-[11px] font-semibold text-violet hover:bg-violet/10"
              >
                {t('收窄割線 h → 0.02', 'Shrink secant h → 0.02')}
              </button>
            </div>
          ) : (
            <div className="space-y-2.5 rounded-lg border border-rule-soft bg-white p-2.5">
              <Slider label={t('積分上限 b', 'Upper limit b')} value={upper} min={0.1} max={P} step={0.05} onChange={setUpper} display={fmt(upper, 3)} accent="#0E7C7B" />
              <div className="flex gap-1.5">
                {[
                  ['π/4', P / 4],
                  ['π/2', P / 2],
                  ['π', P],
                ].map(([lbl, v]) => (
                  <button
                    key={lbl}
                    type="button"
                    onClick={() => setUpper(v)}
                    className="num flex-1 rounded border border-rule bg-paper/60 py-1 text-[10.5px] font-semibold text-graphite hover:border-signal hover:text-signal"
                  >
                    b = {lbl}
                  </button>
                ))}
              </div>
            </div>
          )
        ) : tab === 'steps' ? (
          <StepList steps={steps} step={Math.min(step, steps.length - 1)} setStep={setStep} t={t} />
        ) : (
          <PitfallCard
            title={t('三角微積分常犯錯誤', 'Trig Calculus Pitfalls')}
            items={[
              t('乘積法則漏項：把 (x sin x)′ 錯寫成 cos x，正確是 sin x + x cos x。', 'Product rule slip: (x sin x)′ = sin x + x cos x, not cos x.'),
              t('用度數模式算導數／積分：所有微積分公式只在弧度制下成立。', 'Degree mode trap: calculus trig formulae hold ONLY in radians.'),
            ]}
          />
        )}
      </InspectorPane>
    </StudioGrid>
  );
}

/* ------------------------------------------------------------------ */
/* Shell                                                              */
/* ------------------------------------------------------------------ */
export function ExamStudioModule() {
  const { t } = useLang();
  const [mode, setMode] = useState('solver');

  const modes = [
    { value: 'solver', label: t('方程求解器', 'Solver'), color: '#0E7C7B' },
    { value: 'aux', label: t('輔角四象限', 'Aux Angle'), color: '#E4572E' },
    { value: 'general', label: t('通解範例', 'General'), color: '#2563EB' },
    { value: 'identity', label: t('恆等式', 'Identity'), color: '#6D4AFF' },
    { value: 'calculus', label: t('微積分', 'Calculus'), color: '#B45309' },
    { value: 'sim', label: t('12題證明模擬', 'Proof Sim'), color: '#0F766E' },
  ];

  const topSwitcher = <Segmented size="sm" value={mode} onChange={setMode} options={modes} />;

  if (mode === 'solver') return <TrigEquationSolver topSwitcher={topSwitcher} />;
  if (mode === 'aux') return <AuxiliaryProblem topSwitcher={topSwitcher} />;
  if (mode === 'general') return <GeneralProblem topSwitcher={topSwitcher} />;
  if (mode === 'identity') return <IdentityProblem topSwitcher={topSwitcher} />;
  if (mode === 'calculus') return <CalculusProblem topSwitcher={topSwitcher} />;
  return <IdentitySimulator topSwitcher={topSwitcher} />;
}

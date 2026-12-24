import { useState } from 'react';
import { useLang } from '../../i18n/LanguageContext.jsx';
import { Tex } from '../../components/ui/Math.jsx';
import { PitfallCard, Segmented } from '../../components/ui/Panel.jsx';
import { NumberField, Slider } from '../../components/ui/Slider.jsx';
import { InspectorPane, IntuitionTip, KpiPill, StagePane, StudioGrid } from '../../components/ui/StudioLayout.jsx';
import { TransformCanvas } from './TransformCanvas.jsx';
import {
  formulaLatex,
  getAsymptotes,
  hasTurningExtrema,
  isAsymptotic,
  isBounded,
  periodLatex,
  periodValue,
  phaseLatex,
} from './math.js';
import { fmt, numberLatex } from '../../lib/format.js';
import { piText } from '../../lib/exact.js';

const TAU = Math.PI * 2;

const BASE_OPTIONS = [
  { value: 'sin', label: 'sin', color: '#2563EB' },
  { value: 'cos', label: 'cos', color: '#E4572E' },
  { value: 'tan', label: 'tan', color: '#6D4AFF' },
  { value: 'csc', label: 'csc', color: '#0F766E' },
  { value: 'sec', label: 'sec', color: '#B45309' },
  { value: 'cot', label: 'cot', color: '#BE185D' },
];

const ACCENTS = Object.fromEntries(BASE_OPTIONS.map((o) => [o.value, o.color]));

const PRESETS = [
  { id: 'std', zh: '標準', en: 'Standard', base: 'sin', A: 1, B: 1, C: 0, D: 0 },
  { id: 'amp', zh: '振幅 2 · 週期 π', en: 'Amp 2 · T=π', base: 'sin', A: 2, B: 2, C: 0, D: 0 },
  { id: 'flipB', zh: '水平反射 B=−2', en: 'Flip B=−2', base: 'sin', A: 1.5, B: -2, C: Math.PI / 4, D: 0 },
  { id: 'flat', zh: '退化 A=0', en: 'Flat A=0', base: 'cos', A: 0, B: 2, C: Math.PI / 3, D: 1.5 },
  { id: 'tan3', zh: 'tan 密集漸近線', en: 'tan(3x) asym', base: 'tan', A: 1, B: 3, C: Math.PI / 6, D: 0 },
  { id: 'sec', zh: 'sec 平移', en: 'sec shifted', base: 'sec', A: 1.5, B: 1, C: Math.PI / 4, D: 0.5 },
  { id: 'csc', zh: 'csc 反射', en: 'csc flipped', base: 'csc', A: -1, B: 2, C: 0, D: 0 },
];

export function TransformationsModule() {
  const { t, lang } = useLang();
  const [base, setBase] = useState('sin');
  const [A, setA] = useState(2);
  const [B, setB] = useState(1);
  const [C, setC] = useState(0);
  const [D, setD] = useState(0);
  const [tab, setTab] = useState('controls');

  const accent = ACCENTS[base] || '#2563EB';
  const absA = Math.abs(A);
  const isFlat = absA < 1e-9;
  const asymptotic = isAsymptotic(base);
  const T = periodValue(B, base);
  const pTex = periodLatex(B, base);
  const cTex = phaseLatex(C, 24);
  const asymList = asymptotic && !isFlat ? getAsymptotes(base, B, C, -TAU, TAU) : [];

  const setSafeB = (v) => {
    if (Math.abs(v) < 0.05) {
      setB(v < 0 ? -0.25 : 0.25);
    } else {
      setB(v);
    }
  };

  const applyPreset = (p) => {
    if (p.base) setBase(p.base);
    setA(p.A);
    setB(p.B);
    setC(p.C);
    setD(p.D);
  };

  return (
    <StudioGrid>
      {/* Left: Visual Stage */}
      <StagePane
        header={
          <>
            <Segmented options={BASE_OPTIONS} value={base} onChange={setBase} size="sm" />
            <div className="flex flex-wrap items-center gap-2">
              <div className="rounded-md border border-rule bg-white px-2.5 py-1 text-[12.5px] font-medium text-ink">
                <Tex tex={formulaLatex(base, A, B, C, D)} />
              </div>
              <div className="hidden items-center gap-2 text-[10px] text-graphite sm:flex">
                <span className="inline-flex items-center gap-1">
                  <span className="h-0.5 w-3.5 border-t border-dashed border-[#AEBABC]" />
                  {t('原函數', 'parent')}
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="h-[3px] w-3.5 rounded-full" style={{ background: accent }} />
                  {t('變換後', 'transformed')}
                </span>
              </div>
            </div>
          </>
        }
        footer={
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <KpiPill
              label={t('振幅 Amplitude', 'Amplitude')}
              value={isFlat ? '0' : isBounded(base) ? <Tex tex={numberLatex(absA)} /> : '—'}
              sub={isFlat ? t('退化常數線', 'flat line') : isBounded(base) ? `|A|, A=${fmt(A, 1)}` : t('無振幅', 'unbounded')}
              color={accent}
            />
            <KpiPill
              label={t('週期 Period', 'Period')}
              value={isFlat ? '—' : <Tex tex={`T = ${pTex}`} />}
              sub={isFlat ? t('常數函數', 'constant') : `≈ ${fmt(T, 3)} (${base === 'tan' || base === 'cot' ? 'π' : '2π'}/|B|)`}
              color="#0E7C7B"
            />
            <KpiPill
              label={isBounded(base) ? t('最大 / 最小', 'Max / Min') : hasTurningExtrema(base) ? t('轉折點 y', 'Turning y') : t('漸近線數', 'Asymptotes')}
              value={
                isFlat ? (
                  <Tex tex={`y = ${numberLatex(D)}`} />
                ) : isBounded(base) || hasTurningExtrema(base) ? (
                  <Tex tex={`${numberLatex(D + absA)}\\,/\\,${numberLatex(D - absA)}`} />
                ) : (
                  `${asymList.length}`
                )
              }
              sub={isFlat ? t('無波動', 'constant') : isBounded(base) ? `D ± |A|` : hasTurningExtrema(base) ? t('值域外區間', 'range bounds') : `x ∈ [−2π, 2π]`}
              color="#6D4AFF"
            />
            <KpiPill
              label={t('水平平移 Phase', 'Phase shift')}
              value={<Tex tex={cTex} />}
              sub={Math.abs(C) < 1e-9 ? t('無平移', 'no shift') : C > 0 ? t('向右移', 'shift right') : t('向左移', 'shift left')}
              color="#B45309"
            />
          </div>
        }
      >
        <TransformCanvas base={base} A={A} B={B} C={C} D={D} lang={lang} />
      </StagePane>

      {/* Right: Tabbed Inspector */}
      <InspectorPane
        tabs={[
          { id: 'controls', label: t('參數控制', 'Controls'), dotColor: accent },
          {
            id: 'analysis',
            label: asymptotic ? t('漸近線與分析', 'Asymptotes') : t('圖像分析', 'Analysis'),
            badge: asymptotic && !isFlat ? asymList.length : null,
            dotColor: '#6D4AFF',
          },
          { id: 'pitfalls', label: t('考評陷阱', 'Pitfalls'), dotColor: '#B45309' },
        ]}
        activeTab={tab}
        onTabChange={setTab}
      >
        {tab === 'controls' ? (
          <>
            <div className="rounded-lg border border-rule-soft bg-paper/70 px-3 py-2 text-center text-[13px] text-ink">
              <Tex tex={formulaLatex(base, A, B, C, D)} />
              {!isFlat ? (
                <div className="mt-1 text-[11px] text-graphite">
                  <Tex tex={`T = ${pTex} \\approx ${fmt(T, 3)}`} />
                </div>
              ) : null}
            </div>

            <div className="space-y-2.5">
              {/* A */}
              <div className="rounded-lg border border-rule-soft bg-white p-2">
                <Slider
                  label="A"
                  hint={t('垂直縮放 · 0=平線 · 負=上下反射', 'vertical scale · 0=flat')}
                  value={A}
                  min={-3}
                  max={3}
                  step={0.1}
                  onChange={setA}
                  display={fmt(A, 1)}
                  accent="#2563EB"
                />
                <div className="mt-1 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setA(0)}
                    className="rounded border border-rule px-1.5 py-0.5 text-[9.5px] text-graphite hover:border-blue hover:text-blue"
                  >
                    A = 0
                  </button>
                  <div className="w-[155px]">
                    <NumberField label="A =" value={A} onChange={setA} min={-6} max={6} step={0.1} accent="#2563EB" />
                  </div>
                </div>
              </div>

              {/* B */}
              <div className="rounded-lg border border-rule-soft bg-white p-2">
                <Slider
                  label="B"
                  hint={t('週期縮放 · 負值=水平反射', 'period · negative flips x')}
                  value={B}
                  min={-4}
                  max={4}
                  step={0.25}
                  onChange={setSafeB}
                  display={fmt(B, 2)}
                  accent="#0E7C7B"
                />
                <div className="mt-1 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setB((prev) => -prev)}
                    className="rounded border border-signal/35 bg-signal-soft/40 px-2 py-0.5 text-[9.5px] font-semibold text-signal hover:bg-signal-soft"
                  >
                    {t('反轉 ±B', 'Flip ±B')}
                  </button>
                  <div className="w-[155px]">
                    <NumberField label="B =" value={B} onChange={setSafeB} min={-12} max={12} step={0.25} accent="#0E7C7B" />
                  </div>
                </div>
              </div>

              {/* C */}
              <div className="rounded-lg border border-rule-soft bg-white p-2">
                <Slider
                  label="C"
                  hint={t('水平平移 · 支援任意數值', 'phase shift · any value')}
                  value={C}
                  min={-TAU}
                  max={TAU}
                  step={Math.PI / 12}
                  onChange={(v) => setC(Math.round(v / (Math.PI / 12)) * (Math.PI / 12))}
                  display={piText(C, 24)}
                  accent="#B45309"
                />
                <div className="mt-1 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setC(0)}
                    className="rounded border border-rule px-1.5 py-0.5 text-[9.5px] text-graphite hover:border-amber hover:text-amber"
                  >
                    C = 0
                  </button>
                  <div className="w-[155px]">
                    <NumberField
                      label="C ="
                      value={Number(C.toFixed(3))}
                      onChange={setC}
                      min={-TAU}
                      max={TAU}
                      step={0.1}
                      suffix="rad"
                      accent="#B45309"
                    />
                  </div>
                </div>
              </div>

              {/* D */}
              <div className="rounded-lg border border-rule-soft bg-white p-2">
                <Slider
                  label="D"
                  hint={t('垂直平移 · 中線 y = D', 'vertical shift · midline')}
                  value={D}
                  min={-3}
                  max={3}
                  step={0.5}
                  onChange={setD}
                  display={fmt(D, 1)}
                  accent="#6D4AFF"
                />
                <div className="mt-1 flex justify-end">
                  <div className="w-[155px]">
                    <NumberField label="D =" value={D} onChange={setD} min={-10} max={10} step={0.5} accent="#6D4AFF" />
                  </div>
                </div>
              </div>
            </div>

            {/* Presets */}
            <div>
              <div className="eyebrow mb-1 text-[8.5px]">{t('HKDSE 精選預設', 'HKDSE Presets')}</div>
              <div className="flex flex-wrap gap-1">
                {PRESETS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => applyPreset(p)}
                    className="rounded-md border border-rule bg-white px-2 py-1 text-[10px] font-medium text-graphite transition-colors hover:border-signal/50 hover:text-signal"
                  >
                    {t(p.zh, p.en)}
                  </button>
                ))}
              </div>
            </div>

            {isFlat ? (
              <IntuitionTip title={t('退化情況：A = 0', 'Degenerate Case: A = 0')} tone="amber">
                {t(
                  `當 A = 0 時，整個表達式簡化為常數水平線 y = ${fmt(D, 2)}，不再有振幅或週期波動（若有漸近線函數，原本使分母為 0 的點仍不在定義域內）。`,
                  `When A = 0, the graph collapses to the flat constant line y = ${fmt(D, 2)} with zero amplitude.`,
                )}
              </IntuitionTip>
            ) : B < 0 ? (
              <IntuitionTip title={t('B < 0 水平反射直覺', 'B < 0 Horizontal Reflection')} tone="blue">
                {t(
                  base === 'cos' || base === 'sec'
                    ? `${base} 是偶函數（f(−u) = f(u)），所以負號在 C = 0 時看似不變，但週期仍看 |B|！`
                    : `${base} 是奇函數（f(−u) = −f(u)），所以 B < 0 會把圖像沿 x = C 左右翻轉，效果等同上下反射！`,
                  base === 'cos' || base === 'sec'
                    ? `${base} is even (f(−u) = f(u)), so reflecting horizontally preserves its shape, and period still uses |B|.`
                    : `${base} is odd (f(−u) = −f(u)), so B < 0 flips the curve horizontally about x = C (same shape as vertical flip).`,
                )}
              </IntuitionTip>
            ) : null}
          </>
        ) : tab === 'analysis' ? (
          <>
            <div className="rounded-lg border border-rule bg-white p-2.5 space-y-2 text-[11px] leading-relaxed text-ink-soft">
              <div className="eyebrow text-[8.5px]">{t('四參數變換解讀', 'Parameter Breakdown')}</div>
              <div className="flex gap-2">
                <span className="num font-bold text-blue">A</span>
                <span>
                  {t(
                    `垂直縮放 ${fmt(absA, 2)} 倍${A < 0 ? '並上下反射' : ''}${isFlat ? '（退化為水平線）' : ''}。`,
                    `Vertical scale by ${fmt(absA, 2)}${A < 0 ? ' with vertical reflection' : ''}${isFlat ? ' (collapses to flat line)' : ''}.`,
                  )}
                </span>
              </div>
              <div className="flex gap-2">
                <span className="num font-bold text-signal">B</span>
                <span>
                  {t(
                    `水平壓縮 ${fmt(Math.abs(B), 2)} 倍${B < 0 ? '並左右反射' : ''}，週期 T = `,
                    `Horizontal scale by 1/${fmt(Math.abs(B), 2)}${B < 0 ? ' with reflection' : ''}, period T = `,
                  )}
                  <Tex tex={`${pTex} \\approx ${fmt(T, 3)}`} />
                </span>
              </div>
              <div className="flex gap-2">
                <span className="num font-bold text-amber">C</span>
                <span>
                  {t('水平平移 ', 'Horizontal shift by ')}
                  <Tex tex={cTex} />
                  {C > 0 ? t('（向右）', ' (right)') : C < 0 ? t('（向左）', ' (left)') : ''}。
                </span>
              </div>
              <div className="flex gap-2">
                <span className="num font-bold text-violet">D</span>
                <span>
                  {t(`中線由 y = 0 移至 y = ${fmt(D, 2)}。`, `Midline moves from y = 0 to y = ${fmt(D, 2)}.`)}
                </span>
              </div>
            </div>

            {asymptotic ? (
              <div className="rounded-lg border border-rule bg-white p-2.5">
                <div className="flex items-center justify-between">
                  <span className="eyebrow text-[8.5px]" style={{ color: accent }}>
                    {t(`${base} 垂直漸近線（[−2π, 2π] 共 ${asymList.length} 條）`, `Asymptotes of ${base} (${asymList.length} in [−2π, 2π])`)}
                  </span>
                </div>
                <div className="mt-1.5 rounded bg-paper/70 px-2 py-1 text-[11px]">
                  <Tex
                    tex={
                      base === 'tan' || base === 'sec'
                        ? `B(x - C) = \\frac{\\pi}{2} + k\\pi \\;\\Rightarrow\\; x = C + \\frac{(2k+1)\\pi}{2B}`
                        : `B(x - C) = k\\pi \\;\\Rightarrow\\; x = C + \\frac{k\\pi}{B}`
                    }
                  />
                </div>
                {isFlat ? (
                  <p className="mt-1.5 text-[10.5px] text-graphite">
                    {t('A = 0 時圖像為常數線 y = D。', 'Graph is flat y = D when A = 0.')}
                  </p>
                ) : (
                  <div className="mt-2 flex flex-wrap gap-1">
                    {asymList.slice(0, 24).map((a) => (
                      <span
                        key={a.k}
                        className="rounded border px-1.5 py-0.5 text-[10.5px]"
                        style={{ borderColor: `${accent}35`, background: `${accent}0A`, color: accent }}
                      >
                        <Tex tex={`x = ${a.latex}`} />
                        <span className="num ml-1 text-[9px] text-graphite">({fmt(a.x, 2)})</span>
                      </span>
                    ))}
                    {asymList.length > 24 ? (
                      <span className="num text-[10px] text-mute">+{asymList.length - 24} more…</span>
                    ) : null}
                  </div>
                )}
              </div>
            ) : (
              <IntuitionTip title={t('有界波形特性', 'Bounded Wave Properties')}>
                {t(
                  `${base} 函數沒有垂直漸近線，所有值永遠落在 [D − |A|, D + |A|] = [${fmt(D - absA, 2)}, ${fmt(D + absA, 2)}] 之間。`,
                  `${base} has no vertical asymptotes; every y-value lies strictly inside [${fmt(D - absA, 2)}, ${fmt(D + absA, 2)}].`,
                )}
              </IntuitionTip>
            )}
          </>
        ) : (
          <PitfallCard
            title={t('圖像變換常犯錯誤', 'Transformation Pitfalls')}
            items={[
              t(
                '把 A sin(Bx − C) 誤認成平移 C！正確做法是先抽公因數：Bx − C = B(x − C/B)，水平平移量是 C/B。',
                'Reading A sin(Bx − C) as shift C! Always factor out B first: B(x − C/B), so the phase shift is C/B.',
              ),
              t(
                '計算週期忘記加絕對值：B 為負數時週期仍為正數 T = 2π/|B|（tan、cot 則是 π/|B|，不是 2π/|B|）。',
                'Forgetting |B| in period: period is always positive T = 2π/|B| (and π/|B| for tan/cot, NOT 2π/|B|).',
              ),
              t(
                '忘記 sec / csc 的漸近線：sec 與 tan 共用漸近線（cos = 0），csc 與 cot 共用漸近線（sin = 0）。',
                'Mixing up asymptotes: sec shares asymptotes with tan (cos = 0), while csc shares them with cot (sin = 0).',
              ),
              t(
                '誤以為 A < 0 令振幅為負：振幅定義為 |A| ≥ 0，負號代表沿中線 y = D 上下反射。',
                'Negative amplitude: amplitude is always |A| ≥ 0; a minus sign means vertical reflection across y = D.',
              ),
            ]}
          />
        )}
      </InspectorPane>
    </StudioGrid>
  );
}

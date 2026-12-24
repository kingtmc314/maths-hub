import { useState } from 'react';
import { useLang } from '../../i18n/LanguageContext.jsx';
import { PitfallCard, Segmented, StepNav, Toggle } from '../../components/ui/Panel.jsx';
import { Slider } from '../../components/ui/Slider.jsx';
import { Tex } from '../../components/ui/Math.jsx';
import { InspectorPane, IntuitionTip, KpiPill, StagePane, StudioGrid } from '../../components/ui/StudioLayout.jsx';
import { BeatsCanvas } from './BeatsCanvas.jsx';
import { FormulaCanvas } from './FormulaCanvas.jsx';
import { fmt } from '../../lib/format.js';

const SUM_STEPS = [
  {
    zh: '① 由四條複角公式出發',
    en: '① Start from the four compound formulae',
    tex: '\\sin(A\\pm B)=\\sin A\\cos B\\pm\\cos A\\sin B,\\\\ \\cos(A\\pm B)=\\cos A\\cos B\\mp\\sin A\\sin B',
    noteZh: '和差化積與積化和差皆由這四條複角公式相加減而成。',
    noteEn: 'Both families arise by adding and subtracting these four compound identities.',
  },
  {
    zh: '② 兩式相加減（先得積化和差）',
    en: '② Add and subtract pairs',
    tex: '\\sin(A+B)+\\sin(A-B)=2\\sin A\\cos B,\\\\ \\cos(A-B)-\\cos(A+B)=2\\sin A\\sin B',
    noteZh: '注意最後一條是 (A−B) 減 (A+B)，這是 cos u − cos v 出現負號的源頭！',
    noteEn: 'Notice (A−B) minus (A+B) in the cosine difference — that is where the minus sign comes from.',
  },
  {
    zh: '③ 變數替換 u = A+B, v = A−B',
    en: '③ Substitute u = A+B, v = A−B',
    tex: 'A = \\dfrac{u+v}{2},\\qquad B = \\dfrac{u-v}{2}',
    noteZh: '把 A、B 寫成 u、v 的半和與半差。',
    noteEn: 'Express A and B as the half-sum and half-difference of u and v.',
  },
  {
    zh: '④ 代入即得四條和差化積公式',
    en: '④ Four sum-to-product formulae',
    tex: '\\sin u+\\sin v=2\\sin\\dfrac{u+v}{2}\\cos\\dfrac{u-v}{2},\\\\ \\cos u-\\cos v=-2\\sin\\dfrac{u+v}{2}\\sin\\dfrac{u-v}{2}',
    noteZh: '口訣：「正加正，正在前；正減正，餘在前；餘加餘，餘乘餘；餘減餘，負正前」。',
    noteEn: 'sin+sin: sin first; sin−sin: cos first; cos+cos: cos·cos; cos−cos: −2 sin·sin.',
  },
];

const PRODUCT_STEPS = [
  {
    zh: '① 四條複角公式編號 (1)–(4)',
    en: '① Label compound identities (1)–(4)',
    tex: '(1)\\ \\sin(A+B),\\;(2)\\ \\sin(A-B),\\;(3)\\ \\cos(A+B),\\;(4)\\ \\cos(A-B)',
    noteZh: '觀察哪兩條相加或相減可以剛好消去其中一項。',
    noteEn: 'Pair them to cancel one of the two expanded terms.',
  },
  {
    zh: '② (1)+(2) 與 (1)−(2) 除以 2',
    en: '② (1)+(2) and (1)−(2), divided by 2',
    tex: '\\sin A\\cos B=\\tfrac12[\\sin(A+B)+\\sin(A-B)],\\\\ \\cos A\\sin B=\\tfrac12[\\sin(A+B)-\\sin(A-B)]',
    noteZh: '兩邊除以 2，別漏掉 ½ 係數！',
    noteEn: 'Divide by 2 — never drop the factor ½.',
  },
  {
    zh: '③ (3)+(4) 除以 2',
    en: '③ (3)+(4), divided by 2',
    tex: '\\cos A\\cos B=\\tfrac12[\\cos(A+B)+\\cos(A-B)]',
    noteZh: 'sin A sin B 一正一負相消，留下 cos A cos B。',
    noteEn: 'sin A sin B terms cancel cleanly, leaving cos A cos B.',
  },
  {
    zh: '④ (4)−(3) 除以 2',
    en: '④ (4)−(3), divided by 2',
    tex: '\\sin A\\sin B=\\tfrac12[\\cos(A-B)-\\cos(A+B)]',
    noteZh: '順序是 cos(A−B) 減 cos(A+B)，寫反就會差一個負號！',
    noteEn: 'Order is cos(A−B) − cos(A+B); reversing it flips the sign.',
  },
];

export function SumToProductModule() {
  const { t, lang } = useLang();
  const [view, setView] = useState('beats');
  const [A, setA] = useState(5);
  const [B, setB] = useState(4);
  const [showEnvelope, setShowEnvelope] = useState(true);
  const [showComponents, setShowComponents] = useState(true);
  const [step, setStep] = useState(0);
  const [tab, setTab] = useState('controls');

  const d = Math.abs(A - B);
  const sameFreq = d < 1e-9;
  const beat = sameFreq ? null : (2 * Math.PI) / d;
  const carrier = (4 * Math.PI) / (A + B);
  const steps = view === 'product' ? PRODUCT_STEPS : SUM_STEPS;

  const x0 = 0.7;
  const lhsVal = view === 'product' ? Math.sin(A * x0) * Math.cos(B * x0) : Math.sin(A * x0) + Math.sin(B * x0);
  const rhsVal =
    view === 'product'
      ? 0.5 * (Math.sin((A + B) * x0) + Math.sin((A - B) * x0))
      : 2 * Math.sin(((A + B) * x0) / 2) * Math.cos(((A - B) * x0) / 2);

  const presets = [
    { a: 5, b: 4, zh: '慢拍 5/4', en: 'Slow 5/4' },
    { a: 6, b: 5, zh: '更慢 6/5', en: 'Slower 6/5' },
    { a: 3, b: 1, zh: '快拍 3/1', en: 'Fast 3/1' },
    { a: 2, b: 2, zh: '同頻 2/2', en: 'Same 2/2' },
  ];

  return (
    <StudioGrid>
      {/* Left: Visual Stage */}
      <StagePane
        header={
          <>
            <Segmented
              size="sm"
              value={view}
              onChange={(v) => {
                setView(v);
                setStep(0);
              }}
              options={[
                { value: 'beats', label: t('波形疊加', 'Beats') },
                { value: 'sum', label: t('和差化積', 'Sum→Prod') },
                { value: 'product', label: t('積化和差', 'Prod→Sum') },
              ]}
            />
            {view === 'beats' ? (
              <div className="flex items-center gap-3">
                <Toggle checked={showEnvelope} onChange={setShowEnvelope} label={t('包絡線', 'Envelope')} color="#6D4AFF" compact />
                <Toggle checked={showComponents} onChange={setShowComponents} label={t('分波', 'Waves')} color="#2563EB" compact />
              </div>
            ) : (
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
            )}
          </>
        }
        footer={
          view === 'beats' ? (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <KpiPill label="A / B" value={`${fmt(A, 2)} / ${fmt(B, 2)}`} sub={`|A − B| = ${fmt(d, 2)}`} color="#2563EB" />
              <KpiPill
                label={t('拍頻週期', 'Beat period')}
                value={sameFreq ? '—' : fmt(beat, 3)}
                sub={sameFreq ? t('無拍頻', 'no beats') : '2π / |A − B|'}
                color="#6D4AFF"
              />
              <KpiPill label={t('載波週期', 'Carrier period')} value={fmt(carrier, 3)} sub="4π / (A + B)" color="#0E7C7B" />
              <KpiPill
                label={t('包絡振幅', 'Envelope')}
                value={sameFreq ? '2 sin(Ax)' : `±2 cos(${fmt(d / 2, 2)}x)`}
                sub={t('決定強弱起伏', 'sets loudness')}
                color="#B45309"
              />
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-2">
              <KpiPill label="LHS (x=0.7)" value={fmt(lhsVal, 6)} sub={view === 'sum' ? 'sin(Ax)+sin(Bx)' : 'sin(Ax)cos(Bx)'} color="#2563EB" />
              <KpiPill label="RHS (x=0.7)" value={fmt(rhsVal, 6)} sub={view === 'sum' ? '2 sin cos' : '½[sin+sin]'} color="#E4572E" />
              <KpiPill label="|LHS − RHS|" value={Math.abs(lhsVal - rhsVal) < 1e-9 ? '0 ✓' : '—'} sub={t('兩條曲線重合', 'curves coincide')} color="#0E7C7B" />
            </div>
          )
        }
      >
        <div className="canvas-frame min-h-[260px] flex-1 w-full md:min-h-0">
          {view === 'beats' ? (
            <BeatsCanvas A={A} B={B} showEnvelope={showEnvelope} showComponents={showComponents} lang={lang} />
          ) : (
            <FormulaCanvas mode={view} A={A} B={B} lang={lang} />
          )}
        </div>
      </StagePane>

      {/* Right: Tabbed Inspector */}
      <InspectorPane
        tabs={[
          { id: 'controls', label: t('參數控制', 'Controls'), dotColor: '#2563EB' },
          { id: 'steps', label: t('推導步驟', 'Derivation'), dotColor: '#0E7C7B' },
          { id: 'pitfalls', label: t('公式與陷阱', 'Sheet & Traps'), dotColor: '#B45309' },
        ]}
        activeTab={tab}
        onTabChange={setTab}
      >
        {tab === 'controls' ? (
          <>
            <div className="rounded-lg border border-signal/25 bg-signal-soft/35 p-2.5 text-center text-[12px]">
              <div className="overflow-x-auto">
                <Tex
                  tex={
                    view === 'product'
                      ? `\\sin(${fmt(A, 2)}x)\\cos(${fmt(B, 2)}x) = \\tfrac12\\big[\\sin(${fmt(A + B, 2)}x)+\\sin(${fmt(A - B, 2)}x)\\big]`
                      : sameFreq
                        ? `\\sin(${fmt(A, 2)}x)+\\sin(${fmt(B, 2)}x) = 2\\sin(${fmt(A, 2)}x)`
                        : `\\sin(${fmt(A, 2)}x)+\\sin(${fmt(B, 2)}x) = 2\\sin(${fmt((A + B) / 2, 2)}x)\\cos(${fmt(d / 2, 2)}x)`
                  }
                />
              </div>
            </div>

            <div className="space-y-2.5 rounded-lg border border-rule-soft bg-white p-2.5">
              <Slider label={t('角頻率 A', 'Frequency A')} value={A} min={1} max={8} step={0.25} onChange={setA} display={fmt(A, 2)} accent="#2563EB" />
              <Slider label={t('角頻率 B', 'Frequency B')} value={B} min={1} max={8} step={0.25} onChange={setB} display={fmt(B, 2)} accent="#E4572E" />
            </div>

            <div>
              <div className="eyebrow mb-1 text-[8.5px]">{t('快速示範', 'Presets')}</div>
              <div className="grid grid-cols-2 gap-1.5">
                {presets.map((p) => (
                  <button
                    key={p.zh}
                    type="button"
                    onClick={() => {
                      setA(p.a);
                      setB(p.b);
                    }}
                    className={`rounded-md border px-2 py-1 text-[10.5px] font-medium transition-colors ${
                      A === p.a && B === p.b
                        ? 'border-signal bg-signal text-white'
                        : 'border-rule bg-white text-graphite hover:border-signal/40 hover:text-signal'
                    }`}
                  >
                    {t(p.zh, p.en)}
                  </button>
                ))}
              </div>
            </div>

            <IntuitionTip title={t('拍頻直覺：為何週期是 2π/|A−B|？', 'Beat Intuition: Why 2π/|A−B|?')} tone="violet">
              {t(
                '紫色包絡線 cos((A−B)x/2) 的完整週期是 4π/|A−B|，但波形強弱只看振幅大小 |cos|，一正一負兩次波峰同樣響亮，因此「強→弱→強」的拍頻週期減半為 2π/|A−B|。',
                'The envelope cos((A−B)x/2) has full period 4π/|A−B|, but loudness depends on |cos|, which repeats twice per cycle — so the beat period is 2π/|A−B|.',
              )}
            </IntuitionTip>
          </>
        ) : tab === 'steps' ? (
          <div className="space-y-1.5">
            {steps.map((s, i) => (
              <button
                key={i}
                type="button"
                onClick={() => setStep(i)}
                className={`w-full rounded-lg border p-2.5 text-left transition-all ${
                  i === step ? 'border-signal/60 bg-signal-soft/45' : 'border-rule bg-white hover:border-signal/30'
                }`}
              >
                <h4 className="text-[11.5px] font-semibold text-ink">{t(s.zh, s.en)}</h4>
                <div className="mt-1 overflow-x-auto rounded bg-white/80 px-2 py-1 text-[11px]">
                  <Tex tex={s.tex} />
                </div>
                <p className="mt-1 text-[10.5px] leading-relaxed text-graphite">{t(s.noteZh, s.noteEn)}</p>
              </button>
            ))}
          </div>
        ) : (
          <>
            <div className="rounded-lg border border-rule bg-white p-2.5 space-y-1.5">
              <div className="eyebrow text-[8.5px]">{t('和差化積 (Sum → Product)', 'Sum-to-Product')}</div>
              <div className="space-y-1 overflow-x-auto text-[11px]">
                <div><Tex tex="\sin A+\sin B=2\sin\tfrac{A+B}{2}\cos\tfrac{A-B}{2}" /></div>
                <div><Tex tex="\sin A-\sin B=2\cos\tfrac{A+B}{2}\sin\tfrac{A-B}{2}" /></div>
                <div><Tex tex="\cos A+\cos B=2\cos\tfrac{A+B}{2}\cos\tfrac{A-B}{2}" /></div>
                <div><Tex tex="\cos A-\cos B=-2\sin\tfrac{A+B}{2}\sin\tfrac{A-B}{2}" /></div>
              </div>
              <div className="eyebrow pt-1.5 text-[8.5px]">{t('積化和差 (Product → Sum)', 'Product-to-Sum')}</div>
              <div className="space-y-1 overflow-x-auto text-[11px]">
                <div><Tex tex="\sin A\cos B=\tfrac12[\sin(A+B)+\sin(A-B)]" /></div>
                <div><Tex tex="\cos A\cos B=\tfrac12[\cos(A+B)+\cos(A-B)]" /></div>
                <div><Tex tex="\sin A\sin B=\tfrac12[\cos(A-B)-\cos(A+B)]" /></div>
              </div>
            </div>
            <PitfallCard
              title={t('DSE 常犯錯誤', 'HKDSE Exam Pitfalls')}
              items={[
                t(
                  '漏掉 cos A − cos B 前面的負號（−2 sin((A+B)/2) sin((A−B)/2)）！這是 M2 最常失分的公式。',
                  'Dropping the minus sign in cos A − cos B = −2 sin((A+B)/2) sin((A−B)/2).',
                ),
                t(
                  '把 sin A sin B 寫成 ½[cos(A+B) − cos(A−B)]，正確順序是 (A−B) 減 (A+B)！',
                  'Reversing sin A sin B: it is ½[cos(A−B) − cos(A+B)], NOT (A+B) − (A−B).',
                ),
                t(
                  '忘記積化和差前面的 ½ 係數，或忘記把和差化積的括號整體除以 2。',
                  'Forgetting the leading ½ in product-to-sum or forgetting /2 in both half-angles.',
                ),
              ]}
            />
          </>
        )}
      </InspectorPane>
    </StudioGrid>
  );
}

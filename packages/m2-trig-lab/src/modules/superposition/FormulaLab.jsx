import { useState } from 'react';
import { useLang } from '../../i18n/LanguageContext.jsx';
import { Panel, StepNav, PitfallCard } from '../../components/ui/Panel.jsx';
import { Slider } from '../../components/ui/Slider.jsx';
import { Tex } from '../../components/ui/Math.jsx';
import { FormulaCanvas } from './FormulaCanvas.jsx';
import { fmt } from '../../lib/format.js';

const SUM_STEPS = [
  {
    zh: '① 四條複角公式',
    en: '① The four compound-angle formulae',
    tex: '\\sin(A\\pm B)=\\sin A\\cos B\\pm\\cos A\\sin B',
    lines: [
      ['\\cos(A\\pm B)=\\cos A\\cos B\\mp\\sin A\\sin B', '正負號的上下對應要一致。', 'Keep the signs matched across the two lines.'],
      ['(1)\\ \\sin(A+B),\\quad (2)\\ \\sin(A-B)', '先把四條公式編號，方便相加減。', 'Number the four formulae so they can be added or subtracted.'],
      ['(3)\\ \\cos(A+B),\\quad (4)\\ \\cos(A-B)', '', ''],
    ],
    noteZh: '和差化積與積化和差不是另一套公式，而是這四條複角公式的加減組合。',
    noteEn: 'Sum-to-product and product-to-sum are not a separate family: they come from adding and subtracting these four identities.',
  },
  {
    zh: '② 相加與相減',
    en: '② Add and subtract',
    tex: '\\sin(A+B)+\\sin(A-B)=2\\sin A\\cos B',
    lines: [
      ['\\sin(A+B)-\\sin(A-B)=2\\cos A\\sin B', '正弦兩式相減。', 'Subtract the two sine identities.'],
      ['\\cos(A+B)+\\cos(A-B)=2\\cos A\\cos B', '餘弦兩式相加。', 'Add the two cosine identities.'],
      ['\\cos(A-B)-\\cos(A+B)=2\\sin A\\sin B', '注意是 (4) − (3)，不是 (3) − (4)。', 'Note it is (4) − (3), not (3) − (4).'],
    ],
    noteZh: '這一步其實已經證明了「積化和差」：把右邊的 2 除過去，就是四條積化和差公式。',
    noteEn: 'This step already proves product-to-sum: divide the factor 2 across to get the four product-to-sum formulae.',
  },
  {
    zh: '③ 反轉角色',
    en: '③ Reverse the roles',
    tex: 'u=A+B,\\qquad v=A-B',
    lines: [
      ['A=\\dfrac{u+v}{2},\\qquad B=\\dfrac{u-v}{2}', '把 A、B 解成 u、v 的表達式。', 'Solve for A and B in terms of u and v.'],
    ],
    noteZh: '現在把「兩個角的和與差」u、v 當成新的主角；原本的 A、B 就變成它們的平均數與半差。',
    noteEn: 'Treat the sum and difference u, v as the new variables; the original A, B become their average and half-difference.',
  },
  {
    zh: '④ 代入',
    en: '④ Substitute',
    tex: '\\sin u+\\sin v=2\\sin\\dfrac{u+v}{2}\\cos\\dfrac{u-v}{2}',
    lines: [
      ['\\sin u-\\sin v=2\\cos\\dfrac{u+v}{2}\\sin\\dfrac{u-v}{2}', '由 sin(A+B) − sin(A−B)。', 'From sin(A+B) − sin(A−B).'],
      ['\\cos u+\\cos v=2\\cos\\dfrac{u+v}{2}\\cos\\dfrac{u-v}{2}', '由 cos(A+B) + cos(A−B)。', 'From cos(A+B) + cos(A−B).'],
      ['\\cos u-\\cos v=-2\\sin\\dfrac{u+v}{2}\\sin\\dfrac{u-v}{2}', '由 (4) − (3) 的負號而來。', 'The minus comes from (4) − (3).'],
    ],
    noteZh: '代入時把 A、B 換成 (u+v)/2 與 (u−v)/2，四條和差化積公式便同時出現。',
    noteEn: 'Substituting A = (u+v)/2 and B = (u−v)/2 produces all four sum-to-product formulae at once.',
  },
  {
    zh: '⑤ 寫回 A、B',
    en: '⑤ Rename back to A and B',
    tex: '\\sin A+\\sin B=2\\sin\\dfrac{A+B}{2}\\cos\\dfrac{A-B}{2}',
    lines: [
      ['\\sin A-\\sin B=2\\cos\\dfrac{A+B}{2}\\sin\\dfrac{A-B}{2}', '正弦相減：餘弦在前。', 'Sine difference: cosine comes first.'],
      ['\\cos A+\\cos B=2\\cos\\dfrac{A+B}{2}\\cos\\dfrac{A-B}{2}', '餘弦相加：餘弦乘餘弦。', 'Cosine sum: cosine times cosine.'],
      ['\\cos A-\\cos B=-2\\sin\\dfrac{A+B}{2}\\sin\\dfrac{A-B}{2}', '餘弦相減：負號不可漏。', 'Cosine difference: do not drop the minus.'],
    ],
    noteZh: '最後把 u、v 改名為 A、B，就是課本上的四條和差化積公式。',
    noteEn: 'Renaming u, v back to A, B gives the four standard sum-to-product formulae.',
  },
];

const PRODUCT_STEPS = [
  {
    zh: '① 四條複角公式',
    en: '① The four compound-angle formulae',
    tex: '\\sin(A\\pm B)=\\sin A\\cos B\\pm\\cos A\\sin B',
    lines: [
      ['\\cos(A\\pm B)=\\cos A\\cos B\\mp\\sin A\\sin B', '四條公式是整個推導的起點。', 'These four identities are the starting point.'],
      ['(1)\\ \\sin(A+B),\\quad (2)\\ \\sin(A-B)', '編號有助追蹤相加減的組合。', 'Numbering helps track the additions and subtractions.'],
      ['(3)\\ \\cos(A+B),\\quad (4)\\ \\cos(A-B)', '', ''],
    ],
    noteZh: '積化和差的口訣不是死背，而是「哪兩條複角公式相加或相減會消去一項」。',
    noteEn: 'The product-to-sum formulae come from asking which two compound identities cancel one term when added or subtracted.',
  },
  {
    zh: '② (1) + (2)',
    en: '② (1) + (2)',
    tex: '\\sin(A+B)+\\sin(A-B)=2\\sin A\\cos B',
    lines: [
      ['\\sin A\\cos B=\\dfrac12\\big[\\sin(A+B)+\\sin(A-B)\\big]', '兩邊除以 2。', 'Divide both sides by 2.'],
    ],
    noteZh: '相加時 cos A sin B 一正一負，互相抵消，只剩 sin A cos B。',
    noteEn: 'When added, the cos A sin B terms cancel, leaving only sin A cos B.',
  },
  {
    zh: '③ (1) − (2)',
    en: '③ (1) − (2)',
    tex: '\\sin(A+B)-\\sin(A-B)=2\\cos A\\sin B',
    lines: [
      ['\\cos A\\sin B=\\dfrac12\\big[\\sin(A+B)-\\sin(A-B)\\big]', '兩邊除以 2。', 'Divide both sides by 2.'],
    ],
    noteZh: '相減時 sin A cos B 抵消，剩下 cos A sin B。注意是 cos 在前。',
    noteEn: 'When subtracted, sin A cos B cancels, leaving cos A sin B. Cosine comes first.',
  },
  {
    zh: '④ (3) + (4)',
    en: '④ (3) + (4)',
    tex: '\\cos(A+B)+\\cos(A-B)=2\\cos A\\cos B',
    lines: [
      ['\\cos A\\cos B=\\dfrac12\\big[\\cos(A+B)+\\cos(A-B)\\big]', '兩邊除以 2。', 'Divide both sides by 2.'],
    ],
    noteZh: '餘弦相加時，sin A sin B 一正一負抵消，只剩 cos A cos B。',
    noteEn: 'Adding the cosines cancels the sin A sin B terms, leaving cos A cos B.',
  },
  {
    zh: '⑤ (4) − (3)',
    en: '⑤ (4) − (3)',
    tex: '\\cos(A-B)-\\cos(A+B)=2\\sin A\\sin B',
    lines: [
      ['\\sin A\\sin B=\\dfrac12\\big[\\cos(A-B)-\\cos(A+B)\\big]', '兩邊除以 2。', 'Divide both sides by 2.'],
    ],
    noteZh: '用 (4) − (3) 而不是 (3) − (4)，才會有正號的 2 sin A sin B；這也是公式中「餘減餘，負正前」的來源。',
    noteEn: 'Use (4) − (3), not (3) − (4), to get positive 2 sin A sin B. This is where the minus sign in cos A − cos B comes from.',
  },
];

export function FormulaLab({ mode }) {
  const { t, lang } = useLang();
  const [step, setStep] = useState(0);
  const [A, setA] = useState(5);
  const [B, setB] = useState(2);
  const steps = mode === 'sum' ? SUM_STEPS : PRODUCT_STEPS;

  const x0 = 0.7;
  const lhs =
    mode === 'sum'
      ? Math.sin(A * x0) + Math.sin(B * x0)
      : Math.sin(A * x0) * Math.cos(B * x0);
  const rhs =
    mode === 'sum'
      ? 2 * Math.sin(((A + B) * x0) / 2) * Math.cos(((A - B) * x0) / 2)
      : 0.5 * (Math.sin((A + B) * x0) + Math.sin((A - B) * x0));
  const diff = Math.abs(lhs - rhs);

  return (
    <div className="space-y-4">
      <Panel
        eyebrow={t('公式推導 · DERIVATION', 'DERIVATION')}
        title={
          mode === 'sum'
            ? t('和差化積：從複角公式到半角和', 'Sum-to-product: from compound angles to half-angles')
            : t('積化和差：把乘積拆成加減', 'Product-to-sum: turn products into sums')
        }
        subtitle={t(
          '按「下一步」逐步揭曉；左邊的圖像把等式兩邊同時畫出，兩線重合即代表公式在該組 A、B 下成立。',
          'Press Next to reveal each step. The graph plots both sides; when the curves coincide, the identity holds for that pair of A and B.',
        )}
        bodyClassName="p-3 sm:p-4"
      >
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <span className="num text-[10px] uppercase tracking-[0.14em] text-mute">
            {mode === 'sum' ? t('和差化積', 'SUM-TO-PRODUCT') : t('積化和差', 'PRODUCT-TO-SUM')}
          </span>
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
        </div>

        <div className="grid gap-4 xl:grid-cols-[minmax(0,1.02fr)_minmax(0,0.98fr)]">
          <div className="flex min-w-0 flex-col">
            <div className="relative aspect-[16/9] w-full overflow-hidden rounded-xl border border-rule bg-white lg:aspect-auto lg:min-h-[260px] lg:flex-1">
              <FormulaCanvas mode={mode} A={A} B={B} lang={lang} />
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="flex items-center gap-1.5 text-[10px] text-graphite">
                <span className="inline-block h-0 w-4 border-t-[3px] border-[#2563EB]" />
                {mode === 'sum' ? t('左邊 sin(Ax) + sin(Bx)', 'LHS sin(Ax) + sin(Bx)') : t('左邊 sin(Ax) cos(Bx)', 'LHS sin(Ax) cos(Bx)')}
              </span>
              <span className="flex items-center gap-1.5 text-[10px] text-graphite">
                <span className="inline-block h-0 w-4 border-t-2 border-dashed border-[#E4572E]" />
                {mode === 'sum' ? t('右邊積化和差', 'RHS product form') : t('右邊和差化積', 'RHS sum form')}
              </span>
              <span className="num ml-auto text-[9.5px] text-mute">x ∈ [−2π, 2π]</span>
            </div>

            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <Slider
                label={t('角頻率 A', 'Angular frequency A')}
                value={A}
                min={1}
                max={8}
                step={0.25}
                onChange={setA}
                display={fmt(A, 2)}
                accent="#2563EB"
              />
              <Slider
                label={t('角頻率 B', 'Angular frequency B')}
                value={B}
                min={1}
                max={8}
                step={0.25}
                onChange={setB}
                display={fmt(B, 2)}
                accent="#E4572E"
              />
            </div>

            <div className="mt-3 rounded-lg border border-rule-soft bg-paper/60 px-3 py-2">
              <div className="flex items-center justify-between">
                <span className="eyebrow text-[9px]">{t('即時核對', 'Live check')}</span>
                <span className="num text-[9px] text-mute">x = {fmt(x0, 2)}</span>
              </div>
              <div className="mt-1 flex items-baseline justify-between gap-2">
                <span className="text-[10.5px] text-graphite">LHS</span>
                <span className="num text-[11.5px] font-semibold text-ink">{fmt(lhs, 6)}</span>
              </div>
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-[10.5px] text-graphite">RHS</span>
                <span className="num text-[11.5px] font-semibold text-ink">{fmt(rhs, 6)}</span>
              </div>
              <div className="mt-1 flex items-center justify-between border-t border-rule-soft pt-1">
                <span className="text-[10px] text-mute">|LHS − RHS|</span>
                <span className={`num text-[10.5px] font-semibold ${diff < 1e-9 ? 'text-signal' : 'text-coral'}`}>
                  {diff < 1e-9 ? '0' : diff.toExponential(2)} ✓
                </span>
              </div>
              <p className="mt-1 text-[9.5px] leading-snug text-mute">
                {t(
                  '圖中以 Ax、Bx 代入，A、B 同時作為角頻率；恆等式對任意 A、B 成立。',
                  'The graph substitutes Ax and Bx, treating A and B as angular frequencies; the identity holds for all A and B.',
                )}
              </p>
            </div>
          </div>

          <div className="min-w-0 space-y-2">
            {steps.map((s, i) => {
              const current = i === step;
              const done = i < step;
              return (
                <div
                  key={i}
                  className={`rounded-lg border p-2.5 transition-all duration-300 ${
                    current
                      ? 'border-signal/50 bg-signal-soft/40 shadow-[0_1px_0_rgba(14,124,123,0.08)]'
                      : done
                        ? 'border-rule bg-white'
                        : 'border-dashed border-rule bg-paper/40'
                  }`}
                  style={{ opacity: current ? 1 : done ? 0.82 : 0.5 }}
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <h4 className="text-[12px] font-semibold text-ink">{t(s.zh, s.en)}</h4>
                    <span className="num shrink-0 text-[8.5px] uppercase tracking-[0.14em] text-mute">
                      {t('第', 'Step')} {i + 1}
                    </span>
                  </div>

                  {i <= step ? (
                    <div className="mt-1.5 animate-[fade_320ms_ease-out] space-y-1">
                      <div className="overflow-x-auto rounded-md bg-white/70 px-2 py-1">
                        <Tex tex={s.tex} className="text-[12px]" />
                      </div>
                      {s.lines.map(([tex, noteZh, noteEn], j) => (
                        <div key={j} className="flex items-start gap-2">
                          <span className="mt-0.5 inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-signal/60" />
                          <div className="min-w-0">
                            <Tex tex={tex} className="text-[11.5px] text-ink" />
                            <p className="text-[10px] leading-snug text-graphite">{t(noteZh, noteEn)}</p>
                          </div>
                        </div>
                      ))}
                      <p className="pt-0.5 text-[10.5px] leading-relaxed text-graphite">{t(s.noteZh, s.noteEn)}</p>
                    </div>
                  ) : (
                    <p className="mt-1 min-h-[54px] text-[10.5px] leading-relaxed text-mute">
                      {t('按「下一步」揭曉這一步。', 'Press Next to reveal this step.')}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </Panel>

      <Panel
        eyebrow={t('公式總表 · FORMULA SHEET', 'FORMULA SHEET')}
        title={mode === 'sum' ? t('四條和差化積公式', 'The four sum-to-product formulae') : t('四條積化和差公式', 'The four product-to-sum formulae')}
        bodyClassName="p-4"
      >
        <div className="grid gap-2 sm:grid-cols-2">
          {(mode === 'sum'
            ? [
                ['\\sin A+\\sin B=2\\sin\\dfrac{A+B}{2}\\cos\\dfrac{A-B}{2}', '#2563EB'],
                ['\\sin A-\\sin B=2\\cos\\dfrac{A+B}{2}\\sin\\dfrac{A-B}{2}', '#2563EB'],
                ['\\cos A+\\cos B=2\\cos\\dfrac{A+B}{2}\\cos\\dfrac{A-B}{2}', '#E4572E'],
                ['\\cos A-\\cos B=-2\\sin\\dfrac{A+B}{2}\\sin\\dfrac{A-B}{2}', '#E4572E'],
              ]
            : [
                ['\\sin A\\cos B=\\dfrac12\\big[\\sin(A+B)+\\sin(A-B)\\big]', '#2563EB'],
                ['\\cos A\\sin B=\\dfrac12\\big[\\sin(A+B)-\\sin(A-B)\\big]', '#E4572E'],
                ['\\cos A\\cos B=\\dfrac12\\big[\\cos(A+B)+\\cos(A-B)\\big]', '#E4572E'],
                ['\\sin A\\sin B=\\dfrac12\\big[\\cos(A-B)-\\cos(A+B)\\big]', '#6D4AFF'],
              ]
          ).map(([tex, color]) => (
            <div key={tex} className="rounded-lg border border-rule bg-white px-3 py-2">
              <div className="overflow-x-auto">
                <Tex tex={tex} className="text-[12px]" />
              </div>
            </div>
          ))}
        </div>

        <div className="mt-2 rounded-lg border border-signal/20 bg-signal-soft/40 px-3 py-2">
          <div className="eyebrow text-[8.5px] text-signal">{t('記憶提示', 'Memory aid')}</div>
          <p className="mt-1 text-[11px] leading-relaxed text-graphite">
            {mode === 'sum'
              ? t(
                  '正加正，正在前；正減正，餘在前；餘加餘，餘乘餘；餘減餘，負正前。最後一條的負號最常漏。',
                  'sin + sin: sin first; sin − sin: cos first; cos + cos: cos times cos; cos − cos: minus sin sin. The last minus is the most commonly missed.',
                )
              : t(
                  '積化和差：先看「和」與「差」；sin cos 用 sin 的加減，cos cos 用 cos 的加，sin sin 用 cos 的差（順序是 A−B 減 A+B）。',
                  'Product-to-sum: sin cos uses sine of sum/difference; cos cos uses cosine of sum; sin sin uses cosine of difference, in the order (A−B) − (A+B).',
                )}
          </p>
        </div>
      </Panel>

      <PitfallCard
        title={t('DSE 常犯錯誤', 'Exam pitfalls')}
        items={
          mode === 'sum'
            ? [
                t(
                  '把 sin A − sin B 寫成 2 sin((A−B)/2) cos((A+B)/2)。正確順序是 2 cos((A+B)/2) sin((A−B)/2)：正弦相減，餘弦在前。',
                  'Writing sin A − sin B as 2 sin((A−B)/2) cos((A+B)/2). The correct order is 2 cos((A+B)/2) sin((A−B)/2): for a sine difference, cosine comes first.',
                ),
                t(
                  '漏掉 cos A − cos B 的負號。它是 −2 sin((A+B)/2) sin((A−B)/2)，不是正的。',
                  'Dropping the minus in cos A − cos B. It is −2 sin((A+B)/2) sin((A−B)/2), not positive.',
                ),
                t(
                  '把半角寫成 A/2 + B/2 卻忘了整體除以 2。公式內是 (A+B)/2 與 (A−B)/2，不是 A/2 + B。',
                  'Forgetting the overall division by 2. The arguments are (A+B)/2 and (A−B)/2, not A/2 + B.',
                ),
              ]
            : [
                t(
                  '漏掉 ½ 係數。每一條積化和差都有 ½，因為相加後會出現 2 倍。',
                  'Dropping the factor ½. Every product-to-sum formula has it because the addition produces a factor of 2.',
                ),
                t(
                  '把 cos A sin B 與 sin A cos B 的公式對調。sin A cos B 用 sin(A+B) + sin(A−B)；cos A sin B 用 sin(A+B) − sin(A−B)。',
                  'Swapping the sin A cos B and cos A sin B formulae. sin A cos B uses sin(A+B) + sin(A−B); cos A sin B uses sin(A+B) − sin(A−B).',
                ),
                t(
                  '把 sin A sin B 寫成 ½[cos(A+B) − cos(A−B)]。正確是 ½[cos(A−B) − cos(A+B)]，順序反了會變號。',
                  'Writing sin A sin B as ½[cos(A+B) − cos(A−B)]. The correct form is ½[cos(A−B) − cos(A+B)]; reversing the order changes the sign.',
                ),
              ]
        }
      />
    </div>
  );
}

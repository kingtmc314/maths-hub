import { useState } from 'react';
import { useLang } from '../../i18n/LanguageContext.jsx';
import { Panel, StepNav, Segmented, PitfallCard } from '../../components/ui/Panel.jsx';
import { Slider } from '../../components/ui/Slider.jsx';
import { Tex } from '../../components/ui/Math.jsx';
import { MultipleAngleCanvas, multiplePair } from './MultipleAngleCanvas.jsx';
import { fmt } from '../../lib/format.js';

const DOUBLE_STEPS = [
  {
    zh: '① 把 B 換成 A',
    en: '① Replace B by A',
    tex: '\\sin(A+B)=\\sin A\\cos B+\\cos A\\sin B',
    lines: [
      ['\\cos(A+B)=\\cos A\\cos B-\\sin A\\sin B', '把 B 換成 A，左邊就是 2A。', 'Set B = A; the left side becomes 2A.'],
      ['\\tan(A+B)=\\dfrac{\\tan A+\\tan B}{1-\\tan A\\tan B}', '三條複角公式同時推廣。', 'All three compound-angle formulae extend at once.'],
    ],
    noteZh: '二倍角不是新公式，而是複角公式在 B = A 時的特例。先寫出複角公式，再代入，就不需要死記。',
    noteEn: 'A double-angle formula is not new: it is the compound-angle formula with B = A. Write the compound formula first, then substitute.',
  },
  {
    zh: '② 正弦二倍角',
    en: '② Double-angle sine',
    tex: '\\sin 2A=\\sin A\\cos A+\\cos A\\sin A=2\\sin A\\cos A',
    lines: [
      ['\\sin(A+A)', '左邊是 sin(2A)。', 'The left side is sin(2A).'],
      ['2\\sin A\\cos A', '兩項相同，合併係數。', 'The two terms are equal, so add the coefficients.'],
    ],
    noteZh: '正弦二倍角只有一個形式：2 sin A cos A。考試中常用它把「兩個角的乘積」化成「一個角的倍角」。',
    noteEn: 'The sine double-angle has one form: 2 sin A cos A. It turns a product of two angles into a single double angle.',
  },
  {
    zh: '③ 餘弦二倍角',
    en: '③ Double-angle cosine',
    tex: '\\cos 2A=\\cos A\\cos A-\\sin A\\sin A=\\cos^2 A-\\sin^2 A',
    lines: [
      ['\\cos(A+A)', '左邊是 cos(2A)。', 'The left side is cos(2A).'],
      ['\\cos^2 A-\\sin^2 A', '餘弦複角公式是「餘餘減正正」。', 'The compound cosine formula is “cos cos minus sin sin”.'],
    ],
    noteZh: '注意餘弦二倍角是「減」，不是「加」；這是複角公式 cos(A+B) 的減號直接留下來的。',
    noteEn: 'The cosine double angle has a minus, inherited directly from cos(A+B).',
  },
  {
    zh: '④ 三種等價形式',
    en: '④ Three equivalent forms',
    tex: '\\cos 2A=1-2\\sin^2 A=2\\cos^2 A-1',
    lines: [
      ['\\sin^2 A+\\cos^2 A=1', '用平方恆等式把 cos² 或 sin² 換掉。', 'Use the Pythagorean identity to eliminate cos² or sin².'],
      ['1-2\\sin^2 A', '題目給 sin A 時用這個。', 'Use this when sin A is given.'],
      ['2\\cos^2 A-1', '題目給 cos A 時用這個。', 'Use this when cos A is given.'],
    ],
    noteZh: '同一個 cos 2A 有三張面孔；選哪一張，取決於題目給你 sin A 還是 cos A。',
    noteEn: 'The same cos 2A has three faces; choose the one that matches the information given.',
  },
  {
    zh: '⑤ 正切二倍角',
    en: '⑤ Double-angle tangent',
    tex: '\\tan 2A=\\dfrac{2\\tan A}{1-\\tan^2 A}',
    lines: [
      ['\\tan(A+A)=\\dfrac{\\tan A+\\tan A}{1-\\tan A\\tan A}', '由正切複角公式直接代入。', 'Substitute directly into the tangent compound formula.'],
      ['A\\ne\\dfrac{\\pi}{4}+\\dfrac{k\\pi}{2},\\quad A\\ne\\dfrac{\\pi}{2}+k\\pi', '分母 1 − tan²A ≠ 0，且 tan A 本身要有定義。', 'The denominator must be non-zero, and tan A itself must exist.'],
    ],
    noteZh: '正切二倍角的定義域最容易漏：除了 tan A 的漸近線，還要排除 tan²A = 1 的角度。',
    noteEn: 'The domain is the usual trap: exclude both the asymptotes of tan A and the angles where tan²A = 1.',
  },
];

const TRIPLE_STEPS = [
  {
    zh: '① 拆成 2A + A',
    en: '① Split 3A into 2A + A',
    tex: '\\sin 3A=\\sin(2A+A)=\\sin 2A\\cos A+\\cos 2A\\sin A',
    lines: [
      ['3A=2A+A', '把三倍角拆成「二倍角 + 單角」。', 'Write the triple angle as a double angle plus a single angle.'],
      ['\\sin(A+B)=\\sin A\\cos B+\\cos A\\sin B', '再用一次複角公式。', 'Apply the compound-angle formula once more.'],
    ],
    noteZh: '三倍角的推導策略是「降一級」：先用 2A + A 拆開，再把二倍角公式代入。',
    noteEn: 'The strategy is to reduce the degree: split 3A as 2A + A, then substitute the double-angle formulae.',
  },
  {
    zh: '② 代入二倍角',
    en: '② Substitute the double angles',
    tex: '=2\\sin A\\cos^2 A+(1-2\\sin^2 A)\\sin A',
    lines: [
      ['\\sin 2A=2\\sin A\\cos A', '第一項。', 'The first term.'],
      ['\\cos 2A=1-2\\sin^2 A', '選只含 sin 的形式，最後才能化成純 sin。', 'Choose the sine-only form so the result is purely in sin.'],
    ],
    noteZh: '為甚麼選 cos 2A = 1 − 2sin²A？因為目標是 sin 3A，最後要全部化成 sin。',
    noteEn: 'Why choose cos 2A = 1 − 2sin²A? Because the target is sin 3A, so everything should end up in sin.',
  },
  {
    zh: '③ 化簡正弦三倍角',
    en: '③ Simplify the triple-angle sine',
    tex: '=3\\sin A-4\\sin^3 A',
    lines: [
      ['2\\sin A(1-\\sin^2 A)+\\sin A-2\\sin^3 A', '展開 cos²A = 1 − sin²A。', 'Expand cos²A = 1 − sin²A.'],
      ['3\\sin A-4\\sin^3 A', '合併同類項。', 'Collect like terms.'],
    ],
    noteZh: '口訣「三正減四正三次」：3 sin A − 4 sin³A。可以用 A = 90° 快速檢查：3(1) − 4(1) = −1 = sin 270°。',
    noteEn: 'Remember 3 sin A − 4 sin³A. Check with A = 90°: 3(1) − 4(1) = −1 = sin 270°.',
  },
  {
    zh: '④ 餘弦三倍角',
    en: '④ Triple-angle cosine',
    tex: '\\cos 3A=4\\cos^3 A-3\\cos A',
    lines: [
      ['\\cos(2A+A)=\\cos 2A\\cos A-\\sin 2A\\sin A', '用餘弦複角公式。', 'Use the compound cosine formula.'],
      ['=(2\\cos^2 A-1)\\cos A-2\\sin^2 A\\cos A', '代入 cos 2A 與 sin 2A。', 'Substitute cos 2A and sin 2A.'],
      ['=4\\cos^3 A-3\\cos A', '把 sin² 換成 1 − cos²，化簡。', 'Replace sin² by 1 − cos² and simplify.'],
    ],
    noteZh: '正弦三倍角是「3 sin − 4 sin³」，餘弦三倍角是「4 cos³ − 3 cos」；係數 3 與 4 對調，別倒轉。',
    noteEn: 'Sine: 3 sin − 4 sin³. Cosine: 4 cos³ − 3 cos. The coefficients 3 and 4 swap places.',
  },
  {
    zh: '⑤ 正切三倍角',
    en: '⑤ Triple-angle tangent',
    tex: '\\tan 3A=\\dfrac{3\\tan A-\\tan^3 A}{1-3\\tan^2 A}',
    lines: [
      ['\\tan(2A+A)=\\dfrac{\\tan 2A+\\tan A}{1-\\tan 2A\\tan A}', '由正切複角公式出發。', 'Start from the tangent compound formula.'],
      ['A\\ne\\dfrac{\\pi}{6}+\\dfrac{k\\pi}{3}', '3A 不能是 π/2 + kπ。', '3A must avoid π/2 + kπ.'],
    ],
    noteZh: '正切三倍角的分母是 1 − 3tan²A；定義域是 A ≠ π/6 + kπ/3，包含所有使 tan 3A 無定義的角度。',
    noteEn: 'The denominator is 1 − 3tan²A; the domain is A ≠ π/6 + kπ/3, covering every angle where tan 3A is undefined.',
  },
];

export function MultipleAngleLab({ mode }) {
  const { t, lang } = useLang();
  const [step, setStep] = useState(0);
  const [fn, setFn] = useState('sin');
  const [angleDeg, setAngleDeg] = useState(30);
  const steps = mode === 'double' ? DOUBLE_STEPS : TRIPLE_STEPS;
  const pair = multiplePair(mode, fn);
  const rad = (angleDeg * Math.PI) / 180;
  const lhs = pair.lhs(rad);
  const rhs = pair.rhs(rad);
  const diff = Math.abs(lhs - rhs);

  return (
    <div className="space-y-4">
      <Panel
        eyebrow={t('倍角公式 · MULTIPLE ANGLES', 'MULTIPLE ANGLES')}
        title={
          mode === 'double'
            ? t('由複角公式推出二倍角', 'Double angles from the compound formulae')
            : t('由二倍角推出三倍角', 'Triple angles from the double angles')
        }
        subtitle={t(
          '按「下一步」逐行揭曉；左邊的圖像同時把左右兩邊畫出來，兩條線重合就代表恆等式成立。',
          'Press Next to reveal each line. The graph plots both sides at once; the curves coincide when the identity holds.',
        )}
        bodyClassName="p-3 sm:p-4"
      >
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <Segmented
            size="sm"
            value={fn}
            onChange={setFn}
            options={[
              { value: 'sin', label: 'sin' },
              { value: 'cos', label: 'cos' },
            ]}
          />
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
              <MultipleAngleCanvas mode={mode} fn={fn} angle={rad} lang={lang} />
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="flex items-center gap-1.5 text-[10px] text-graphite">
                <span className="inline-block h-0 w-4 border-t-[3px] border-[#2563EB]" />
                <Tex tex={pair.lhsTex} className="text-[10px]" />
              </span>
              <span className="flex items-center gap-1.5 text-[10px] text-graphite">
                <span className="inline-block h-0 w-4 border-t-2 border-dashed border-[#E4572E]" />
                <Tex tex={pair.rhsTex} className="text-[10px]" />
              </span>
              <span className="num ml-auto text-[9.5px] text-mute">x ∈ [−2π, 2π]</span>
            </div>

            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <Slider
                label={t('角度 x', 'Angle x')}
                value={angleDeg}
                min={-180}
                max={180}
                step={5}
                onChange={setAngleDeg}
                display={`${angleDeg}°`}
                accent="#0E7C7B"
              />
              <div className="rounded-lg border border-rule-soft bg-paper/60 px-3 py-2">
                <div className="eyebrow text-[9px]">{t('即時核對', 'Live check')}</div>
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
              </div>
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
        title={mode === 'double' ? t('二倍角公式', 'Double-angle formulae') : t('三倍角公式', 'Triple-angle formulae')}
        bodyClassName="p-4"
      >
        <div className="grid gap-2 sm:grid-cols-3">
          {(mode === 'double'
            ? [
                ['\\sin 2A=2\\sin A\\cos A', t('正弦', 'Sine'), '#2563EB'],
                ['\\cos 2A=\\cos^2 A-\\sin^2 A', t('餘弦', 'Cosine'), '#E4572E'],
                ['\\tan 2A=\\dfrac{2\\tan A}{1-\\tan^2 A}', t('正切', 'Tangent'), '#6D4AFF'],
              ]
            : [
                ['\\sin 3A=3\\sin A-4\\sin^3 A', t('正弦', 'Sine'), '#2563EB'],
                ['\\cos 3A=4\\cos^3 A-3\\cos A', t('餘弦', 'Cosine'), '#E4572E'],
                ['\\tan 3A=\\dfrac{3\\tan A-\\tan^3 A}{1-3\\tan^2 A}', t('正切', 'Tangent'), '#6D4AFF'],
              ]
          ).map(([tex, label, color]) => (
            <div key={tex} className="rounded-lg border border-rule bg-white px-3 py-2">
              <div className="eyebrow text-[8.5px]" style={{ color }}>
                {label}
              </div>
              <div className="mt-1 overflow-x-auto">
                <Tex tex={tex} className="text-[12px]" />
              </div>
            </div>
          ))}
        </div>

        {mode === 'double' ? (
          <div className="mt-2 rounded-lg border border-rule-soft bg-paper/60 px-3 py-2">
            <div className="overflow-x-auto">
              <Tex
                tex={String.raw`\begin{aligned}\cos 2A&=\cos^2 A-\sin^2 A\\ &=1-2\sin^2 A\\ &=2\cos^2 A-1\end{aligned}`}
                className="text-[12px]"
              />
            </div>
            <p className="mt-1 text-[10.5px] leading-snug text-graphite">
              {t(
                '同一個 cos 2A 有三種寫法；按題目給的是 sin A 還是 cos A 選用。',
                'The same cos 2A has three forms; choose according to whether sin A or cos A is given.',
              )}
            </p>
          </div>
        ) : (
          <div className="mt-2 rounded-lg border border-rule-soft bg-paper/60 px-3 py-2">
            <p className="text-[10.5px] leading-relaxed text-graphite">
              {t(
                '快速檢查：A = 90° 時，sin 270° = −1 = 3(1) − 4(1)；cos 270° = 0 = 4(0) − 3(0)。係數 3 與 4 在正弦、餘弦公式中對調。',
                'Quick check at A = 90°: sin 270° = −1 = 3(1) − 4(1), and cos 270° = 0 = 4(0) − 3(0). The coefficients 3 and 4 swap between sine and cosine.',
              )}
            </p>
          </div>
        )}
      </Panel>

      <PitfallCard
        title={t('DSE 常犯錯誤', 'Exam pitfalls')}
        items={
          mode === 'double'
            ? [
                t(
                  '把 cos 2A 寫成 cos²A + sin²A。餘弦二倍角是「減」：cos²A − sin²A。',
                  'Writing cos 2A as cos²A + sin²A. The double-angle cosine has a minus: cos²A − sin²A.',
                ),
                t(
                  '題目給 sin A，卻選了 2cos²A − 1，結果多繞一圈。給 sin A 用 1 − 2sin²A；給 cos A 用 2cos²A − 1。',
                  'Given sin A, choosing 2cos²A − 1 creates extra work. Use 1 − 2sin²A when sin A is given, and 2cos²A − 1 when cos A is given.',
                ),
                t(
                  '忘記 tan 2A 的定義域：既要排除 tan A 的漸近線 A = π/2 + kπ，也要排除分母為零的 A = π/4 + kπ/2。',
                  'Forgetting the domain of tan 2A: exclude both the asymptotes of tan A, A = π/2 + kπ, and the zeros of the denominator, A = π/4 + kπ/2.',
                ),
              ]
            : [
                t(
                  '把 sin 3A 寫成 3sin A。三倍角不是把角度乘以 3 再把函數值乘以 3。',
                  'Writing sin 3A as 3sin A. A triple angle is not three times the function value.',
                ),
                t(
                  '把正弦與餘弦三倍角的係數倒轉。正弦是 3sin A − 4sin³A；餘弦是 4cos³A − 3cos A。',
                  'Swapping the coefficients. Sine is 3sin A − 4sin³A; cosine is 4cos³A − 3cos A.',
                ),
                t(
                  '忘記 tan 3A 的定義域 A ≠ π/6 + kπ/3，或把分母寫成 1 − 3tan²A 時漏掉負號。',
                  'Forgetting the domain A ≠ π/6 + kπ/3, or losing the minus in the denominator 1 − 3tan²A.',
                ),
              ]
        }
      />
    </div>
  );
}

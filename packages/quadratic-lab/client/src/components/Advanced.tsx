import { useEffect, useState } from 'react';
import katex from 'katex';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  CircleHelp,
  Lightbulb,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  XCircle,
} from 'lucide-react';
import './Advanced.css';

type Language = 'zh' | 'en';
type Localized = { zh: string; en: string };
type Step = { title: Localized; description: Localized; formula: string };
type Example = {
  expression: string;
  name: Localized;
  detail: Localized;
  steps: Step[];
  vertex: string;
  options: string[];
  answer: number;
  hint: Localized;
};

const examples: Example[] = [
  {
    expression: String.raw`2x^2-8x+6`,
    name: { zh: '正的二次項係數', en: 'Positive leading coefficient' },
    detail: { zh: '先提出 2，再把括號內配成完全平方。', en: 'Factor out 2 first, then complete the square inside.' },
    steps: [
      {
        title: { zh: '從原式開始', en: 'Start with the original' },
        description: { zh: '觀察二次項係數是 2，先將含 x 的項放在一起。', en: 'The coefficient of x² is 2. Start by grouping the terms containing x.' },
        formula: String.raw`y=2x^2-8x+6`,
      },
      {
        title: { zh: '提出二次項係數', en: 'Factor out the leading coefficient' },
        description: { zh: '從前兩項提出 2，常數 6 留在括號外。', en: 'Factor 2 from the first two terms, leaving 6 outside.' },
        formula: String.raw`y=2(x^2-4x)+6`,
      },
      {
        title: { zh: '加上、減去同一個數', en: 'Add and subtract the same number' },
        description: { zh: '−4 的一半是 −2，平方是 4；在括號內同時加 4、減 4，等式不變。', en: 'Half of −4 is −2, and its square is 4. Add and subtract 4 inside the parentheses to keep the expression unchanged.' },
        formula: String.raw`y=2(x^2-4x+4-4)+6`,
      },
      {
        title: { zh: '寫成完全平方', en: 'Make a perfect square' },
        description: { zh: '前三項合成 (x−2)²；括號內的 −4 乘上外面的 2，得到 −8。', en: 'The first three terms form (x−2)²; the remaining −4 is multiplied by 2 to give −8.' },
        formula: String.raw`y=2(x-2)^2-8+6`,
      },
      {
        title: { zh: '整理並讀出頂點', en: 'Simplify and read the vertex' },
        description: { zh: '合併常數得到 −2。括號是 x−2，所以頂點的 x 坐標是 2。', en: 'Combine the constants to get −2. The bracket is x−2, so the x-coordinate of the vertex is 2.' },
        formula: String.raw`y=2(x-2)^2-2`,
      },
    ],
    vertex: String.raw`(2,-2)`,
    options: [String.raw`(-2,-2)`, String.raw`(2,-2)`, String.raw`(2,2)`],
    answer: 1,
    hint: { zh: '括號內的符號，要反過來讀成頂點的 x 坐標。', en: 'The x-coordinate has the opposite sign to the number inside the bracket.' },
  },
  {
    expression: String.raw`-x^2+6x-5`,
    name: { zh: '負的二次項係數', en: 'Negative leading coefficient' },
    detail: { zh: '小心提出負號，括號內的符號也會改變。', en: 'Watch the signs when factoring out a negative.' },
    steps: [
      {
        title: { zh: '從原式開始', en: 'Start with the original' },
        description: { zh: '二次項係數是 −1，拋物線開口向下。', en: 'The leading coefficient is −1, so the parabola opens downward.' },
        formula: String.raw`y=-x^2+6x-5`,
      },
      {
        title: { zh: '提出負號', en: 'Factor out the negative' },
        description: { zh: '前兩項提出 −1，括號中的 +6x 變成 −6x。', en: 'Factor −1 from the first two terms, changing +6x to −6x inside the parentheses.' },
        formula: String.raw`y=-(x^2-6x)-5`,
      },
      {
        title: { zh: '加上、減去同一個數', en: 'Add and subtract the same number' },
        description: { zh: '−6 的一半是 −3，平方是 9；括號內加 9 又減 9，等式不變。', en: 'Half of −6 is −3, and its square is 9. Adding and subtracting 9 inside keeps the expression unchanged.' },
        formula: String.raw`y=-(x^2-6x+9-9)-5`,
      },
      {
        title: { zh: '寫成完全平方', en: 'Make a perfect square' },
        description: { zh: '前三項是 (x−3)²；括號外的負號使剩下的 −9 變成 +9。', en: 'The first three terms form (x−3)²; the outside negative turns the remaining −9 into +9.' },
        formula: String.raw`y=-(x-3)^2+9-5`,
      },
      {
        title: { zh: '整理並讀出頂點', en: 'Simplify and read the vertex' },
        description: { zh: '合併常數得到 4。因為開口向下，頂點也是最高點。', en: 'Combine the constants to get 4. Since the parabola opens downward, its vertex is also its maximum point.' },
        formula: String.raw`y=-(x-3)^2+4`,
      },
    ],
    vertex: String.raw`(3,4)`,
    options: [String.raw`(3,-4)`, String.raw`(-3,4)`, String.raw`(3,4)`],
    answer: 2,
    hint: { zh: '提出負號後，每個括號內的項都要乘上 −1。', en: 'Every term inside the parentheses is multiplied by −1 after factoring.' },
  },
  {
    expression: String.raw`x^2+2px+q`,
    name: { zh: '含參數的二次式', en: 'A quadratic with parameters' },
    detail: { zh: '把 p 視為常數，一樣可以配成完全平方。', en: 'Treat p as a constant and complete the square in the same way.' },
    steps: [
      {
        title: { zh: '從原式開始', en: 'Start with the original' },
        description: { zh: '把 p、q 看作實數常數；x 的係數是 2p。', en: 'Treat p and q as real constants. The coefficient of x is 2p.' },
        formula: String.raw`y=x^2+2px+q`,
      },
      {
        title: { zh: '將含 x 的項分組', en: 'Group the x-terms' },
        description: { zh: '二次項係數已經是 1，可以直接在括號內配方。', en: 'The coefficient of x² is already 1, so we can complete the square inside the parentheses.' },
        formula: String.raw`y=(x^2+2px)+q`,
      },
      {
        title: { zh: '加上、減去同一個數', en: 'Add and subtract the same number' },
        description: { zh: '2p 的一半是 p，平方是 p²；同時加上和減去 p²，等式不變。', en: 'Half of 2p is p, and its square is p². Add and subtract p² to keep the expression unchanged.' },
        formula: String.raw`y=(x^2+2px+p^2-p^2)+q`,
      },
      {
        title: { zh: '寫成完全平方', en: 'Make a perfect square' },
        description: { zh: '將 x²+2px+p² 合成 (x+p)²，其餘項保持不變。', en: 'Combine x²+2px+p² into (x+p)² and leave the remaining terms unchanged.' },
        formula: String.raw`y=(x+p)^2-p^2+q`,
      },
      {
        title: { zh: '整理並讀出頂點', en: 'Simplify and read the vertex' },
        description: { zh: '因為 x+p = x−(−p)，頂點的 x 坐標是 −p，而不是 p。', en: 'Because x+p = x−(−p), the vertex has x-coordinate −p, not p.' },
        formula: String.raw`y=(x+p)^2+q-p^2`,
      },
    ],
    vertex: String.raw`(-p,\ q-p^2)`,
    options: [String.raw`(-p+1,\ q-p^2)`, String.raw`(-p,\ q-p^2+1)`, String.raw`(-p,\ q-p^2)`],
    answer: 2,
    hint: { zh: 'x+p 可以寫成 x−(−p)，別忘了頂點的橫坐標是 −p。', en: 'Write x+p as x−(−p): the vertex’s x-coordinate is −p.' },
  },
  {
    expression: String.raw`kx^2+px+q\quad(k\ne0)`,
    name: { zh: '一般係數的二次式', en: 'The general quadratic' },
    detail: { zh: '先提出 k；無論 k 是正或負，方法都適用。', en: 'Factor out k first; the method works for either sign of k.' },
    steps: [
      {
        title: { zh: '從原式開始', en: 'Start with the original' },
        description: { zh: 'k、p、q 為實數，且 k ≠ 0，才能稱為二次式並在下一步除以 k。', en: 'Let k, p and q be real, with k ≠ 0. This ensures a quadratic and allows division by k.' },
        formula: String.raw`y=kx^2+px+q\qquad(k\ne0)`,
      },
      {
        title: { zh: '提出二次項係數', en: 'Factor out the leading coefficient' },
        description: { zh: '從含 x 的兩項提出 k；因為 k ≠ 0，所以 p/k 有定義。', en: 'Factor k from the two x-terms. Since k ≠ 0, p/k is defined.' },
        formula: String.raw`y=k\left(x^2+\frac{p}{k}x\right)+q`,
      },
      {
        title: { zh: '加上、減去同一個數', en: 'Add and subtract the same number' },
        description: { zh: 'x 的係數 p/k 的一半是 p/(2k)；在括號內加、減其平方，等式不變。', en: 'Half of the x-coefficient p/k is p/(2k). Add and subtract its square inside the parentheses, preserving equality.' },
        formula: String.raw`y=k\left(x^2+\frac{p}{k}x+\left(\frac{p}{2k}\right)^2-\left(\frac{p}{2k}\right)^2\right)+q`,
      },
      {
        title: { zh: '寫成完全平方', en: 'Make a perfect square' },
        description: { zh: '前三項合成完全平方；剩下的負平方乘以 k，得到 −p²/(4k)。', en: 'The first three terms form a perfect square; multiplying the remaining negative square by k gives −p²/(4k).' },
        formula: String.raw`y=k\left(x+\frac{p}{2k}\right)^2-\frac{p^2}{4k}+q`,
      },
      {
        title: { zh: '整理並讀出頂點', en: 'Simplify and read the vertex' },
        description: { zh: '括號內是 x−(−p/(2k))。k > 0 時開口向上；k < 0 時開口向下。', en: 'The bracket is x−(−p/(2k)). The parabola opens up if k > 0 and down if k < 0.' },
        formula: String.raw`y=k\left(x+\frac{p}{2k}\right)^2+q-\frac{p^2}{4k}\qquad(k\ne0)`,
      },
    ],
    vertex: String.raw`\left(-\frac{p}{2k},\ q-\frac{p^2}{4k}\right)\quad(k\ne0)`,
    options: [
      String.raw`\left(-\frac{p}{2k},\ q-\frac{p^2}{4k}+1\right)`,
      String.raw`\left(-\frac{p}{2k},\ q-\frac{p^2}{4k}\right)`,
      String.raw`\left(-\frac{p}{2k}+1,\ q-\frac{p^2}{4k}\right)`,
    ],
    answer: 1,
    hint: { zh: '先提出 k，再取括號內 x 係數的一半；切記 k ≠ 0。', en: 'Factor out k first, then halve the x-coefficient inside. Remember k ≠ 0.' },
  },
];

const copy = {
  zh: {
    eyebrow: '進階練習 · COMPLETING THE SQUARE',
    title: '一步步，看見頂點',
    intro: '將二次式變成頂點式，讓每一個變化都有跡可循。',
    formLabel: '我們的目標',
    formNote: '頂點式讓頂點一目了然',
    selectLabel: '選擇一個例題',
    selectHint: '由數字到符號，循序探索',
    workspace: '配方推導',
    workspaceNote: '每一步都保留，方便回頭觀察',
    step: '步驟',
    of: '/',
    previous: '上一步',
    next: '下一步',
    play: '自動播放',
    pause: '暫停',
    replay: '重新播放',
    reset: '重置',
    vertex: '找到頂點',
    concept: '配方小提示',
    quizLabel: '檢查你的理解',
    quizTitle: '試試看，你找到了嗎？',
    quizQuestion: '這個二次函數的頂點是？',
    correct: '答對了！你已經掌握頂點的讀法。',
    incorrect: '還差一點，再檢查括號與常數項的符號。',
    retry: '可以再選一次。',
    choose: '選擇一個答案，立即查看結果。',
    selected: '已選擇',
  },
  en: {
    eyebrow: 'ADVANCED PRACTICE · COMPLETING THE SQUARE',
    title: 'Find the vertex, one step at a time.',
    intro: 'Transform a quadratic into vertex form and follow the reason behind every change.',
    formLabel: 'THE GOAL',
    formNote: 'Vertex form makes the vertex easy to see',
    selectLabel: 'Choose an example',
    selectHint: 'Explore from numbers to symbols',
    workspace: 'The working',
    workspaceNote: 'Each step stays visible so you can look back',
    step: 'STEP',
    of: '/',
    previous: 'Previous',
    next: 'Next step',
    play: 'Auto play',
    pause: 'Pause',
    replay: 'Play again',
    reset: 'Reset',
    vertex: 'Vertex found',
    concept: 'A little reminder',
    quizLabel: 'CHECK YOUR UNDERSTANDING',
    quizTitle: 'Your turn to find it',
    quizQuestion: 'What is the vertex of this quadratic?',
    correct: 'That’s right! You know how to read the vertex.',
    incorrect: 'Not quite. Check the signs in the bracket and the constant term.',
    retry: 'You can try another answer.',
    choose: 'Choose an answer to see how you did.',
    selected: 'Selected',
  },
};

function MathText({ latex, className = '' }: { latex: string; className?: string }) {
  return (
    <span
      className={`adv-math ${className}`}
      dangerouslySetInnerHTML={{ __html: katex.renderToString(latex, { throwOnError: false }) }}
    />
  );
}

export default function Advanced({ lang }: { lang: 'zh' | 'en' }) {
  const text = copy[lang];
  const [active, setActive] = useState(0);
  const [progress, setProgress] = useState<number[]>(() => examples.map(() => 0));
  const [answers, setAnswers] = useState<(number | null)[]>(() => examples.map(() => null));
  const [playing, setPlaying] = useState(false);
  const example = examples[active];
  const currentStep = progress[active];
  const answer = answers[active];
  const finished = currentStep === example.steps.length - 1;

  useEffect(() => {
    if (!playing) return;
    if (finished) {
      setPlaying(false);
      return;
    }
    const timer = window.setTimeout(() => {
      setProgress(previous => previous.map((value, index) =>
        index === active ? Math.min(value + 1, example.steps.length - 1) : value,
      ));
    }, 2200);
    return () => window.clearTimeout(timer);
  }, [active, example.steps.length, finished, playing, currentStep]);

  const setStep = (step: number) => {
    setPlaying(false);
    setProgress(previous => previous.map((value, index) => index === active ? step : value));
  };

  const selectExample = (index: number) => {
    setPlaying(false);
    setActive(index);
  };

  const togglePlay = () => {
    if (playing) {
      setPlaying(false);
      return;
    }
    if (finished) {
      setProgress(previous => previous.map((value, index) => index === active ? 0 : value));
    }
    setPlaying(true);
  };

  const reset = () => {
    setPlaying(false);
    setProgress(previous => previous.map((value, index) => index === active ? 0 : value));
    setAnswers(previous => previous.map((value, index) => index === active ? null : value));
  };

  return (
    <section className="advanced" lang={lang === 'zh' ? 'zh-Hant' : 'en'}>
      <div className="adv-shell">
        <header className="adv-hero">
          <div className="adv-hero-copy">
            <div className="adv-eyebrow"><Sparkles size={15} aria-hidden="true" /> {text.eyebrow}</div>
            <h1>{text.title}</h1>
            <p>{text.intro}</p>
          </div>
          <div className="adv-form-card">
            <div className="adv-form-label">{text.formLabel}</div>
            <MathText latex={String.raw`y=a(x-h)^2+v\quad(a\ne0)`} />
            <div className="adv-form-divider" />
            <div className="adv-form-bottom"><span>{text.formNote}</span><MathText latex={String.raw`(h,v)`} /></div>
          </div>
        </header>

        <div className="adv-section-heading">
          <div>
            <span className="adv-section-kicker">01 / {lang === 'zh' ? '例題' : 'EXAMPLES'}</span>
            <h2>{text.selectLabel}</h2>
          </div>
          <p>{text.selectHint}</p>
        </div>
        <div className="adv-examples" aria-label={text.selectLabel}>
          {examples.map((item, index) => (
            <button
              type="button"
              className={`adv-example ${index === active ? 'is-active' : ''}`}
              onClick={() => selectExample(index)}
              aria-pressed={index === active}
              key={item.expression}
            >
              <span className="adv-example-top"><span>{lang === 'zh' ? '例題' : 'EXAMPLE'} {String(index + 1).padStart(2, '0')}</span><span className="adv-example-dot" /></span>
              <MathText latex={item.expression} />
              <span className="adv-example-name">{item.name[lang]}</span>
            </button>
          ))}
        </div>

        <div className="adv-layout">
          <article className="adv-panel adv-workspace">
            <div className="adv-panel-header">
              <div>
                <span className="adv-section-kicker">02 / {lang === 'zh' ? '逐步推導' : 'STEP BY STEP'}</span>
                <h2>{text.workspace}</h2>
                <p>{example.detail[lang]}</p>
              </div>
              <div className="adv-counter"><span>{text.step}</span> {String(currentStep + 1).padStart(2, '0')} <span>{text.of} {String(example.steps.length).padStart(2, '0')}</span></div>
            </div>
            <div className="adv-progress" role="progressbar" aria-label={text.workspace} aria-valuemin={1} aria-valuemax={example.steps.length} aria-valuenow={currentStep + 1}>
              <span style={{ width: `${((currentStep + 1) / example.steps.length) * 100}%` }} />
            </div>
            <div className="adv-workspace-caption">{text.workspaceNote}</div>
            <div className="adv-timeline" aria-live="polite">
              {example.steps.slice(0, currentStep + 1).map((step, index) => (
                <div className={`adv-step ${index === currentStep ? 'is-current' : ''}`} key={`${active}-${index}`}>
                  <div className="adv-step-rail"><span className="adv-step-number">{index < currentStep ? <Check size={14} aria-hidden="true" /> : index + 1}</span></div>
                  <div className="adv-step-content">
                    <h3>{step.title[lang]}</h3>
                    <p>{step.description[lang]}</p>
                    <div className="adv-equation"><MathText latex={String.raw`\displaystyle ${step.formula}`} /></div>
                  </div>
                </div>
              ))}
              {finished && (
                <div className="adv-vertex" key={`vertex-${active}`}>
                  <span className="adv-vertex-icon"><Sparkles size={17} aria-hidden="true" /></span>
                  <span className="adv-vertex-text">{text.vertex}</span>
                  <MathText latex={String.raw`\displaystyle ${example.vertex}`} />
                </div>
              )}
            </div>
            <div className="adv-controls">
              <div className="adv-controls-primary">
                <button type="button" className="adv-button adv-button-outline" onClick={() => setStep(currentStep - 1)} disabled={currentStep === 0}><ArrowLeft size={16} aria-hidden="true" />{text.previous}</button>
                <button type="button" className="adv-button adv-button-primary" onClick={() => setStep(currentStep + 1)} disabled={finished}>{text.next}<ArrowRight size={16} aria-hidden="true" /></button>
              </div>
              <div className="adv-controls-secondary">
                <button type="button" className="adv-text-button" onClick={togglePlay}>{playing ? <Pause size={16} aria-hidden="true" /> : <Play size={16} aria-hidden="true" />}{playing ? text.pause : finished ? text.replay : text.play}</button>
                <button type="button" className="adv-text-button" onClick={reset}><RotateCcw size={15} aria-hidden="true" />{text.reset}</button>
              </div>
            </div>
          </article>

          <aside className="adv-sidebar">
            <div className="adv-tip">
              <span className="adv-tip-icon"><Lightbulb size={19} aria-hidden="true" /></span>
              <div><h3>{text.concept}</h3><p>{example.hint[lang]}</p></div>
            </div>
            <div className="adv-panel adv-quiz">
              <div className="adv-quiz-icon"><CircleHelp size={21} aria-hidden="true" /></div>
              <span className="adv-section-kicker">{text.quizLabel}</span>
              <h2>{text.quizTitle}</h2>
              <p className="adv-quiz-question">{text.quizQuestion}</p>
              <div className="adv-quiz-expression"><MathText latex={String.raw`y=${example.expression}`} /></div>
              <div className="adv-options" role="group" aria-label={text.quizQuestion}>
                {example.options.map((option, index) => {
                  const selected = answer === index;
                  const state = selected ? (index === example.answer ? 'is-correct' : 'is-incorrect') : '';
                  return (
                    <button
                      type="button"
                      className={`adv-option ${state}`}
                      key={option}
                      aria-pressed={selected}
                      onClick={() => setAnswers(previous => previous.map((value, itemIndex) => itemIndex === active ? index : value))}
                    >
                      <span className="adv-option-letter">{String.fromCharCode(65 + index)}</span>
                      <MathText latex={option} />
                      {selected && (index === example.answer ? <CheckCircle2 className="adv-option-result" size={18} aria-hidden="true" /> : <XCircle className="adv-option-result" size={18} aria-hidden="true" />)}
                    </button>
                  );
                })}
              </div>
              <div className={`adv-feedback ${answer === null ? '' : answer === example.answer ? 'is-correct' : 'is-incorrect'}`} aria-live="polite">
                {answer === null ? text.choose : answer === example.answer ? text.correct : `${text.incorrect} ${text.retry}`}
              </div>
            </div>
          </aside>
        </div>
      </div>
    </section>
  );
}

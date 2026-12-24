import { useEffect, useMemo, useState } from 'react';
import { ArrowDownToLine, ArrowUpRight, BookOpen, CheckCircle2, ChevronLeft, ChevronRight, Lightbulb, Pause, PencilLine, Play, RotateCcw } from 'lucide-react';
import katex from 'katex';
import { prefersReducedMotion, useReducedMotion } from './useReducedMotion';
import './exam-reference.css';

type Lang = 'zh' | 'en';
type Pair = { zh: string; en: string };
type Kind = 'raw' | 'frequency' | 'interval';
type Source = {
  year: string;
  paper: string;
  question: string;
  url: string;
  provenance: Pair;
  description: Pair;
};
type Exercise = {
  kind: Kind;
  text: string;
  display: string;
  prompt: Pair;
  steps: Pair[];
  answer: Pair;
};
type TopicReference = {
  label: Pair;
  source: Source;
  focus: Pair;
  exercise: Exercise;
};

const p = (zh: string, en: string): Pair => ({ zh, en });
const source2020 = 'https://www.hkeaa.edu.hk/DocLibrary/HKDSE/Subject_Information/math/2020-Sample-MATH-CP-Level5-E.pdf';
const source2019 = 'https://dse247.com/wp-content/uploads/storage/Maths%20/Maths%20English%20version/DSE/2019/2019p2.pdf';

const sources = {
  q9: {
    year: '2020', paper: '1', question: '9', url: `${source2020}#page=7`,
    provenance: p('考評局考生答卷示例，並非評卷參考', 'HKEAA candidate-answer exemplar, not a marking scheme'),
    description: p('題目提供一個有關學生修讀科目數目的頻數表，要求求平均數、中位數及標準差，並考慮加入一名學生後中位數的變化。', 'A frequency table describes how many subjects students take. The question asks for the mean, median and standard deviation, then considers the median after one student joins.'),
  },
  q11: {
    year: '2020', paper: '1', question: '11', url: `${source2020}#page=9`,
    provenance: p('考評局考生答卷示例，並非評卷參考', 'HKEAA candidate-answer exemplar, not a marking scheme'),
    description: p('一個幹葉圖有未知數字；題目以分佈域是四分位數間距三倍的條件求該數字，再求隨機選出的數值不少於眾數的概率。', 'A stem-and-leaf plot has an unknown digit. The range is three times the interquartile range; a later part asks for the probability of a value not less than the mode.'),
  },
  q29: {
    year: '2019', paper: '2', question: '29', url: `${source2019}#page=10`,
    provenance: p('第三方試卷轉載，並非考評局網站', 'Third-party paper reproduction, not the HKEAA site'),
    description: p('題目問哪些量度可以從箱線圖得出，選項涉及分佈域、標準差及四分位數間距。', 'The question asks which measures can be obtained from a box-and-whisker plot, considering range, standard deviation and interquartile range.'),
  },
  q45: {
    year: '2019', paper: '2', question: '45', url: `${source2019}#page=15`,
    provenance: p('第三方試卷轉載，並非考評局網站', 'Third-party paper reproduction, not the HKEAA site'),
    description: p('每個數據先乘 6 再加 5，題目比較變換後的平均數、分佈域及方差。', 'Each value is multiplied by 6 and then increased by 5. The question compares the transformed mean, range and variance.'),
  },
  q44: {
    year: '2019', paper: '2', question: '44', url: `${source2019}#page=15`,
    provenance: p('第三方試卷轉載，並非考評局網站', 'Third-party paper reproduction, not the HKEAA site'),
    description: p('題目給出考試成績的標準差，以及一人的分數和標準分，要求利用另一人的標準分推算其分數。', 'Given a standard deviation and one student’s score and standard score, the question asks for another student’s score from their standard score.'),
  },
} satisfies Record<string, Source>;

const quartileData = '2, 4, 6, 8, 10, 12, 14, 16';
const transformData = '1, 3, 3, 5';
const simpleData = '2, 4, 4, 6';

const workedMath: Record<string, {steps:string[]; answer:string}> = {
  mean:{steps:['n=1+2+1=4','\\sum fx=2(1)+4(2)+6(1)=16'],answer:'\\bar{x}=\\frac{16}{4}=4'},
  median:{steps:['\\frac{2+4}{2}=3','x_3=2'],answer:'3\\longrightarrow 2,\\quad \\Delta=-1'},
  mode:{steps:['f(15)=3','P(X\\geq15)=\\frac{4}{8}'],answer:'\\operatorname{mode}=15,\\quad P=\\frac12'},
  q1:{steps:['2,4,6,8','Q_1=\\frac{4+6}{2}'],answer:'Q_1=5'},
  q3:{steps:['10,12,14,16','Q_3=\\frac{12+14}{2}'],answer:'Q_3=13'},
  iqr:{steps:['Q_1=5','Q_3=13'],answer:'\\mathrm{IQR}=13-5=8'},
  range:{steps:['x_{\\min}=2,\\quad x_{\\max}=16','\\mathrm{range}=x_{\\max}-x_{\\min}'],answer:'\\mathrm{range}=16-2=14'},
  sd:{steps:['\\bar{x}=4,\\quad (x_i-\\bar{x})^2=4,0,0,4','\\sigma^2=\\frac{4+0+0+4}{4}=2'],answer:'\\sigma=\\sqrt{2}'},
  variance:{steps:['\\bar{x}=3,\\quad \\sigma^2=2','\\sigma_y^2=6^2\\sigma_x^2'],answer:'\\sigma_x^2=2,\\quad \\sigma_y^2=72'},
  centralTransform:{steps:['\\bar{x}=3,\\quad \\operatorname{median}(x)=3','y=11,23,23,35'],answer:'\\bar{y}=\\operatorname{median}(y)=23'},
  spreadTransform:{steps:['R_x=4,\\quad \\sigma_x^2=2','R_y=6R_x,\\quad \\sigma_y^2=6^2\\sigma_x^2'],answer:'R_y=24,\\quad \\sigma_y^2=72'},
  charts:{steps:['(\\min,Q_1,Q_2,Q_3,\\max)=(2,5,9,13,16)','R=16-2,\\quad \\mathrm{IQR}=13-5'],answer:'R=14,\\quad \\mathrm{IQR}=8'},
  z:{steps:['\\bar{x}=4,\\quad \\sigma^2=2,\\quad \\sigma=\\sqrt2','z=\\frac{x-\\bar{x}}{\\sigma}'],answer:'z=\\frac{6-4}{\\sqrt2}=\\sqrt2'},
};
function MathLine({ tex }: { tex: string }) {
  const html = useMemo(() => katex.renderToString(tex, { throwOnError: false, strict: 'ignore' }), [tex]);
  return <span className="er-math" dangerouslySetInnerHTML={{ __html: html }} />;
}

const STEP_DELAY_MS = 5250;

function SolutionPlayer({ exercise, math, lang }: {
  exercise: Exercise;
  math: { steps: string[]; answer: string };
  lang: Lang;
}) {
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  const reduced = useReducedMotion(setPlaying);
  const total = exercise.steps.length + 1;
  const t = (zh: string, en: string) => lang === 'zh' ? zh : en;

  useEffect(() => {
    if (!playing || reduced || step >= total) return;
    const timer = window.setTimeout(() => {
      if (prefersReducedMotion()) { setPlaying(false); return; }
      const next = step + 1;
      setStep(next);
      if (next === total) setPlaying(false);
    }, STEP_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [playing, reduced, step, total]);

  useEffect(() => {
    const pauseWhenHidden = () => {
      if (document.hidden) setPlaying(false);
    };
    document.addEventListener('visibilitychange', pauseWhenHidden);
    return () => document.removeEventListener('visibilitychange', pauseWhenHidden);
  }, []);

  const togglePlayback = () => {
    if (prefersReducedMotion()) return;
    if (playing) {
      setPlaying(false);
    } else if (step === 0 || step === total) {
      setStep(1);
      setPlaying(total > 1);
    } else {
      setPlaying(true);
    }
  };
  const goToStep = (next: number) => {
    setPlaying(false);
    setStep(Math.max(0, Math.min(next, total)));
  };
  const currentText = step === 0
    ? t('尚未開始。', 'Not started yet.')
    : step === total ? exercise.answer[lang] : exercise.steps[step - 1][lang];

  return <details className="er-solution" onToggle={(event) => {
    if (!event.currentTarget.open) setPlaying(false);
  }}>
    <summary>{t('查看逐步解法', 'See the step-by-step solution')} <span aria-hidden="true">+</span></summary>
    <div className="er-player">
      <div className="er-progress-heading">
        <strong>{t('推導進度', 'Solution progress')}</strong>
        <span>{t(`第 ${step} / ${total} 步`, `Step ${step} of ${total}`)}</span>
      </div>
      <progress className="er-progress" value={step} max={total} aria-label={t('推導進度', 'Solution progress')} />
      <p className="er-player-hint">{t('按播放自動前進，或自行逐步查看。', 'Play to advance automatically, or move through the steps yourself.')}</p>

      <div className="er-controls" role="group" aria-label={t('解法播放控制', 'Solution playback controls')}>
        <button type="button" className="er-play" disabled={reduced} title={reduced ? t('已啟用減少動態效果，請手動逐步瀏覽。', 'Reduced motion is enabled; navigate steps manually.') : undefined} onClick={togglePlayback}>
          {playing ? <Pause size={15} aria-hidden="true" /> : <Play size={15} aria-hidden="true" />}
          {playing ? t('暫停', 'Pause') : step === total ? t('重播', 'Replay') : t('播放', 'Play')}
        </button>
        <button type="button" onClick={() => goToStep(step - 1)} disabled={step === 0}>
          <ChevronLeft size={15} aria-hidden="true" />{t('前一步', 'Previous')}
        </button>
        <button type="button" onClick={() => goToStep(step + 1)} disabled={step === total}>
          <ChevronRight size={15} aria-hidden="true" />{t('下一步', 'Next')}
        </button>
        <button type="button" onClick={() => goToStep(0)} disabled={step === 0 && !playing}>
          <RotateCcw size={14} aria-hidden="true" />{t('重置', 'Reset')}
        </button>
      </div>
      {reduced && <p className="er-player-hint" role="status">{t('已依減少動態效果設定停用自動播放；仍可手動逐步瀏覽。', 'Autoplay is disabled because reduced motion is preferred; manual steps remain available.')}</p>}

      <span className="er-sr-only" role="status" aria-live="polite" aria-atomic="true">
        {t(`第 ${step} / ${total} 步。`, `Step ${step} of ${total}. `)}{currentText}
      </span>
      {step === 0 ? <div className="er-step-empty">{t('準備好了嗎？由第一步開始。', 'Ready? Start with the first step.')}</div> :
        <ol className="er-step-list">
          {exercise.steps.slice(0, step).map((text, index) => <li className="er-step" key={index} aria-current={step === index + 1 ? 'step' : undefined}>
            <span className="er-step-number" aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
            <div className="er-step-content">
              <p>{text[lang]}</p>
              <div className="er-formula" role="region" tabIndex={0} aria-label={t('公式', 'Formula')}><MathLine tex={math.steps[index]} /></div>
            </div>
          </li>)}
          {step === total && <li className="er-step er-answer" aria-current="step">
            <span className="er-step-number" aria-hidden="true"><CheckCircle2 size={16} /></span>
            <div className="er-step-content">
              <strong>{t('答案', 'Answer')}</strong>
              <p>{exercise.answer[lang]}</p>
              <div className="er-formula" role="region" tabIndex={0} aria-label={t('答案公式', 'Answer formula')}><MathLine tex={math.answer} /></div>
            </div>
          </li>}
        </ol>}
    </div>
  </details>;
}

// Each example is newly written for this interface, not transcribed exam data.
const references: Record<string, TopicReference> = {
  mean: {
    label: p('平均數', 'Mean'), source: sources.q9,
    focus: p('把數值乘以頻數後相加，再除以總頻數。這題同時涉及其他統計量。', 'Multiply each value by its frequency and divide the total by the number of observations. This question also tests other measures.'),
    exercise: {
      kind: 'frequency', text: '2, 1\n4, 2\n6, 1', display: '2 → 1    4 → 2    6 → 1',
      prompt: p('數值與頻數如上，求平均數。', 'Find the mean from these values and frequencies.'),
      steps: [p('總頻數 = 1 + 2 + 1 = 4。', 'Total frequency = 1 + 2 + 1 = 4.'), p('加權總和 = 2 × 1 + 4 × 2 + 6 × 1 = 16。', 'Weighted sum = 2 × 1 + 4 × 2 + 6 × 1 = 16.')],
      answer: p('平均數 = 16 ÷ 4 = 4。', 'Mean = 16 ÷ 4 = 4.'),
    },
  },
  median: {
    label: p('中位數', 'Median'), source: sources.q9,
    focus: p('先用累積頻數找中間位置；加入一項後，總項數和中間位置都要重新計算。', 'Use cumulative frequency to locate the middle. After adding an observation, recalculate both the count and the middle position.'),
    exercise: {
      kind: 'frequency', text: '2, 2\n4, 2', display: '2 → 2    4 → 2',
      prompt: p('求中位數；若再加入一項數值 2，新的中位數是多少？', 'Find the median. What is the new median if one more value of 2 is added?'),
      steps: [p('原本數據為 2、2、4、4，中間兩項的平均為 3。', 'Initially the observations are 2, 2, 4, 4; the middle pair averages to 3.'), p('加入後為 2、2、2、4、4，第 3 項是 2。', 'After the addition they are 2, 2, 2, 4, 4; the third value is 2.')],
      answer: p('中位數由 3 變成 2，減少 1。', 'The median changes from 3 to 2, a decrease of 1.'),
    },
  },
  mode: {
    label: p('眾數', 'Mode'), source: sources.q11,
    focus: p('先找出頻數最高的數值。題目的「不少於」包括等於眾數的數據。', 'First find the most frequent value. “Not less than” includes observations equal to the mode.'),
    exercise: {
      kind: 'raw', text: '11, 12, 12, 13, 15, 15, 15, 17', display: '11, 12, 12, 13, 15, 15, 15, 17',
      prompt: p('求眾數，並求隨機選一項時數值不少於眾數的概率。', 'Find the mode and the probability that a randomly chosen value is not less than it.'),
      steps: [p('15 出現 3 次，比其他數值多。', '15 appears 3 times, more than any other value.'), p('不少於 15 的共有 4 項；總數為 8 項。', 'There are 4 values at least 15, out of 8 observations.')],
      answer: p('眾數 = 15；概率 = 4 ÷ 8 = 1/2。', 'Mode = 15; probability = 4 ÷ 8 = 1/2.'),
    },
  },
  q1: {
    label: p('下四分位數', 'Lower quartile'), source: sources.q11,
    focus: p('求四分位數間距時，先定位下四分位數 Q₁。這道綜合題並非只問 Q₁。', 'To find the interquartile range, first locate the lower quartile Q₁. The mixed question is not solely about Q₁.'),
    exercise: {
      kind: 'raw', text: quartileData, display: quartileData,
      prompt: p('求這 8 項數據的下四分位數 Q₁。', 'Find the lower quartile Q₁ of these 8 observations.'),
      steps: [p('較小一半是 2、4、6、8。', 'The lower half is 2, 4, 6, 8.'), p('取這一半中間兩項的平均： (4 + 6) ÷ 2。', 'Average the middle two values of this half: (4 + 6) ÷ 2.')],
      answer: p('Q₁ = 5。', 'Q₁ = 5.'),
    },
  },
  q3: {
    label: p('上四分位數', 'Upper quartile'), source: sources.q11,
    focus: p('求四分位數間距時，亦要定位上四分位數 Q₃。這道綜合題並非只問 Q₃。', 'To find the interquartile range, also locate the upper quartile Q₃. The mixed question is not solely about Q₃.'),
    exercise: {
      kind: 'raw', text: quartileData, display: quartileData,
      prompt: p('求這 8 項數據的上四分位數 Q₃。', 'Find the upper quartile Q₃ of these 8 observations.'),
      steps: [p('較大一半是 10、12、14、16。', 'The upper half is 10, 12, 14, 16.'), p('取這一半中間兩項的平均： (12 + 14) ÷ 2。', 'Average the middle two values of this half: (12 + 14) ÷ 2.')],
      answer: p('Q₃ = 13。', 'Q₃ = 13.'),
    },
  },
  iqr: {
    label: p('四分位數間距', 'Interquartile range'), source: sources.q11,
    focus: p('從排序後的數據求 Q₁ 和 Q₃，再計算 Q₃ − Q₁；題目把它與分佈域連繫起來。', 'Find Q₁ and Q₃ in the ordered data, then subtract Q₁ from Q₃. The question relates this spread to the range.'),
    exercise: {
      kind: 'raw', text: quartileData, display: quartileData,
      prompt: p('求這組數據的四分位數間距。', 'Find the interquartile range of this dataset.'),
      steps: [p('下半組為 2、4、6、8，所以 Q₁ = 5。', 'The lower half is 2, 4, 6, 8, so Q₁ = 5.'), p('上半組為 10、12、14、16，所以 Q₃ = 13。', 'The upper half is 10, 12, 14, 16, so Q₃ = 13.')],
      answer: p('四分位數間距 = 13 − 5 = 8。', 'Interquartile range = 13 − 5 = 8.'),
    },
  },
  range: {
    label: p('分佈域', 'Range'), source: sources.q11,
    focus: p('先從幹葉圖辨認最大值與最小值；再把分佈域與四分位數間距比較。', 'Identify the maximum and minimum from the stem-and-leaf plot, then compare the range with the interquartile range.'),
    exercise: {
      kind: 'raw', text: quartileData, display: quartileData,
      prompt: p('求這組數據的分佈域。', 'Find the range of this dataset.'),
      steps: [p('最小值為 2，最大值為 16。', 'The minimum is 2 and the maximum is 16.'), p('以最大值減去最小值。', 'Subtract the minimum from the maximum.')],
      answer: p('分佈域 = 16 − 2 = 14。', 'Range = 16 − 2 = 14.'),
    },
  },
  sd: {
    label: p('標準差', 'Standard deviation'), source: sources.q9,
    focus: p('頻數表中每個平方離差要按頻數計算；這個練習使用總體標準差。', 'In a frequency table, weight squared deviations by frequency. The practice below uses population standard deviation.'),
    exercise: {
      kind: 'raw', text: simpleData, display: simpleData,
      prompt: p('求這組數據的總體標準差。', 'Find the population standard deviation of this dataset.'),
      steps: [p('平均數為 4；平方離差依次是 4、0、0、4。', 'The mean is 4; the squared deviations are 4, 0, 0, 4.'), p('總體方差 = (4 + 0 + 0 + 4) ÷ 4 = 2。', 'Population variance = (4 + 0 + 0 + 4) ÷ 4 = 2.')],
      answer: p('總體標準差 = √2 ≈ 1.41。', 'Population standard deviation = √2 ≈ 1.41.'),
    },
  },
  variance: {
    label: p('方差', 'Variance'), source: sources.q45,
    focus: p('方差會隨乘數的平方改變，平移則不影響方差。不要把加上的常數直接加到方差。', 'Variance changes by the square of the multiplier; shifting has no effect. Do not add the shift to the variance.'),
    exercise: {
      kind: 'raw', text: transformData, display: transformData,
      prompt: p('求原數據的總體方差；再求每項變為 6x + 5 後的方差。', 'Find the population variance, then the variance after every value becomes 6x + 5.'),
      steps: [p('原平均數 = 3；平方離差的平均 = (4 + 0 + 0 + 4) ÷ 4 = 2。', 'The original mean is 3; the average squared deviation is (4 + 0 + 0 + 4) ÷ 4 = 2.'), p('乘 6 令方差乘 6²；加 5 不影響方差。', 'Multiplying by 6 multiplies variance by 6²; adding 5 does not affect it.')],
      answer: p('原方差 = 2；新方差 = 36 × 2 = 72。', 'Original variance = 2; new variance = 36 × 2 = 72.'),
    },
  },
  centralTransform: {
    label: p('集中趨勢的變換', 'Transforming centre'), source: sources.q45,
    focus: p('每項作 y = 6x + 5 時，平均數也變成 6 倍再加 5；題目亦比較離差。', 'Under y = 6x + 5, the mean is also multiplied by 6 and increased by 5. The question also compares spread.'),
    exercise: {
      kind: 'raw', text: transformData, display: transformData,
      prompt: p('每項變為 y = 6x + 5，求變換後的平均數及中位數。', 'Every value becomes y = 6x + 5. Find the new mean and median.'),
      steps: [p('原平均數和中位數均為 3。', 'The original mean and median are both 3.'), p('新數據為 11、23、23、35。', 'The transformed data are 11, 23, 23, 35.')],
      answer: p('新平均數 = 新中位數 = 6 × 3 + 5 = 23。', 'New mean = new median = 6 × 3 + 5 = 23.'),
    },
  },
  spreadTransform: {
    label: p('離差的變換', 'Transforming spread'), source: sources.q45,
    focus: p('加 5 不改變離差；乘 6 令分佈域乘 6，方差則乘 6²。', 'Adding 5 leaves spread unchanged; multiplying by 6 multiplies the range by 6 and the variance by 6².'),
    exercise: {
      kind: 'raw', text: transformData, display: transformData,
      prompt: p('每項變為 y = 6x + 5，比較變換前後的分佈域及總體方差。', 'Every value becomes y = 6x + 5. Compare the range and population variance before and after.'),
      steps: [p('原分佈域 = 5 − 1 = 4；原平均數 = 3，方差 = 2。', 'Original range = 5 − 1 = 4; original mean = 3 and variance = 2.'), p('平移不影響離差；分佈域乘 6，方差乘 36。', 'The shift does not change spread; range is multiplied by 6 and variance by 36.')],
      answer: p('分佈域：4 → 24；方差：2 → 72。', 'Range: 4 → 24; variance: 2 → 72.'),
    },
  },
  charts: {
    label: p('統計圖表', 'Statistical graphs'), source: sources.q29,
    focus: p('箱線圖顯示五數摘要，因此可求分佈域和四分位數間距；單靠五數摘要不能確定標準差。', 'A box plot shows the five-number summary, so range and IQR can be found; the summary alone does not determine standard deviation.'),
    exercise: {
      kind: 'raw', text: quartileData, display: quartileData,
      prompt: p('畫箱線圖時需要哪五個數值？用它們求分佈域及四分位數間距。', 'What five values are needed for a box plot? Use them to find the range and interquartile range.'),
      steps: [p('最小值、Q₁、中位數、Q₃、最大值依次為 2、5、9、13、16。', 'Minimum, Q₁, median, Q₃ and maximum are 2, 5, 9, 13, 16.'), p('分佈域用最大值減最小值；四分位數間距用 Q₃ 減 Q₁。', 'Subtract minimum from maximum for range, and Q₁ from Q₃ for IQR.')],
      answer: p('分佈域 = 14；四分位數間距 = 8。', 'Range = 14; interquartile range = 8.'),
    },
  },
  z: {
    label: p('標準分', 'Standard score'), source: sources.q44,
    focus: p('標準分表示數值與平均數相距多少個標準差；題目要先推算平均數。', 'A standard score is the number of standard deviations from the mean; the question first requires finding the mean.'),
    exercise: {
      kind: 'raw', text: simpleData, display: simpleData,
      prompt: p('以總體標準差計算數值 6 的標準分。', 'Using population standard deviation, find the standard score of 6.'),
      steps: [p('平均數為 4，總體方差為 2，標準差為 √2。', 'The mean is 4, the population variance is 2, and the standard deviation is √2.'), p('代入 z = (x − 平均數) ÷ 標準差。', 'Substitute into z = (x − mean) ÷ standard deviation.')],
      answer: p('z = (6 − 4) ÷ √2 = √2 ≈ 1.41。', 'z = (6 − 4) ÷ √2 = √2 ≈ 1.41.'),
    },
  },
};

export default function ExamReference({ lang, topic, onLoadExample }: {
  lang: 'zh' | 'en';
  topic: string;
  onLoadExample: (kind: 'raw' | 'frequency' | 'interval', text: string) => void;
}) {
  const item = references[topic];
  const t = (zh: string, en: string) => lang === 'zh' ? zh : en;

  return <section className="er-root" aria-label={t('DSE 試題參考', 'DSE question reference')}>
    <div className="er-heading">
      <div>
        <div className="er-eyebrow"><span /> {t('從試題到練習', 'FROM PAPER TO PRACTICE')}</div>
        <h2>{t('DSE 試題參考', 'DSE question reference')}</h2>
        <p>{t('看看這個概念在真實試題中如何出現，再用自編數據練習。', 'See how this idea appears in a real exam question, then practise with original data.')}</p>
      </div>
      {item && <span className="er-topic">{item.label[lang]}</span>}
    </div>

    {!item ? <div className="er-empty"><BookOpen size={19} aria-hidden="true" /><div><strong>{t('暫無相近的試題參考', 'No close reference available yet')}</strong><p>{t('目前沒有為這個主題加入已核實的試題。', 'There is no verified question for this topic in this collection yet.')}</p></div></div> : <>
      <article className="er-card er-source">
        <div className="er-card-head">
          <div className="er-icon"><BookOpen size={17} aria-hidden="true" /></div>
          <div className="er-card-heading"><span className="er-kicker">{t('真實試題 · 題意摘要', 'ACTUAL EXAM · PARAPHRASED')}</span><h3>HKDSE {item.source.year} · {t(`卷 ${item.source.paper} 第 ${item.source.question} 題`, `Paper ${item.source.paper}, Q${item.source.question}`)}</h3></div>
          <span className="er-mixed">{t('綜合題', 'MIXED QUESTION')}</span>
        </div>
        <div className="er-card-body">
          <p className="er-description">{item.source.description[lang]}</p>
          <div className="er-notice"><Lightbulb size={16} aria-hidden="true" /><div><strong>{t('這個主題要留意', 'What to notice for this topic')}</strong><p>{item.focus[lang]}</p></div></div>
          <div className="er-source-footer"><span>{item.source.provenance[lang]}</span><a href={item.source.url} target="_blank" rel="noopener noreferrer">{t('查看試題原文', 'Open source question')} <ArrowUpRight size={14} aria-hidden="true" /></a></div>
        </div>
      </article>

      <article className="er-card er-practice">
        <div className="er-card-head">
          <div className="er-icon er-icon-pencil"><PencilLine size={17} aria-hidden="true" /></div>
          <div className="er-card-heading"><span className="er-kicker">{t('動手試試', 'YOUR TURN')}</span><h3>{t('同概念，小練習', 'A small practice')}</h3></div>
          <span className="er-original">{t('自編', 'ORIGINAL')}</span>
        </div>
        <div className="er-card-body">
          <p className="er-disclaimer">{t('以下題目及數據為自編練習，並非 DSE 歷屆試題或官方答案。', 'The exercise and data below are original, not DSE past-paper data or an official answer.')}</p>
          <div className="er-data"><span>{item.exercise.kind === 'frequency' ? t('數值 → 頻數', 'VALUE → FREQUENCY') : t('數據', 'DATA')}</span><div>{item.exercise.display}</div></div>
          <p className="er-prompt">{item.exercise.prompt[lang]}</p>
          <SolutionPlayer key={topic} exercise={item.exercise} math={workedMath[topic]} lang={lang} />
          <div className="er-action-row"><button type="button" onClick={() => onLoadExample(item.exercise.kind, item.exercise.text)}><ArrowDownToLine size={15} aria-hidden="true" />{t('載入自編數據', 'Load original data')}</button><span>{t('會取代工作區目前的輸入', 'Replaces the current workspace input')}</span></div>
        </div>
      </article>
    </>}
  </section>;
}

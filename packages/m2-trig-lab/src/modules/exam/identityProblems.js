/**
 * DSE M2 identity-proof problem bank.
 *
 * Each problem is a small state machine:
 *   - `lhsTex` is the starting expression (the side we transform).
 *   - every step offers choices; exactly one choice advances the proof.
 *   - a correct choice carries the resulting expression and the reason.
 *   - a distractor carries feedback explaining why it is not the best move now.
 *
 * TeX strings use String.raw so backslashes are literal.
 */

import { ADVANCED_IDENTITY_PROBLEMS } from './advancedIdentityProblems.js';

const nearZero = (x) => Math.abs(x) < 1e-9;

export const IDENTITY_PROBLEMS = [
  {
    id: 'triple-fraction',
    shortZh: '三倍角分式',
    shortEn: 'Triple-angle fractions',
    zh: '三倍角分式',
    en: 'Triple-angle fractions',
    lhsTex: String.raw`\frac{\sin 3\theta}{\sin\theta}-\frac{\cos 3\theta}{\cos\theta}`,
    rhsTex: '2',
    domainZh: String.raw`\sin\theta\cos\theta\ne0\;\Longleftrightarrow\;\theta\ne\frac{k\pi}{2}`,
    domainEn: String.raw`\sin\theta\cos\theta\ne0\;\Longleftrightarrow\;\theta\ne\frac{k\pi}{2}`,
    numericNoteZh: '以 θ 代入左右兩邊；θ = kπ/2 時原式未定義。',
    numericNoteEn: 'Substitute θ into both sides; the expression is undefined at θ = kπ/2.',
    numeric: (t) => {
      const s = Math.sin(t);
      const c = Math.cos(t);
      if (nearZero(s * c)) return null;
      return { lhs: Math.sin(3 * t) / s - Math.cos(3 * t) / c, rhs: 2 };
    },
    steps: [
      {
        askZh: '兩項分母不同，第一步應做甚麼？',
        askEn: 'The denominators differ. What is the best first move?',
        hintZh: '把兩項寫在同一條分數線上面。',
        hintEn: 'Put both terms over one common denominator.',
        choices: [
          {
            id: 'common-denominator',
            zh: '通分，化成同一個分母',
            en: 'Combine over a common denominator',
            correct: true,
            resultTex: String.raw`\frac{\sin3\theta\cos\theta-\cos3\theta\sin\theta}{\sin\theta\cos\theta}`,
            whyZh: '通分後分子變成 sin3θcosθ − cos3θsinθ，正好是 sin(A−B) 的展開式。',
            whyEn: 'After combining, the numerator is sin3θcosθ − cos3θsinθ, exactly the expansion of sin(A−B).',
          },
          {
            id: 'expand-triple',
            zh: '先把 sin3θ、cos3θ 展開成三倍角公式',
            en: 'Expand sin3θ and cos3θ first',
            whyZh: '三倍角展開會產生 sin³θ、cos³θ 的長式，令分子更複雜。先通分可以把兩個角合併成一個角。',
            whyEn: 'Expanding the triple angles creates a long polynomial in sinθ and cosθ. Combining first collapses the two angles into one.',
          },
          {
            id: 'multiply-both-sides',
            zh: '兩邊同時乘以 sinθcosθ',
            en: 'Multiply both sides by sinθcosθ',
            whyZh: '這是解方程的做法。證明恆等式時不能假設等式已經成立；只應變形其中一邊。',
            whyEn: 'That is how you solve an equation. In a proof you may not assume the identity already holds; transform one side only.',
          },
        ],
      },
      {
        askZh: '分子的結構讓你想到哪條公式？',
        askEn: 'Which formula does the numerator suggest?',
        hintZh: 'sin A cos B − cos A sin B 會變成哪個角？',
        hintEn: 'What does sin A cos B − cos A sin B collapse to?',
        choices: [
          {
            id: 'compound-sin',
            zh: '用 sin(A−B) 合併成 sin2θ',
            en: 'Use sin(A−B) to get sin2θ',
            correct: true,
            resultTex: String.raw`\frac{\sin(3\theta-\theta)}{\sin\theta\cos\theta}=\frac{\sin2\theta}{\sin\theta\cos\theta}`,
            whyZh: '取 A = 3θ、B = θ，分子化簡為 sin(2θ)。角度由 3θ 統一到 2θ。',
            whyEn: 'Take A = 3θ and B = θ; the numerator becomes sin 2θ, reducing 3θ to a single double angle.',
          },
          {
            id: 'expand-each-term',
            zh: '把分子每一項分別展開',
            en: 'Expand each term in the numerator separately',
            whyZh: '這會把剛剛合併好的結構再次拆散，回到更長的式子，沒有推進證明。',
            whyEn: 'This tears apart the structure you just created and returns to a longer expression without advancing the proof.',
          },
          {
            id: 'move-term',
            zh: '把 sin2θ 移項到右邊',
            en: 'Move sin2θ to the right-hand side',
            whyZh: '移項是解方程的操作；證明時右邊應保持不變，只化簡左邊。',
            whyEn: 'Moving terms solves equations. In a proof, keep the right-hand side fixed and simplify the left-hand side.',
          },
        ],
      },
      {
        askZh: '分子有 sin2θ，分母有 sinθcosθ。怎樣把它們連起來？',
        askEn: 'The numerator has sin2θ; the denominator has sinθcosθ. How do they connect?',
        hintZh: '用二倍角公式把 sin2θ 拆開。',
        hintEn: 'Use the double-angle formula to expand sin2θ.',
        choices: [
          {
            id: 'double-sin',
            zh: '用 sin2θ = 2sinθcosθ',
            en: 'Use sin2θ = 2sinθcosθ',
            correct: true,
            resultTex: String.raw`\frac{2\sin\theta\cos\theta}{\sin\theta\cos\theta}`,
            whyZh: '把 sin2θ 換成 2sinθcosθ 後，分子與分母出現完全相同的因式。',
            whyEn: 'Replacing sin2θ by 2sinθcosθ makes the numerator and denominator share exactly the same factors.',
          },
          {
            id: 'cos-double',
            zh: '用 cos2θ = 1 − 2sin²θ',
            en: 'Use cos2θ = 1 − 2sin²θ',
            whyZh: '這是 cos2θ 的公式，不是 sin2θ；代入後角度仍然是 2θ，沒有幫助。',
            whyEn: 'That is a formula for cos2θ, not sin2θ; it leaves the angle at 2θ and does not help.',
          },
          {
            id: 'square-denominator',
            zh: '把分母平方',
            en: 'Square the denominator',
            whyZh: '分母平方會變成 sin²θcos²θ，與分子的因式不再對應，反而更難約分。',
            whyEn: 'Squaring the denominator gives sin²θcos²θ, which no longer matches the numerator and makes cancellation harder.',
          },
        ],
      },
      {
        askZh: '最後一步：約分時有甚麼必須寫？',
        askEn: 'Final step: what must be stated when cancelling?',
        hintZh: '分母不可以是 0。',
        hintEn: 'The denominator cannot be zero.',
        choices: [
          {
            id: 'cancel-domain',
            zh: '約去 sinθcosθ，並寫下 θ ≠ kπ/2',
            en: 'Cancel sinθcosθ and state θ ≠ kπ/2',
            correct: true,
            resultTex: String.raw`2\qquad(\sin\theta\cos\theta\ne0)`,
            whyZh: '約分後得到 2；但只有在 sinθcosθ ≠ 0 時才可約分，即 θ ≠ kπ/2。這就是原式的定義域。',
            whyEn: 'Cancelling gives 2, but only when sinθcosθ ≠ 0, i.e. θ ≠ kπ/2. That is the domain of the original expression.',
          },
          {
            id: 'cancel-no-domain',
            zh: '直接寫 2，不必寫定義域',
            en: 'Just write 2; no domain needed',
            whyZh: 'DSE 會扣定義域分。約分前必須確保分母不為零，否則證明不完整。',
            whyEn: 'DSE marking penalises a missing domain. You must ensure the denominator is non-zero before cancelling.',
          },
          {
            id: 'denominator-one',
            zh: '把 sinθcosθ 當成 1',
            en: 'Treat sinθcosθ as 1',
            whyZh: 'sinθcosθ 不是常數 1；只有特定角度才等於 1/2，不能直接取代。',
            whyEn: 'sinθcosθ is not the constant 1; it equals 1/2 only at special angles and cannot be replaced globally.',
          },
        ],
      },
    ],
    finalZh: '左邊在 θ ≠ kπ/2 時恆等於 2，證明完成。',
    finalEn: 'The left-hand side equals 2 for every θ ≠ kπ/2; the proof is complete.',
    finalTex: String.raw`\frac{\sin3\theta}{\sin\theta}-\frac{\cos3\theta}{\cos\theta}=2,\qquad \theta\ne\frac{k\pi}{2}`,
  },
  {
    id: 'double-fraction',
    shortZh: '二倍角分式',
    shortEn: 'Double-angle fraction',
    zh: '二倍角分式',
    en: 'Double-angle fraction',
    lhsTex: String.raw`\frac{1-\cos2\theta}{\sin2\theta}`,
    rhsTex: String.raw`\tan\theta`,
    domainZh: String.raw`\sin2\theta\ne0,\ \cos\theta\ne0\;\Longleftrightarrow\;\theta\ne\frac{k\pi}{2}`,
    domainEn: String.raw`\sin2\theta\ne0,\ \cos\theta\ne0\;\Longleftrightarrow\;\theta\ne\frac{k\pi}{2}`,
    numericNoteZh: '以 θ 代入；θ = kπ/2 時分母為 0。',
    numericNoteEn: 'Substitute θ; the denominator is zero at θ = kπ/2.',
    numeric: (t) => {
      const s = Math.sin(t);
      const c = Math.cos(t);
      if (nearZero(Math.sin(2 * t)) || nearZero(c)) return null;
      return { lhs: (1 - Math.cos(2 * t)) / Math.sin(2 * t), rhs: Math.tan(t) };
    },
    steps: [
      {
        askZh: '看到 1 − cos2θ，應選哪個倍角形式？',
        askEn: 'Seeing 1 − cos2θ, which double-angle form is most direct?',
        hintZh: '目標是 tanθ，即 sinθ/cosθ；先造出 sin²θ。',
        hintEn: 'The target is tanθ = sinθ/cosθ, so aim for sin²θ first.',
        choices: [
          {
            id: 'one-minus-cos',
            zh: '用 1 − cos2θ = 2sin²θ',
            en: 'Use 1 − cos2θ = 2sin²θ',
            correct: true,
            resultTex: String.raw`\frac{2\sin^2\theta}{\sin2\theta}`,
            whyZh: '這個形式只含 sinθ，最接近目標 tanθ = sinθ/cosθ。',
            whyEn: 'This form contains only sinθ and is closest to the target tanθ = sinθ/cosθ.',
          },
          {
            id: 'cos-squared-form',
            zh: '用 cos2θ = 2cos²θ − 1',
            en: 'Use cos2θ = 2cos²θ − 1',
            whyZh: '代入後分子是 2 − 2cos²θ，仍然要再用平方恆等式換成 sin²θ，多繞一步。',
            whyEn: 'This gives 2 − 2cos²θ, which still needs the Pythagorean identity to become sin²θ; it costs an extra step.',
          },
          {
            id: 'cos-difference-form',
            zh: '用 cos2θ = cos²θ − sin²θ',
            en: 'Use cos2θ = cos²θ − sin²θ',
            whyZh: '可行，但分子變成 1 − cos²θ + sin²θ = 2sin²θ，仍要多做一步。直接選 1 − cos2θ = 2sin²θ 最快。',
            whyEn: 'Valid, but the numerator becomes 1 − cos²θ + sin²θ = 2sin²θ, so it still takes an extra step. The sine-only form is faster.',
          },
        ],
      },
      {
        askZh: '分母 sin2θ 應怎樣處理？',
        askEn: 'How should the denominator sin2θ be handled?',
        hintZh: '把 sin2θ 寫成 sinθ 與 cosθ 的乘積。',
        hintEn: 'Write sin2θ as a product of sinθ and cosθ.',
        choices: [
          {
            id: 'expand-sin2',
            zh: '用 sin2θ = 2sinθcosθ',
            en: 'Use sin2θ = 2sinθcosθ',
            correct: true,
            resultTex: String.raw`\frac{2\sin^2\theta}{2\sin\theta\cos\theta}`,
            whyZh: '分母展開後，2sinθ 可以和分子約掉，剩下 sinθ/cosθ。',
            whyEn: 'After expanding the denominator, 2sinθ cancels with the numerator, leaving sinθ/cosθ.',
          },
          {
            id: 'sin2-equals-sin',
            zh: '用 sin2θ = 2sinθ',
            en: 'Use sin2θ = 2sinθ',
            whyZh: 'sin2θ 不等於 2sinθ；角度變成兩倍時，函數值不是簡單乘以 2。',
            whyEn: 'sin2θ is not 2sinθ; doubling the angle does not simply double the sine value.',
          },
          {
            id: 'pythagoras-sin2',
            zh: '用 sin²2θ + cos²2θ = 1',
            en: 'Use sin²2θ + cos²2θ = 1',
            whyZh: '平方恆等式只適用於同一個角的 sin² 與 cos²；這裡分母是 sin2θ，不是 sin²2θ。',
            whyEn: 'The Pythagorean identity applies to sin² and cos² of the same angle; the denominator is sin2θ, not sin²2θ.',
          },
        ],
      },
      {
        askZh: '化簡這個分數，會得到甚麼？',
        askEn: 'Simplify the fraction. What do you get?',
        hintZh: '分子分母同時約去 2sinθ。',
        hintEn: 'Cancel 2sinθ from numerator and denominator.',
        choices: [
          {
            id: 'to-tan',
            zh: '約去 2sinθ，得到 sinθ/cosθ = tanθ',
            en: 'Cancel 2sinθ to get sinθ/cosθ = tanθ',
            correct: true,
            resultTex: String.raw`\frac{\sin\theta}{\cos\theta}=\tan\theta`,
            whyZh: '分子剩 sinθ，分母剩 cosθ；由定義 sinθ/cosθ = tanθ。',
            whyEn: 'The numerator leaves sinθ and the denominator leaves cosθ; by definition sinθ/cosθ = tanθ.',
          },
          {
            id: 'left-cos',
            zh: '約去 sinθ，得到 cosθ',
            en: 'Cancel sinθ and get cosθ',
            whyZh: '分子是 2sin²θ，約去 2sinθ 後剩 sinθ，不是 1；分母剩 cosθ，所以結果是 sinθ/cosθ。',
            whyEn: 'The numerator 2sin²θ leaves sinθ after cancelling 2sinθ, not 1; the denominator leaves cosθ, so the result is sinθ/cosθ.',
          },
          {
            id: 'to-cot',
            zh: '把 sinθ/cosθ 寫成 cotθ',
            en: 'Write sinθ/cosθ as cotθ',
            whyZh: 'cotθ = cosθ/sinθ，是倒數；sinθ/cosθ 是 tanθ。',
            whyEn: 'cotθ = cosθ/sinθ, the reciprocal; sinθ/cosθ is tanθ.',
          },
        ],
      },
      {
        askZh: '證明的定義域是甚麼？',
        askEn: 'What is the domain of the proof?',
        hintZh: '原式分母 sin2θ 不能為 0；右邊 tanθ 也要求 cosθ ≠ 0。',
        hintEn: 'The original denominator sin2θ cannot be zero, and tanθ requires cosθ ≠ 0.',
        choices: [
          {
            id: 'domain-right',
            zh: 'θ ≠ kπ/2',
            en: 'θ ≠ kπ/2',
            correct: true,
            resultTex: String.raw`\tan\theta,\qquad \theta\ne\frac{k\pi}{2}`,
            whyZh: 'sin2θ = 0 給出 θ = kπ/2；其中 θ = π/2 + kπ 亦使 tanθ 無定義，所以整個集合都要排除。',
            whyEn: 'sin2θ = 0 gives θ = kπ/2; the subset θ = π/2 + kπ also makes tanθ undefined, so the whole set is excluded.',
          },
          {
            id: 'domain-kpi',
            zh: 'θ ≠ kπ',
            en: 'θ ≠ kπ',
            whyZh: '這只排除了 sinθ = 0 的情況，漏掉 cosθ = 0（θ = π/2 + kπ）。',
            whyEn: 'This only excludes sinθ = 0 and misses cosθ = 0, i.e. θ = π/2 + kπ.',
          },
          {
            id: 'domain-all',
            zh: '所有實數',
            en: 'All real numbers',
            whyZh: '原式在 θ = kπ/2 時分母為 0，並不是所有實數都有定義。',
            whyEn: 'The original expression has denominator zero at θ = kπ/2, so it is not defined for all real numbers.',
          },
        ],
      },
    ],
    finalZh: '左邊化簡為 tanθ，且定義域為 θ ≠ kπ/2；證明完成。',
    finalEn: 'The left-hand side simplifies to tanθ on the domain θ ≠ kπ/2; the proof is complete.',
    finalTex: String.raw`\frac{1-\cos2\theta}{\sin2\theta}=\tan\theta,\qquad \theta\ne\frac{k\pi}{2}`,
  },
  {
    id: 'quartic',
    shortZh: '四次方',
    shortEn: 'Quartic',
    zh: '四次方差',
    en: 'Quartic difference',
    lhsTex: String.raw`\cos^4\theta-\sin^4\theta`,
    rhsTex: String.raw`\cos2\theta`,
    domainZh: '所有實數 / all real numbers',
    domainEn: 'All real numbers',
    numericNoteZh: '以 θ 代入；這條恆等式對所有實數成立。',
    numericNoteEn: 'Substitute θ; this identity holds for every real number.',
    numeric: (t) => ({
      lhs: Math.cos(t) ** 4 - Math.sin(t) ** 4,
      rhs: Math.cos(2 * t),
    }),
    steps: [
      {
        askZh: 'cos⁴θ − sin⁴θ 是平方差，應如何分解？',
        askEn: 'cos⁴θ − sin⁴θ is a difference of squares. How should it factor?',
        hintZh: '把 cos⁴ 看成 (cos²)²，sin⁴ 看成 (sin²)²。',
        hintEn: 'Read cos⁴ as (cos²)² and sin⁴ as (sin²)².',
        choices: [
          {
            id: 'difference-squares',
            zh: '(cos²θ − sin²θ)(cos²θ + sin²θ)',
            en: '(cos²θ − sin²θ)(cos²θ + sin²θ)',
            correct: true,
            resultTex: String.raw`(\cos^2\theta-\sin^2\theta)(\cos^2\theta+\sin^2\theta)`,
            whyZh: '用 a² − b² = (a − b)(a + b)，其中 a = cos²θ、b = sin²θ。',
            whyEn: 'Apply a² − b² = (a − b)(a + b) with a = cos²θ and b = sin²θ.',
          },
          {
            id: 'perfect-square',
            zh: '(cos²θ − sin²θ)²',
            en: '(cos²θ − sin²θ)²',
            whyZh: '這是完全平方，展開會多出 −2sin²θcos²θ，與原式不相等。',
            whyEn: 'That is a perfect square; expanding it adds −2sin²θcos²θ and does not equal the original expression.',
          },
          {
            id: 'fourth-power',
            zh: '(cosθ − sinθ)⁴',
            en: '(cosθ − sinθ)⁴',
            whyZh: '把整個 cosθ − sinθ 四次方，展開後會產生多項式，並不是 cos⁴θ − sin⁴θ。',
            whyEn: 'Raising cosθ − sinθ to the fourth power produces a polynomial, not cos⁴θ − sin⁴θ.',
          },
        ],
      },
      {
        askZh: '哪個因式可以直接用平方恆等式？',
        askEn: 'Which factor can be simplified immediately by the Pythagorean identity?',
        hintZh: 'sin²θ + cos²θ 等於多少？',
        hintEn: 'What is sin²θ + cos²θ?',
        choices: [
          {
            id: 'pythagoras',
            zh: 'cos²θ + sin²θ = 1',
            en: 'cos²θ + sin²θ = 1',
            correct: true,
            resultTex: String.raw`\cos^2\theta-\sin^2\theta`,
            whyZh: '平方恆等式把第二個因式變成 1，整條式子只剩 cos²θ − sin²θ。',
            whyEn: 'The Pythagorean identity turns the second factor into 1, leaving cos²θ − sin²θ.',
          },
          {
            id: 'wrong-pythagoras',
            zh: 'cos²θ − sin²θ = 1',
            en: 'cos²θ − sin²θ = 1',
            whyZh: 'cos²θ − sin²θ 不是 1；只有相加才是 1。相減會得到 cos2θ。',
            whyEn: 'cos²θ − sin²θ is not 1; only the sum is 1. The difference is cos2θ.',
          },
          {
            id: 'sum-to-double',
            zh: 'cos²θ + sin²θ = 2cos²θ',
            en: 'cos²θ + sin²θ = 2cos²θ',
            whyZh: '只有在 sinθ = cosθ 時才成立，不是恆等式。',
            whyEn: 'This holds only when sinθ = cosθ, not as an identity.',
          },
        ],
      },
      {
        askZh: 'cos²θ − sin²θ 是哪條公式？',
        askEn: 'Which formula is cos²θ − sin²θ?',
        hintZh: '這是 cos(A + A) 的展開。',
        hintEn: 'This is the expansion of cos(A + A).',
        choices: [
          {
            id: 'cos-double',
            zh: 'cos2θ = cos²θ − sin²θ',
            en: 'cos2θ = cos²θ − sin²θ',
            correct: true,
            resultTex: String.raw`\cos2\theta`,
            whyZh: '餘弦二倍角公式正好是 cos²θ − sin²θ，所以左邊等於 cos2θ。',
            whyEn: 'The cosine double-angle formula is exactly cos²θ − sin²θ, so the left-hand side equals cos2θ.',
          },
          {
            id: 'sin-double',
            zh: 'sin2θ = cos²θ − sin²θ',
            en: 'sin2θ = cos²θ − sin²θ',
            whyZh: 'sin2θ = 2sinθcosθ，不是平方差；平方差是 cos2θ。',
            whyEn: 'sin2θ = 2sinθcosθ, not a difference of squares; the difference is cos2θ.',
          },
          {
            id: 'equals-one',
            zh: 'cos²θ − sin²θ = 1',
            en: 'cos²θ − sin²θ = 1',
            whyZh: '這只在 θ = 0 時成立，不是恆等式。',
            whyEn: 'This holds only at θ = 0, not as an identity.',
          },
        ],
      },
    ],
    finalZh: '平方差分解後用平方恆等式，再用餘弦二倍角；所有實數均成立。',
    finalEn: 'Factor the difference of squares, apply the Pythagorean identity, then the cosine double angle. Valid for all real θ.',
    finalTex: String.raw`\cos^4\theta-\sin^4\theta=\cos2\theta`,
  },
  {
    id: 'tan-cot',
    shortZh: 'tan + cot',
    shortEn: 'tan + cot',
    zh: '正切與餘切之和',
    en: 'Tangent plus cotangent',
    lhsTex: String.raw`\tan\theta+\cot\theta`,
    rhsTex: String.raw`2\csc2\theta`,
    domainZh: String.raw`\sin\theta\cos\theta\ne0\;\Longleftrightarrow\;\theta\ne\frac{k\pi}{2}`,
    domainEn: String.raw`\sin\theta\cos\theta\ne0\;\Longleftrightarrow\;\theta\ne\frac{k\pi}{2}`,
    numericNoteZh: '以 θ 代入；θ = kπ/2 時 tan、cot 或 csc 未定義。',
    numericNoteEn: 'Substitute θ; tan, cot or csc is undefined at θ = kπ/2.',
    numeric: (t) => {
      const s = Math.sin(t);
      const c = Math.cos(t);
      if (nearZero(s * c)) return null;
      return { lhs: Math.tan(t) + 1 / Math.tan(t), rhs: 2 / Math.sin(2 * t) };
    },
    steps: [
      {
        askZh: '第一步：把 tanθ 和 cotθ 化成甚麼？',
        askEn: 'First step: what should tanθ and cotθ become?',
        hintZh: '切化弦：tan = sin/cos，cot = cos/sin。',
        hintEn: 'Convert to sine and cosine: tan = sin/cos, cot = cos/sin.',
        choices: [
          {
            id: 'to-sin-cos',
            zh: 'tanθ = sinθ/cosθ，cotθ = cosθ/sinθ',
            en: 'tanθ = sinθ/cosθ, cotθ = cosθ/sinθ',
            correct: true,
            resultTex: String.raw`\frac{\sin\theta}{\cos\theta}+\frac{\cos\theta}{\sin\theta}`,
            whyZh: '把正切、餘切都化回正弦與餘弦，才能通分和使用平方恆等式。',
            whyEn: 'Rewriting tangent and cotangent in sine and cosine lets you combine fractions and use the Pythagorean identity.',
          },
          {
            id: 'tan-reciprocal',
            zh: 'tanθ = cosθ/sinθ',
            en: 'tanθ = cosθ/sinθ',
            whyZh: '這是 cotθ 的定義；tanθ 是 sinθ/cosθ。',
            whyEn: 'That is the definition of cotθ; tanθ is sinθ/cosθ.',
          },
          {
            id: 'tan-cot-one',
            zh: '用 tanθ + cotθ = 1',
            en: 'Use tanθ + cotθ = 1',
            whyZh: 'tanθ + cotθ 不是常數 1；例如 θ = π/4 時等於 2。',
            whyEn: 'tanθ + cotθ is not the constant 1; at θ = π/4 it equals 2.',
          },
        ],
      },
      {
        askZh: '通分後，分子是甚麼？',
        askEn: 'After finding a common denominator, what is the numerator?',
        hintZh: '公分母是 sinθcosθ。',
        hintEn: 'The common denominator is sinθcosθ.',
        choices: [
          {
            id: 'common-denominator',
            zh: '(sin²θ + cos²θ)/(sinθcosθ)',
            en: '(sin²θ + cos²θ)/(sinθcosθ)',
            correct: true,
            resultTex: String.raw`\frac{\sin^2\theta+\cos^2\theta}{\sin\theta\cos\theta}`,
            whyZh: '第一項乘 sinθ、第二項乘 cosθ，分子正好是 sin²θ + cos²θ。',
            whyEn: 'Multiply the first term by sinθ and the second by cosθ; the numerator is sin²θ + cos²θ.',
          },
          {
            id: 'difference-numerator',
            zh: '(sin²θ − cos²θ)/(sinθcosθ)',
            en: '(sin²θ − cos²θ)/(sinθcosθ)',
            whyZh: '兩項都是正號，通分後分子應為相加，不是相減。',
            whyEn: 'Both terms are positive, so the numerators add rather than subtract.',
          },
          {
            id: 'denominator-sum',
            zh: '1/(sinθ + cosθ)',
            en: '1/(sinθ + cosθ)',
            whyZh: '公分母是 sinθcosθ，不是 sinθ + cosθ；分母相乘而不是相加。',
            whyEn: 'The common denominator is sinθcosθ, not sinθ + cosθ; denominators multiply, not add.',
          },
        ],
      },
      {
        askZh: '分子可以用哪條恆等式？',
        askEn: 'Which identity applies to the numerator?',
        hintZh: 'sin²θ + cos²θ = ?',
        hintEn: 'sin²θ + cos²θ = ?',
        choices: [
          {
            id: 'pythagoras',
            zh: 'sin²θ + cos²θ = 1',
            en: 'sin²θ + cos²θ = 1',
            correct: true,
            resultTex: String.raw`\frac{1}{\sin\theta\cos\theta}`,
            whyZh: '平方恆等式把分子變成 1，左邊化簡為 1/(sinθcosθ)。',
            whyEn: 'The Pythagorean identity turns the numerator into 1, so the left side becomes 1/(sinθcosθ).',
          },
          {
            id: 'numerator-zero',
            zh: 'sin²θ + cos²θ = 0',
            en: 'sin²θ + cos²θ = 0',
            whyZh: '兩個平方項都非負，和不可能恒為 0；正確是 1。',
            whyEn: 'Both squares are non-negative, so their sum cannot be identically 0; it is 1.',
          },
          {
            id: 'numerator-two',
            zh: 'sin²θ + cos²θ = 2',
            en: 'sin²θ + cos²θ = 2',
            whyZh: '只有在 sin²θ = cos²θ = 1/2 時才等於 1，不是 2；恆等式是 1。',
            whyEn: 'It equals 1, not 2; only the individual squares can be 1/2 at special angles.',
          },
        ],
      },
      {
        askZh: '右邊 2csc2θ 如何化成同一個形式？',
        askEn: 'How does the right side 2csc2θ become the same form?',
        hintZh: 'csc2θ = 1/sin2θ，再用 sin2θ = 2sinθcosθ。',
        hintEn: 'csc2θ = 1/sin2θ, then use sin2θ = 2sinθcosθ.',
        choices: [
          {
            id: 'csc-to-sin',
            zh: '2csc2θ = 2/sin2θ = 1/(sinθcosθ)',
            en: '2csc2θ = 2/sin2θ = 1/(sinθcosθ)',
            correct: true,
            resultTex: String.raw`2\csc2\theta=\frac{2}{\sin2\theta}=\frac{2}{2\sin\theta\cos\theta}=\frac{1}{\sin\theta\cos\theta}`,
            whyZh: '右邊也化成 1/(sinθcosθ)，與左邊完全相等；記得寫 sinθcosθ ≠ 0。',
            whyEn: 'The right side also becomes 1/(sinθcosθ), exactly matching the left; remember sinθcosθ ≠ 0.',
          },
          {
            id: 'csc-to-sin-wrong',
            zh: '2csc2θ = 2sin2θ',
            en: '2csc2θ = 2sin2θ',
            whyZh: 'csc 是 sin 的倒數，不是 sin 本身；2csc2θ = 2/sin2θ。',
            whyEn: 'csc is the reciprocal of sin, not sin itself; 2csc2θ = 2/sin2θ.',
          },
          {
            id: 'csc-missing-factor',
            zh: '2csc2θ = 1/(2sinθcosθ)',
            en: '2csc2θ = 1/(2sinθcosθ)',
            whyZh: 'sin2θ = 2sinθcosθ，所以 2/sin2θ = 2/(2sinθcosθ) = 1/(sinθcosθ)，不是 1/(2sinθcosθ)。',
            whyEn: 'Since sin2θ = 2sinθcosθ, 2/sin2θ = 2/(2sinθcosθ) = 1/(sinθcosθ), not 1/(2sinθcosθ).',
          },
        ],
      },
    ],
    finalZh: '左右兩邊都化簡為 1/(sinθcosθ)，在 θ ≠ kπ/2 時成立。',
    finalEn: 'Both sides simplify to 1/(sinθcosθ), valid for θ ≠ kπ/2.',
    finalTex: String.raw`\tan\theta+\cot\theta=2\csc2\theta,\qquad \theta\ne\frac{k\pi}{2}`,
  },
  {
    id: 'cos-over-one-plus-sin',
    shortZh: 'cos2 / (1+sin2)',
    shortEn: 'cos2 / (1+sin2)',
    zh: '餘弦二倍角分式',
    en: 'Cosine double-angle fraction',
    lhsTex: String.raw`\frac{\cos2\theta}{1+\sin2\theta}`,
    rhsTex: String.raw`\frac{1-\tan\theta}{1+\tan\theta}`,
    domainZh: String.raw`\cos\theta\ne0,\ \cos\theta+\sin\theta\ne0\;\Longleftrightarrow\;\theta\ne\frac{\pi}{2}+k\pi,\ \theta\ne\frac{3\pi}{4}+k\pi`,
    domainEn: String.raw`\cos\theta\ne0,\ \cos\theta+\sin\theta\ne0\;\Longleftrightarrow\;\theta\ne\frac{\pi}{2}+k\pi,\ \theta\ne\frac{3\pi}{4}+k\pi`,
    numericNoteZh: '以 θ 代入；θ = π/2 + kπ 或 3π/4 + kπ 時分母為 0。',
    numericNoteEn: 'Substitute θ; the denominator is zero at θ = π/2 + kπ or 3π/4 + kπ.',
    numeric: (t) => {
      const s = Math.sin(t);
      const c = Math.cos(t);
      const den = 1 + Math.sin(2 * t);
      if (nearZero(den) || nearZero(c) || nearZero(1 + s / c)) return null;
      return { lhs: Math.cos(2 * t) / den, rhs: (1 - s / c) / (1 + s / c) };
    },
    steps: [
      {
        askZh: '觀察分母 1 + sin2θ，它等於哪個完全平方？',
        askEn: 'Look at the denominator 1 + sin2θ. Which perfect square is it?',
        hintZh: '1 = sin²θ + cos²θ，sin2θ = 2sinθcosθ。',
        hintEn: '1 = sin²θ + cos²θ and sin2θ = 2sinθcosθ.',
        choices: [
          {
            id: 'perfect-square',
            zh: '(sinθ + cosθ)²',
            en: '(sinθ + cosθ)²',
            correct: true,
            resultTex: String.raw`\frac{\cos2\theta}{(\sin\theta+\cos\theta)^2}`,
            whyZh: '1 + sin2θ = sin²θ + cos²θ + 2sinθcosθ = (sinθ + cosθ)²。',
            whyEn: '1 + sin2θ = sin²θ + cos²θ + 2sinθcosθ = (sinθ + cosθ)².',
          },
          {
            id: 'minus-square',
            zh: '(sinθ − cosθ)²',
            en: '(sinθ − cosθ)²',
            whyZh: '展開 (sinθ − cosθ)² 會得到 1 − sin2θ，中間是負號，與分母不符。',
            whyEn: 'Expanding (sinθ − cosθ)² gives 1 − sin2θ, with a minus sign, so it does not match the denominator.',
          },
          {
            id: 'one-plus-sin-square',
            zh: '(1 + sinθ)²',
            en: '(1 + sinθ)²',
            whyZh: '展開會得到 1 + 2sinθ + sin²θ，不是 1 + sin2θ。',
            whyEn: 'This expands to 1 + 2sinθ + sin²θ, not 1 + sin2θ.',
          },
        ],
      },
      {
        askZh: '分子 cos2θ 應如何分解？',
        askEn: 'How should the numerator cos2θ be factored?',
        hintZh: 'cos2θ = cos²θ − sin²θ，再用平方差。',
        hintEn: 'cos2θ = cos²θ − sin²θ, then use a difference of squares.',
        choices: [
          {
            id: 'cos-difference',
            zh: '(cosθ − sinθ)(cosθ + sinθ)',
            en: '(cosθ − sinθ)(cosθ + sinθ)',
            correct: true,
            resultTex: String.raw`\frac{(\cos\theta-\sin\theta)(\cos\theta+\sin\theta)}{(\sin\theta+\cos\theta)^2}`,
            whyZh: 'cos2θ = cos²θ − sin²θ = (cosθ − sinθ)(cosθ + sinθ)，與分母有共同因式。',
            whyEn: 'cos2θ = cos²θ − sin²θ = (cosθ − sinθ)(cosθ + sinθ), sharing a factor with the denominator.',
          },
          {
            id: 'cos-square',
            zh: '(cosθ − sinθ)²',
            en: '(cosθ − sinθ)²',
            whyZh: '這是 1 − sin2θ，不是 cos2θ；cos2θ 是平方差。',
            whyEn: 'That equals 1 − sin2θ, not cos2θ; cos2θ is a difference of squares.',
          },
          {
            id: 'one-minus-sin',
            zh: '(1 − sinθ)(1 + sinθ)',
            en: '(1 − sinθ)(1 + sinθ)',
            whyZh: '這等於 1 − sin²θ = cos²θ，不是 cos2θ。',
            whyEn: 'That equals 1 − sin²θ = cos²θ, not cos2θ.',
          },
        ],
      },
      {
        askZh: '分子分母有共同因式，應怎樣做？',
        askEn: 'Numerator and denominator share a factor. What next?',
        hintZh: '分母是 (sinθ + cosθ)²，分子有 (cosθ + sinθ)。',
        hintEn: 'The denominator is (sinθ + cosθ)² and the numerator has (cosθ + sinθ).',
        choices: [
          {
            id: 'cancel-common',
            zh: '約去 (cosθ + sinθ)',
            en: 'Cancel (cosθ + sinθ)',
            correct: true,
            resultTex: String.raw`\frac{\cos\theta-\sin\theta}{\cos\theta+\sin\theta}`,
            whyZh: '分子分母同時約去一個 (cosθ + sinθ)，剩下 (cosθ − sinθ)/(cosθ + sinθ)。',
            whyEn: 'Cancel one factor (cosθ + sinθ) from both, leaving (cosθ − sinθ)/(cosθ + sinθ).',
          },
          {
            id: 'cancel-difference',
            zh: '約去 (cosθ − sinθ)',
            en: 'Cancel (cosθ − sinθ)',
            whyZh: '分母沒有 (cosθ − sinθ) 這個因式，不能約去。',
            whyEn: 'The denominator has no factor (cosθ − sinθ), so it cannot be cancelled.',
          },
          {
            id: 'no-cancel',
            zh: '不能約分，因為有平方',
            en: 'Cannot cancel because of the square',
            whyZh: '分母的平方表示有兩個相同因式，仍可約去其中一個。',
            whyEn: 'The square means two identical factors; one of them can still be cancelled.',
          },
        ],
      },
      {
        askZh: '最後把右邊的 tanθ 化成 sin/cos，會得到甚麼？',
        askEn: 'Finally, rewrite tanθ on the right in sine and cosine. What do you get?',
        hintZh: '分子分母同時乘以 cosθ。',
        hintEn: 'Multiply numerator and denominator by cosθ.',
        choices: [
          {
            id: 'tan-to-sin-cos',
            zh: '(cosθ − sinθ)/(cosθ + sinθ)',
            en: '(cosθ − sinθ)/(cosθ + sinθ)',
            correct: true,
            resultTex: String.raw`\frac{1-\tan\theta}{1+\tan\theta}=\frac{1-\frac{\sin\theta}{\cos\theta}}{1+\frac{\sin\theta}{\cos\theta}}=\frac{\cos\theta-\sin\theta}{\cos\theta+\sin\theta}`,
            whyZh: '分子分母同乘 cosθ，右邊化成 (cosθ − sinθ)/(cosθ + sinθ)，與左邊完全一致。',
            whyEn: 'Multiplying numerator and denominator by cosθ gives (cosθ − sinθ)/(cosθ + sinθ), exactly the left side.',
          },
          {
            id: 'reciprocal',
            zh: '(cosθ + sinθ)/(cosθ − sinθ)',
            en: '(cosθ + sinθ)/(cosθ − sinθ)',
            whyZh: '這是倒數；1 − tanθ 的分子是 cosθ − sinθ，不是 cosθ + sinθ。',
            whyEn: 'That is the reciprocal; the numerator of 1 − tanθ is cosθ − sinθ, not cosθ + sinθ.',
          },
          {
            id: 'separate-terms',
            zh: '(1 − sinθ)/(1 + cosθ)',
            en: '(1 − sinθ)/(1 + cosθ)',
            whyZh: '不能把分子分母的 1 與 tanθ 分開處理；要先通分成單一分數。',
            whyEn: 'You cannot split the 1 and tanθ terms; first combine each into a single fraction.',
          },
        ],
      },
    ],
    finalZh: '左右兩邊都化簡為 (cosθ − sinθ)/(cosθ + sinθ)，在指定定義域內成立。',
    finalEn: 'Both sides simplify to (cosθ − sinθ)/(cosθ + sinθ) on the stated domain.',
    finalTex: String.raw`\frac{\cos2\theta}{1+\sin2\theta}=\frac{1-\tan\theta}{1+\tan\theta}`,
  },
  {
    id: 'sum-to-product',
    shortZh: '和差化積',
    shortEn: 'Sum-to-product',
    zh: '和差化積恆等式',
    en: 'Sum-to-product identity',
    lhsTex: String.raw`\frac{\sin A+\sin B}{\cos A+\cos B}`,
    rhsTex: String.raw`\tan\frac{A+B}{2}`,
    domainZh: String.raw`\cos\frac{A+B}{2}\ne0,\ \cos\frac{A-B}{2}\ne0`,
    domainEn: String.raw`\cos\frac{A+B}{2}\ne0,\ \cos\frac{A-B}{2}\ne0`,
    numericNoteZh: '數值檢查取 A = θ、B = 2θ；代入左右兩邊。',
    numericNoteEn: 'For the numerical check take A = θ and B = 2θ; substitute into both sides.',
    numeric: (t) => {
      const A = t;
      const B = 2 * t;
      const den = Math.cos(A) + Math.cos(B);
      if (nearZero(den) || nearZero(Math.cos((A + B) / 2)) || nearZero(Math.cos((A - B) / 2))) return null;
      return { lhs: (Math.sin(A) + Math.sin(B)) / den, rhs: Math.tan((A + B) / 2) };
    },
    steps: [
      {
        askZh: '分子 sinA + sinB、分母 cosA + cosB，應先用哪組公式？',
        askEn: 'The numerator is sinA + sinB and the denominator cosA + cosB. Which formulae first?',
        hintZh: '把「和」化成「積」：sinA + sinB 與 cosA + cosB 的和差化積。',
        hintEn: 'Turn sums into products: the sum-to-product formulae for sinA + sinB and cosA + cosB.',
        choices: [
          {
            id: 'sum-to-product',
            zh: '分子分母都用和差化積',
            en: 'Apply sum-to-product to both',
            correct: true,
            resultTex: String.raw`\frac{2\sin\frac{A+B}{2}\cos\frac{A-B}{2}}{2\cos\frac{A+B}{2}\cos\frac{A-B}{2}}`,
            whyZh: 'sinA + sinB = 2sin((A+B)/2)cos((A−B)/2)；cosA + cosB = 2cos((A+B)/2)cos((A−B)/2)。',
            whyEn: 'sinA + sinB = 2sin((A+B)/2)cos((A−B)/2), and cosA + cosB = 2cos((A+B)/2)cos((A−B)/2).',
          },
          {
            id: 'product-to-sum',
            zh: '把分子分母都用積化和差',
            en: 'Apply product-to-sum to both',
            whyZh: '積化和差是把乘積拆成加減，但這裡已經是「和」，方向相反。',
            whyEn: 'Product-to-sum turns products into sums, but here you already have sums; the direction is wrong.',
          },
          {
            id: 'add-separately',
            zh: '把分子分母直接相加',
            en: 'Add numerator and denominator directly',
            whyZh: '分子分母不能直接相加；這樣做會失去分式的結構，也無法化簡。',
            whyEn: 'You cannot add a numerator and a denominator like this; it destroys the fraction and does not simplify.',
          },
        ],
      },
      {
        askZh: '分子分母有共同因式，應約去甚麼？',
        askEn: 'What common factor should be cancelled?',
        hintZh: '兩個 2 和兩個 cos((A−B)/2)。',
        hintEn: 'The factor 2 and the factor cos((A−B)/2) appear in both.',
        choices: [
          {
            id: 'cancel-cos-diff',
            zh: '約去 2cos((A−B)/2)',
            en: 'Cancel 2cos((A−B)/2)',
            correct: true,
            resultTex: String.raw`\frac{\sin\frac{A+B}{2}}{\cos\frac{A+B}{2}}`,
            whyZh: '分子分母同時有 2 和 cos((A−B)/2)，約去後只剩正弦與餘弦的商。',
            whyEn: 'Both have the factor 2 and cos((A−B)/2); cancelling leaves the quotient of sine and cosine.',
          },
          {
            id: 'cancel-sin',
            zh: '約去 sin((A+B)/2)',
            en: 'Cancel sin((A+B)/2)',
            whyZh: '分母沒有 sin((A+B)/2)，不能約去。',
            whyEn: 'The denominator has no factor sin((A+B)/2), so it cannot be cancelled.',
          },
          {
            id: 'cancel-two-only',
            zh: '只約去 2',
            en: 'Cancel only the 2',
            whyZh: '這樣會留下 cos((A−B)/2)，式子仍未化到 tan；應連同這個共同因式一併約去。',
            whyEn: 'This leaves cos((A−B)/2), so the expression is not yet tan; cancel that common factor too.',
          },
        ],
      },
      {
        askZh: '最後一步：這個商是哪個函數？',
        askEn: 'Final step: which function is this quotient?',
        hintZh: 'sin X / cos X = ?',
        hintEn: 'sin X / cos X = ?',
        choices: [
          {
            id: 'tan-half',
            zh: 'tan((A+B)/2)',
            en: 'tan((A+B)/2)',
            correct: true,
            resultTex: String.raw`\tan\frac{A+B}{2}`,
            whyZh: '令 X = (A+B)/2，sinX/cosX = tanX，正好是右邊。',
            whyEn: 'Let X = (A+B)/2; sinX/cosX = tanX, exactly the right-hand side.',
          },
          {
            id: 'tan-sum',
            zh: 'tan(A+B)',
            en: 'tan(A+B)',
            whyZh: '角度是 (A+B)/2，不是 A+B；分母的 2 仍然在。',
            whyEn: 'The angle is (A+B)/2, not A+B; the factor 2 remains.',
          },
          {
            id: 'cot-half',
            zh: 'cot((A+B)/2)',
            en: 'cot((A+B)/2)',
            whyZh: 'sin/cos 是 tan，不是 cot；cot 是 cos/sin。',
            whyEn: 'sin/cos is tan, not cot; cot is cos/sin.',
          },
        ],
      },
    ],
    finalZh: '分子分母同時和差化積，約去共同因式後得到 tan((A+B)/2)；證明完成。',
    finalEn: 'Apply sum-to-product to both, cancel the common factor, and the result is tan((A+B)/2); the proof is complete.',
    finalTex: String.raw`\frac{\sin A+\sin B}{\cos A+\cos B}=\tan\frac{A+B}{2}`,
  },
  ...ADVANCED_IDENTITY_PROBLEMS,
];

export const IDENTITY_STRATEGIES = [
  {
    zh: '只變形一邊：通常由較複雜的一邊開始，另一邊保持不動。',
    en: 'Work on one side only: usually start with the more complicated side and leave the other fixed.',
  },
  {
    zh: '切化弦：把 tan、cot、sec、csc 化回 sin 和 cos。',
    en: 'Convert to sine and cosine: rewrite tan, cot, sec and csc in sin and cos.',
  },
  {
    zh: '分母不同先通分；看到平方差先因式分解。',
    en: 'Combine fractions first; factor a difference of squares when you see one.',
  },
  {
    zh: '優先使用 sin²θ + cos²θ = 1、二倍角、複角公式。',
    en: 'Reach for sin²θ + cos²θ = 1, double-angle and compound-angle formulae first.',
  },
  {
    zh: '約分前寫明分母 ≠ 0；最後要化到與另一邊完全一樣。',
    en: 'State non-zero denominators before cancelling; finish with exactly the other side.',
  },
];

export const IDENTITY_PITFALLS = [
  {
    zh: '把恆等式當成方程，兩邊同時乘、移項或開方。證明只能變形其中一邊。',
    en: 'Treating an identity as an equation and multiplying, moving terms or taking roots on both sides. A proof transforms one side only.',
  },
  {
    zh: '約分後沒有寫定義域。DSE 會扣分，尤其是分母含 sinθcosθ 的題目。',
    en: 'Cancelling without stating the domain. DSE penalises this, especially when the denominator contains sinθcosθ.',
  },
  {
    zh: '一開始就把三倍角或倍角全部展開，令式子變成更長的 sin/cos 多項式。',
    en: 'Expanding every multiple angle at the start, turning the expression into a longer sin/cos polynomial.',
  },
  {
    zh: '只做了一兩步就寫「明顯相等」，沒有把一邊完整化到另一邊。',
    en: 'Stopping after one or two steps and writing “clearly equal” without reducing one side fully to the other.',
  },
];

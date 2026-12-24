import assert from 'node:assert/strict';
import katex from 'katex';
import {
  bayesTheoremExact,
  circularBig,
  clampR,
  conditionalVennExact,
  evaluateExpression,
  factorialBig,
  formatBigIntLatex,
  nCrBig,
  nPrBig,
  parseProbabilityInput,
  samplingProbabilityExact,
  solveScenario,
  type LineConstraint,
} from '../src/lib/mathEngine.ts';

let passed = 0;
function check(cond: unknown, msg: string) {
  assert.ok(cond, msg);
  passed++;
}
function eq<T>(actual: T, expected: T, msg: string) {
  assert.deepStrictEqual(actual, expected, msg);
  passed++;
}
function throws(fn: () => unknown, msg: string) {
  assert.throws(fn, msg);
  passed++;
}

function assertValidKatex(latex: string, context: string, lang?: 'zh' | 'en') {
  check(typeof latex === 'string' && latex.length > 0, `${context}: non-empty LaTeX`);
  check(!/(?:^|[^A-Za-z])(?:P|C)\([^)]*,/.test(latex), `${context}: must NOT use P(n,r)/C(n,r) notation in LaTeX -> ${latex}`);
  check(!/\{\}_/.test(latex), `${context}: must NOT use {}_nC_r notation -> ${latex}`);
  check(!/\\binom/.test(latex), `${context}: must NOT use \\binom in HKDSE LaTeX -> ${latex}`);

  if (lang === 'en') {
    check(!/[\u4e00-\u9fff]/.test(latex), `${context}: English LaTeX must not contain CJK -> ${latex}`);
  }
  if (lang === 'zh') {
    const textMatches = [...latex.matchAll(/\\text\{([^}]*)\}/g)];
    for (const m of textMatches) {
      check(!/[A-Za-z]{3,}/.test(m[1]), `${context}: Chinese \\text{...} should not contain hardcoded English -> ${m[0]}`);
    }
  }

  const html = katex.renderToString(latex, {
    displayMode: true,
    throwOnError: true,
    strict: false,
  });
  check(html.includes('katex'), `${context}: KaTeX rendered HTML`);
}

// ── 1. Pure BigInt Core Combinatorics (n <= 170) ───────────
eq(nCrBig(52, 5), 2598960n, 'C(52,5) === 2598960n');
eq(nCrBig(49, 6), 13983816n, 'C(49,6) === 13983816n');
eq(nPrBig(52, 5), 311875200n, 'P(52,5) === 311875200n');
eq(
  nCrBig(100, 50),
  100891344545564193334812497256n,
  'C(100,50) exact 30-digit BigInt',
);

const f170 = factorialBig(170);
check(f170 > 0n && f170.toString().length === 307, '170! is exact 307-digit BigInt');
eq(f170 / factorialBig(169), 170n, '170! / 169! === 170n');
eq(circularBig(6), 120n, 'Circular(6) === 120n');
throws(() => factorialBig(171), '171! throws');
throws(() => factorialBig(-1), '(-1)! throws');
throws(() => nCrBig(5, 6), 'C(5,6) throws when r > n');
throws(() => nPrBig(5, 6), 'P(5,6) throws when r > n');
eq(clampR(5, 9), 5, 'clampR clamps r > n');
eq(clampR(5, -3), 0, 'clampR clamps r < 0');

// ── 2. Exact Rational Expression Parser & Evaluator ────────
const exprCases: Array<{
  expr: string;
  num: bigint;
  den: bigint;
  expectLatexSub?: string;
}> = [
  { expr: 'C(52,5)', num: 2598960n, den: 1n, expectLatexSub: '{}^{52}C_{5}' },
  { expr: '52C5', num: 2598960n, den: 1n, expectLatexSub: '{}^{52}C_{5}' },
  { expr: '52nCr5', num: 2598960n, den: 1n, expectLatexSub: '{}^{52}C_{5}' },
  { expr: 'C(49,6)', num: 13983816n, den: 1n, expectLatexSub: '{}^{49}C_{6}' },
  { expr: 'P(52,5)', num: 311875200n, den: 1n, expectLatexSub: '{}^{52}P_{5}' },
  { expr: 'C(6,2)*C(4,1) + C(6,3)', num: 80n, den: 1n, expectLatexSub: '{}^{6}C_{2}' },
  { expr: '6C2*4C1 + 6C3', num: 80n, den: 1n },
  { expr: '1 - C(48,6)/C(49,6)', num: 6n, den: 49n, expectLatexSub: '{}^{48}C_{6}' },
  { expr: 'P(5,5) - 2*P(4,4)', num: 72n, den: 1n, expectLatexSub: '{}^{5}P_{5}' },
  { expr: '(P(5,5) - 2*P(4,4)) / P(5,5)', num: 3n, den: 5n },
  { expr: '(5-2)!', num: 6n, den: 1n },
  { expr: '0.25 + 12.5%', num: 3n, den: 8n },
  { expr: '(2/3)^-2', num: 9n, den: 4n },
  { expr: '2^-3', num: 1n, den: 8n },
  { expr: '-2^2', num: -4n, den: 1n },
  { expr: '(-2)^2', num: 4n, den: 1n },
  { expr: '170! / 169!', num: 170n, den: 1n },
  { expr: 'C(100,50)', num: 100891344545564193334812497256n, den: 1n },
  { expr: '2C(5,2)', num: 20n, den: 1n },
  { expr: 'C(6,2)C(4,1)', num: 60n, den: 1n },
];

for (const tc of exprCases) {
  for (const lang of ['zh', 'en'] as const) {
    const res = evaluateExpression(tc.expr, lang);
    eq(res.value, { num: tc.num, den: tc.den }, `${tc.expr} (${lang}) exact rational`);
    if (tc.expectLatexSub) {
      check(res.expressionLatex.includes(tc.expectLatexSub), `${tc.expr} contains ${tc.expectLatexSub}`);
    }
    assertValidKatex(res.fullEquationLatex, `expr ${tc.expr} (${lang})`, lang);
    for (const st of res.steps) {
      assertValidKatex(st.latex, `expr step ${tc.expr} (${lang})`, lang);
    }
  }
}

// Verify `{,}` thousands separators in LaTeX
eq(formatBigIntLatex(2598960n), '2{,}598{,}960', 'LaTeX thousands separator');
eq(formatBigIntLatex(13983816n), '13{,}983{,}816', 'LaTeX thousands separator (8 digits)');
check(evaluateExpression('C(52,5)').exactLatex === '2{,}598{,}960', 'C(52,5) exactLatex has {,}');
check(evaluateExpression('C(52,5)').expressionLatex.includes('{}^'), 'C(52,5) uses {}^ notation');

for (const bad of ['C(5,7)', 'P(4,9)', '1/0', '(-3)!', '2.5!', '0^-1', 'C(5,)', '']) {
  throws(() => evaluateExpression(bad), `Invalid expression "${bad}" throws`);
}

// ── 3. Bayes, Conditional/Venn & Sampling Exact Rational ───
eq(parseProbabilityInput('0.01'), { num: 1n, den: 100n }, 'parse 0.01');
eq(parseProbabilityInput('95%'), { num: 19n, den: 20n }, 'parse 95%');
eq(parseProbabilityInput('1/100'), { num: 1n, den: 100n }, 'parse 1/100');
eq(parseProbabilityInput('12.5%'), { num: 1n, den: 8n }, 'parse 12.5%');
throws(() => parseProbabilityInput('1.2'), 'prob > 1 throws');
throws(() => parseProbabilityInput('-0.1'), 'prob < 0 throws');
throws(() => parseProbabilityInput('1/0'), 'prob /0 throws');
throws(() => parseProbabilityInput('150%'), 'prob 150% throws');

// Medical test Bayes with mixed decimal, percent, and fraction inputs
const bayes1 = bayesTheoremExact('0.01', '95%', '1/20', 'zh');
eq(bayes1.pAgivenB, { num: 19n, den: 118n }, 'Bayes(0.01, 95%, 1/20) = 19/118');
eq(bayes1.pB, { num: 59n, den: 1000n }, 'Total P(B) = 59/1000');

const bayes2 = bayesTheoremExact('1/100', '95%', '0.05', 'en');
eq(bayes2.pAgivenB, { num: 19n, den: 118n }, 'Bayes(1/100, 95%, 0.05) = 19/118');
assertValidKatex(bayes1.latex, 'bayes zh', 'zh');
assertValidKatex(bayes2.latex, 'bayes en', 'en');
for (const st of bayes1.steps) assertValidKatex(st.latex, 'bayes step zh', 'zh');
for (const st of bayes2.steps) assertValidKatex(st.latex, 'bayes step en', 'en');

const bayesFactory = bayesTheoremExact('2/5', '0.03', '5%', 'zh');
eq(bayesFactory.pAgivenB, { num: 2n, den: 7n }, 'Two-factory Bayes = 2/7');

// Venn & Conditional
const vennIndep = conditionalVennExact('3/5', '50%', '0.3', 'zh');
eq(vennIndep.isIndependent, true, '3/5 * 1/2 === 3/10 independent');
eq(vennIndep.pAgivenB, { num: 3n, den: 5n }, 'P(A|B) = 3/5');
eq(vennIndep.pAorB, { num: 4n, den: 5n }, 'P(A∪B) = 4/5');
for (const st of vennIndep.steps) assertValidKatex(st.latex, 'venn step zh', 'zh');
const vennEn = conditionalVennExact('3/5', '50%', '0.3', 'en');
for (const st of vennEn.steps) assertValidKatex(st.latex, 'venn step en', 'en');
throws(() => conditionalVennExact('0.7', '0.6', '0.1'), 'Fréchet lower bound violated throws');
throws(() => conditionalVennExact('0.4', '0.5', '0.45'), 'Fréchet upper bound violated throws');

// Sampling complement (Mark Six at least 1 match)
const ms = samplingProbabilityExact(49, 1, 6, 'at_least_one', 1, 'zh');
eq(ms.prob, { num: 6n, den: 49n }, 'Mark Six at least 1 of 1 = 6/49');
for (const st of ms.steps) assertValidKatex(st.latex, 'sampling zh', 'zh');
const msEn = samplingProbabilityExact(49, 1, 6, 'at_least_one', 1, 'en');
for (const st of msEn.steps) assertValidKatex(st.latex, 'sampling en', 'en');

// ── 4. Brute-Force Scenario Combinatorics Verification ─────
function allPerms(items: string[]): string[][] {
  if (items.length === 0) return [[]];
  return items.flatMap((x, i) => allPerms(items.filter((_, j) => j !== i)).map(rest => [x, ...rest]));
}

const allLineC: LineConstraint[] = ['adjacent', 'non_adjacent', 'fixed_ends', 'fixed_head', 'fixed_tail'];
for (let a = 0; a <= 3; a++) {
  for (let b = 0; b <= 3; b++) {
    if (a + b === 0) continue;
    const items = [
      ...Array.from({ length: a }, (_, i) => `A${i}`),
      ...Array.from({ length: b }, (_, i) => `B${i}`),
    ];
    const perms = allPerms(items);
    for (let mask = 0; mask < 32; mask++) {
      const cs = allLineC.filter((_, i) => (mask & (1 << i)) !== 0);
      if (cs.includes('adjacent') && cs.includes('non_adjacent')) continue;
      if (cs.includes('fixed_ends') && a < 2) continue;
      if ((cs.includes('fixed_head') || cs.includes('fixed_tail')) && a < 1) continue;
      if (cs.includes('non_adjacent') && a > b + 1) continue;

      const expected = BigInt(
        perms.filter(row => {
          const aPos = row.map((id, i) => (id.startsWith('A') ? i : -1)).filter(i => i >= 0);
          if (cs.includes('adjacent') && aPos.length >= 2 && aPos[aPos.length - 1] - aPos[0] !== a - 1) return false;
          if (cs.includes('non_adjacent') && aPos.some((p, i) => i > 0 && p - aPos[i - 1] === 1)) return false;
          if ((cs.includes('fixed_head') || cs.includes('fixed_ends')) && !row[0].startsWith('A')) return false;
          if ((cs.includes('fixed_tail') || cs.includes('fixed_ends')) && !row[row.length - 1].startsWith('A')) return false;
          return true;
        }).length,
      );

      for (const lang of ['zh', 'en'] as const) {
        const sol = solveScenario(
          {
            countA: a,
            countB: b,
            action: 'line',
            selectCount: 2,
            lineConstraints: cs,
            selectConstraint: 'none',
            constraintK: 1,
            nameAZh: '老師',
            nameAEn: 'Teacher',
            nameBZh: '學生',
            nameBEn: 'Student',
          },
          lang,
        );
        check(sol.valid, `Scenario line A=${a},B=${b},cs=${cs.join('+')} valid`);
        eq(sol.count, expected, `Scenario line A=${a},B=${b},cs=${cs.join('+')} exact match`);
        if (lang === 'zh' || lang === 'en') {
          assertValidKatex(sol.formulaLatex, `scenario formula A=${a},B=${b} (${lang})`, lang);
          for (const st of sol.steps) assertValidKatex(st.latex, `scenario step (${lang})`, lang);
        }
      }
    }
  }
}

// Verify classic scenario answers
const bundleSol = solveScenario(
  { countA: 3, countB: 4, action: 'line', selectCount: 3, lineConstraints: ['adjacent'], selectConstraint: 'none', constraintK: 1, nameAZh: '女生', nameAEn: 'Girl', nameBZh: '男生', nameBEn: 'Boy' },
  'zh',
);
eq(bundleSol.count, 720n, 'Bundling 3A + 4B = 5! * 3! = 720');

const insertSol = solveScenario(
  { countA: 3, countB: 4, action: 'line', selectCount: 3, lineConstraints: ['non_adjacent'], selectConstraint: 'none', constraintK: 1, nameAZh: '老師', nameAEn: 'Teacher', nameBZh: '學生', nameBEn: 'Student' },
  'zh',
);
eq(insertSol.count, 1440n, 'Insertion 3A + 4B = 4! * 5P3 = 1440');

const compComm = solveScenario(
  { countA: 4, countB: 5, action: 'select', selectCount: 4, lineConstraints: [], selectConstraint: 'at_least', constraintK: 1, nameAZh: '經理', nameAEn: 'Manager', nameBZh: '員工', nameBEn: 'Staff' },
  'zh',
);
eq(compComm.count, 121n, 'At least 1 manager from 4M+5S choose 4 = C(9,4)-C(5,4) = 121');

const assignSol = solveScenario(
  { countA: 3, countB: 5, action: 'selectArrange', selectCount: 3, lineConstraints: [], selectConstraint: 'exactly', constraintK: 1, nameAZh: '老師', nameAEn: 'Teacher', nameBZh: '學生', nameBEn: 'Student' },
  'en',
);
eq(assignSol.count, 180n, '1 teacher + 2 students assigned to 3 roles = C(3,1)*C(5,2)*3! = 180');

console.log(`ALL MATH & KATEX CHECKS PASSED (${passed} assertions).`);

// ── 5. Verify ALL static KaTeX formulas in FormulasTab.tsx ──
import { readFileSync } from 'node:fs';
const formulasSrc = readFileSync(new URL('../src/pages/FormulasTab.tsx', import.meta.url), 'utf8');
for (const m of formulasSrc.matchAll(/latexZh:\s*(['"])((?:\\.|(?!\1).)*)\1/g)) {
  const latex = m[2].replace(/\\\\/g, '\\').replace(/\\'/g, "'");
  assertValidKatex(latex, 'FormulasTab latexZh', 'zh');
}
for (const m of formulasSrc.matchAll(/latexEn:\s*(['"])((?:\\.|(?!\1).)*)\1/g)) {
  const latex = m[2].replace(/\\\\/g, '\\').replace(/\\'/g, "'");
  assertValidKatex(latex, 'FormulasTab latexEn', 'en');
}
console.log(`FORMULAS TAB & FULL SUITE PASSED (${passed} total assertions).`);

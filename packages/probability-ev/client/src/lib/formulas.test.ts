import { describe, expect, it } from 'vitest';
import katex from 'katex';
import { TIERS, combinations, singleEntryProbabilities } from './lottery';
import {
  CHOOSE_DEFINITION,
  PERMUTATION_DEFINITION,
  EQUALLY_LIKELY_DEFINITION,
  equallyLikelyDefinition,
  LOTTERY_JACKPOT_PERMUTATION,
  LOTTERY_EXPECTED_HITS,
  entryCountLatex,
  expectedHitsLatex,
  formatLatexInteger,
  lotteryTierLatex,
  multiBetDistinctionLatex,
} from './lottery-formulas';
import { HAND_CATEGORIES, EXACT_FIVE_CARD_COUNTS, FIVE_CARD_TOTAL, type HandCategory } from './poker';
import { POKER_FORMULAS, POKER_TOTAL_FORMULA, pokerFormula } from './poker-formulas';
import {
  DISCRETE_PRESETS,
  analyzeDiscreteDistribution,
  binomialQueryLatex,
  binomialStatsLatex,
  computeBinomialDistribution,
  discreteEvLatex,
  discreteSdLatex,
  discreteVarLatex,
  queryBinomial,
} from './distributions';
import { BAYES_PRESETS, analyzeBayes, bayesTheoremLatex, totalProbabilityLatex } from './conditional';

const choose = (n: number, k: number) => {
  let result = 1;
  for (let i = 1; i <= k; i++) result = (result * (n - k + i)) / i;
  return result;
};
const permutation = (n: number, r: number) => {
  let result = 1;
  for (let i = 0; i < r; i++) result *= n - i;
  return result;
};
const factorial = (n: number) => permutation(n, n);

const pokerNumerators: Record<HandCategory, { latex: string; value: number }> = {
  royalFlush: { latex: String.raw`{}^{4}C_{1}`, value: choose(4, 1) },
  straightFlush: { latex: String.raw`9\cdot {}^{4}C_{1}`, value: 9 * choose(4, 1) },
  fourOfAKind: {
    latex: String.raw`{}^{13}C_{1}\cdot {}^{4}C_{4}\cdot {}^{12}C_{1}\cdot {}^{4}C_{1}`,
    value: choose(13, 1) * choose(4, 4) * choose(12, 1) * choose(4, 1),
  },
  fullHouse: {
    latex: String.raw`{}^{13}C_{1}\cdot {}^{4}C_{3}\cdot {}^{12}C_{1}\cdot {}^{4}C_{2}`,
    value: choose(13, 1) * choose(4, 3) * choose(12, 1) * choose(4, 2),
  },
  flush: {
    latex: String.raw`{}^{4}C_{1}\left({}^{13}C_{5}-10\right)`,
    value: choose(4, 1) * (choose(13, 5) - 10),
  },
  straight: { latex: String.raw`10\left(4^5-4\right)`, value: 10 * (4 ** 5 - 4) },
  threeOfAKind: {
    latex: String.raw`{}^{13}C_{1}\cdot {}^{4}C_{3}\cdot {}^{12}C_{2}\cdot \left({}^{4}C_{1}\right)^2`,
    value: choose(13, 1) * choose(4, 3) * choose(12, 2) * choose(4, 1) ** 2,
  },
  twoPair: {
    latex: String.raw`{}^{13}C_{2}\cdot \left({}^{4}C_{2}\right)^2\cdot {}^{11}C_{1}\cdot {}^{4}C_{1}`,
    value: choose(13, 2) * choose(4, 2) ** 2 * choose(11, 1) * choose(4, 1),
  },
  onePair: {
    latex: String.raw`{}^{13}C_{1}\cdot {}^{4}C_{2}\cdot {}^{12}C_{3}\cdot \left({}^{4}C_{1}\right)^3`,
    value: choose(13, 1) * choose(4, 2) * choose(12, 3) * choose(4, 1) ** 3,
  },
  highCard: {
    latex: String.raw`\left({}^{13}C_{5}-10\right)\left(4^5-4\right)`,
    value: (choose(13, 5) - 10) * (4 ** 5 - 4),
  },
};

describe('HKDSE LaTeX formulas & strict KaTeX rendering', () => {
  it('renders every static, localized, and dynamic formula in strict KaTeX mode', () => {
    const sampleBet = { kind: 'multiple' as const, numbers: [1, 2, 3, 4, 5, 6, 7], stake: 10 as const };
    const bankerBet = { kind: 'banker' as const, bankers: [1, 2], legs: [3, 4, 5, 6, 7], stake: 10 as const };
    const discreteStats = analyzeDiscreteDistribution(DISCRETE_PRESETS[0].rows);
    const binDist = computeBinomialDistribution(12, 0.4);
    const bayes = analyzeBayes(BAYES_PRESETS[1].partitions);

    const formulas = [
      CHOOSE_DEFINITION,
      PERMUTATION_DEFINITION,
      EQUALLY_LIKELY_DEFINITION,
      equallyLikelyDefinition('zh'),
      equallyLikelyDefinition('en'),
      LOTTERY_JACKPOT_PERMUTATION,
      LOTTERY_EXPECTED_HITS,
      POKER_TOTAL_FORMULA,
      ...TIERS.map(lotteryTierLatex),
      ...Object.values(POKER_FORMULAS),
      ...HAND_CATEGORIES.map((c) => pokerFormula(c, 'zh')),
      ...HAND_CATEGORIES.map((c) => pokerFormula(c, 'en')),
      entryCountLatex(null, 'zh'),
      entryCountLatex(null, 'en'),
      entryCountLatex({ kind: 'single', numbers: [1, 2, 3, 4, 5, 6], stake: 10 }, 'zh'),
      entryCountLatex(sampleBet, 'zh'),
      entryCountLatex(bankerBet, 'en'),
      multiBetDistinctionLatex(null, 'zh'),
      multiBetDistinctionLatex(sampleBet, 'zh'),
      multiBetDistinctionLatex(sampleBet, 'en'),
      ...TIERS.map((t) => expectedHitsLatex(sampleBet, t)),
      discreteEvLatex(discreteStats),
      discreteVarLatex(discreteStats),
      discreteSdLatex(discreteStats),
      binomialQueryLatex(binDist, queryBinomial(binDist, 5, 'eq')),
      binomialQueryLatex(binDist, queryBinomial(binDist, 5, 'le')),
      binomialQueryLatex(binDist, queryBinomial(binDist, 5, 'ge')),
      binomialStatsLatex(binDist),
      totalProbabilityLatex(bayes, 'B'),
      totalProbabilityLatex(bayes, "B'"),
      bayesTheoremLatex(bayes, 0, 'B', 'zh'),
      bayesTheoremLatex(bayes, 2, "B'", 'en'),
    ];
    for (const formula of formulas) {
      expect(() => katex.renderToString(formula, { throwOnError: true, strict: false })).not.toThrow();
    }
  });

  it('uses HKDSE {}^nC_r / {}^nP_r notation and never legacy {}_{n}C_{r}', () => {
    const all = [
      CHOOSE_DEFINITION,
      PERMUTATION_DEFINITION,
      LOTTERY_JACKPOT_PERMUTATION,
      POKER_TOTAL_FORMULA,
      ...TIERS.map(lotteryTierLatex),
      ...HAND_CATEGORIES.map((c) => pokerFormula(c, 'zh')),
      ...HAND_CATEGORIES.map((c) => pokerFormula(c, 'en')),
    ];
    for (const f of all) {
      expect(f).not.toContain('{}_{');
    }
    expect(CHOOSE_DEFINITION).toContain('{}^{n}C_{r}');
    expect(PERMUTATION_DEFINITION).toContain('{}^{n}P_{r}');
    expect(POKER_TOTAL_FORMULA).toContain('{}^{52}C_{5}');
  });

  it('localizes \\text{...} in poker and lottery formulas for zh and en', () => {
    expect(pokerFormula('royalFlush', 'zh')).toContain(String.raw`\text{皇家同花順}`);
    expect(pokerFormula('royalFlush', 'en')).toContain(String.raw`\text{royal flush}`);
    expect(entryCountLatex(null, 'zh')).toContain(String.raw`\text{複式}`);
    expect(entryCountLatex(null, 'en')).toContain(String.raw`\text{multiple}`);
    expect(equallyLikelyDefinition('zh')).toContain(String.raw`\text{有利結果數目}`);
  });

  it('matches all seven lottery numerators to the HKDSE {}^nC_r formula', () => {
    const probabilities = singleEntryProbabilities();
    for (const tier of TIERS) {
      const p = probabilities[tier];
      const s = Number(p.bonusMatch);
      const remainder = 6 - p.mainMatches - s;
      const numerator = combinations(6, p.mainMatches) * combinations(1, s) * combinations(42, remainder);
      expect(numerator).toBe(p.favorableCombinations);
      expect(lotteryTierLatex(tier)).toContain(
        String.raw`{}^{6}C_{${p.mainMatches}}\cdot {}^{1}C_{${s}}\cdot {}^{42}C_{${remainder}}`,
      );
      expect(lotteryTierLatex(tier)).toContain(String.raw`\frac{${formatLatexInteger(numerator)}}{13{,}983{,}816}`);
    }
  });

  it('calculates the selected wager entry count without expanding combinations', () => {
    expect(entryCountLatex({ kind: 'single', numbers: [1, 2, 3, 4, 5, 6], stake: 10 })).toBe('N=1');
    expect(entryCountLatex({ kind: 'multiple', numbers: [1, 2, 3, 4, 5, 6, 7], stake: 10 })).toBe(
      String.raw`N={}^{7}C_{6}=7`,
    );
    expect(entryCountLatex({ kind: 'banker', bankers: [1, 2], legs: [3, 4, 5, 6, 7], stake: 10 })).toBe(
      String.raw`N={}^{5}C_{6-2}={}^{5}C_{4}=5`,
    );
    expect(expectedHitsLatex({ kind: 'multiple', numbers: [1, 2, 3, 4, 5, 6, 7], stake: 10 }, 2)).toBe(
      String.raw`E(X_{2})=N\,P_{2}=7\times\frac{6}{13{,}983{,}816}`,
    );
    expect(expectedHitsLatex(null, 2)).toBe(LOTTERY_EXPECTED_HITS);
  });

  it('shows the correct ten exclusive poker numerators and numerical fractions', () => {
    for (const category of HAND_CATEGORIES) {
      const { latex, value } = pokerNumerators[category];
      expect(value).toBe(EXACT_FIVE_CARD_COUNTS[category]);
      expect(POKER_FORMULAS[category]).toContain(String.raw`\frac{${latex}}{{}^{52}C_{5}}`);
      expect(POKER_FORMULAS[category]).toContain(String.raw`\frac{${formatLatexInteger(value)}}{2{,}598{,}960}`);
    }
    expect(Object.values(pokerNumerators).reduce((sum, item) => sum + item.value, 0)).toBe(FIVE_CARD_TOTAL);
  });

  it('uses HKDSE prime complement notation B\' in conditional formulas', () => {
    const bayes = analyzeBayes(BAYES_PRESETS[0].partitions);
    const totalNotB = totalProbabilityLatex(bayes, "B'");
    const bayesNotB = bayesTheoremLatex(bayes, 0, "B'", 'zh');
    expect(totalNotB).toContain("B'");
    expect(bayesNotB).toContain("B'");
    expect(totalNotB).not.toContain('¬');
    expect(bayesNotB).not.toContain('¬');
  });

  it('equates ordered and unordered counts after dividing by factorial', () => {
    expect(permutation(49, 6) / factorial(6)).toBe(13_983_816);
    expect(permutation(52, 5) / factorial(5)).toBe(FIVE_CARD_TOTAL);
    expect(choose(52, 5)).toBe(FIVE_CARD_TOTAL);
  });
});

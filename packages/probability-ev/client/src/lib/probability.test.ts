import { describe, expect, it } from 'vitest';
import {
  TIERS,
  analyzeBet,
  countWinningEntries,
  generateDraw,
  simulate,
  simulateAsync,
  singleEntryProbabilities,
} from './lottery';
import {
  EXACT_FIVE_CARD_COUNTS,
  FIVE_CARD_TOTAL,
  analyzeHoldemOuts,
  classifyPreFlopHand,
  compareRanks,
  evaluateHand,
  evaluateHoldemEquityBatch,
  type Card,
} from './poker';
import { createDrawRecord } from './live-draw';
import {
  DISCRETE_PRESETS,
  analyzeDiscreteDistribution,
  binomialPmf,
  computeBinomialDistribution,
  normalizeDiscreteRows,
  parseProbabilityInput,
  parseRealInput,
  queryBinomial,
} from './distributions';
import { BAYES_PRESETS, analyzeBayes, balanceLastPrior, normalizePriors } from './conditional';

const prizes = { 1: 8_000_000, 2: 800_000, 3: 60_000, 4: 9_600, 5: 640, 6: 320, 7: 40 } as const;

describe('Mark Six', () => {
  it('draws six distinct main numbers and one distinct bonus from 1–49', () => {
    for (let i = 0; i < 500; i++) {
      const draw = generateDraw();
      const numbers = [...draw.main, draw.bonus];
      expect(draw.main).toHaveLength(6);
      expect(new Set(numbers).size).toBe(7);
      expect(numbers.every((n) => n >= 1 && n <= 49)).toBe(true);
    }
  });

  it('maps equal-width random intervals to every remaining number at each draw position', () => {
    for (let position = 0; position < 7; position++) {
      const outcomes = new Set<number>();
      for (let index = 0; index < 49 - position; index++) {
        const values = Array(7).fill(0);
        values[position] = (index + 0.5) / (49 - position);
        let call = 0;
        const draw = generateDraw(() => values[call++]);
        const numbers = [...draw.main, draw.bonus];
        expect(numbers.slice(0, position)).toEqual(Array.from({ length: position }, (_, i) => i + 1));
        expect(call).toBe(7);
        outcomes.add(numbers[position]);
      }
      expect([...outcomes].sort((a, b) => a - b)).toEqual(
        Array.from({ length: 49 - position }, (_, i) => i + position + 1),
      );
    }
  });

  it('uses the exact mutually exclusive seven-tier probabilities', () => {
    const p = singleEntryProbabilities();
    expect(p[1].favorableCombinations).toBe(1);
    expect(p[2].favorableCombinations).toBe(6);
    expect(p[7].favorableCombinations).toBe(229600);
    expect(p[1].totalCombinations).toBe(13_983_816);
  });

  it('calculates multi/banker entries, expected hits and proportional stakes', () => {
    const multiple = analyzeBet({ kind: 'multiple', numbers: [1, 2, 3, 4, 5, 6, 7], stake: 10 }, prizes);
    const half = analyzeBet({ kind: 'multiple', numbers: [1, 2, 3, 4, 5, 6, 7], stake: 5 }, prizes);
    expect(multiple.entryCount).toBe(7);
    expect(half.expectedPayoutPerDraw).toBeCloseTo(multiple.expectedPayoutPerDraw / 2);
    expect(half.expectedNetPerDraw).toBeCloseTo(multiple.expectedNetPerDraw / 2);
    expect(multiple.tiers[1].expectedHits).toBeCloseTo(7 / 13_983_816, 12);
    const bet = { kind: 'banker', bankers: [1, 2], legs: [3, 4, 5, 6, 7], stake: 10 } as const;
    const hits = countWinningEntries(bet, { main: [1, 2, 3, 4, 5, 6], bonus: 7 }).tierHits;
    expect(hits[1]).toBe(1);
    expect(hits[2]).toBe(4);
    expect(analyzeBet(bet, prizes).entryCount).toBe(5);
  });

  it('distinguishes exact P(at least one prize) <= 1 from expected hits E[X] for multiple & banker bets', () => {
    const single = analyzeBet({ kind: 'single', numbers: [1, 2, 3, 4, 5, 6], stake: 10 }, prizes);
    const singleSum = TIERS.reduce((acc, t) => acc + single.tiers[t].probabilityPerEntry, 0);
    expect(single.anyPrizeProbability).toBeCloseTo(singleSum, 12);
    for (const t of TIERS) {
      expect(single.tiers[t].atLeastOneProbability).toBeCloseTo(single.tiers[t].probabilityPerEntry, 12);
    }

    // 7-number multiple: matching 3 main numbers yields multiple 7th-prize entries,
    // so exact P(X_7 >= 1) is strictly less than expected hits E[X_7] = 7 * P_7!
    const mult7 = analyzeBet({ kind: 'multiple', numbers: [1, 2, 3, 4, 5, 6, 7], stake: 10 }, prizes);
    expect(mult7.anyPrizeProbability).toBeGreaterThan(single.anyPrizeProbability);
    expect(mult7.anyPrizeProbability).toBeLessThan(1);
    expect(mult7.tiers[7].atLeastOneProbability).toBeLessThan(mult7.tiers[7].expectedHits);
    // Exact check for 7-number multiple winning any prize: at least 3 of 6 main numbers in our 7 picks
    // = [C(7,3)C(42,3) + C(7,4)C(42,2) + C(7,5)C(42,1) + C(7,6)C(42,0)] / C(49,6)
    const exact7Any = (35 * 11480 + 35 * 861 + 21 * 42 + 7) / 13_983_816;
    expect(mult7.anyPrizeProbability).toBeCloseTo(exact7Any, 12);

    // 49-number multiple (all balls!): probability MUST be exactly 1 (never > 1), while E[X_7] = 229,600
    const all49 = analyzeBet(
      { kind: 'multiple', numbers: Array.from({ length: 49 }, (_, i) => i + 1), stake: 10 },
      prizes,
    );
    expect(all49.anyPrizeProbability).toBe(1);
    for (const t of TIERS) {
      expect(all49.tiers[t].atLeastOneProbability).toBe(1);
    }
    expect(all49.tiers[7].expectedHits).toBeCloseTo(229_600, 6);

    // Banker bet bounds check
    const banker = analyzeBet(
      { kind: 'banker', bankers: [1, 2], legs: [3, 4, 5, 6, 7, 8, 9, 10], stake: 10 },
      prizes,
    );
    expect(banker.anyPrizeProbability).toBeGreaterThan(0);
    expect(banker.anyPrizeProbability).toBeLessThanOrEqual(1);
  });

  it('keeps actual winnings, cost and theoretical line consistent', () => {
    const sim = simulate({ kind: 'single', numbers: [1, 2, 3, 4, 5, 6], stake: 10 }, { draws: 10, prizes, random: () => 0 });
    expect(sim.actualTierHits[1]).toBe(10);
    expect(sim.totalNet).toBe(80_000_000 - 100);
    expect(sim.series.theoreticalCumulativeNet.at(-1)).toBeCloseTo(sim.analysis.expectedNetPerDraw * 10);
  });

  it('runs chunked async simulations with progress reporting and cancellation', async () => {
    const updates: number[] = [];
    const res = await simulateAsync(
      { kind: 'single', numbers: [1, 2, 3, 4, 5, 6], stake: 10 },
      { draws: 1000, prizes, random: () => 0 },
      { batchSize: 300, onProgress: (done) => updates.push(done) },
    );
    expect(res).not.toBeNull();
    expect(res!.draws).toBe(1000);
    expect(res!.actualTierHits[1]).toBe(1000);
    expect(updates.at(-1)).toBe(1000);
    expect(updates.length).toBeGreaterThanOrEqual(3);

    const ac = new AbortController();
    ac.abort();
    const cancelled = await simulateAsync(
      { kind: 'single', numbers: [1, 2, 3, 4, 5, 6], stake: 10 },
      { draws: 5000, prizes },
      { signal: ac.signal },
    );
    expect(cancelled).toBeNull();
  });

  it('evaluates one animated draw using the saved banker wager and half-unit payouts', () => {
    const bankers = [1, 2];
    const legs = [3, 4, 5, 6, 7];
    const result = createDrawRecord({ kind: 'banker', bankers, legs, stake: 5 }, prizes, { main: [1, 2, 3, 4, 5, 6], bonus: 7 });
    expect(result.hits?.[1]).toBe(1);
    expect(result.hits?.[2]).toBe(4);
    expect(result.cost).toBe(25);
    expect(result.payout).toBe(5_600_000);
    expect(result.net).toBe(5_599_975);
    bankers[0] = 49;
    expect(result.bet?.kind === 'banker' && result.bet.bankers[0]).toBe(1);
    const noEntry = createDrawRecord(null, prizes, { main: [1, 2, 3, 4, 5, 6], bonus: 7 });
    expect(noEntry.payout).toBeNull();
    expect(noEntry.net).toBeNull();
  });
});

describe('Discrete EV, Variance, SD & Binomial B(n, p)', () => {
  it('parses decimals, fractions, and percentages accurately and rejects invalid strings', () => {
    expect(parseProbabilityInput('0.25')).toBeCloseTo(0.25, 12);
    expect(parseProbabilityInput('1/4')).toBeCloseTo(0.25, 12);
    expect(parseProbabilityInput('1 / 50')).toBeCloseTo(0.02, 12);
    expect(parseProbabilityInput('25%')).toBeCloseTo(0.25, 12);
    expect(parseProbabilityInput('0.5%')).toBeCloseTo(0.005, 12);
    expect(parseProbabilityInput('-0.1')).toBeNull();
    expect(parseProbabilityInput('1.2')).toBeNull();
    expect(parseProbabilityInput('120%')).toBeNull();
    expect(parseProbabilityInput('1/0')).toBeNull();
    expect(parseProbabilityInput('abc')).toBeNull();

    expect(parseRealInput('-10.5')).toBe(-10.5);
    expect(parseRealInput('-3/4')).toBe(-0.75);
    expect(parseRealInput('1,000')).toBe(1000);
  });

  it('computes exact E(X), Var(X), and SD for Fair Die and Biased Coin presets', () => {
    const die = analyzeDiscreteDistribution(DISCRETE_PRESETS[0].rows);
    expect(die.valid).toBe(true);
    expect(die.mean).toBeCloseTo(3.5, 10);
    expect(die.expectedX2).toBeCloseTo(91 / 6, 10);
    expect(die.variance).toBeCloseTo(35 / 12, 10);
    expect(die.sd).toBeCloseTo(Math.sqrt(35 / 12), 10);
    // Verify Var(X) = E(X^2) - [E(X)]^2
    expect(die.variance).toBeCloseTo(die.expectedX2 - die.mean * die.mean, 10);

    const coin = analyzeDiscreteDistribution(DISCRETE_PRESETS[1].rows);
    expect(coin.valid).toBe(true);
    expect(coin.mean).toBeCloseTo(20 * 0.4 + -10 * 0.6, 10);
    expect(coin.variance).toBeCloseTo((20 - 2) ** 2 * 0.4 + (-10 - 2) ** 2 * 0.6, 10);
    expect(coin.sd).toBeCloseTo(Math.sqrt(216), 10);

    // Every preset must be valid & normalized
    for (const preset of DISCRETE_PRESETS) {
      const s = analyzeDiscreteDistribution(preset.rows);
      expect(s.valid).toBe(true);
      expect(s.sumP).toBeCloseTo(1, 6);
    }
  });

  it('normalizes arbitrary weights so Σp_i = 1', () => {
    const normalized = normalizeDiscreteRows([
      { id: 'a', xRaw: '1', pRaw: '1' },
      { id: 'b', xRaw: '2', pRaw: '3' },
    ]);
    const stats = analyzeDiscreteDistribution(normalized);
    expect(stats.valid).toBe(true);
    expect(stats.sumP).toBeCloseTo(1, 6);
    expect(stats.mean).toBeCloseTo(1.75, 10);
  });

  it('computes exact Binomial B(n, p) PMF, CDF, mean, variance and interval queries', () => {
    const dist = computeBinomialDistribution(10, 0.3);
    expect(dist.mean).toBeCloseTo(3, 12);
    expect(dist.variance).toBeCloseTo(2.1, 12);
    expect(dist.sd).toBeCloseTo(Math.sqrt(2.1), 12);
    const totalP = dist.bars.reduce((acc, b) => acc + b.pmf, 0);
    expect(totalP).toBeCloseTo(1, 12);

    // P(X = 3) = C(10,3) * 0.3^3 * 0.7^7 = 120 * 0.027 * 0.0823543
    expect(binomialPmf(10, 0.3, 3)).toBeCloseTo(120 * 0.3 ** 3 * 0.7 ** 7, 12);

    // P(X <= 3) + P(X >= 4) = 1
    const le3 = queryBinomial(dist, 3, 'le');
    const ge4 = queryBinomial(dist, 4, 'ge');
    expect(le3.probability + ge4.probability).toBeCloseTo(1, 12);
    expect(le3.highlightedKeys.size).toBe(4);
    expect(ge4.highlightedKeys.size).toBe(7);
  });
});

describe('Conditional Probability & Multi-Partition Bayes Theorem', () => {
  it('computes exact posterior for Medical Test False Positive preset (1/50 prevalence)', () => {
    const res = analyzeBayes(BAYES_PRESETS[0].partitions);
    expect(res.valid).toBe(true);
    // P(B) = (1/50)(0.95) + (49/50)(0.05) = 0.019 + 0.049 = 0.068
    expect(res.pB).toBeCloseTo(0.068, 12);
    expect(res.pNotB).toBeCloseTo(0.932, 12);
    expect(res.partitions[0].posteriorGivenB).toBeCloseTo(19 / 68, 12);
    expect(res.partitions[1].posteriorGivenB).toBeCloseTo(49 / 68, 12);
  });

  it('supports 3-partition and 4-partition Bayes systems with exact posterior sum = 1', () => {
    // 3-Factory Defective Rate
    const f3 = analyzeBayes(BAYES_PRESETS[1].partitions);
    expect(f3.valid).toBe(true);
    // P(B) = 0.5*0.02 + 0.3*0.03 + 0.2*0.05 = 0.01 + 0.009 + 0.01 = 0.029
    expect(f3.pB).toBeCloseTo(0.029, 12);
    expect(f3.partitions[2].posteriorGivenB).toBeCloseTo(10 / 29, 12);
    const postSum = f3.partitions.reduce((s, p) => s + (p.posteriorGivenB ?? 0), 0);
    expect(postSum).toBeCloseTo(1, 12);

    // 4-partition custom system with fractions & percentages
    const p4 = analyzeBayes([
      { id: '1', labelZh: 'A1', labelEn: 'A1', priorRaw: '1/4', condBRaw: '10%' },
      { id: '2', labelZh: 'A2', labelEn: 'A2', priorRaw: '1/4', condBRaw: '20%' },
      { id: '3', labelZh: 'A3', labelEn: 'A3', priorRaw: '1/4', condBRaw: '30%' },
      { id: '4', labelZh: 'A4', labelEn: 'A4', priorRaw: '1/4', condBRaw: '40%' },
    ]);
    expect(p4.valid).toBe(true);
    expect(p4.pB).toBeCloseTo(0.25, 12);
    expect(p4.partitions[3].posteriorGivenB).toBeCloseTo(0.4, 12);
  });

  it('normalizes and balances partition priors cleanly', () => {
    const raw = [
      { id: '1', labelZh: 'A1', labelEn: 'A1', priorRaw: '0.2', condBRaw: '50%' },
      { id: '2', labelZh: 'A2', labelEn: 'A2', priorRaw: '0.3', condBRaw: '20%' },
      { id: '3', labelZh: 'A3', labelEn: 'A3', priorRaw: '0.1', condBRaw: '10%' },
    ];
    expect(analyzeBayes(raw).priorsValid).toBe(false);
    expect(analyzeBayes(normalizePriors(raw)).valid).toBe(true);
    const balanced = balanceLastPrior(raw);
    expect(analyzeBayes(balanced).valid).toBe(true);
    expect(parseProbabilityInput(balanced[2].priorRaw)).toBeCloseTo(0.5, 6);
  });
});

describe('standard five-card and Hold’em poker', () => {
  const card = (rank: Card['rank'], suit: Card['suit']): Card => ({ rank, suit });

  it('partitions all 2,598,960 hands', () => {
    expect(Object.values(EXACT_FIVE_CARD_COUNTS).reduce((a, b) => a + b, 0)).toBe(FIVE_CARD_TOTAL);
  });

  it('recognises an ace-low straight below a six-high straight', () => {
    const low = evaluateHand([
      card(14, 'clubs'),
      card(2, 'diamonds'),
      card(3, 'hearts'),
      card(4, 'spades'),
      card(5, 'clubs'),
    ]);
    const six = evaluateHand([
      card(2, 'clubs'),
      card(3, 'diamonds'),
      card(4, 'hearts'),
      card(5, 'spades'),
      card(6, 'clubs'),
    ]);
    expect(low.category).toBe('straight');
    expect(low.tiebreak[0]).toBe(5);
    expect(compareRanks(low, six)).toBe(-1);
  });

  it('selects the best five from seven for a royal flush', () => {
    const hand = evaluateHand([
      card(10, 'hearts'),
      card(11, 'hearts'),
      card(12, 'hearts'),
      card(13, 'hearts'),
      card(14, 'hearts'),
      card(2, 'clubs'),
      card(3, 'diamonds'),
    ]);
    expect(hand.category).toBe('royalFlush');
    expect(hand.bestFive).toHaveLength(5);
  });

  it('calculates exact Hold’em flop outs for flush draws & open-ended straight draws', () => {
    // Ah Qh on 9h 5h 2c -> 4 hearts: 9 hearts left in 47 unseen cards make a flush (plus pairs on A/Q)
    const flushDraw = analyzeHoldemOuts(
      [card(14, 'hearts'), card(12, 'hearts')],
      [card(9, 'hearts'), card(5, 'hearts'), card(2, 'clubs')],
    );
    expect(flushDraw.currentCategory).toBe('highCard');
    expect(flushDraw.remainingDeckCount).toBe(47);
    const flushOutGroup = flushDraw.outsByCategory.find((g) => g.category === 'flush');
    expect(flushOutGroup?.count).toBe(9);

    // Js Td on 9c 8h 2s -> 8 straight outs (four 7s + four Qs)
    const oesd = analyzeHoldemOuts(
      [card(11, 'spades'), card(10, 'diamonds')],
      [card(9, 'clubs'), card(8, 'hearts'), card(2, 'spades')],
    );
    const straightGroup = oesd.outsByCategory.find((g) => g.category === 'straight');
    expect(straightGroup?.count).toBe(8);
  });

  it('runs Hold’em equity simulation accurately with win + tie + loss = 1', () => {
    const aa = evaluateHoldemEquityBatch([card(14, 'spades'), card(14, 'hearts')], [], 1500);
    expect(aa.winRate + aa.tieRate + aa.lossRate).toBeCloseTo(1, 12);
    expect(aa.equity).toBeGreaterThan(0.75);
    expect(classifyPreFlopHand([card(14, 'spades'), card(14, 'hearts')]).code).toBe('AA');
  });
});

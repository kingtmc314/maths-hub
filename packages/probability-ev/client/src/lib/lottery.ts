/**
 * Mark Six probability and simulation engine. No UI, Node APIs or dependencies.
 *
 * A draw has six distinct main numbers and one distinct extra/bonus number.
 * A multiple/banker wager represents single 6-number entries, all at the same
 * stake. Prizes are input amounts in HKD per HK$10 unit; HK$5 units receive
 * half. A HK$5 single is supported as a mathematical unit, but HKJC currently
 * offers partial units only for multiple and banker entries.
 *
 * Divisions 1–3 are not fixed dividends in the real lottery. Supplying fixed
 * prizes here describes a conditional/hypothetical payout model, not the
 * actual pari-mutuel prize pool, jackpot, or a prediction of its dividends.
 *
 * Official references:
 * https://special.hkjc.com/e-win/en-US/betting-info/marksix/prize-qualification/
 * https://special.hkjc.com/e-win/en-US/betting-info/marksix/types-of-entry/
 * https://special.hkjc.com/e-win/en-US/betting-info/marksix/allocation-of-prize-fund/
 *
 * Counts are exact integers within this module's stated bounds. Probabilities
 * and HKD use IEEE-754 numbers; very large dividends/totals or fractional HKD
 * can lose cent-level accuracy. Use decimal/fixed-point arithmetic externally
 * if settlement-level precision is required. Math.random is not a
 * cryptographically secure random source; inject one if required.
 */

export const LOTTERY_SIZE = 49;
export const MAIN_COUNT = 6;
export const MAX_SIMULATION_DRAWS = 100_000;
export const TOTAL_SINGLE_ENTRIES = 13_983_816; // C(49, 6)
export const TOTAL_DRAWS_WITH_BONUS = TOTAL_SINGLE_ENTRIES * (LOTTERY_SIZE - MAIN_COUNT); // C(49, 6) * 43 = 601,304,088
export const TIERS = [1, 2, 3, 4, 5, 6, 7] as const;

export type PrizeTier = (typeof TIERS)[number];
export type TierRecord<T> = { [P in PrizeTier]: T };
export type Stake = 5 | 10;
/** Return an independent value uniformly distributed in [0, 1). */
export type RandomSource = () => number;

export type Bet =
  | { readonly kind: "single"; readonly numbers: readonly number[]; readonly stake: Stake }
  | { readonly kind: "multiple"; readonly numbers: readonly number[]; readonly stake: Stake }
  | { readonly kind: "banker"; readonly bankers: readonly number[]; readonly legs: readonly number[]; readonly stake: Stake };

export interface Draw {
  readonly main: readonly number[];
  readonly bonus: number;
}

/** Configured HKD prizes for one full HK$10 winning unit, by tier. */
export type PrizeTable = Readonly<TierRecord<number>>;

export interface SingleEntryProbability {
  readonly tier: PrizeTier;
  readonly mainMatches: number;
  readonly bonusMatch: boolean;
  /** Exact favorable 6-number entries for any fixed valid draw. */
  readonly favorableCombinations: number;
  readonly totalCombinations: number;
  readonly probability: number;
  readonly oneIn: number;
}

export interface TierExpectation {
  readonly probabilityPerEntry: number;
  /** Exact probability P(X_tier >= 1) of winning at least one entry in this tier (always in [0, 1]). */
  readonly atLeastOneProbability: number;
  /** Expected number of winning entries E[X_tier] = N * P_tier (can exceed 1 for large multiple/banker bets). */
  readonly expectedHits: number;
  readonly prizePerFullUnit: number;
  readonly prizePerEntry: number;
  readonly expectedPayout: number;
}

export interface BetAnalysis {
  readonly entryCount: number;
  readonly stakePerEntry: Stake;
  readonly costPerDraw: number;
  readonly tiers: TierRecord<TierExpectation>;
  /** Exact probability of winning at least one prize in any division (1–7) in one draw (always in [0, 1]). */
  readonly anyPrizeProbability: number;
  /** Comparison: 1 - (1 - p_any)^N if N single entries were drawn independently. */
  readonly independentAnyPrizeProbability: number;
  /** Sum of expected winning entries across all 7 tiers E[Σ X_tier] = N * p_any (not a probability). */
  readonly totalExpectedHits: number;
  readonly expectedPayoutPerDraw: number;
  readonly expectedNetPerDraw: number;
}

export interface DrawMatchCounts {
  readonly bankerMain: number;
  readonly bankerBonus: 0 | 1;
  readonly legMain: number;
  readonly legBonus: 0 | 1;
  readonly legOther: number;
  /** Counts of winning 6-number entries in each mutually exclusive tier. */
  readonly tierHits: TierRecord<number>;
}

export interface SimulationOptions {
  /** Number of independent draws, from 0 through 100,000. */
  readonly draws: number;
  readonly prizes: PrizeTable;
  readonly random?: RandomSource;
  /** Maximum number of samples, including 0 and the final draw; default 301. */
  readonly maxPoints?: number;
}

export interface AsyncSimulationCallbacks {
  readonly batchSize?: number;
  readonly signal?: AbortSignal;
  readonly onProgress?: (completed: number, total: number) => void;
}

export interface SimulationSeries {
  readonly draws: number[];
  readonly cumulativeNet: number[];
  readonly theoreticalCumulativeNet: number[];
  /** Cumulative net / draws; defined as 0 at draw 0. */
  readonly runningMeanNet: number[];
  readonly actualTierHits: TierRecord<number[]>;
  readonly theoreticalTierHits: TierRecord<number[]>;
  readonly actualTierPayouts: TierRecord<number[]>;
  readonly theoreticalTierPayouts: TierRecord<number[]>;
}

export interface SimulationResult {
  readonly draws: number;
  readonly analysis: BetAnalysis;
  readonly totalCost: number;
  readonly totalPayout: number;
  readonly totalNet: number;
  readonly meanNetPerDraw: number;
  readonly theoreticalTotalPayout: number;
  readonly theoreticalTotalNet: number;
  readonly actualTierHits: TierRecord<number>;
  readonly theoreticalTierHits: TierRecord<number>;
  readonly actualTierPayouts: TierRecord<number>;
  readonly theoreticalTierPayouts: TierRecord<number>;
  readonly series: SimulationSeries;
}

const MAIN_MATCHES: TierRecord<number> = { 1: 6, 2: 5, 3: 5, 4: 4, 5: 4, 6: 3, 7: 3 };
const BONUS_MATCHES: TierRecord<0 | 1> = { 1: 0, 2: 1, 3: 0, 4: 1, 5: 0, 6: 1, 7: 0 };

function tierRecord<T>(value: (tier: PrizeTier) => T): TierRecord<T> {
  return { 1: value(1), 2: value(2), 3: value(3), 4: value(4), 5: value(5), 6: value(6), 7: value(7) };
}

/** C(n,k), exact for integer 0 <= n <= 49. Impossible k returns 0. */
export function combinations(n: number, k: number): number {
  if (!Number.isInteger(n) || n < 0 || n > LOTTERY_SIZE || !Number.isInteger(k)) {
    throw new RangeError("combinations requires integer 0 <= n <= 49 and integer k");
  }
  if (k < 0 || k > n) return 0;
  k = Math.min(k, n - k);
  let answer = 1;
  for (let i = 1; i <= k; i++) answer = (answer * (n - k + i)) / i;
  return answer;
}

// Only k <= 6 is needed inside the hot simulation loop. Pascal's recurrence
// produces exact integers here and avoids repeated divisions and validation.
const CHOOSE: number[][] = Array.from({ length: LOTTERY_SIZE + 1 }, () => Array(MAIN_COUNT + 1).fill(0));
for (let n = 0; n <= LOTTERY_SIZE; n++) {
  CHOOSE[n][0] = 1;
  for (let k = 1; k <= MAIN_COUNT && k <= n; k++) {
    CHOOSE[n][k] = n === 0 ? 0 : CHOOSE[n - 1][k - 1] + CHOOSE[n - 1][k];
  }
}
function chooseSmall(n: number, k: number): number {
  return k < 0 || k > n || k > MAIN_COUNT ? 0 : CHOOSE[n][k];
}

/** Exact numerator and denominator for each prize division of one entry. */
export function singleEntryProbabilities(): TierRecord<SingleEntryProbability> {
  return tierRecord((tier) => {
    const main = MAIN_MATCHES[tier];
    const bonus = BONUS_MATCHES[tier];
    // Fix a draw; pick `main` of its six main numbers, the bonus if needed,
    // and all remaining numbers from the 42 that were not drawn at all.
    const favorable = chooseSmall(6, main) * chooseSmall(42, 6 - main - bonus);
    return {
      tier,
      mainMatches: main,
      bonusMatch: bonus === 1,
      favorableCombinations: favorable,
      totalCombinations: TOTAL_SINGLE_ENTRIES,
      probability: favorable / TOTAL_SINGLE_ENTRIES,
      oneIn: TOTAL_SINGLE_ENTRIES / favorable,
    };
  });
}

interface PreparedBet {
  readonly entryCount: number;
  readonly bankerCount: number;
  readonly legCount: number;
  readonly membership: Uint8Array; // 0 absent, 1 banker, 2 leg
  readonly stake: Stake;
}

function checkedNumbers(numbers: readonly number[], name: string, membership: Uint8Array, code: number): void {
  if (!Array.isArray(numbers)) throw new TypeError(`${name} must be an array`);
  for (const number of numbers) {
    if (!Number.isInteger(number) || number < 1 || number > LOTTERY_SIZE) {
      throw new RangeError(`${name} must contain integers from 1 through 49`);
    }
    if (membership[number] !== 0) throw new RangeError(`Repeated or overlapping number: ${number}`);
    membership[number] = code;
  }
}

function prepareBet(bet: Bet): PreparedBet {
  if (!bet || typeof bet !== "object") throw new TypeError("bet must be an object");
  if (bet.stake !== 5 && bet.stake !== 10) throw new RangeError("stake must be HK$5 or HK$10 per entry");
  const membership = new Uint8Array(LOTTERY_SIZE + 1);
  let bankerCount = 0;
  let legCount: number;
  if (bet.kind === "single" || bet.kind === "multiple") {
    checkedNumbers(bet.numbers, "numbers", membership, 2);
    legCount = bet.numbers.length;
    if (bet.kind === "single" && legCount !== MAIN_COUNT) throw new RangeError("single requires exactly 6 numbers");
    if (bet.kind === "multiple" && (legCount < 7 || legCount > LOTTERY_SIZE)) {
      throw new RangeError("multiple requires 7 through 49 numbers");
    }
  } else if (bet.kind === "banker") {
    checkedNumbers(bet.bankers, "bankers", membership, 1);
    checkedNumbers(bet.legs, "legs", membership, 2);
    bankerCount = bet.bankers.length;
    legCount = bet.legs.length;
    if (bankerCount < 1 || bankerCount > 5) throw new RangeError("banker requires 1 through 5 bankers");
    if (bankerCount + legCount < 7 || bankerCount + legCount > LOTTERY_SIZE) {
      throw new RangeError("bankers and legs must total 7 through 49 distinct numbers");
    }
  } else {
    throw new TypeError("bet kind must be single, multiple, or banker");
  }
  return { entryCount: chooseSmall(legCount, MAIN_COUNT - bankerCount), bankerCount, legCount, membership, stake: bet.stake };
}

/** Number of distinct 6-number entries represented by the bet. */
export function entryCount(bet: Bet): number {
  return prepareBet(bet).entryCount;
}

function checkPrizes(prizes: PrizeTable): void {
  if (!prizes || typeof prizes !== "object") throw new TypeError("prizes must contain amounts for tiers 1 through 7");
  for (const tier of TIERS) {
    if (typeof prizes[tier] !== "number" || !Number.isFinite(prizes[tier]) || prizes[tier] < 0) {
      throw new RangeError(`prize for tier ${tier} must be a finite non-negative number`);
    }
  }
}

// Neumaier summation limits cancellation/roundoff when adding different tiers.
function sumTierValues(values: TierRecord<number>): number {
  let sum = 0;
  let correction = 0;
  for (const tier of TIERS) {
    const value = values[tier];
    const next = sum + value;
    correction += Math.abs(sum) >= Math.abs(value) ? (sum - next) + value : (value - next) + sum;
    sum = next;
  }
  return sum + correction;
}

/**
 * Compute EXACT probability P(X_tier >= 1) for each tier and P(at least one prize in tiers 1..7)
 * over the exact hypergeometric space of all 601,304,088 equiprobable (6 main, 1 bonus) draws.
 * Properly handles non-independent multiple and banker tickets without ever exceeding 1.
 */
function computeExactAtLeastOne(bet: PreparedBet): {
  tierAtLeastOne: TierRecord<number>;
  anyPrizeProbability: number;
} {
  const b = bet.bankerCount;
  const l = bet.legCount;
  const r = LOTTERY_SIZE - b - l;
  const tierWays = tierRecord(() => 0);
  let anyWays = 0;

  for (let bm = 0; bm <= Math.min(MAIN_COUNT, b); bm++) {
    for (let lm = 0; lm <= Math.min(MAIN_COUNT - bm, l); lm++) {
      const rm = MAIN_COUNT - bm - lm;
      if (rm > r) continue;
      const mainWays = chooseSmall(b, bm) * chooseSmall(l, lm) * chooseSmall(r, rm);
      if (mainWays === 0) continue;

      const bonusCases: readonly { choices: number; bankerBonus: 0 | 1; legBonus: 0 | 1 }[] = [
        { choices: b - bm, bankerBonus: 1, legBonus: 0 },
        { choices: l - lm, bankerBonus: 0, legBonus: 1 },
        { choices: r - rm, bankerBonus: 0, legBonus: 0 },
      ];

      for (const bc of bonusCases) {
        if (bc.choices <= 0) continue;
        const ways = mainWays * bc.choices;
        const legOther = l - lm - bc.legBonus;
        let winsAny = false;
        for (const tier of TIERS) {
          const mainNeeded = MAIN_MATCHES[tier] - bm;
          const bonusNeeded = BONUS_MATCHES[tier] - bc.bankerBonus;
          const otherNeeded = MAIN_COUNT - b - mainNeeded - bonusNeeded;
          const hits =
            chooseSmall(lm, mainNeeded) *
            chooseSmall(bc.legBonus, bonusNeeded) *
            chooseSmall(legOther, otherNeeded);
          if (hits > 0) {
            tierWays[tier] += ways;
            winsAny = true;
          }
        }
        if (winsAny) anyWays += ways;
      }
    }
  }

  return {
    tierAtLeastOne: tierRecord((tier) => tierWays[tier] / TOTAL_DRAWS_WITH_BONUS),
    anyPrizeProbability: anyWays / TOTAL_DRAWS_WITH_BONUS,
  };
}

function analyzePrepared(bet: PreparedBet, prizes: PrizeTable): BetAnalysis {
  checkPrizes(prizes);
  const probabilities = singleEntryProbabilities();
  const exactAtLeastOne = computeExactAtLeastOne(bet);
  const multiplier = bet.stake / 10;
  const tiers = tierRecord((tier): TierExpectation => {
    const expectedHits = bet.entryCount * probabilities[tier].probability;
    const prizePerEntry = prizes[tier] * multiplier;
    return {
      probabilityPerEntry: probabilities[tier].probability,
      atLeastOneProbability: exactAtLeastOne.tierAtLeastOne[tier],
      expectedHits,
      prizePerFullUnit: prizes[tier],
      prizePerEntry,
      expectedPayout: expectedHits * prizePerEntry,
    };
  });
  const expectedPayoutPerDraw = sumTierValues(tierRecord((tier) => tiers[tier].expectedPayout));
  const costPerDraw = bet.entryCount * bet.stake;
  const singleAnyProb = sumTierValues(tierRecord((tier) => probabilities[tier].probability));
  const independentAnyPrizeProbability = -Math.expm1(bet.entryCount * Math.log1p(-singleAnyProb));
  const totalExpectedHits = bet.entryCount * singleAnyProb;
  if (!Number.isFinite(expectedPayoutPerDraw)) throw new RangeError("expected payout exceeds numeric range");
  return {
    entryCount: bet.entryCount,
    stakePerEntry: bet.stake,
    costPerDraw,
    tiers,
    anyPrizeProbability: exactAtLeastOne.anyPrizeProbability,
    independentAnyPrizeProbability: Math.min(1, Math.max(0, independentAnyPrizeProbability)),
    totalExpectedHits,
    expectedPayoutPerDraw,
    expectedNetPerDraw: expectedPayoutPerDraw - costPerDraw,
  };
}

/** Expected tier hits use linearity; exact at-least-one probabilities account for ticket dependence. */
export function analyzeBet(bet: Bet, prizes: PrizeTable): BetAnalysis {
  return analyzePrepared(prepareBet(bet), prizes);
}

function validateDraw(draw: Draw): void {
  if (!draw || typeof draw !== "object") throw new TypeError("draw must be an object");
  const membership = new Uint8Array(LOTTERY_SIZE + 1);
  checkedNumbers(draw.main, "main", membership, 1);
  if (draw.main.length !== MAIN_COUNT) throw new RangeError("draw requires exactly 6 main numbers");
  checkedNumbers([draw.bonus], "bonus", membership, 2);
}

function countPrepared(bet: PreparedBet, draw: Draw): DrawMatchCounts {
  let bankerMain = 0;
  let legMain = 0;
  for (let i = 0; i < MAIN_COUNT; i++) {
    const membership = bet.membership[draw.main[i]];
    if (membership === 1) bankerMain++;
    else if (membership === 2) legMain++;
  }
  const bonusMembership = bet.membership[draw.bonus];
  const bankerBonus: 0 | 1 = bonusMembership === 1 ? 1 : 0;
  const legBonus: 0 | 1 = bonusMembership === 2 ? 1 : 0;
  const legOther = bet.legCount - legMain - legBonus;
  const tierHits = tierRecord((tier) => {
    const mainNeeded = MAIN_MATCHES[tier] - bankerMain;
    const bonusNeeded = BONUS_MATCHES[tier] - bankerBonus;
    const otherNeeded = MAIN_COUNT - bet.bankerCount - mainNeeded - bonusNeeded;
    return chooseSmall(legMain, mainNeeded) * chooseSmall(legBonus, bonusNeeded) * chooseSmall(legOther, otherNeeded);
  });
  return { bankerMain, bankerBonus, legMain, legBonus, legOther, tierHits };
}

/** Count winning entries by combinations of matching legs; never enumerates entries. */
export function countWinningEntries(bet: Bet, draw: Draw): DrawMatchCounts {
  const prepared = prepareBet(bet);
  validateDraw(draw);
  return countPrepared(prepared, draw);
}

function checkedRandom(random: RandomSource): number {
  const value = random();
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value >= 1) {
    throw new RangeError("random source must return a finite number in [0, 1)");
  }
  return value;
}

/** Partial Fisher–Yates; all ordered selections have equal probability if rng is uniform. */
function sampleNumbers(count: number, random: RandomSource): number[] {
  const pool = Array.from({ length: LOTTERY_SIZE }, (_, i) => i + 1);
  for (let i = 0; i < count; i++) {
    const j = i + Math.floor(checkedRandom(random) * (LOTTERY_SIZE - i));
    const temp = pool[i];
    pool[i] = pool[j];
    pool[j] = temp;
  }
  return pool.slice(0, count);
}

/** Uniformly sample a random set of 1 through 49 numbers, returned sorted. */
export function quickPick(count = MAIN_COUNT, random: RandomSource = Math.random): number[] {
  if (!Number.isInteger(count) || count < 1 || count > LOTTERY_SIZE) throw new RangeError("quick pick count must be from 1 through 49");
  if (typeof random !== "function") throw new TypeError("random must be a function");
  return sampleNumbers(count, random).sort((a, b) => a - b);
}

/** Uniform 6-number main set plus a distinct bonus. Main order is not significant. */
export function generateDraw(random: RandomSource = Math.random): Draw {
  if (typeof random !== "function") throw new TypeError("random must be a function");
  const numbers = sampleNumbers(MAIN_COUNT + 1, random);
  return { main: numbers.slice(0, MAIN_COUNT), bonus: numbers[MAIN_COUNT] };
}

function initSimulationState(bet: Bet, options: SimulationOptions) {
  if (!options || typeof options !== "object") throw new TypeError("options must be an object");
  const { draws, prizes } = options;
  if (!Number.isInteger(draws) || draws < 0 || draws > MAX_SIMULATION_DRAWS) {
    throw new RangeError(`draws must be an integer from 0 through ${MAX_SIMULATION_DRAWS}`);
  }
  const maxPoints = options.maxPoints === undefined ? 301 : options.maxPoints;
  if (!Number.isInteger(maxPoints) || maxPoints < 2 || maxPoints > MAX_SIMULATION_DRAWS + 1) {
    throw new RangeError(`maxPoints must be an integer from 2 through ${MAX_SIMULATION_DRAWS + 1}`);
  }
  const random = options.random === undefined ? Math.random : options.random;
  if (typeof random !== "function") throw new TypeError("random must be a function");
  const prepared = prepareBet(bet);
  const analysis = analyzePrepared(prepared, prizes);
  let largestPrize = 0;
  for (const tier of TIERS) largestPrize = Math.max(largestPrize, analysis.tiers[tier].prizePerEntry);
  if (!Number.isFinite(largestPrize * prepared.entryCount * draws)) throw new RangeError("possible cumulative payout exceeds numeric range");

  const actualTierHits = tierRecord(() => 0);
  const series: SimulationSeries = {
    draws: [], cumulativeNet: [], theoreticalCumulativeNet: [], runningMeanNet: [],
    actualTierHits: tierRecord(() => []), theoreticalTierHits: tierRecord(() => []),
    actualTierPayouts: tierRecord(() => []), theoreticalTierPayouts: tierRecord(() => []),
  };
  const sampleCount = Math.min(maxPoints, draws + 1);
  let sampleIndex = 0;
  const sampleAt = (index: number): number => sampleCount === 1 ? 0 : Math.round(index * draws / (sampleCount - 1));

  const record = (drawNumber: number): void => {
    const payouts = tierRecord((tier) => actualTierHits[tier] * analysis.tiers[tier].prizePerEntry);
    const payout = sumTierValues(payouts);
    const net = payout - drawNumber * analysis.costPerDraw;
    series.draws.push(drawNumber);
    series.cumulativeNet.push(net);
    series.theoreticalCumulativeNet.push(drawNumber * analysis.expectedNetPerDraw);
    series.runningMeanNet.push(drawNumber === 0 ? 0 : net / drawNumber);
    for (const tier of TIERS) {
      series.actualTierHits[tier].push(actualTierHits[tier]);
      series.theoreticalTierHits[tier].push(drawNumber * analysis.tiers[tier].expectedHits);
      series.actualTierPayouts[tier].push(payouts[tier]);
      series.theoreticalTierPayouts[tier].push(drawNumber * analysis.tiers[tier].expectedPayout);
    }
  };

  record(0);
  sampleIndex++;

  return {
    draws,
    prepared,
    analysis,
    random,
    actualTierHits,
    series,
    sampleCount,
    getSampleIndex: () => sampleIndex,
    incSampleIndex: () => { sampleIndex++; },
    sampleAt,
    record,
    finalize(): SimulationResult {
      const actualTierPayouts = tierRecord((tier) => actualTierHits[tier] * analysis.tiers[tier].prizePerEntry);
      const theoreticalTierHits = tierRecord((tier) => draws * analysis.tiers[tier].expectedHits);
      const theoreticalTierPayouts = tierRecord((tier) => draws * analysis.tiers[tier].expectedPayout);
      const totalCost = draws * analysis.costPerDraw;
      const totalPayout = sumTierValues(actualTierPayouts);
      const totalNet = totalPayout - totalCost;
      return {
        draws, analysis, totalCost, totalPayout, totalNet, meanNetPerDraw: draws === 0 ? 0 : totalNet / draws,
        theoreticalTotalPayout: draws * analysis.expectedPayoutPerDraw,
        theoreticalTotalNet: draws * analysis.expectedNetPerDraw,
        actualTierHits, theoreticalTierHits, actualTierPayouts, theoreticalTierPayouts, series,
      };
    },
  };
}

/**
 * Simulate independent draws synchronously (fast for small runs and unit tests).
 */
export function simulate(bet: Bet, options: SimulationOptions): SimulationResult {
  const state = initSimulationState(bet, options);
  for (let i = 1; i <= state.draws; i++) {
    const match = countPrepared(state.prepared, generateDraw(state.random));
    for (const tier of TIERS) state.actualTierHits[tier] += match.tierHits[tier];
    if (state.getSampleIndex() < state.sampleCount && i === state.sampleAt(state.getSampleIndex())) {
      state.record(i);
      state.incSampleIndex();
    }
  }
  return state.finalize();
}

/**
 * Non-blocking chunked async simulation yielding to the event loop between batches,
 * with live progress callbacks and AbortSignal cancellation. Returns null if aborted.
 */
export function simulateAsync(
  bet: Bet,
  options: SimulationOptions,
  callbacks: AsyncSimulationCallbacks = {},
): Promise<SimulationResult | null> {
  const state = initSimulationState(bet, options);
  const batchSize = Math.max(250, Math.min(10_000, callbacks.batchSize ?? 2_500));
  const { signal, onProgress } = callbacks;

  return new Promise((resolve, reject) => {
    let current = 1;

    const yieldNext = (fn: () => void) => {
      if (typeof requestAnimationFrame === "function") {
        requestAnimationFrame(() => setTimeout(fn, 0));
      } else {
        setTimeout(fn, 0);
      }
    };

    const step = () => {
      if (signal?.aborted) {
        resolve(null);
        return;
      }
      try {
        const end = Math.min(state.draws, current + batchSize - 1);
        for (let i = current; i <= end; i++) {
          const match = countPrepared(state.prepared, generateDraw(state.random));
          for (const tier of TIERS) state.actualTierHits[tier] += match.tierHits[tier];
          if (state.getSampleIndex() < state.sampleCount && i === state.sampleAt(state.getSampleIndex())) {
            state.record(i);
            state.incSampleIndex();
          }
        }
        current = end + 1;
        onProgress?.(end, state.draws);

        if (current <= state.draws) {
          yieldNext(step);
        } else {
          resolve(state.finalize());
        }
      } catch (err) {
        reject(err);
      }
    };

    if (state.draws === 0) {
      onProgress?.(0, 0);
      resolve(state.finalize());
    } else {
      yieldNext(step);
    }
  });
}

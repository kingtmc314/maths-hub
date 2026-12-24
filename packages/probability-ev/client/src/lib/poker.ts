/**
 * Pure standard-deck poker utilities; no dependencies or UI strings.
 *
 * Ranks are 2..14 (ace = 14); suits are the full English identifiers below.
 * Category IDs are language-neutral keys intended to be localized by the caller.
 * A royal flush is reported as its own category; the straightFlush category
 * therefore excludes royals. This partitions every hand into exactly one key.
 * Suits never break a tie. All probabilities are in [0, 1], not percentages.
 */

export const SUITS = ["clubs", "diamonds", "hearts", "spades"] as const;
export type Suit = (typeof SUITS)[number];
export type Rank = 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14;
export interface Card {
  readonly rank: Rank;
  readonly suit: Suit;
}

/** In ascending strength order. A royal flush is a distinguished straight flush. */
export const HAND_CATEGORIES = [
  "highCard",
  "onePair",
  "twoPair",
  "threeOfAKind",
  "straight",
  "flush",
  "fullHouse",
  "fourOfAKind",
  "straightFlush",
  "royalFlush",
] as const;
export type HandCategory = (typeof HAND_CATEGORIES)[number];

/**
 * Tie breakers, in descending significance, excluding suit:
 * highCard/flush: five ranks; onePair: pair + three kickers;
 * twoPair: high pair + low pair + kicker; threeOfAKind: trips + two kickers;
 * straight/straightFlush/royalFlush: high card (wheel = 5);
 * fullHouse: trips + pair; fourOfAKind: quads + kicker.
 */
export interface HandRank {
  readonly category: HandCategory;
  readonly tiebreak: readonly number[];
}

export interface EvaluatedHand extends HandRank {
  /** One optimal set of five, in tie-break order. Choices among equal-rank cards are arbitrary. */
  readonly bestFive: readonly Card[];
}

export interface Frequency {
  readonly count: number;
  readonly probability: number;
}
export type CategoryFrequencies = Readonly<Record<HandCategory, Frequency>>;
export interface SimulationOptions {
  readonly handSize: 5 | 7;
  readonly trials: number;
  /** Must return an independent uniform random number in [0, 1); defaults to Math.random. */
  readonly rng?: () => number;
}
export interface SimulationResult {
  readonly handSize: 5 | 7;
  readonly trials: number;
  readonly frequencies: CategoryFrequencies;
}

export interface HoldemEquityResult {
  readonly trials: number;
  readonly wins: number;
  readonly ties: number;
  readonly losses: number;
  readonly winRate: number;
  readonly tieRate: number;
  readonly lossRate: number;
  /** Equity = winRate + 0.5 * tieRate */
  readonly equity: number;
  readonly heroCategoryCounts: Readonly<Record<HandCategory, number>>;
}

export interface OutGroup {
  readonly category: HandCategory;
  readonly count: number;
  readonly cards: readonly Card[];
}

export interface HoldemOutsAnalysis {
  readonly currentCategory: HandCategory;
  readonly remainingDeckCount: number;
  readonly cardsToCome: 1 | 2;
  readonly totalOuts: number;
  readonly nextCardHitProb: number;
  readonly byRiverHitProb: number;
  readonly ruleOf42Estimate: number;
  readonly outsByCategory: readonly OutGroup[];
}

export interface PreFlopClassification {
  readonly code: string;
  readonly nameZh: string;
  readonly nameEn: string;
  readonly tipZh: string;
  readonly tipEn: string;
}

/** Number of equally likely unordered five-card hands, C(52, 5). */
export const FIVE_CARD_TOTAL = 2_598_960;
/** Exhaustive, mutually exclusive standard five-card category counts. */
export const EXACT_FIVE_CARD_COUNTS: Readonly<Record<HandCategory, number>> = Object.freeze({
  highCard: 1_302_540,
  onePair: 1_098_240,
  twoPair: 123_552,
  threeOfAKind: 54_912,
  straight: 10_200,
  flush: 5_108,
  fullHouse: 3_744,
  fourOfAKind: 624,
  straightFlush: 36,
  royalFlush: 4,
});
/** The exact probabilities are the corresponding integer count / FIVE_CARD_TOTAL. */
export const EXACT_FIVE_CARD_PROBABILITIES: Readonly<Record<HandCategory, number>> = Object.freeze(
  Object.fromEntries(
    HAND_CATEGORIES.map((category) => [category, EXACT_FIVE_CARD_COUNTS[category] / FIVE_CARD_TOTAL]),
  ) as Record<HandCategory, number>,
);

/** A fresh, unshuffled standard 52-card deck. */
export function createDeck(): Card[] {
  const deck: Card[] = [];
  for (const suit of SUITS) {
    for (let rank = 2; rank <= 14; rank++) deck.push({ rank: rank as Rank, suit });
  }
  return deck;
}

function suitIndex(suit: unknown): number {
  switch (suit) {
    case "clubs": return 0;
    case "diamonds": return 1;
    case "hearts": return 2;
    case "spades": return 3;
    default: return -1;
  }
}

function cardBitIndex(card: Card): number {
  const suit = suitIndex(card.suit);
  if (suit < 0) throw new TypeError("Each card must have a valid suit");
  if (!Number.isInteger(card.rank) || card.rank < 2 || card.rank > 14) {
    throw new TypeError("Each card must have an integer rank from 2 through 14");
  }
  return suit * 13 + card.rank - 2;
}

function validateDistinctCards(cards: readonly Card[]): void {
  let seenLow = 0;
  let seenHigh = 0;
  for (const card of cards) {
    if (card === null || typeof card !== "object") {
      throw new TypeError("Each card must be an object");
    }
    const index = cardBitIndex(card);
    const bit = 1 << (index & 31);
    if (index < 32) {
      if ((seenLow & bit) !== 0) throw new RangeError("A hand cannot contain duplicate cards");
      seenLow |= bit;
    } else {
      if ((seenHigh & bit) !== 0) throw new RangeError("A hand cannot contain duplicate cards");
      seenHigh |= bit;
    }
  }
}

function validateHand(cards: readonly Card[], size?: 5 | 7): void {
  if (!Array.isArray(cards) || (size === undefined ? cards.length !== 5 && cards.length !== 7 : cards.length !== size)) {
    throw new RangeError(size === undefined ? "A hand must contain exactly 5 or 7 cards" : `A hand must contain exactly ${size} cards`);
  }
  validateDistinctCards(cards);
}

interface InternalRank {
  readonly categoryIndex: number;
  readonly tiebreak: number[];
  /** Only used for flush and straight-flush card selection. */
  readonly flushSuit?: number;
}

/** Highest straight in a rank bitmask, with the ace optionally used as rank 1. */
function straightHigh(mask: number): number {
  if ((mask & (1 << 14)) !== 0) mask |= 1 << 1;
  for (let high = 14; high >= 5; high--) {
    const pattern = 0b11111 << (high - 4);
    if ((mask & pattern) === pattern) return high;
  }
  return 0;
}

/** Evaluates the first `size` cards (5, 6, or 7), which must already be valid and distinct. */
function rankUnchecked(cards: readonly Card[], size: 5 | 6 | 7): InternalRank {
  const counts = new Uint8Array(15);
  const suitCounts = new Uint8Array(4);
  const suitMasks = new Int32Array(4);
  let allMask = 0;
  for (let i = 0; i < size; i++) {
    const card = cards[i];
    const suit = suitIndex(card.suit);
    const bit = 1 << card.rank;
    counts[card.rank]++;
    suitCounts[suit]++;
    suitMasks[suit] |= bit;
    allMask |= bit;
  }

  // With at most seven cards there cannot be two distinct flush suits.
  let flushSuit = -1;
  for (let suit = 0; suit < 4; suit++) {
    if (suitCounts[suit] >= 5) { flushSuit = suit; break; }
  }
  if (flushSuit >= 0) {
    const high = straightHigh(suitMasks[flushSuit]);
    if (high) return { categoryIndex: high === 14 ? 9 : 8, tiebreak: [high], flushSuit };
  }

  let quads = 0;
  let trips = 0;
  let pair1 = 0;
  let pair2 = 0;
  for (let rank = 14; rank >= 2; rank--) {
    if (counts[rank] === 4) quads = rank;
    if (counts[rank] >= 3 && trips === 0) trips = rank;
    if (counts[rank] >= 2) {
      if (!pair1) pair1 = rank;
      else if (!pair2) pair2 = rank;
    }
  }

  if (quads) {
    for (let rank = 14; rank >= 2; rank--) {
      if (rank !== quads && counts[rank]) return { categoryIndex: 7, tiebreak: [quads, rank] };
    }
  }
  if (trips) {
    // Another three-of-a-kind can supply the pair in a seven-card full house.
    const housePair = pair1 === trips ? pair2 : pair1;
    if (housePair) return { categoryIndex: 6, tiebreak: [trips, housePair] };
  }
  if (flushSuit >= 0) {
    const tiebreak: number[] = [];
    for (let rank = 14; rank >= 2 && tiebreak.length < 5; rank--) {
      if ((suitMasks[flushSuit] & (1 << rank)) !== 0) tiebreak.push(rank);
    }
    return { categoryIndex: 5, tiebreak, flushSuit };
  }
  const straight = straightHigh(allMask);
  if (straight) return { categoryIndex: 4, tiebreak: [straight] };
  if (trips) {
    const tiebreak = [trips];
    for (let rank = 14; rank >= 2 && tiebreak.length < 3; rank--) {
      if (rank !== trips && counts[rank]) tiebreak.push(rank);
    }
    return { categoryIndex: 3, tiebreak };
  }
  if (pair2) {
    for (let rank = 14; rank >= 2; rank--) {
      if (rank !== pair1 && rank !== pair2 && counts[rank]) {
        return { categoryIndex: 2, tiebreak: [pair1, pair2, rank] };
      }
    }
  }
  if (pair1) {
    const tiebreak = [pair1];
    for (let rank = 14; rank >= 2 && tiebreak.length < 4; rank--) {
      if (rank !== pair1 && counts[rank]) tiebreak.push(rank);
    }
    return { categoryIndex: 1, tiebreak };
  }
  const tiebreak: number[] = [];
  for (let rank = 14; rank >= 2 && tiebreak.length < 5; rank--) {
    if (counts[rank]) tiebreak.push(rank);
  }
  return { categoryIndex: 0, tiebreak };
}

function compareInternalRanks(a: InternalRank, b: InternalRank): -1 | 0 | 1 {
  if (a.categoryIndex !== b.categoryIndex) return a.categoryIndex > b.categoryIndex ? 1 : -1;
  const len = Math.min(a.tiebreak.length, b.tiebreak.length);
  for (let i = 0; i < len; i++) {
    if (a.tiebreak[i] !== b.tiebreak[i]) return a.tiebreak[i] > b.tiebreak[i] ? 1 : -1;
  }
  return 0;
}

function straightRanks(high: number): number[] {
  return high === 5 ? [5, 4, 3, 2, 14] : [high, high - 1, high - 2, high - 3, high - 4];
}

/** Reconstruct one five-card representative of the computed strength. */
function selectBestFive(cards: readonly Card[], result: InternalRank): Card[] {
  const t = result.tiebreak;
  let ranks: number[];
  switch (result.categoryIndex) {
    case 9:
    case 8:
    case 4: ranks = straightRanks(t[0]); break;
    case 7: ranks = [t[0], t[0], t[0], t[0], t[1]]; break;
    case 6: ranks = [t[0], t[0], t[0], t[1], t[1]]; break;
    case 3: ranks = [t[0], t[0], t[0], t[1], t[2]]; break;
    case 2: ranks = [t[0], t[0], t[1], t[1], t[2]]; break;
    case 1: ranks = [t[0], t[0], t[1], t[2], t[3]]; break;
    default: ranks = t.slice();
  }
  let used = 0;
  const chosen: Card[] = [];
  for (const rank of ranks) {
    for (let i = 0; i < cards.length; i++) {
      if ((used & (1 << i)) === 0 && cards[i].rank === rank &&
          (result.flushSuit === undefined || suitIndex(cards[i].suit) === result.flushSuit)) {
        chosen.push(cards[i]);
        used |= 1 << i;
        break;
      }
    }
  }
  return chosen;
}

/** Evaluate exactly 5 or 7 distinct cards, selecting the best five from seven. */
export function evaluateHand(cards: readonly Card[]): EvaluatedHand {
  validateHand(cards);
  const result = rankUnchecked(cards, cards.length as 5 | 7);
  return {
    category: HAND_CATEGORIES[result.categoryIndex],
    tiebreak: result.tiebreak,
    bestFive: selectBestFive(cards, result),
  };
}

/** Evaluate two private cards plus exactly five community cards. */
export function evaluateHoldem(holeCards: readonly Card[], communityCards: readonly Card[]): EvaluatedHand {
  if (!Array.isArray(holeCards) || holeCards.length !== 2 || !Array.isArray(communityCards) || communityCards.length !== 5) {
    throw new RangeError("Hold'em requires exactly 2 hole cards and 5 community cards");
  }
  return evaluateHand([...holeCards, ...communityCards]);
}

/** Positive if a wins, negative if b wins, zero for a poker tie. */
export function compareRanks(a: HandRank, b: HandRank): -1 | 0 | 1 {
  const categoryA = HAND_CATEGORIES.indexOf(a.category);
  const categoryB = HAND_CATEGORIES.indexOf(b.category);
  if (categoryA < 0 || categoryB < 0) throw new TypeError("Unknown poker category");
  if (categoryA !== categoryB) return categoryA > categoryB ? 1 : -1;
  const length = Math.min(a.tiebreak.length, b.tiebreak.length);
  for (let i = 0; i < length; i++) {
    const av = a.tiebreak[i];
    const bv = b.tiebreak[i];
    if (av !== bv) return av > bv ? 1 : -1;
  }
  if (a.tiebreak.length !== b.tiebreak.length) return a.tiebreak.length > b.tiebreak.length ? 1 : -1;
  return 0;
}

/** Compare two independently evaluated 5- or 7-card hands. */
export function compareHands(a: readonly Card[], b: readonly Card[]): -1 | 0 | 1 {
  return compareRanks(evaluateHand(a), evaluateHand(b));
}

/**
 * Sample independent random hands without replacement within each hand.
 */
export function simulateHands(options: SimulationOptions): SimulationResult {
  if (!options || (options.handSize !== 5 && options.handSize !== 7)) {
    throw new RangeError("handSize must be 5 or 7");
  }
  if (!Number.isInteger(options.trials) || options.trials < 1 || options.trials > 100_000) {
    throw new RangeError("trials must be an integer from 1 through 100000");
  }
  const rng = options.rng === undefined ? Math.random : options.rng;
  if (typeof rng !== "function") throw new TypeError("rng must be a function");
  const deck = createDeck();
  const counts = new Uint32Array(HAND_CATEGORIES.length);
  for (let trial = 0; trial < options.trials; trial++) {
    for (let i = 0; i < options.handSize; i++) {
      const random = rng();
      if (typeof random !== "number" || !(random >= 0 && random < 1)) {
        throw new RangeError("rng must return a number in [0, 1)");
      }
      const j = i + Math.floor(random * (deck.length - i));
      const temp = deck[i];
      deck[i] = deck[j];
      deck[j] = temp;
    }
    counts[rankUnchecked(deck, options.handSize).categoryIndex]++;
  }
  const frequencies = {} as Record<HandCategory, Frequency>;
  for (let i = 0; i < HAND_CATEGORIES.length; i++) {
    frequencies[HAND_CATEGORIES[i]] = { count: counts[i], probability: counts[i] / options.trials };
  }
  return { handSize: options.handSize, trials: options.trials, frequencies };
}

/**
 * Run a Monte Carlo batch of Texas Hold'em hands for Hero (2 hole cards + 0, 3, or 4 known board cards)
 * vs one random opponent hand. Designed for fast chunked UI execution.
 */
export function evaluateHoldemEquityBatch(
  holeCards: readonly [Card, Card],
  communityCards: readonly Card[],
  trials: number,
  rng: () => number = Math.random,
): HoldemEquityResult {
  if (holeCards.length !== 2) throw new RangeError("Hero must have exactly 2 hole cards");
  if (communityCards.length !== 0 && communityCards.length !== 3 && communityCards.length !== 4 && communityCards.length !== 5) {
    throw new RangeError("Community cards must have 0 (Pre-Flop), 3 (Flop), 4 (Turn), or 5 (River) cards");
  }
  if (!Number.isInteger(trials) || trials < 1 || trials > 100_000) {
    throw new RangeError("trials must be an integer from 1 through 100000");
  }
  const known = [...holeCards, ...communityCards];
  validateDistinctCards(known);

  const usedIdx = new Set(known.map(cardBitIndex));
  const remaining = createDeck().filter((c) => !usedIdx.has(cardBitIndex(c)));
  const boardNeeded = 5 - communityCards.length;
  const drawCount = 2 + boardNeeded;

  const heroSeven: Card[] = new Array(7);
  const oppSeven: Card[] = new Array(7);
  heroSeven[0] = holeCards[0];
  heroSeven[1] = holeCards[1];
  for (let i = 0; i < communityCards.length; i++) {
    heroSeven[2 + i] = communityCards[i];
    oppSeven[2 + i] = communityCards[i];
  }

  let wins = 0;
  let ties = 0;
  let losses = 0;
  const catCounts = new Uint32Array(HAND_CATEGORIES.length);

  for (let t = 0; t < trials; t++) {
    for (let i = 0; i < drawCount; i++) {
      const r = rng();
      const j = i + Math.floor(r * (remaining.length - i));
      const tmp = remaining[i];
      remaining[i] = remaining[j];
      remaining[j] = tmp;
    }
    oppSeven[0] = remaining[0];
    oppSeven[1] = remaining[1];
    for (let b = 0; b < boardNeeded; b++) {
      const bc = remaining[2 + b];
      heroSeven[2 + communityCards.length + b] = bc;
      oppSeven[2 + communityCards.length + b] = bc;
    }

    const heroRank = rankUnchecked(heroSeven, 7);
    const oppRank = rankUnchecked(oppSeven, 7);
    catCounts[heroRank.categoryIndex]++;
    const cmp = compareInternalRanks(heroRank, oppRank);
    if (cmp > 0) wins++;
    else if (cmp < 0) losses++;
    else ties++;
  }

  const heroCategoryCounts = {} as Record<HandCategory, number>;
  for (let i = 0; i < HAND_CATEGORIES.length; i++) {
    heroCategoryCounts[HAND_CATEGORIES[i]] = catCounts[i];
  }

  return {
    trials,
    wins,
    ties,
    losses,
    winRate: wins / trials,
    tieRate: ties / trials,
    lossRate: losses / trials,
    equity: (wins + 0.5 * ties) / trials,
    heroCategoryCounts,
  };
}

/**
 * Exact Flop (3 board cards) or Turn (4 board cards) improving outs calculator.
 * Identifies every unseen card that strictly improves Hero's hand category,
 * and compares exact hit probability with the classic poker Rule of 4 and 2.
 */
export function analyzeHoldemOuts(
  holeCards: readonly [Card, Card],
  communityCards: readonly Card[],
): HoldemOutsAnalysis {
  if (holeCards.length !== 2 || (communityCards.length !== 3 && communityCards.length !== 4)) {
    throw new RangeError("Outs analysis requires 2 hole cards and 3 (Flop) or 4 (Turn) community cards");
  }
  const known = [...holeCards, ...communityCards];
  validateDistinctCards(known);

  const currentRank = rankUnchecked(known, known.length as 5 | 6);
  const usedIdx = new Set(known.map(cardBitIndex));
  const remaining = createDeck().filter((c) => !usedIdx.has(cardBitIndex(c)));
  const grouped = new Map<HandCategory, Card[]>();
  const testCards = [...known, remaining[0]];
  let totalOuts = 0;

  for (const card of remaining) {
    testCards[known.length] = card;
    const nextRank = rankUnchecked(testCards, (known.length + 1) as 6 | 7);
    if (nextRank.categoryIndex > currentRank.categoryIndex) {
      totalOuts++;
      const cat = HAND_CATEGORIES[nextRank.categoryIndex];
      const list = grouped.get(cat) ?? [];
      list.push(card);
      grouped.set(cat, list);
    }
  }

  const cardsToCome: 1 | 2 = communityCards.length === 3 ? 2 : 1;
  const rem = remaining.length;
  const nextCardHitProb = totalOuts / rem;
  const byRiverHitProb =
    cardsToCome === 1
      ? nextCardHitProb
      : 1 - ((rem - totalOuts) / rem) * ((rem - 1 - totalOuts) / (rem - 1));
  const ruleOf42Estimate = Math.min(1, totalOuts * (cardsToCome === 2 ? 0.04 : 0.02));

  const outsByCategory: OutGroup[] = [...HAND_CATEGORIES]
    .reverse()
    .filter((cat) => grouped.has(cat))
    .map((cat) => {
      const cards = grouped.get(cat)!;
      return { category: cat, count: cards.length, cards };
    });

  return {
    currentCategory: HAND_CATEGORIES[currentRank.categoryIndex],
    remainingDeckCount: rem,
    cardsToCome,
    totalOuts,
    nextCardHitProb,
    byRiverHitProb,
    ruleOf42Estimate,
    outsByCategory,
  };
}

/** Pre-flop starting-hand classification & intuitive probability hint. */
export function classifyPreFlopHand(holeCards: readonly [Card, Card]): PreFlopClassification {
  const [a, b] = holeCards[0].rank >= holeCards[1].rank ? holeCards : [holeCards[1], holeCards[0]];
  const rankChar = (r: Rank) => ({ 14: "A", 13: "K", 12: "Q", 11: "J", 10: "T" } as Record<number, string>)[r] ?? String(r);
  const suited = a.suit === b.suit;
  const gap = a.rank - b.rank;
  const code = a.rank === b.rank ? `${rankChar(a.rank)}${rankChar(b.rank)}` : `${rankChar(a.rank)}${rankChar(b.rank)}${suited ? "s" : "o"}`;

  if (a.rank === b.rank) {
    return a.rank >= 11
      ? {
          code,
          nameZh: "頂級口袋對子 (Premium Pair)",
          nameEn: "Premium Pocket Pair",
          tipZh: "起手已成高對，單挑隨機手牌勝率極高（AA 約 85%）；翻牌成三條（Set）約 11.8%。",
          tipEn: "Starts as a high made pair with huge heads-up equity (AA ~85%); flopping a set occurs ~11.8%.",
        }
      : {
          code,
          nameZh: "中小口袋對子 (Pocket Pair)",
          nameEn: "Pocket Pair",
          tipZh: "面對兩張高牌約為五五波（Coin Flip）；翻牌擊中暗三條概率約 11.8%（約 7.5 比 1）。",
          tipEn: "Roughly a coin flip vs two overcards; flopping a set happens ~11.8% (~7.5:1 against).",
        };
  }
  if (suited && gap === 1) {
    return {
      code,
      nameZh: "同花連牌 (Suited Connectors)",
      nameEn: "Suited Connectors",
      tipZh: "兼具同花與順子潛力：同花加成約 +2.5% 至 +3% 勝率，翻牌有不錯的聽牌機會。",
      tipEn: "Combines flush & straight potential: suitedness adds ~2.5–3% equity with strong flop draw outs.",
    };
  }
  if (a.rank === 14 && suited) {
    return {
      code,
      nameZh: "同花 A 高牌 (Suited Ace)",
      nameEn: "Suited Ace",
      tipZh: "擁有最大同花堅果（Nut Flush）潛力與最強單牌 A，翻牌前單挑隨機手牌優勢明顯。",
      tipEn: "Holds nut-flush potential and top high-card strength against a random opponent hand.",
    };
  }
  if (a.rank >= 10 && b.rank >= 10) {
    return {
      code,
      nameZh: "百老匯高牌 (Broadway Cards)",
      nameEn: "Broadway High Cards",
      tipZh: "兩張 10 以上高牌，擊中頂對（Top Pair）及大順子的概率均高於平均。",
      tipEn: "Two cards Ten or higher: strong top-pair equity and high straight connectivity.",
    };
  }
  if (suited) {
    return {
      code,
      nameZh: "同花底牌 (Suited Hand)",
      nameEn: "Suited Hand",
      tipZh: "同花底牌在七張牌內組成同花的概率約 6.4%，比非同花底牌高約 2%–3% 整體勝率。",
      tipEn: "Suited hole cards make a flush ~6.4% by the river, adding ~2–3% overall equity over offsuit.",
    };
  }
  return {
    code,
    nameZh: "非同花底牌 (Offsuit Hand)",
    nameEn: "Offsuit Hand",
    tipZh: "缺乏同花潛力，主要依靠翻牌擊中對子、兩對或順子取勝。",
    tipEn: "Without flush synergy, equity relies primarily on pairing the board or hitting a straight.",
  };
}

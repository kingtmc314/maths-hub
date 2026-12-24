import { analyzeBet, countWinningEntries, generateDraw, TIERS, type Bet, type Draw, type PrizeTable, type TierRecord } from './lottery';

export type DrawRecord = {
  id: number;
  draw: Draw;
  bet: Bet | null;
  hits: TierRecord<number> | null;
  cost: number | null;
  payout: number | null;
  net: number | null;
};

const cloneBet = (bet: Bet): Bet => bet.kind === 'banker'
  ? { kind: 'banker', bankers: [...bet.bankers], legs: [...bet.legs], stake: bet.stake }
  : { kind: bet.kind, numbers: [...bet.numbers], stake: bet.stake };

/** Evaluate a single draw against an immutable snapshot, without enumerating multi-entry bets. */
export function createDrawRecord(bet: Bet | null, prizes: PrizeTable, sourceDraw: Draw = generateDraw()): DrawRecord {
  const draw = { main: [...sourceDraw.main], bonus: sourceDraw.bonus };
  const snapshot = bet ? cloneBet(bet) : null;
  if (!snapshot) return { id: Date.now(), draw, bet: null, hits: null, cost: null, payout: null, net: null };
  const hits = countWinningEntries(snapshot, draw).tierHits;
  const cost = analyzeBet(snapshot, prizes).costPerDraw;
  const payout = TIERS.reduce((total, tier) => total + hits[tier] * prizes[tier] * snapshot.stake / 10, 0);
  return { id: Date.now(), draw, bet: snapshot, hits, cost, payout, net: payout - cost };
}

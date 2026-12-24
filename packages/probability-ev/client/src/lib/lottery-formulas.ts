import { analyzeBet, combinations, entryCount, singleEntryProbabilities, type Bet, type PrizeTier } from './lottery';
import type { Lang } from './distributions';

export const formatLatexInteger = (value: number) => String(value).replace(/\B(?=(\d{3})+(?!\d))/g, '{,}');

/** HKDSE standard combination and permutation notation: {}^nC_r and {}^nP_r */
export const CHOOSE_DEFINITION = String.raw`{}^{n}C_{r}=\binom{n}{r}=\frac{n!}{r!(n-r)!}`;
export const PERMUTATION_DEFINITION = String.raw`{}^{n}P_{r}=\frac{n!}{(n-r)!}`;
export const LOTTERY_JACKPOT_PERMUTATION = String.raw`P_{1}=\frac{6!}{{}^{49}P_{6}}=\frac{1}{{}^{49}C_{6}}=\frac{1}{13{,}983{,}816}`;
export const LOTTERY_EXPECTED_HITS = String.raw`E(X_i)=N\,P_i`;

export function equallyLikelyDefinition(lang: Lang = 'en'): string {
  return lang === 'zh'
    ? String.raw`P(A)=\frac{\text{有利結果數目}}{\text{等可能結果總數}}`
    : String.raw`P(A)=\frac{\text{number of favourable outcomes}}{\text{number of equally likely outcomes}}`;
}

export const EQUALLY_LIKELY_DEFINITION = equallyLikelyDefinition('en');

/** Exact unordered 6-number entry probability using HKDSE {}^nC_r notation. */
export function lotteryTierLatex(tier: PrizeTier): string {
  const p = singleEntryProbabilities()[tier];
  const extra = p.bonusMatch ? 1 : 0;
  const other = 6 - p.mainMatches - extra;
  return String.raw`P_{${tier}}=\frac{{}^{6}C_{${p.mainMatches}}\cdot {}^{1}C_{${extra}}\cdot {}^{42}C_{${other}}}{{}^{49}C_{6}}=\frac{${formatLatexInteger(p.favorableCombinations)}}{${formatLatexInteger(p.totalCombinations)}}`;
}

export function entryCountLatex(bet: Bet | null, lang: Lang = 'en'): string {
  if (!bet) {
    return lang === 'zh'
      ? String.raw`N_{\text{複式}}={}^{k}C_{6},\qquad N_{\text{膽拖}}={}^{l}C_{6-b}`
      : String.raw`N_{\text{multiple}}={}^{k}C_{6},\qquad N_{\text{banker}}={}^{l}C_{6-b}`;
  }
  if (bet.kind === 'single') return String.raw`N=1`;
  if (bet.kind === 'multiple') {
    return String.raw`N={}^{${bet.numbers.length}}C_{6}=${formatLatexInteger(combinations(bet.numbers.length, 6))}`;
  }
  return String.raw`N={}^{${bet.legs.length}}C_{6-${bet.bankers.length}}={}^{${bet.legs.length}}C_{${6 - bet.bankers.length}}=${formatLatexInteger(combinations(bet.legs.length, 6 - bet.bankers.length))}`;
}

export function expectedHitsLatex(bet: Bet | null, tier: PrizeTier): string {
  if (!bet) return LOTTERY_EXPECTED_HITS;
  const p = singleEntryProbabilities()[tier];
  return String.raw`E(X_{${tier}})=N\,P_{${tier}}=${formatLatexInteger(entryCount(bet))}\times\frac{${formatLatexInteger(p.favorableCombinations)}}{${formatLatexInteger(p.totalCombinations)}}`;
}

/**
 * Contrasts exact P(win >= 1 prize) with expected hits E(X) and independent-ticket bound 1 - (1 - p)^N.
 */
export function multiBetDistinctionLatex(bet: Bet | null, lang: Lang = 'en'): string {
  const winLabel = lang === 'zh' ? String.raw`\text{至少中一獎}` : String.raw`\text{at least one prize}`;
  const expLabel = lang === 'zh' ? String.raw`\text{總預期中獎注數}` : String.raw`\text{expected winning entries}`;
  if (!bet) {
    return String.raw`0 \le P(${winLabel}) \le 1,\qquad E(\text{${lang === 'zh' ? '命中注數' : 'hits'}}) = N\,p_{\text{${lang === 'zh' ? '單注' : 'single'}}}`;
  }
  const dummyPrizes = { 1: 8_000_000, 2: 800_000, 3: 60_000, 4: 9_600, 5: 640, 6: 320, 7: 40 } as const;
  const analysis = analyzeBet(bet, dummyPrizes);
  const pExact = (analysis.anyPrizeProbability * 100).toFixed(4);
  const eHits = analysis.totalExpectedHits < 0.01
    ? analysis.totalExpectedHits.toExponential(3)
    : analysis.totalExpectedHits.toFixed(4);
  return String.raw`P(${winLabel}) \approx \textcolor{#157a5f}{${pExact}\%} \le 1,\qquad ${expLabel} = N\,p = \textcolor{#d97706}{${eHits}}`;
}

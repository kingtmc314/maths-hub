import type { HandCategory } from "./poker";
import type { Lang } from "./distributions";

const CATEGORY_TEX_LABELS: Record<Lang, Record<HandCategory, string>> = {
  en: {
    highCard: "high card",
    onePair: "one pair",
    twoPair: "two pair",
    threeOfAKind: "three of a kind",
    straight: "straight",
    flush: "flush",
    fullHouse: "full house",
    fourOfAKind: "four of a kind",
    straightFlush: "straight flush",
    royalFlush: "royal flush",
  },
  zh: {
    highCard: "高牌",
    onePair: "一對",
    twoPair: "兩對",
    threeOfAKind: "三條",
    straight: "順子",
    flush: "同花",
    fullHouse: "葫蘆",
    fourOfAKind: "四條",
    straightFlush: "同花順",
    royalFlush: "皇家同花順",
  },
};

const NUMERATORS: Record<HandCategory, { expr: string; count: string }> = {
  highCard: { expr: String.raw`\left({}^{13}C_{5}-10\right)\left(4^5-4\right)`, count: "1{,}302{,}540" },
  onePair: { expr: String.raw`{}^{13}C_{1}\cdot {}^{4}C_{2}\cdot {}^{12}C_{3}\cdot \left({}^{4}C_{1}\right)^3`, count: "1{,}098{,}240" },
  twoPair: { expr: String.raw`{}^{13}C_{2}\cdot \left({}^{4}C_{2}\right)^2\cdot {}^{11}C_{1}\cdot {}^{4}C_{1}`, count: "123{,}552" },
  threeOfAKind: { expr: String.raw`{}^{13}C_{1}\cdot {}^{4}C_{3}\cdot {}^{12}C_{2}\cdot \left({}^{4}C_{1}\right)^2`, count: "54{,}912" },
  straight: { expr: String.raw`10\left(4^5-4\right)`, count: "10{,}200" },
  flush: { expr: String.raw`{}^{4}C_{1}\left({}^{13}C_{5}-10\right)`, count: "5{,}108" },
  fullHouse: { expr: String.raw`{}^{13}C_{1}\cdot {}^{4}C_{3}\cdot {}^{12}C_{1}\cdot {}^{4}C_{2}`, count: "3{,}744" },
  fourOfAKind: { expr: String.raw`{}^{13}C_{1}\cdot {}^{4}C_{4}\cdot {}^{12}C_{1}\cdot {}^{4}C_{1}`, count: "624" },
  straightFlush: { expr: String.raw`9\cdot {}^{4}C_{1}`, count: "36" },
  royalFlush: { expr: String.raw`{}^{4}C_{1}`, count: "4" },
};

/**
 * HKDSE standard {}^nC_r notation for all ten mutually exclusive 5-card poker hand categories,
 * with localized \text{...} labels matching zh / en.
 */
export function pokerFormula(category: HandCategory, lang: Lang = "en"): string {
  const label = CATEGORY_TEX_LABELS[lang][category];
  const { expr, count } = NUMERATORS[category];
  return String.raw`P(\text{${label}})=\frac{${expr}}{{}^{52}C_{5}}=\frac{${count}}{2{,}598{,}960}`;
}

export const POKER_TOTAL_FORMULA = String.raw`{}^{52}C_{5}=\frac{{}^{52}P_{5}}{5!}=2{,}598{,}960`;

/** English map retained for convenience and tests. */
export const POKER_FORMULAS: Record<HandCategory, string> = {
  highCard: pokerFormula("highCard", "en"),
  onePair: pokerFormula("onePair", "en"),
  twoPair: pokerFormula("twoPair", "en"),
  threeOfAKind: pokerFormula("threeOfAKind", "en"),
  straight: pokerFormula("straight", "en"),
  flush: pokerFormula("flush", "en"),
  fullHouse: pokerFormula("fullHouse", "en"),
  fourOfAKind: pokerFormula("fourOfAKind", "en"),
  straightFlush: pokerFormula("straightFlush", "en"),
  royalFlush: pokerFormula("royalFlush", "en"),
};

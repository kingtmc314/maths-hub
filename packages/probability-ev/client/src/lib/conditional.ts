/**
 * Pure mathematical engine for HKDSE Conditional Probability Tree,
 * Law of Total Probability (全概率公式), and Bayes' Theorem (貝葉斯定理).
 *
 * Supports 2 to 4 exhaustive, mutually exclusive partitions A_1, ..., A_k
 * with second-stage event B and HKDSE complement notation B'.
 */

import { formatCleanDecimal, formatLatexNum, parseProbabilityInput, probabilityToLatex, type Lang } from "./distributions";

export interface PartitionInput {
  readonly id: string;
  readonly labelZh: string;
  readonly labelEn: string;
  /** Prior P(A_i) as fraction, decimal, or percentage string */
  readonly priorRaw: string;
  /** Conditional P(B | A_i) as fraction, decimal, or percentage string */
  readonly condBRaw: string;
}

export interface EvaluatedPartition {
  readonly index: number;
  readonly id: string;
  readonly labelZh: string;
  readonly labelEn: string;
  readonly priorRaw: string;
  readonly condBRaw: string;
  readonly prior: number | null;
  readonly condB: number | null;
  readonly condNotB: number | null;
  readonly jointB: number | null;
  readonly jointNotB: number | null;
  readonly posteriorGivenB: number | null;
  readonly posteriorGivenNotB: number | null;
}

export interface BayesAnalysis {
  readonly partitions: readonly EvaluatedPartition[];
  readonly allInputsValid: boolean;
  readonly priorSum: number;
  readonly priorsValid: boolean;
  readonly valid: boolean;
  readonly pB: number | null;
  readonly pNotB: number | null;
}

export function analyzeBayes(inputs: readonly PartitionInput[]): BayesAnalysis {
  const base = inputs.map((item, idx) => {
    const prior = parseProbabilityInput(item.priorRaw);
    const condB = parseProbabilityInput(item.condBRaw);
    const condNotB = condB === null ? null : Math.max(0, Math.min(1, 1 - condB));
    const jointB = prior !== null && condB !== null ? prior * condB : null;
    const jointNotB = prior !== null && condNotB !== null ? prior * condNotB : null;
    return {
      index: idx + 1,
      id: item.id,
      labelZh: item.labelZh,
      labelEn: item.labelEn,
      priorRaw: item.priorRaw,
      condBRaw: item.condBRaw,
      prior,
      condB,
      condNotB,
      jointB,
      jointNotB,
    };
  });

  const allInputsValid =
    inputs.length >= 2 &&
    inputs.length <= 4 &&
    base.every((p) => p.prior !== null && p.condB !== null);

  const priorSum = base.reduce((acc, p) => acc + (p.prior ?? 0), 0);
  const priorsValid =
    inputs.length >= 2 &&
    base.every((p) => p.prior !== null) &&
    Math.abs(priorSum - 1) <= 1e-6;

  const valid = allInputsValid && priorsValid;
  const pB = valid ? base.reduce((acc, p) => acc + (p.jointB ?? 0), 0) : null;
  const pNotB = valid ? base.reduce((acc, p) => acc + (p.jointNotB ?? 0), 0) : null;

  const partitions: EvaluatedPartition[] = base.map((item) => ({
    ...item,
    posteriorGivenB:
      valid && pB !== null && pB > 0 && item.jointB !== null ? item.jointB / pB : null,
    posteriorGivenNotB:
      valid && pNotB !== null && pNotB > 0 && item.jointNotB !== null
        ? item.jointNotB / pNotB
        : null,
  }));

  return {
    partitions,
    allInputsValid,
    priorSum,
    priorsValid,
    valid,
    pB,
    pNotB,
  };
}

/** Auto-normalize priors so ΣP(A_i) = 1. */
export function normalizePriors(inputs: readonly PartitionInput[]): PartitionInput[] {
  const vals = inputs.map((p) => parseProbabilityInput(p.priorRaw) ?? 0);
  const total = vals.reduce((a, b) => a + b, 0);
  if (total <= 0) {
    const n = inputs.length;
    return inputs.map((p) => ({ ...p, priorRaw: `1/${n}` }));
  }
  const scaled = vals.map((v) => Math.round((v / total) * 1e6));
  const diff = 1_000_000 - scaled.reduce((a, b) => a + b, 0);
  let maxIdx = 0;
  for (let i = 1; i < scaled.length; i++) {
    if (scaled[i] > scaled[maxIdx]) maxIdx = i;
  }
  scaled[maxIdx] += diff;
  return inputs.map((p, i) => ({
    ...p,
    priorRaw: formatCleanDecimal(scaled[i] / 1e6, 6),
  }));
}

/** Auto-fill the last partition's prior as 1 - Σ_{i < k} P(A_i). */
export function balanceLastPrior(inputs: readonly PartitionInput[]): PartitionInput[] {
  if (inputs.length < 2) return [...inputs];
  const prefixSum = inputs
    .slice(0, -1)
    .reduce((acc, p) => acc + (parseProbabilityInput(p.priorRaw) ?? 0), 0);
  const rem = Math.max(0, Math.min(1, 1 - prefixSum));
  return inputs.map((p, i) =>
    i === inputs.length - 1 ? { ...p, priorRaw: formatCleanDecimal(rem, 6) } : p,
  );
}

export interface BayesPreset {
  readonly id: string;
  readonly nameZh: string;
  readonly nameEn: string;
  readonly descZh: string;
  readonly descEn: string;
  readonly eventBZh: string;
  readonly eventBEn: string;
  readonly eventNotBZh: string;
  readonly eventNotBEn: string;
  readonly defaultTargetIndex: number;
  readonly partitions: readonly PartitionInput[];
}

export const BAYES_PRESETS: readonly BayesPreset[] = [
  {
    id: "medical-test",
    nameZh: "醫學檢測假陽性",
    nameEn: "Medical Test False Positive",
    descZh: "罕見病患病率 1/50，檢測靈敏度 95%、假陽性率 5%。若呈陽性，真正患病概率僅約 27.9%！",
    descEn: "Prevalence 1/50, sensitivity 95%, false positive 5%. Given a positive test, true disease odds are only ~27.9%!",
    eventBZh: "檢測呈陽性",
    eventBEn: "Test Positive",
    eventNotBZh: "檢測呈陰性",
    eventNotBEn: "Test Negative",
    defaultTargetIndex: 0,
    partitions: [
      { id: "a1", labelZh: "患病", labelEn: "Disease", priorRaw: "1/50", condBRaw: "95%" },
      { id: "a2", labelZh: "健康", labelEn: "Healthy", priorRaw: "49/50", condBRaw: "5%" },
    ],
  },
  {
    id: "three-factories",
    nameZh: "三間工廠次品率",
    nameEn: "3-Factory Defective Rate",
    descZh: "HKDSE 經典題：三間工廠產量佔 50%、30%、20%，次品率分別為 2%、3%、5%。",
    descEn: "Classic HKDSE problem: 3 factories produce 50%, 30%, 20% with defective rates 2%, 3%, 5%.",
    eventBZh: "抽中次品",
    eventBEn: "Defective",
    eventNotBZh: "合格產品",
    eventNotBEn: "Non-defective",
    defaultTargetIndex: 2,
    partitions: [
      { id: "f1", labelZh: "甲廠", labelEn: "Factory 1", priorRaw: "50%", condBRaw: "2%" },
      { id: "f2", labelZh: "乙廠", labelEn: "Factory 2", priorRaw: "30%", condBRaw: "3%" },
      { id: "f3", labelZh: "丙廠", labelEn: "Factory 3", priorRaw: "20%", condBRaw: "5%" },
    ],
  },
  {
    id: "rain-traffic",
    nameZh: "下雨與交通延誤",
    nameEn: "Rain & Traffic Delay",
    descZh: "下雨概率 0.3，雨天延誤概率 0.6；晴天延誤概率 0.15。求延誤時下雨的概率。",
    descEn: "P(Rain) = 0.3, P(Delay | Rain) = 0.6, P(Delay | Clear) = 0.15. Find P(Rain | Delay).",
    eventBZh: "交通延誤",
    eventBEn: "Traffic Delay",
    eventNotBZh: "準時到達",
    eventNotBEn: "On Time",
    defaultTargetIndex: 0,
    partitions: [
      { id: "r1", labelZh: "下雨", labelEn: "Rain", priorRaw: "0.3", condBRaw: "0.6" },
      { id: "r2", labelZh: "晴天", labelEn: "Clear", priorRaw: "0.7", condBRaw: "0.15" },
    ],
  },
  {
    id: "urn-drawing",
    nameZh: "三箱抽球問題",
    nameEn: "Urn Drawing (3 Urns)",
    descZh: "隨機選三個箱之一（各 1/3），抽中紅球概率分別為 3/5、2/5、1/4。",
    descEn: "Pick one of 3 urns equally (1/3 each) with red ball odds 3/5, 2/5, 1/4.",
    eventBZh: "抽中紅球",
    eventBEn: "Red Ball",
    eventNotBZh: "抽中白球",
    eventNotBEn: "White Ball",
    defaultTargetIndex: 0,
    partitions: [
      { id: "u1", labelZh: "一號箱", labelEn: "Urn 1", priorRaw: "1/3", condBRaw: "3/5" },
      { id: "u2", labelZh: "二號箱", labelEn: "Urn 2", priorRaw: "1/3", condBRaw: "2/5" },
      { id: "u3", labelZh: "三號箱", labelEn: "Urn 3", priorRaw: "1/3", condBRaw: "1/4" },
    ],
  },
];

/**
 * KaTeX formula for Law of Total Probability using HKDSE B / B' notation.
 */
export function totalProbabilityLatex(
  analysis: BayesAnalysis,
  conditionedEvent: "B" | "B'",
): string {
  const sym = conditionedEvent === "B" ? "B" : "B'";
  const k = analysis.partitions.length;
  const symbolicTerms = Array.from({ length: k }, (_, i) => `P(A_{${i + 1}})P(${sym}\\mid A_{${i + 1}})`);

  if (!analysis.valid) {
    return String.raw`P(${sym}) = ${symbolicTerms.join(" + ")}`;
  }

  const numTerms = analysis.partitions.map((p) => {
    const pA = probabilityToLatex(p.priorRaw, p.prior!);
    const pCond =
      conditionedEvent === "B"
        ? probabilityToLatex(p.condBRaw, p.condB!)
        : formatLatexNum(p.condNotB!, 4);
    return `(${pA})(${pCond})`;
  });
  const total = conditionedEvent === "B" ? analysis.pB! : analysis.pNotB!;
  return String.raw`P(${sym}) = ${symbolicTerms.join(" + ")} = ${numTerms.join(" + ")} = \textcolor{#2563eb}{${formatLatexNum(total, 6)}}`;
}

/**
 * KaTeX formula for Bayes' Theorem P(A_j | B) or P(A_j | B') using HKDSE notation.
 */
export function bayesTheoremLatex(
  analysis: BayesAnalysis,
  targetIdx: number,
  conditionedEvent: "B" | "B'",
  lang: Lang,
): string {
  const sym = conditionedEvent === "B" ? "B" : "B'";
  const j = Math.max(0, Math.min(analysis.partitions.length - 1, targetIdx));
  const target = analysis.partitions[j];
  const idxNum = j + 1;

  const baseFormula = String.raw`P(A_{${idxNum}} \mid ${sym}) = \frac{P(A_{${idxNum}} \cap ${sym})}{P(${sym})} = \frac{P(A_{${idxNum}})P(${sym}\mid A_{${idxNum}})}{P(${sym})}`;

  if (!analysis.valid || !target) return baseFormula;

  const denom = conditionedEvent === "B" ? analysis.pB! : analysis.pNotB!;
  const numer = conditionedEvent === "B" ? target.jointB! : target.jointNotB!;

  if (denom <= 0) {
    const undefText = lang === "zh" ? String.raw`\text{未定義（}P(${sym})=0\text{）}` : String.raw`\text{undefined (}P(${sym})=0\text{)}`;
    return `${baseFormula} = ${undefText}`;
  }

  const post = numer / denom;
  return String.raw`${baseFormula} = \frac{\textcolor{#157a5f}{${formatLatexNum(numer, 6)}}}{\textcolor{#2563eb}{${formatLatexNum(denom, 6)}}} \approx \textcolor{#157a5f}{${formatLatexNum(post, 6)}}`;
}

/**
 * Pure mathematical engine for HKDSE Discrete Random Variables
 * (Expected Value E(X), Variance Var(X), Standard Deviation σ, LLN sampling)
 * and Binomial Distribution X ~ B(n, p).
 *
 * Zero UI or Node dependencies. All probabilities are in [0, 1].
 */

export type Lang = "zh" | "en";

/**
 * Parse a probability input supporting:
 * - decimals: "0.25", ".5", "1", "0"
 * - percentages: "25%", "12.5 %", "0.5%"
 * - fractions: "1/4", "2 / 3", "1/50"
 * Returns a finite number in [0, 1], or null if invalid.
 */
export function parseProbabilityInput(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // Percentage form
  if (trimmed.endsWith("%")) {
    const inner = trimmed.slice(0, -1).trim();
    if (!inner || inner.includes("%")) return null;
    const num = Number(inner);
    if (!Number.isFinite(num) || num < 0 || num > 100) return null;
    return num / 100;
  }

  // Fraction form: a/b
  if (trimmed.includes("/")) {
    const parts = trimmed.split("/");
    if (parts.length !== 2) return null;
    const numStr = parts[0].trim();
    const denStr = parts[1].trim();
    if (!numStr || !denStr) return null;
    const num = Number(numStr);
    const den = Number(denStr);
    if (!Number.isFinite(num) || !Number.isFinite(den) || den <= 0 || num < 0) return null;
    const val = num / den;
    if (!Number.isFinite(val) || val < 0 || val > 1 + 1e-12) return null;
    return Math.min(1, Math.max(0, val));
  }

  // Plain decimal
  const num = Number(trimmed);
  if (!Number.isFinite(num) || num < 0 || num > 1) return null;
  return num;
}

/**
 * Parse any real number for outcome x_i, supporting integers, decimals,
 * negative numbers, and fractions (e.g. "-10", "3.5", "-1/2", "3/4").
 */
export function parseRealInput(raw: string): number | null {
  const trimmed = raw.trim().replace(/,/g, "");
  if (!trimmed) return null;

  if (trimmed.includes("/")) {
    const parts = trimmed.split("/");
    if (parts.length !== 2) return null;
    const numStr = parts[0].trim();
    const denStr = parts[1].trim();
    if (!numStr || !denStr) return null;
    const num = Number(numStr);
    const den = Number(denStr);
    if (!Number.isFinite(num) || !Number.isFinite(den) || den === 0) return null;
    const val = num / den;
    return Number.isFinite(val) ? val : null;
  }

  const num = Number(trimmed);
  return Number.isFinite(num) ? num : null;
}

/** Format a probability neatly as decimal string without trailing zeros. */
export function formatCleanDecimal(value: number, maxDecimals = 6): string {
  if (!Number.isFinite(value)) return "0";
  if (Math.abs(value) < 1e-12) return "0";
  const rounded = Number(value.toFixed(maxDecimals));
  return String(rounded);
}

/** Greatest common divisor for positive integers. */
function gcd(a: number, b: number): number {
  let x = Math.abs(Math.round(a));
  let y = Math.abs(Math.round(b));
  while (y !== 0) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x || 1;
}

/** Format a number cleanly for KaTeX display. */
export function formatLatexNum(value: number, maxDecimals = 4): string {
  if (!Number.isFinite(value)) return "0";
  if (Math.abs(value) < 1e-12) return "0";
  if (Math.abs(value) > 0 && Math.abs(value) < 1e-4) {
    const [mantissa, exp] = value.toExponential(3).split("e");
    return `${mantissa}\\times 10^{${Number(exp)}}`;
  }
  const fixed = Number(value.toFixed(maxDecimals));
  const [intPart, decPart] = String(fixed).split(".");
  const sign = intPart.startsWith("-") ? "-" : "";
  const absInt = sign ? intPart.slice(1) : intPart;
  const grouped = absInt.replace(/\B(?=(\d{3})+(?!\d))/g, "{,}");
  return decPart ? `${sign}${grouped}.${decPart}` : `${sign}${grouped}`;
}

/** Try converting a raw probability string into a LaTeX token preserving clean fractions. */
export function probabilityToLatex(raw: string, numericFallback: number): string {
  const trimmed = raw.trim();
  if (trimmed.includes("/")) {
    const parts = trimmed.split("/");
    if (parts.length === 2) {
      const a = Number(parts[0].trim());
      const b = Number(parts[1].trim());
      if (Number.isInteger(a) && Number.isInteger(b) && b > 0 && a >= 0) {
        return `\\frac{${a}}{${b}}`;
      }
    }
  }
  if (trimmed.endsWith("%")) {
    const inner = Number(trimmed.slice(0, -1).trim());
    if (Number.isFinite(inner)) {
      return formatLatexNum(inner / 100, 4);
    }
  }
  return formatLatexNum(numericFallback, 4);
}

export interface DiscreteRow {
  readonly id: string;
  readonly labelZh?: string;
  readonly labelEn?: string;
  readonly xRaw: string;
  readonly pRaw: string;
}

export interface ParsedDiscreteRow {
  readonly id: string;
  readonly labelZh?: string;
  readonly labelEn?: string;
  readonly x: number;
  readonly p: number;
  readonly xRaw: string;
  readonly pRaw: string;
}

export interface DiscreteDistributionStats {
  readonly valid: boolean;
  readonly rows: readonly ParsedDiscreteRow[];
  readonly invalidRowIds: readonly string[];
  readonly sumP: number;
  readonly isNormalized: boolean;
  readonly mean: number;
  readonly expectedX2: number;
  readonly variance: number;
  readonly sd: number;
}

/**
 * Evaluate E(X), E(X²), Var(X), and SD σ for a discrete distribution.
 * Variance is computed using the numerically stable centered sum Σ(x_i - μ)² p_i,
 * which equals E(X²) - [E(X)]² when Σp_i = 1.
 */
export function analyzeDiscreteDistribution(rows: readonly DiscreteRow[]): DiscreteDistributionStats {
  const parsed: ParsedDiscreteRow[] = [];
  const invalidRowIds: string[] = [];

  for (const row of rows) {
    const x = parseRealInput(row.xRaw);
    const p = parseProbabilityInput(row.pRaw);
    if (x === null || p === null) {
      invalidRowIds.push(row.id);
    } else {
      parsed.push({
        id: row.id,
        labelZh: row.labelZh,
        labelEn: row.labelEn,
        x,
        p,
        xRaw: row.xRaw,
        pRaw: row.pRaw,
      });
    }
  }

  const sumP = parsed.reduce((acc, r) => acc + r.p, 0);
  const isNormalized = invalidRowIds.length === 0 && parsed.length > 0 && Math.abs(sumP - 1) <= 1e-6;
  const valid = isNormalized;

  if (!valid) {
    return {
      valid: false,
      rows: parsed,
      invalidRowIds,
      sumP,
      isNormalized: false,
      mean: NaN,
      expectedX2: NaN,
      variance: NaN,
      sd: NaN,
    };
  }

  const mean = parsed.reduce((acc, r) => acc + r.x * r.p, 0);
  const expectedX2 = parsed.reduce((acc, r) => acc + r.x * r.x * r.p, 0);
  const rawVar = parsed.reduce((acc, r) => acc + (r.x - mean) * (r.x - mean) * r.p, 0);
  const variance = rawVar < 1e-14 ? 0 : rawVar;
  const sd = Math.sqrt(variance);

  return {
    valid: true,
    rows: parsed,
    invalidRowIds,
    sumP,
    isNormalized: true,
    mean,
    expectedX2,
    variance,
    sd,
  };
}

/**
 * Scale positive probabilities/weights in rows so Σp_i = 1.
 */
export function normalizeDiscreteRows(rows: readonly DiscreteRow[]): DiscreteRow[] {
  const weights = rows.map((r) => {
    const p = parseProbabilityInput(r.pRaw);
    if (p !== null) return p;
    const rawNum = parseRealInput(r.pRaw);
    return rawNum !== null && rawNum >= 0 ? rawNum : 0;
  });
  const total = weights.reduce((a, b) => a + b, 0);
  if (total <= 0) {
    const n = rows.length || 1;
    return rows.map((r) => ({ ...r, pRaw: `1/${n}` }));
  }

  if (weights.every((w) => Number.isInteger(w)) && Number.isInteger(total) && total <= 10000) {
    return rows.map((r, i) => {
      if (weights[i] === 0) return { ...r, pRaw: "0" };
      const g = gcd(weights[i], total);
      return { ...r, pRaw: `${weights[i] / g}/${total / g}` };
    });
  }

  const normalized = weights.map((w) => w / total);
  const rounded = normalized.map((v) => Math.round(v * 1e6));
  const diff = 1_000_000 - rounded.reduce((a, b) => a + b, 0);
  let maxIdx = 0;
  for (let i = 1; i < rounded.length; i++) {
    if (rounded[i] > rounded[maxIdx]) maxIdx = i;
  }
  rounded[maxIdx] += diff;

  return rows.map((r, i) => ({
    ...r,
    pRaw: formatCleanDecimal(rounded[i] / 1e6, 6),
  }));
}

/** Build cumulative distribution array for fast O(k) sampling. */
export function buildDiscreteCdf(rows: readonly ParsedDiscreteRow[]): { x: number; cumP: number }[] {
  let acc = 0;
  return rows.map((r, idx) => {
    acc += r.p;
    return { x: r.x, cumP: idx === rows.length - 1 ? 1 : acc };
  });
}

export function sampleFromCdf(cdf: readonly { x: number; cumP: number }[], rng: () => number = Math.random): number {
  const u = rng();
  for (let i = 0; i < cdf.length; i++) {
    if (u <= cdf[i].cumP) return cdf[i].x;
  }
  return cdf[cdf.length - 1].x;
}

export interface DiscretePreset {
  readonly id: string;
  readonly nameZh: string;
  readonly nameEn: string;
  readonly descZh: string;
  readonly descEn: string;
  readonly unitZh: string;
  readonly unitEn: string;
  readonly rows: readonly DiscreteRow[];
}

export const DISCRETE_PRESETS: readonly DiscretePreset[] = [
  {
    id: "fair-die",
    nameZh: "公平骰子",
    nameEn: "Fair Die",
    descZh: "擲一枚勻稱六面骰子的點數 X（經典離散均勻分布）",
    descEn: "Outcome X of rolling a fair six-sided die (classic uniform distribution)",
    unitZh: "點",
    unitEn: "pts",
    rows: [
      { id: "d1", labelZh: "1點", labelEn: "1", xRaw: "1", pRaw: "1/6" },
      { id: "d2", labelZh: "2點", labelEn: "2", xRaw: "2", pRaw: "1/6" },
      { id: "d3", labelZh: "3點", labelEn: "3", xRaw: "3", pRaw: "1/6" },
      { id: "d4", labelZh: "4點", labelEn: "4", xRaw: "4", pRaw: "1/6" },
      { id: "d5", labelZh: "5點", labelEn: "5", xRaw: "5", pRaw: "1/6" },
      { id: "d6", labelZh: "6點", labelEn: "6", xRaw: "6", pRaw: "1/6" },
    ],
  },
  {
    id: "biased-coin",
    nameZh: "偏心硬幣遊戲",
    nameEn: "Biased Coin Game",
    descZh: "正面贏 $20（概率 2/5），反面輸 $10（概率 3/5），正期望值遊戲",
    descEn: "Heads wins $20 (p = 2/5), Tails loses $10 (p = 3/5) — positive EV game",
    unitZh: "HK$",
    unitEn: "HK$",
    rows: [
      { id: "c1", labelZh: "正面贏", labelEn: "Heads", xRaw: "20", pRaw: "2/5" },
      { id: "c2", labelZh: "反面輸", labelEn: "Tails", xRaw: "-10", pRaw: "3/5" },
    ],
  },
  {
    id: "carnival-wheel",
    nameZh: "嘉年華幸運輪",
    nameEn: "Carnival Wheel",
    descZh: "付 $15 轉動幸運輪：大獎淨賺 $85、二獎淨賺 $15、未中獎淨蝕 $15",
    descEn: "Pay $15 to spin: Grand +$85 (10%), Small +$15 (30%), None -$15 (60%)",
    unitZh: "HK$",
    unitEn: "HK$",
    rows: [
      { id: "w1", labelZh: "大獎", labelEn: "Grand", xRaw: "85", pRaw: "10%" },
      { id: "w2", labelZh: "二獎", labelEn: "Small", xRaw: "15", pRaw: "30%" },
      { id: "w3", labelZh: "未中獎", labelEn: "No prize", xRaw: "-15", pRaw: "60%" },
    ],
  },
  {
    id: "insurance",
    nameZh: "旅遊保險保單",
    nameEn: "Insurance Policy",
    descZh: "保費 $200：嚴重索償淨得 $19,800 (0.5%)、延誤索償淨得 $1,800 (3%)、無索償淨蝕 $200 (96.5%)",
    descEn: "Premium $200: Major claim +$19,800 (0.5%), Delay +$1,800 (3%), No claim -$200 (96.5%)",
    unitZh: "HK$",
    unitEn: "HK$",
    rows: [
      { id: "i1", labelZh: "重大索償", labelEn: "Major claim", xRaw: "19800", pRaw: "0.5%" },
      { id: "i2", labelZh: "延誤索償", labelEn: "Delay claim", xRaw: "1800", pRaw: "3%" },
      { id: "i3", labelZh: "無索償", labelEn: "No claim", xRaw: "-200", pRaw: "96.5%" },
    ],
  },
  {
    id: "marksix-ev",
    nameZh: "六合彩淨盈虧",
    nameEn: "Mark Six Net EV",
    descZh: "HK$10 單式六合彩（頭獎 $8M 假設）各獎項精確淨盈虧分布",
    descEn: "Exact net return distribution of one HK$10 Mark Six single entry ($8M jackpot assumption)",
    unitZh: "HK$",
    unitEn: "HK$",
    rows: [
      { id: "m1", labelZh: "頭獎", labelEn: "1st", xRaw: "7999990", pRaw: "1/13983816" },
      { id: "m2", labelZh: "二獎", labelEn: "2nd", xRaw: "799990", pRaw: "6/13983816" },
      { id: "m3", labelZh: "三獎", labelEn: "3rd", xRaw: "59990", pRaw: "252/13983816" },
      { id: "m4", labelZh: "四獎", labelEn: "4th", xRaw: "9590", pRaw: "630/13983816" },
      { id: "m5", labelZh: "五獎", labelEn: "5th", xRaw: "630", pRaw: "13545/13983816" },
      { id: "m6", labelZh: "六獎", labelEn: "6th", xRaw: "310", pRaw: "17220/13983816" },
      { id: "m7", labelZh: "七獎", labelEn: "7th", xRaw: "30", pRaw: "229600/13983816" },
      { id: "m0", labelZh: "未中獎", labelEn: "No win", xRaw: "-10", pRaw: "13722562/13983816" },
    ],
  },
];

/** Color-coded KaTeX step-by-step substitution for E(X). */
export function discreteEvLatex(stats: DiscreteDistributionStats): string {
  if (!stats.valid) return String.raw`E(X) = \sum x_i\, p_i`;
  const maxShown = 6;
  const shown = stats.rows.slice(0, maxShown);
  const terms = shown.map((r) => {
    const xTok = r.x < 0 ? `(${formatLatexNum(r.x, 4)})` : formatLatexNum(r.x, 4);
    const pTok = probabilityToLatex(r.pRaw, r.p);
    return `\\textcolor{#157a5f}{${xTok}}\\cdot\\textcolor{#2563eb}{${pTok}}`;
  });
  const suffix = stats.rows.length > maxShown ? ` + \\cdots` : "";
  return String.raw`E(X) = \sum x_i\, p_i = ${terms.join(" + ")}${suffix} = \textcolor{#d97706}{${formatLatexNum(stats.mean, 4)}}`;
}

/** Color-coded KaTeX step-by-step substitution for Var(X) showing both definitions. */
export function discreteVarLatex(stats: DiscreteDistributionStats): string {
  if (!stats.valid) {
    return String.raw`\operatorname{Var}(X) = \sum (x_i - \mu)^2 p_i = E(X^2) - [E(X)]^2`;
  }
  const muStr = formatLatexNum(stats.mean, 4);
  const ex2Str = formatLatexNum(stats.expectedX2, 4);
  const varStr = formatLatexNum(stats.variance, 4);
  const muParen = stats.mean < 0 ? `(${muStr})` : muStr;
  return String.raw`\operatorname{Var}(X) = \sum (x_i - \mu)^2 p_i = E(X^2) - [E(X)]^2 = \textcolor{#4f46e5}{${ex2Str}} - (\textcolor{#d97706}{${muParen}})^2 = \textcolor{#7c3aed}{${varStr}}`;
}

/** Color-coded KaTeX formula for Standard Deviation σ. */
export function discreteSdLatex(stats: DiscreteDistributionStats): string {
  if (!stats.valid) return String.raw`\sigma = \sqrt{\operatorname{Var}(X)}`;
  return String.raw`\sigma = \sqrt{\operatorname{Var}(X)} = \sqrt{\textcolor{#7c3aed}{${formatLatexNum(stats.variance, 4)}}} \approx \textcolor{#157a5f}{${formatLatexNum(stats.sd, 4)}}`;
}

// =============================================================================
// Binomial Distribution X ~ B(n, p)
// =============================================================================

export type BinomialQueryMode = "eq" | "le" | "ge";

/** Exact integer combination nCr for 0 <= n <= 50 (exact within Number.MAX_SAFE_INTEGER for n <= 40). */
export function nCrExact(n: number, r: number): number {
  if (!Number.isInteger(n) || !Number.isInteger(r) || n < 0) return 0;
  if (r < 0 || r > n) return 0;
  const k = Math.min(r, n - r);
  let res = 1;
  for (let i = 1; i <= k; i++) {
    res = Math.round((res * (n - k + i)) / i);
  }
  return res;
}

/** Exact Binomial PMF P(X = k) = nCk * p^k * (1 - p)^(n - k). */
export function binomialPmf(n: number, p: number, k: number): number {
  if (!Number.isInteger(n) || n < 1 || !Number.isInteger(k) || k < 0 || k > n) return 0;
  if (p < 0 || p > 1 || !Number.isFinite(p)) return 0;
  if (p === 0) return k === 0 ? 1 : 0;
  if (p === 1) return k === n ? 1 : 0;
  const c = nCrExact(n, k);
  return c * Math.pow(p, k) * Math.pow(1 - p, n - k);
}

export interface BinomialBar {
  readonly k: number;
  readonly pmf: number;
  readonly cdf: number;
}

export interface BinomialDistributionData {
  readonly n: number;
  readonly p: number;
  readonly bars: readonly BinomialBar[];
  readonly mean: number;
  readonly variance: number;
  readonly sd: number;
  readonly maxPmf: number;
  readonly modes: readonly number[];
}

export function computeBinomialDistribution(n: number, p: number): BinomialDistributionData {
  const safeN = Math.max(1, Math.min(40, Math.round(n)));
  const safeP = Math.max(0.01, Math.min(0.99, p));
  const bars: BinomialBar[] = [];
  let cum = 0;
  let maxPmf = 0;

  for (let k = 0; k <= safeN; k++) {
    const pmf = binomialPmf(safeN, safeP, k);
    cum = k === safeN ? 1 : Math.min(1, cum + pmf);
    if (pmf > maxPmf) maxPmf = pmf;
    bars.push({ k, pmf, cdf: cum });
  }

  const modes = bars.filter((b) => Math.abs(b.pmf - maxPmf) <= 1e-12).map((b) => b.k);
  const mean = safeN * safeP;
  const variance = safeN * safeP * (1 - safeP);
  const sd = Math.sqrt(variance);

  return { n: safeN, p: safeP, bars, mean, variance, sd, maxPmf, modes };
}

export interface BinomialQueryResult {
  readonly mode: BinomialQueryMode;
  readonly k: number;
  readonly probability: number;
  readonly highlightedKeys: ReadonlySet<number>;
}

export function queryBinomial(
  dist: BinomialDistributionData,
  k: number,
  mode: BinomialQueryMode,
): BinomialQueryResult {
  const safeK = Math.max(0, Math.min(dist.n, Math.round(k)));
  const highlighted = new Set<number>();
  let probability = 0;

  for (const bar of dist.bars) {
    const match =
      mode === "eq" ? bar.k === safeK : mode === "le" ? bar.k <= safeK : bar.k >= safeK;
    if (match) {
      highlighted.add(bar.k);
      probability += bar.pmf;
    }
  }

  return {
    mode,
    k: safeK,
    probability: Math.min(1, Math.max(0, probability)),
    highlightedKeys: highlighted,
  };
}

/** Exact HKDSE KaTeX formula for P(X = k), P(X <= k), or P(X >= k) using {}^nC_k notation. */
export function binomialQueryLatex(
  dist: BinomialDistributionData,
  query: BinomialQueryResult,
): string {
  const { n, p } = dist;
  const { k, mode, probability } = query;
  const pStr = formatLatexNum(p, 4);
  const qStr = formatLatexNum(1 - p, 4);
  const probStr = formatLatexNum(probability, 6);

  if (mode === "eq") {
    const c = nCrExact(n, k);
    const cStr = formatLatexNum(c, 0);
    return String.raw`P(X = ${k}) = {}^{${n}}C_{${k}}\, (${pStr})^{${k}}(${qStr})^{${n - k}} = ${cStr}\cdot (${pStr})^{${k}}(${qStr})^{${n - k}} \approx \textcolor{#157a5f}{${probStr}}`;
  }
  if (mode === "le") {
    return String.raw`P(X \le ${k}) = \sum_{r=0}^{${k}} {}^{${n}}C_{r}\, (${pStr})^{r}(${qStr})^{${n}-r} \approx \textcolor{#157a5f}{${probStr}}`;
  }
  return String.raw`P(X \ge ${k}) = \sum_{r=${k}}^{${n}} {}^{${n}}C_{r}\, (${pStr})^{r}(${qStr})^{${n}-r} \approx \textcolor{#157a5f}{${probStr}}`;
}

export function binomialStatsLatex(dist: BinomialDistributionData): string {
  const pStr = formatLatexNum(dist.p, 4);
  const qStr = formatLatexNum(1 - dist.p, 4);
  return String.raw`\mu = np = ${dist.n}\times ${pStr} = \textcolor{#d97706}{${formatLatexNum(dist.mean, 4)}},\qquad \sigma = \sqrt{np(1-p)} = \sqrt{${dist.n}(${pStr})(${qStr})} \approx \textcolor{#157a5f}{${formatLatexNum(dist.sd, 4)}}`;
}

export interface BinomialScenario {
  readonly id: string;
  readonly nameZh: string;
  readonly nameEn: string;
  readonly n: number;
  readonly p: number;
  readonly k: number;
  readonly mode: BinomialQueryMode;
}

export const BINOMIAL_SCENARIOS: readonly BinomialScenario[] = [
  { id: "coins", nameZh: "擲 10 次硬幣", nameEn: "10 Fair Coins", n: 10, p: 0.5, k: 5, mode: "eq" },
  { id: "mc", nameZh: "20 題選擇題亂撞", nameEn: "20 MC Guesses", n: 20, p: 0.25, k: 5, mode: "ge" },
  { id: "qc", nameZh: "15 件貨品抽檢", nameEn: "15 QC Samples", n: 15, p: 0.1, k: 2, mode: "le" },
  { id: "free-throw", nameZh: "30 球罰球命中", nameEn: "30 Free Throws", n: 30, p: 0.75, k: 25, mode: "ge" },
];

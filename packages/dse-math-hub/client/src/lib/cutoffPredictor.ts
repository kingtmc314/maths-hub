/**
 * HKDSE Mathematics (Compulsory & M2) Score-to-Grade Cutoff Predictor.
 *
 * Compulsory official weighting:
 *   Weighted % = 65% * (Paper 1 / 105) + 35% * (Paper 2 MC / 45)
 *
 * M2 Extended Part:
 *   Raw score out of 100 (directly comparable to M2 cut-off marks /100).
 */

export type DseGrade = "5**" | "5*" | "5" | "4" | "3" | "2" | "1" | "U";

export const GRADE_ORDER: DseGrade[] = ["U", "1", "2", "3", "4", "5", "5*", "5**"];

export const PAPER1_MAX = 105;
export const PAPER2_MAX = 45;
export const PAPER1_WEIGHT = 0.65;
export const PAPER2_WEIGHT = 0.35;
export const M2_MAX = 100;

export interface CompulsoryCutoffRow {
  year: number;
  "Paper 1 Weighted Full Mark"?: number;
  "Paper 2 Weighted Full Mark"?: number;
  "Paper 1 Weighting"?: number;
  "Paper 2 Weighting"?: number;
  "Lv 2 Cut-off"?: number;
  "Lv 3 Cut-off"?: number;
  "Lv 4 Cut-off"?: number;
  "Lv 5 Cut-off"?: number;
  "Lv 5* Cut-off"?: number;
  "Lv 5** Cut-off"?: number;
  "Lv 2 Cut-off %": number;
  "Lv 3 Cut-off %": number;
  "Lv 4 Cut-off %": number;
  "Lv 5 Cut-off %": number;
  "Lv 5* Cut-off %": number;
  "Lv 5** Cut-off %": number;
}

export interface M2CutoffRow {
  year: number;
  "Lv 2 Min"?: number;
  "Lv 2 Max"?: number;
  "Lv 3 Min"?: number;
  "Lv 3 Max"?: number;
  "Lv 4 Min"?: number;
  "Lv 4 Max"?: number;
  "Lv 5 Min"?: number;
  "Lv 5 Max"?: number;
  "Lv 5* Min"?: number;
  "Lv 5* Max"?: number;
  "Lv 5** Min"?: number;
}

export interface CutoffThresholds {
  lv1: number;
  lv2: number;
  lv3: number;
  lv4: number;
  lv5: number;
  lv5s: number;
  lv5ss: number;
}

export interface CompulsoryScoreBreakdown {
  p1Score: number;
  p2Score: number;
  p1ContribPct: number; // 0..65
  p2ContribPct: number; // 0..35
  weightedPct: number;  // 0..100
}

export interface NextGradeGap {
  currentGrade: DseGrade;
  nextGrade: DseGrade | null;
  targetPct: number | null;
  pctGap: number; // 0 when already 5**
  safetyMarginPct: number; // margin above current grade threshold
  p1MarksNeeded: number;
  p1Possible: boolean;
  p2McNeeded: number;
  p2Possible: boolean;
  m2MarksNeeded: number;
  m2Possible: boolean;
}

export interface YearGradePrediction {
  year: number;
  grade: DseGrade;
  thresholds: CutoffThresholds;
  gap: NextGradeGap;
}

export function clamp(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return min;
  return Math.min(max, Math.max(min, val));
}

/**
 * Calculate official HKDSE Compulsory weighted percentage:
 *   0.65 * (p1 / 105) + 0.35 * (p2 / 45)  expressed in % (0..100).
 */
export function calculateCompulsoryWeightedScore(
  rawP1: number,
  rawP2: number
): CompulsoryScoreBreakdown {
  const p1Score = clamp(rawP1, 0, PAPER1_MAX);
  const p2Score = clamp(rawP2, 0, PAPER2_MAX);
  const p1ContribPct = PAPER1_WEIGHT * (p1Score / PAPER1_MAX) * 100;
  const p2ContribPct = PAPER2_WEIGHT * (p2Score / PAPER2_MAX) * 100;
  const weightedPct = p1ContribPct + p2ContribPct;
  return {
    p1Score,
    p2Score,
    p1ContribPct,
    p2ContribPct,
    weightedPct,
  };
}

export function extractCompulsoryThresholds(row: CompulsoryCutoffRow): CutoffThresholds {
  const lv2 = row["Lv 2 Cut-off %"] * 100;
  const lv3 = row["Lv 3 Cut-off %"] * 100;
  const lv4 = row["Lv 4 Cut-off %"] * 100;
  const lv5 = row["Lv 5 Cut-off %"] * 100;
  const lv5s = row["Lv 5* Cut-off %"] * 100;
  const lv5ss = row["Lv 5** Cut-off %"] * 100;
  const lv1 = Math.round(lv2 * 0.5 * 10) / 10;
  return { lv1, lv2, lv3, lv4, lv5, lv5s, lv5ss };
}

export function computeHistoricalAverageCompulsoryThresholds(
  rows: CompulsoryCutoffRow[]
): CutoffThresholds {
  if (rows.length === 0) {
    return { lv1: 16.5, lv2: 33, lv3: 49.5, lv4: 62, lv5: 77.5, lv5s: 85, lv5ss: 91.5 };
  }
  const all = rows.map(extractCompulsoryThresholds);
  const avg = (key: keyof CutoffThresholds) =>
    all.reduce((sum, t) => sum + t[key], 0) / all.length;
  return {
    lv1: avg("lv1"),
    lv2: avg("lv2"),
    lv3: avg("lv3"),
    lv4: avg("lv4"),
    lv5: avg("lv5"),
    lv5s: avg("lv5s"),
    lv5ss: avg("lv5ss"),
  };
}

/**
 * Extract effective M2 thresholds (/100) for a given year row, gracefully filling
 * sparse early-year gaps (e.g. 2012 missing Lv 2/3, 2014 missing Lv 3, 2015 missing Lv 2/4)
 * using adjacent Max+1 or historical median cutoffs.
 */
export function extractM2Thresholds(
  row: M2CutoffRow,
  allRows: M2CutoffRow[] = []
): CutoffThresholds {
  const medianOf = (key: keyof M2CutoffRow, fallback: number): number => {
    const vals = allRows
      .map(r => r[key])
      .filter((v): v is number => typeof v === "number" && Number.isFinite(v))
      .sort((a, b) => a - b);
    if (vals.length === 0) return fallback;
    const mid = Math.floor(vals.length / 2);
    return vals.length % 2 === 0 ? (vals[mid - 1] + vals[mid]) / 2 : vals[mid];
  };

  const lv5ss = row["Lv 5** Min"] ?? medianOf("Lv 5** Min", 85);
  const lv5s = row["Lv 5* Min"] ?? medianOf("Lv 5* Min", 74);
  const lv5 = row["Lv 5 Min"] ?? medianOf("Lv 5 Min", 62);
  const lv4 =
    row["Lv 4 Min"] ??
    (typeof row["Lv 3 Max"] === "number" ? Math.min(lv5 - 1, row["Lv 3 Max"] + 1) : medianOf("Lv 4 Min", 51));
  const lv3 =
    row["Lv 3 Min"] ??
    (typeof row["Lv 2 Max"] === "number" ? Math.min(lv4 - 1, row["Lv 2 Max"] + 1) : medianOf("Lv 3 Min", 39));
  const lv2 = row["Lv 2 Min"] ?? Math.min(lv3 - 1, medianOf("Lv 2 Min", 28));
  const lv1 = Math.round(lv2 * 0.5 * 10) / 10;

  return { lv1, lv2, lv3, lv4, lv5, lv5s, lv5ss };
}

export function computeHistoricalAverageM2Thresholds(rows: M2CutoffRow[]): CutoffThresholds {
  if (rows.length === 0) {
    return { lv1: 14, lv2: 28, lv3: 39, lv4: 51, lv5: 62, lv5s: 74, lv5ss: 85 };
  }
  const all = rows.map(r => extractM2Thresholds(r, rows));
  const avg = (key: keyof CutoffThresholds) =>
    all.reduce((sum, t) => sum + t[key], 0) / all.length;
  return {
    lv1: avg("lv1"),
    lv2: avg("lv2"),
    lv3: avg("lv3"),
    lv4: avg("lv4"),
    lv5: avg("lv5"),
    lv5s: avg("lv5s"),
    lv5ss: avg("lv5ss"),
  };
}

const EPS = 1e-6;

export function gradeFromThresholds(scorePct: number, t: CutoffThresholds): DseGrade {
  if (scorePct + EPS >= t.lv5ss) return "5**";
  if (scorePct + EPS >= t.lv5s) return "5*";
  if (scorePct + EPS >= t.lv5) return "5";
  if (scorePct + EPS >= t.lv4) return "4";
  if (scorePct + EPS >= t.lv3) return "3";
  if (scorePct + EPS >= t.lv2) return "2";
  if (scorePct + EPS >= t.lv1) return "1";
  return "U";
}

function thresholdForGrade(grade: DseGrade, t: CutoffThresholds): number {
  switch (grade) {
    case "5**": return t.lv5ss;
    case "5*": return t.lv5s;
    case "5": return t.lv5;
    case "4": return t.lv4;
    case "3": return t.lv3;
    case "2": return t.lv2;
    case "1": return t.lv1;
    case "U": return 0;
  }
}

/**
 * Compute predicted grade AND exact marks needed for the next grade in:
 * - Compulsory Paper 1 marks (each mark = 65/105 ≈ 0.6190%)
 * - Compulsory Paper 2 MC questions (each MC = 35/45 ≈ 0.7778%)
 * - M2 marks (each mark = 1.0%)
 */
export function computeNextGradeGap(
  scorePct: number,
  thresholds: CutoffThresholds,
  opts: { p1Score?: number; p2Score?: number; m2Score?: number } = {}
): NextGradeGap {
  const currentGrade = gradeFromThresholds(scorePct, thresholds);
  const currentIdx = GRADE_ORDER.indexOf(currentGrade);
  const currentFloor = thresholdForGrade(currentGrade, thresholds);
  const safetyMarginPct = Math.max(0, scorePct - currentFloor);

  if (currentGrade === "5**") {
    return {
      currentGrade,
      nextGrade: null,
      targetPct: null,
      pctGap: 0,
      safetyMarginPct,
      p1MarksNeeded: 0,
      p1Possible: true,
      p2McNeeded: 0,
      p2Possible: true,
      m2MarksNeeded: 0,
      m2Possible: true,
    };
  }

  const nextGrade = GRADE_ORDER[currentIdx + 1];
  const targetPct = thresholdForGrade(nextGrade, thresholds);
  const pctGap = Math.max(0, targetPct - scorePct);

  const pctPerP1Mark = (PAPER1_WEIGHT / PAPER1_MAX) * 100; // ~0.6190476%
  const pctPerP2Mc = (PAPER2_WEIGHT / PAPER2_MAX) * 100;   // ~0.7777778%

  const p1MarksNeeded = pctGap > EPS ? Math.ceil(pctGap / pctPerP1Mark - EPS) : 0;
  const p2McNeeded = pctGap > EPS ? Math.ceil(pctGap / pctPerP2Mc - EPS) : 0;
  const m2MarksNeeded = pctGap > EPS ? Math.ceil(pctGap - EPS) : 0;

  const p1 = opts.p1Score ?? 0;
  const p2 = opts.p2Score ?? 0;
  const m2 = opts.m2Score ?? scorePct;

  return {
    currentGrade,
    nextGrade,
    targetPct,
    pctGap,
    safetyMarginPct,
    p1MarksNeeded,
    p1Possible: p1 + p1MarksNeeded <= PAPER1_MAX,
    p2McNeeded,
    p2Possible: p2 + p2McNeeded <= PAPER2_MAX,
    m2MarksNeeded,
    m2Possible: m2 + m2MarksNeeded <= M2_MAX,
  };
}

/**
 * Predict Compulsory HKDSE grade across every historical cutoff year.
 */
export function predictCompulsoryAcrossYears(
  p1Score: number,
  p2Score: number,
  cutoffs: CompulsoryCutoffRow[]
): {
  breakdown: CompulsoryScoreBreakdown;
  years: YearGradePrediction[];
  averageThresholds: CutoffThresholds;
  averagePrediction: NextGradeGap;
} {
  const breakdown = calculateCompulsoryWeightedScore(p1Score, p2Score);
  const sorted = [...cutoffs].sort((a, b) => a.year - b.year);
  const years: YearGradePrediction[] = sorted.map(row => {
    const thresholds = extractCompulsoryThresholds(row);
    const gap = computeNextGradeGap(breakdown.weightedPct, thresholds, {
      p1Score: breakdown.p1Score,
      p2Score: breakdown.p2Score,
    });
    return {
      year: row.year,
      grade: gap.currentGrade,
      thresholds,
      gap,
    };
  });
  const averageThresholds = computeHistoricalAverageCompulsoryThresholds(sorted);
  const averagePrediction = computeNextGradeGap(breakdown.weightedPct, averageThresholds, {
    p1Score: breakdown.p1Score,
    p2Score: breakdown.p2Score,
  });

  return {
    breakdown,
    years,
    averageThresholds,
    averagePrediction,
  };
}

/**
 * Predict M2 HKDSE grade across every historical M2 cutoff year.
 */
export function predictM2AcrossYears(
  rawM2Score: number,
  m2Cutoffs: M2CutoffRow[]
): {
  score: number;
  years: YearGradePrediction[];
  averageThresholds: CutoffThresholds;
  averagePrediction: NextGradeGap;
} {
  const score = clamp(rawM2Score, 0, M2_MAX);
  const sorted = [...m2Cutoffs].sort((a, b) => a.year - b.year);
  const years: YearGradePrediction[] = sorted.map(row => {
    const thresholds = extractM2Thresholds(row, sorted);
    const gap = computeNextGradeGap(score, thresholds, { m2Score: score });
    return {
      year: row.year,
      grade: gap.currentGrade,
      thresholds,
      gap,
    };
  });
  const averageThresholds = computeHistoricalAverageM2Thresholds(sorted);
  const averagePrediction = computeNextGradeGap(score, averageThresholds, { m2Score: score });

  return {
    score,
    years,
    averageThresholds,
    averagePrediction,
  };
}

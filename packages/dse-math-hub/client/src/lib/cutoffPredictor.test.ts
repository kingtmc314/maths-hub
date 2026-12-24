import { describe, expect, it } from "vitest";
import dseData from "@/data/dseData.json";
import {
  calculateCompulsoryWeightedScore,
  predictCompulsoryAcrossYears,
  predictM2AcrossYears,
} from "./cutoffPredictor";

describe("cutoffPredictor HKDSE score-to-grade mapping", () => {
  it("calculates exact HKDSE Compulsory weighted percentage: 65%*(p1/105) + 35%*(p2/45)", () => {
    const full = calculateCompulsoryWeightedScore(105, 45);
    expect(full.weightedPct).toBeCloseTo(100, 6);

    const zero = calculateCompulsoryWeightedScore(0, 0);
    expect(zero.weightedPct).toBe(0);

    const sample = calculateCompulsoryWeightedScore(84, 36);
    // 65 * (84/105) + 35 * (36/45) = 65 * 0.8 + 35 * 0.8 = 80.0%
    expect(sample.p1ContribPct).toBeCloseTo(52, 6);
    expect(sample.p2ContribPct).toBeCloseTo(28, 6);
    expect(sample.weightedPct).toBeCloseTo(80, 6);
  });

  it("maps Compulsory sample scores accurately against real dseData.json cutoff", () => {
    // 2025 cutoffs: Lv2=32.46%, Lv3=47.12%, Lv4=59.16%, Lv5=74.35%, Lv5*=82.20%, Lv5**=90.05%
    const top = predictCompulsoryAcrossYears(100, 43, dseData.cutoff); // ~95.35%
    const y2025Top = top.years.find(y => y.year === 2025)!;
    expect(y2025Top.grade).toBe("5**");
    expect(y2025Top.gap.nextGrade).toBeNull();
    expect(y2025Top.gap.p1MarksNeeded).toBe(0);

    const mid = predictCompulsoryAcrossYears(84, 36, dseData.cutoff); // 80.0%
    const y2025Mid = mid.years.find(y => y.year === 2025)!;
    expect(y2025Mid.grade).toBe("5");
    expect(y2025Mid.gap.nextGrade).toBe("5*");
    // Gap = 82.2 - 80.0 = 2.2% -> P1: ceil(2.2 / 0.61905) = 4 marks, P2: ceil(2.2 / 0.77778) = 3 MC
    expect(y2025Mid.gap.p1MarksNeeded).toBe(4);
    expect(y2025Mid.gap.p2McNeeded).toBe(3);

    const low = predictCompulsoryAcrossYears(10, 5, dseData.cutoff); // ~10.08%
    const y2025Low = low.years.find(y => y.year === 2025)!;
    expect(y2025Low.grade).toBe("U");
    expect(y2025Low.gap.nextGrade).toBe("1");

    // 2026 Compulsory cutoffs from M0 Google Sheet 'Weighting and Cut-off' (P1=111, P2=64, Total=175):
    // Lv2=30.86%, Lv3=48.57%, Lv4=62.86%, Lv5=80.00%, Lv5*=88.00%, Lv5**=94.86%
    const raw2026Comp = dseData.cutoff.find(r => r.year === 2026)!;
    expect(raw2026Comp["Paper 1 Weighted Full Mark"]).toBe(111);
    expect(raw2026Comp["Paper 2 Weighted Full Mark"]).toBe(64);

    const y2026Top = top.years.find(y => y.year === 2026)!;
    expect(y2026Top.grade).toBe("5**");
    expect(y2026Top.gap.nextGrade).toBeNull();

    const y2026Mid = mid.years.find(y => y.year === 2026)!; // 80.0% hits Lv5 exactly (140/175)
    expect(y2026Mid.grade).toBe("5");
    expect(y2026Mid.gap.nextGrade).toBe("5*");
    // Gap = 88.0 - 80.0 = 8.0% -> P1: ceil(8.0 / 0.6190476) = 13 marks, P2: ceil(8.0 / 0.7777778) = 11 MC
    expect(y2026Mid.gap.p1MarksNeeded).toBe(13);
    expect(y2026Mid.gap.p2McNeeded).toBe(11);

    // Verify all 15 historical years (2012-2026) are produced and sorted up to 2026
    expect(mid.years).toHaveLength(dseData.cutoff.length);
    expect(mid.years.length).toBeGreaterThanOrEqual(15);
    expect(mid.years.at(-1)?.year).toBe(2026);
  });

  it("maps M2 sample scores accurately against real dseData.json m2_cutoff including 2026 and sparse early years", () => {
    // 2025 M2 cutoffs: Lv2=26, Lv3=40, Lv4=49, Lv5=61, Lv5*=73, Lv5**=85
    // 2026 M2 cutoffs from M2 Google Sheet 'Cut-off': Lv2=18, Lv3=29, Lv4=39, Lv5=51, Lv5*=65, Lv5**=78
    const pred85 = predictM2AcrossYears(85, dseData.m2_cutoff);
    expect(pred85.years.find(y => y.year === 2025)!.grade).toBe("5**");
    expect(pred85.years.find(y => y.year === 2026)!.grade).toBe("5**");
    expect(pred85.years.at(-1)?.year).toBe(2026);
    // In 2015 M2 Lv5** was 97, Lv5* was 80 -> 85 should be 5*
    expect(pred85.years.find(y => y.year === 2015)!.grade).toBe("5*");
    expect(pred85.years.find(y => y.year === 2015)!.gap.m2MarksNeeded).toBe(12);

    const pred50 = predictM2AcrossYears(50, dseData.m2_cutoff);
    const y2025 = pred50.years.find(y => y.year === 2025)!;
    expect(y2025.grade).toBe("4");
    expect(y2025.gap.nextGrade).toBe("5");
    expect(y2025.gap.m2MarksNeeded).toBe(11);

    const y2026 = pred50.years.find(y => y.year === 2026)!;
    expect(y2026.grade).toBe("4");
    expect(y2026.gap.nextGrade).toBe("5");
    expect(y2026.gap.m2MarksNeeded).toBe(1);

    const pred29 = predictM2AcrossYears(29, dseData.m2_cutoff);
    expect(pred29.years.find(y => y.year === 2026)!.grade).toBe("3");

    const pred78 = predictM2AcrossYears(78, dseData.m2_cutoff);
    expect(pred78.years.find(y => y.year === 2026)!.grade).toBe("5**");
    expect(pred78.years.find(y => y.year === 2025)!.grade).toBe("5*");

    // Sparse early year 2014 (Lv2 Max=34, no Lv3 Min, Lv4 Min=53) -> score 42 maps cleanly to "3"
    const pred42 = predictM2AcrossYears(42, dseData.m2_cutoff);
    expect(pred42.years.find(y => y.year === 2014)!.grade).toBe("3");
  });
});

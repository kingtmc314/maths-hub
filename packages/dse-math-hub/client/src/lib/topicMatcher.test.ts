import { describe, expect, it } from "vitest";
import dseData from "@/data/dseData.json";
import {
  computeTopicAnalytics,
  computeWeightedMean,
  evaluateTopicMatchRate,
  findTopicsForLongQuestion,
  matchM2Questions,
  matchPaper1Questions,
  parseQuestionId,
  parseTopicRef,
  type Paper1Question,
} from "./topicMatcher";

describe("topicMatcher sub-part parser", () => {
  it("parses simple, sub-part, nested, range, carry-over, and Q-prefixed references", () => {
    expect(parseTopicRef("6(a,b)")).toEqual([
      { base: 6, part: "a" },
      { base: 6, part: "b" },
    ]);

    expect(parseTopicRef("14(a), 14(b)(i), 14(b)(ii)")).toEqual([
      { base: 14, part: "a" },
      { base: 14, part: "b", subpart: "i" },
      { base: 14, part: "b", subpart: "ii" },
    ]);

    expect(parseTopicRef("14(a)-(b)")).toEqual([
      { base: 14, part: "a" },
      { base: 14, part: "b" },
    ]);

    expect(parseTopicRef("14(a-c)")).toEqual([
      { base: 14, part: "a" },
      { base: 14, part: "b" },
      { base: 14, part: "c" },
    ]);

    expect(parseTopicRef("18(a), (b)")).toEqual([
      { base: 18, part: "a" },
      { base: 18, part: "b" },
    ]);

    expect(parseTopicRef("18(b) (c)")).toEqual([
      { base: 18, part: "b" },
      { base: 18, part: "c" },
    ]);

    expect(parseTopicRef("18(b)(i), (b)(ii)")).toEqual([
      { base: 18, part: "b", subpart: "i" },
      { base: 18, part: "b", subpart: "ii" },
    ]);

    expect(parseTopicRef("Q14, Q10a, 12b(i)")).toEqual([
      { base: 14 },
      { base: 10, part: "a" },
      { base: 12, part: "b", subpart: "i" },
    ]);

    expect(parseTopicRef("19(c-i,ii)")).toEqual([
      { base: 19, part: "c", subpart: "i" },
      { base: 19, part: "c", subpart: "ii" },
    ]);

    expect(parseTopicRef("1-3")).toEqual([
      { base: 1 },
      { base: 2 },
      { base: 3 },
    ]);
  });

  it("parses actual dseData.json question IDs cleanly", () => {
    expect(parseQuestionId("14(b)(i)")).toEqual({ base: 14, part: "b", subpart: "i" });
    expect(parseQuestionId("11(a)(i)(1)")).toEqual({
      base: 11,
      part: "a",
      subpart: "i",
      subsubpart: "1",
    });
    expect(parseQuestionId("6")).toEqual({ base: 6 });
  });

  it("matches exact sub-parts without spilling into sibling parts or double-counting", () => {
    const sampleYear: Paper1Question[] = [
      { q: "6(a)", full: 3, mean: 2.4, pct: 80 },
      { q: "6(b)", full: 4, mean: 2.0, pct: 50 },
      { q: "14(a)", full: 3, mean: 1.8, pct: 60 },
      { q: "14(b)(i)", full: 4, mean: 1.6, pct: 40 },
      { q: "14(b)(ii)", full: 5, mean: 1.0, pct: 20 },
      { q: "14(c)", full: 3, mean: 0.3, pct: 10 },
    ];

    expect(matchPaper1Questions("6(a,b)", sampleYear).map(q => q.q)).toEqual(["6(a)", "6(b)"]);
    expect(matchPaper1Questions("14(a)", sampleYear).map(q => q.q)).toEqual(["14(a)"]);
    expect(matchPaper1Questions("14(b)", sampleYear).map(q => q.q)).toEqual(["14(b)(i)", "14(b)(ii)"]);
    expect(matchPaper1Questions("14(b)(i)", sampleYear).map(q => q.q)).toEqual(["14(b)(i)"]);
    // Duplicate refs in the same string must never double-count
    expect(matchPaper1Questions("14(b)(i), 14(b)(i), 14(b)", sampleYear).map(q => q.q)).toEqual([
      "14(b)(i)",
      "14(b)(ii)",
    ]);
    // Monolithic fallback when question isn't split into sub-rows must also deduplicate
    const monolithic: Paper1Question[] = [{ q: "6", full: 5, mean: 3, pct: 60 }];
    expect(matchPaper1Questions("6(a,b)", monolithic)).toHaveLength(1);
  });

  it("achieves >99% (100%) match rate across ALL real dseData.json Paper 1 and M2 topic entries", () => {
    const p1Report = evaluateTopicMatchRate(dseData.paper1, dseData.paper1_topics);
    const m2Report = evaluateTopicMatchRate(dseData.m2, dseData.m2_topics);

    expect(p1Report.totalRefs).toBeGreaterThan(300);
    expect(p1Report.matchRate).toBe(100);
    expect(p1Report.unmatchedRefs).toEqual([]);

    expect(m2Report.totalRefs).toBeGreaterThan(250);
    expect(m2Report.matchRate).toBeGreaterThan(99.5);
    expect(m2Report.unmatchedRefs.length).toBeLessThanOrEqual(1);
  });

  it("deduplicates overlapping M2 refs (e.g. 'Q14a, Q14a') and matches sub-parts accurately on real 2013 M2", () => {
    const m2_2013 = dseData.m2["2013"];
    const matched = matchM2Questions("Q14a, Q14a", m2_2013);
    expect(matched.map(q => q.q)).toEqual(["14(a)(i)", "14(a)(ii)", "14(a)(iii)"]);

    const topics14a = findTopicsForLongQuestion("14(a)(i)", dseData.m2_topics["2013"], m2_2013);
    const topics14b = findTopicsForLongQuestion("14(b)(i)", dseData.m2_topics["2013"], m2_2013);
    expect(topics14a).toContain("16. Scalar product and vector product");
    expect(topics14a).not.toContain("17. Applications of vectors");
    expect(topics14b).toContain("17. Applications of vectors");
  });

  it("includes pct = 0 questions (never drops 0% rows) and avoids double-counting sub-parts in topic analytics", () => {
    const synthetic = {
      paper1: {
        "2025": [
          { q: "19(a)", full: 4, mean: 0, pct: 0 },
          { q: "19(b)", full: 6, mean: 3, pct: 50 },
        ],
      },
      paper2: {
        "2025": [
          { q: 45, ans: "A", A: 0, B: 40, C: 30, D: 30 },
        ],
      },
      paper1_topics: {
        "2025": [
          { topic: "Zero Test Topic", questions: "19(a), 19(b), 19(a)" },
        ],
      },
      paper2_topics: {
        "2025": { "45": "Zero MC Topic" },
      },
      m2: {},
      m2_topics: {},
    };

    const result = computeTopicAnalytics(synthetic);
    const p1Topic = result.topics.find(t => t.topic === "Zero Test Topic");
    const p2Topic = result.topics.find(t => t.topic === "Zero MC Topic");

    expect(p1Topic).toBeDefined();
    // 19(a) + 19(b) rolled up to 1 distinct base question (2025 Q19), 2 unique sub-parts (not 3!)
    expect(p1Topic!.totalQuestions).toBe(1);
    expect(p1Topic!.totalSubParts).toBe(2);
    expect(p1Topic!.totalFullMarks).toBe(10);
    // True mark-weighted mean: (0 + 3) / (4 + 6) = 30.0% (NOT (0+50)/2 = 25% and NOT dropping 0%!)
    expect(p1Topic!.avgScore).toBe(30);
    expect(p1Topic!.markWeightedScore).toBe(30);

    expect(p2Topic).toBeDefined();
    expect(p2Topic!.totalQuestions).toBe(1);
    expect(p2Topic!.avgScore).toBe(0);
  });

  it("computes true mark-weighted mean sum(mean)/sum(full) on real dseData.json years", () => {
    const p1_2025 = dseData.paper1["2025"];
    const wmP1 = computeWeightedMean(p1_2025);
    const expectedFull = p1_2025.reduce((s, q) => s + q.full, 0);
    const expectedMean = p1_2025.reduce((s, q) => s + q.mean, 0);
    expect(wmP1.totalFull).toBe(105);
    expect(wmP1.totalFull).toBe(expectedFull);
    expect(wmP1.totalMean).toBeCloseTo(expectedMean, 6);
    expect(wmP1.weightedPct).toBeCloseTo((expectedMean / expectedFull) * 100, 6);

    const m2_2025 = dseData.m2["2025"];
    const wmM2 = computeWeightedMean(m2_2025);
    const m2Full = m2_2025.reduce((s, q) => s + q.full, 0);
    const m2Mean = m2_2025.reduce((s, q) => s + q.mean, 0);
    expect(wmM2.totalFull).toBe(100);
    expect(wmM2.weightedPct).toBeCloseTo((m2Mean / m2Full) * 100, 6);
    // Confirm weighted mean differs from naive unweighted average of question pcts
    const naiveUnweighted = m2_2025.reduce((s, q) => s + q.pct, 0) / m2_2025.length;
    expect(Math.abs(wmM2.weightedPct - naiveUnweighted)).toBeGreaterThan(1);
  });
});

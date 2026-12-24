import { describe, expect, it } from "vitest";
import { compareRational, formatRational, parseRational, rational, solveLinearProgram } from "./linear-programming";
import { interpolateLevel, levelPosition, objectiveLevelRange, teachingLevelRange } from "./objective-level";

describe("clean objective teaching range", () => {
  it("removes floating viewport tails without rounding any actual solution", () => {
    const min = parseRational("-27.98000000000000017")!;
    const max = parseRational("101.3400000000000001")!;
    const range = teachingLevelRange(min, max);
    expect(formatRational(range.min)).toBe("-30");
    expect(formatRational(range.max)).toBe("110");
    expect(compareRational(range.min, min)).toBeLessThanOrEqual(0);
    expect(compareRational(range.max, max)).toBeGreaterThanOrEqual(0);
    expect(formatRational(interpolateLevel(range.min, range.max, 333))).toBe("831/50");
    expect(levelPosition(interpolateLevel(range.min, range.max, 333), range.min, range.max)).toBe(333);
  });

  it("correctly floors negative fractional bounds and encloses positive fractions", () => {
    const range = teachingLevelRange(rational(-1n, 3n), rational(2n, 3n));
    expect(formatRational(range.min)).toBe("-2/5");
    expect(formatRational(range.max)).toBe("7/10");
  });

  it("preserves tiny nonzero teaching ranges using exact powers of ten", () => {
    const d = 10n ** 400n;
    const range = teachingLevelRange(rational(0n), rational(23n, d));
    expect(compareRational(range.max, rational(23n, d))).toBe(0);
    const middle = interpolateLevel(range.min, range.max, 500);
    expect(compareRational(middle, rational(23n, 2n*d))).toBe(0);
    expect(levelPosition(middle, range.min, range.max)).toBe(500);
  });

  it("keeps a constant range unchanged", () => {
    const value = rational(7n, 3n);
    expect(teachingLevelRange(value, value)).toEqual({ min: value, max: value });
  });

  it("keeps the published two-products slider regression concise", () => {
    const result = solveLinearProgram("P=3x+2y", "max", ["x+y≤8", "2x+y≤12", "x≥0", "y≥0"]);
    const raw = objectiveLevelRange(result.objective!, result.variables, result.bounds);
    const range = teachingLevelRange(raw.min, raw.max);
    expect(formatRational(range.min)).toBe("0");
    expect(formatRational(range.max)).toBe("54");
    expect(formatRational(interpolateLevel(range.min, range.max, 1))).toBe("27/500");
    expect(formatRational(result.optimum!.value)).toBe("20");
  });

  it("does not round an explicitly entered exact level to a slider step", () => {
    const exact = parseRational("17/3")!;
    const range = teachingLevelRange(rational(0n), parseRational("81.000000000000015")!);
    levelPosition(exact, range.min, range.max);
    expect(formatRational(exact)).toBe("17/3");
  });
});

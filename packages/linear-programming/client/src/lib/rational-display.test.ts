import { describe, expect, it } from "vitest";
import { parseObjective, parseRational, rational, rationalToNumber } from "./linear-programming";
import { objectiveLineNumbers } from "./objective-level";

describe("rational plotting conversion", () => {
  it("converts a finite ratio of huge BigInts without NaN", () => {
    const d = 10n ** 310n;
    expect(rationalToNumber(rational(d + 1n, d + 3n))).toBeCloseTo(1, 14);
    expect(rationalToNumber(rational(-d - 1n, d + 3n))).toBeCloseTo(-1, 14);
  });

  it("scales exponents without premature overflow or underflow", () => {
    expect(rationalToNumber(rational(10n ** 400n + 1n, 10n ** 402n + 1n))).toBeCloseTo(0.01, 14);
    expect(rationalToNumber(rational(9n * 10n ** 309n, 100n))).toBe(9e307);
    expect(rationalToNumber(rational(10n ** 310n, 10n ** 308n + 1n))).toBeCloseTo(100, 12);
    expect(rationalToNumber(rational(0n, 10n ** 400n))).toBe(0);
  });

  it("draws a huge finite level fraction at its true numerical position", () => {
    const d = 10n ** 310n;
    const expression = parseObjective("P=x+y")!;
    const level = parseRational(`${d + 1n}/${d + 3n}`)!;
    expect(objectiveLineNumbers(expression, ["x", "y"], level)).toEqual({ a: 1, b: 1, rhs: 1 });
  });

  it("normalizes distinct tiny coefficients without Infinity/Infinity", () => {
    const d = 10n ** 400n;
    const expression = parseObjective(`P=1/${d}x+1/${d + 1n}y`)!;
    const line = objectiveLineNumbers(expression, ["x", "y"], rational(0n))!;
    expect(line.a).toBe(1);
    expect(line.b).toBeCloseTo(1, 14);
    expect(line.rhs).toBe(0);
  });
});

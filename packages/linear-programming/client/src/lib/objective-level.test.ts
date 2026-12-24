import { describe, expect, it } from "vitest";
import {
  evaluateExpression,
  formatRational,
  parseLinearSide,
  pointText,
  rational,
  type LinearExpression,
} from "./linear-programming";
import {
  interpolateLevel,
  levelPosition,
  objectiveIntercepts,
  objectiveLevelRange,
  objectiveLineNumbers,
  plotRational,
} from "./objective-level";

const variables: [string, string] = ["x", "y"];

function expression(input: string): LinearExpression {
  const parsed = parseLinearSide(input);
  if (!parsed) throw new Error(`Invalid test expression: ${input}`);
  return parsed;
}

function interceptText(input: string, level: number, names: [string, string] = variables) {
  return objectiveIntercepts(expression(input), names, plotRational(level)).map(({ axis, point }) => ({
    axis,
    point: pointText(point),
  }));
}

describe("plotRational", () => {
  it.each([
    [0, "0"],
    [-0, "0"],
    [0.1, "1/10"],
    [-12.125, "-97/8"],
    [0.30000000000000004, "7500000000000001/25000000000000000"],
    [1e-7, "1/10000000"],
    [-1.25e-7, "-1/8000000"],
    [1.234e21, "1234000000000000000000"],
    [Number.MAX_VALUE, `17976931348623157${"0".repeat(292)}`],
  ])("preserves the decimal representation of %s", (value, expected) => {
    expect(formatRational(plotRational(value))).toBe(expected);
  });

  it("preserves the smallest positive scientific decimal without rounding it to zero", () => {
    expect(plotRational(Number.MIN_VALUE)).toEqual(rational(5n, 10n ** 324n));
  });

  it.each([NaN, Infinity, -Infinity])("rejects nonfinite value %s", value => {
    expect(() => plotRational(value)).toThrow(RangeError);
  });
});

describe("objectiveLevelRange", () => {
  it("evaluates all four corners with mixed signs, negative bounds and a constant", () => {
    const range = objectiveLevelRange(expression("-2x + 3y + 5"), variables, {
      minX: -4, maxX: -1, minY: -3, maxY: -0.5,
    });
    expect(formatRational(range.min)).toBe("-2");
    expect(formatRational(range.max)).toBe("23/2");
  });

  it("keeps fractional coefficients and decimal window coordinates exact", () => {
    const range = objectiveLevelRange(expression("1/3x - 2/5y + 7/6"), variables, {
      minX: -1.25, maxX: 0.2, minY: -0.3, maxY: 2.5,
    });
    expect(formatRational(range.min)).toBe("-1/4");
    expect(formatRational(range.max)).toBe("203/150");
  });

  it("uses the supplied Greek variable order", () => {
    const range = objectiveLevelRange(expression("2α - β + 1"), ["β", "α"], {
      minX: -2, maxX: 3, minY: -1, maxY: 2,
    });
    expect(range).toEqual({ min: rational(-4n), max: rational(7n) });
  });

  it.each([
    ["2x + 1", "-3", "7"],
    ["-3y + 1", "-5", "4"],
    ["7/3", "7/3", "7/3"],
  ])("supports vertical, horizontal and constant objectives: %s", (input, min, max) => {
    const range = objectiveLevelRange(expression(input), variables, {
      minX: -2, maxX: 3, minY: -1, maxY: 2,
    });
    expect(formatRational(range.min)).toBe(min);
    expect(formatRational(range.max)).toBe(max);
  });

  it("preserves scientific window bounds and tiny coefficients", () => {
    const range = objectiveLevelRange(expression("0.0000000001x + 2"), variables, {
      minX: -1e-7, maxX: 2e-7, minY: -1, maxY: 1,
    });
    expect(range.min).toEqual(rational(2n * 10n ** 17n - 1n, 10n ** 17n));
    expect(range.max).toEqual(rational(2n * 10n ** 17n + 2n, 10n ** 17n));
  });

  it("rejects nonfinite bounds instead of deriving a mathematical range", () => {
    expect(() => objectiveLevelRange(expression("x + y"), variables, {
      minX: -Infinity, maxX: 1, minY: 0, maxY: 1,
    })).toThrow(RangeError);
  });
});

describe("slider levels", () => {
  const min = rational(-1n, 3n);
  const max = rational(7n, 6n);

  it("interpolates an exact fraction without decimal rounding", () => {
    expect(interpolateLevel(min, max, 123)).toEqual(rational(-893n, 6000n));
    expect(interpolateLevel(min, max, 500)).toEqual(rational(5n, 12n));
  });

  it.each([
    [-Infinity, 0], [-100, 0], [0, 0], [122.49, 122], [122.5, 123],
    [1000, 1000], [1001, 1000], [Infinity, 1000],
  ])("rounds and clamps step %s to %s", (step, position) => {
    expect(interpolateLevel(min, max, step)).toEqual(interpolateLevel(min, max, position));
    expect(levelPosition(interpolateLevel(min, max, step), min, max)).toBe(position);
  });

  it("round-trips every default slider position exactly", () => {
    for (let step = 0; step <= 1000; step += 1) {
      expect(levelPosition(interpolateLevel(min, max, step), min, max)).toBe(step);
    }
  });

  it("supports a custom total and nearest-integer ties", () => {
    expect(interpolateLevel(rational(0n), rational(1n), 1, 3)).toEqual(rational(1n, 3n));
    expect(levelPosition(rational(1n, 2n), rational(0n), rational(1n), 3)).toBe(2);
    expect(levelPosition(rational(499n, 1000n), rational(0n), rational(1n), 3)).toBe(1);
  });

  it("clamps positions outside the range and handles a collapsed range", () => {
    expect(levelPosition(rational(-10n), min, max)).toBe(0);
    expect(levelPosition(rational(10n), min, max)).toBe(1000);
    expect(levelPosition(min, min, max)).toBe(0);
    expect(levelPosition(max, min, max)).toBe(1000);
    expect(levelPosition(rational(10n), min, min)).toBe(0);
    expect(interpolateLevel(min, min, 999)).toEqual(min);
  });

  it("does not overflow when rational slider operands exceed floating-point range", () => {
    const denominator = 10n ** 400n;
    const tinyMax = rational(1n, denominator);
    expect(interpolateLevel(rational(0n), tinyMax, 125)).toEqual(rational(1n, 8n * denominator));
    expect(levelPosition(rational(1n, 2n * denominator), rational(0n), tinyMax)).toBe(500);
    expect(levelPosition(rational(denominator + 1n, 2n * denominator), rational(0n), rational(1n))).toBe(500);
  });

  it.each([0, -1, 2.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1])("rejects invalid total %s", total => {
    expect(() => interpolateLevel(min, max, 1, total)).toThrow(RangeError);
    expect(() => levelPosition(min, min, max, total)).toThrow(RangeError);
  });

  it("rejects a NaN step", () => {
    expect(() => interpolateLevel(min, max, NaN)).toThrow(RangeError);
  });
});

describe("objectiveIntercepts", () => {
  it.each([
    ["2x + 3y + 5", 11, [{ axis: "x", point: "(3, 0)" }, { axis: "y", point: "(0, 2)" }]],
    ["-2x - 3y + 5", 11, [{ axis: "x", point: "(-3, 0)" }, { axis: "y", point: "(0, -2)" }]],
    ["2x - 3y + 5", 11, [{ axis: "x", point: "(3, 0)" }, { axis: "y", point: "(0, -2)" }]],
    ["-2x + 5", 11, [{ axis: "x", point: "(-3, 0)" }]],
    ["3y + 5", 11, [{ axis: "y", point: "(0, 2)" }]],
    ["2x + 3y + 5", 5, [{ axis: "x", point: "(0, 0)" }, { axis: "y", point: "(0, 0)" }]],
    ["2x + 5", 5, [{ axis: "x", point: "(0, 0)" }]],
    ["3y + 5", 5, [{ axis: "y", point: "(0, 0)" }]],
    ["5", 5, []],
    ["5", 11, []],
  ])("returns only genuine axis intercepts for %s at level %s", (input, level, expected) => {
    expect(interceptText(input, level)).toEqual(expected);
  });

  it("preserves exact fractional intercepts and verifies the constant-inclusive level", () => {
    const objective = expression("2/3x - 3/4y + 1/6");
    const level = rational(5n, 6n);
    const intercepts = objectiveIntercepts(objective, variables, level);
    expect(intercepts.map(({ axis, point }) => ({ axis, point: pointText(point) }))).toEqual([
      { axis: "x", point: "(1, 0)" }, { axis: "y", point: "(0, -8/9)" },
    ]);
    expect(intercepts[0].point.x).toBe(1);
    expect(intercepts[1].point.y).toBeCloseTo(-8 / 9);
    for (const { point } of intercepts) expect(evaluateExpression(objective, point, variables)).toEqual(level);
  });

  it("maps Greek variables to the requested axes", () => {
    expect(interceptText("2α - 3β + 5", 11, ["β", "α"])).toEqual([
      { axis: "x", point: "(-2, 0)" }, { axis: "y", point: "(0, 3)" },
    ]);
  });

  it("does not discard an arbitrarily tiny nonzero coefficient", () => {
    const tiny = rational(1n, 10n ** 400n);
    const objective: LinearExpression = { coefficients: { x: tiny }, constant: rational(0n), variables: ["x"] };
    const intercepts = objectiveIntercepts(objective, variables, tiny);
    expect(intercepts.map(({ axis, point }) => ({ axis, point: pointText(point) }))).toEqual([
      { axis: "x", point: "(1, 0)" },
    ]);
  });
});

describe("objectiveLineNumbers", () => {
  it.each([
    ["2x + 4y + 5", 11, { a: 0.5, b: 1, rhs: 1.5 }],
    ["-4x + 2y + 5", 11, { a: -1, b: 0.5, rhs: 1.5 }],
    ["-2x - 4y + 5", 11, { a: -0.5, b: -1, rhs: 1.5 }],
    ["-2x + 5", 11, { a: -1, b: 0, rhs: 3 }],
    ["3y + 5", 11, { a: 0, b: 1, rhs: 2 }],
    ["2x + 4y + 5", 5, { a: 0.5, b: 1, rhs: 0 }],
    ["5", 5, null],
    ["5", 11, null],
    ["0x + 0y + 5", 11, null],
  ])("normalizes signs, axes and constants for %s", (input, level, expected) => {
    expect(objectiveLineNumbers(expression(input), variables, plotRational(level))).toEqual(expected);
  });

  it("normalizes fractional coefficients using their exact maximum", () => {
    const line = objectiveLineNumbers(expression("2/3x - 3/4y + 1/6"), variables, rational(5n, 6n));
    expect(line?.a).toBeCloseTo(8 / 9);
    expect(line?.b).toBe(-1);
    expect(line?.rhs).toBeCloseTo(8 / 9);
  });

  it("uses Greek variables in the supplied order", () => {
    expect(objectiveLineNumbers(expression("2α - 4β + 5"), ["β", "α"], rational(11n))).toEqual({
      a: -1, b: 0.5, rhs: 1.5,
    });
  });

  it("keeps tiny decimal coefficients above graphical thresholds by normalizing first", () => {
    expect(objectiveLineNumbers(expression("0.0000000001x - 0.0000000002y + 3"), variables,
      plotRational(3.0000000004))).toEqual({ a: 0.5, b: -1, rhs: 2 });
  });

  it("normalizes exact coefficients too small for Number before conversion", () => {
    const denominator = 10n ** 400n;
    const objective: LinearExpression = {
      coefficients: { x: rational(-1n, denominator), y: rational(2n, denominator) },
      constant: rational(7n), variables: ["x", "y"],
    };
    expect(objectiveLineNumbers(objective, variables, rational(7n * denominator + 3n, denominator)))
      .toEqual({ a: -0.5, b: 1, rhs: 1.5 });
  });
});

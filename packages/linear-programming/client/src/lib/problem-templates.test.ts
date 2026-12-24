import { describe, expect, it } from "vitest";
import {
  addRational,
  compareRational,
  formatRational,
  multiplyRational,
  parseConstraint,
  parseObjective,
  parseRational,
  pointText,
  rational,
  solveLinearProgram,
  type Optimisation,
  type ParsedConstraint,
  type Point,
  type Rational,
} from "./linear-programming";
import type { Locale } from "./locale";
import {
  classicPreset,
  problemTemplates,
  type TemplateCategory,
} from "./problem-templates";

interface ExpectedModel {
  id: string;
  category: TemplateCategory;
  discrete: boolean;
  objective: string;
  constraints: string[];
  optimisation: Optimisation;
  optimum: [x: string, y: string, value: string];
  vertices: Array<[x: string, y: string, value: string]>;
  // A non-negative linear combination of the indicated original inequalities
  // proves a global upper/lower objective bound without consulting the solver.
  certificate: Array<[constraintIndex: number, multiplier: string]>;
}

// Expected intersections and values are derived algebraically, not populated
// from solveLinearProgram. Each certificate is an independent extremum proof.
const expectedModels: ExpectedModel[] = [
  {
    id: "two-products",
    category: "profit",
    discrete: false,
    objective: "P = 3x + 2y",
    constraints: ["x + y ≤ 8", "2x + y ≤ 12", "x ≥ 0", "y ≥ 0"],
    optimisation: "max",
    optimum: ["4", "4", "20"],
    vertices: [
      ["0", "0", "0"],
      ["6", "0", "18"],
      ["4", "4", "20"],
      ["0", "8", "16"],
    ],
    // (x+y) + (2x+y) <= 8+12.
    certificate: [
      [0, "1"],
      [1, "1"],
    ],
  },
  {
    id: "cost-threshold",
    category: "cost",
    discrete: false,
    objective: "C = 4x + 3y",
    constraints: [
      "x + y ≥ 6",
      "x + 2y ≥ 10",
      "x ≤ 8",
      "y ≤ 8",
      "x ≥ 0",
      "y ≥ 0",
    ],
    optimisation: "min",
    optimum: ["0", "6", "18"],
    vertices: [
      ["0", "6", "18"],
      ["0", "8", "24"],
      ["2", "4", "20"],
      ["8", "1", "35"],
      ["8", "8", "56"],
    ],
    // 3(x+y) + x >= 18+0; intersecting the two minima is not best.
    certificate: [
      [0, "3"],
      [4, "1"],
    ],
  },
  {
    id: "seating",
    category: "allocation",
    discrete: true,
    objective: "R = 4x + 3y",
    constraints: ["x + y ≤ 7", "2x + y ≤ 10", "x ≥ 0", "y ≥ 0"],
    optimisation: "max",
    optimum: ["3", "4", "24"],
    vertices: [
      ["0", "0", "0"],
      ["5", "0", "20"],
      ["3", "4", "24"],
      ["0", "7", "21"],
    ],
    // 2(x+y) + (2x+y) <= 14+10.
    certificate: [
      [0, "2"],
      [1, "1"],
    ],
  },
  {
    id: "production-mix",
    category: "profit",
    discrete: false,
    objective: "P = 5x + 4y",
    constraints: ["2x + y ≤ 9", "x + 2y ≤ 8", "x ≥ 0", "y ≥ 0"],
    optimisation: "max",
    optimum: ["10/3", "7/3", "26"],
    // 2x+y=9, x+2y=8 give x=10/3, y=7/3 by elimination.
    vertices: [
      ["0", "0", "0"],
      ["9/2", "0", "45/2"],
      ["10/3", "7/3", "26"],
      ["0", "4", "16"],
    ],
    // 2(2x+y) + (x+2y) <= 18+8.
    certificate: [
      [0, "2"],
      [1, "1"],
    ],
  },
  {
    id: "minimum-orders",
    category: "profit",
    discrete: true,
    objective: "P = 5x + 6y",
    constraints: ["x ≥ 2", "y ≥ 1", "x + 2y ≤ 12", "x ≤ 6", "x ≥ 0", "y ≥ 0"],
    optimisation: "max",
    optimum: ["6", "3", "48"],
    vertices: [
      ["2", "1", "16"],
      ["6", "1", "36"],
      ["6", "3", "48"],
      ["2", "5", "40"],
    ],
    // 3(x+2y) + 2x <= 36+12.
    certificate: [
      [2, "3"],
      [3, "2"],
    ],
  },
  {
    id: "nutrition-blend",
    category: "cost",
    discrete: false,
    objective: "C = 2x + 3y",
    constraints: ["2x + y ≥ 7", "x + 3y ≥ 8", "x ≥ 0", "y ≥ 0"],
    optimisation: "min",
    optimum: ["13/5", "9/5", "53/5"],
    // 2x+y=7, x+3y=8 give x=13/5, y=9/5 by elimination.
    vertices: [
      ["0", "7", "21"],
      ["13/5", "9/5", "53/5"],
      ["8", "0", "16"],
    ],
    // (3/5)(2x+y) + (4/5)(x+3y) >= 21/5+32/5.
    certificate: [
      [0, "3/5"],
      [1, "4/5"],
    ],
  },
  {
    id: "sales-ratio",
    category: "profit",
    discrete: true,
    objective: "P = 6x + 5y",
    constraints: ["x ≤ 2y", "x + y ≤ 6", "y ≤ 4", "x ≥ 0", "y ≥ 0"],
    optimisation: "max",
    optimum: ["4", "2", "34"],
    vertices: [
      ["0", "0", "0"],
      ["0", "4", "20"],
      ["2", "4", "32"],
      ["4", "2", "34"],
    ],
    // (1/3)(x-2y) + (17/3)(x+y) <= 0+34.
    certificate: [
      [0, "1/3"],
      [1, "17/3"],
    ],
  },
];

const locales: Locale[] = ["zh-HK", "en"];
const zero = rational(0n);

function exact(value: string): Rational {
  const parsed = parseRational(value);
  if (!parsed) throw new Error(`Invalid expected rational: ${value}`);
  return parsed;
}

function parseAll(
  inputs: string[],
  locale: Locale = "zh-HK"
): ParsedConstraint[] {
  return inputs.map(input => {
    const parsed = parseConstraint(input, locale);
    expect(parsed, input).not.toHaveProperty("error");
    if ("error" in parsed) throw new Error(parsed.error);
    return parsed;
  });
}

function point(x: string, y: string): Point {
  const exactX = exact(x);
  const exactY = exact(y);
  return {
    x: Number(exactX.numerator) / Number(exactX.denominator),
    y: Number(exactY.numerator) / Number(exactY.denominator),
    exactX,
    exactY,
  };
}

function linearValue(
  coefficients: Record<string, Rational>,
  p: Point
): Rational {
  return addRational(
    multiplyRational(coefficients.x ?? zero, p.exactX),
    multiplyRational(coefficients.y ?? zero, p.exactY)
  );
}

function numbersIn(text: string): string[] {
  return text.match(/\d+(?:\.\d+)?(?:\/\d+)?/g) ?? [];
}

function copyStrings(copy: (typeof classicPreset.copy)[Locale]): string[] {
  return [
    copy.title,
    copy.subtitle,
    copy.scenario,
    ...copy.variables,
    ...copy.constraintReasons,
    copy.teachingNote,
  ];
}

// Exhaustive integer domains justified independently from the story limits:
// seating: 2x+y<=10 gives x<=5, x+y<=7 gives y<=7;
// minimum-orders: x<=6 and x+2y<=12, x>=0 give y<=6;
// sales-ratio: x+y<=6 gives x<=6, and y<=4 is explicit.
// Predicates and objectives below are deliberately not taken from core parsing
// or solver output, so enumeration is an independent whole-unit cross-check.
const integerChecks = [
  {
    id: "seating",
    maxX: 5,
    maxY: 7,
    feasible: (x: number, y: number) => x + y <= 7 && 2 * x + y <= 10,
    value: (x: number, y: number) => 4 * x + 3 * y,
    optimum: [3, 4],
    bestValue: 24,
  },
  {
    id: "minimum-orders",
    maxX: 6,
    maxY: 6,
    feasible: (x: number, y: number) =>
      x >= 2 && y >= 1 && x + 2 * y <= 12 && x <= 6,
    value: (x: number, y: number) => 5 * x + 6 * y,
    optimum: [6, 3],
    bestValue: 48,
  },
  {
    id: "sales-ratio",
    maxX: 6,
    maxY: 4,
    feasible: (x: number, y: number) => x <= 2 * y && x + y <= 6 && y <= 4,
    value: (x: number, y: number) => 6 * x + 5 * y,
    optimum: [4, 2],
    bestValue: 34,
  },
];

describe("problemTemplates", () => {
  it("contains exactly the three original models and four distinct additions", () => {
    expect(problemTemplates.map(template => template.id)).toEqual(
      expectedModels.map(model => model.id)
    );
    expect(problemTemplates).toHaveLength(7);
    expect(new Set(problemTemplates.map(template => template.id)).size).toBe(7);
    expect(classicPreset).toBe(problemTemplates[0]);
    expect(
      new Set(expectedModels.map(model => model.optimum.slice(0, 2).join(",")))
        .size
    ).toBe(7);
    expect(new Set(expectedModels.map(model => model.optimum[2])).size).toBe(7);
    expect(
      problemTemplates
        .filter(template => template.discrete)
        .map(template => template.id)
    ).toEqual(integerChecks.map(check => check.id));
  });

  for (const expected of expectedModels) {
    describe(expected.id, () => {
      it("preserves its intended model, category and unit semantics", () => {
        const template = problemTemplates.find(
          item => item.id === expected.id
        )!;
        expect(template).toMatchObject({
          id: expected.id,
          category: expected.category,
          discrete: expected.discrete,
          objective: expected.objective,
          constraints: expected.constraints,
          optimisation: expected.optimisation,
        });
        expect(Object.keys(template.copy).sort()).toEqual(["en", "zh-HK"]);
        expect(template.constraints).toContain("x ≥ 0");
        expect(template.constraints).toContain("y ≥ 0");
        expect(template.constraints.slice(-2)).toEqual(["x ≥ 0", "y ≥ 0"]);
      });

      it("has complete bilingual copy, aligned reasons, matching numbers and honest model notes", () => {
        const template = problemTemplates.find(
          item => item.id === expected.id
        )!;
        for (const locale of locales) {
          const copy = template.copy[locale];
          expect(Object.keys(copy).sort()).toEqual([
            "constraintReasons",
            "scenario",
            "subtitle",
            "teachingNote",
            "title",
            "variables",
          ]);
          expect(copy.variables).toHaveLength(2);
          expect(copy.variables[0]).not.toBe(copy.variables[1]);
          expect(
            copy.variables.every(variable => !/^[xy]\s*[=:]/i.test(variable))
          ).toBe(true);
          expect(copy.constraintReasons).toHaveLength(
            template.constraints.length
          );
          for (const text of copyStrings(copy))
            expect(text.trim().length).toBeGreaterThan(0);
          expect(copy.subtitle).toContain(
            locale === "en" ? "Original DSE-style" : "原創 DSE 風格"
          );
          expect(copy.teachingNote).toContain(
            locale === "en" ? "continuous model" : "連續模型"
          );
          if (template.discrete) {
            expect(copy.scenario).toContain(
              locale === "en" ? "non-negative integers" : "非負整數"
            );
            expect(copy.teachingNote).toContain(
              locale === "en" ? "optimum is integral" : "最優點剛好是整數"
            );
            expect(copy.teachingNote).toContain(
              locale === "en"
                ? "do not simply round fractional vertices"
                : "分數頂點不可隨便四捨五入"
            );
          }
        }
        const zhStrings = copyStrings(template.copy["zh-HK"]);
        const enStrings = copyStrings(template.copy.en);
        expect(zhStrings.map(numbersIn)).toEqual(enStrings.map(numbersIn));
        expect(zhStrings.join(" ")).not.toMatch(/[总产时数]/);
        if (
          ["two-products", "production-mix", "nutrition-blend"].includes(
            template.id
          )
        ) {
          for (const locale of locales)
            expect(
              template.copy[locale].variables.every(variable =>
                variable.includes("kg")
              )
            ).toBe(true);
        }
      });

      for (const locale of locales) {
        it(`parses every input and returns the exact hand-derived optimum (${locale})`, () => {
          const template = problemTemplates.find(
            item => item.id === expected.id
          )!;
          const parsedConstraints = parseAll(template.constraints, locale);
          expect(parsedConstraints).toHaveLength(template.constraints.length);
          const objective = parseObjective(template.objective);
          expect(objective).not.toBeNull();
          expect(objective?.variables).toEqual(["x", "y"]);
          for (const constraint of parsedConstraints) {
            expect(
              constraint.variables.every(
                variable => variable === "x" || variable === "y"
              )
            ).toBe(true);
          }
          const result = solveLinearProgram(
            template.objective,
            template.optimisation,
            template.constraints,
            locale
          );
          expect(result.errors).toEqual([]);
          expect(result.isReady).toBe(true);
          expect(result.isFeasible).toBe(true);
          expect(result.objectiveUnbounded).toBe(false);
          expect(result.optimum).not.toBeNull();
          const optimum = result.optimum!;
          expect(pointText(optimum.point)).toBe(
            `(${expected.optimum[0]}, ${expected.optimum[1]})`
          );
          expect(formatRational(optimum.value)).toBe(expected.optimum[2]);
          expect(optimum.multiple).toBe(false);
          expect(optimum.optimalPoints).toHaveLength(1);
          expect(result.vertices.map(pointText).sort()).toEqual(
            expected.vertices.map(([x, y]) => `(${x}, ${y})`).sort()
          );
          if (template.discrete) {
            expect(optimum.point.exactX.denominator).toBe(1n);
            expect(optimum.point.exactY.denominator).toBe(1n);
          }
        });
      }

      it("independently proves a global extremum by an exact inequality certificate", () => {
        // No calls to solveLinearProgram in this test. Positive combinations
        // bound ALL feasible points, not only sampled points or solver vertices.
        const constraints = parseAll(expected.constraints);
        const objective = parseObjective(expected.objective)!;
        let sumX = zero;
        let sumY = zero;
        let bound = zero;
        for (const [index, weightText] of expected.certificate) {
          const weight = exact(weightText);
          const constraint = constraints[index];
          expect(compareRational(weight, zero)).toBe(1);
          expect(constraint.comparator).toBe(
            expected.optimisation === "max" ? "<=" : ">="
          );
          sumX = addRational(
            sumX,
            multiplyRational(weight, constraint.coefficients.x ?? zero)
          );
          sumY = addRational(
            sumY,
            multiplyRational(weight, constraint.coefficients.y ?? zero)
          );
          bound = addRational(bound, multiplyRational(weight, constraint.rhs));
        }
        expect(sumX).toEqual(objective.coefficients.x);
        expect(sumY).toEqual(objective.coefficients.y);
        expect(objective.constant).toEqual(zero);
        expect(formatRational(bound)).toBe(expected.optimum[2]);

        for (const [x, y, value] of expected.vertices) {
          const vertex = point(x, y);
          for (const constraint of constraints) {
            const comparison = compareRational(
              linearValue(constraint.coefficients, vertex),
              constraint.rhs
            );
            if (constraint.comparator === "<=")
              expect(comparison).toBeLessThanOrEqual(0);
            else expect(comparison).toBeGreaterThanOrEqual(0);
          }
          const evaluated = linearValue(objective.coefficients, vertex);
          expect(formatRational(evaluated)).toBe(value);
          const comparison = compareRational(evaluated, bound);
          if (expected.optimisation === "max")
            expect(comparison).toBeLessThanOrEqual(0);
          else expect(comparison).toBeGreaterThanOrEqual(0);
        }
        const optimum = point(expected.optimum[0], expected.optimum[1]);
        expect(linearValue(objective.coefficients, optimum)).toEqual(bound);
        expect(
          expected.vertices.filter(
            ([, , value]) => value === expected.optimum[2]
          )
        ).toEqual([expected.optimum]);
      });
    });
  }

  it("keeps the feed model unbounded without adding artificial upper bounds", () => {
    const template = problemTemplates.find(
      item => item.id === "nutrition-blend"
    )!;
    expect(template.constraints).toHaveLength(4);
    expect(
      parseAll(template.constraints).every(
        constraint => constraint.comparator === ">="
      )
    ).toBe(true);
    const result = solveLinearProgram(
      template.objective,
      template.optimisation,
      template.constraints
    );
    expect(result.hasRecessionDirection).toBe(true);
    expect(result.objectiveUnbounded).toBe(false);
    expect(result.optimum && formatRational(result.optimum.value)).toBe("53/5");
  });

  for (const check of integerChecks) {
    it(`exhaustively verifies the whole-unit optimum independently: ${check.id}`, () => {
      let best = -Infinity;
      let bestPoints: number[][] = [];
      let count = 0;
      for (let x = 0; x <= check.maxX; x += 1) {
        for (let y = 0; y <= check.maxY; y += 1) {
          if (!check.feasible(x, y)) continue;
          count += 1;
          const value = check.value(x, y);
          if (value > best) {
            best = value;
            bestPoints = [[x, y]];
          } else if (value === best) {
            bestPoints.push([x, y]);
          }
        }
      }
      expect(count).toBeGreaterThan(0);
      expect(best).toBe(check.bestValue);
      expect(bestPoints).toEqual([check.optimum]);
      const model = expectedModels.find(item => item.id === check.id)!;
      expect(check.optimum.map(String)).toEqual(model.optimum.slice(0, 2));
      expect(String(best)).toBe(model.optimum[2]);
    });
  }
});

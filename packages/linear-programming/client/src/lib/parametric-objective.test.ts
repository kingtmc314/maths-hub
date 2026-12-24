import { describe, expect, it } from "vitest";
import {
  addRational,
  evaluateExpression,
  formatRational,
  multiplyRational,
  parseObjective,
  parseRational,
  rational,
  rationalToNumber,
  solveLinearProgram,
  type Optimisation,
  type Point,
  type Rational,
  type SolveResult,
} from "./linear-programming";
import {
  evaluateAffine,
  evaluateParametricAtPoint,
  inverseExtremum,
  latexAffine,
  numericObjectiveInput,
  parseParametricObjective,
  type AffineValue,
  type ParametricObjective,
} from "./parametric-objective";

const ZERO = rational(0n);
const q = (input: string) => parseRational(input)!;
const affineText = (value: AffineValue) => [
  formatRational(value.slope),
  formatRational(value.intercept),
];
const model = (input: string, parameter = "a"): ParametricObjective => {
  const parsed = parseParametricObjective(input, parameter);
  if ("error" in parsed) throw new Error(parsed.error);
  return parsed;
};
const geometry = (
  objective: ParametricObjective,
  constraints: string[],
  optimisation: Optimisation = "max"
) =>
  solveLinearProgram(
    numericObjectiveInput(objective, ZERO),
    optimisation,
    constraints
  );
const triangle = ["x≥0", "y≥0", "x+y≤1"];
const symmetricSquare = ["x≥-1", "x≤1", "y≥-1", "y≤1"];
const point = (x: Rational, y: Rational): Point => ({
  exactX: x,
  exactY: y,
  x: rationalToNumber(x),
  y: rationalToNumber(y),
});

function expectPoints(
  objective: ParametricObjective,
  feasible: SolveResult,
  target: string,
  optimisation: Optimisation,
  expected: string[]
) {
  const result = inverseExtremum(objective, feasible, q(target), optimisation);
  expect(result.status).toBe("points");
  expect(result.values.map(formatRational)).toEqual(expected);
  expect(result.lower).toBeNull();
  expect(result.upper).toBeNull();
  expect(result.vertexValues).toHaveLength(feasible.vertices.length);
  return result;
}

describe("parseParametricObjective", () => {
  it("separates the default parameter from exactly two decision variables", () => {
    const parsed = parseParametricObjective("P=ax+2y");
    expect("error" in parsed).toBe(false);
    if ("error" in parsed) return;
    expect(parsed.parameter).toBe("a");
    expect(parsed.variables).toEqual(["x", "y"]);
    expect(parsed.name).toBe("P");
    expect(affineText(parsed.coefficients.x)).toEqual(["1", "0"]);
    expect(affineText(parsed.coefficients.y)).toEqual(["0", "2"]);
    expect(affineText(parsed.constant)).toEqual(["0", "0"]);
  });

  it("accepts affine coefficients and an affine constant", () => {
    const parsed = model("P=(a+1)x+(2-a)y+3a");
    expect(affineText(parsed.coefficients.x)).toEqual(["1", "1"]);
    expect(affineText(parsed.coefficients.y)).toEqual(["-1", "2"]);
    expect(affineText(parsed.constant)).toEqual(["3", "0"]);
  });

  it("preserves exact fractions, decimals, signed divisors, and constants", () => {
    const parsed = model("Q=(a/3-.125)x+(2.5-3a/4)y-a/6+7/8");
    expect(parsed.name).toBe("Q");
    expect(affineText(parsed.coefficients.x)).toEqual(["1/3", "-1/8"]);
    expect(affineText(parsed.coefficients.y)).toEqual(["-3/4", "5/2"]);
    expect(affineText(parsed.constant)).toEqual(["-1/6", "7/8"]);
    const signed = model("x/(-2)+a*y/(1/2)");
    expect(affineText(signed.coefficients.x)).toEqual(["0", "-1/2"]);
    expect(affineText(signed.coefficients.y)).toEqual(["2", "0"]);
  });

  it("expands safe products and grouped affine expressions", () => {
    const parsed = model("2(a+1)(x-y)+3a");
    expect(affineText(parsed.coefficients.x)).toEqual(["2", "2"]);
    expect(affineText(parsed.coefficients.y)).toEqual(["-2", "-2"]);
    expect(affineText(parsed.constant)).toEqual(["3", "0"]);
  });

  it("accepts Unicode minus, multiplication, and decimal commas", () => {
    const parsed = model("P = (a − 0,5) × x + 2 × y");
    expect(affineText(parsed.coefficients.x)).toEqual(["1", "-1/2"]);
    expect(affineText(parsed.coefficients.y)).toEqual(["0", "2"]);
  });

  it("normalises uppercase Latin letters consistently with the numeric parser", () => {
    const parsed = model("Q=(T+1)B+2C", "T");
    expect(parsed.parameter).toBe("t");
    expect(parsed.variables).toEqual(["b", "c"]);
  });

  it("supports a custom parameter and custom Latin decision variables", () => {
    const parsed = model("R=(t+1)b+(2-t)c+3t", "t");
    expect(parsed.variables).toEqual(["b", "c"]);
    expect(parsed.parameter).toBe("t");
    expect(affineText(parsed.constant)).toEqual(["3", "0"]);
  });

  it("supports Greek decision variables in mathematical alphabet order", () => {
    const parsed = model("P=(a+1)θ+(2-a)η");
    expect(parsed.variables).toEqual(["η", "θ"]);
    expect(affineText(parsed.coefficients.η)).toEqual(["-1", "2"]);
  });

  it("supports Greek parameters and LaTeX Greek commands", () => {
    const parsed = model(
      "P=(\\alpha+1)\\beta+(2-\\alpha)\\gamma+3\\alpha",
      "\\alpha"
    );
    expect(parsed.parameter).toBe("α");
    expect(parsed.variables).toEqual(["β", "γ"]);
    expect(affineText(parsed.coefficients.β)).toEqual(["1", "1"]);
    expect(affineText(parsed.coefficients.γ)).toEqual(["-1", "2"]);
  });

  it("keeps explicitly zero and cancelled decision coefficients", () => {
    const parsed = model("P=(a-a)x+(2-2)y+3a");
    expect(parsed.variables).toEqual(["x", "y"]);
    expect(Object.keys(parsed.coefficients)).toEqual(["x", "y"]);
    expect(affineText(parsed.coefficients.x)).toEqual(["0", "0"]);
    expect(affineText(parsed.coefficients.y)).toEqual(["0", "0"]);
  });

  it("allows a parameter-independent objective and a constant with explicit zero axes", () => {
    expect(affineText(model("P=x+y").constant)).toEqual(["0", "0"]);
    expect(affineText(model("P=0x+0y+5").constant)).toEqual(["0", "5"]);
  });

  it.each([
    "",
    "P=",
    "=x+y",
    "P==x+y",
    "total=x+y",
    "P=x+y=2",
    "P=(a+1x+2y",
    "P=(a+1)x+2y)",
    "P=()x+y",
    "P=x+",
    "P=x**y",
    "P=1..2x+y",
    "P=1 2x+y",
    "P=.x+y",
    "P=1e3x+y",
    "P=x;y",
    "P=Math.random()+x+y",
    "P=alert(1)+x+y",
    "P=\\unknown x+y",
    "P=x≤y",
  ])("rejects malformed or non-mathematical input: %s", input => {
    expect(parseParametricObjective(input, "a")).toHaveProperty("error");
  });

  it.each([
    "P=a*a*x+y",
    "P=a^2*x+y",
    "P=axx+y",
    "P=xy+a",
    "P=(x+y)(x-y)",
    "P=(a+1)(a-1)x+y",
    "P=0*a*a*x+y",
    "P=(a-a)*a*x+y",
    "P=xy-xy+x+y",
  ])(
    "rejects nonlinear terms even if cancelled or multiplied by zero: %s",
    input => {
      expect(parseParametricObjective(input, "a")).toHaveProperty("error");
    }
  );

  it.each([
    "P=x/a+y",
    "P=x/(a+1)+y",
    "P=x/(a-a+1)+y",
    "P=x/(2a)+y",
    "P=x/y+y",
    "P=x/(y-y+1)+y",
    "P=x/0+y",
    "P=x/(2-2)+y",
  ])("rejects parameter/variable/zero denominators: %s", input => {
    expect(parseParametricObjective(input, "a", "en")).toEqual({
      error:
        "Denominators must be nonzero numeric constants, not parameters or decision variables.",
    });
  });

  it.each(["P=ax+by", "P=(a+b)x+2y", "P=ax+y+z", "P=0z+ax+y"])(
    "rejects multiple parameters or excess decision variables: %s",
    input => {
      expect(parseParametricObjective(input, "a")).toHaveProperty("error");
    }
  );

  it.each(["", "aa", "1", "a+1", "?", "αβ"])(
    "rejects invalid parameter declarations: %s",
    parameter => {
      expect(
        parseParametricObjective("P=ax+y", parameter, "en")
      ).toHaveProperty("error");
    }
  );

  it("reports locale-appropriate errors", () => {
    const english = parseParametricObjective("P=x/a+y", "a", "en");
    const chinese = parseParametricObjective("P=x/a+y", "a", "zh-HK");
    expect("error" in english && english.error).toMatch(/Denominators/);
    expect("error" in chinese && chinese.error).toMatch(/分母/);
  });

  it("limits expression length and nesting without unsafe execution", () => {
    expect(
      parseParametricObjective(`P=${" ".repeat(10001)}x+y`, "a", "en")
    ).toHaveProperty("error");
    expect(
      parseParametricObjective(
        `P=${"(".repeat(65)}x+y${")".repeat(65)}`,
        "a",
        "en"
      )
    ).toHaveProperty("error");
    expect(
      parseParametricObjective(`P=x+y${"+0".repeat(1100)}`, "a", "en")
    ).toHaveProperty("error");
  });
});

describe("numericObjectiveInput and exact evaluation", () => {
  it.each(["-2", "-1", "0", "2", "1/3"])(
    "round-trips all signed coefficients at a=%s",
    parameterValue => {
      const objective = model("P=(a+1)x+(2-a)y+3a");
      const value = q(parameterValue);
      const input = numericObjectiveInput(objective, value);
      expect(input).not.toMatch(/\+\s*-/);
      expect(input).not.toMatch(/-\s*-/);
      const parsed = parseObjective(input)!;
      expect(parsed.variables).toEqual(["x", "y"]);
      for (const variable of objective.variables) {
        expect(parsed.coefficients[variable] ?? ZERO).toEqual(
          evaluateAffine(objective.coefficients[variable], value)
        );
      }
      expect(parsed.constant).toEqual(
        evaluateAffine(objective.constant, value)
      );
    }
  );

  it("retains both decision variables even when every numeric coefficient is zero", () => {
    const objective = model("P=a*y+a*x");
    const input = numericObjectiveInput(objective, ZERO);
    expect(input).toBe("P = 0x + 0y");
    const solved = solveLinearProgram(input, "max", ["x+y≤1", "x≥0"]);
    expect(solved.isReady).toBe(true);
    expect(solved.variables).toEqual(["x", "y"]);
    expect(parseObjective(input)!.variables).toEqual(["x", "y"]);
  });

  it("never changes the axis order when equivalent objective terms are reordered or vanish", () => {
    const first = model("P=(a+1)y+(a-2)x");
    const second = model("P=(a-2)x+(a+1)y");
    for (const value of [q("-1"), q("2"), ZERO]) {
      const one = geometry(first, triangle);
      const two = geometry(second, [...triangle].reverse());
      expect(first.variables).toEqual(second.variables);
      expect(numericObjectiveInput(first, value)).toBe(
        numericObjectiveInput(second, value)
      );
      expect(one.variables).toEqual(["x", "y"]);
      expect(two.variables).toEqual(["x", "y"]);
    }
  });

  it("evaluates a point with exact fractional coordinates and constants", () => {
    const objective = model("P=(a/3-1/8)x+(5/2-3a/4)y-a/6+7/8");
    const atPoint = point(q("-2/3"), q("7/5"));
    const affine = evaluateParametricAtPoint(objective, atPoint, ["x", "y"]);
    for (const value of [q("-4/7"), ZERO, q("3/2")]) {
      const numeric = parseObjective(numericObjectiveInput(objective, value))!;
      expect(evaluateAffine(affine, value)).toEqual(
        evaluateExpression(numeric, atPoint, ["x", "y"])
      );
    }
  });

  it("uses the caller's coordinate axis names without reordering a point", () => {
    const objective = model("P=(a+1)y+2x");
    const atPoint = point(q("3"), q("7"));
    const affine = evaluateParametricAtPoint(objective, atPoint, ["y", "x"]);
    expect(affine.slope).toEqual(q("3"));
    expect(affine.intercept).toEqual(
      addRational(q("3"), multiplyRational(q("2"), q("7")))
    );
  });

  it("round-trips Greek parameter and decision-variable names", () => {
    const objective = model("P=(α+1)β+(2-α)γ", "α");
    const solved = solveLinearProgram(
      numericObjectiveInput(objective, q("-1")),
      "max",
      ["β≥0", "γ≥0", "β+γ≤1"]
    );
    expect(solved.isReady).toBe(true);
    expect(solved.variables).toEqual(["β", "γ"]);
    expect(solved.objective!.variables).toEqual(["β", "γ"]);
  });
});

describe("latexAffine", () => {
  it.each([
    ["0", "0", "a", "0"],
    ["0", "-2/3", "a", "-\\frac{2}{3}"],
    ["1", "0", "a", "a"],
    ["-1", "0", "a", "-a"],
    ["1", "-2", "a", "a - 2"],
    ["-1", "3", "a", "-a + 3"],
    ["2/3", "-1/4", "α", "\\frac{2}{3}\\alpha - \\frac{1}{4}"],
    ["-2/3", "1/4", "θ", "-\\frac{2}{3}\\theta + \\frac{1}{4}"],
  ])(
    "formats slope %s and intercept %s exactly",
    (slope, intercept, parameter, expected) => {
      expect(
        latexAffine({ slope: q(slope), intercept: q(intercept) }, parameter)
      ).toBe(expected);
    }
  );
});

describe("inverseExtremum", () => {
  it("never disguises a Latin o parameter as Greek omicron in constraints", () => {
    const objective = model("P=ox", "o");
    const feasible = geometry(objective, ["x>=0", "x<=1", "o>=0", "o<=1"]);
    expect(feasible.constraints.some(constraint => constraint.variables.includes("o"))).toBe(true);
    expect(inverseExtremum(objective, feasible, q("5"), "max").status).toBe("invalid");
  });

  it("accepts Latin o as a decision variable without changing its identity", () => {
    const objective = model("P=ao+2y");
    const feasible = geometry(objective, ["o>=0", "o<=1", "y>=0", "y<=1"]);
    expect(feasible.variables).toEqual(["o", "y"]);
    expectPoints(objective, feasible, "5", "max", ["3"]);
  });

  it("keeps a Latin o parameter distinct from a Greek omicron decision variable", () => {
    const objective = model("P=oο+2y", "o");
    const feasible = geometry(objective, ["ο>=0", "ο<=1", "y>=0", "y<=1"]);
    expect(feasible.variables).toEqual(["y", "ο"]);
    expectPoints(objective, feasible, "5", "max", ["3"]);
  });

  it("completes an omitted zero-coefficient decision variable from constraints", () => {
    const objective = model("P=ax");
    expect(objective.variables).toEqual(["x"]);
    const feasible = geometry(objective, symmetricSquare);
    expect(feasible.variables).toEqual(["x", "y"]);
    expectPoints(objective, feasible, "1", "max", ["-1", "1"]);
  });

  it("solves a parameter-dependent constant using decision variables from constraints", () => {
    const objective = model("P=a+5");
    expect(objective.variables).toEqual([]);
    expectPoints(objective, geometry(objective, triangle), "20", "max", ["15"]);
  });

  it("keeps a pure constant target independent of all real parameter values", () => {
    const objective = model("P=5");
    expect(inverseExtremum(objective, geometry(objective, triangle), q("5"), "min").status).toBe("all");
  });

  it("still requires two decision variables across the complete model", () => {
    const objective = model("P=ax");
    const feasible = geometry(objective, ["x>=0", "x<=1"]);
    expect(inverseExtremum(objective, feasible, q("1"), "max").status).toBe("invalid");
  });

  it("finds a unique maximum parameter", () => {
    const objective = model("P=ax+2y");
    const feasible = geometry(objective, ["x≥0", "x≤1", "y≥0", "y≤1"]);
    expectPoints(objective, feasible, "5", "max", ["3"]);
  });

  it("finds a unique minimum parameter with a negative target", () => {
    const objective = model("P=ax+2y");
    const feasible = geometry(objective, ["x≥0", "x≤1", "y≥0", "y≤1"], "min");
    expectPoints(objective, feasible, "-3", "min", ["-3"]);
  });

  it.each(["max", "min"] as const)(
    "finds two distinct exact parameter values for %s",
    optimisation => {
      const objective = model("P=ax+0y");
      const feasible = geometry(objective, symmetricSquare, optimisation);
      expectPoints(
        objective,
        feasible,
        optimisation === "max" ? "1" : "-1",
        optimisation,
        ["-1", "1"]
      );
    }
  );

  it.each(["max", "min"] as const)(
    "returns no solution outside the attainable %s range",
    optimisation => {
      const objective = model("P=ax+0y");
      const result = inverseExtremum(
        objective,
        geometry(objective, symmetricSquare, optimisation),
        q(optimisation === "max" ? "-1" : "1"),
        optimisation
      );
      expect(result.status).toBe("none");
      expect(result.values).toEqual([]);
      expect(result.vertexValues).toHaveLength(4);
    }
  );

  it("returns a bounded closed interval when a vertex is identically the target", () => {
    const objective = model("P=ax+(-a-1)y");
    const result = inverseExtremum(
      objective,
      geometry(objective, triangle),
      ZERO,
      "max"
    );
    expect(result.status).toBe("interval");
    expect(result.lower).toEqual(q("-1"));
    expect(result.upper).toEqual(ZERO);
    expect(result.values).toEqual([]);
  });

  it("uses the opposite vertex inequalities for a minimum interval", () => {
    const objective = model("P=ax+(1-a)y");
    const result = inverseExtremum(
      objective,
      geometry(objective, triangle, "min"),
      ZERO,
      "min"
    );
    expect(result.status).toBe("interval");
    expect(result.lower).toEqual(ZERO);
    expect(result.upper).toEqual(q("1"));
  });

  it.each(["max", "min"] as const)(
    "returns a closed half-line for %s, not a fabricated point",
    optimisation => {
      const objective = model("P=ax+0y");
      const result = inverseExtremum(
        objective,
        geometry(objective, triangle, optimisation),
        ZERO,
        optimisation
      );
      expect(result.status).toBe("interval");
      expect(result.lower).toEqual(optimisation === "max" ? null : ZERO);
      expect(result.upper).toEqual(optimisation === "max" ? ZERO : null);
    }
  );

  it("handles a positive half-line from a negative slope", () => {
    const objective = model("P=-ax+0y");
    const result = inverseExtremum(
      objective,
      geometry(objective, triangle),
      ZERO,
      "max"
    );
    expect(result.status).toBe("interval");
    expect(result.lower).toEqual(ZERO);
    expect(result.upper).toBeNull();
  });

  it("turns a collapsed interval with a constant equality into one point", () => {
    const objective = model("P=ax-ay");
    expectPoints(objective, geometry(objective, triangle), "0", "max", ["0"]);
  });

  it("deduplicates simultaneous nonconstant equalities", () => {
    const objective = model("P=ax+0y");
    expectPoints(objective, geometry(objective, symmetricSquare), "0", "max", [
      "0",
    ]);
  });

  it.each(["max", "min"] as const)(
    "returns all parameters for an identically constant %s",
    optimisation => {
      const objective = model("P=0x+0y+5/7");
      const result = inverseExtremum(
        objective,
        geometry(objective, triangle, optimisation),
        q("5/7"),
        optimisation
      );
      expect(result.status).toBe("all");
      expect(result.values).toEqual([]);
      expect(result.lower).toBeNull();
      expect(result.upper).toBeNull();
    }
  );

  it.each(["max", "min"] as const)(
    "requires an equality even if every constant vertex meets the %s inequality",
    optimisation => {
      const objective = model("P=0x+0y+1");
      const result = inverseExtremum(
        objective,
        geometry(objective, triangle, optimisation),
        q(optimisation === "max" ? "2" : "0"),
        optimisation
      );
      expect(result.status).toBe("none");
    }
  );

  it("rejects a violating constant vertex even if another vertex supplies equality", () => {
    const objective = model("P=ax+2y");
    expect(
      inverseExtremum(objective, geometry(objective, triangle), q("1"), "max")
        .status
    ).toBe("none");
  });

  it("returns none for an empty parameter interval despite a constant equality", () => {
    const objective = model("P=ax+(-a-1)y");
    expect(
      inverseExtremum(
        objective,
        geometry(objective, triangle, "min"),
        ZERO,
        "min"
      ).status
    ).toBe("none");
  });

  it("verifies equality candidates against every vertex, rejecting a non-extremal equality", () => {
    const objective = model("P=ax+2y");
    const feasible = geometry(objective, ["x≥0", "x≤1", "y≥0", "y≤1"]);
    // a=5 makes (1,0) equal 5, but (1,1) then has value 7.
    expectPoints(objective, feasible, "5", "max", ["3"]);
  });

  it("preserves exact fractional parameters and fractional geometry", () => {
    const objective = model("P=(a/2)x+0y");
    const feasible = geometry(objective, ["x≥-1/3", "x≤1/3", "y≥0", "y≤1/2"]);
    expectPoints(objective, feasible, "1/9", "max", ["-2/3", "2/3"]);
  });

  it("does not treat a tiny rational target or slope as zero", () => {
    const objective = model("P=0.0000000001ax+0y");
    expectPoints(
      objective,
      geometry(objective, symmetricSquare),
      "0.00000000001",
      "max",
      ["-1/10", "1/10"]
    );
    const ordinary = model("P=ax+0y");
    expectPoints(
      ordinary,
      geometry(ordinary, symmetricSquare),
      "0.0000000001",
      "max",
      ["-1/10000000000", "1/10000000000"]
    );
  });

  it("keeps endpoints of an arbitrarily narrow parameter interval distinct", () => {
    const objective = model("P=ax+(0.0000000001-a)y");
    const result = inverseExtremum(
      objective,
      geometry(objective, triangle, "min"),
      ZERO,
      "min"
    );
    expect(result.status).toBe("interval");
    expect(result.lower).toEqual(ZERO);
    expect(result.upper).toEqual(q("1/10000000000"));
  });

  it("supports a bounded degenerate point and an affine objective constant", () => {
    const objective = model("P=(a+1)x+(2-a)y+3a");
    const feasible = geometry(objective, ["x≥0", "x≤0", "y≥0", "y≤0"]);
    expect(feasible.hasRecessionDirection).toBe(false);
    expect(feasible.vertices).toHaveLength(1);
    expectPoints(objective, feasible, "1", "max", ["1/3"]);
  });

  it("returns all parameters for a bounded point whose objective is always zero", () => {
    const objective = model("P=ax+(2-a)y");
    const feasible = geometry(objective, ["x≥0", "x≤0", "y≥0", "y≤0"]);
    expect(inverseExtremum(objective, feasible, ZERO, "min").status).toBe(
      "all"
    );
  });

  it("supports a bounded degenerate segment", () => {
    const objective = model("P=ax+0y");
    const feasible = geometry(objective, ["x≥-1", "x≤1", "y≥0", "y≤0"]);
    expect(feasible.hasRecessionDirection).toBe(false);
    expect(feasible.vertices).toHaveLength(2);
    expectPoints(objective, feasible, "1", "max", ["-1", "1"]);
  });

  it("supports Greek parameter and decision names in inverse analysis", () => {
    const objective = model("P=αβ+0γ", "α");
    const feasible = geometry(objective, ["β≥-1", "β≤1", "γ≥0", "γ≤1"]);
    expectPoints(objective, feasible, "2/3", "max", ["-2/3", "2/3"]);
  });

  it.each(["max", "min"] as const)(
    "solves unbounded first-quadrant regions using exact recession-cone inequalities (%s)",
    optimisation => {
      const objective = model("P=ax+0y");
      const feasible = geometry(objective, ["x≥0", "y≥0"], optimisation);
      expect(feasible.isReady).toBe(true);
      expect(feasible.isFeasible).toBe(true);
      expect(feasible.hasRecessionDirection).toBe(true);
      expect(feasible.objectiveUnbounded).toBe(false);
      const result = inverseExtremum(objective, feasible, ZERO, optimisation);
      expect(result.status).toBe("interval");
      if (optimisation === "max") {
        expect(result.lower).toBeNull();
        expect(result.upper).toEqual(ZERO);
      } else {
        expect(result.lower).toEqual(ZERO);
        expect(result.upper).toBeNull();
      }
    }
  );

  it("reports an exactly infeasible region, not no inverse solutions", () => {
    const objective = model("P=ax+y");
    const feasible = geometry(objective, [
      "x≥1",
      "x≤9999999999/10000000000",
      "y≥0",
      "y≤1",
    ]);
    expect(feasible.isReady).toBe(true);
    expect(feasible.isFeasible).toBe(false);
    expect(inverseExtremum(objective, feasible, ZERO, "max").status).toBe(
      "infeasible"
    );
  });

  it("reports invalid when geometry is not ready", () => {
    const objective = model("P=ax+y");
    const feasible = geometry(objective, ["x+y"]);
    expect(feasible.isReady).toBe(false);
    expect(inverseExtremum(objective, feasible, ZERO, "max").status).toBe(
      "invalid"
    );
  });

  it("reports invalid when decision-variable names differ from geometry", () => {
    const objective = model("P=ax+y");
    const feasible = solveLinearProgram("P=b+c", "max", [
      "b≥0",
      "c≥0",
      "b+c≤1",
    ]);
    expect(inverseExtremum(objective, feasible, ZERO, "max").status).toBe(
      "invalid"
    );
  });

  it.each(["variables", "coefficients"] as const)(
    "rejects a parameter in constraint %s, even when its coefficient is zero",
    field => {
      const objective = model("P=ax+y");
      const feasible = geometry(objective, triangle);
      const contaminated: SolveResult = {
        ...feasible,
        constraints: feasible.constraints.map((constraint, index) =>
          index !== 0
            ? constraint
            : {
                ...constraint,
                variables:
                  field === "variables"
                    ? [...constraint.variables, "a"]
                    : constraint.variables,
                coefficients:
                  field === "coefficients"
                    ? { ...constraint.coefficients, a: ZERO }
                    : constraint.coefficients,
              }
        ),
      };
      expect(inverseExtremum(objective, contaminated, ZERO, "max").status).toBe(
        "invalid"
      );
    }
  );

  it("rejects other undeclared constraint variables", () => {
    const objective = model("P=ax+y");
    const feasible = geometry(objective, triangle);
    feasible.constraints[0] = {
      ...feasible.constraints[0],
      variables: ["x", "z"],
    };
    expect(inverseExtremum(objective, feasible, ZERO, "max").status).toBe(
      "invalid"
    );
  });

  it("does not infer bounded geometry from an empty or approximate vertex list", () => {
    const objective = model("P=ax+y");
    const feasible = geometry(objective, triangle);
    expect(
      inverseExtremum(objective, { ...feasible, vertices: [] }, ZERO, "max")
        .status
    ).toBe("invalid");
    const malformedPoint = {
      ...feasible.vertices[0],
      exactX: { numerator: 0n, denominator: 0n },
    };
    expect(
      inverseExtremum(
        objective,
        { ...feasible, vertices: [malformedPoint] },
        ZERO,
        "max"
      ).status
    ).toBe("invalid");
  });

  it("maps reversed geometry axes by name rather than assuming model order", () => {
    const objective = model("P=ax+2y");
    const feasible = geometry(objective, ["x≥0", "x≤1", "y≥0", "y≤2"]);
    const reversed: SolveResult = {
      ...feasible,
      variables: ["y", "x"],
      vertices: feasible.vertices.map(vertex =>
        point(vertex.exactY, vertex.exactX)
      ),
    };
    const ordinary = inverseExtremum(objective, feasible, q("5"), "max");
    const swapped = inverseExtremum(objective, reversed, q("5"), "max");
    expect(swapped).toEqual(ordinary);
  });
});

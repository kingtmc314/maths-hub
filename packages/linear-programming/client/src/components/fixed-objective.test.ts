import { describe, expect, it } from "vitest";
import { rational, solveLinearProgram, type SolveResult } from "../lib/linear-programming";
import { objectiveLineNumbers } from "../lib/objective-level";
import { displayedObjectiveLevel, fixedObjectiveState } from "./fixed-objective";

const constraints = ["x >= 0", "y >= 0", "x + y <= 4"];
const bounded = (objective = "P = x + y", optimisation: "max" | "min" = "max") =>
  solveLinearProgram(objective, optimisation, constraints);

function patch(result: SolveResult, values: Partial<SolveResult>): SolveResult {
  return { ...result, ...values };
}

describe("displayedObjectiveLevel", () => {
  it("preserves numeric internal state only when the prop is absent", () => {
    const internal = rational(7n, 3n);
    expect(displayedObjectiveLevel(internal)).toBe(internal);
    expect(displayedObjectiveLevel(internal, undefined)).toBe(internal);
  });

  it("uses the external level for every internal state and never replaces invalid null", () => {
    const target = rational(-5n, 2n);
    for (const internal of [rational(0n), rational(100n), rational(-13n, 7n)]) {
      expect(displayedObjectiveLevel(internal, { level: target })).toBe(target);
      expect(displayedObjectiveLevel(internal, { level: null })).toBeNull();
    }
  });

  it("keeps a fixed target while coefficients, optimisation and locale change", () => {
    const target = rational(4n);
    const models = [
      bounded(), bounded("P = 2x + y"), bounded("P = 2x + y", "min"),
      solveLinearProgram("P = -x + 3y + 2", "max", constraints, "en"),
    ];
    for (const result of models) {
      const level = displayedObjectiveLevel(result.optimum!.value, { level: target });
      expect(level).toBe(target);
      const numbers = objectiveLineNumbers(result.objective!, result.variables, level!);
      expect(numbers).not.toBeNull();
    }
    expect(models.map(result => fixedObjectiveState(result, target).status))
      .toEqual(["matched", "not-matched", "not-matched", "not-matched"]);
  });
});

describe("fixedObjectiveState", () => {
  it("requires exact rational equality, not a rounded or approximate match", () => {
    const result = bounded("P = 1/3x + 1/3y");
    expect(fixedObjectiveState(result, rational(4n, 3n))).toMatchObject({ geometry: "line", status: "matched" });
    expect(fixedObjectiveState(result, rational(1333333333n, 1000000000n)).status).toBe("not-matched");
  });

  it.each([
    [{ isReady: false }, "invalid-model"],
    [{ objective: null }, "invalid-model"],
    [{ isFeasible: false }, "infeasible"],
    [{ objectiveUnbounded: true }, "unbounded"],
    [{ optimum: null }, "pending"],
  ] as const)("never claims a match with a stale optimum when flags are %j", (flags, status) => {
    expect(fixedObjectiveState(patch(bounded(), flags), rational(4n)).status).toBe(status);
  });

  it("treats null as an invalid target while retaining the separately computed actual extremum", () => {
    expect(fixedObjectiveState(bounded(), null)).toEqual({
      geometry: "invalid-target", status: "invalid-target", actualExtremum: rational(4n),
    });
  });

  it("reports real infeasible and unbounded models separately", () => {
    const infeasible = solveLinearProgram("P = x + y", "max", ["x >= 2", "x <= 1", "y >= 0"]);
    const unbounded = solveLinearProgram("P = x + y", "max", ["x >= 0", "y >= 0"]);
    expect(fixedObjectiveState(infeasible, rational(4n))).toMatchObject({ status: "infeasible", actualExtremum: null });
    expect(fixedObjectiveState(unbounded, rational(4n))).toMatchObject({ status: "unbounded", actualExtremum: null });
  });

  it.each(["P = 5/3", "P = 0x + 0y + 5/3", "P = x - x + y - y + 5/3"])(
    "describes constant level sets without a fake line: %s", objective => {
      const result = bounded(objective);
      expect(fixedObjectiveState(result, rational(5n, 3n)))
        .toMatchObject({ geometry: "entire-plane", status: "matched", actualExtremum: rational(5n, 3n) });
      expect(fixedObjectiveState(result, rational(2n)))
        .toMatchObject({ geometry: "empty-set", status: "not-matched", actualExtremum: rational(5n, 3n) });
      expect(objectiveLineNumbers(result.objective!, result.variables, rational(5n, 3n))).toBeNull();
      expect(objectiveLineNumbers(result.objective!, result.variables, rational(2n))).toBeNull();
    },
  );

  it("does not confuse entire-plane geometry with feasibility or a match", () => {
    const result = patch(bounded("P = 5"), { isFeasible: false });
    expect(fixedObjectiveState(result, rational(5n)))
      .toEqual({ geometry: "entire-plane", status: "infeasible", actualExtremum: null });
  });

  it("supports vertical, horizontal, negative and tiny nonzero coefficients", () => {
    for (const objective of ["P = 2x + 1", "P = -3y + 1", "P = -2x + 3y + 1", "P = 0.0000000001x + 1"]) {
      const result = bounded(objective);
      expect(fixedObjectiveState(result, rational(1n)).geometry).toBe("line");
      expect(objectiveLineNumbers(result.objective!, result.variables, rational(1n))).not.toBeNull();
    }
  });
});

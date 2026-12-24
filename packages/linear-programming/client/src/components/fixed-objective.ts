import type { Rational, SolveResult } from "@/lib/linear-programming";
import { equalRational } from "@/lib/linear-programming";

export interface FixedObjective {
  level: Rational | null;
}

export type FixedObjectiveGeometry = "invalid-target" | "invalid-model" | "line" | "entire-plane" | "empty-set";
export type FixedObjectiveStatus = "invalid-target" | "invalid-model" | "infeasible" | "unbounded" | "matched" | "not-matched" | "pending";

/** The external level wins, even when it is explicitly invalid. Never fall back to the demo state. */
export function displayedObjectiveLevel(internalLevel: Rational, fixedObjective?: FixedObjective): Rational | null {
  return fixedObjective === undefined ? internalLevel : fixedObjective.level;
}

/** Geometry describes the full level set; status compares the actual feasible extremum with the known target. */
export function fixedObjectiveState(result: SolveResult, level: Rational | null): {
  geometry: FixedObjectiveGeometry;
  status: FixedObjectiveStatus;
  actualExtremum: Rational | null;
} {
  const validModel = result.isReady && Boolean(result.objective);
  const actualExtremum = validModel && result.isFeasible && !result.objectiveUnbounded
    ? result.optimum?.value ?? null : null;

  let geometry: FixedObjectiveGeometry;
  if (level === null) geometry = "invalid-target";
  else if (!validModel || !result.objective) geometry = "invalid-model";
  else {
    const constant = result.variables.every(variable =>
      (result.objective!.coefficients[variable]?.numerator ?? 0n) === 0n,
    );
    geometry = constant
      ? equalRational(level, result.objective.constant) ? "entire-plane" : "empty-set"
      : "line";
  }

  const status: FixedObjectiveStatus = level === null ? "invalid-target"
    : !validModel ? "invalid-model"
    : !result.isFeasible ? "infeasible"
    : result.objectiveUnbounded ? "unbounded"
    : !actualExtremum ? "pending"
    : equalRational(level, actualExtremum) ? "matched" : "not-matched";
  return { geometry, status, actualExtremum };
}

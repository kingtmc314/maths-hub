import { describe, expect, it } from "vitest";
import {
  constraintsEquivalent,
  formatRational,
  latexForInput,
  parseConstraint,
  parseConstraints,
  parseLinearSide,
  pointText,
  rational,
  solveLinearProgram,
} from "./linear-programming";
import { inverseExtremum, numericObjectiveInput, parseParametricObjective } from "./parametric-objective";
import { checkGuidedConstraints } from "../pages/Home";
import { vertexNameLatex } from "../components/CoordinateGraph";

describe("Linear Programming Studio — Upgrade Bug Fixes Verification", () => {
  describe("1. Recursive-descent linear parser (linear-programming.ts)", () => {
    it("parses parentheses, division, multiplication, scientific notation, and thousand commas cleanly", () => {
      const p1 = parseLinearSide("2(x + y) - (x - 3y)");
      expect(p1).not.toBeNull();
      expect(formatRational(p1!.coefficients.x)).toBe("1");
      expect(formatRational(p1!.coefficients.y)).toBe("5");

      const p2 = parseLinearSide("x/2 + y*3");
      expect(p2).not.toBeNull();
      expect(formatRational(p2!.coefficients.x)).toBe("1/2");
      expect(formatRational(p2!.coefficients.y)).toBe("3");

      const sci = parseLinearSide("1e-3x + 2.5e2y");
      expect(sci).not.toBeNull();
      expect(formatRational(sci!.coefficients.x)).toBe("1/1000");
      expect(formatRational(sci!.coefficients.y)).toBe("250");

      // Thousand-separator comma 1,200 MUST remain 1200, NOT 1.2!
      const c1 = parseConstraint("2x + 3y <= 1,200");
      expect("error" in c1).toBe(false);
      if (!("error" in c1)) {
        expect(formatRational(c1.rhs)).toBe("1200");
      }
    });

    it("supports strict < / >, equality =, and chained inequalities 0 <= x <= 10", () => {
      const chained = parseConstraints("0 <= x <= 10");
      expect("error" in chained).toBe(false);
      if (!("error" in chained)) {
        expect(chained).toHaveLength(2);
      }

      const solvedChained = solveLinearProgram("P = 3x + 2y", "max", ["0 <= x <= 10", "0 <= y <= 5", "2(x + y) <= 24"]);
      expect(solvedChained.errors).toEqual([]);
      expect(solvedChained.optimum && pointText(solvedChained.optimum.point)).toBe("(10, 2)");
      expect(solvedChained.optimum && formatRational(solvedChained.optimum.value)).toBe("34");

      const strictC = parseConstraint("x + y < 5");
      expect("error" in strictC).toBe(false);
      if (!("error" in strictC)) {
        expect(strictC.strict).toBe(true);
      }

      const eqSolved = solveLinearProgram("P = 2x + 5y", "max", ["x + y = 6", "x >= 1", "y >= 0"]);
      expect(eqSolved.isFeasible).toBe(true);
      expect(eqSolved.optimum && pointText(eqSolved.optimum.point)).toBe("(1, 5)");
      expect(eqSolved.optimum && formatRational(eqSolved.optimum.value)).toBe("27");
    });
  });

  describe("2. Integer / Lattice Programming (x, y ∈ ℤ)", () => {
    it("computes exact feasible integer lattice points and integer optimum distinct from fractional optimum", () => {
      // Continuous optimum is (5/3, 5/3) with P = 25/3 = 8.333...
      // Integer optimum is (2, 1) with P = 3(2)+2(1) = 8!
      const res = solveLinearProgram(
        "P = 3x + 2y",
        "max",
        ["2x + y <= 5", "x + 2y <= 5", "x >= 0", "y >= 0"],
        "en",
        { integerMode: true }
      );
      expect(res.optimum && pointText(res.optimum.point)).toBe("(5/3, 5/3)");
      expect(res.integerPoints && res.integerPoints.length).toBeGreaterThan(0);
      expect(res.integerOptimum && pointText(res.integerOptimum.point)).toBe("(2, 1)");
      expect(res.integerOptimum && formatRational(res.integerOptimum.value)).toBe("8");
    });
  });

  describe("3. Feasible-only bounds & clean latexForInput", () => {
    it("bases bounds on feasible vertices rather than far-away infeasible intersections or forced (0,0)", () => {
      const res = solveLinearProgram("P = x + y", "max", ["100 <= x <= 120", "50 <= y <= 70"]);
      expect(res.bounds.minX).toBeGreaterThan(50);
      expect(res.bounds.minY).toBeGreaterThan(10);
      expect(res.bounds.maxX).toBeLessThan(160);
    });

    it("formats 3x-1/2y, 0.5/2, and Greek αx cleanly without broken LaTeX commands", () => {
      expect(latexForInput("3x-1/2y")).toBe("3x-\\frac{1}{2}y");
      expect(latexForInput("0.5/2")).toBe("\\frac{0.5}{2}");
      const greekLatex = latexForInput("αx + βy <= 10");
      expect(greekLatex).toContain("\\alpha x");
      expect(greekLatex).not.toContain("\\alphax");
    });
  });

  describe("4. Unbounded parametric objective (parametric-objective.ts)", () => {
    it("solves standard first-quadrant minimization LPs using recession-cone inequalities", () => {
      // min C = a*x + 2*y on x >= 0, y >= 0, x + y >= 4
      // Vertices: (4, 0) -> 4a, (0, 4) -> 8; recession dirs (1,0), (0,1) -> a >= 0
      const parsed = parseParametricObjective("C = ax + 2y", "a");
      expect("error" in parsed).toBe(false);
      if ("error" in parsed) return;
      const geom = solveLinearProgram(numericObjectiveInput(parsed, rational(0n)), "min", ["x >= 0", "y >= 0", "x + y >= 4"]);
      expect(geom.hasRecessionDirection).toBe(true);

      // Target K = 8 -> attained at (0,4) iff 4a >= 8 AND a >= 0 => a >= 2!
      const resInterval = inverseExtremum(parsed, geom, rational(8n), "min");
      expect(resInterval.status).toBe("interval");
      expect(resInterval.lower && formatRational(resInterval.lower)).toBe("2");
      expect(resInterval.upper).toBeNull();

      // Target K = 4 -> 4a = 4 => a = 1 (satisfies a >= 0 and 8 >= 4) => unique a = 1!
      const resPoint = inverseExtremum(parsed, geom, rational(4n), "min");
      expect(resPoint.status).toBe("points");
      expect(resPoint.values.map(formatRational)).toEqual(["1"]);

      // Target K = -4 -> 4a = -4 => a = -1 VIOLATES recession a >= 0 => none!
      const resNone = inverseExtremum(parsed, geom, rational(-4n), "min");
      expect(resNone.status).toBe("none");
    });
  });

  describe("5. Canonical GuidedPractice equivalence & >26 vertex labels", () => {
    it("accepts scaled, rearranged, and flipped equivalent constraints in GuidedPractice", () => {
      expect(checkGuidedConstraints("2x + 2y <= 16; y <= 12 - 2x; -x <= 0; 0 <= y", "en")).toBe(true);
      const a = parseConstraint("2x + 2y <= 16")!;
      const b = parseConstraint("-x - y >= -8")!;
      expect(!("error" in a) && !("error" in b) && constraintsEquivalent(a, b)).toBe(true);
    });

    it("formats vertex labels cleanly past 26 vertices", () => {
      expect(vertexNameLatex(0)).toBe("A");
      expect(vertexNameLatex(25)).toBe("Z");
      expect(vertexNameLatex(26)).toBe("V_{27}");
    });
  });
});

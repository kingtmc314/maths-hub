import { describe, expect, it } from "vitest";
import katex from "katex";
import { fromFloat, parseRational, rat, ratToLatex } from "./rational";
import { parseMathInput } from "./mathInput";
import { parseExprFull, mValToLatex } from "./matrixExprParser";
import { computeEigen, solveCubicExact } from "./eigenMath";
import { computeMatrixPower } from "./matrixPower";
import { matSub, matDeterminant, matInverse } from "./matrixMath";
import { solveLinearSystem } from "./linearSystem";
import { exactVectorDerivation } from "./vectorExact";
import { exactComponent } from "./exactValue";
import { analyzeParametricSystem } from "./parametricSystem";

describe("Linear Algebra Lab — Upgrade Bug Fixes Verification", () => {
  describe("1. Exact rational parser (rational.ts) — no 100-iter Stern-Brocot clamping", () => {
    it("parses arbitrary magnitudes, decimals, fractions, scientific notation, and guards non-finite", () => {
      expect(fromFloat(200)).toEqual(rat(200n, 1n));
      expect(fromFloat(1000001)).toEqual(rat(1000001n, 1n));
      expect(fromFloat(0.001)).toEqual(rat(1n, 1000n));
      expect(fromFloat("1/3")).toEqual(rat(1n, 3n));
      expect(fromFloat("-7/12")).toEqual(rat(-7n, 12n));
      expect(fromFloat(1e-13)).toEqual(rat(1n, 10000000000000n));
      expect(parseRational("1.25e-2")).toEqual(rat(1n, 80n));
      expect(() => fromFloat(Infinity)).toThrow();
      expect(() => fromFloat(NaN)).toThrow();
    });
  });

  describe("2. Controlled math input parser (mathInput.ts)", () => {
    it("parses fractions, surds, pi, and negatives cleanly", () => {
      expect(parseMathInput("1/3").rational).toEqual(rat(1n, 3n));
      expect(parseMathInput("-7/12").rational).toEqual(rat(-7n, 12n));
      expect(parseMathInput("sqrt(2)").value).toBeCloseTo(Math.SQRT2, 12);
      expect(parseMathInput("-sqrt(3)/2").value).toBeCloseTo(-Math.sqrt(3) / 2, 12);
      expect(parseMathInput("pi/4").value).toBeCloseTo(Math.PI / 4, 12);
      expect(parseMathInput("-").ok).toBe(false);
    });
  });

  describe("3. Matrix expression parser (matrixExprParser.ts)", () => {
    const env = {
      A: [["2", "1"], ["5", "3"]],
      B: [["1", "4"], ["2", "7"]],
      C: [["1", "2", "3"], ["2", "4", "6"], ["1", "3", "4"]],
      F: [["1/3", "2/3"], ["0", "1"]],
    };

    it("supports decimal scalars, division, A^-1, implicit AB/A(B+I), built-in I, rank, rref, adj, and exact RatMatrix", () => {
      const dec = parseExprFull("0.5*A", env);
      expect(dec.ok).toBe(true);
      if (dec.ok) expect(mValToLatex(dec.value)).toContain("\\frac{1}{2}");

      const divRes = parseExprFull("A/2", env);
      expect(divRes.ok).toBe(true);

      const invFormula = parseExprFull("1/det(A)*adj(A)", env);
      const invPow = parseExprFull("A^-1", env);
      expect(invFormula.ok && invPow.ok).toBe(true);
      if (invFormula.ok && invPow.ok) {
        expect(mValToLatex(invFormula.value)).toBe(mValToLatex(invPow.value));
      }

      const implicitAB = parseExprFull("AB", env);
      const explicitAB = parseExprFull("A*B", env);
      expect(implicitAB.ok && explicitAB.ok).toBe(true);
      if (implicitAB.ok && explicitAB.ok) {
        expect(mValToLatex(implicitAB.value)).toBe(mValToLatex(explicitAB.value));
      }

      const withI = parseExprFull("A(B + I)", env);
      expect(withI.ok).toBe(true);

      const rankC = parseExprFull("rank(C)", env);
      expect(rankC.ok).toBe(true);
      if (rankC.ok) {
        expect(mValToLatex(rankC.value)).toBe("2");
      }

      const rrefC = parseExprFull("rref(C)", env);
      expect(rrefC.ok).toBe(true);

      // Exact 1/3 preservation without fromFloat drift: 3 * F has exact integer 1 and 2
      const exactFrac = parseExprFull("3*F", env);
      expect(exactFrac.ok).toBe(true);
      if (exactFrac.ok) {
        const latex = mValToLatex(exactFrac.value);
        expect(latex).toContain("1 & 2");
        expect(latex).toContain("0 & 3");
      }
    });
  });

  describe("4. Eigenvalues & eigenvectors (eigenMath.ts)", () => {
    it("fixes 2×2 nullspace [0,1] for diagonal/triangular matrices and returns full bases for 2I_2, I_3, diag(1,1,4)", () => {
      const diag2 = computeEigen([[2, 0], [0, 5]]);
      expect(diag2.eigenvalues).toHaveLength(2);
      const idx5 = diag2.eigenvalues.findIndex(v => Math.abs(v - 5) < 1e-6);
      expect(Math.abs(diag2.eigenvectors[idx5][0])).toBeLessThan(1e-8);
      expect(Math.abs(diag2.eigenvectors[idx5][1])).toBeCloseTo(1, 6);

      const twoI2 = computeEigen([[2, 0], [0, 2]]);
      expect(twoI2.eigenvalues).toEqual([2, 2]);
      expect(twoI2.eigenvectors).toHaveLength(2);

      const I3 = computeEigen([[1, 0, 0], [0, 1, 0], [0, 0, 1]]);
      expect(I3.eigenvalues).toEqual([1, 1, 1]);
      expect(I3.eigenvectors).toHaveLength(3);

      const d114 = computeEigen([[1, 0, 0], [0, 1, 0], [0, 0, 4]]);
      expect(d114.eigenvectors).toHaveLength(3);
    });

    it("fixes 3×3 cubic solver (p=0 triple root, double root r=-3q/(2p)) and supports complex conjugate eigenpairs", () => {
      // (λ - 2)^3 = λ^3 - 6λ^2 + 12λ - 8 => p = 0
      const triple = solveCubicExact(-6, 12, -8);
      expect(triple.real).toHaveLength(3);
      triple.real.forEach(r => expect(r).toBeCloseTo(2, 6));

      // (λ - 1)^2 (λ - 4) = λ^3 - 6λ^2 + 9λ - 4 => double root
      const dbl = solveCubicExact(-6, 9, -4);
      expect(dbl.real.sort((a, b) => a - b).map(v => Math.round(v))).toEqual([1, 1, 4]);

      // 90° rotation: complex conjugate ±i
      const rot = computeEigen([[0, -1], [1, 0]]);
      expect(rot.isComplex).toBe(true);
      expect(rot.error).toBeUndefined();
      expect(rot.complexPairs).toHaveLength(2);
      expect(rot.complexPairs![0].verified).toBe(true);
      expect(rot.complexPairs![1].verified).toBe(true);
    });
  });

  describe("5. Matrix power (matrixPower.ts)", () => {
    it("computes exact rational A^n for non-diagonalizable Jordan blocks, complex rotations, and formats (-2)^n cleanly", () => {
      // Jordan block [[2,1],[0,2]]^5 = [[32, 80],[0, 32]]
      const jordan = computeMatrixPower([[2, 1], [0, 2]], 5);
      expect(jordan.error).toBeUndefined();
      expect(jordan.isDiagonalizable).toBe(false);
      expect(jordan.An).toEqual([[32, 80], [0, 32]]);

      // Complex rotation [[0,-1],[1,0]]^4 = I_2
      const rot4 = computeMatrixPower([[0, -1], [1, 0]], 4);
      expect(rot4.error).toBeUndefined();
      expect(rot4.An).toEqual([[1, 0], [0, 1]]);

      // Negative eigenvalue matrix [[0,2],[1,-1]] has λ = 1, -2 -> must wrap (-2)^n cleanly
      const negEig = computeMatrixPower([[0, 2], [1, -1]], 4);
      expect(negEig.isDiagonalizable).toBe(true);
      expect(negEig.AnSymbolicLatex).toContain("\\left(-2\\right)^{n}");
      expect(() => katex.renderToString(negEig.AnSymbolicLatex, { throwOnError: true })).not.toThrow();
    });
  });

  describe("6. LaTeX formatting & symbolic parameter k analysis", () => {
    it("fixes double minus, leading +, nested fractions, 1sqrt(2), and radians+degrees", () => {
      const sub = matSub([[3]], [[-2]]);
      expect(sub.steps.some(s => s.latex.includes("--"))).toBe(false);

      const det = matDeterminant([[1, 2, 3], [0, 4, 5], [1, 0, 6]]);
      det.steps.forEach(s => {
        expect(() => katex.renderToString(s.latex, { throwOnError: true })).not.toThrow();
      });

      const inv = matInverse([[2, 1], [1, 3]]);
      expect(inv.steps.some(s => s.latex.includes("\\frac{1}{\\frac{"))).toBe(false);

      const sys = solveLinearSystem([[2, 1], [1, 3]], [5, 5]);
      expect(sys.steps.some(s => s.latex.includes("\\frac{1}{\\frac{"))).toBe(false);

      expect(exactComponent(Math.SQRT2)).toBe("\\sqrt{2}");
      expect(exactComponent(Math.SQRT2)).not.toContain("1\\sqrt");

      const ang = exactVectorDerivation("angle", [1, 0], [1, 1]);
      expect(ang.latex).toContain("\\frac{\\pi}{4}");
      expect(ang.latex).toContain("45^\\circ");
    });

    it("analyzes symbolic parameter k system into unique / infinite / no-solution cases", () => {
      // kx + 2y = 4, 2x + ky = 4 => det = k^2 - 4 = (k+2)(k-2)
      // k = 2 -> 2x+2y=4 (infinite solutions); k = -2 -> -2x+2y=4 & 2x-2y=4 => 0=8 (no solution!)
      const res = analyzeParametricSystem([["k", "2"], ["2", "k"]], ["4", "4"]);
      expect("error" in res).toBe(false);
      if ("error" in res) return;
      expect(res.detFactoredLatex).toBe("(k + 2)(k - 2)");
      expect(res.criticalCases).toHaveLength(2);
      const caseNeg2 = res.criticalCases.find(c => c.kValue === -2);
      const casePos2 = res.criticalCases.find(c => c.kValue === 2);
      expect(caseNeg2?.type).toBe("none");
      expect(casePos2?.type).toBe("infinite");
    });
  });
});

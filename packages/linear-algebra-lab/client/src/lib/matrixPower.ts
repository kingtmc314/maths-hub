/**
 * matrixPower.ts
 * Compute A^n for ANY square matrix using:
 * 1. Exact rational binary exponentiation (works for ALL square matrices:
 *    diagonalizable, non-diagonalizable/defective, complex eigenvalues, repeated roots, n = 0, n < 0 if invertible).
 * 2. Symbolic diagonalization A = PDP⁻¹ → A^n = PD^nP⁻¹ whenever A is diagonalizable over ℝ,
 *    with exact (-2)^n parentheses and explicit \cdot spacing.
 */

import { computeEigen } from "./eigenMath";
import {
  type Rational,
  type RatMatrix,
  rat,
  fromFloat,
  add as rAdd,
  sub as rSub,
  mul as rMul,
  div as rDiv,
  isZero as rIsZero,
  toNumber as rToNumber,
  ratMatLatex,
} from "./rational";

// ─── Exact Rational Helpers ──────────────────────────────────────────────────

function gcd(a: number, b: number): number {
  a = Math.abs(Math.round(a));
  b = Math.abs(Math.round(b));
  while (b) {
    const t = b;
    b = a % b;
    a = t;
  }
  return a || 1;
}

/** Represent a number as a reduced fraction {num, den} */
function toFrac(v: number): { num: number; den: number } {
  if (!Number.isFinite(v) || Math.abs(v) < 1e-10) return { num: 0, den: 1 };
  for (let den = 1; den <= 10000; den++) {
    const num = Math.round(v * den);
    if (Math.abs(num / den - v) < 1e-9) {
      const g = gcd(Math.abs(num), den);
      return { num: num / g, den: den / g };
    }
  }
  const scaled = Math.round(v * 10000);
  const g = gcd(Math.abs(scaled), 10000);
  return { num: scaled / g, den: 10000 / g };
}

/** Format a number as exact LaTeX: integer or reduced fraction */
export function fmtExact(v: number): string {
  if (!Number.isFinite(v)) return "\\text{NaN}";
  if (Math.abs(v) < 1e-10) return "0";
  const { num, den } = toFrac(v);
  if (den === 1) return num.toString();
  const sign = num < 0 ? "-" : "";
  return `${sign}\\dfrac{${Math.abs(num)}}{${den}}`;
}

/** Format base^exp as exact LaTeX, always parenthesizing negative/fractional bases */
export function fmtPower(base: number, exp: number | "n"): string {
  if (exp === 0) return "1";
  if (Math.abs(base) < 1e-10) return exp === "n" ? "0^{n}" : "0";
  if (Math.abs(base - 1) < 1e-10) return "1";
  if (Math.abs(base + 1) < 1e-10) {
    if (exp === "n") return "\\left(-1\\right)^{n}";
    return exp % 2 === 0 ? "1" : "-1";
  }

  const { num: bNum, den: bDen } = toFrac(base);

  if (typeof exp === "number") {
    const value = Math.pow(base, exp);
    if (
      Number.isFinite(value) &&
      Math.abs(value - Math.round(value)) < 1e-6 &&
      Math.abs(value) < 1e15
    ) {
      return Math.round(value).toString();
    }
    if (bDen === 1) {
      return bNum < 0 ? `\\left(${bNum}\\right)^{${exp}}` : `${bNum}^{${exp}}`;
    }
    if (exp > 0 && exp <= 20) {
      const numPow = Math.pow(bNum, exp);
      const denPow = Math.pow(bDen, exp);
      if (
        Number.isFinite(numPow) &&
        Number.isFinite(denPow) &&
        Math.abs(numPow) < 1e15 &&
        Math.abs(denPow) < 1e15 &&
        Math.abs(numPow - Math.round(numPow)) < 1e-6 &&
        Math.abs(denPow - Math.round(denPow)) < 1e-6
      ) {
        const np = Math.round(numPow);
        const dp = Math.round(denPow);
        const g = gcd(Math.abs(np), dp);
        const rn = np / g;
        const rd = dp / g;
        if (rd === 1) return rn.toString();
        return rn < 0 ? `-\\dfrac{${Math.abs(rn)}}{${rd}}` : `\\dfrac{${rn}}{${rd}}`;
      }
    }
    const baseLatex =
      bNum < 0 ? `-\\dfrac{${Math.abs(bNum)}}{${bDen}}` : `\\dfrac{${bNum}}{${bDen}}`;
    return `\\left(${baseLatex}\\right)^{${exp}}`;
  }

  // Symbolic exponent "n"
  if (bDen === 1) {
    return bNum < 0 ? `\\left(${bNum}\\right)^{n}` : `${bNum}^{n}`;
  }
  const baseLatex =
    bNum < 0 ? `-\\dfrac{${Math.abs(bNum)}}{${bDen}}` : `\\dfrac{${bNum}}{${bDen}}`;
  return `\\left(${baseLatex}\\right)^{n}`;
}

/** Format a matrix entry that is a linear combination of λ^n terms with clean \cdot spacing */
function fmtEntry(
  terms: Array<{ coeff: number; lambdaPow: number; exp: number | "n" }>
): string {
  // Combine like eigenvalue terms first
  const grouped: Array<{ coeff: number; lambdaPow: number; exp: number | "n" }> = [];
  for (const t of terms) {
    if (Math.abs(t.coeff) < 1e-9) continue;
    const existing = grouped.find(
      (g) => Math.abs(g.lambdaPow - t.lambdaPow) < 1e-8 && g.exp === t.exp
    );
    if (existing) existing.coeff += t.coeff;
    else grouped.push({ ...t });
  }
  const nonZero = grouped.filter((t) => Math.abs(t.coeff) > 1e-9);
  if (nonZero.length === 0) return "0";

  const parts: string[] = [];
  for (const t of nonZero) {
    const powStr = fmtPower(t.lambdaPow, t.exp);
    if (powStr === "0") continue;

    const { num: cNum, den: cDen } = toFrac(t.coeff);
    if (cNum === 0) continue;
    const isNeg = cNum < 0;
    const absNum = Math.abs(cNum);
    const sign = parts.length === 0 ? (isNeg ? "-" : "") : isNeg ? " - " : " + ";

    const absCoeffStr =
      cDen === 1 ? absNum.toString() : `\\dfrac{${absNum}}{${cDen}}`;

    if (powStr === "1") {
      parts.push(`${sign}${absCoeffStr}`);
    } else if (cDen === 1 && absNum === 1) {
      parts.push(`${sign}${powStr}`);
    } else {
      // Explicit \cdot between coefficient and power so "2 * 3^n" NEVER becomes "23^n"
      parts.push(`${sign}${absCoeffStr} \\cdot ${powStr}`);
    }
  }

  return parts.join("").trim() || "0";
}

// ─── Exact Rational Matrix Helpers ───────────────────────────────────────────

type Matrix = number[][];

function ratIdentity(size: number): RatMatrix {
  return Array.from({ length: size }, (_, i) =>
    Array.from({ length: size }, (_, j) => rat(i === j ? 1n : 0n))
  );
}

function ratMatMul(A: RatMatrix, B: RatMatrix): RatMatrix {
  const m = A.length;
  const n = B[0].length;
  return Array.from({ length: m }, (_, i) =>
    Array.from({ length: n }, (_, j) =>
      A[i].reduce((acc, _, l) => rAdd(acc, rMul(A[i][l], B[l][j])), rat(0n))
    )
  );
}

function ratMatInverse(A: RatMatrix): RatMatrix | null {
  const n = A.length;
  const aug: RatMatrix = A.map((row, i) => [
    ...row,
    ...Array.from({ length: n }, (_, j) => rat(i === j ? 1n : 0n)),
  ]);
  for (let col = 0; col < n; col++) {
    let pivotRow = -1;
    for (let r = col; r < n; r++) {
      if (!rIsZero(aug[r][col])) {
        pivotRow = r;
        break;
      }
    }
    if (pivotRow === -1) return null;
    if (pivotRow !== col) [aug[col], aug[pivotRow]] = [aug[pivotRow], aug[col]];
    const pv = aug[col][col];
    aug[col] = aug[col].map((v) => rDiv(v, pv));
    for (let r = 0; r < n; r++) {
      if (r === col || rIsZero(aug[r][col])) continue;
      const factor = aug[r][col];
      aug[r] = aug[r].map((v, j) => rSub(v, rMul(factor, aug[col][j])));
    }
  }
  return aug.map((row) => row.slice(n));
}

function matToLatex(M: Matrix, fn: (v: number) => string = fmtExact): string {
  const rows = M.map((row) => row.map((v) => fn(v)).join(" & "));
  return `\\begin{pmatrix} ${rows.join(" \\\\ ")} \\end{pmatrix}`;
}

function inv2x2(M: Matrix): Matrix | null {
  const det = M[0][0] * M[1][1] - M[0][1] * M[1][0];
  if (Math.abs(det) < 1e-9) return null;
  return [
    [M[1][1] / det, -M[0][1] / det],
    [-M[1][0] / det, M[0][0] / det],
  ];
}

function inv3x3(M: Matrix): Matrix | null {
  const [a, b, c] = M[0],
    [d, e, f] = M[1],
    [g, h, k] = M[2];
  const det = a * (e * k - f * h) - b * (d * k - f * g) + c * (d * h - e * g);
  if (Math.abs(det) < 1e-9) return null;
  const adj: Matrix = [
    [e * k - f * h, -(b * k - c * h), b * f - c * e],
    [-(d * k - f * g), a * k - c * g, -(a * f - c * d)],
    [d * h - e * g, -(a * h - b * g), a * e - b * d],
  ];
  return adj.map((row) => row.map((v) => v / det));
}

// ─── Power Step Interface ────────────────────────────────────────────────────

export interface PowerStep {
  titleZh: string;
  titleEn: string;
  latex: string;
  explanationZh: string;
  explanationEn: string;
}

export interface MatrixPowerResult {
  n: number;
  eigenvalues: number[];
  P: Matrix;
  Pinv: Matrix;
  D: Matrix;
  Dn: Matrix;
  An: Matrix;
  AnLatex: string;          // exact LaTeX for A^n (from exact rational binary exponentiation!)
  AnSymbolicLatex: string;  // symbolic closed form in n when diagonalizable
  steps: PowerStep[];
  isDiagonalizable: boolean;
  method: "diagonalization" | "binary_exponentiation";
  nonDiagonalizableReason?: "complex_eigenvalues" | "defective" | "dimension";
  error?: string;
}

/** Exact rational binary exponentiation with step trace */
function computeExactBinaryPower(
  ratA: RatMatrix,
  n: number
): { result: RatMatrix; steps: PowerStep[] } | { error: string; steps: PowerStep[] } {
  const size = ratA.length;
  const steps: PowerStep[] = [];

  if (n === 0) {
    const I = ratIdentity(size);
    steps.push({
      titleZh: "零次方定義：A⁰ = I",
      titleEn: "Zero Power Definition: A⁰ = I",
      latex: `A^{0} = I_{${size}} = ${ratMatLatex(I, "p")}`,
      explanationZh: "任何方陣的 0 次方均定義為同階單位矩陣 I。",
      explanationEn: "Any square matrix raised to the 0th power is defined as the identity matrix I.",
    });
    return { result: I, steps };
  }

  let workingBase = ratA.map((row) => [...row]);
  let absN = n;

  if (n < 0) {
    const inv = ratMatInverse(ratA);
    if (!inv) {
      return { error: "singular_negative_power", steps };
    }
    workingBase = inv;
    absN = -n;
    steps.push({
      titleZh: `負指數處理：先求逆矩陣 A⁻¹`,
      titleEn: `Negative Exponent: Compute Inverse A⁻¹ First`,
      latex: `A^{-1} = ${ratMatLatex(inv, "p")},\\quad A^{${n}} = \\left(A^{-1}\\right)^{${absN}}`,
      explanationZh: `指數為負數 n = ${n}，先求精確逆矩陣 A⁻¹，再計算其 ${absN} 次方。`,
      explanationEn: `Since n = ${n} is negative, compute the exact inverse A⁻¹ first, then raise it to the power ${absN}.`,
    });
  }

  const baseSymbol = n < 0 ? "B" : "A";
  let result = ratIdentity(size);
  let powerMat = workingBase.map((row) => [...row]);
  let powerExp = 1;
  let remaining = absN;
  const usedPowers: number[] = [];

  steps.push({
    titleZh: "精確快速冪（二進位平方乘積法）",
    titleEn: "Exact Binary Exponentiation (Exponentiation by Squaring)",
    latex: `${baseSymbol}^{1} = ${ratMatLatex(powerMat, "p")},\\quad ${absN} = (${absN.toString(2)})_2`,
    explanationZh: `將指數 ${absN} 寫成二進位 (${absN.toString(2)})₂，透過重複平方以精確分數乘法計算結果。`,
    explanationEn: `Write exponent ${absN} in binary (${absN.toString(2)})₂ and multiply exact rational powers by repeated squaring.`,
  });

  while (remaining > 0) {
    if (remaining % 2 === 1) {
      result = ratMatMul(result, powerMat);
      usedPowers.push(powerExp);
      if (usedPowers.length > 1 || powerExp > 1) {
        const sumExp = usedPowers.reduce((a, b) => a + b, 0);
        steps.push({
          titleZh: `累乘 ${baseSymbol}^{${powerExp}} → 得 ${baseSymbol}^{${sumExp}}`,
          titleEn: `Multiply by ${baseSymbol}^{${powerExp}} → ${baseSymbol}^{${sumExp}}`,
          latex: `${baseSymbol}^{${sumExp}} = ${ratMatLatex(result, "p")}`,
          explanationZh: `因 ${absN} 的二進位包含 2^${Math.round(Math.log2(powerExp))} = ${powerExp}，將結果乘上 ${baseSymbol}^${powerExp}。`,
          explanationEn: `Binary decomposition includes ${powerExp}, so multiply accumulator by ${baseSymbol}^${powerExp}.`,
        });
      }
    }
    remaining = Math.floor(remaining / 2);
    if (remaining > 0) {
      powerMat = ratMatMul(powerMat, powerMat);
      powerExp *= 2;
      steps.push({
        titleZh: `平方步驟：計算 ${baseSymbol}^{${powerExp}}`,
        titleEn: `Squaring Step: Compute ${baseSymbol}^{${powerExp}}`,
        latex: `${baseSymbol}^{${powerExp}} = \\left(${baseSymbol}^{${powerExp / 2}}\\right)^2 = ${ratMatLatex(powerMat, "p")}`,
        explanationZh: `將上一步的矩陣自乘一次，精確求得 ${baseSymbol}^${powerExp}。`,
        explanationEn: `Square the previous matrix using exact rational arithmetic to obtain ${baseSymbol}^${powerExp}.`,
      });
    }
  }

  steps.push({
    titleZh: `最終精確結果：A^{${n}}`,
    titleEn: `Final Exact Result: A^{${n}}`,
    latex: `A^{${n}} = ${ratMatLatex(result, "p")}`,
    explanationZh: "所有元素皆由精確有理數運算求得，完全無浮點誤差。",
    explanationEn: "Every entry is computed via exact rational arithmetic with zero floating-point drift.",
  });

  return { result, steps };
}

// ─── Main: Compute A^n ───────────────────────────────────────────────────────

export function computeMatrixPower(
  A: Matrix,
  n: number,
  exactInput?: RatMatrix
): MatrixPowerResult {
  const size = A.length;
  if (
    size < 1 ||
    A.some((row) => row.length !== size || row.some((v) => !Number.isFinite(v)))
  ) {
    return {
      n,
      eigenvalues: [],
      P: [],
      Pinv: [],
      D: [],
      Dn: [],
      An: [],
      AnLatex: "",
      AnSymbolicLatex: "",
      steps: [],
      isDiagonalizable: false,
      method: "binary_exponentiation",
      error: "invalid_matrix",
    };
  }

  const ratA: RatMatrix =
    exactInput ?? A.map((row) => row.map((v) => fromFloat(v)));

  // 1. Always compute exact A^n using exact rational binary exponentiation!
  const exactPow = computeExactBinaryPower(ratA, n);
  if ("error" in exactPow) {
    return {
      n,
      eigenvalues: [],
      P: [],
      Pinv: [],
      D: [],
      Dn: [],
      An: [],
      AnLatex: "",
      AnSymbolicLatex: "",
      steps: exactPow.steps,
      isDiagonalizable: false,
      method: "binary_exponentiation",
      error: exactPow.error,
    };
  }

  const AnExact = exactPow.result;
  const An = AnExact.map((row) => row.map(rToNumber));
  const AnLatex = ratMatLatex(AnExact, "p");

  // 2. For 2×2 and 3×3, check diagonalization over ℝ and build symbolic steps when possible
  if (size !== 2 && size !== 3) {
    return {
      n,
      eigenvalues: [],
      P: [],
      Pinv: [],
      D: [],
      Dn: [],
      An,
      AnLatex,
      AnSymbolicLatex: "",
      steps: exactPow.steps,
      isDiagonalizable: false,
      method: "binary_exponentiation",
      nonDiagonalizableReason: "dimension",
    };
  }

  const eigenResult = computeEigen(A);
  const canDiagonalize =
    !eigenResult.error &&
    !eigenResult.isComplex &&
    eigenResult.eigenvectors.length === size;

  if (!canDiagonalize) {
    const reason = eigenResult.isComplex ? "complex_eigenvalues" : "defective";
    const introStep: PowerStep = {
      titleZh:
        reason === "complex_eigenvalues"
          ? "不可實數對角化（具複數特徵值）→ 改用精確快速冪"
          : "不可對角化（缺乏足夠線性獨立特徵向量）→ 改用精確快速冪",
      titleEn:
        reason === "complex_eigenvalues"
          ? "Complex Eigenvalues (Not ℝ-Diagonalizable) → Exact Binary Exponentiation"
          : "Defective Matrix (Not Diagonalizable) → Exact Binary Exponentiation",
      latex: `A = ${ratMatLatex(ratA, "p")},\\quad ${eigenResult.characteristicPolynomial}`,
      explanationZh:
        reason === "complex_eigenvalues"
          ? "此矩陣具有複數特徵值，無法在實數域內對角化；改以精確有理數快速冪計算 Aⁿ。"
          : "此矩陣的線性獨立特徵向量數目不足（幾何重數 < 代數重數），不可對角化；改以精確有理數快速冪計算 Aⁿ。",
      explanationEn:
        reason === "complex_eigenvalues"
          ? "This matrix has complex eigenvalues and cannot be diagonalized over ℝ; computing exact Aⁿ via rational binary exponentiation."
          : "This matrix lacks a full basis of linearly independent eigenvectors (defective); computing exact Aⁿ via rational binary exponentiation.",
    };
    return {
      n,
      eigenvalues: eigenResult.eigenvalues,
      P: [],
      Pinv: [],
      D: [],
      Dn: [],
      An,
      AnLatex,
      AnSymbolicLatex: "",
      steps: [introStep, ...exactPow.steps],
      isDiagonalizable: false,
      method: "binary_exponentiation",
      nonDiagonalizableReason: reason,
    };
  }

  const lambdas = eigenResult.eigenvalues;
  const vecs = eigenResult.eigenvectors;
  const P: Matrix = Array.from({ length: size }, (_, i) => vecs.map((v) => v[i]));
  const D: Matrix = Array.from({ length: size }, (_, i) =>
    Array.from({ length: size }, (_, j) => (i === j ? lambdas[i] : 0))
  );
  const Pinv = size === 2 ? inv2x2(P) : inv3x3(P);

  if (!Pinv) {
    const introStep: PowerStep = {
      titleZh: "特徵向量矩陣 P 不可逆 → 改用精確快速冪",
      titleEn: "Eigenvector Matrix P Is Singular → Exact Binary Exponentiation",
      latex: `A = ${ratMatLatex(ratA, "p")}`,
      explanationZh: "特徵向量線性相依，矩陣不可對角化；改以精確有理數快速冪直接求得 Aⁿ。",
      explanationEn: "Eigenvectors are linearly dependent so A is not diagonalizable; computing exact Aⁿ via binary exponentiation.",
    };
    return {
      n,
      eigenvalues: lambdas,
      P,
      Pinv: [],
      D,
      Dn: [],
      An,
      AnLatex,
      AnSymbolicLatex: "",
      steps: [introStep, ...exactPow.steps],
      isDiagonalizable: false,
      method: "binary_exponentiation",
      nonDiagonalizableReason: "defective",
    };
  }

  // Diagonalizable! Build full textbook steps AND exact symbolic A^n formula
  const steps: PowerStep[] = [];
  steps.push({
    titleZh: "第一步：求特徵值與特徵向量",
    titleEn: "Step 1: Find Eigenvalues and Eigenvectors",
    latex: `A = ${ratMatLatex(ratA, "p")}`,
    explanationZh: "利用特徵多項式 det(A − λI) = 0 求特徵值與線性獨立特徵向量。",
    explanationEn: "Solve characteristic polynomial det(A − λI) = 0 for eigenvalues and independent eigenvectors.",
  });

  const lambdaList = lambdas.map((v, i) => `\\lambda_{${i + 1}} = ${fmtExact(v)}`).join(",\\quad ");
  steps.push({
    titleZh: "特徵值",
    titleEn: "Eigenvalues",
    latex: lambdaList,
    explanationZh: "特徵值即為對角矩陣 D 的對角線元素。",
    explanationEn: "Eigenvalues become the diagonal entries of D.",
  });

  steps.push({
    titleZh: "第二步：建立對角化分解 A = PDP⁻¹",
    titleEn: "Step 2: Diagonalization A = PDP⁻¹",
    latex: `P = ${matToLatex(P)},\\quad D = ${matToLatex(D)},\\quad P^{-1} = ${matToLatex(Pinv)}`,
    explanationZh: "P 的各直欄（columns）為對應特徵向量，D 為對角特徵值矩陣。",
    explanationEn: "Columns of P are eigenvectors; D is the diagonal eigenvalue matrix.",
  });

  const Dn: Matrix = Array.from({ length: size }, (_, i) =>
    Array.from({ length: size }, (_, j) =>
      i === j ? (n === 0 ? 1 : Math.pow(lambdas[i], n)) : 0
    )
  );

  const DnSymLatex = `\\begin{pmatrix} ${lambdas
    .map((_, i) =>
      lambdas.map((__, j) => (i === j ? `\\lambda_{${i + 1}}^n` : "0")).join(" & ")
    )
    .join(" \\\\ ")} \\end{pmatrix}`;

  steps.push({
    titleZh: "第三步：計算 D^n（對角矩陣的 n 次方）",
    titleEn: "Step 3: Compute D^n (power of diagonal matrix)",
    latex: `D^n = ${DnSymLatex} = ${matToLatex(Dn, (v) => fmtExact(v))}`,
    explanationZh: "對角矩陣的 n 次方只需將各對角元素取 n 次方。",
    explanationEn: "For a diagonal matrix, raise each diagonal entry to the power n.",
  });

  steps.push({
    titleZh: "第四步：計算 A^n = P · D^n · P⁻¹",
    titleEn: "Step 4: Compute A^n = P · D^n · P⁻¹",
    latex: `A^n = P \\cdot D^n \\cdot P^{-1} = ${matToLatex(P)} \\cdot ${matToLatex(Dn, fmtExact)} \\cdot ${matToLatex(Pinv)}`,
    explanationZh: "利用對角化展開並結合精確有理數驗證，求得最終結果。",
    explanationEn: "Expand via diagonalization and verify with exact rational arithmetic.",
  });

  // Symbolic closed-form A^n in terms of literal n (with (-2)^n parens and \cdot spacing!)
  const AnSymbolicEntries: string[][] = Array.from({ length: size }, () =>
    Array(size).fill("0")
  );
  for (let i = 0; i < size; i++) {
    for (let j = 0; j < size; j++) {
      const terms = lambdas.map((lam, k) => ({
        coeff: P[i][k] * Pinv[k][j],
        lambdaPow: lam,
        exp: "n" as const,
      }));
      AnSymbolicEntries[i][j] = fmtEntry(terms);
    }
  }
  const AnSymbolicLatex = `\\begin{pmatrix} ${AnSymbolicEntries.map((row) => row.join(" & ")).join(" \\\\ ")} \\end{pmatrix}`;

  steps.push({
    titleZh: `最終結果：A^{${n}}`,
    titleEn: `Final Result: A^{${n}}`,
    latex: `A^{${n}} = ${AnLatex}`,
    explanationZh: "以精確有理數表示最終結果。",
    explanationEn: "Final result expressed in exact rational form.",
  });

  const verifyLatex = lambdas
    .map((lam, i) => `\\lambda_{${i + 1}}^{${n}} = ${fmtPower(lam, n)}`)
    .join(",\\quad ");
  steps.push({
    titleZh: "驗證：各特徵值的 n 次方",
    titleEn: "Verification: n-th power of each eigenvalue",
    latex: verifyLatex,
    explanationZh: "對角矩陣 D^n 的對角元素即為各特徵值的 n 次方。",
    explanationEn: "Diagonal entries of D^n equal the n-th power of each eigenvalue.",
  });

  return {
    n,
    eigenvalues: lambdas,
    P,
    Pinv,
    D,
    Dn,
    An,
    AnLatex,
    AnSymbolicLatex,
    steps,
    isDiagonalizable: true,
    method: "diagonalization",
  };
}

/** Check if a matrix is diagonalizable over ℝ */
export function isDiagonalizable(A: Matrix): boolean {
  const result = computeEigen(A);
  if (result.error || result.isComplex) return false;
  const size = A.length;
  if (result.eigenvectors.length !== size) return false;
  const P: Matrix = Array.from({ length: size }, (_, i) =>
    result.eigenvectors.map((v) => v[i])
  );
  const Pinv = size === 2 ? inv2x2(P) : inv3x3(P);
  return Pinv !== null;
}

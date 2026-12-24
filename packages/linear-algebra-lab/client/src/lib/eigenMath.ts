/**
 * eigenMath.ts
 * Eigenvalue and eigenvector computation with detailed bilingual step-by-step derivations.
 * Supports 2×2 and 3×3 real matrices:
 * - Full nullspace basis for repeated eigenvalues (e.g. 2I₂, I₃, diag(1,1,4))
 * - Numerically stable 2×2 and 3×3 nullspace extraction (never [1,0] for [0,1])
 * - Robust depressed cubic solver (p=0 triple root, r=-3q/(2p) double root, clamped acos, Newton polish)
 * - Full complex conjugate eigenpair support (a ± bi and complex eigenvectors in ℂⁿ)
 * - Strict Av = λv residual verification before stamping \checkmark
 */
import { fmt as fmtShared, sqrtExact } from "./matrixMath";

export interface ComplexNumber {
  re: number;
  im: number;
}

export interface ComplexEigenpair {
  eigenvalue: ComplexNumber;
  eigenvector: ComplexNumber[];
  eigenvalueLatex: string;
  eigenvectorLatex: string;
  verified: boolean;
}

export interface EigenStep {
  titleZh: string;
  titleEn: string;
  latex: string;
  explanationZh: string;
  explanationEn: string;
}

export interface EigenResult {
  eigenvalues: number[];
  eigenvectors: number[][];
  complexPairs?: ComplexEigenpair[];
  steps: EigenStep[];
  characteristicPolynomial: string; // LaTeX
  isComplex: boolean;
  error?: string;
}

// ─── Helpers ────────────────────────────────────────────────────────────────

function fmtFrac(v: number): string {
  if (!Number.isFinite(v)) return "\\text{NaN}";
  if (Math.abs(v) < 1e-11) return "0";
  return fmtShared(v);
}

function fmtPlain(v: number): string {
  if (!Number.isFinite(v)) return "NaN";
  if (Math.abs(v) < 1e-11) return "0";
  if (Number.isInteger(v)) return String(v);
  for (let d = 2; d <= 120; d++) {
    const n = Math.round(v * d);
    if (Math.abs(n / d - v) < 1e-8) {
      return `${n}/${d}`;
    }
  }
  return String(Number(v.toPrecision(6)));
}

function fmtComplexLatex(z: ComplexNumber): string {
  const re = Math.abs(z.re) < 1e-9 ? 0 : z.re;
  const im = Math.abs(z.im) < 1e-9 ? 0 : z.im;
  if (im === 0) return fmtFrac(re);
  const absIm = Math.abs(im);
  const imMag = Math.abs(absIm - 1) < 1e-9 ? "" : fmtFrac(absIm);
  if (re === 0) return im < 0 ? `-${imMag}i` : `${imMag}i`;
  return `${fmtFrac(re)} ${im < 0 ? "-" : "+"} ${imMag}i`;
}

function fmtComplexPlain(z: ComplexNumber): string {
  const re = Math.abs(z.re) < 1e-9 ? 0 : z.re;
  const im = Math.abs(z.im) < 1e-9 ? 0 : z.im;
  if (im === 0) return fmtPlain(re);
  const absIm = Math.abs(im);
  const imMag = Math.abs(absIm - 1) < 1e-9 ? "" : fmtPlain(absIm);
  if (re === 0) return im < 0 ? `-${imMag}i` : `${imMag}i`;
  return `${fmtPlain(re)} ${im < 0 ? "-" : "+"} ${imMag}i`;
}

function complexVecLatex(v: ComplexNumber[]): string {
  return `\\begin{pmatrix} ${v.map(fmtComplexLatex).join(" \\\\ ")} \\end{pmatrix}`;
}

function cAdd(a: ComplexNumber, b: ComplexNumber): ComplexNumber {
  return { re: a.re + b.re, im: a.im + b.im };
}
function cSub(a: ComplexNumber, b: ComplexNumber): ComplexNumber {
  return { re: a.re - b.re, im: a.im - b.im };
}
function cMul(a: ComplexNumber, b: ComplexNumber): ComplexNumber {
  return { re: a.re * b.re - a.im * b.im, im: a.re * b.im + a.im * b.re };
}
function cDiv(a: ComplexNumber, b: ComplexNumber): ComplexNumber {
  const denom = b.re * b.re + b.im * b.im;
  return {
    re: (a.re * b.re + a.im * b.im) / denom,
    im: (a.im * b.re - a.re * b.im) / denom,
  };
}
function cAbs(a: ComplexNumber): number {
  return Math.hypot(a.re, a.im);
}
function cNeg(a: ComplexNumber): ComplexNumber {
  return { re: a.re === 0 ? 0 : -a.re, im: a.im === 0 ? 0 : -a.im };
}
function cConj(a: ComplexNumber): ComplexNumber {
  return { re: a.re, im: a.im === 0 ? 0 : -a.im };
}

function canonicalizeRealVec(v: number[]): number[] {
  const cleaned = v.map((x) => (Math.abs(x) < 1e-11 ? 0 : x));
  const firstNz = cleaned.find((x) => Math.abs(x) > 1e-11);
  const oriented = firstNz !== undefined && firstNz < 0 ? cleaned.map((x) => (x === 0 ? 0 : -x)) : cleaned;
  const norm = Math.hypot(...oriented);
  return norm > 1e-12 ? oriented.map((x) => (Math.abs(x / norm) < 1e-11 ? 0 : x / norm)) : oriented;
}

function niceScaleRealVec(v: number[]): number[] {
  const cleaned = v.map((x) => (Math.abs(x) < 1e-11 ? 0 : x));
  const firstNz = cleaned.find((x) => Math.abs(x) > 1e-11);
  if (firstNz === undefined) return cleaned;
  const oriented = firstNz < 0 ? cleaned.map((x) => (x === 0 ? 0 : -x)) : cleaned;
  // Scale by smallest nonzero entry if it produces clean small numbers
  const minNz = Math.min(...oriented.filter((x) => Math.abs(x) > 1e-9).map(Math.abs));
  if (minNz > 1e-9) {
    const scaled = oriented.map((x) => x / minNz);
    if (scaled.every((x) => Math.abs(x) <= 20 && Math.abs(x - Math.round(x)) < 1e-6)) {
      return scaled.map((x) => Math.round(x));
    }
  }
  return oriented;
}

function verifyRealEigenpair(A: number[][], lam: number, v: number[]): boolean {
  const n = A.length;
  if (!Number.isFinite(lam) || v.length !== n || !v.every(Number.isFinite)) return false;
  const normV = Math.hypot(...v);
  if (normV < 1e-10) return false;
  let resSq = 0;
  for (let i = 0; i < n; i++) {
    let avi = 0;
    for (let j = 0; j < n; j++) avi += A[i][j] * v[j];
    const diff = avi - lam * v[i];
    resSq += diff * diff;
  }
  const normA = Math.hypot(...A.flat());
  const scale = Math.max(1, normA, Math.abs(lam)) * normV;
  return Math.sqrt(resSq) <= 1e-5 * scale;
}

function verifyComplexEigenpair(A: number[][], lam: ComplexNumber, v: ComplexNumber[]): boolean {
  const n = A.length;
  if (v.length !== n) return false;
  const normV = Math.hypot(...v.map(cAbs));
  if (!Number.isFinite(normV) || normV < 1e-10) return false;
  let resSq = 0;
  for (let i = 0; i < n; i++) {
    let avi: ComplexNumber = { re: 0, im: 0 };
    for (let j = 0; j < n; j++) {
      avi = cAdd(avi, { re: A[i][j] * v[j].re, im: A[i][j] * v[j].im });
    }
    const lvi = cMul(lam, v[i]);
    const diff = cSub(avi, lvi);
    resSq += diff.re * diff.re + diff.im * diff.im;
  }
  const normA = Math.hypot(...A.flat());
  const scale = Math.max(1, normA, cAbs(lam)) * normV;
  return Math.sqrt(resSq) <= 1e-5 * scale;
}

function matrixToLatex(m: number[][]): string {
  const rows = m.map((row) => row.map((v) => fmtFrac(v)).join(" & "));
  return `\\begin{pmatrix} ${rows.join(" \\\\ ")} \\end{pmatrix}`;
}

function charMatrixToLatex(m: number[][]): string {
  const n = m.length;
  const rows: string[] = [];
  for (let i = 0; i < n; i++) {
    const cells: string[] = [];
    for (let j = 0; j < n; j++) {
      if (i === j) {
        const v = m[i][j];
        if (Math.abs(v) < 1e-10) {
          cells.push("-\\lambda");
        } else {
          cells.push(`${fmtFrac(v)} - \\lambda`);
        }
      } else {
        cells.push(fmtFrac(m[i][j]));
      }
    }
    rows.push(cells.join(" & "));
  }
  return `\\begin{vmatrix} ${rows.join(" \\\\ ")} \\end{vmatrix}`;
}

function formatPolyTerm(coeff: number, varLatex: string, isLeading = false): string {
  if (Math.abs(coeff) < 1e-10) return "";
  const neg = coeff < 0;
  const absStr = fmtFrac(Math.abs(coeff));
  const body = absStr === "1" && varLatex ? varLatex : `${absStr}${varLatex}`;
  if (isLeading) return neg ? `-${body}` : body;
  return neg ? `- ${body}` : `+ ${body}`;
}

function formatLambdaSub(lam: number): string {
  if (Math.abs(lam) < 1e-10) return "A";
  if (lam < 0) return `A + ${fmtFrac(-lam)} I`;
  return `A - ${fmtFrac(lam)} I`;
}

// ─── 2×2 Nullspace (returns full basis: 1 or 2 vectors) ─────────────────────

function nullSpaceBasis2(M: number[][]): number[][] {
  const scale = Math.max(1, ...M.flat().map(Math.abs));
  const tol = 1e-8 * scale;
  const r0Norm = Math.hypot(M[0][0], M[0][1]);
  const r1Norm = Math.hypot(M[1][0], M[1][1]);

  // Rank 0: entire ℝ² is the eigenspace (e.g. 2I₂)
  if (r0Norm <= tol && r1Norm <= tol) {
    return [
      [1, 0],
      [0, 1],
    ];
  }

  // Pick the row with larger norm for numerical stability
  const row = r0Norm >= r1Norm ? M[0] : M[1];
  // row[0]*x + row[1]*y = 0  ==>  (x, y) = (-row[1], row[0])
  // Example: row = [-2, 0] => [-0, -2] => [0, 1] (NOT [1, 0]!)
  const raw = [-row[1], row[0]];
  return [niceScaleRealVec(raw)];
}

function nullSpaceComplex2(A: number[][], lam: ComplexNumber): ComplexNumber[] {
  const m00 = cSub({ re: A[0][0], im: 0 }, lam);
  const m01 = { re: A[0][1], im: 0 };
  const m10 = { re: A[1][0], im: 0 };
  const m11 = cSub({ re: A[1][1], im: 0 }, lam);
  const n0 = Math.hypot(cAbs(m00), cAbs(m01));
  const n1 = Math.hypot(cAbs(m10), cAbs(m11));
  const raw: ComplexNumber[] =
    n0 >= n1 ? [cNeg(m01), m00] : [cNeg(m11), m10];
  // Scale so first nonzero entry is 1 when clean
  const pivot = cAbs(raw[0]) > 1e-9 ? raw[0] : raw[1];
  if (cAbs(pivot) > 1e-9) {
    return raw.map((z) => {
      const q = cDiv(z, pivot);
      return {
        re: Math.abs(q.re) < 1e-10 ? 0 : q.re,
        im: Math.abs(q.im) < 1e-10 ? 0 : q.im,
      };
    });
  }
  return raw;
}

// ─── 2×2 Eigenvalue Computation ─────────────────────────────────────────────

function solve2x2(A: number[][]): EigenResult {
  const steps: EigenStep[] = [];
  const a = A[0][0],
    b = A[0][1],
    c = A[1][0],
    d = A[1][1];

  steps.push({
    titleZh: "第一步：建立特徵方程式",
    titleEn: "Step 1: Set Up Characteristic Equation",
    latex: `\\det(A - \\lambda I) = 0`,
    explanationZh: "特徵值 λ 滿足行列式 det(A − λI) = 0。",
    explanationEn: "Eigenvalues λ satisfy the determinant equation det(A − λI) = 0.",
  });

  const trA = a + d;
  const detA = a * d - b * c;
  const charMatLatex = charMatrixToLatex(A);
  steps.push({
    titleZh: "第二步：展開行列式",
    titleEn: "Step 2: Expand the Determinant",
    latex: `${charMatLatex} = (${fmtFrac(a)} - \\lambda)(${fmtFrac(d)} - \\lambda) - (${fmtFrac(b)})(${fmtFrac(c)})`,
    explanationZh: "對 2×2 矩陣展開行列式：(a − λ)(d − λ) − bc。",
    explanationEn: "Expand the 2×2 determinant: (a − λ)(d − λ) − bc.",
  });

  const trTerm = formatPolyTerm(-trA, "\\lambda");
  const detTerm = formatPolyTerm(detA, "");
  const charPoly = [`\\lambda^2`, trTerm, detTerm].filter(Boolean).join(" ") + " = 0";

  steps.push({
    titleZh: "第三步：整理為二次特徵多項式",
    titleEn: "Step 3: Simplify to Characteristic Polynomial",
    latex: charPoly,
    explanationZh: `展開後得到：λ² − tr(A)λ + det(A) = 0，其中 tr(A) = ${fmtPlain(trA)}，det(A) = ${fmtPlain(detA)}。`,
    explanationEn: `Expanding gives: λ² − tr(A)λ + det(A) = 0, where tr(A) = ${fmtPlain(trA)}, det(A) = ${fmtPlain(detA)}.`,
  });

  const disc = trA * trA - 4 * detA;
  const discTol = 1e-10 * Math.max(1, trA * trA, Math.abs(4 * detA));
  const detLatex = detA < 0 ? `(${fmtFrac(detA)})` : fmtFrac(detA);
  const trLatex = trA < 0 ? `(${fmtFrac(trA)})` : fmtFrac(trA);

  steps.push({
    titleZh: "第四步：計算判別式 Δ",
    titleEn: "Step 4: Compute Discriminant Δ",
    latex: `\\Delta = \\text{tr}(A)^2 - 4\\det(A) = ${trLatex}^2 - 4 \\cdot ${detLatex} = ${fmtFrac(disc)}`,
    explanationZh:
      disc > discTol
        ? "Δ > 0，方程有兩個相異實數特徵值。"
        : Math.abs(disc) <= discTol
          ? "Δ = 0，方程有一個重複實數特徵值（代數重數為 2）。"
          : "Δ < 0，方程有一對共軛複數特徵值 a ± bi。",
    explanationEn:
      disc > discTol
        ? "Δ > 0: two distinct real eigenvalues."
        : Math.abs(disc) <= discTol
          ? "Δ = 0: one repeated real eigenvalue (algebraic multiplicity 2)."
          : "Δ < 0: a complex conjugate pair of eigenvalues a ± bi.",
  });

  // Complex conjugate pair case!
  if (disc < -discTol) {
    const re = Math.abs(trA / 2) < 1e-12 ? 0 : trA / 2;
    const im = Math.sqrt(-disc) / 2;
    const lam1: ComplexNumber = { re, im };
    const lam2: ComplexNumber = { re, im: -im };
    const v1 = nullSpaceComplex2(A, lam1);
    const v2 = v1.map(cConj);
    const ok1 = verifyComplexEigenpair(A, lam1, v1);
    const ok2 = verifyComplexEigenpair(A, lam2, v2);

    steps.push({
      titleZh: "第五步：求共軛複數特徵值",
      titleEn: "Step 5: Solve Complex Conjugate Eigenvalues",
      latex: `\\lambda_{1,2} = \\frac{${fmtFrac(trA)} \\pm i\\sqrt{${fmtFrac(-disc)}}}{2} = ${fmtComplexLatex(lam1)},\\; ${fmtComplexLatex(lam2)}`,
      explanationZh: `判別式為負，得到一對共軛複數特徵值 λ₁ = ${fmtComplexPlain(lam1)}，λ₂ = ${fmtComplexPlain(lam2)}（幾何上對應旋轉與縮放）。`,
      explanationEn: `Negative discriminant yields a complex conjugate pair λ₁ = ${fmtComplexPlain(lam1)}, λ₂ = ${fmtComplexPlain(lam2)} (geometrically a rotation-scaling).`,
    });

    const complexPairs: ComplexEigenpair[] = [
      {
        eigenvalue: lam1,
        eigenvector: v1,
        eigenvalueLatex: fmtComplexLatex(lam1),
        eigenvectorLatex: complexVecLatex(v1),
        verified: ok1,
      },
      {
        eigenvalue: lam2,
        eigenvector: v2,
        eigenvalueLatex: fmtComplexLatex(lam2),
        eigenvectorLatex: complexVecLatex(v2),
        verified: ok2,
      },
    ];

    complexPairs.forEach((pair, idx) => {
      steps.push({
        titleZh: `第六步（λ${idx + 1} = ${fmtComplexPlain(pair.eigenvalue)}）：複數特徵向量與驗證`,
        titleEn: `Step 6 (λ${idx + 1} = ${fmtComplexPlain(pair.eigenvalue)}): Complex Eigenvector & Verification`,
        latex: `\\mathbf{v}_{${idx + 1}} = ${pair.eigenvectorLatex},\\quad A\\mathbf{v}_{${idx + 1}} = \\lambda_{${idx + 1}}\\mathbf{v}_{${idx + 1}}${pair.verified ? " \\checkmark" : ""}`,
        explanationZh: `在複數空間 ℂ² 中求解 (A − λI)v = 0，並驗證 Av = λv。`,
        explanationEn: `Solve (A − λI)v = 0 in ℂ² and verify Av = λv.`,
      });
    });

    return {
      eigenvalues: [],
      eigenvectors: [],
      complexPairs,
      steps,
      characteristicPolynomial: charPoly,
      isComplex: true,
    };
  }

  const sqrtDisc = Math.sqrt(Math.max(0, disc));
  const lambda1 = (trA + sqrtDisc) / 2;
  const lambda2 = (trA - sqrtDisc) / 2;
  const isRepeated = Math.abs(disc) <= discTol;

  if (isRepeated) {
    steps.push({
      titleZh: "第五步：求解特徵值（重根）",
      titleEn: "Step 5: Solve for Eigenvalue (Repeated Root)",
      latex: `\\lambda = \\frac{\\text{tr}(A)}{2} = \\frac{${fmtFrac(trA)}}{2} = ${fmtFrac(lambda1)}`,
      explanationZh: `判別式為零，重複特徵值 λ = ${fmtPlain(lambda1)}（代數重數 2）。`,
      explanationEn: `Discriminant is zero; repeated eigenvalue λ = ${fmtPlain(lambda1)} (algebraic multiplicity 2).`,
    });
  } else {
    steps.push({
      titleZh: "第五步：用求根公式求特徵值",
      titleEn: "Step 5: Apply Quadratic Formula",
      latex: `\\lambda = \\frac{${fmtFrac(trA)} \\pm \\sqrt{${fmtFrac(disc)}}}{2} = \\frac{${fmtFrac(trA)} \\pm ${sqrtExact(disc)}}{2}`,
      explanationZh: "代入求根公式，得到兩個相異實數特徵值。",
      explanationEn: "Applying the quadratic formula gives two distinct real eigenvalues.",
    });
    steps.push({
      titleZh: "特徵值結果",
      titleEn: "Eigenvalue Results",
      latex: `\\lambda_1 = ${fmtFrac(lambda1)}, \\quad \\lambda_2 = ${fmtFrac(lambda2)}`,
      explanationZh: `λ₁ = ${fmtPlain(lambda1)}，λ₂ = ${fmtPlain(lambda2)}。`,
      explanationEn: `λ₁ = ${fmtPlain(lambda1)}, λ₂ = ${fmtPlain(lambda2)}.`,
    });
  }

  const distinctLambdas = isRepeated ? [lambda1] : [lambda1, lambda2];
  const outEigenvalues: number[] = [];
  const outEigenvectors: number[][] = [];

  for (const lam of distinctLambdas) {
    const A_lI = [
      [a - lam, b],
      [c, d - lam],
    ];

    steps.push({
      titleZh: `第六步（λ = ${fmtPlain(lam)}）：建立 (A − λI)v = 0`,
      titleEn: `Step 6 (λ = ${fmtPlain(lam)}): Form (A − λI)v = 0`,
      latex: `${formatLambdaSub(lam)} = \\begin{pmatrix} ${fmtFrac(a - lam)} & ${fmtFrac(b)} \\\\ ${fmtFrac(c)} & ${fmtFrac(d - lam)} \\end{pmatrix}`,
      explanationZh: `將 λ = ${fmtPlain(lam)} 代入 A − λI，求解零空間基底。`,
      explanationEn: `Substitute λ = ${fmtPlain(lam)} into A − λI and compute a basis for its null space.`,
    });

    const basisRaw = nullSpaceBasis2(A_lI);
    for (const rawVec of basisRaw) {
      const idx = outEigenvectors.length + 1;
      const evNorm = canonicalizeRealVec(rawVec);
      outEigenvalues.push(lam);
      outEigenvectors.push(evNorm);

      steps.push({
        titleZh: `求特徵向量 v${idx}（λ = ${fmtPlain(lam)}）`,
        titleEn: `Find Eigenvector v${idx} (λ = ${fmtPlain(lam)})`,
        latex: `\\mathbf{v}_{${idx}} = \\begin{pmatrix} ${fmtFrac(rawVec[0])} \\\\ ${fmtFrac(rawVec[1])} \\end{pmatrix}, \\quad \\widehat{\\mathbf{v}}_{${idx}} = \\begin{pmatrix} ${fmtFrac(evNorm[0])} \\\\ ${fmtFrac(evNorm[1])} \\end{pmatrix}`,
        explanationZh:
          basisRaw.length > 1
            ? `A − λI 為零矩陣，特徵空間維度為 2，取標準基底向量 v${idx}。`
            : `由齊次方程求解零空間，取最簡方向向量並單位化。`,
        explanationEn:
          basisRaw.length > 1
            ? `A − λI is the zero matrix, so the eigenspace has dimension 2; take basis vector v${idx}.`
            : `Solve the homogeneous null space to obtain the eigenvector and its unit direction.`,
      });
    }

    if (isRepeated && basisRaw.length < 2) {
      steps.push({
        titleZh: "幾何重數小於代數重數（不可對角化）",
        titleEn: "Geometric Multiplicity < Algebraic Multiplicity (Defective)",
        latex: `\\dim \\ker(A - ${fmtFrac(lam)} I) = 1 < 2`,
        explanationZh: `λ = ${fmtPlain(lam)} 的代數重數為 2，但只有 1 個線性獨立特徵向量，因此 A 不可對角化。`,
        explanationEn: `λ = ${fmtPlain(lam)} has algebraic multiplicity 2 but only 1 linearly independent eigenvector, so A is not diagonalizable.`,
      });
    }
  }

  // Verification with strict residual check before stamping \checkmark
  for (let k = 0; k < outEigenvalues.length; k++) {
    const lam = outEigenvalues[k];
    const ev = outEigenvectors[k];
    const Av = [a * ev[0] + b * ev[1], c * ev[0] + d * ev[1]];
    const verified = verifyRealEigenpair(A, lam, ev);
    steps.push({
      titleZh: `驗證：A·v${k + 1} = λ${k + 1}·v${k + 1}`,
      titleEn: `Verification: A·v${k + 1} = λ${k + 1}·v${k + 1}`,
      latex: `A \\mathbf{v}_{${k + 1}} = \\begin{pmatrix} ${fmtFrac(Av[0])} \\\\ ${fmtFrac(Av[1])} \\end{pmatrix} ${verified ? "=" : "\\neq"} ${fmtFrac(lam)} \\begin{pmatrix} ${fmtFrac(ev[0])} \\\\ ${fmtFrac(ev[1])} \\end{pmatrix}${verified ? " \\checkmark" : ""}`,
      explanationZh: verified
        ? "計算 A·v 並通過殘差檢驗，確認等於 λ·v。"
        : "殘差檢驗未通過，此候選向量並非有效特徵向量。",
      explanationEn: verified
        ? "Compute A·v and confirm the residual check passes: A·v = λ·v."
        : "Residual check failed; this candidate is not a valid eigenvector.",
    });
  }

  return {
    eigenvalues: outEigenvalues,
    eigenvectors: outEigenvectors,
    steps,
    characteristicPolynomial: charPoly,
    isComplex: false,
  };
}

// ─── 3×3 Eigenvalue Computation ─────────────────────────────────────────────

function det3(m: number[][]): number {
  return (
    m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) -
    m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) +
    m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0])
  );
}

function det2(m: number[][]): number {
  return m[0][0] * m[1][1] - m[0][1] * m[1][0];
}

interface CubicRoots {
  real: number[];
  complex: ComplexNumber[];
}

function polishCubicRoot(x0: number, c2: number, c1: number, c0: number): number {
  let x = x0;
  for (let i = 0; i < 6; i++) {
    const f = ((x + c2) * x + c1) * x + c0;
    const df = (3 * x + 2 * c2) * x + c1;
    if (Math.abs(df) < 1e-12) break;
    const step = f / df;
    x -= step;
    if (Math.abs(step) < 1e-14) break;
  }
  return Math.abs(x) < 1e-12 ? 0 : x;
}

/**
 * Solve monic cubic x³ + c2·x² + c1·x + c0 = 0.
 * Handles:
 * - Triple root (p === 0, q === 0) without 0/0 → NaN
 * - Double root (r = -3q/(2p) → [r, r, -2r])
 * - Three distinct real roots with Math.acos clamped to [-1, 1]
 * - One real root + complex conjugate pair a ± bi
 */
export function solveCubicExact(c2: number, c1: number, c0: number): CubicRoots {
  const shift = c2 / 3;
  const p = c1 - (c2 * c2) / 3;
  const q = (2 * c2 * c2 * c2) / 27 - (c2 * c1) / 3 + c0;

  const scale = Math.max(
    1,
    Math.abs(c2),
    Math.sqrt(Math.abs(c1)),
    Math.cbrt(Math.abs(c0))
  );
  const pTol = 1e-11 * scale * scale;
  const qTol = 1e-11 * scale * scale * scale;

  // Case 1: p === 0 and q === 0 → triple root t = 0
  if (Math.abs(p) <= pTol && Math.abs(q) <= qTol) {
    const root = Math.abs(-shift) < 1e-12 ? 0 : -shift;
    return { real: [root, root, root], complex: [] };
  }

  // Case 2: p === 0 and q !== 0 → t³ = -q (1 real + 2 complex conjugate)
  if (Math.abs(p) <= pTol) {
    const u = Math.cbrt(-q);
    const r1 = polishCubicRoot(u - shift, c2, c1, c0);
    const re = -u / 2 - shift;
    const im = Math.abs((u * Math.sqrt(3)) / 2);
    return {
      real: [r1],
      complex: [
        { re: Math.abs(re) < 1e-12 ? 0 : re, im },
        { re: Math.abs(re) < 1e-12 ? 0 : re, im: -im },
      ],
    };
  }

  // Case 3: p !== 0
  const halfQ = q / 2;
  const thirdP = p / 3;
  const disc = halfQ * halfQ + thirdP * thirdP * thirdP;
  const dTol =
    1e-11 * Math.max(1, halfQ * halfQ, Math.abs(thirdP * thirdP * thirdP));

  if (disc < -dTol) {
    // Three distinct real roots — trigonometric method with clamped acos
    const m = 2 * Math.sqrt(-p / 3);
    const rawArg = (3 * q) / (p * m);
    const clampedArg = Math.max(-1, Math.min(1, rawArg));
    const theta = Math.acos(clampedArg) / 3;
    const rawRoots = [
      m * Math.cos(theta) - shift,
      m * Math.cos(theta - (2 * Math.PI) / 3) - shift,
      m * Math.cos(theta - (4 * Math.PI) / 3) - shift,
    ].map((r) => polishCubicRoot(r, c2, c1, c0));
    return { real: rawRoots, complex: [] };
  }

  if (Math.abs(disc) <= dTol) {
    // Double root: (t - r)²(t + 2r) = t³ - 3r²t + 2r³  ==>  r = -3q/(2p)
    const r = (-3 * q) / (2 * p);
    const rDouble = r - shift;
    const rSingle = polishCubicRoot(-2 * r - shift, c2, c1, c0);
    return {
      real: [
        Math.abs(rDouble) < 1e-12 ? 0 : rDouble,
        Math.abs(rDouble) < 1e-12 ? 0 : rDouble,
        rSingle,
      ],
      complex: [],
    };
  }

  // disc > dTol: one real root + complex conjugate pair
  const sqrtD = Math.sqrt(disc);
  const u = Math.cbrt(-halfQ + sqrtD);
  const v = Math.cbrt(-halfQ - sqrtD);
  const r1 = polishCubicRoot(u + v - shift, c2, c1, c0);
  const re = -(u + v) / 2 - shift;
  const im = Math.abs(((u - v) * Math.sqrt(3)) / 2);

  if (im <= 1e-7 * scale) {
    const rd = Math.abs(re) < 1e-12 ? 0 : re;
    return { real: [r1, rd, rd], complex: [] };
  }

  return {
    real: [r1],
    complex: [
      { re: Math.abs(re) < 1e-12 ? 0 : re, im },
      { re: Math.abs(re) < 1e-12 ? 0 : re, im: -im },
    ],
  };
}

/** Return ALL linearly independent basis vectors of ker(M) for a 3×3 matrix */
function nullSpaceBasis3(M: number[][]): number[][] {
  const m = M.map((r) => [...r]);
  const scale = Math.max(1, ...M.flat().map(Math.abs));
  const eps = 1e-7 * scale;
  let pivotRow = 0;
  const pivotCols: number[] = [];

  for (let col = 0; col < 3 && pivotRow < 3; col++) {
    let maxRow = pivotRow;
    for (let r = pivotRow + 1; r < 3; r++) {
      if (Math.abs(m[r][col]) > Math.abs(m[maxRow][col])) maxRow = r;
    }
    if (Math.abs(m[maxRow][col]) <= eps) continue;
    [m[pivotRow], m[maxRow]] = [m[maxRow], m[pivotRow]];
    const pv = m[pivotRow][col];
    m[pivotRow] = m[pivotRow].map((v) => v / pv);
    for (let r = 0; r < 3; r++) {
      if (r !== pivotRow) {
        const factor = m[r][col];
        if (Math.abs(factor) > 0) {
          m[r] = m[r].map((v, j) => v - factor * m[pivotRow][j]);
        }
      }
    }
    pivotCols.push(col);
    pivotRow++;
  }

  const freeCols = [0, 1, 2].filter((c) => !pivotCols.includes(c));
  if (freeCols.length === 0) {
    // Near-singular fallback: pick vector corresponding to smallest residual via cross products of rows
    const pairs: [number[], number[]][] = [
      [M[0], M[1]],
      [M[0], M[2]],
      [M[1], M[2]],
    ];
    let best = [0, 0, 0];
    let bestNorm = 0;
    for (const [r1, r2] of pairs) {
      const cr = [
        r1[1] * r2[2] - r1[2] * r2[1],
        r1[2] * r2[0] - r1[0] * r2[2],
        r1[0] * r2[1] - r1[1] * r2[0],
      ];
      const n = Math.hypot(...cr);
      if (n > bestNorm) {
        bestNorm = n;
        best = cr;
      }
    }
    return bestNorm > 1e-12 ? [niceScaleRealVec(best)] : [];
  }

  return freeCols.map((freeCol) => {
    const v = [0, 0, 0];
    v[freeCol] = 1;
    for (let i = 0; i < pivotCols.length; i++) {
      v[pivotCols[i]] = -m[i][freeCol];
    }
    return niceScaleRealVec(v);
  });
}

/** Complex nullspace vector for 3×3 matrix A - λI */
function nullSpaceComplex3(A: number[][], lam: ComplexNumber): ComplexNumber[] {
  const m: ComplexNumber[][] = A.map((row, i) =>
    row.map((val, j) =>
      i === j ? cSub({ re: val, im: 0 }, lam) : { re: val, im: 0 }
    )
  );
  const scale = Math.max(1, ...m.flat().map(cAbs));
  const eps = 1e-7 * scale;
  let pivotRow = 0;
  const pivotCols: number[] = [];

  for (let col = 0; col < 3 && pivotRow < 3; col++) {
    let maxRow = pivotRow;
    for (let r = pivotRow + 1; r < 3; r++) {
      if (cAbs(m[r][col]) > cAbs(m[maxRow][col])) maxRow = r;
    }
    if (cAbs(m[maxRow][col]) <= eps) continue;
    [m[pivotRow], m[maxRow]] = [m[maxRow], m[pivotRow]];
    const pv = m[pivotRow][col];
    m[pivotRow] = m[pivotRow].map((cell) => cDiv(cell, pv));
    for (let r = 0; r < 3; r++) {
      if (r === pivotRow) continue;
      const factor = m[r][col];
      if (cAbs(factor) > 0) {
        m[r] = m[r].map((cell, j) => cSub(cell, cMul(factor, m[pivotRow][j])));
      }
    }
    pivotCols.push(col);
    pivotRow++;
  }

  const freeCols = [0, 1, 2].filter((c) => !pivotCols.includes(c));
  const freeCol = freeCols[0] ?? 2;
  const v: ComplexNumber[] = [
    { re: 0, im: 0 },
    { re: 0, im: 0 },
    { re: 0, im: 0 },
  ];
  v[freeCol] = { re: 1, im: 0 };
  for (let i = 0; i < pivotCols.length; i++) {
    v[pivotCols[i]] = cNeg(m[i][freeCol]);
  }
  return v.map((z) => ({
    re: Math.abs(z.re) < 1e-10 ? 0 : z.re,
    im: Math.abs(z.im) < 1e-10 ? 0 : z.im,
  }));
}

function solve3x3(A: number[][]): EigenResult {
  const steps: EigenStep[] = [];

  steps.push({
    titleZh: "第一步：建立特徵方程式",
    titleEn: "Step 1: Set Up Characteristic Equation",
    latex: `\\det(A - \\lambda I) = 0`,
    explanationZh: "特徵值 λ 滿足 det(A − λI) = 0。對 3×3 矩陣，這將展開為三次多項式。",
    explanationEn: "Eigenvalues λ satisfy det(A − λI) = 0. For a 3×3 matrix, this expands to a cubic polynomial.",
  });

  const charMatLatex = charMatrixToLatex(A);
  steps.push({
    titleZh: "第二步：寫出 A − λI",
    titleEn: "Step 2: Write Out A − λI",
    latex: `A - \\lambda I = ${charMatLatex}`,
    explanationZh: "將 λI 從 A 中減去，對角線元素各減去 λ。",
    explanationEn: "Subtract λI from A; each diagonal entry becomes (aᵢᵢ − λ).",
  });

  const trA = A[0][0] + A[1][1] + A[2][2];
  const detA = det3(A);
  const m11 = det2([
    [A[1][1], A[1][2]],
    [A[2][1], A[2][2]],
  ]);
  const m22 = det2([
    [A[0][0], A[0][2]],
    [A[2][0], A[2][2]],
  ]);
  const m33 = det2([
    [A[0][0], A[0][1]],
    [A[1][0], A[1][1]],
  ]);
  const sumMinors = m11 + m22 + m33;

  const c2 = -trA;
  const c1 = sumMinors;
  const c0 = -detA;

  const charPoly =
    [
      "\\lambda^3",
      formatPolyTerm(c2, "\\lambda^2"),
      formatPolyTerm(c1, "\\lambda"),
      formatPolyTerm(c0, ""),
    ]
      .filter(Boolean)
      .join(" ") + " = 0";

  steps.push({
    titleZh: "第三步：展開行列式，得特徵多項式",
    titleEn: "Step 3: Expand Determinant — Characteristic Polynomial",
    latex: charPoly,
    explanationZh: `利用餘子式展開，整理後得三次特徵多項式。其中 tr(A) = ${fmtPlain(trA)}，主 2×2 子式之和 = ${fmtPlain(sumMinors)}，det(A) = ${fmtPlain(detA)}。`,
    explanationEn: `Using cofactor expansion gives the cubic characteristic polynomial with tr(A) = ${fmtPlain(trA)}, sum of principal 2×2 minors = ${fmtPlain(sumMinors)}, det(A) = ${fmtPlain(detA)}.`,
  });

  steps.push({
    titleZh: "第四步：求解三次方程式",
    titleEn: "Step 4: Solve the Cubic Equation",
    latex: charPoly,
    explanationZh: "使用降冪三次式（Cardano 公式 / 三角法）求解全部實數與複數根。",
    explanationEn: "Solve the depressed cubic via Cardano's formula / trigonometric method for all real and complex roots.",
  });

  const { real: rawRealRoots, complex: rawComplexRoots } = solveCubicExact(c2, c1, c0);

  // Group distinct real roots with algebraic multiplicities
  const realGroups: Array<{ value: number; algMult: number }> = [];
  const sortedReal = [...rawRealRoots].sort((x, y) => y - x);
  for (const r of sortedReal) {
    const clean = Math.abs(r - Math.round(r)) < 1e-8 ? Math.round(r) : r;
    const existing = realGroups.find((g) => Math.abs(g.value - clean) < 1e-6);
    if (existing) {
      existing.algMult += 1;
    } else {
      realGroups.push({ value: clean, algMult: 1 });
    }
  }

  const allEigenLatex: string[] = [];
  realGroups.forEach((g) => {
    const idx = allEigenLatex.length + 1;
    const multNote = g.algMult > 1 ? `\\;(\\times ${g.algMult})` : "";
    allEigenLatex.push(`\\lambda_{${idx}} = ${fmtFrac(g.value)}${multNote}`);
  });
  rawComplexRoots.forEach((z) => {
    const idx = allEigenLatex.length + 1;
    allEigenLatex.push(`\\lambda_{${idx}} = ${fmtComplexLatex(z)}`);
  });

  steps.push({
    titleZh: "特徵值結果",
    titleEn: "Eigenvalue Results",
    latex: allEigenLatex.join(", \\quad "),
    explanationZh:
      rawComplexRoots.length > 0
        ? `求得 ${rawRealRoots.length} 個實數特徵值與 1 對共軛複數特徵值。`
        : `求得 ${realGroups.length} 個相異實數特徵值（含重數共 3 個根）。`,
    explanationEn:
      rawComplexRoots.length > 0
        ? `Found ${rawRealRoots.length} real eigenvalue(s) and 1 complex conjugate pair.`
        : `Found ${realGroups.length} distinct real eigenvalue(s) (3 roots counting multiplicity).`,
  });

  const outEigenvalues: number[] = [];
  const outEigenvectors: number[][] = [];

  for (const group of realGroups) {
    const lam = group.value;
    const A_lI = A.map((row, i) => row.map((v, j) => (i === j ? v - lam : v)));

    steps.push({
      titleZh: `第五步（λ = ${fmtPlain(lam)}）：建立並化簡 (A − λI)v = 0`,
      titleEn: `Step 5 (λ = ${fmtPlain(lam)}): Form and Row-Reduce (A − λI)v = 0`,
      latex: `${formatLambdaSub(lam)} = ${matrixToLatex(A_lI)}`,
      explanationZh: `代入 λ = ${fmtPlain(lam)}，進行列化簡求零空間的完整基底。`,
      explanationEn: `Substitute λ = ${fmtPlain(lam)} and row-reduce to compute a full basis of the null space.`,
    });

    const basisRaw = nullSpaceBasis3(A_lI);
    for (const rawVec of basisRaw) {
      const idx = outEigenvectors.length + 1;
      const evNorm = canonicalizeRealVec(rawVec);
      outEigenvalues.push(lam);
      outEigenvectors.push(evNorm);

      steps.push({
        titleZh: `特徵向量 v${idx}（λ = ${fmtPlain(lam)}）`,
        titleEn: `Eigenvector v${idx} (λ = ${fmtPlain(lam)})`,
        latex: `\\mathbf{v}_{${idx}} = \\begin{pmatrix} ${fmtFrac(rawVec[0])} \\\\ ${fmtFrac(rawVec[1])} \\\\ ${fmtFrac(rawVec[2])} \\end{pmatrix}, \\quad \\widehat{\\mathbf{v}}_{${idx}} = \\begin{pmatrix} ${fmtFrac(evNorm[0])} \\\\ ${fmtFrac(evNorm[1])} \\\\ ${fmtFrac(evNorm[2])} \\end{pmatrix}`,
        explanationZh: `由列化簡後的零空間取基底向量 v${idx}。`,
        explanationEn: `Take null-space basis vector v${idx} from the row-reduced system.`,
      });

      const Av = [0, 0, 0];
      for (let i = 0; i < 3; i++) {
        for (let j = 0; j < 3; j++) Av[i] += A[i][j] * evNorm[j];
      }
      const verified = verifyRealEigenpair(A, lam, evNorm);
      steps.push({
        titleZh: `驗證：A·v${idx} = λ${idx}·v${idx}`,
        titleEn: `Verification: A·v${idx} = λ${idx}·v${idx}`,
        latex: `A \\mathbf{v}_{${idx}} = \\begin{pmatrix} ${fmtFrac(Av[0])} \\\\ ${fmtFrac(Av[1])} \\\\ ${fmtFrac(Av[2])} \\end{pmatrix} ${verified ? "=" : "\\neq"} ${fmtFrac(lam)} \\begin{pmatrix} ${fmtFrac(evNorm[0])} \\\\ ${fmtFrac(evNorm[1])} \\\\ ${fmtFrac(evNorm[2])} \\end{pmatrix}${verified ? " \\checkmark" : ""}`,
        explanationZh: verified
          ? "計算 A·v 並通過殘差檢驗，確認等於 λ·v。"
          : "殘差檢驗未通過，此候選向量並非有效特徵向量。",
        explanationEn: verified
          ? "Compute A·v and confirm the residual check passes: A·v = λ·v."
          : "Residual check failed; this candidate is not a valid eigenvector.",
      });
    }
  }

  let complexPairs: ComplexEigenpair[] | undefined;
  if (rawComplexRoots.length > 0) {
    const z1 = rawComplexRoots[0];
    const z2 = rawComplexRoots[1];
    const cv1 = nullSpaceComplex3(A, z1);
    const cv2 = cv1.map(cConj);
    const ok1 = verifyComplexEigenpair(A, z1, cv1);
    const ok2 = verifyComplexEigenpair(A, z2, cv2);
    complexPairs = [
      {
        eigenvalue: z1,
        eigenvector: cv1,
        eigenvalueLatex: fmtComplexLatex(z1),
        eigenvectorLatex: complexVecLatex(cv1),
        verified: ok1,
      },
      {
        eigenvalue: z2,
        eigenvector: cv2,
        eigenvalueLatex: fmtComplexLatex(z2),
        eigenvectorLatex: complexVecLatex(cv2),
        verified: ok2,
      },
    ];
    complexPairs.forEach((pair, idx) => {
      steps.push({
        titleZh: `複數特徵對（λ = ${fmtComplexPlain(pair.eigenvalue)}）`,
        titleEn: `Complex Eigenpair (λ = ${fmtComplexPlain(pair.eigenvalue)})`,
        latex: `\\lambda = ${pair.eigenvalueLatex},\\quad \\mathbf{v} = ${pair.eigenvectorLatex},\\quad A\\mathbf{v} = \\lambda\\mathbf{v}${pair.verified ? " \\checkmark" : ""}`,
        explanationZh: `在複數空間 ℂ³ 中求解第 ${idx + 1} 個共軛特徵向量並驗證 Av = λv。`,
        explanationEn: `Compute complex conjugate eigenvector ${idx + 1} in ℂ³ and verify Av = λv.`,
      });
    });
  }

  return {
    eigenvalues: outEigenvalues,
    eigenvectors: outEigenvectors,
    complexPairs,
    steps,
    characteristicPolynomial: charPoly,
    isComplex: rawComplexRoots.length > 0,
  };
}

// ─── Public API ──────────────────────────────────────────────────────────────

export function computeEigen(matrix: number[][]): EigenResult {
  const n = matrix.length;
  if (
    (n !== 2 && n !== 3) ||
    matrix.some((row) => row.length !== n || row.some((v) => !Number.isFinite(v)))
  ) {
    return {
      eigenvalues: [],
      eigenvectors: [],
      steps: [],
      characteristicPolynomial: "",
      isComplex: false,
      error: "僅支援有限數值的 2×2 及 3×3 方陣。 / Only finite 2×2 and 3×3 square matrices are supported.",
    };
  }
  if (n === 2) return solve2x2(matrix);
  return solve3x3(matrix);
}

// ============================================================
// parametricSystem.ts — Symbolic Parameter k Case Analysis (HKDSE M2)
// Parses linear-in-k entries (e.g. k, -k, 2k+1, (k-3)/2, 1/3),
// computes exact polynomial det(A(k)) and det(A_i(k)),
// finds exact roots, and classifies Unique / Infinite / No Solution cases!
// ============================================================

import {
  type Rational,
  rat,
  fromFloat,
  add,
  sub,
  mul,
  div,
  neg,
  isZero,
  toNumber,
  ratToLatex,
  gcdBigInt,
  absRat,
  eqRat,
} from "./rational";
import { solveLinearSystem, type SystemResult } from "./linearSystem";
import { solveCubicExact } from "./eigenMath";

/** Affine expression in k: slope * k + constant */
export interface AffineK {
  slope: Rational;
  constant: Rational;
}

/** Exact polynomial in k: coeffs[i] is coefficient of k^i */
export type PolyK = Rational[];

export interface ParametricCriticalCase {
  kValue: number;
  kRational: Rational | null;
  kLatex: string;
  type: "unique" | "infinite" | "none";
  systemResult: SystemResult;
  solutionLatex?: string;
  contradictionLatex?: string;
}

export interface ParametricSystemAnalysis {
  hasParam: boolean;
  isSquare: boolean;
  n: number;
  m: number;
  detPoly: PolyK;
  detLatex: string;
  detFactoredLatex: string;
  detIdenticallyZero: boolean;
  alwaysUnique: boolean;
  cramerNumLatex: string[];
  criticalCases: ParametricCriticalCase[];
  matrixLatex: string;
  augmentedLatex: string;
}

const ZERO = rat(0n);
const ONE = rat(1n);

// ─── Affine parser for single cell (supports k, 2k-1, (k+1)/2, -k/3, 1/3) ────

type Tok =
  | { kind: "num"; text: string }
  | { kind: "k" }
  | { kind: "op"; text: string }
  | { kind: "eof" };

function tokenizeAffine(src: string): Tok[] | null {
  const s = src.trim().replace(/−/g, "-").replace(/×/g, "*").replace(/÷/g, "/");
  const tokens: Tok[] = [];
  let i = 0;
  while (i < s.length) {
    const ch = s[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    const numMatch = s.slice(i).match(/^(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?/);
    if (numMatch) {
      tokens.push({ kind: "num", text: numMatch[0] });
      i += numMatch[0].length;
      continue;
    }
    if (ch === "k" || ch === "K") {
      tokens.push({ kind: "k" });
      i++;
      continue;
    }
    if ("+-*/()".includes(ch)) {
      tokens.push({ kind: "op", text: ch });
      i++;
      continue;
    }
    return null;
  }
  tokens.push({ kind: "eof" });
  return tokens;
}

class AffineParser {
  private pos = 0;
  constructor(private readonly tokens: Tok[]) {}
  private peek(): Tok {
    return this.tokens[this.pos];
  }
  private consume(): Tok {
    return this.tokens[this.pos++];
  }

  parse(): AffineK {
    const res = this.parseAdd();
    if (this.peek().kind !== "eof") throw new Error("Unexpected token");
    return res;
  }

  private parseAdd(): AffineK {
    let left = this.parseMul();
    while (
      this.peek().kind === "op" &&
      ((this.peek() as { kind: "op"; text: string }).text === "+" ||
        (this.peek() as { kind: "op"; text: string }).text === "-")
    ) {
      const op = (this.consume() as { kind: "op"; text: string }).text;
      const right = this.parseMul();
      left =
        op === "+"
          ? { slope: add(left.slope, right.slope), constant: add(left.constant, right.constant) }
          : { slope: sub(left.slope, right.slope), constant: sub(left.constant, right.constant) };
    }
    return left;
  }

  private parseMul(): AffineK {
    let left = this.parseUnary();
    while (true) {
      const next = this.peek();
      if (next.kind === "op" && (next.text === "*" || next.text === "/")) {
        const op = (this.consume() as { kind: "op"; text: string }).text;
        const right = this.parseUnary();
        if (op === "/") {
          if (!isZero(right.slope) || isZero(right.constant)) {
            throw new Error("Denominator must be a nonzero constant");
          }
          left = {
            slope: div(left.slope, right.constant),
            constant: div(left.constant, right.constant),
          };
        } else {
          left = this.mulAffine(left, right);
        }
      } else if (next.kind === "k" || (next.kind === "op" && next.text === "(")) {
        const right = this.parsePrimary();
        left = this.mulAffine(left, right);
      } else {
        break;
      }
    }
    return left;
  }

  private mulAffine(a: AffineK, b: AffineK): AffineK {
    if (!isZero(a.slope) && !isZero(b.slope)) {
      throw new Error("Only linear expressions in k are supported in a single entry");
    }
    if (!isZero(a.slope)) {
      return { slope: mul(a.slope, b.constant), constant: mul(a.constant, b.constant) };
    }
    return { slope: mul(a.constant, b.slope), constant: mul(a.constant, b.constant) };
  }

  private parseUnary(): AffineK {
    const tok = this.peek();
    if (tok.kind === "op" && tok.text === "+") {
      this.consume();
      return this.parseUnary();
    }
    if (tok.kind === "op" && tok.text === "-") {
      this.consume();
      const inner = this.parseUnary();
      return { slope: neg(inner.slope), constant: neg(inner.constant) };
    }
    return this.parsePrimary();
  }

  private parsePrimary(): AffineK {
    const tok = this.peek();
    if (tok.kind === "num") {
      this.consume();
      return { slope: ZERO, constant: fromFloat(tok.text) };
    }
    if (tok.kind === "k") {
      this.consume();
      return { slope: ONE, constant: ZERO };
    }
    if (tok.kind === "op" && tok.text === "(") {
      this.consume();
      const inner = this.parseAdd();
      const close = this.peek();
      if (close.kind !== "op" || close.text !== ")") throw new Error("Missing )");
      this.consume();
      return inner;
    }
    throw new Error("Unexpected token");
  }
}

export function parseAffineK(raw: string): AffineK | null {
  const trimmed = raw.trim();
  if (!trimmed) return { slope: ZERO, constant: ZERO };
  const tokens = tokenizeAffine(trimmed);
  if (!tokens) return null;
  try {
    return new AffineParser(tokens).parse();
  } catch {
    return null;
  }
}

export function affineHasK(a: AffineK): boolean {
  return !isZero(a.slope);
}

export function hasSymbolicK(rawCoeffs: string[][], rawConsts: string[]): boolean {
  for (const row of rawCoeffs) {
    for (const cell of row) {
      if (/[kK]/.test(cell)) return true;
    }
  }
  return rawConsts.some((c) => /[kK]/.test(c));
}

export function evalAffineKRat(a: AffineK, k: Rational): Rational {
  return add(mul(a.slope, k), a.constant);
}

export function evalAffineKNum(a: AffineK, k: number): number {
  return toNumber(a.slope) * k + toNumber(a.constant);
}

export function affineKToLatex(a: AffineK, wrapForCoeff = false): string {
  if (isZero(a.slope)) return ratToLatex(a.constant);
  const sNeg = a.slope.n < 0n;
  const sAbs = absRat(a.slope);
  const sPart = eqRat(sAbs, ONE) ? `${sNeg ? "-" : ""}k` : `${sNeg ? "-" : ""}${ratToLatex(sAbs)}k`;
  if (isZero(a.constant)) return sPart;
  const cNeg = a.constant.n < 0n;
  const cAbs = absRat(a.constant);
  const full = `${sPart} ${cNeg ? "-" : "+"} ${ratToLatex(cAbs)}`;
  return wrapForCoeff ? `(${full})` : full;
}

// ─── Exact Polynomial Arithmetic in k ────────────────────────────────────────

function trimPoly(p: PolyK): PolyK {
  const copy = [...p];
  while (copy.length > 1 && isZero(copy[copy.length - 1])) {
    copy.pop();
  }
  return copy.length ? copy : [ZERO];
}

function polyDegree(p: PolyK): number {
  const t = trimPoly(p);
  return t.length === 1 && isZero(t[0]) ? -1 : t.length - 1;
}

function polyAdd(a: PolyK, b: PolyK): PolyK {
  const len = Math.max(a.length, b.length);
  const out: PolyK = [];
  for (let i = 0; i < len; i++) {
    out.push(add(a[i] ?? ZERO, b[i] ?? ZERO));
  }
  return trimPoly(out);
}

function polySub(a: PolyK, b: PolyK): PolyK {
  const len = Math.max(a.length, b.length);
  const out: PolyK = [];
  for (let i = 0; i < len; i++) {
    out.push(sub(a[i] ?? ZERO, b[i] ?? ZERO));
  }
  return trimPoly(out);
}

function polyMul(a: PolyK, b: PolyK): PolyK {
  const out: PolyK = Array.from({ length: a.length + b.length - 1 }, () => ZERO);
  for (let i = 0; i < a.length; i++) {
    for (let j = 0; j < b.length; j++) {
      out[i + j] = add(out[i + j], mul(a[i], b[j]));
    }
  }
  return trimPoly(out);
}

function polyEvalRat(p: PolyK, k: Rational): Rational {
  let acc = ZERO;
  for (let i = p.length - 1; i >= 0; i--) {
    acc = add(mul(acc, k), p[i]);
  }
  return acc;
}

function polyDivByLinear(p: PolyK, r: Rational): PolyK {
  // Divide p(k) by (k - r) assuming p(r) = 0
  const deg = p.length - 1;
  const q: PolyK = Array(deg).fill(ZERO);
  let carry = ZERO;
  for (let i = deg; i >= 1; i--) {
    carry = add(p[i], mul(carry, r));
    q[i - 1] = carry;
  }
  return trimPoly(q);
}

export function polyToLatex(p: PolyK): string {
  const t = trimPoly(p);
  if (t.length === 1 && isZero(t[0])) return "0";
  const parts: string[] = [];
  for (let i = t.length - 1; i >= 0; i--) {
    const c = t[i];
    if (isZero(c)) continue;
    const isNeg = c.n < 0n;
    const absC = absRat(c);
    const varPart = i === 0 ? "" : i === 1 ? "k" : `k^{${i}}`;
    const coeffPart = eqRat(absC, ONE) && varPart ? "" : ratToLatex(absC);
    const body = `${coeffPart}${varPart}`;
    if (parts.length === 0) {
      parts.push(isNeg ? `-${body}` : body);
    } else {
      parts.push(isNeg ? `- ${body}` : `+ ${body}`);
    }
  }
  return parts.join(" ") || "0";
}

function detPolyMatrix(M: PolyK[][]): PolyK {
  const n = M.length;
  if (n === 1) return trimPoly(M[0][0]);
  if (n === 2) {
    return polySub(polyMul(M[0][0], M[1][1]), polyMul(M[0][1], M[1][0]));
  }
  let acc: PolyK = [ZERO];
  for (let j = 0; j < n; j++) {
    if (polyDegree(M[0][j]) < 0) continue;
    const minor = M.slice(1).map((row) => row.filter((_, c) => c !== j));
    const term = polyMul(M[0][j], detPolyMatrix(minor));
    acc = j % 2 === 0 ? polyAdd(acc, term) : polySub(acc, term);
  }
  return trimPoly(acc);
}

// ─── Exact Root Finding for Degree ≤ 5 Polynomials ───────────────────────────

function bigIntDivisors(n: bigint): bigint[] {
  const a = n < 0n ? -n : n;
  if (a === 0n) return [1n];
  if (a > 100000n) return [1n, a];
  const divs: bigint[] = [];
  for (let i = 1n; i * i <= a; i++) {
    if (a % i === 0n) {
      divs.push(i);
      if (i * i !== a) divs.push(a / i);
    }
  }
  return divs;
}

function intSqrtExact(n: bigint): bigint | null {
  if (n < 0n) return null;
  if (n < 2n) return n;
  let r = 1n << BigInt(Math.ceil(n.toString(2).length / 2));
  let next = (r + n / r) / 2n;
  while (next < r) {
    r = next;
    next = (r + n / r) / 2n;
  }
  return r * r === n ? r : null;
}

function lcmBigInt(a: bigint, b: bigint): bigint {
  return (a / gcdBigInt(a, b)) * b;
}

interface FoundRoot {
  value: number;
  rational: Rational | null;
  latex: string;
}

function findPolyRoots(poly: PolyK): FoundRoot[] {
  let cur = trimPoly(poly);
  const roots: FoundRoot[] = [];

  const pushUnique = (r: FoundRoot) => {
    if (r.rational) {
      if (roots.some((ex) => ex.rational && eqRat(ex.rational, r.rational!))) return;
    } else {
      if (roots.some((ex) => Math.abs(ex.value - r.value) < 1e-7)) return;
    }
    roots.push(r);
  };

  // Factor out k = 0 roots first
  while (cur.length > 1 && isZero(cur[0])) {
    pushUnique({ value: 0, rational: ZERO, latex: "0" });
    cur = cur.slice(1);
  }

  // Extract rational roots via Rational Root Theorem
  let foundRational = true;
  while (foundRational && polyDegree(cur) >= 1) {
    foundRational = false;
    const deg = polyDegree(cur);
    if (deg === 1) {
      const r = neg(div(cur[0], cur[1]));
      pushUnique({ value: toNumber(r), rational: r, latex: ratToLatex(r) });
      cur = [cur[1]];
      break;
    }
    // Clear denominators
    const denomLcm = cur.reduce((acc, c) => lcmBigInt(acc, c.d), 1n);
    const intCoeffs = cur.map((c) => (c.n * denomLcm) / c.d);
    const pDivs = bigIntDivisors(intCoeffs[0]);
    const qDivs = bigIntDivisors(intCoeffs[deg]);
    outer: for (const p of pDivs) {
      for (const q of qDivs) {
        for (const sign of [1n, -1n]) {
          const cand = rat(sign * p, q);
          if (isZero(polyEvalRat(cur, cand))) {
            pushUnique({ value: toNumber(cand), rational: cand, latex: ratToLatex(cand) });
            cur = polyDivByLinear(cur, cand);
            foundRational = true;
            break outer;
          }
        }
      }
    }
  }

  // Handle remaining quadratic or cubic factor
  const remDeg = polyDegree(cur);
  if (remDeg === 2) {
    const c = cur[0],
      b = cur[1],
      a = cur[2];
    const disc = sub(mul(b, b), mul(rat(4n), mul(a, c)));
    if (disc.n >= 0n) {
      const sn = intSqrtExact(disc.n);
      const sd = intSqrtExact(disc.d);
      if (sn !== null && sd !== null) {
        const sqrtD = rat(sn, sd);
        const r1 = div(add(neg(b), sqrtD), mul(rat(2n), a));
        const r2 = div(sub(neg(b), sqrtD), mul(rat(2n), a));
        pushUnique({ value: toNumber(r1), rational: r1, latex: ratToLatex(r1) });
        pushUnique({ value: toNumber(r2), rational: r2, latex: ratToLatex(r2) });
      } else {
        const aNum = toNumber(a),
          bNum = toNumber(b),
          dNum = toNumber(disc);
        const r1 = (-bNum + Math.sqrt(dNum)) / (2 * aNum);
        const r2 = (-bNum - Math.sqrt(dNum)) / (2 * aNum);
        const twoA = mul(rat(2n), a);
        const negB = neg(b);
        pushUnique({
          value: r1,
          rational: null,
          latex: `\\frac{${ratToLatex(negB)} + \\sqrt{${ratToLatex(disc)}}}{${ratToLatex(twoA)}}`,
        });
        pushUnique({
          value: r2,
          rational: null,
          latex: `\\frac{${ratToLatex(negB)} - \\sqrt{${ratToLatex(disc)}}}{${ratToLatex(twoA)}}`,
        });
      }
    }
  } else if (remDeg === 3) {
    const a3 = toNumber(cur[3]);
    const { real } = solveCubicExact(
      toNumber(cur[2]) / a3,
      toNumber(cur[1]) / a3,
      toNumber(cur[0]) / a3
    );
    for (const r of real) {
      pushUnique({
        value: r,
        rational: null,
        latex: String(Number(r.toPrecision(5))),
      });
    }
  }

  return roots.sort((a, b) => a.value - b.value);
}

function buildFactoredLatex(poly: PolyK, roots: FoundRoot[]): string {
  const expanded = polyToLatex(poly);
  const deg = polyDegree(poly);
  if (deg <= 1 || roots.length === 0) return expanded;
  // Only show clean factored form when all roots are rational and product matches
  let rem = trimPoly(poly);
  const factors: string[] = [];
  for (const r of roots) {
    if (!r.rational) return expanded;
    while (polyDegree(rem) >= 1 && isZero(polyEvalRat(rem, r.rational))) {
      if (isZero(r.rational)) {
        factors.push("k");
      } else if (r.rational.n > 0n) {
        factors.push(`(k - ${ratToLatex(r.rational)})`);
      } else {
        factors.push(`(k + ${ratToLatex(neg(r.rational))})`);
      }
      rem = polyDivByLinear(rem, r.rational);
    }
  }
  if (polyDegree(rem) !== 0) return expanded;
  const lead = rem[0];
  const leadStr = eqRat(lead, ONE) ? "" : eqRat(lead, rat(-1n)) ? "-" : ratToLatex(lead);
  return `${leadStr}${factors.join("")}`;
}

/** Analyze a linear system A(k)x = b(k) whose string cells may contain symbolic parameter k */
export function analyzeParametricSystem(
  rawCoeffs: string[][],
  rawConsts: string[]
): ParametricSystemAnalysis | { error: string } {
  const m = rawCoeffs.length;
  const n = rawCoeffs[0]?.length ?? 0;
  const parsedA: AffineK[][] = [];
  const parsedB: AffineK[] = [];
  let hasParam = false;

  for (let i = 0; i < m; i++) {
    const row: AffineK[] = [];
    for (let j = 0; j < n; j++) {
      const cell = parseAffineK(rawCoeffs[i][j] ?? "");
      if (!cell) {
        return { error: `Invalid entry at row ${i + 1}, col ${j + 1}: "${rawCoeffs[i][j]}"` };
      }
      if (affineHasK(cell)) hasParam = true;
      row.push(cell);
    }
    parsedA.push(row);
    const rhs = parseAffineK(rawConsts[i] ?? "");
    if (!rhs) {
      return { error: `Invalid constant at row ${i + 1}: "${rawConsts[i]}"` };
    }
    if (affineHasK(rhs)) hasParam = true;
    parsedB.push(rhs);
  }

  const matrixLatex = `\\begin{bmatrix} ${parsedA
    .map((row) => row.map((c) => affineKToLatex(c)).join(" & "))
    .join(" \\\\ ")} \\end{bmatrix}`;
  const cols = "c".repeat(n) + "|c";
  const augmentedLatex = `\\left[\\begin{array}{${cols}} ${parsedA
    .map(
      (row, i) =>
        `${row.map((c) => affineKToLatex(c)).join(" & ")} & ${affineKToLatex(parsedB[i])}`
    )
    .join(" \\\\ ")} \\end{array}\\right]`;

  if (m !== n) {
    return {
      hasParam,
      isSquare: false,
      n,
      m,
      detPoly: [ZERO],
      detLatex: "\\text{N/A}",
      detFactoredLatex: "\\text{N/A}",
      detIdenticallyZero: false,
      alwaysUnique: false,
      cramerNumLatex: [],
      criticalCases: [],
      matrixLatex,
      augmentedLatex,
    };
  }

  // Convert AffineK matrix to PolyK matrix
  const polyA: PolyK[][] = parsedA.map((row) =>
    row.map((cell) => trimPoly([cell.constant, cell.slope]))
  );
  const polyB: PolyK[] = parsedB.map((cell) => trimPoly([cell.constant, cell.slope]));

  const detPoly = detPolyMatrix(polyA);
  const detLatex = polyToLatex(detPoly);
  const detIdenticallyZero = polyDegree(detPoly) < 0;

  const cramerNumLatex: string[] = [];
  for (let col = 0; col < n; col++) {
    const replaced = polyA.map((row, i) =>
      row.map((cell, j) => (j === col ? polyB[i] : cell))
    );
    cramerNumLatex.push(polyToLatex(detPolyMatrix(replaced)));
  }

  const roots = detIdenticallyZero ? [] : findPolyRoots(detPoly);
  const detFactoredLatex = detIdenticallyZero
    ? "0"
    : buildFactoredLatex(detPoly, roots);

  const criticalCases: ParametricCriticalCase[] = roots.map((r) => {
    const numA = parsedA.map((row) =>
      row.map((cell) =>
        r.rational ? toNumber(evalAffineKRat(cell, r.rational)) : evalAffineKNum(cell, r.value)
      )
    );
    const numB = parsedB.map((cell) =>
      r.rational ? toNumber(evalAffineKRat(cell, r.rational)) : evalAffineKNum(cell, r.value)
    );
    const sysRes = solveLinearSystem(numA, numB);
    let solutionLatex: string | undefined;
    let contradictionLatex: string | undefined;
    if (sysRes.type === "unique" && sysRes.solutionLatex) {
      solutionLatex = sysRes.solutionLatex
        .map((v, i) => `x_{${i + 1}} = ${v}`)
        .join(",\\quad ");
    } else if (sysRes.type === "infinite" && sysRes.steps.length) {
      solutionLatex = sysRes.steps[sysRes.steps.length - 1].latex;
    } else if (sysRes.type === "none" && sysRes.steps.length) {
      contradictionLatex = sysRes.steps[sysRes.steps.length - 1].latex;
    }
    return {
      kValue: r.value,
      kRational: r.rational,
      kLatex: r.latex,
      type: sysRes.type,
      systemResult: sysRes,
      solutionLatex,
      contradictionLatex,
    };
  });

  return {
    hasParam,
    isSquare: true,
    n,
    m,
    detPoly,
    detLatex,
    detFactoredLatex,
    detIdenticallyZero,
    alwaysUnique: !detIdenticallyZero && roots.length === 0,
    cramerNumLatex,
    criticalCases,
    matrixLatex,
    augmentedLatex,
  };
}

export const PARAMETRIC_SYSTEM_PRESETS: Array<{
  id: string;
  zh: string;
  en: string;
  coeffs: string[][];
  consts: string[];
}> = [
  {
    id: "param-2x2-classic",
    zh: "含參數 k (2×2 經典)",
    en: "Parametric k (2×2)",
    coeffs: [
      ["k", "2"],
      ["2", "k"],
    ],
    consts: ["4", "4"],
  },
  {
    id: "param-3x3-m2",
    zh: "DSE M2 參數 k (3×3)",
    en: "DSE M2 Param k (3×3)",
    coeffs: [
      ["1", "1", "1"],
      ["2", "k", "3"],
      ["1", "2", "k+1"],
    ],
    consts: ["3", "7", "k+4"],
  },
];

/**
 * matrixExprParser.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * Parses and evaluates free-form matrix expressions with exact rational arithmetic:
 *   A - 1/2 * B + C, 0.5*A, A/2, 1/det(A)*A
 *   A^-1 * B, A^(-1)*B, AB, A(B+C), (A+B)(A-B)
 *   A^T + 2*B, A' + I, A - 2I
 *   det(A), tr(A), inv(A), rank(A), rref(A), adj(A), I(3)
 *
 * Grammar (EBNF):
 *   expr    = term { ('+' | '-') term }
 *   term    = factor { ('*' | '/' | implicit) factor }
 *   factor  = ('+' | '-') factor | primary postfix*
 *   postfix = '^' ( ['-'] integer | '(' expr ')' | 'T' | 't' )
 *           | '\'' (transpose shorthand)
 *   primary = MATRIX_NAME | 'I' | 'I2'..'I5' | 'I' '(' int ')'
 *           | NUMBER (int, decimal, scientific)
 *           | '(' expr ')'
 *           | ('det' | 'tr' | 'trace' | 'inv' | 'rank' | 'rref' | 'adj' | 'T') '(' expr ')'
 * ─────────────────────────────────────────────────────────────────────────────
 */

import {
  type Rational,
  type RatMatrix,
  rat,
  fromFloat,
  parseRational,
  add as rAdd,
  sub as rSub,
  mul as rMul,
  div as rDiv,
  neg as rNeg,
  isZero as rIsZero,
  toNumber as rToNumber,
  ratToLatex,
  ratToStr,
  ratMatLatex,
  toRatMatrix,
} from "./rational";

// ─── Types ────────────────────────────────────────────────────────────────────

export type MatrixEnvEntry = number[][] | RatMatrix | string[][];
export type MatrixEnv = Record<string, MatrixEnvEntry>;

export type MVal =
  | { kind: "matrix"; data: RatMatrix; rows: number; cols: number }
  | { kind: "scalar"; data: Rational };

/** Internal value supporting deferred contextual identity I scaled by a rational */
type EvalVal = MVal | { kind: "identity"; scale: Rational };

export interface ExprStep {
  descriptionZh: string;
  descriptionEn: string;
  latex: string;
}

export type ExprResult =
  | { ok: true; value: MVal; steps: ExprStep[]; resultLatex: string }
  | { ok: false; error: string; steps: ExprStep[] };

// ─── Rational matrix helpers ──────────────────────────────────────────────────

function mVal(data: RatMatrix): MVal {
  return { kind: "matrix", data, rows: data.length, cols: data[0]?.length ?? 0 };
}
function sVal(data: Rational): MVal {
  return { kind: "scalar", data };
}

function isRatMatrix(entry: MatrixEnvEntry): entry is RatMatrix {
  return (
    Array.isArray(entry) &&
    entry.length > 0 &&
    Array.isArray(entry[0]) &&
    entry[0].length > 0 &&
    typeof entry[0][0] === "object" &&
    entry[0][0] !== null &&
    "n" in entry[0][0] &&
    "d" in entry[0][0]
  );
}

function envToRatMatrix(entry: MatrixEnvEntry): RatMatrix {
  if (isRatMatrix(entry)) {
    return entry.map((row) => row.map((c) => ({ n: c.n, d: c.d })));
  }
  if (entry.length > 0 && entry[0].length > 0 && typeof entry[0][0] === "string") {
    return (entry as string[][]).map((row) =>
      row.map((cell) => {
        const t = cell.trim();
        if (!t) return rat(0n);
        const parsed = parseRational(t);
        if (parsed) return parsed;
        return fromFloat(t);
      })
    );
  }
  return toRatMatrix(entry as number[][]);
}

export function ratIdentity(n: number, scale: Rational = rat(1n)): RatMatrix {
  return Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (_, j) => (i === j ? scale : rat(0n)))
  );
}

function ratMatAdd(A: RatMatrix, B: RatMatrix): RatMatrix {
  return A.map((row, i) => row.map((v, j) => rAdd(v, B[i][j])));
}

function ratMatSub(A: RatMatrix, B: RatMatrix): RatMatrix {
  return A.map((row, i) => row.map((v, j) => rSub(v, B[i][j])));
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

function ratMatScale(A: RatMatrix, s: Rational): RatMatrix {
  return A.map((row) => row.map((v) => rMul(v, s)));
}

function ratMatTranspose(A: RatMatrix): RatMatrix {
  const m = A.length;
  const n = A[0].length;
  return Array.from({ length: n }, (_, i) =>
    Array.from({ length: m }, (_, j) => A[j][i])
  );
}

/** Exact Gauss-Jordan RREF and rank */
export function ratMatRref(A: RatMatrix): { rref: RatMatrix; rank: number } {
  const m = A.length;
  const n = A[0]?.length ?? 0;
  const M: RatMatrix = A.map((row) => row.map((c) => ({ n: c.n, d: c.d })));
  let pivotRow = 0;

  for (let col = 0; col < n && pivotRow < m; col++) {
    let found = -1;
    for (let r = pivotRow; r < m; r++) {
      if (!rIsZero(M[r][col])) {
        found = r;
        break;
      }
    }
    if (found === -1) continue;
    if (found !== pivotRow) {
      [M[pivotRow], M[found]] = [M[found], M[pivotRow]];
    }
    const pivotVal = M[pivotRow][col];
    M[pivotRow] = M[pivotRow].map((v) => rDiv(v, pivotVal));
    for (let r = 0; r < m; r++) {
      if (r === pivotRow || rIsZero(M[r][col])) continue;
      const factor = M[r][col];
      M[r] = M[r].map((v, j) => rSub(v, rMul(factor, M[pivotRow][j])));
    }
    pivotRow++;
  }
  return { rref: M, rank: pivotRow };
}

/** Exact Gauss-Jordan inverse — returns null if singular */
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
    const pivotVal = aug[col][col];
    aug[col] = aug[col].map((v) => rDiv(v, pivotVal));
    for (let r = 0; r < n; r++) {
      if (r === col || rIsZero(aug[r][col])) continue;
      const factor = aug[r][col];
      aug[r] = aug[r].map((v, j) => rSub(v, rMul(factor, aug[col][j])));
    }
  }
  return aug.map((row) => row.slice(n));
}

/** Exact rational determinant via Bareiss / Gaussian elimination for speed & accuracy */
function ratDet(A: RatMatrix): Rational {
  const n = A.length;
  if (n === 1) return A[0][0];
  if (n === 2) return rSub(rMul(A[0][0], A[1][1]), rMul(A[0][1], A[1][0]));
  const M: RatMatrix = A.map((row) => row.map((c) => ({ n: c.n, d: c.d })));
  let det = rat(1n);
  for (let col = 0; col < n; col++) {
    let pivotRow = -1;
    for (let r = col; r < n; r++) {
      if (!rIsZero(M[r][col])) {
        pivotRow = r;
        break;
      }
    }
    if (pivotRow === -1) return rat(0n);
    if (pivotRow !== col) {
      [M[col], M[pivotRow]] = [M[pivotRow], M[col]];
      det = rNeg(det);
    }
    const pivot = M[col][col];
    det = rMul(det, pivot);
    for (let r = col + 1; r < n; r++) {
      if (rIsZero(M[r][col])) continue;
      const factor = rDiv(M[r][col], pivot);
      for (let j = col; j < n; j++) {
        M[r][j] = rSub(M[r][j], rMul(factor, M[col][j]));
      }
    }
  }
  return det;
}

/** Exact classical adjugate (transpose of cofactor matrix) */
export function ratMatAdj(A: RatMatrix): RatMatrix {
  const n = A.length;
  if (n === 1) return [[rat(1n)]];
  return Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (_, j) => {
      // adj(A)_{ij} = C_{ji} = (-1)^(j+i) * det(M_{ji})
      const minor = A.filter((_, r) => r !== j).map((row) =>
        row.filter((_, c) => c !== i)
      );
      const d = ratDet(minor);
      return (i + j) % 2 === 0 ? d : rNeg(d);
    })
  );
}

/** Exact trace */
function ratTrace(A: RatMatrix): Rational {
  return A.reduce((acc, row, i) => rAdd(acc, row[i]), rat(0n));
}

/** Exact integer matrix power (supports positive, zero, and negative exponents) */
function ratMatPow(A: RatMatrix, n: number): RatMatrix | null {
  const size = A.length;
  if (A[0].length !== size) return null;
  if (n < 0) {
    const inv = ratMatInverse(A);
    if (!inv) return null;
    return ratMatPow(inv, -n);
  }
  let result = ratIdentity(size);
  let base = A.map((row) => [...row]);
  let exp = n;
  while (exp > 0) {
    if (exp % 2 === 1) result = ratMatMul(result, base);
    base = ratMatMul(base, base);
    exp = Math.floor(exp / 2);
  }
  return result;
}

// ─── Tokeniser ────────────────────────────────────────────────────────────────

type TokKind =
  | "NAME"    // A, B, ..., I, I2, det, inv, tr, rank, rref, adj
  | "NUMBER"  // integer, decimal, or scientific notation (e.g. 0.5, 1e-3, 42)
  | "PLUS"
  | "MINUS"
  | "STAR"
  | "SLASH"
  | "CARET"
  | "LPAREN"
  | "RPAREN"
  | "PRIME"   // ' for transpose
  | "EOF";

interface Token {
  kind: TokKind;
  value: string;
  pos: number;
}

const FUNCTION_NAMES = new Set([
  "det",
  "inv",
  "tr",
  "trace",
  "rank",
  "rref",
  "adj",
  "eye",
]);

function tokeniseFull(src: string): Token[] {
  const normalized = src
    .replace(/−/g, "-")
    .replace(/×/g, "*")
    .replace(/÷/g, "/");
  const tokens: Token[] = [];
  let i = 0;
  while (i < normalized.length) {
    const ch = normalized[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (ch === "+") {
      tokens.push({ kind: "PLUS", value: "+", pos: i++ });
      continue;
    }
    if (ch === "-") {
      tokens.push({ kind: "MINUS", value: "-", pos: i++ });
      continue;
    }
    if (ch === "*") {
      tokens.push({ kind: "STAR", value: "*", pos: i++ });
      continue;
    }
    if (ch === "/") {
      tokens.push({ kind: "SLASH", value: "/", pos: i++ });
      continue;
    }
    if (ch === "^") {
      tokens.push({ kind: "CARET", value: "^", pos: i++ });
      continue;
    }
    if (ch === "(") {
      tokens.push({ kind: "LPAREN", value: "(", pos: i++ });
      continue;
    }
    if (ch === ")") {
      tokens.push({ kind: "RPAREN", value: ")", pos: i++ });
      continue;
    }
    if (ch === "'") {
      tokens.push({ kind: "PRIME", value: "'", pos: i++ });
      continue;
    }

    // Numbers: integer, decimal (.5, 0.5, 2.), scientific (1e-3, 2.5E4)
    const numMatch = normalized
      .slice(i)
      .match(/^(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?/);
    if (numMatch) {
      tokens.push({ kind: "NUMBER", value: numMatch[0], pos: i });
      i += numMatch[0].length;
      continue;
    }

    // Explicit identity shorthand like I2, I3, I_2, I_3
    const idSizeMatch = normalized.slice(i).match(/^I_?([1-9])(?![A-Za-z0-9])/);
    if (idSizeMatch) {
      tokens.push({ kind: "NAME", value: `I_${idSizeMatch[1]}`, pos: i });
      i += idSizeMatch[0].length;
      continue;
    }

    // Identifiers: functions (det, tr, inv, rank, rref, adj) OR matrix letters (A, AB, A(B+C))
    if (/[A-Za-z]/.test(ch)) {
      const start = i;
      let ident = "";
      while (i < normalized.length && /[A-Za-z]/.test(normalized[i])) {
        ident += normalized[i++];
      }
      const lower = ident.toLowerCase();
      if (FUNCTION_NAMES.has(lower)) {
        tokens.push({ kind: "NAME", value: lower, pos: start });
      } else if (ident === "T" || ident === "t") {
        tokens.push({ kind: "NAME", value: ident, pos: start });
      } else if (/^[A-Z]+$/.test(ident)) {
        // Implicit matrix product: "AB" → ["A", "B"], "AI" → ["A", "I"]
        for (let k = 0; k < ident.length; k++) {
          tokens.push({ kind: "NAME", value: ident[k], pos: start + k });
        }
      } else {
        tokens.push({ kind: "NAME", value: ident, pos: start });
      }
      continue;
    }

    throw new Error(`Unexpected character '${ch}' at position ${i}`);
  }
  tokens.push({ kind: "EOF", value: "", pos: normalized.length });
  return tokens;
}

// ─── Full Recursive-Descent Parser ────────────────────────────────────────────

class ParserFull {
  private tokens: Token[];
  private pos = 0;
  private env: MatrixEnv;
  public steps: ExprStep[] = [];

  constructor(tokens: Token[], env: MatrixEnv) {
    this.tokens = tokens;
    this.env = env;
  }

  peek(): Token {
    return this.tokens[this.pos];
  }
  private consume(): Token {
    return this.tokens[this.pos++];
  }
  private expect(kind: TokKind): Token {
    const t = this.consume();
    if (t.kind !== kind) throw new Error(`Expected ${kind} but got '${t.value}'`);
    return t;
  }
  private match(...kinds: TokKind[]): boolean {
    return kinds.includes(this.peek().kind);
  }

  private defaultIdentitySize(): number {
    for (const key of Object.keys(this.env)) {
      const entry = this.env[key];
      if (entry.length > 0 && entry.length === entry[0]?.length) {
        return entry.length;
      }
    }
    return 2;
  }

  private materialize(v: EvalVal, targetSize?: number): MVal {
    if (v.kind !== "identity") return v;
    const size = targetSize ?? this.defaultIdentitySize();
    return mVal(ratIdentity(size, v.scale));
  }

  parseRoot(): MVal {
    const val = this.parseExpr();
    return this.materialize(val);
  }

  /** expr = term { ('+' | '-') term } */
  parseExpr(): EvalVal {
    let left = this.parseTerm();
    while (this.match("PLUS", "MINUS")) {
      const op = this.consume();
      const right = this.parseTerm();
      left =
        op.kind === "PLUS"
          ? this.applyAdd(left, right)
          : this.applySub(left, right);
    }
    return left;
  }

  /** term = factor { ('*' | '/' | implicit) factor } */
  private parseTerm(): EvalVal {
    let left = this.parseFactor();
    while (true) {
      if (this.match("STAR")) {
        this.consume();
        const right = this.parseFactor();
        left = this.applyMul(left, right);
      } else if (this.match("SLASH")) {
        this.consume();
        const right = this.parseFactor();
        left = this.applyDiv(left, right);
      } else if (this.peek().kind === "NAME" || this.peek().kind === "LPAREN") {
        // Implicit multiplication: 2A, 0.5A, AB, A(B+C), (A+B)(A-B), det(A)B, A^T B, A^-1 B
        const right = this.parseFactor();
        left = this.applyMul(left, right);
      } else {
        break;
      }
    }
    return left;
  }

  /** factor = ('+' | '-') factor | primary postfix* */
  private parseFactor(): EvalVal {
    if (this.match("PLUS")) {
      this.consume();
      return this.parseFactor();
    }
    if (this.match("MINUS")) {
      this.consume();
      const inner = this.parseFactor();
      return this.applyNegate(inner);
    }

    let val = this.parsePrimary();
    while (this.match("CARET", "PRIME")) {
      if (this.peek().kind === "PRIME") {
        this.consume();
        val = this.applyTranspose(val);
      } else {
        this.consume(); // '^'
        if (this.peek().kind === "NAME" && /^[Tt]$/.test(this.peek().value)) {
          this.consume();
          val = this.applyTranspose(val);
        } else if (this.peek().kind === "LPAREN") {
          this.consume();
          const expVal = this.materialize(this.parseExpr());
          this.expect("RPAREN");
          if (expVal.kind !== "scalar" || expVal.data.d !== 1n) {
            throw new Error("Matrix/scalar exponent must be an integer");
          }
          val = this.applyPow(val, Number(expVal.data.n));
        } else {
          // Support A^-1, A^-2, A^2, 2^-3 directly without parentheses
          let negExp = false;
          if (this.match("MINUS")) {
            this.consume();
            negExp = true;
          } else if (this.match("PLUS")) {
            this.consume();
          }
          if (this.peek().kind !== "NUMBER") {
            throw new Error("Expected integer exponent or T after '^'");
          }
          const numTok = this.consume();
          const parsed = fromFloat(numTok.value);
          if (parsed.d !== 1n) {
            throw new Error("Exponent must be an integer");
          }
          const n = Number(parsed.n) * (negExp ? -1 : 1);
          val = this.applyPow(val, n);
        }
      }
    }
    return val;
  }

  private parsePrimary(): EvalVal {
    const tok = this.peek();

    if (tok.kind === "NUMBER") {
      this.consume();
      return sVal(fromFloat(tok.value));
    }

    if (tok.kind === "NAME") {
      const name = tok.value;
      this.consume();

      if (name === "det") {
        this.expect("LPAREN");
        const inner = this.materialize(this.parseExpr());
        this.expect("RPAREN");
        return this.applyDet(inner);
      }
      if (name === "inv") {
        this.expect("LPAREN");
        const inner = this.materialize(this.parseExpr());
        this.expect("RPAREN");
        return this.applyInverse(inner);
      }
      if (name === "tr" || name === "trace") {
        this.expect("LPAREN");
        const inner = this.materialize(this.parseExpr());
        this.expect("RPAREN");
        return this.applyTrace(inner);
      }
      if (name === "rank") {
        this.expect("LPAREN");
        const inner = this.materialize(this.parseExpr());
        this.expect("RPAREN");
        return this.applyRank(inner);
      }
      if (name === "rref") {
        this.expect("LPAREN");
        const inner = this.materialize(this.parseExpr());
        this.expect("RPAREN");
        return this.applyRref(inner);
      }
      if (name === "adj") {
        this.expect("LPAREN");
        const inner = this.materialize(this.parseExpr());
        this.expect("RPAREN");
        return this.applyAdj(inner);
      }
      if (name === "eye") {
        this.expect("LPAREN");
        const inner = this.materialize(this.parseExpr());
        this.expect("RPAREN");
        if (inner.kind !== "scalar" || inner.data.d !== 1n) {
          throw new Error("eye(n) requires a positive integer size");
        }
        const n = Number(inner.data.n);
        if (n < 1 || n > 8) throw new Error("Identity size must be between 1 and 8");
        const I = ratIdentity(n);
        this.steps.push({
          descriptionZh: `建立 ${n}×${n} 單位矩陣 I_${n}`,
          descriptionEn: `Construct ${n}×${n} identity matrix I_${n}`,
          latex: `I_{${n}} = ${ratMatLatex(I)}`,
        });
        return mVal(I);
      }
      if (name === "T" && this.peek().kind === "LPAREN") {
        this.expect("LPAREN");
        const inner = this.parseExpr();
        this.expect("RPAREN");
        return this.applyTranspose(inner);
      }

      // Explicit sized identity I_2, I_3, etc.
      const idMatch = name.match(/^I_(\d)$/);
      if (idMatch) {
        const n = Number(idMatch[1]);
        const I = ratIdentity(n);
        this.steps.push({
          descriptionZh: `代入 ${n}×${n} 單位矩陣 I${n}`,
          descriptionEn: `Substitute ${n}×${n} identity matrix I${n}`,
          latex: `I_{${n}} = ${ratMatLatex(I)}`,
        });
        return mVal(I);
      }

      // Built-in identity I (or I(n)) when "I" is not defined as a user matrix
      if (name === "I") {
        if (this.peek().kind === "LPAREN") {
          this.expect("LPAREN");
          const inner = this.materialize(this.parseExpr());
          this.expect("RPAREN");
          if (inner.kind !== "scalar" || inner.data.d !== 1n) {
            throw new Error("I(n) requires a positive integer size");
          }
          const n = Number(inner.data.n);
          if (n < 1 || n > 8) throw new Error("Identity size must be between 1 and 8");
          const I = ratIdentity(n);
          this.steps.push({
            descriptionZh: `代入 ${n}×${n} 單位矩陣 I${n}`,
            descriptionEn: `Substitute ${n}×${n} identity matrix I${n}`,
            latex: `I_{${n}} = ${ratMatLatex(I)}`,
          });
          return mVal(I);
        }
        if (!(name in this.env)) {
          return { kind: "identity", scale: rat(1n) };
        }
      }

      // Matrix variable (single uppercase letter)
      if (name.length === 1 && /[A-Z]/.test(name)) {
        if (!(name in this.env)) throw new Error(`Matrix ${name} is not defined`);
        const M = envToRatMatrix(this.env[name]);
        this.steps.push({
          descriptionZh: `代入矩陣 ${name}`,
          descriptionEn: `Substitute matrix ${name}`,
          latex: `${name} = ${ratMatLatex(M)}`,
        });
        return mVal(M);
      }

      throw new Error(`Unknown name '${name}'`);
    }

    if (tok.kind === "LPAREN") {
      this.consume();
      const val = this.parseExpr();
      this.expect("RPAREN");
      return val;
    }

    throw new Error(`Unexpected token '${tok.value}' at position ${tok.pos}`);
  }

  // ─── Semantic actions ──────────────────────────────────────────────────────

  private resolvePairForAddSub(a: EvalVal, b: EvalVal): [MVal, MVal] {
    if (a.kind === "identity" && b.kind === "matrix") {
      if (b.rows !== b.cols) throw new Error(`Identity matrix requires a square matrix, got ${b.rows}×${b.cols}`);
      return [this.materialize(a, b.rows), b];
    }
    if (a.kind === "matrix" && b.kind === "identity") {
      if (a.rows !== a.cols) throw new Error(`Identity matrix requires a square matrix, got ${a.rows}×${a.cols}`);
      return [a, this.materialize(b, a.rows)];
    }
    return [this.materialize(a), this.materialize(b)];
  }

  private applyAdd(aRaw: EvalVal, bRaw: EvalVal): EvalVal {
    if (aRaw.kind === "identity" && bRaw.kind === "identity") {
      return { kind: "identity", scale: rAdd(aRaw.scale, bRaw.scale) };
    }
    const [a, b] = this.resolvePairForAddSub(aRaw, bRaw);
    if (a.kind === "scalar" && b.kind === "scalar") {
      const r = rAdd(a.data, b.data);
      this.steps.push({
        descriptionZh: "純量加法",
        descriptionEn: "Scalar addition",
        latex: `${ratToLatex(a.data)} + ${ratToLatex(b.data)} = ${ratToLatex(r)}`,
      });
      return sVal(r);
    }
    if (a.kind === "matrix" && b.kind === "matrix") {
      if (a.rows !== b.rows || a.cols !== b.cols) {
        throw new Error(`Dimension mismatch for addition: ${a.rows}×${a.cols} + ${b.rows}×${b.cols}`);
      }
      const r = ratMatAdd(a.data, b.data);
      this.steps.push({
        descriptionZh: `矩陣加法 (${a.rows}×${a.cols})`,
        descriptionEn: `Matrix addition (${a.rows}×${a.cols})`,
        latex: `${ratMatLatex(a.data)} + ${ratMatLatex(b.data)} = ${ratMatLatex(r)}`,
      });
      return mVal(r);
    }
    throw new Error("Cannot add a matrix and a scalar");
  }

  private applySub(aRaw: EvalVal, bRaw: EvalVal): EvalVal {
    if (aRaw.kind === "identity" && bRaw.kind === "identity") {
      return { kind: "identity", scale: rSub(aRaw.scale, bRaw.scale) };
    }
    const [a, b] = this.resolvePairForAddSub(aRaw, bRaw);
    if (a.kind === "scalar" && b.kind === "scalar") {
      const r = rSub(a.data, b.data);
      const bDisp = b.data.n < 0n ? `(${ratToLatex(b.data)})` : ratToLatex(b.data);
      this.steps.push({
        descriptionZh: "純量減法",
        descriptionEn: "Scalar subtraction",
        latex: `${ratToLatex(a.data)} - ${bDisp} = ${ratToLatex(r)}`,
      });
      return sVal(r);
    }
    if (a.kind === "matrix" && b.kind === "matrix") {
      if (a.rows !== b.rows || a.cols !== b.cols) {
        throw new Error(`Dimension mismatch for subtraction: ${a.rows}×${a.cols} - ${b.rows}×${b.cols}`);
      }
      const r = ratMatSub(a.data, b.data);
      this.steps.push({
        descriptionZh: `矩陣減法 (${a.rows}×${a.cols})`,
        descriptionEn: `Matrix subtraction (${a.rows}×${a.cols})`,
        latex: `${ratMatLatex(a.data)} - ${ratMatLatex(b.data)} = ${ratMatLatex(r)}`,
      });
      return mVal(r);
    }
    throw new Error("Cannot subtract a matrix and a scalar");
  }

  private applyMul(aRaw: EvalVal, bRaw: EvalVal): EvalVal {
    if (aRaw.kind === "scalar" && bRaw.kind === "identity") {
      return { kind: "identity", scale: rMul(aRaw.data, bRaw.scale) };
    }
    if (aRaw.kind === "identity" && bRaw.kind === "scalar") {
      return { kind: "identity", scale: rMul(aRaw.scale, bRaw.data) };
    }
    if (aRaw.kind === "identity" && bRaw.kind === "identity") {
      return { kind: "identity", scale: rMul(aRaw.scale, bRaw.scale) };
    }
    const a: MVal =
      aRaw.kind === "identity" && bRaw.kind === "matrix"
        ? this.materialize(aRaw, bRaw.rows)
        : this.materialize(aRaw);
    const b: MVal =
      bRaw.kind === "identity" && a.kind === "matrix"
        ? this.materialize(bRaw, a.cols)
        : this.materialize(bRaw);

    if (a.kind === "scalar" && b.kind === "scalar") {
      const r = rMul(a.data, b.data);
      this.steps.push({
        descriptionZh: "純量乘法",
        descriptionEn: "Scalar multiplication",
        latex: `${ratToLatex(a.data)} \\times ${ratToLatex(b.data)} = ${ratToLatex(r)}`,
      });
      return sVal(r);
    }
    if (a.kind === "scalar" && b.kind === "matrix") {
      const r = ratMatScale(b.data, a.data);
      this.steps.push({
        descriptionZh: `純量乘矩陣 (${ratToStr(a.data)} × ${b.rows}×${b.cols})`,
        descriptionEn: `Scalar × matrix (${ratToStr(a.data)} × ${b.rows}×${b.cols})`,
        latex: `${ratToLatex(a.data)} \\cdot ${ratMatLatex(b.data)} = ${ratMatLatex(r)}`,
      });
      return mVal(r);
    }
    if (a.kind === "matrix" && b.kind === "scalar") {
      const r = ratMatScale(a.data, b.data);
      this.steps.push({
        descriptionZh: `矩陣乘純量 (${a.rows}×${a.cols} × ${ratToStr(b.data)})`,
        descriptionEn: `Matrix × scalar (${a.rows}×${a.cols} × ${ratToStr(b.data)})`,
        latex: `${ratMatLatex(a.data)} \\cdot ${ratToLatex(b.data)} = ${ratMatLatex(r)}`,
      });
      return mVal(r);
    }
    if (a.kind === "matrix" && b.kind === "matrix") {
      if (a.cols !== b.rows) {
        throw new Error(
          `Dimension mismatch for multiplication: ${a.rows}×${a.cols} × ${b.rows}×${b.cols}`
        );
      }
      const r = ratMatMul(a.data, b.data);
      this.steps.push({
        descriptionZh: `矩陣乘法 (${a.rows}×${a.cols} × ${b.rows}×${b.cols} → ${a.rows}×${b.cols})`,
        descriptionEn: `Matrix multiplication (${a.rows}×${a.cols} × ${b.rows}×${b.cols} → ${a.rows}×${b.cols})`,
        latex: `${ratMatLatex(a.data)} \\times ${ratMatLatex(b.data)} = ${ratMatLatex(r)}`,
      });
      return mVal(r);
    }
    throw new Error("Unexpected types in multiplication");
  }

  private applyDiv(aRaw: EvalVal, bRaw: EvalVal): EvalVal {
    const b = this.materialize(bRaw);
    if (b.kind !== "scalar") {
      throw new Error("Cannot divide by a matrix — multiply by its inverse (e.g. * B^-1) instead");
    }
    if (rIsZero(b.data)) {
      throw new Error("Division by zero");
    }
    if (aRaw.kind === "identity") {
      return { kind: "identity", scale: rDiv(aRaw.scale, b.data) };
    }
    const a = this.materialize(aRaw);
    if (a.kind === "scalar") {
      const r = rDiv(a.data, b.data);
      // Avoid cluttering trivial integer fraction literals like 1/2 with an extra step only when not needed;
      // actually keep clean step only if numerator/denominator is compound or non-trivial
      if (a.data.d !== 1n || b.data.d !== 1n) {
        this.steps.push({
          descriptionZh: `純量除法 (${ratToStr(a.data)} ÷ ${ratToStr(b.data)})`,
          descriptionEn: `Scalar division (${ratToStr(a.data)} ÷ ${ratToStr(b.data)})`,
          latex: `${ratToLatex(a.data)} \\div ${ratToLatex(b.data)} = ${ratToLatex(r)}`,
        });
      }
      return sVal(r);
    }
    const factor = rDiv(rat(1n), b.data);
    const r = ratMatScale(a.data, factor);
    this.steps.push({
      descriptionZh: `矩陣除以純量 (${a.rows}×${a.cols} ÷ ${ratToStr(b.data)})`,
      descriptionEn: `Scalar × matrix (${ratToStr(factor)} × ${a.rows}×${a.cols})`,
      latex: `${ratToLatex(factor)} \\cdot ${ratMatLatex(a.data)} = ${ratMatLatex(r)}`,
    });
    return mVal(r);
  }

  private applyNegate(aRaw: EvalVal): EvalVal {
    if (aRaw.kind === "identity") {
      return { kind: "identity", scale: rNeg(aRaw.scale) };
    }
    if (aRaw.kind === "scalar") return sVal(rNeg(aRaw.data));
    const r = ratMatScale(aRaw.data, rat(-1n));
    this.steps.push({
      descriptionZh: "矩陣取負",
      descriptionEn: "Negate matrix",
      latex: `-${ratMatLatex(aRaw.data)} = ${ratMatLatex(r)}`,
    });
    return mVal(r);
  }

  private applyTranspose(aRaw: EvalVal): EvalVal {
    if (aRaw.kind === "identity") return aRaw;
    if (aRaw.kind === "scalar") return aRaw;
    const r = ratMatTranspose(aRaw.data);
    this.steps.push({
      descriptionZh: `矩陣轉置 (${aRaw.rows}×${aRaw.cols} → ${aRaw.cols}×${aRaw.rows})`,
      descriptionEn: `Transpose (${aRaw.rows}×${aRaw.cols} → ${aRaw.cols}×${aRaw.rows})`,
      latex: `\\left(${ratMatLatex(aRaw.data)}\\right)^T = ${ratMatLatex(r)}`,
    });
    return mVal(r);
  }

  private applyInverse(a: MVal): MVal {
    if (a.kind !== "matrix") throw new Error("inv() requires a matrix argument");
    if (a.rows !== a.cols) throw new Error(`inv() requires a square matrix, got ${a.rows}×${a.cols}`);
    const r = ratMatInverse(a.data);
    if (!r) throw new Error("Matrix is singular (det = 0), inverse does not exist");
    this.steps.push({
      descriptionZh: `矩陣求逆 (${a.rows}×${a.cols})`,
      descriptionEn: `Matrix inverse (${a.rows}×${a.cols})`,
      latex: `\\left(${ratMatLatex(a.data)}\\right)^{-1} = ${ratMatLatex(r)}`,
    });
    return mVal(r);
  }

  private applyDet(a: MVal): MVal {
    if (a.kind !== "matrix") throw new Error("det() requires a matrix argument");
    if (a.rows !== a.cols) throw new Error(`det() requires a square matrix, got ${a.rows}×${a.cols}`);
    const d = ratDet(a.data);
    this.steps.push({
      descriptionZh: `計算行列式 (${a.rows}×${a.rows})`,
      descriptionEn: `Compute determinant (${a.rows}×${a.rows})`,
      latex: `\\det\\left(${ratMatLatex(a.data)}\\right) = ${ratToLatex(d)}`,
    });
    return sVal(d);
  }

  private applyTrace(a: MVal): MVal {
    if (a.kind !== "matrix") throw new Error("tr() requires a matrix argument");
    if (a.rows !== a.cols) throw new Error(`tr() requires a square matrix, got ${a.rows}×${a.cols}`);
    const t = ratTrace(a.data);
    this.steps.push({
      descriptionZh: `計算跡 (${a.rows}×${a.rows})`,
      descriptionEn: `Compute trace (${a.rows}×${a.rows})`,
      latex: `\\text{tr}\\left(${ratMatLatex(a.data)}\\right) = ${ratToLatex(t)}`,
    });
    return sVal(t);
  }

  private applyRank(a: MVal): MVal {
    if (a.kind !== "matrix") throw new Error("rank() requires a matrix argument");
    const { rref, rank } = ratMatRref(a.data);
    this.steps.push({
      descriptionZh: `計算矩陣的秩 (${a.rows}×${a.cols})`,
      descriptionEn: `Compute matrix rank (${a.rows}×${a.cols})`,
      latex: `\\operatorname{rref}\\left(${ratMatLatex(a.data)}\\right) = ${ratMatLatex(rref)},\\quad \\operatorname{rank} = ${rank}`,
    });
    return sVal(rat(rank));
  }

  private applyRref(a: MVal): MVal {
    if (a.kind !== "matrix") throw new Error("rref() requires a matrix argument");
    const { rref } = ratMatRref(a.data);
    this.steps.push({
      descriptionZh: `化為簡化行階梯形 RREF (${a.rows}×${a.cols})`,
      descriptionEn: `Reduced row echelon form RREF (${a.rows}×${a.cols})`,
      latex: `\\operatorname{rref}\\left(${ratMatLatex(a.data)}\\right) = ${ratMatLatex(rref)}`,
    });
    return mVal(rref);
  }

  private applyAdj(a: MVal): MVal {
    if (a.kind !== "matrix") throw new Error("adj() requires a matrix argument");
    if (a.rows !== a.cols) throw new Error(`adj() requires a square matrix, got ${a.rows}×${a.cols}`);
    const adjM = ratMatAdj(a.data);
    this.steps.push({
      descriptionZh: `計算伴隨矩陣 adj (${a.rows}×${a.rows})`,
      descriptionEn: `Compute adjugate matrix adj (${a.rows}×${a.rows})`,
      latex: `\\operatorname{adj}\\left(${ratMatLatex(a.data)}\\right) = ${ratMatLatex(adjM)}`,
    });
    return mVal(adjM);
  }

  private applyPow(aRaw: EvalVal, n: number): EvalVal {
    if (Math.abs(n) > 30) {
      throw new Error(`Exponent ${n} is too large (supported range: -30 to 30)`);
    }
    if (aRaw.kind === "identity") {
      if (n < 0 && rIsZero(aRaw.scale)) throw new Error("Zero matrix is singular");
      let scale = rat(1n);
      const base = n >= 0 ? aRaw.scale : rDiv(rat(1n), aRaw.scale);
      for (let i = 0; i < Math.abs(n); i++) scale = rMul(scale, base);
      return { kind: "identity", scale };
    }
    const a = aRaw;
    if (a.kind === "scalar") {
      if (n < 0 && rIsZero(a.data)) throw new Error("Division by zero in negative power");
      let r = rat(1n);
      const base = n >= 0 ? a.data : rDiv(rat(1n), a.data);
      const absN = Math.abs(n);
      for (let i = 0; i < absN; i++) r = rMul(r, base);
      return sVal(r);
    }
    if (a.rows !== a.cols) {
      throw new Error(`Matrix power requires a square matrix, got ${a.rows}×${a.cols}`);
    }
    if (n === -1) return this.applyInverse(a);
    const r = ratMatPow(a.data, n);
    if (!r) throw new Error(`Cannot compute matrix power A^${n} (matrix may be singular)`);
    this.steps.push({
      descriptionZh: `矩陣 ${n} 次方`,
      descriptionEn: `Matrix power ^${n}`,
      latex: `\\left(${ratMatLatex(a.data)}\\right)^{${n}} = ${ratMatLatex(r)}`,
    });
    return mVal(r);
  }
}

// ─── Public API ───────────────────────────────────────────────────────────────

export function parseExprFull(src: string, env: MatrixEnv): ExprResult {
  try {
    if (!src.trim()) {
      return { ok: false, error: "Expression cannot be empty", steps: [] };
    }
    const tokens = tokeniseFull(src);
    const parser = new ParserFull(tokens, env);
    const val = parser.parseRoot();
    if (parser.peek().kind !== "EOF") {
      throw new Error(`Unexpected token '${parser.peek().value}' — expression not fully parsed`);
    }
    const resultLatex = val.kind === "matrix" ? ratMatLatex(val.data) : ratToLatex(val.data);
    return { ok: true, value: val, steps: parser.steps, resultLatex };
  } catch (e: unknown) {
    return { ok: false, error: (e as Error).message, steps: [] };
  }
}

/** Get the result as a number[][] for display, or null if scalar */
export function mValToMatrix(v: MVal): number[][] | null {
  if (v.kind !== "matrix") return null;
  return v.data.map((row) => row.map(rToNumber));
}

/** Get the result as a LaTeX string */
export function mValToLatex(v: MVal): string {
  if (v.kind === "scalar") return ratToLatex(v.data);
  return ratMatLatex(v.data);
}

/** Get dimension string for display */
export function mValDim(v: MVal): string {
  if (v.kind === "scalar") return "scalar";
  return `${v.rows}×${v.cols}`;
}

/**
 * Deterministic, untrusted-input-safe series mathematics. No mathjs evaluation,
 * dynamic code, LLM, numeric fitting, bound rounding, or fallback bounds.
 *
 * Plain expressions accept arithmetic, parentheses, implicit multiplication,
 * r/n (term) or n (bound/formula), and sqrt(...). Powers are right-associative;
 * -r^2 means -(r^2). Exact evaluation requires integer powers and rational square
 * roots. evalLatex additionally supports real irrational square roots numerically.
 * Unknown LaTeX commands are errors, not text to strip.
 *
 * Domain: n is a nonnegative safe integer; r/bounds are safe integers. An empty
 * interval is exactly [L,L-1], with sum zero. More inverted sample intervals are
 * skipped (ns records which samples survived); all other invalid inputs throw.
 * Verification is deterministic sample checking, NOT a proof for arbitrary LLM
 * formulas. Generated polynomial/geometric/telescoping identities are algebraic.
 * Part 3 uses only positive n blocks: callers must verify the Part 1 formula and
 * reject terms depending on n before interpreting blocks as values of G(n).
 */

export type MathErrorCode =
  | "INVALID_EXPRESSION" | "UNKNOWN_SYMBOL" | "UNKNOWN_COMMAND"
  | "MISSING_SYMBOL" | "NON_INTEGER" | "DOMAIN_ERROR" | "NON_FINITE"
  | "IRRATIONAL_RESULT" | "INVALID_INTERVAL" | "EMPTY_DOMAIN"
  | "RESOURCE_LIMIT";

export class MathInputError extends Error {
  constructor(public readonly code: MathErrorCode, message: string) {
    super(message);
    this.name = "MathInputError";
  }
}
function fail(code: MathErrorCode, message: string): never {
  throw new MathInputError(code, message);
}
export const MATH_LIMITS = Object.freeze({
  expressionLength: 2000, nodes: 512, depth: 80, rationalBits: 4096,
  exponent: 2000, sumTerms: 10000, absoluteBound: 1000000,
  searchN: 2000, polynomialDegree: 6,
});
export const SAMPLE_NS = Object.freeze([1, 2, 3, 4, 5, 7, 10, 13]);

const abs = (v: bigint) => v < BigInt(0) ? -v : v;
function gcd(a: bigint, b: bigint): bigint {
  a = abs(a); b = abs(b);
  while (b) [a, b] = [b, a % b];
  return a;
}
function bits(a: bigint): number { return abs(a).toString(2).length; }

/** Immutable, reduced BigInt rational. decimal is only a display approximation. */
export class Rational {
  readonly numerator: bigint;
  readonly denominator: bigint;
  constructor(p: bigint, q: bigint = BigInt(1)) {
    if (!q) fail("DOMAIN_ERROR", "Division by zero");
    if (bits(p) > MATH_LIMITS.rationalBits * 2 || bits(q) > MATH_LIMITS.rationalBits * 2)
      fail("RESOURCE_LIMIT", "Rational arithmetic exceeds the size limit");
    if (q < BigInt(0)) { p = -p; q = -q; }
    const g = gcd(p, q);
    this.numerator = p / g; this.denominator = q / g;
    if (bits(this.numerator) > MATH_LIMITS.rationalBits || bits(this.denominator) > MATH_LIMITS.rationalBits)
      fail("RESOURCE_LIMIT", "Rational value exceeds the size limit");
    Object.freeze(this);
  }
  add(b: Rational): Rational {
    return new Rational(this.numerator * b.denominator + b.numerator * this.denominator, this.denominator * b.denominator);
  }
  neg(): Rational { return new Rational(-this.numerator, this.denominator); }
  sub(b: Rational): Rational { return this.add(b.neg()); }
  mul(b: Rational): Rational { return new Rational(this.numerator * b.numerator, this.denominator * b.denominator); }
  div(b: Rational): Rational { return new Rational(this.numerator * b.denominator, this.denominator * b.numerator); }
  equals(b: Rational): boolean { return this.numerator === b.numerator && this.denominator === b.denominator; }
  isZero(): boolean { return this.numerator === BigInt(0); }
  pow(exponent: Rational): Rational {
    if (exponent.denominator !== BigInt(1)) fail("DOMAIN_ERROR", "Exact powers require an integer exponent");
    const e = exponent.numerator;
    if (abs(e) > BigInt(MATH_LIMITS.exponent)) fail("RESOURCE_LIMIT", "Exponent exceeds the limit");
    if (this.isZero() && e <= BigInt(0)) fail("DOMAIN_ERROR", "Zero to a nonpositive power is undefined");
    if (BigInt(Math.max(bits(this.numerator) - 1, bits(this.denominator) - 1)) * abs(e) > BigInt(MATH_LIMITS.rationalBits))
      fail("RESOURCE_LIMIT", "Power exceeds rational size limit");
    return e < BigInt(0)
      ? new Rational(bigintPow(this.denominator, -e), bigintPow(this.numerator, -e))
      : new Rational(bigintPow(this.numerator, e), bigintPow(this.denominator, e));
  }
  sqrt(): Rational {
    if (this.numerator < BigInt(0)) fail("DOMAIN_ERROR", "Square root of a negative number");
    const p = integerSqrt(this.numerator), q = integerSqrt(this.denominator);
    if (p * p !== this.numerator || q * q !== this.denominator)
      fail("IRRATIONAL_RESULT", "Exact rational evaluation requires a rational square root");
    return new Rational(p, q);
  }
  toNumber(): number {
    if (this.isZero()) return 0;
    const p = abs(this.numerator), q = this.denominator;
    const ps = Math.max(0, bits(p) - 54), qs = Math.max(0, bits(q) - 54);
    const ratio = Number(p >> BigInt(ps)) / Number(q >> BigInt(qs));
    const shift = ps - qs;
    // Split the scale to avoid an overflowing 2^1024 when the ratio is < 1.
    const half = Math.trunc(shift / 2);
    const value = ratio * 2 ** half * 2 ** (shift - half) * (this.numerator < BigInt(0) ? -1 : 1);
    if (!Number.isFinite(value) || value === 0)
      fail("NON_FINITE", "Exact result is outside the nonzero finite Number range");
    return value;
  }
  toLatex(): string {
    if (this.denominator === BigInt(1)) return this.numerator.toString();
    return `${this.numerator < BigInt(0) ? "-" : ""}\\frac{${abs(this.numerator)}}{${this.denominator}}`;
  }
}
function bigintPow(base: bigint, exponent: bigint): bigint {
  let result = BigInt(1);
  while (exponent > BigInt(0)) {
    if (exponent % BigInt(2)) result *= base;
    exponent /= BigInt(2);
    if (exponent) base *= base;
  }
  return result;
}
function integerSqrt(v: bigint): bigint {
  if (v < BigInt(2)) return v;
  let x = BigInt(1) << BigInt(Math.ceil(bits(v) / 2));
  for (;;) { const y = (x + v / x) / BigInt(2); if (y >= x) return x; x = y; }
}
const ZERO = new Rational(BigInt(0)), ONE = new Rational(BigInt(1));
const rat = (v: number) => new Rational(BigInt(v));
function literal(text: string): Rational {
  const [mantissa, expText] = text.toLowerCase().split("e");
  const exp = expText ? Number(expText) : 0;
  if (!Number.isSafeInteger(exp) || Math.abs(exp) > 1000) fail("RESOURCE_LIMIT", "Numeric literal exponent exceeds the limit");
  const [whole, fraction = ""] = mantissa.split(".");
  const digits = (whole || "0") + fraction;
  if (digits.length > 1200) fail("RESOURCE_LIMIT", "Numeric literal is too long");
  const scale = fraction.length - exp;
  return scale >= 0
    ? new Rational(BigInt(digits), bigintPow(BigInt(10), BigInt(scale)))
    : new Rational(BigInt(digits) * bigintPow(BigInt(10), BigInt(-scale)));
}

export type ExpressionNode =
  | { readonly type: "number"; readonly value: Rational }
  | { readonly type: "symbol"; readonly name: "r" | "n" }
  | { readonly type: "unary"; readonly op: "+" | "-"; readonly arg: ExpressionNode }
  | { readonly type: "binary"; readonly op: "+" | "-" | "*" | "/" | "^"; readonly left: ExpressionNode; readonly right: ExpressionNode }
  | { readonly type: "sqrt"; readonly arg: ExpressionNode };
export type ExpressionKind = "term" | "bound" | "formula";
export interface ExactValue { decimal: number; exactLatex: string }
export interface CompiledExpression {
  readonly ast: ExpressionNode;
  readonly symbols: readonly ("r" | "n")[];
  evaluateExact(scope?: { r?: number; n?: number }): Rational;
  evaluate(scope?: { r?: number; n?: number }): ExactValue;
}

const SUPERSCRIPT_MAP: Record<string, string> = {
  "⁰": "0", "¹": "1", "²": "2", "³": "3", "⁴": "4",
  "⁵": "5", "⁶": "6", "⁷": "7", "⁸": "8", "⁹": "9", "⁻": "-",
};
export function normalizeSeriesInput(raw: string): string {
  let s = raw
    .replace(/[−–—]/g, "-")
    .replace(/[×·⋅]/g, "*")
    .replace(/÷/g, "/");
  // Convert Unicode superscripts (e.g. r², (r+1)³, r⁻¹) into ^(...) or ^d
  s = s.replace(/([⁻]?[⁰¹²³⁴⁵⁶⁷⁸⁹]+)/g, match => {
    const plain = Array.from(match).map(ch => SUPERSCRIPT_MAP[ch] ?? ch).join("");
    return plain.length > 1 ? `^(${plain})` : `^${plain}`;
  });
  // Convert √(...) -> sqrt(...) and √atom -> sqrt(atom)
  s = s.replace(/√\s*\(/g, "sqrt(");
  s = s.replace(/√\s*([A-Za-z]|\d+(?:\.\d+)?)/g, "sqrt($1)");
  return s;
}

class Parser {
  private tokens: string[] = [];
  private i = 0;
  private count = 0;
  constructor(rawText: string, private readonly kind: ExpressionKind) {
    if (typeof rawText !== "string" || !rawText.trim()) fail("INVALID_EXPRESSION", "Expression is empty");
    if (rawText.length > MATH_LIMITS.expressionLength) fail("RESOURCE_LIMIT", "Expression is too long");
    const text = normalizeSeriesInput(rawText);
    if (text.length > MATH_LIMITS.expressionLength * 2) fail("RESOURCE_LIMIT", "Expression is too long");
    const token = /\s+|(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?|[A-Za-z_]+|[()+\-*/^]/g;
    let pos = 0;
    while (pos < text.length) {
      token.lastIndex = pos;
      const m = token.exec(text);
      if (!m || m.index !== pos) fail("INVALID_EXPRESSION", `Unexpected character at position ${pos}`);
      pos = token.lastIndex;
      if (!/^\s+$/.test(m[0])) this.tokens.push(m[0]);
    }
    if (this.tokens.length > MATH_LIMITS.nodes * 2) fail("RESOURCE_LIMIT", "Too many tokens");
  }
  private node<T extends ExpressionNode>(node: T): T {
    if (++this.count > MATH_LIMITS.nodes) fail("RESOURCE_LIMIT", "Too many AST nodes");
    return Object.freeze(node);
  }
  private peek(): string { return this.tokens[this.i] || ""; }
  private take(): string { return this.tokens[this.i++] || ""; }
  private expect(v: string): void { if (this.take() !== v) fail("INVALID_EXPRESSION", `Expected '${v}'`); }
  parse(): ExpressionNode {
    const node = this.expression(0, 0);
    if (this.peek()) fail("INVALID_EXPRESSION", `Unexpected token '${this.peek()}'`);
    return node;
  }
  private expression(min: number, depth: number): ExpressionNode {
    if (depth > MATH_LIMITS.depth) fail("RESOURCE_LIMIT", "Expression nesting is too deep");
    const t = this.take();
    let left: ExpressionNode;
    if (t === "+" || t === "-") left = this.node({ type: "unary", op: t, arg: this.expression(25, depth + 1) });
    else if (t === "(") { left = this.expression(0, depth + 1); this.expect(")"); }
    else if (/^(?:\d|\.)/.test(t)) left = this.node({ type: "number", value: literal(t) });
    else if (t === "sqrt") {
      this.expect("("); const arg = this.expression(0, depth + 1); this.expect(")");
      left = this.node({ type: "sqrt", arg });
    } else if (t === "n" || t === "N") left = this.node({ type: "symbol", name: "n" });
    else if (this.kind === "term" && (t === "r" || t === "R" || t === "i" || t === "k")) left = this.node({ type: "symbol", name: "r" });
    else if (/^[A-Za-z_]/.test(t)) fail("UNKNOWN_SYMBOL", `Symbol/function '${t}' is not allowed`);
    else fail("INVALID_EXPRESSION", `Expected an operand, found '${t}'`);
    for (;;) {
      const next = this.peek();
      const implicit = next === "(" || /^(?:\d|\.|[A-Za-z_])/.test(next);
      const op = implicit ? "*" : next;
      const precedence = op === "+" || op === "-" ? 10 : op === "*" || op === "/" ? 20 : op === "^" ? 30 : -1;
      if (precedence < min) break;
      if (!implicit) this.take();
      const right = this.expression(op === "^" ? precedence : precedence + 1, depth + 1);
      left = this.node({ type: "binary", op: op as "+" | "-" | "*" | "/" | "^", left, right });
    }
    return left;
  }
}
function collectSymbols(node: ExpressionNode, out = new Set<"r" | "n">()): Set<"r" | "n"> {
  if (node.type === "symbol") out.add(node.name);
  else if (node.type === "binary") { collectSymbols(node.left, out); collectSymbols(node.right, out); }
  else if (node.type === "unary" || node.type === "sqrt") collectSymbols(node.arg, out);
  return out;
}
function integer(v: number, label: string, nonnegative = false): number {
  if (!Number.isFinite(v)) fail("NON_FINITE", `${label} must be finite`);
  if (!Number.isSafeInteger(v)) fail("NON_INTEGER", `${label} must be a safe integer (no rounding)`);
  if (nonnegative && v < 0) fail("DOMAIN_ERROR", `${label} must be nonnegative`);
  if (Math.abs(v) > MATH_LIMITS.absoluteBound) fail("RESOURCE_LIMIT", `${label} exceeds the absolute bound limit`);
  return v;
}
function scopeValue(scope: { r?: number; n?: number }, name: "r" | "n"): Rational {
  const v = scope[name];
  if (v === undefined) fail("MISSING_SYMBOL", `Missing value for '${name}'`);
  return rat(integer(v, name, name === "n"));
}
function evaluateNode(node: ExpressionNode, scope: { r?: number; n?: number }): Rational {
  switch (node.type) {
    case "number": return node.value;
    case "symbol": return scopeValue(scope, node.name);
    case "unary": { const v = evaluateNode(node.arg, scope); return node.op === "-" ? v.neg() : v; }
    case "sqrt": return evaluateNode(node.arg, scope).sqrt();
    case "binary": {
      const a = evaluateNode(node.left, scope), b = evaluateNode(node.right, scope);
      switch (node.op) {
        case "+": return a.add(b); case "-": return a.sub(b); case "*": return a.mul(b);
        case "/": return a.div(b); case "^": return a.pow(b);
      }
    }
  }
}
function output(value: Rational): ExactValue { return { decimal: value.toNumber(), exactLatex: value.toLatex() }; }
/** Compile and validate once. evaluateExact preserves exact BigInt rationals. */
export function compileExpression(expression: string, kind: ExpressionKind = "term"): CompiledExpression {
  if (!["term", "bound", "formula"].includes(kind)) fail("INVALID_EXPRESSION", "Invalid expression context");
  const ast = new Parser(expression, kind).parse();
  const symbols = Object.freeze(Array.from(collectSymbols(ast)));
  return Object.freeze({ ast, symbols,
    evaluateExact: (scope: { r?: number; n?: number } = {}) => {
      if (scope.n !== undefined) integer(scope.n, "n", true);
      if (scope.r !== undefined) integer(scope.r, "r");
      return evaluateNode(ast, scope);
    },
    evaluate: (scope: { r?: number; n?: number } = {}) => {
      if (scope.n !== undefined) integer(scope.n, "n", true);
      if (scope.r !== undefined) integer(scope.r, "r");
      return output(evaluateNode(ast, scope));
    },
  });
}
export const validateExpression = compileExpression;
function resolveBound(expression: CompiledExpression, n: number): number {
  const value = expression.evaluateExact({ n });
  if (value.denominator !== BigInt(1)) fail("NON_INTEGER", "Summation bounds must evaluate to exact integers");
  return integer(Number(value.numerator), "Bound");
}
function checkInterval(lower: number, upper: number): void {
  integer(lower, "Lower bound"); integer(upper, "Upper bound");
  if (upper < lower - 1) fail("INVALID_INTERVAL", "Only upper = lower - 1 is a supported empty interval");
  if (upper - lower + 1 > MATH_LIMITS.sumTerms) fail("RESOURCE_LIMIT", "Too many terms to sum");
}
function sumExact(term: CompiledExpression, lower: number, upper: number, n?: number): Rational {
  checkInterval(lower, upper);
  if (n !== undefined) integer(n, "n", true);
  if (term.symbols.includes("n") && n === undefined) fail("MISSING_SYMBOL", "Term depends on n; provide n");
  let result = ZERO;
  for (let r = lower; r <= upper; r++) result = result.add(term.evaluateExact({ r, n }));
  return result;
}
/** Numeric bounds must already be integers; an empty [L,L-1] returns exact 0. */
export function directSum(term: string, lower: number, upper: number, n?: number): ExactValue {
  return output(sumExact(compileExpression(term), lower, upper, n));
}
export interface SeriesSamples { values: number[]; exactLatex: string[]; ns: number[] }
/** Skip only more-inverted sample intervals; invalid bounds/terms never disappear. */
export function samples(term: string, lowerExpr: string, upperExpr: string): SeriesSamples {
  const t = compileExpression(term), l = compileExpression(lowerExpr, "bound"), u = compileExpression(upperExpr, "bound");
  const result: SeriesSamples = { values: [], exactLatex: [], ns: [] };
  for (const n of SAMPLE_NS) {
    const lower = resolveBound(l, n), upper = resolveBound(u, n);
    if (upper < lower - 1) continue;
    const value = output(sumExact(t, lower, upper, n));
    result.ns.push(n); result.values.push(value.decimal); result.exactLatex.push(value.exactLatex);
  }
  if (!result.ns.length) fail("EMPTY_DOMAIN", "No supported sample n has a non-inverted interval");
  return result;
}

/** Strict recursive LaTeX-to-expression parser. Braces always remain grouping. */
function latexExpression(latex: string): string {
  if (typeof latex !== "string" || !latex.trim()) fail("INVALID_EXPRESSION", "LaTeX is empty");
  if (latex.length > MATH_LIMITS.expressionLength) fail("RESOURCE_LIMIT", "LaTeX is too long");
  let i = 0;
  function spaces(): void { while (/\s/.test(latex[i] || "") && i < latex.length) i++; }
  function group(depth: number): string {
    spaces();
    if (latex[i++] !== "{") fail("INVALID_EXPRESSION", "Command requires a braced argument");
    return sequence(depth + 1, true);
  }
  function sequence(depth: number, braced: boolean): string {
    if (depth > MATH_LIMITS.depth) fail("RESOURCE_LIMIT", "LaTeX nesting is too deep");
    let result = "";
    while (i < latex.length) {
      const c = latex[i++];
      if (c === "}") { if (!braced) fail("INVALID_EXPRESSION", "Unmatched closing brace"); return result; }
      if (c === "{") { result += `(${sequence(depth + 1, true)})`; continue; }
      if (c !== "\\") {
        if (c === "[" || c === "]") result += c === "[" ? "(" : ")";
        else result += c;
        continue;
      }
      const commandMatch = /^[a-zA-Z]+/.exec(latex.slice(i));
      if (!commandMatch) {
        const spacing = latex[i++];
        if ([",", "!", ";", ":", " "].includes(spacing)) { result += " "; continue; }
        fail("UNKNOWN_COMMAND", `Unsupported LaTeX command \\${spacing || ""}`);
      }
      const command = commandMatch[0]; i += command.length;
      if (command === "frac" || command === "dfrac" || command === "tfrac") {
        const numerator = group(depth), denominator = group(depth);
        result += `((${numerator})/(${denominator}))`;
      } else if (command === "sqrt") result += ` sqrt(${group(depth)})`;
      else if (command === "cdot" || command === "times") result += "*";
      else if (command === "left" || command === "right") {
        spaces(); const delimiter = latex[i++];
        const valid = command === "left" ? ["(", "["] : [")", "]"];
        if (!valid.includes(delimiter)) fail("INVALID_EXPRESSION", "Unsupported left/right delimiter");
        result += delimiter === "[" ? "(" : delimiter === "]" ? ")" : delimiter;
      } else fail("UNKNOWN_COMMAND", `Unsupported LaTeX command \\${command}`);
    }
    if (braced) fail("INVALID_EXPRESSION", "Unclosed LaTeX brace");
    return result;
  }
  return sequence(0, false);
}
/** Validate the supported LaTeX expression and preserve all exponent grouping. */
export function latexToExpression(latex: string): string {
  const expression = latexExpression(latex);
  compileExpression(expression, "formula");
  return expression;
}

function nodePrec(node: ExpressionNode): number {
  switch (node.type) {
    case "number":
    case "symbol":
    case "sqrt":
      return 40;
    case "unary":
      return 25;
    case "binary":
      if (node.op === "/") return 40;
      if (node.op === "^") return 30;
      if (node.op === "*") return 20;
      return 10;
  }
}

function wrapGroup(tex: string): string {
  return tex.includes("\\frac") || tex.includes("\\sqrt")
    ? `\\left(${tex}\\right)`
    : `(${tex})`;
}

function needsPowBaseParens(node: ExpressionNode): boolean {
  if (node.type === "binary" || node.type === "unary") return true;
  if (node.type === "number") return node.value.numerator < BigInt(0) || node.value.denominator !== BigInt(1);
  return false;
}

function isSimpleSymbolPow(node: ExpressionNode): boolean {
  return node.type === "binary" && node.op === "^" && node.left.type === "symbol";
}

function nodeLatex(node: ExpressionNode): string {
  switch (node.type) {
    case "number": return node.value.toLatex();
    case "symbol": return node.name;
    case "sqrt": return `\\sqrt{${nodeLatex(node.arg)}}`;
    case "unary": {
      const inner = nodeLatex(node.arg);
      if (node.op === "+") return inner;
      const needWrap = node.arg.type === "unary" || (node.arg.type === "binary" && (node.arg.op === "+" || node.arg.op === "-"));
      return `-${needWrap ? wrapGroup(inner) : inner}`;
    }
    case "binary": {
      if (node.op === "/") {
        return `\\frac{${nodeLatex(node.left)}}{${nodeLatex(node.right)}}`;
      }
      if (node.op === "^") {
        const aRaw = nodeLatex(node.left);
        const a = needsPowBaseParens(node.left) ? `\\left(${aRaw}\\right)` : aRaw;
        const b = nodeLatex(node.right);
        return `${a}^{${b}}`;
      }
      if (node.op === "*") {
        const leftWrapped = nodePrec(node.left) < 20;
        const rightWrapped = nodePrec(node.right) < 20 || node.right.type === "unary";
        const a = leftWrapped ? wrapGroup(nodeLatex(node.left)) : nodeLatex(node.left);
        const b = rightWrapped ? wrapGroup(nodeLatex(node.right)) : nodeLatex(node.right);
        const leftIsPosInt = !leftWrapped && node.left.type === "number" && node.left.value.denominator === BigInt(1) && node.left.value.numerator > BigInt(0);
        const rightIsImplicitAfterInt = rightWrapped || node.right.type === "symbol" || node.right.type === "sqrt" || isSimpleSymbolPow(node.right);
        const leftAllowsParenJux = leftWrapped || node.left.type === "symbol" || isSimpleSymbolPow(node.left);
        if ((leftIsPosInt && rightIsImplicitAfterInt) || (leftAllowsParenJux && rightWrapped)) {
          return `${a}${b}`;
        }
        return `${a}\\cdot ${b}`;
      }
      // '+' or '-'
      const a = nodeLatex(node.left);
      const rightNeeds =
        (node.op === "-" && (nodePrec(node.right) <= 10 || node.right.type === "unary")) ||
        (node.op === "+" && node.right.type === "unary");
      const b = rightNeeds ? wrapGroup(nodeLatex(node.right)) : nodeLatex(node.right);
      return `${a}${node.op}${b}`;
    }
  }
}

/** Safe AST rendering with clean precedence-aware grouping; accepts term symbols r,n. */
export function expressionToLatex(expression: string): string {
  return nodeLatex(compileExpression(expression).ast);
}

function replaceSymbolNode(node: ExpressionNode, variable: "r" | "n", value: Rational): ExpressionNode {
  switch (node.type) {
    case "number": return node;
    case "symbol": return node.name === variable ? { type: "number", value } : node;
    case "unary": return { type: "unary", op: node.op, arg: replaceSymbolNode(node.arg, variable, value) };
    case "sqrt": return { type: "sqrt", arg: replaceSymbolNode(node.arg, variable, value) };
    case "binary": return {
      type: "binary",
      op: node.op,
      left: replaceSymbolNode(node.left, variable, value),
      right: replaceSymbolNode(node.right, variable, value),
    };
  }
}

/** Command-safe LaTeX variable substitution: never corrupts \\ln, \\sin, \\begin, \\end, \\text, etc. */
export function safeReplaceLatexVar(latex: string, variable: "n" | "r", replacementLatex: string): string {
  let out = "";
  let i = 0;
  while (i < latex.length) {
    if (latex[i] === "\\") {
      const m = /^\\(?:begin|end|text|operatorname)\{[^}]*\}|^\\[A-Za-z]+|^\\./.exec(latex.slice(i));
      if (m) {
        out += m[0];
        i += m[0].length;
        continue;
      }
    }
    if (latex[i] === variable) {
      const prev = i > 0 ? latex[i - 1] : "";
      const next = i + 1 < latex.length ? latex[i + 1] : "";
      if (!/[A-Za-z]/.test(prev) && !/[A-Za-z]/.test(next)) {
        out += replacementLatex;
        i++;
        continue;
      }
    }
    out += latex[i++];
  }
  return out;
}

/** AST-level variable substitution into a valid math LaTeX formula (never corrupts LaTeX commands). */
export function substituteVariableLatex(latex: string, variable: "n" | "r", value: number): string {
  try {
    const ast = compileExpression(latexExpression(latex), variable === "r" ? "term" : "formula").ast;
    return nodeLatex(replaceSymbolNode(ast, variable, rat(integer(value, variable))));
  } catch {
    const rep = value < 0 ? `\\left(${value}\\right)` : `\\left(${value}\\right)`;
    return safeReplaceLatexVar(latex, variable, rep);
  }
}

/** Exact rational evaluation of a plain expression; irrational roots throw. */
export function safeEvaluate(expression: string, scope: { r?: number; n?: number } = {}): ExactValue {
  return compileExpression(expression).evaluate(scope);
}
export function dependsOnN(expression: string): boolean {
  return compileExpression(expression).symbols.includes("n");
}
/** Exact rational closed-form value for a supplied nonnegative integer n. */
export function evalLatexExact(latex: string, n: number): ExactValue {
  integer(n, "n", true);
  return compileExpression(latexExpression(latex), "formula").evaluate({ n });
}
/** Combine constant LaTeX values exactly; coefficients must be safe integers. */
export function sumLatexValues(latexExpressions: readonly string[], coefficients: readonly number[]): ExactValue {
  if (latexExpressions.length !== coefficients.length) fail("INVALID_EXPRESSION", "Value/coefficient lengths differ");
  if (latexExpressions.length > MATH_LIMITS.searchN * 2) fail("RESOURCE_LIMIT", "Too many formula values to combine");
  let total = ZERO;
  for (let i = 0; i < latexExpressions.length; i++) {
    const coefficient = integer(coefficients[i], "Coefficient");
    const value = compileExpression(latexExpression(latexExpressions[i]), "formula").evaluateExact();
    total = total.add(value.mul(rat(coefficient)));
  }
  return output(total);
}
function finite(value: number): number {
  if (!Number.isFinite(value)) fail("NON_FINITE", "Evaluation is not finite");
  return value;
}
function evaluateRealScope(node: ExpressionNode, scope: { r?: number; n?: number }): number {
  // Preserve exact rational arithmetic until an irrational square root is needed.
  try { return evaluateNode(node, scope).toNumber(); }
  catch (error) {
    if (!(error instanceof MathInputError) || error.code !== "IRRATIONAL_RESULT") throw error;
  }
  switch (node.type) {
    case "number": return node.value.toNumber();
    case "symbol": return scopeValue(scope, node.name).toNumber();
    case "sqrt": {
      const a = evaluateRealScope(node.arg, scope);
      if (a < 0) fail("DOMAIN_ERROR", "Square root of a negative number");
      return finite(Math.sqrt(a));
    }
    case "unary": return finite((node.op === "-" ? -1 : 1) * evaluateRealScope(node.arg, scope));
    case "binary": {
      const a = evaluateRealScope(node.left, scope), b = evaluateRealScope(node.right, scope);
      if (node.op === "/" && b === 0) fail("DOMAIN_ERROR", "Division by zero");
      if (node.op === "^") {
        if (!Number.isSafeInteger(b)) fail("DOMAIN_ERROR", "Powers require integer exponents");
        if (Math.abs(b) > MATH_LIMITS.exponent) fail("RESOURCE_LIMIT", "Exponent exceeds the limit");
        if (a === 0 && b <= 0) fail("DOMAIN_ERROR", "Zero to a nonpositive power");
      }
      return finite(node.op === "+" ? a + b : node.op === "-" ? a - b : node.op === "*" ? a * b : node.op === "/" ? a / b : a ** b);
    }
  }
}
function evaluateReal(node: ExpressionNode, n: number): number {
  return evaluateRealScope(node, { n });
}
/** Evaluate any valid term expression numerically (supports irrational square roots for charting/surd sums). */
export function evaluateTermReal(expression: string, scope: { r?: number; n?: number } = {}): number {
  if (scope.n !== undefined) integer(scope.n, "n", true);
  if (scope.r !== undefined) integer(scope.r, "r");
  return evaluateRealScope(compileExpression(expression).ast, scope);
}
/** Numeric samples supporting irrational surds (used for surd telescoping and visualization). */
export function samplesReal(term: string, lowerExpr: string, upperExpr: string, exactFormulaLatex?: string): SeriesSamples {
  const t = compileExpression(term), l = compileExpression(lowerExpr, "bound"), u = compileExpression(upperExpr, "bound");
  const result: SeriesSamples = { values: [], exactLatex: [], ns: [] };
  for (const n of SAMPLE_NS) {
    const lower = resolveBound(l, n), upper = resolveBound(u, n);
    if (upper < lower - 1) continue;
    checkInterval(lower, upper);
    let sum = 0;
    for (let r = lower; r <= upper; r++) sum = finite(sum + evaluateRealScope(t.ast, { r, n }));
    result.ns.push(n);
    result.values.push(sum);
    if (exactFormulaLatex) {
      result.exactLatex.push(simplifySurdAtN(exactFormulaLatex, n));
    } else {
      result.exactLatex.push(Number.isInteger(sum) ? String(sum) : sum.toFixed(6));
    }
  }
  if (!result.ns.length) fail("EMPTY_DOMAIN", "No supported sample n has a non-inverted interval");
  return result;
}
function simplifySurdAtN(formulaLatex: string, n: number): string {
  try {
    return evalLatexExact(formulaLatex, n).exactLatex;
  } catch {
    return substituteVariableLatex(formulaLatex, "n", n);
  }
}
/** Returns a finite Number or throws MathInputError; never returns null/NaN. */
export function evalLatex(latex: string, n: number): number {
  integer(n, "n", true);
  return evaluateReal(compileExpression(latexExpression(latex), "formula").ast, n);
}
function hasSqrt(node: ExpressionNode): boolean {
  if (node.type === "sqrt") return true;
  if (node.type === "unary") return hasSqrt(node.arg);
  if (node.type === "binary") return hasSqrt(node.left) || hasSqrt(node.right);
  return false;
}
/** Exact equality on the deterministic sample set, including constant bounds.
 * Supports real verification for surd telescoping formulas containing sqrt.
 * Fails closed on malformed/domain/resource/nonfinite results.
 */
export function verifyClosedForm(latex: string, term: string, lowerExpr: string, upperExpr: string): boolean {
  try {
    const formula = compileExpression(latexExpression(latex), "formula");
    const t = compileExpression(term), l = compileExpression(lowerExpr, "bound"), u = compileExpression(upperExpr, "bound");
    const allowSurdReal = hasSqrt(t.ast) && hasSqrt(formula.ast);
    let checked = 0;
    for (const n of SAMPLE_NS) {
      const lower = resolveBound(l, n), upper = resolveBound(u, n);
      if (upper < lower - 1) continue;
      if (allowSurdReal) {
        checkInterval(lower, upper);
        let expected = 0;
        for (let r = lower; r <= upper; r++) expected = finite(expected + evaluateRealScope(t.ast, { r, n }));
        const actual = evaluateReal(formula.ast, n);
        if (Math.abs(expected - actual) > 1e-11 * Math.max(1, Math.abs(expected))) return false;
      } else {
        const expected = sumExact(t, lower, upper, n), actual = formula.evaluateExact({ n });
        expected.toNumber(); actual.toNumber();
        if (!expected.equals(actual)) return false;
      }
      checked++;
    }
    return checked > 0;
  } catch { return false; }
}

function astStructEquals(a: ExpressionNode, b: ExpressionNode): boolean {
  if (a.type !== b.type) return false;
  switch (a.type) {
    case "number": return a.value.equals((b as typeof a).value);
    case "symbol": return a.name === (b as typeof a).name;
    case "sqrt": return astStructEquals(a.arg, (b as typeof a).arg);
    case "unary": return a.op === (b as typeof a).op && astStructEquals(a.arg, (b as typeof a).arg);
    case "binary": return a.op === (b as typeof a).op
      && astStructEquals(a.left, (b as typeof a).left)
      && astStructEquals(a.right, (b as typeof a).right);
  }
}

/** AST & algebraic equivalence check for Part 3 term matching (handles r² vs r^2, 2r vs 2*r, r(r+1) vs r^2+r, domain-safe). */
export function areTermsEquivalent(a: string | undefined, b: string | undefined): boolean {
  if (!a?.trim() || !b?.trim()) return false;
  try {
    const ca = compileExpression(a, "term"), cb = compileExpression(b, "term");
    if (astStructEquals(ca.ast, cb.ast)) return true;
    // Reject if one depends on n and the other does not (unless n cancels identically)
    const testNs = ca.symbols.includes("n") || cb.symbols.includes("n") ? [1, 2, 5] : [undefined];
    const testRs = [-2, -1, 0, 1, 2, 3, 4, 5, 6, 7, 8, 10, 12];
    let finiteMatches = 0;
    for (const n of testNs) {
      for (const r of testRs) {
        let va: Rational | number | "ERR";
        let vb: Rational | number | "ERR";
        try { va = ca.evaluateExact({ r, n }); }
        catch (e) {
          if (e instanceof MathInputError && e.code === "IRRATIONAL_RESULT") {
            try { va = evaluateRealScope(ca.ast, { r, n }); } catch { va = "ERR"; }
          } else { va = "ERR"; }
        }
        try { vb = cb.evaluateExact({ r, n }); }
        catch (e) {
          if (e instanceof MathInputError && e.code === "IRRATIONAL_RESULT") {
            try { vb = evaluateRealScope(cb.ast, { r, n }); } catch { vb = "ERR"; }
          } else { vb = "ERR"; }
        }
        if (va === "ERR" && vb === "ERR") continue;
        if (va === "ERR" || vb === "ERR") return false; // domain/pole mismatch!
        if (va instanceof Rational && vb instanceof Rational) {
          if (!va.equals(vb)) return false;
        } else {
          const na = va instanceof Rational ? va.toNumber() : va;
          const nb = vb instanceof Rational ? vb.toNumber() : vb;
          if (Math.abs(na - nb) > 1e-11 * Math.max(1, Math.abs(na))) return false;
        }
        finiteMatches++;
      }
    }
    return finiteMatches >= 4;
  } catch {
    return false;
  }
}

// Polynomial coefficients are low degree first. All operations remain rational.
type Poly = Rational[];
function trim(p: Poly): Poly { while (p.length > 1 && p[p.length - 1].isZero()) p.pop(); return p; }
function padd(a: Poly, b: Poly): Poly {
  return trim(Array.from({ length: Math.max(a.length, b.length) }, (_, i) => (a[i] || ZERO).add(b[i] || ZERO)));
}
function pscale(a: Poly, c: Rational): Poly { return trim(a.map(v => v.mul(c))); }
function psub(a: Poly, b: Poly): Poly { return padd(a, pscale(b, ONE.neg())); }
function pmul(a: Poly, b: Poly, max = 24): Poly {
  if (a.length + b.length - 2 > max) fail("RESOURCE_LIMIT", "Symbolic polynomial degree exceeds the limit");
  const out = Array.from({ length: a.length + b.length - 1 }, () => ZERO);
  for (let i = 0; i < a.length; i++) for (let j = 0; j < b.length; j++) out[i + j] = out[i + j].add(a[i].mul(b[j]));
  return trim(out);
}
function ppow(a: Poly, n: number, max = 24): Poly {
  let out: Poly = [ONE]; for (let i = 0; i < n; i++) out = pmul(out, a, max); return out;
}
function extractPoly(node: ExpressionNode, variable: "r" | "n", max: number): Poly | null {
  if (!collectSymbols(node).size) {
    try { return [evaluateNode(node, {})]; }
    catch (e) { if (e instanceof MathInputError && e.code === "IRRATIONAL_RESULT") return null; throw e; }
  }
  if (node.type === "symbol") return node.name === variable ? [ZERO, ONE] : null;
  if (node.type === "unary") { const p = extractPoly(node.arg, variable, max); return p && pscale(p, node.op === "-" ? ONE.neg() : ONE); }
  if (node.type !== "binary") return null;
  const a = extractPoly(node.left, variable, max), b = extractPoly(node.right, variable, max);
  if (!a || !b) return null;
  switch (node.op) {
    case "+": return padd(a, b); case "-": return psub(a, b);
    case "*": return a.length + b.length - 2 <= max ? pmul(a, b, max) : null;
    case "/": return b.length === 1 ? pscale(a, ONE.div(b[0])) : null;
    case "^": {
      if (b.length !== 1 || b[0].denominator !== BigInt(1) || b[0].numerator < BigInt(0) || b[0].numerator > BigInt(max)) return null;
      const exponent = Number(b[0].numerator);
      if ((a.length - 1) * exponent > max) return null;
      return ppow(a, exponent, max);
    }
  }
}
function affine(expression: CompiledExpression): Poly | null {
  const p = extractPoly(expression.ast, "n", 1);
  return p && p.every(c => c.denominator === BigInt(1)) ? p : null;
}
function compose(p: Poly, q: Poly): Poly {
  let out: Poly = [ZERO];
  for (let i = p.length - 1; i >= 0; i--) out = padd(pmul(out, q), [p[i]]);
  return out;
}
function choose(n: number, k: number): Rational {
  let out = ONE;
  for (let i = 1; i <= k; i++) out = out.mul(rat(n - i + 1)).div(rat(i));
  return out;
}
/** Exact Faulhaber recurrence (not interpolation): prefix[k](x)=sum_{r=1}^x r^k. */
function powerPrefixes(max: number): Poly[] {
  const out: Poly[] = [[ZERO, ONE]];
  for (let k = 1; k <= max; k++) {
    let p = psub(ppow([ONE, ONE], k + 1), [ONE]);
    for (let j = 0; j < k; j++) p = psub(p, pscale(out[j], choose(k + 1, j)));
    out.push(pscale(p, ONE.div(rat(k + 1))));
  }
  return out;
}
function polynomialText(p: Poly): string {
  p = trim([...p]); let text = "";
  for (let i = p.length - 1; i >= 0; i--) {
    const c = p[i]; if (c.isZero()) continue;
    const positive = c.numerator > BigInt(0);
    const magnitude = positive ? c : c.neg();
    const symbol = i === 0 ? "" : i === 1 ? "n" : `n^{${i}}`;
    const coefficient = symbol && magnitude.equals(ONE) ? "" : magnitude.toLatex();
    text += (text ? positive ? "+" : "-" : positive ? "" : "-") + coefficient + (symbol && coefficient && magnitude.denominator !== BigInt(1) ? "\\cdot " : "") + symbol;
  }
  return text || "0";
}
/** Formatting only: extract signed rational content and primitive integer factors.
 * Trial divisors are complete only up to 10^6 (at most 1000 iterations); a shared
 * 1024-candidate budget and degree cap bound work. Larger/unresolved factors stay
 * exact and expanded. No numeric roots, fitting, or additional domain cancellation.
 */
function factorPolynomial(p: Poly): { content: Rational; factors: Poly[] } {
  p = trim([...p]);
  if (p.length === 1 && p[0].isZero()) return { content: ZERO, factors: [] };
  const denominator = p.reduce((d, c) => d / gcd(d, c.denominator) * c.denominator, BigInt(1));
  const integral = pscale(p, new Rational(denominator));
  let common = integral.reduce((g, c) => gcd(g, c.numerator), BigInt(0));
  if (integral[integral.length - 1].numerator < BigInt(0)) common = -common;
  const content = new Rational(common, denominator);
  let remaining = pscale(integral, new Rational(BigInt(1), common));
  const factors: Poly[] = [];
  // Zero roots do not require divisor enumeration and preserve multiplicities.
  while (remaining.length > 1 && remaining[0].isZero()) {
    factors.push([ZERO, ONE]); remaining = remaining.slice(1);
  }
  const divisors = (value: bigint): bigint[] | null => {
    value = abs(value);
    if (value > BigInt(1000000)) return null;
    const out: bigint[] = [];
    for (let d = BigInt(1); d * d <= value; d++) if (value % d === BigInt(0)) {
      out.push(d); if (d * d !== value) out.push(value / d);
    }
    return out.sort((a, b) => a < b ? -1 : a > b ? 1 : 0);
  };
  let budget = 1024;
  while (remaining.length > 2 && remaining.length <= 13 && budget > 0) {
    const ps = divisors(remaining[0].numerator);
    const qs = divisors(remaining[remaining.length - 1].numerator);
    if (!ps || !qs) break;
    let found = false;
    search: for (const q of qs) for (const p of ps) {
      if (gcd(p, q) !== BigInt(1)) continue;
      for (const sign of [BigInt(1), BigInt(-1)]) {
        if (budget-- <= 0) break search;
        const factor = [new Rational(sign * p), new Rational(q)];
        const [quotient, remainder] = pdivmod(remaining, factor);
        if (remainder.length === 1 && remainder[0].isZero()) {
          factors.push(factor); remaining = quotient; found = true; break search;
        }
      }
    }
    if (!found) break;
  }
  if (remaining.length > 1) factors.push(remaining);
  // Primitive integer division by primitive linear factors leaves unit content.
  // Order n first, then linear factors by leading coefficient and constant.
  factors.sort((a, b) => {
    if (a.length !== b.length) return a.length - b.length;
    if (a.length !== 2) return 0;
    if (a[0].isZero() !== b[0].isZero()) return a[0].isZero() ? -1 : 1;
    for (const i of [1, 0]) {
      if (a[i].numerator !== b[i].numerator) return a[i].numerator < b[i].numerator ? -1 : 1;
    }
    return 0;
  });
  return { content, factors };
}
function factorProductText(factors: Poly[], coefficient: bigint): string {
  let text = coefficient === BigInt(1) && factors.length ? "" : coefficient.toString();
  for (let i = 0; i < factors.length;) {
    const factor = factors[i]; let count = 1;
    while (i + count < factors.length && factors[i + count].length === factor.length
      && factor.every((c, j) => c.equals(factors[i + count][j]))) count++;
    const isN = factor.length === 2 && factor[0].isZero() && factor[1].equals(ONE);
    const raw = polynomialText(factor);
    const grouped = !isN && (factors.length > 1 || coefficient !== BigInt(1) || count > 1) ? `(${raw})` : raw;
    text += grouped + (count > 1 ? `^{${count}}` : "");
    i += count;
  }
  return text;
}
function polynomialLatex(p: Poly): string {
  const { content, factors } = factorPolynomial(p);
  if (content.isZero()) return "0";
  const text = factorProductText(factors, abs(content.numerator));
  const sign = content.numerator < BigInt(0) ? "-" : "";
  return sign + (content.denominator === BigInt(1) ? text : `\\frac{${text}}{${content.denominator}}`);
}
function pdivmod(a: Poly, b: Poly): [Poly, Poly] {
  if (b.length === 1 && b[0].isZero()) fail("DOMAIN_ERROR", "Zero symbolic denominator");
  let r = trim([...a]); const q = Array.from({ length: Math.max(1, a.length - b.length + 1) }, () => ZERO);
  while (!(r.length === 1 && r[0].isZero()) && r.length >= b.length) {
    const d = r.length - b.length, c = r[r.length - 1].div(b[b.length - 1]); q[d] = c;
    r = psub(r, [...Array.from({ length: d }, () => ZERO), ...pscale(b, c)]);
  }
  return [trim(q), r];
}
function pgcd(a: Poly, b: Poly): Poly {
  while (!(b.length === 1 && b[0].isZero())) { const r = pdivmod(a, b)[1]; a = b; b = r; }
  return pscale(a, ONE.div(a[a.length - 1]));
}
function rationalFunctionLatex(numerator: Poly, denominator: Poly): string {
  const g = pgcd(numerator, denominator);
  numerator = pdivmod(numerator, g)[0]; denominator = pdivmod(denominator, g)[0];
  const top = factorPolynomial(numerator), bottom = factorPolynomial(denominator);
  const content = top.content.div(bottom.content);
  if (content.isZero()) return "0";
  const a = factorProductText(top.factors, abs(content.numerator));
  const b = factorProductText(bottom.factors, content.denominator);
  const sign = content.numerator < BigInt(0) ? "-" : "";
  return sign + (b === "1" ? a : `\\frac{${a}}{${b}}`);
}
/** Normalize A(r+s)(r+s+c) from exact rational roots, with c=1..5. */
function telescopingQuadratic(den: Poly): { a: Rational; s: Rational; c: number } | null {
  if (den.length !== 3 || den[2].isZero()) return null;
  const [constant, linear, a] = den;
  const discriminant = linear.mul(linear).sub(rat(4).mul(a).mul(constant));
  if (discriminant.numerator <= BigInt(0)) return null;
  let root: Rational;
  try { root = discriminant.sqrt(); }
  catch (error) {
    if (error instanceof MathInputError && error.code === "IRRATIONAL_RESULT") return null;
    throw error;
  }
  const twiceA = rat(2).mul(a);
  let smaller = linear.neg().sub(root).div(twiceA);
  let larger = linear.neg().add(root).div(twiceA);
  if (a.numerator < BigInt(0)) [smaller, larger] = [larger, smaller];
  const gap = larger.sub(smaller);
  if (gap.denominator !== BigInt(1) || gap.numerator < BigInt(1) || gap.numerator > BigInt(5)) return null;
  return { a, s: larger.neg(), c: Number(gap.numerator) };
}
function shiftedLatex(symbol: string, shift: Rational): string {
  return symbol + (shift.isZero() ? "" : shift.numerator > BigInt(0) ? `+${shift.toLatex()}` : shift.toLatex());
}
export interface DeterministicClosedForm {
  simplifiedLatex: string;
  closedFormLatex: string;
  seriesType: string;
  derivationSteps: string[];
}

function lcmBig(a: bigint, b: bigint): bigint {
  a = abs(a); b = abs(b);
  if (!a || !b) return BigInt(0);
  return (a / gcd(a, b)) * b;
}

function polyVarText(p: Poly, variable: string): string {
  p = trim([...p]); let text = "";
  for (let i = p.length - 1; i >= 0; i--) {
    const c = p[i]; if (c.isZero()) continue;
    const positive = c.numerator > BigInt(0);
    const magnitude = positive ? c : c.neg();
    const symbol = i === 0 ? "" : i === 1 ? variable : `${variable}^{${i}}`;
    const coefficient = symbol && magnitude.equals(ONE) ? "" : magnitude.toLatex();
    text += (text ? positive ? "+" : "-" : positive ? "" : "-") + coefficient + (symbol && coefficient && magnitude.denominator !== BigInt(1) ? "\\cdot " : "") + symbol;
  }
  return text || "0";
}

function rationalVarLatex(numerator: Poly, denominator: Poly, variable: string): string {
  const g = pgcd(numerator, denominator);
  numerator = pdivmod(numerator, g)[0]; denominator = pdivmod(denominator, g)[0];
  const top = factorPolynomial(numerator), bottom = factorPolynomial(denominator);
  const content = top.content.div(bottom.content);
  if (content.isZero()) return "0";
  const renderFactors = (factors: Poly[], coeff: bigint) => {
    let text = coeff === BigInt(1) && factors.length ? "" : coeff.toString();
    for (let i = 0; i < factors.length;) {
      const factor = factors[i]; let count = 1;
      while (i + count < factors.length && factors[i + count].length === factor.length
        && factor.every((c, j) => c.equals(factors[i + count][j]))) count++;
      const isVar = factor.length === 2 && factor[0].isZero() && factor[1].equals(ONE);
      const raw = polyVarText(factor, variable);
      const grouped = !isVar && (factors.length > 1 || coeff !== BigInt(1) || count > 1) ? `(${raw})` : raw;
      text += grouped + (count > 1 ? `^{${count}}` : "");
      i += count;
    }
    return text;
  };
  const a = renderFactors(top.factors, abs(content.numerator));
  const b = renderFactors(bottom.factors, content.denominator);
  const sign = content.numerator < BigInt(0) ? "-" : "";
  return sign + (b === "1" ? a : `\\frac{${a}}{${b}}`);
}

// ── Bivariate polynomial in (r, n): array indexed by r-degree, each entry is Poly in n ──
type BiPoly = Poly[];
function biTrim(p: BiPoly): BiPoly {
  while (p.length > 1 && p[p.length - 1].length === 1 && p[p.length - 1][0].isZero()) p.pop();
  return p;
}
function biAdd(a: BiPoly, b: BiPoly): BiPoly {
  return biTrim(Array.from({ length: Math.max(a.length, b.length) }, (_, i) => padd(a[i] || [ZERO], b[i] || [ZERO])));
}
function biScale(a: BiPoly, c: Rational): BiPoly {
  return biTrim(a.map(p => pscale(p, c)));
}
function biMul(a: BiPoly, b: BiPoly, maxR: number, maxN: number): BiPoly | null {
  if (a.length + b.length - 2 > maxR) return null;
  const out: BiPoly = Array.from({ length: a.length + b.length - 1 }, () => [ZERO]);
  for (let i = 0; i < a.length; i++) {
    for (let j = 0; j < b.length; j++) {
      if (a[i].length + b[j].length - 2 > maxN) return null;
      out[i + j] = padd(out[i + j], pmul(a[i], b[j], maxN));
    }
  }
  return biTrim(out);
}
function extractBiPoly(node: ExpressionNode, maxR: number, maxN: number): BiPoly | null {
  if (!collectSymbols(node).size) {
    try { return [[evaluateNode(node, {})]]; }
    catch (e) { if (e instanceof MathInputError && e.code === "IRRATIONAL_RESULT") return null; throw e; }
  }
  if (node.type === "symbol") return node.name === "r" ? [[ZERO], [ONE]] : [[ZERO, ONE]];
  if (node.type === "unary") {
    const p = extractBiPoly(node.arg, maxR, maxN);
    return p && biScale(p, node.op === "-" ? ONE.neg() : ONE);
  }
  if (node.type !== "binary") return null;
  const a = extractBiPoly(node.left, maxR, maxN), b = extractBiPoly(node.right, maxR, maxN);
  if (!a || !b) return null;
  switch (node.op) {
    case "+": return biAdd(a, b);
    case "-": return biAdd(a, biScale(b, ONE.neg()));
    case "*": return biMul(a, b, maxR, maxN);
    case "/": return b.length === 1 && b[0].length === 1 ? biScale(a, ONE.div(b[0][0])) : null;
    case "^": {
      if (b.length !== 1 || b[0].length !== 1 || b[0][0].denominator !== BigInt(1) || b[0][0].numerator < BigInt(0) || b[0][0].numerator > BigInt(maxR)) return null;
      const exp = Number(b[0][0].numerator);
      let out: BiPoly = [[ONE]];
      for (let i = 0; i < exp; i++) {
        const next = biMul(out, a, maxR, maxN);
        if (!next) return null;
        out = next;
      }
      return out;
    }
  }
}

function solveBiPolySum(bi: BiPoly, lower: Poly, upper: Poly): { poly: Poly; steps: string[] } {
  const prefixes = powerPrefixes(Math.max(0, bi.length - 1));
  const upperN = upper, lowerMinus1 = psub(lower, [ONE]);
  let combined: Poly = [ZERO];
  const splitTerms: string[] = [];
  for (let k = 0; k < bi.length; k++) {
    const coeffN = bi[k];
    if (coeffN.length === 1 && coeffN[0].isZero()) continue;
    const sumRk = psub(compose(prefixes[k], upperN), compose(prefixes[k], lowerMinus1));
    combined = padd(combined, pmul(coeffN, sumRk, 24));
    const cTex = polynomialText(coeffN);
    const rTex = k === 0 ? "1" : k === 1 ? "r" : `r^{${k}}`;
    splitTerms.push(`\\left(${cTex}\\right)\\sum_{r=${polynomialText(lower)}}^{${polynomialText(upper)}}${rTex}`);
  }
  const simplified = polynomialLatex(combined);
  const steps = splitTerms.length > 0
    ? [
        `\\sum_{r=${polynomialText(lower)}}^{${polynomialText(upper)}}f(r)=${splitTerms.join("+")}`,
        `=${simplified}`,
      ]
    : [`=${simplified}`];
  return { poly: combined, steps };
}

// ── Clean Geometric Formatter: strip /1, a^0=1, a^1=a, flip sign when a < 1 ──
function formatBasePow(base: Rational, expPoly: Poly): { isConst: boolean; val?: Rational; tex: string } {
  const eTrim = trim([...expPoly]);
  if (eTrim.length === 1 && eTrim[0].denominator === BigInt(1) && abs(eTrim[0].numerator) <= BigInt(12)) {
    const val = base.pow(eTrim[0]);
    return { isConst: true, val, tex: val.toLatex() };
  }
  const bTex = base.denominator === BigInt(1) && base.numerator > BigInt(0)
    ? base.toLatex()
    : `\\left(${base.toLatex()}\\right)`;
  return { isConst: false, tex: `${bTex}^{${polynomialText(eTrim)}}` };
}

function formatGeometricClosedForm(
  coeff: Rational,
  base: Rational,
  p: number,
  q: number,
  lower: Poly,
  upper: Poly
): { latex: string; steps: string[] } {
  const R = base.pow(rat(p));
  const upperPlus1 = padd(upper, [ONE]);
  // Check empty interval U + 1 == L
  const diffLU = psub(upperPlus1, lower);
  if (diffLU.length === 1 && diffLU[0].isZero()) {
    return { latex: "0", steps: ["0"] };
  }
  if (R.equals(ONE)) {
    const c = coeff.mul(base.pow(rat(q)));
    const count = padd(psub(upper, lower), [ONE]);
    const res = polynomialLatex(pscale(count, c));
    return { latex: res, steps: [`\\text{Constant ratio }R=1`, `=${res}`] };
  }
  // Exact exponents for a^(p*r + q) at r = U+1 and r = L
  const expHi = padd(pscale(upperPlus1, rat(p)), [rat(q)]);
  const expLo = padd(pscale(lower, rat(p)), [rat(q)]);
  // If both exponents are small constants, return exact rational directly!
  if (expHi.length === 1 && expLo.length === 1 && abs(expHi[0].numerator) <= BigInt(25) && abs(expLo[0].numerator) <= BigInt(25)) {
    const val = coeff.mul(base.pow(expHi[0]).sub(base.pow(expLo[0]))).div(R.sub(ONE));
    return { latex: val.toLatex(), steps: [`=${val.toLatex()}`] };
  }
  // M = coeff / (R - 1). If M < 0 (e.g. R < 1 with coeff > 0), flip numerator sign so denominator is positive!
  const M = coeff.div(R.sub(ONE));
  const flipped = M.numerator < BigInt(0);
  const mag = flipped ? M.neg() : M; // strictly positive rational num/den
  const firstExp = flipped ? expLo : expHi;
  const secondExp = flipped ? expHi : expLo;
  const first = formatBasePow(base, firstExp);
  const second = formatBasePow(base, secondExp);

  let diffTex: string;
  let outerNeg = false;
  if (first.isConst && first.val!.numerator < BigInt(0) && !second.isConst) {
    // e.g. -2 - (-2)^{n+1} -> -( (-2)^{n+1} + 2 )
    outerNeg = true;
    diffTex = `${second.tex}+${first.val!.neg().toLatex()}`;
  } else if (second.isConst && second.val!.numerator < BigInt(0)) {
    diffTex = `${first.tex}+${second.val!.neg().toLatex()}`;
  } else if (first.isConst && first.val!.isZero()) {
    outerNeg = true;
    diffTex = second.tex;
  } else if (second.isConst && second.val!.isZero()) {
    diffTex = first.tex;
  } else {
    diffTex = `${first.tex}-${second.tex}`;
  }

  // If either term is a constant fraction with denominator > 1 and outer has denominator, clear fraction inside diff!
  let numMult = mag.numerator;
  let denMult = mag.denominator;
  if (first.isConst && first.val!.denominator !== BigInt(1) && !second.isConst) {
    const d = first.val!.denominator;
    const scaledFirst = first.val!.mul(new Rational(d));
    const newDen = denMult * d;
    const g = gcd(numMult, newDen);
    numMult /= g; denMult = newDen / g;
    if (scaledFirst.numerator < BigInt(0)) {
      outerNeg = true;
      diffTex = `${d}\\cdot ${second.tex}+${scaledFirst.neg().toLatex()}`;
    } else {
      outerNeg = false;
      diffTex = `${scaledFirst.toLatex()}-${d}\\cdot ${second.tex}`;
    }
  } else if (second.isConst && second.val!.denominator !== BigInt(1) && !first.isConst) {
    const d = second.val!.denominator;
    const scaledSecond = second.val!.mul(new Rational(d));
    const newDen = denMult * d;
    const g = gcd(numMult, newDen);
    numMult /= g; denMult = newDen / g;
    outerNeg = false;
    diffTex = scaledSecond.numerator < BigInt(0)
      ? `${d}\\cdot ${first.tex}+${scaledSecond.neg().toLatex()}`
      : `${d}\\cdot ${first.tex}-${scaledSecond.toLatex()}`;
  }

  const sign = outerNeg ? "-" : "";
  const body = numMult === BigInt(1) ? diffTex : `${numMult}\\left(${diffTex}\\right)`;
  const simplifiedLatex = denMult === BigInt(1)
    ? (outerNeg && numMult === BigInt(1) ? `-\\left(${diffTex}\\right)` : `${sign}${body}`)
    : `${sign}\\frac{${body}}{${denMult}}`;
  const ratioFormula = flipped
    ? `\\sum_{r=L}^{U} c\\cdot a^{r} = \\frac{c\\left(a^{L}-a^{U+1}\\right)}{1-a}`
    : `\\sum_{r=L}^{U} c\\cdot a^{r} = \\frac{c\\left(a^{U+1}-a^{L}\\right)}{a-1}`;
  return {
    latex: simplifiedLatex,
    steps: [ratioFormula, `=${simplifiedLatex}`],
  };
}

// ── Arithmetico-Geometric Solver: sum P(r) * R^r via exact R*Q(r+1) - Q(r) = P(r) ──
function solveArithmeticoGeometric(
  polyR: Poly,
  R: Rational,
  lower: Poly,
  upper: Poly
): { latex: string; steps: string[] } {
  const d = polyR.length - 1;
  const qCoeffs: Rational[] = Array.from({ length: d + 1 }, () => ZERO);
  const rMinus1 = R.sub(ONE);
  for (let k = d; k >= 0; k--) {
    let rhs = polyR[k] || ZERO;
    for (let j = k + 1; j <= d; j++) {
      rhs = rhs.sub(R.mul(choose(j, k)).mul(qCoeffs[j]));
    }
    qCoeffs[k] = rhs.div(rMinus1);
  }
  const Q = trim(qCoeffs);
  const upperPlus1 = padd(upper, [ONE]);
  const qHi = compose(Q, upperPlus1);
  const qLo = compose(Q, lower);

  const bTex = R.denominator === BigInt(1) && R.numerator > BigInt(0)
    ? R.toLatex()
    : `\\left(${R.toLatex()}\\right)`;
  const formatPolyTimesPow = (poly: Poly, expPoly: Poly): { neg: boolean; body: string } => {
    const isConstNeg = poly.length === 1 && poly[0].numerator < BigInt(0);
    const leadNeg = poly[poly.length - 1].numerator < BigInt(0);
    const absPoly = leadNeg ? pscale(poly, ONE.neg()) : poly;
    const pTex = polynomialText(absPoly);
    const pow = formatBasePow(R, expPoly);
    if (pow.isConst) {
      const scaled = pscale(absPoly, pow.val!);
      const negVal = leadNeg !== (pow.val!.numerator < BigInt(0));
      const finalAbs = scaled[scaled.length - 1].numerator < BigInt(0) ? pscale(scaled, ONE.neg()) : scaled;
      return { neg: negVal, body: polynomialText(finalAbs) };
    }
    const isOne = absPoly.length === 1 && absPoly[0].equals(ONE);
    const factorTex = isOne ? "" : (absPoly.length > 1 || (absPoly.length === 1 && absPoly[0].denominator !== BigInt(1)) ? `(${pTex})\\cdot ` : `${pTex}\\cdot `);
    return { neg: isConstNeg || leadNeg, body: `${factorTex}${pow.tex}` };
  };

  let simplifiedLatex: string;
  if (lower.length === 1 && abs(lower[0].numerator) <= BigInt(20)) {
    const constLo = qLo[0].mul(R.pow(lower[0])); // Q(L) * R^L
    const allDen = [...qHi.map(c => c.denominator), constLo.denominator];
    const D = allDen.reduce((acc, v) => lcmBig(acc, v), BigInt(1));
    const intHi = pscale(qHi, new Rational(D));
    const intConst = constLo.mul(new Rational(D)).neg(); // -D * Q(L) * R^L
    const gAll = [...intHi.map(c => c.numerator), intConst.numerator].reduce((acc, v) => gcd(acc, v), BigInt(0));
    const scaleDiv = gAll > BigInt(1) ? gcd(gAll, D) : BigInt(1);
    const finalD = D / scaleDiv;
    const finalHi = pscale(intHi, new Rational(BigInt(1), scaleDiv));
    const finalConst = intConst.div(new Rational(scaleDiv));
    const hiPart = formatPolyTimesPow(finalHi, upperPlus1);
    let numTex: string;
    if (finalConst.isZero()) {
      numTex = (hiPart.neg ? "-" : "") + hiPart.body;
    } else if (hiPart.neg && finalConst.numerator > BigInt(0)) {
      numTex = `${finalConst.toLatex()}-${hiPart.body}`;
    } else if (hiPart.neg && finalConst.numerator < BigInt(0)) {
      numTex = `-${hiPart.body}${finalConst.toLatex()}`;
    } else {
      numTex = `${hiPart.body}${finalConst.numerator > BigInt(0) ? "+" : ""}${finalConst.toLatex()}`;
    }
    simplifiedLatex = finalD === BigInt(1) ? numTex : `\\frac{${numTex}}{${finalD}}`;
  } else {
    const allDen = [...qHi.map(c => c.denominator), ...qLo.map(c => c.denominator)];
    const D = allDen.reduce((acc, v) => lcmBig(acc, v), BigInt(1));
    const finalHi = pscale(qHi, new Rational(D));
    const finalLo = pscale(qLo, new Rational(D));
    const hiPart = formatPolyTimesPow(finalHi, upperPlus1);
    const loPart = formatPolyTimesPow(finalLo, lower);
    // hiPart - loPart
    const numTex = `${hiPart.neg ? "-" : ""}${hiPart.body}${loPart.neg ? "+" : "-"}${loPart.body}`;
    simplifiedLatex = D === BigInt(1) ? numTex : `\\frac{${numTex}}{${D}}`;
  }
  const qTex = polyVarText(Q, "r");
  return {
    latex: simplifiedLatex,
    steps: [
      `\\text{Find }Q(r)\\text{ such that }${bTex}Q(r+1)-Q(r)=${polyVarText(polyR, "r")}\\implies Q(r)=${qTex}`,
      `\\sum_{r=${polynomialText(lower)}}^{${polynomialText(upper)}} ${polyVarText(polyR, "r")}\\cdot ${bTex}^{r} = Q(${polynomialText(upperPlus1)})${bTex}^{${polynomialText(upperPlus1)}} - Q(${polynomialText(lower)})${bTex}^{${polynomialText(lower)}}`,
      `=${simplifiedLatex}`,
    ],
  };
}

// ── Exact Rational Linear System Solver (Gaussian Elimination over Q) ──
function solveLinearSystem(matrix: Rational[][], rhs: Rational[]): Rational[] | null {
  const rows = matrix.length;
  const cols = matrix[0]?.length ?? 0;
  if (cols === 0) return rhs.every(v => v.isZero()) ? [] : null;
  const aug = matrix.map((row, i) => [...row, rhs[i]]);
  const pivotCols: number[] = [];
  let r = 0;
  for (let c = 0; c < cols && r < rows; c++) {
    let piv = -1;
    for (let i = r; i < rows; i++) {
      if (!aug[i][c].isZero()) { piv = i; break; }
    }
    if (piv === -1) continue;
    [aug[r], aug[piv]] = [aug[piv], aug[r]];
    const pv = aug[r][c];
    for (let j = c; j <= cols; j++) aug[r][j] = aug[r][j].div(pv);
    for (let i = 0; i < rows; i++) {
      if (i === r || aug[i][c].isZero()) continue;
      const factor = aug[i][c];
      for (let j = c; j <= cols; j++) aug[i][j] = aug[i][j].sub(factor.mul(aug[r][j]));
    }
    pivotCols.push(c);
    r++;
  }
  for (let i = r; i < rows; i++) {
    if (!aug[i][cols].isZero()) return null;
  }
  const sol = Array.from({ length: cols }, () => ZERO);
  for (let i = 0; i < pivotCols.length; i++) sol[pivotCols[i]] = aug[i][cols];
  // Verify exact residual = 0
  for (let i = 0; i < rows; i++) {
    let sum = ZERO;
    for (let j = 0; j < cols; j++) sum = sum.add(matrix[i][j].mul(sol[j]));
    if (!sum.equals(rhs[i])) return null;
  }
  return sol;
}

// ── General Rational Telescoping Solver (3-factor, higher powers, explicit differences) ──
function solveRationalTelescoping(
  num: Poly,
  den: Poly,
  lower: Poly,
  upper: Poly
): { latex: string; steps: string[] } | null {
  if (den.length < 3) return null;
  const factored = factorPolynomial(den);
  // Every irreducible factor of denominator must be linear over Q
  if (!factored.factors.length || factored.factors.some(f => f.length !== 2)) return null;
  // Extract monic shifts s_i (factor q*r + p => shift p/q)
  const shifts: Rational[] = factored.factors.map(f => f[0].div(f[1]));
  // Partition into integer-shift equivalence classes
  const classes: Rational[][] = [];
  for (const s of shifts) {
    let placed = false;
    for (const cls of classes) {
      if (s.sub(cls[0]).denominator === BigInt(1)) {
        cls.push(s); placed = true; break;
      }
    }
    if (!placed) classes.push([s]);
  }
  // Build Abramov denominator candidate B(r)
  let B: Poly = [ONE];
  for (const cls of classes) {
    cls.sort((a, b) => {
      const d = a.sub(b);
      return d.numerator < BigInt(0) ? -1 : d.numerator > BigInt(0) ? 1 : 0;
    });
    const sMin = cls[0], sMax = cls[cls.length - 1];
    const span = Number(sMax.sub(sMin).numerator);
    if (span === 0 || span > 5) return null;
    const mult = new Map<number, number>();
    for (const s of cls) {
      const k = Number(s.sub(sMin).numerator);
      mult.set(k, (mult.get(k) || 0) + 1);
    }
    for (let j = 0; j < span; j++) {
      let leftMax = 0, rightMax = 0;
      for (let u = 0; u <= j; u++) leftMax = Math.max(leftMax, mult.get(u) || 0);
      for (let u = j + 1; u <= span; u++) rightMax = Math.max(rightMax, mult.get(u) || 0);
      const e = Math.min(leftMax, rightMax);
      const lin: Poly = [sMin.add(rat(j)), ONE];
      for (let m = 0; m < e; m++) B = pmul(B, lin, 16);
    }
  }
  const degB = B.length - 1;
  if (degB < 1 || degB > 8) return null;
  const B1 = compose(B, [ONE, ONE]); // B(r+1)
  const lcmPoly = (x: Poly, y: Poly): Poly => pdivmod(pmul(x, y, 24), pgcd(x, y))[0];
  const M = lcmPoly(lcmPoly(B, B1), den);
  const U = pdivmod(M, B1)[0];
  const V = pdivmod(M, B)[0];
  const W = pmul(num, pdivmod(M, den)[0], 24);
  const dA = degB - 1;
  const cols: Poly[] = [];
  let maxLen = W.length;
  for (let k = 0; k <= dA; k++) {
    const rkPlus1 = ppow([ONE, ONE], k, 16);
    const rk: Poly = [...Array.from({ length: k }, () => ZERO), ONE];
    const col = psub(pmul(U, rkPlus1, 24), pmul(V, rk, 24));
    cols.push(col);
    maxLen = Math.max(maxLen, col.length);
  }
  const mat: Rational[][] = Array.from({ length: maxLen }, (_, row) =>
    cols.map(col => col[row] || ZERO)
  );
  const rhs: Rational[] = Array.from({ length: maxLen }, (_, row) => W[row] || ZERO);
  const aCoeffs = solveLinearSystem(mat, rhs);
  if (!aCoeffs) return null;
  const A = trim(aCoeffs);
  // G(r) = A(r) / B(r) satisfies G(r+1) - G(r) = N(r)/D(r)
  // Sum_{r=L}^{U} = G(U+1) - G(L)
  const upperPlus1 = padd(upper, [ONE]);
  const aHi = compose(A, upperPlus1), bHi = compose(B, upperPlus1);
  const aLo = compose(A, lower), bLo = compose(B, lower);
  const resNum = psub(pmul(aHi, bLo, 24), pmul(aLo, bHi, 24));
  const resDen = pmul(bHi, bLo, 24);
  const simplifiedLatex = rationalFunctionLatex(resNum, resDen);
  // Display cleanly as H(r) - H(r+1) if A has negative leading coeff (so standard DSE form!)
  const flipH = A[A.length - 1].numerator < BigInt(0);
  const H = flipH ? pscale(A, ONE.neg()) : A;
  const hR = rationalVarLatex(H, B, "r");
  const hR1 = rationalVarLatex(compose(H, [ONE, ONE]), B1, "r");
  const diffIdentity = flipH ? `${hR}-${hR1}` : `${hR1}-${hR}`;
  const teleLine = flipH
    ? `\\sum_{r=${polynomialText(lower)}}^{${polynomialText(upper)}}f(r)=H(${polynomialText(lower)})-H(${polynomialText(upperPlus1)})`
    : `\\sum_{r=${polynomialText(lower)}}^{${polynomialText(upper)}}f(r)=G(${polynomialText(upperPlus1)})-G(${polynomialText(lower)})`;
  return {
    latex: simplifiedLatex,
    steps: [
      `f(r)=${diffIdentity}`,
      teleLine,
      `\\text{Cancel matching telescoping terms; retain original pole exclusions.}`,
      `=${simplifiedLatex}`,
    ],
  };
}

// ── Surd Telescoping Solver: sqrt(r+1)-sqrt(r), 1/(sqrt(r)+sqrt(r+1)), etc. ──
interface SurdTerm { coeff: Rational; a: Rational; b: Rational }
function extractSurdLinear(node: ExpressionNode): SurdTerm[] | null {
  if (node.type === "sqrt") {
    const inner = extractPoly(node.arg, "r", 1);
    if (!inner || inner.length !== 2 || inner[1].numerator <= BigInt(0)) return null;
    return [{ coeff: ONE, a: inner[1], b: inner[0] }];
  }
  if (node.type === "unary") {
    const inner = extractSurdLinear(node.arg);
    if (!inner) return null;
    const s = node.op === "-" ? ONE.neg() : ONE;
    return inner.map(t => ({ ...t, coeff: t.coeff.mul(s) }));
  }
  if (node.type === "binary") {
    if (node.op === "+" || node.op === "-") {
      const l = extractSurdLinear(node.left), r = extractSurdLinear(node.right);
      if (!l || !r) return null;
      const s = node.op === "-" ? ONE.neg() : ONE;
      return [...l, ...r.map(t => ({ ...t, coeff: t.coeff.mul(s) }))];
    }
    if (node.op === "*") {
      const cl = !collectSymbols(node.left).size ? evaluateNode(node.left, {}) : null;
      const cr = !collectSymbols(node.right).size ? evaluateNode(node.right, {}) : null;
      if (cl) { const r = extractSurdLinear(node.right); return r && r.map(t => ({ ...t, coeff: t.coeff.mul(cl) })); }
      if (cr) { const l = extractSurdLinear(node.left); return l && l.map(t => ({ ...t, coeff: t.coeff.mul(cr) })); }
    }
    if (node.op === "/") {
      const cr = !collectSymbols(node.right).size ? evaluateNode(node.right, {}) : null;
      if (cr) {
        const l = extractSurdLinear(node.left);
        return l && l.map(t => ({ ...t, coeff: t.coeff.div(cr) }));
      }
      // Rationalize K / (c1*sqrt(a*r+b1) + c2*sqrt(a*r+b2)) where |c1| == |c2|
      const cl = !collectSymbols(node.left).size ? evaluateNode(node.left, {}) : null;
      if (cl) {
        const denomTerms = extractSurdLinear(node.right);
        if (denomTerms && denomTerms.length === 2) {
          const [t1, t2] = denomTerms;
          if (t1.a.equals(t2.a) && !t1.b.equals(t2.b) && t1.coeff.equals(t2.coeff)) {
            // K / (c * (sqrt(u) + sqrt(v))) = (K / (c * (v - u))) * (sqrt(v) - sqrt(u))
            const diff = t2.b.sub(t1.b);
            const scale = cl.div(t1.coeff.mul(diff));
            return [
              { coeff: scale, a: t2.a, b: t2.b },
              { coeff: scale.neg(), a: t1.a, b: t1.b },
            ];
          }
          if (t1.a.equals(t2.a) && !t1.b.equals(t2.b) && t1.coeff.equals(t2.coeff.neg())) {
            // Only rationalizes to sum (not difference), does not telescope by itself
            return null;
          }
        }
      }
    }
  }
  return null;
}

function formatSurdRadical(radicand: Poly): string {
  const t = trim([...radicand]);
  if (t.length === 1) {
    try {
      return t[0].sqrt().toLatex();
    } catch (e) {
      if (!(e instanceof MathInputError) || e.code !== "IRRATIONAL_RESULT") throw e;
    }
  }
  return `\\sqrt{${polynomialText(t)}}`;
}

function solveSurdTelescoping(
  ast: ExpressionNode,
  lower: Poly,
  upper: Poly,
  termStr: string,
  lowerExpr: string,
  upperExpr: string
): DeterministicClosedForm | null {
  if (!hasSqrt(ast)) return null;
  let terms: SurdTerm[] | null = null;
  try { terms = extractSurdLinear(ast); }
  catch (e) { if (e instanceof MathInputError && e.code === "IRRATIONAL_RESULT") return null; throw e; }
  if (!terms || terms.length < 2) return null;
  const a = terms[0].a;
  if (!terms.every(t => t.a.equals(a))) return null;
  // Combine identical b's and check integer step spacing (b - bMin)/a in 0..5
  const byB = new Map<string, { b: Rational; coeff: Rational }>();
  for (const t of terms) {
    const key = `${t.b.numerator}/${t.b.denominator}`;
    const prev = byB.get(key);
    byB.set(key, { b: t.b, coeff: (prev?.coeff || ZERO).add(t.coeff) });
  }
  const active = Array.from(byB.values()).filter(x => !x.coeff.isZero());
  if (active.length < 2) return null;
  const sumCoeff = active.reduce((acc, x) => acc.add(x.coeff), ZERO);
  if (!sumCoeff.isZero()) return null;
  active.sort((x, y) => {
    const d = x.b.sub(y.b);
    return d.numerator < BigInt(0) ? -1 : d.numerator > BigInt(0) ? 1 : 0;
  });
  const bMin = active[0].b;
  const stepMap = new Map<number, Rational>();
  let maxStep = 0;
  for (const item of active) {
    const shift = item.b.sub(bMin).div(a);
    if (shift.denominator !== BigInt(1) || shift.numerator < BigInt(0) || shift.numerator > BigInt(5)) return null;
    const step = Number(shift.numerator);
    stepMap.set(step, (stepMap.get(step) || ZERO).add(item.coeff));
    maxStep = Math.max(maxStep, step);
  }
  if (maxStep < 1) return null;

  // Validate real domain on SAMPLE_NS first
  samplesReal(termStr, lowerExpr, upperExpr);

  // Prefix weights w_k = sum_{j=0}^k c_j; sum_{r=L}^U = sum_{k=0}^{maxStep-1} (-w_k)*(sqrt(a(U+1+k)+bMin) - sqrt(a(L+k)+bMin))
  const upperPlus1 = padd(upper, [ONE]);
  const boundaryMap = new Map<string, { rad: Poly; coeff: Rational }>();
  const addBoundary = (rad: Poly, c: Rational) => {
    const rTrim = trim([...rad]);
    const key = rTrim.map(v => `${v.numerator}/${v.denominator}`).join(",");
    const prev = boundaryMap.get(key);
    boundaryMap.set(key, { rad: rTrim, coeff: (prev?.coeff || ZERO).add(c) });
  };
  let runningW = ZERO;
  for (let k = 0; k < maxStep; k++) {
    runningW = runningW.add(stepMap.get(k) || ZERO);
    const weight = runningW.neg();
    if (weight.isZero()) continue;
    const hiRad = padd(pscale(padd(upperPlus1, [rat(k)]), a), [bMin]);
    const loRad = padd(pscale(padd(lower, [rat(k)]), a), [bMin]);
    addBoundary(hiRad, weight);
    addBoundary(loRad, weight.neg());
  }
  const pieces = Array.from(boundaryMap.values()).filter(x => !x.coeff.isZero());
  if (!pieces.length) {
    return { simplifiedLatex: "0", closedFormLatex: "0", seriesType: "surd_telescoping", derivationSteps: ["=0"] };
  }
  // Order positive terms first, then negative terms
  pieces.sort((x, y) => {
    const xp = x.coeff.numerator > BigInt(0) ? 0 : 1;
    const yp = y.coeff.numerator > BigInt(0) ? 0 : 1;
    return xp - yp;
  });
  const commonD = pieces.reduce((acc, p) => lcmBig(acc, p.coeff.denominator), BigInt(1));
  let body = "";
  for (const p of pieces) {
    const scaled = p.coeff.mul(new Rational(commonD)); // integer!
    const pos = scaled.numerator > BigInt(0);
    const mag = abs(scaled.numerator);
    const radTex = formatSurdRadical(p.rad);
    const isOne = radTex === "1";
    const termTex = isOne ? mag.toString() : (mag === BigInt(1) ? radTex : `${mag}${radTex.startsWith("\\sqrt") ? "" : "\\cdot "}${radTex}`);
    body += (body ? (pos ? "+" : "-") : (pos ? "" : "-")) + termTex;
  }
  const simplifiedLatex = commonD === BigInt(1) ? body : `\\frac{${body}}{${commonD}}`;
  if (!verifyClosedForm(simplifiedLatex, termStr, lowerExpr, upperExpr)) return null;
  const origTex = nodeLatex(ast);
  const diffTex = active.slice().reverse().map((x, idx) => {
    const pos = x.coeff.numerator > BigInt(0);
    const mag = pos ? x.coeff : x.coeff.neg();
    const rad = `\\sqrt{${polyVarText([x.b, a], "r")}}`;
    return (idx ? (pos ? "+" : "-") : (pos ? "" : "-")) + (mag.equals(ONE) ? "" : `${mag.toLatex()}`) + rad;
  }).join("");
  return {
    simplifiedLatex,
    closedFormLatex: simplifiedLatex,
    seriesType: "surd_telescoping",
    derivationSteps: [
      `f(r)=${origTex}=${diffTex}`,
      `\\text{Telescope consecutive surd terms from }r=${polynomialText(lower)}\\text{ to }r=${polynomialText(upper)}`,
      `=${simplifiedLatex}`,
    ],
  };
}

// ── Linear Splitting & Piece Classification ──
interface ExpPiece { polyR: Poly; base: Rational; p: number; q: number }
type ClassifiedPiece =
  | { kind: "bipoly"; bi: BiPoly }
  | { kind: "rational"; num: Poly; den: Poly }
  | { kind: "exppoly"; exp: ExpPiece };

function extractRationalFunc(node: ExpressionNode): { num: Poly; den: Poly } | null {
  const p = extractPoly(node, "r", 12);
  if (p) return { num: p, den: [ONE] };
  if (node.type === "unary") {
    const inner = extractRationalFunc(node.arg);
    return inner && { num: pscale(inner.num, node.op === "-" ? ONE.neg() : ONE), den: inner.den };
  }
  if (node.type !== "binary") return null;
  const l = extractRationalFunc(node.left), r = extractRationalFunc(node.right);
  if (!l || !r) return null;
  switch (node.op) {
    case "+": return { num: padd(pmul(l.num, r.den, 16), pmul(r.num, l.den, 16)), den: pmul(l.den, r.den, 16) };
    case "-": return { num: psub(pmul(l.num, r.den, 16), pmul(r.num, l.den, 16)), den: pmul(l.den, r.den, 16) };
    case "*": return { num: pmul(l.num, r.num, 16), den: pmul(l.den, r.den, 16) };
    case "/": return r.num.length === 1 && r.num[0].isZero() ? null : { num: pmul(l.num, r.den, 16), den: pmul(l.den, r.num, 16) };
    case "^": {
      if (r.den.length !== 1 || r.num.length !== 1 || r.num[0].denominator !== BigInt(1) || abs(r.num[0].numerator) > BigInt(8)) return null;
      const e = Number(r.num[0].numerator);
      if (e >= 0) return { num: ppow(l.num, e, 16), den: ppow(l.den, e, 16) };
      if (l.num.length === 1 && l.num[0].isZero()) return null;
      return { num: ppow(l.den, -e, 16), den: ppow(l.num, -e, 16) };
    }
  }
}

function extractExpPiece(node: ExpressionNode): ExpPiece | null {
  if (collectSymbols(node).has("n")) return null;
  if (node.type === "unary") {
    const inner = extractExpPiece(node.arg);
    return inner && { ...inner, polyR: pscale(inner.polyR, node.op === "-" ? ONE.neg() : ONE) };
  }
  if (node.type === "binary" && node.op === "^") {
    if (collectSymbols(node.left).size) return null;
    let base: Rational;
    try { base = evaluateNode(node.left, {}); } catch { return null; }
    const expLin = extractPoly(node.right, "r", 1);
    if (!expLin || expLin.length !== 2 || expLin.some(c => c.denominator !== BigInt(1))) return null;
    const p = Number(expLin[1].numerator), q = Number(expLin[0].numerator);
    if (p === 0 || Math.abs(p) > 6 || Math.abs(q) > 20) return null;
    return { polyR: [ONE], base, p, q };
  }
  if (node.type === "binary" && node.op === "*") {
    const pLeft = extractPoly(node.left, "r", MATH_LIMITS.polynomialDegree);
    const eRight = extractExpPiece(node.right);
    if (pLeft && eRight && pLeft.length + eRight.polyR.length - 2 <= MATH_LIMITS.polynomialDegree) {
      return { ...eRight, polyR: pmul(pLeft, eRight.polyR, MATH_LIMITS.polynomialDegree) };
    }
    const eLeft = extractExpPiece(node.left);
    const pRight = extractPoly(node.right, "r", MATH_LIMITS.polynomialDegree);
    if (eLeft && pRight && eLeft.polyR.length + pRight.length - 2 <= MATH_LIMITS.polynomialDegree) {
      return { ...eLeft, polyR: pmul(eLeft.polyR, pRight, MATH_LIMITS.polynomialDegree) };
    }
    if (eLeft && eRight) {
      const r1 = eLeft.base.pow(rat(eLeft.p)), r2 = eRight.base.pow(rat(eRight.p));
      const c1 = eLeft.base.pow(rat(eLeft.q)), c2 = eRight.base.pow(rat(eRight.q));
      if (eLeft.polyR.length + eRight.polyR.length - 2 <= MATH_LIMITS.polynomialDegree) {
        return { polyR: pscale(pmul(eLeft.polyR, eRight.polyR), c1.mul(c2)), base: r1.mul(r2), p: 1, q: 0 };
      }
    }
  }
  if (node.type === "binary" && node.op === "/") {
    if (!collectSymbols(node.right).size) {
      let c: Rational;
      try { c = evaluateNode(node.right, {}); } catch { return null; }
      const eLeft = extractExpPiece(node.left);
      return eLeft && { ...eLeft, polyR: pscale(eLeft.polyR, ONE.div(c)) };
    }
    const pLeft = extractPoly(node.left, "r", MATH_LIMITS.polynomialDegree);
    const eRight = extractExpPiece(node.right);
    if (pLeft && eRight && eRight.polyR.length === 1 && !eRight.polyR[0].isZero() && !eRight.base.isZero()) {
      return { polyR: pscale(pLeft, ONE.div(eRight.polyR[0])), base: eRight.base, p: -eRight.p, q: -eRight.q };
    }
  }
  return null;
}

function splitAdditivePieces(node: ExpressionNode, sign: Rational = ONE): Array<{ node: ExpressionNode; sign: Rational }> {
  if (node.type === "unary") {
    return splitAdditivePieces(node.arg, node.op === "-" ? sign.neg() : sign);
  }
  if (node.type === "binary") {
    if (node.op === "+") return [...splitAdditivePieces(node.left, sign), ...splitAdditivePieces(node.right, sign)];
    if (node.op === "-") return [...splitAdditivePieces(node.left, sign), ...splitAdditivePieces(node.right, sign.neg())];
    if (node.op === "*" && !collectSymbols(node.left).size) {
      try {
        const c = evaluateNode(node.left, {});
        if (node.right.type === "binary" && (node.right.op === "+" || node.right.op === "-")) {
          return splitAdditivePieces(node.right, sign.mul(c));
        }
      } catch { /* fall through */ }
    }
    if (node.op === "*" && !collectSymbols(node.right).size) {
      try {
        const c = evaluateNode(node.right, {});
        if (node.left.type === "binary" && (node.left.op === "+" || node.left.op === "-")) {
          return splitAdditivePieces(node.left, sign.mul(c));
        }
      } catch { /* fall through */ }
    }
    if (node.op === "/" && !collectSymbols(node.right).size) {
      try {
        const c = evaluateNode(node.right, {});
        if (node.left.type === "binary" && (node.left.op === "+" || node.left.op === "-")) {
          return splitAdditivePieces(node.left, sign.div(c));
        }
      } catch { /* fall through */ }
    }
  }
  return [{ node, sign }];
}

function combineLatexSummands(parts: string[]): string {
  const nonZero = parts.filter(p => p && p !== "0");
  if (!nonZero.length) return "0";
  let out = nonZero[0];
  for (let i = 1; i < nonZero.length; i++) {
    const p = nonZero[i];
    out += p.startsWith("-") ? p : `+${p}`;
  }
  return out;
}

/** Deterministic closed-form engine supporting:
 * - Rational polynomials (degree <= 6) including n-dependent terms like r*(n-r)
 * - General geometric c * a^(p*r+q) (positive & negative rational bases, simplified)
 * - Arithmetico-geometric P(r) * a^(p*r+q)
 * - 2-factor, 3-factor, higher-power, and explicit-difference rational telescoping
 * - Surd telescoping: sqrt(r+1)-sqrt(r), 1/(sqrt(r)+sqrt(r+1)), etc.
 * - Linear splitting of any combination of supported families
 */
export function deterministicClosedForm(term: string, lowerExpr: string, upperExpr: string): DeterministicClosedForm | null {
  const t = compileExpression(term), l = compileExpression(lowerExpr, "bound"), u = compileExpression(upperExpr, "bound");
  const lower = affine(l), upper = affine(u);
  if (!lower || !upper) return null;

  // 1) Surd telescoping check (before rational-only samples(), which throws IRRATIONAL_RESULT on surds)
  if (!t.symbols.includes("n") && hasSqrt(t.ast)) {
    const surd = solveSurdTelescoping(t.ast, lower, upper, term, lowerExpr, upperExpr);
    if (surd) return surd;
  }

  samples(term, lowerExpr, upperExpr); // Never publish a formula for invalid samples (domain/pole/irrational guards).

  let result: DeterministicClosedForm | null = null;

  // 2) Pure r-polynomial fast path (preserves exact canonical derivation format)
  const pPure = !t.symbols.includes("n") ? extractPoly(t.ast, "r", MATH_LIMITS.polynomialDegree) : null;
  if (pPure) {
    const prefixes = powerPrefixes(pPure.length - 1);
    let prefix: Poly = [ZERO];
    for (let k = 0; k < pPure.length; k++) prefix = padd(prefix, pscale(prefixes[k], pPure[k]));
    const combined = psub(compose(prefix, upper), compose(prefix, psub(lower, [ONE])));
    const simplifiedLatex = polynomialLatex(combined);
    const degree = pPure.length - 1;
    result = {
      simplifiedLatex, closedFormLatex: simplifiedLatex,
      seriesType: degree === 0 ? "constant" : degree === 1 ? "linear" : degree === 2 ? "quadratic" : degree === 3 ? "cubic" : "polynomial",
      derivationSteps: [
        `F(n)=${polynomialLatex(prefix)}`,
        `\\sum_{r=${polynomialText(lower)}}^{${polynomialText(upper)}}f(r)=F(${polynomialText(upper)})-F(${polynomialText(psub(lower, [ONE]))})`,
        `=${simplifiedLatex}`,
      ],
    };
  }

  // 3) Pure 2-factor quadratic telescoping fast path (preserves exact derivation & pole-exclusion annotations)
  if (!result && !t.symbols.includes("n") && t.ast.type === "binary" && t.ast.op === "/") {
    const num = extractPoly(t.ast.left, "r", 0), den = extractPoly(t.ast.right, "r", 2);
    const normalized = num?.length === 1 && den ? telescopingQuadratic(den) : null;
    if (normalized && num) {
      const { a, s, c } = normalized;
      const coefficient = num[0].div(a.mul(rat(c)));
      const boundaries = new Map<string, { bound: Poly; coefficient: Rational }>();
      for (let j = 0; j < c; j++) {
        for (const [bound, sign] of [[padd(lower, [s.add(rat(j))]), ONE], [padd(upper, [s.add(rat(j + 1))]), ONE.neg()]] as [Poly, Rational][]) {
          const key = bound.map(v => `${v.numerator}/${v.denominator}`).join(",");
          const prior = boundaries.get(key);
          boundaries.set(key, { bound, coefficient: (prior?.coefficient || ZERO).add(sign) });
        }
      }
      let numerator: Poly = [ZERO], denominator: Poly = [ONE];
      for (const { bound, coefficient: sign } of Array.from(boundaries.values())) {
        if (sign.isZero() || coefficient.isZero()) continue;
        numerator = padd(pmul(numerator, bound), pscale(denominator, sign));
        denominator = pmul(denominator, bound);
      }
      numerator = pscale(numerator, coefficient);
      const simplifiedLatex = rationalFunctionLatex(numerator, denominator);
      const firstFactor = shiftedLatex("r", s), secondFactor = shiftedLatex("r", s.add(rat(c)));
      result = {
        simplifiedLatex, closedFormLatex: simplifiedLatex, seriesType: "telescoping",
        derivationSteps: [
          `f(r)=\\frac{${num[0].toLatex()}}{\\left(${a.toLatex()}\\right)\\left(${firstFactor}\\right)\\left(${secondFactor}\\right)}=${coefficient.toLatex()}\\left(\\frac{1}{${firstFactor}}-\\frac{1}{${secondFactor}}\\right)`,
          `\\sum_{r=L}^{U}f(r)=${coefficient.toLatex()}\\sum_{j=0}^{${c - 1}}\\left(\\frac{1}{${shiftedLatex("L+j", s)}}-\\frac{1}{${shiftedLatex("U+1+j", s)}}\\right)`,
          `\\text{Cancel matching boundary terms before evaluation; retain original pole exclusions.}`,
          `L,U\\in\\mathbb{Z},\\quad U\\ge L-1;\\quad ${firstFactor}\\ne0,\\ ${secondFactor}\\ne0\\quad(L\\le r\\le U)`,
          `=${simplifiedLatex}`,
        ],
      };
    }
  }

  // 4) Unified linear-splitting solver: bivariate (r,n) poly + general/negative geometric + arithmetico-geometric + general rational telescoping
  if (!result) {
    const rawPieces = splitAdditivePieces(t.ast);
    let biBucket: BiPoly = [[ZERO]];
    let hasBi = false;
    let hasNonGeoBi = false;
    let hasUnitGeo = false;
    let ratNum: Poly = [ZERO], ratDen: Poly = [ONE];
    let hasRat = false;
    const expBuckets = new Map<string, { base: Rational; p: number; q: number; polyR: Poly; exactRaw: boolean }>();
    let zeroExpCount = 0;
    let allClassified = true;

    for (const { node, sign } of rawPieces) {
      const bi = extractBiPoly(node, MATH_LIMITS.polynomialDegree, MATH_LIMITS.polynomialDegree);
      if (bi) {
        biBucket = biAdd(biBucket, biScale(bi, sign));
        hasBi = true;
        hasNonGeoBi = true;
        continue;
      }
      const exp = extractExpPiece(node);
      if (exp) {
        const scaledPoly = pscale(exp.polyR, sign);
        if (exp.base.isZero()) {
          if (resolveBound(l, 0) * exp.p + exp.q <= 0 || (lower[1] || ZERO).numerator * BigInt(exp.p) < BigInt(0)) {
            allClassified = false; break;
          }
          zeroExpCount++;
          continue;
        }
        const R = exp.base.pow(rat(exp.p));
        if (R.equals(ONE)) {
          const factor = exp.base.pow(rat(exp.q));
          const asBi: BiPoly = pscale(scaledPoly, factor).map(c => [c]);
          biBucket = biAdd(biBucket, asBi);
          hasBi = true;
          hasUnitGeo = true;
          continue;
        }
        const rKey = `${R.numerator}/${R.denominator}`;
        const existing = expBuckets.get(rKey);
        if (!existing) {
          expBuckets.set(rKey, { base: exp.base, p: exp.p, q: exp.q, polyR: scaledPoly, exactRaw: true });
        } else {
          // Merge into common R^r representation
          const existingPoly = existing.exactRaw ? pscale(existing.polyR, existing.base.pow(rat(existing.q))) : existing.polyR;
          const addedPoly = pscale(scaledPoly, exp.base.pow(rat(exp.q)));
          expBuckets.set(rKey, { base: R, p: 1, q: 0, polyR: padd(existingPoly, addedPoly), exactRaw: false });
        }
        continue;
      }
      const rfPiece = !collectSymbols(node).has("n") ? extractRationalFunc(node) : null;
      if (rfPiece) {
        const sn = pscale(rfPiece.num, sign);
        ratNum = padd(pmul(ratNum, rfPiece.den, 20), pmul(sn, ratDen, 20));
        ratDen = pmul(ratDen, rfPiece.den, 20);
        hasRat = true;
        continue;
      }
      allClassified = false;
      break;
    }

    if (allClassified) {
      const partLatexes: string[] = [];
      const partSteps: string[] = [];
      const types = new Set<string>();
      let ok = true;

      // Split rational bucket into polynomial part + proper rational part
      if (hasRat) {
        const [qPoly, remPoly] = pdivmod(ratNum, ratDen);
        if (!(qPoly.length === 1 && qPoly[0].isZero())) {
          if (qPoly.length - 1 > MATH_LIMITS.polynomialDegree) {
            ok = false;
          } else {
            biBucket = biAdd(biBucket, qPoly.map(c => [c]));
            hasBi = true;
            hasNonGeoBi = true;
          }
        }
        if (ok && !(remPoly.length === 1 && remPoly[0].isZero())) {
          const solvedRat = solveRationalTelescoping(remPoly, ratDen, lower, upper);
          if (!solvedRat) ok = false;
          else {
            partLatexes.push(solvedRat.latex);
            partSteps.push(...solvedRat.steps);
            types.add("telescoping");
          }
        }
      }

      // Polynomial / (r, n) polynomial bucket
      if (ok && hasBi && !(biBucket.length === 1 && biBucket[0].length === 1 && biBucket[0][0].isZero())) {
        const solvedPoly = solveBiPolySum(biBucket, lower, upper);
        const polyTex = polynomialLatex(solvedPoly.poly);
        partLatexes.push(polyTex);
        partSteps.push(...solvedPoly.steps);
        types.add(hasUnitGeo && !hasNonGeoBi ? "geometric" : (t.symbols.includes("n") ? "n_polynomial" : "polynomial"));
      }

      // Exponential & Arithmetico-Geometric buckets
      if (ok) {
        for (const bucket of Array.from(expBuckets.values())) {
          const polyR = trim([...bucket.polyR]);
          if (polyR.length === 1 && polyR[0].isZero()) continue;
          if (polyR.length === 1) {
            const solvedGeo = formatGeometricClosedForm(polyR[0], bucket.base, bucket.p, bucket.q, lower, upper);
            partLatexes.push(solvedGeo.latex);
            partSteps.push(...solvedGeo.steps);
            types.add("geometric");
          } else {
            const R = bucket.exactRaw ? bucket.base.pow(rat(bucket.p)) : bucket.base;
            const shiftedP = bucket.exactRaw ? pscale(polyR, bucket.base.pow(rat(bucket.q))) : polyR;
            const solvedAG = solveArithmeticoGeometric(shiftedP, R, lower, upper);
            partLatexes.push(solvedAG.latex);
            partSteps.push(...solvedAG.steps);
            types.add("arithmetico_geometric");
          }
        }
      }

      if (ok && (partLatexes.length > 0 || zeroExpCount > 0)) {
        const simplifiedLatex = partLatexes.length > 0 ? combineLatexSummands(partLatexes) : "0";
        const seriesType = types.size > 1
          ? "linear_combination"
          : (Array.from(types)[0] || "geometric");
        const derivationSteps = types.size > 1
          ? [
              `\\text{Split by linearity: }\\sum_{r=${polynomialText(lower)}}^{${polynomialText(upper)}}\\left(${nodeLatex(t.ast)}\\right)`,
              ...partSteps.filter(s => !s.startsWith("=")),
              `=${simplifiedLatex}`,
            ]
          : (partSteps.length ? partSteps : ["0^r=0\\quad(r>0)"]);
        result = {
          simplifiedLatex,
          closedFormLatex: simplifiedLatex,
          seriesType,
          derivationSteps,
        };
      }
    }
  }

  // Algebraic construction plus independent exact checks; never emit a bad form.
  if (result && !verifyClosedForm(result.simplifiedLatex, term, lowerExpr, upperExpr))
    fail("DOMAIN_ERROR", "Generated identity is not defined or verified on the supported sample domain");
  return result;
}

export interface RangeBlock { n: number; coefficient: number; lower: number; upper: number }
export interface RangeDecomposition { method: "direct_substitution" | "split_sum"; blocks: RangeBlock[] }
export interface UnsupportedDecomposition { method: "unsupported"; reason: string }
export type DecompositionResult = RangeDecomposition | UnsupportedDecomposition;
function matchingN(p: Poly, target: number): number | null {
  const slope = p[1] || ZERO;
  if (slope.isZero()) return null;
  const candidate = rat(target).sub(p[0]).div(slope);
  if (candidate.denominator !== BigInt(1) || candidate.numerator < BigInt(1) || candidate.numerator > BigInt(MATH_LIMITS.absoluteBound)) return null;
  return Number(candidate.numerator);
}
/** Independently checks the indicator identity at every integer interval segment,
 * including outside the target, using an exact sparse endpoint sweep.
 */
export function verifyRangeCoverage(blocks: readonly RangeBlock[], targetLower: number, targetUpper: number): boolean {
  try {
    checkInterval(targetLower, targetUpper);
    if (blocks.length > MATH_LIMITS.searchN * 2) return false;
    const changes = new Map<number, bigint>();
    const add = (at: number, c: number) => changes.set(at, (changes.get(at) || BigInt(0)) + BigInt(c));
    for (const b of blocks) {
      integer(b.n, "Block n", true);
      if (b.n === 0 || !Number.isSafeInteger(b.coefficient)) return false;
      checkInterval(b.lower, b.upper);
      if (b.upper < b.lower) continue;
      add(b.lower, b.coefficient); add(b.upper + 1, -b.coefficient);
    }
    if (targetUpper >= targetLower) { add(targetLower, -1); add(targetUpper + 1, 1); }
    let total = BigInt(0);
    for (const endpoint of Array.from(changes.keys()).sort((a, b) => a - b)) {
      total += changes.get(endpoint)!;
      if (total !== BigInt(0)) return false;
    }
    return true;
  } catch { return false; }
}
/** Part 3: only uses validated Part 1 interval blocks, never a standard formula.
 * Tries exact affine substitution, constant-lower prefix difference, then a
 * boundary graph path. Searches positive n<=2000; empty edges are omitted.
 * Failure describes a bounded search, not mathematical impossibility. No n=0
 * block is ever emitted, because this API has no formula to verify G(0)=0.
 */
export function decomposeRange(lowerExpr: string, upperExpr: string, targetLower: number, targetUpper: number): DecompositionResult {
  checkInterval(targetLower, targetUpper);
  const l = compileExpression(lowerExpr, "bound"), u = compileExpression(upperExpr, "bound");
  const lower = affine(l), upper = affine(u);
  if (!lower || !upper) return { method: "unsupported", reason: "Only exact integer-affine Part 1 bounds are supported" };
  if (targetUpper === targetLower - 1) return { method: "direct_substitution", blocks: [] };
  const blockAt = (n: number, coefficient = 1): RangeBlock | null => {
    try {
      const lo = resolveBound(l, n), hi = resolveBound(u, n);
      checkInterval(lo, hi);
      return hi >= lo ? { n, coefficient, lower: lo, upper: hi } : null;
    } catch (e) {
      if (e instanceof MathInputError && ["INVALID_INTERVAL", "RESOURCE_LIMIT"].includes(e.code)) return null;
      throw e;
    }
  };
  const candidates = new Set<number>([1]);
  const nl = matchingN(lower, targetLower), nu = matchingN(upper, targetUpper);
  if (nl !== null) candidates.add(nl); if (nu !== null) candidates.add(nu);
  for (const n of Array.from(candidates)) {
    const b = blockAt(n);
    if (b && b.lower === targetLower && b.upper === targetUpper && verifyRangeCoverage([b], targetLower, targetUpper))
      return { method: "direct_substitution", blocks: [b] };
  }
  if (lower.length === 1 && targetLower >= Number(lower[0].numerator)) {
    const nHigh = matchingN(upper, targetUpper), nLow = matchingN(upper, targetLower - 1);
    if (nHigh !== null) {
      const high = blockAt(nHigh), low = nLow === null ? null : blockAt(nLow, -1);
      const blocks = [high, low].filter((b): b is RangeBlock => b !== null);
      if (verifyRangeCoverage(blocks, targetLower, targetUpper)) return { method: "split_sum", blocks };
    }
  }
  type Edge = { to: number; block: RangeBlock };
  const graph = new Map<number, Edge[]>();
  const edge = (from: number, to: number, block: RangeBlock) => {
    if (!graph.has(from)) graph.set(from, []);
    graph.get(from)!.push({ to, block });
  };
  for (let n = 1; n <= MATH_LIMITS.searchN; n++) {
    const b = blockAt(n); if (!b) continue;
    edge(b.lower, b.upper + 1, b);
    edge(b.upper + 1, b.lower, { ...b, coefficient: -1 });
  }
  const end = targetUpper + 1;
  const queue = [targetLower];
  const previous = new Map<number, { from: number; block: RangeBlock }>();
  const seen = new Set<number>(queue);
  for (let i = 0; i < queue.length && !seen.has(end); i++) {
    const from = queue[i];
    for (const e of graph.get(from) || []) {
      if (seen.has(e.to)) continue;
      seen.add(e.to); previous.set(e.to, { from, block: e.block }); queue.push(e.to);
    }
  }
  if (seen.has(end)) {
    const blocks: RangeBlock[] = [];
    for (let at = end; at !== targetLower;) {
      const step = previous.get(at)!; blocks.push(step.block); at = step.from;
    }
    blocks.reverse();
    if (verifyRangeCoverage(blocks, targetLower, targetUpper)) return { method: "split_sum", blocks };
  }
  return { method: "unsupported", reason: "No decomposition found within supported search (positive n <= 2000); this is not a claim of mathematical impossibility" };
}

import type { Locale } from "./locale";

export type Optimisation = "max" | "min";
export type Comparator = "<=" | ">=" | "<" | ">" | "=";

export interface Rational {
  numerator: bigint;
  denominator: bigint;
}

export interface LinearExpression {
  coefficients: Record<string, Rational>;
  constant: Rational;
  variables: string[];
}

export interface ParsedConstraint {
  raw: string;
  coefficients: Record<string, Rational>;
  rhs: Rational;
  comparator: Comparator;
  strict?: boolean;
  variables: string[];
}

export interface Point {
  x: number;
  y: number;
  exactX: Rational;
  exactY: Rational;
}

export interface AxisBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  span: number;
}

export interface Optimum {
  point: Point;
  value: Rational;
  optimalPoints: Point[];
  multiple: boolean;
}

export interface ExactDirection {
  x: Rational;
  y: Rational;
}

export interface SolveResult {
  objective: LinearExpression | null;
  constraints: ParsedConstraint[];
  variables: [string, string];
  errors: string[];
  vertices: Point[];
  feasiblePolygon: Array<{ x: number; y: number }>;
  optimum: Optimum | null;
  bounds: AxisBounds;
  isReady: boolean;
  isFeasible: boolean;
  hasRecessionDirection: boolean;
  objectiveUnbounded: boolean;
  recessionDirections?: ExactDirection[];
  integerPoints?: Point[];
  integerOptimum?: Optimum | null;
  integerCapped?: boolean;
}

const EPSILON = 1e-8;
const GREEK_LETTERS = "αβγδεζηθικλμνξοπρστυφχψω";
const GREEK_LATEX: Record<string, string> = {
  α: "\\alpha",
  β: "\\beta",
  γ: "\\gamma",
  δ: "\\delta",
  ε: "\\epsilon",
  ζ: "\\zeta",
  η: "\\eta",
  θ: "\\theta",
  ι: "\\iota",
  κ: "\\kappa",
  λ: "\\lambda",
  μ: "\\mu",
  ν: "\\nu",
  ξ: "\\xi",
  ο: "o",
  π: "\\pi",
  ρ: "\\rho",
  σ: "\\sigma",
  τ: "\\tau",
  υ: "\\upsilon",
  φ: "\\phi",
  χ: "\\chi",
  ψ: "\\psi",
  ω: "\\omega",
};

const ZERO: Rational = { numerator: 0n, denominator: 1n };
const ONE: Rational = { numerator: 1n, denominator: 1n };

function errorCopy(locale: Locale) {
  if (locale === "en") {
    return {
      comparator: "Use ≤, ≥, <, > or = to separate the two sides.",
      unsupported: "Only linear expressions with lowercase Latin/Greek letters, numbers, fractions, decimals, parentheses, +, −, × and ÷ are supported.",
      noVariable: "A constraint must contain at least one decision variable.",
      objective: "Objective-function format not recognised; for example, P = 3x + 2y.",
      constraint: (index: number, message: string) => `Constraint ${index}: ${message}`,
      noConstraints: "Enter at least one constraint.",
      tooManyVariables: "This graphing tool currently supports two decision variables.",
      tooFewVariables: "Use two decision variables in the objective function and constraints.",
    };
  }
  return {
    comparator: "請以 ≤、≥、<、> 或 = 連接左右兩邊",
    unsupported: "只支援線性算式（英文字母／小寫希臘字母、分數、小數、括號與 +、−、×、÷）",
    noVariable: "限制條件必須包含至少一個決策變數",
    objective: "目標函數格式未能識別，例如 P = 3x + 2y",
    constraint: (index: number, message: string) => `限制 ${index}：${message}`,
    noConstraints: "請至少輸入一項限制條件",
    tooManyVariables: "此圖像工具目前支援兩個決策變數",
    tooFewVariables: "請在目標函數及限制中使用兩個決策變數",
  };
}

function absBigInt(value: bigint) {
  return value < 0n ? -value : value;
}

function gcd(first: bigint, second: bigint): bigint {
  let a = absBigInt(first);
  let b = absBigInt(second);
  while (b !== 0n) {
    const next = a % b;
    a = b;
    b = next;
  }
  return a || 1n;
}

export function rational(numerator: bigint, denominator = 1n): Rational {
  if (denominator === 0n) throw new Error("Zero denominator");
  const sign = denominator < 0n ? -1n : 1n;
  const divisor = gcd(numerator, denominator);
  return {
    numerator: (numerator / divisor) * sign,
    denominator: absBigInt(denominator / divisor),
  };
}

export function addRational(first: Rational, second: Rational) {
  return rational(
    first.numerator * second.denominator + second.numerator * first.denominator,
    first.denominator * second.denominator,
  );
}

export function subtractRational(first: Rational, second: Rational) {
  return rational(
    first.numerator * second.denominator - second.numerator * first.denominator,
    first.denominator * second.denominator,
  );
}

export function multiplyRational(first: Rational, second: Rational) {
  return rational(first.numerator * second.numerator, first.denominator * second.denominator);
}

export function divideRational(first: Rational, second: Rational) {
  return rational(first.numerator * second.denominator, first.denominator * second.numerator);
}

export function negateRational(value: Rational) {
  return rational(-value.numerator, value.denominator);
}

export function compareRational(first: Rational, second: Rational) {
  const difference = first.numerator * second.denominator - second.numerator * first.denominator;
  return difference === 0n ? 0 : difference > 0n ? 1 : -1;
}

export function equalRational(first: Rational | undefined, second: Rational | undefined) {
  return Boolean(first && second && first.numerator === second.numerator && first.denominator === second.denominator);
}

export function rationalToNumber(value: Rational) {
  if (value.numerator === 0n) return 0;
  const numerator = Number(value.numerator);
  const denominator = Number(value.denominator);
  if (Number.isFinite(numerator) && Number.isFinite(denominator)) return numerator / denominator;

  const top = absBigInt(value.numerator).toString();
  const bottom = value.denominator.toString();
  const mantissa = (digits: string) => Number(`${digits[0]}.${digits.slice(1, 17) || "0"}`);
  const ratio = mantissa(top) / mantissa(bottom);
  const sign = value.numerator < 0n ? -1 : 1;
  return sign * Number(`${ratio}e${top.length - bottom.length}`);
}

function stripThousandsCommas(text: string): string {
  // Strip English thousand-separator commas like 1,200 or 12,345,678 without corrupting them into decimals
  return text.replace(/(?<=\d),(?=\d{3}(?!\d))/g, "");
}

function parseDecimal(text: string): Rational | null {
  const clean = stripThousandsCommas(text.trim());
  const match = clean.match(/^([+-]?)(?:(\d+)(?:\.(\d*))?|\.(\d+))(?:[eE]([+-]?\d+))?$/);
  if (!match) return null;
  const [, sign, intA, fracA, fracB, expStr] = match;
  const integerPart = intA ?? "";
  const decimalPart = fracA ?? fracB ?? "";
  if (!integerPart && !decimalPart) return null;
  const digits = `${integerPart || "0"}${decimalPart}`.replace(/^0+(?=\d)/, "") || "0";
  const exp = expStr ? parseInt(expStr, 10) : 0;
  if (!Number.isFinite(exp) || Math.abs(exp) > 300) return null;
  const netExp = exp - decimalPart.length;
  const signedDigits = (sign === "-" ? -1n : 1n) * BigInt(digits);
  if (netExp >= 0) {
    return rational(signedDigits * 10n ** BigInt(netExp), 1n);
  }
  return rational(signedDigits, 10n ** BigInt(-netExp));
}

export function parseRational(text: string): Rational | null {
  const clean = stripThousandsCommas(text.trim());
  const pieces = clean.split("/");
  if (pieces.length > 2) return null;
  const numerator = parseDecimal(pieces[0]);
  if (!numerator) return null;
  if (pieces.length === 1) return numerator;
  const denominator = parseDecimal(pieces[1]);
  if (!denominator || denominator.numerator === 0n) return null;
  return divideRational(numerator, denominator);
}

export function formatRational(value: Rational) {
  if (value.denominator === 1n) return value.numerator.toString();
  return `${value.numerator.toString()}/${value.denominator.toString()}`;
}

export function latexRational(value: Rational) {
  if (value.denominator === 1n) return value.numerator.toString();
  const numerator = absBigInt(value.numerator).toString();
  const fraction = `\\frac{${numerator}}{${value.denominator.toString()}}`;
  return value.numerator < 0n ? `-${fraction}` : fraction;
}

export function formatExactNumber(value: number) {
  if (Math.abs(value) < EPSILON) return "0";
  const rounded = Number(value.toFixed(9));
  const parsed = parseRational(String(rounded));
  return parsed ? formatRational(parsed) : String(rounded);
}

export function variableLatex(variable: string) {
  return GREEK_LATEX[variable] ?? variable;
}

export function pointText(point: Point) {
  return `(${formatRational(point.exactX)}, ${formatRational(point.exactY)})`;
}

export function pointLatex(point: Point) {
  return `\\left(${latexRational(point.exactX)},\\,${latexRational(point.exactY)}\\right)`;
}

const variablePattern = `[a-z${GREEK_LETTERS}]`;
const SYMBOL_RE = new RegExp(`^${variablePattern}$`, "u");

function normalise(input: string) {
  // Remove thousand-separator commas cleanly (1,200 -> 1200) instead of turning commas into decimal points!
  let value = stripThousandsCommas(input)
    .replace(/−/g, "-")
    .replace(/×/g, "*")
    .replace(/÷/g, "/")
    .toLowerCase();
  // Replace LaTeX Greek commands before removing whitespace so \alpha x stays distinct
  const greekCommands = Object.entries(GREEK_LATEX)
    .filter(([, latex]) => latex.startsWith("\\"))
    .sort((a, b) => b[1].length - a[1].length);
  for (const [symbol, latex] of greekCommands) {
    value = value.replaceAll(latex, ` ${symbol} `);
  }
  return value;
}

function uniqueVariables(variables: string[]) {
  return variables.filter((variable, index) => variables.indexOf(variable) === index);
}

function coefficientOf(coefficients: Record<string, Rational>, variable: string) {
  return coefficients[variable] ?? ZERO;
}

function withoutZeroCoefficients(coefficients: Record<string, Rational>) {
  return Object.fromEntries(
    Object.entries(coefficients).filter(([, coefficient]) => coefficient.numerator !== 0n),
  ) as Record<string, Rational>;
}

// ─── Full Recursive-Descent Linear Expression Parser ─────────────────────────
// Supports parentheses: 2(x+y), division: x/2, (x+2y)/3, multiplication: x*3, 3*x,
// scientific notation: 1e-3x + 2.5e2, fractions: 1/2x, thousand commas: 1,200.

type LinTok =
  | { kind: "num"; text: string }
  | { kind: "var"; text: string }
  | { kind: "op"; text: string }
  | { kind: "eof"; text: "" };

function tokenizeLinear(raw: string): LinTok[] | null {
  const s = normalise(raw);
  const tokens: LinTok[] = [];
  let i = 0;
  while (i < s.length) {
    const ch = s[i];
    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }
    // Numbers including scientific notation (only treat 'e' as exponent when followed by optional +/- and digit!)
    const numMatch = s.slice(i).match(/^(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?/);
    if (numMatch) {
      tokens.push({ kind: "num", text: numMatch[0] });
      i += numMatch[0].length;
      continue;
    }
    if (SYMBOL_RE.test(ch)) {
      tokens.push({ kind: "var", text: ch });
      i += 1;
      continue;
    }
    if ("+-*/()".includes(ch)) {
      tokens.push({ kind: "op", text: ch });
      i += 1;
      continue;
    }
    return null;
  }
  tokens.push({ kind: "eof", text: "" });
  return tokens;
}

interface LinForm {
  coefficients: Record<string, Rational>;
  constant: Rational;
  variables: string[];
}

function isConstantForm(f: LinForm): boolean {
  return Object.values(f.coefficients).every(c => c.numerator === 0n);
}

function addForm(a: LinForm, b: LinForm): LinForm {
  const vars = uniqueVariables([...a.variables, ...b.variables]);
  const coeffs: Record<string, Rational> = {};
  for (const v of vars) {
    coeffs[v] = addRational(coefficientOf(a.coefficients, v), coefficientOf(b.coefficients, v));
  }
  return { coefficients: coeffs, constant: addRational(a.constant, b.constant), variables: vars };
}

function subForm(a: LinForm, b: LinForm): LinForm {
  const vars = uniqueVariables([...a.variables, ...b.variables]);
  const coeffs: Record<string, Rational> = {};
  for (const v of vars) {
    coeffs[v] = subtractRational(coefficientOf(a.coefficients, v), coefficientOf(b.coefficients, v));
  }
  return { coefficients: coeffs, constant: subtractRational(a.constant, b.constant), variables: vars };
}

function scaleForm(f: LinForm, k: Rational): LinForm {
  const coeffs: Record<string, Rational> = {};
  for (const [v, c] of Object.entries(f.coefficients)) {
    coeffs[v] = multiplyRational(c, k);
  }
  return { coefficients: coeffs, constant: multiplyRational(f.constant, k), variables: [...f.variables] };
}

function mulForm(a: LinForm, b: LinForm): LinForm {
  const aConst = isConstantForm(a);
  const bConst = isConstantForm(b);
  if (aConst) return scaleForm(b, a.constant);
  if (bConst) return scaleForm(a, b.constant);
  throw new Error("Nonlinear product");
}

function divForm(a: LinForm, b: LinForm): LinForm {
  if (!isConstantForm(b) || b.constant.numerator === 0n) {
    throw new Error("Invalid divisor");
  }
  return scaleForm(a, divideRational(ONE, b.constant));
}

class LinearParser {
  private pos = 0;
  private depth = 0;

  constructor(private readonly tokens: LinTok[]) {}

  private peek(): LinTok {
    return this.tokens[this.pos];
  }
  private consume(): LinTok {
    return this.tokens[this.pos++];
  }

  parse(): LinForm {
    const expr = this.parseAddSub();
    if (this.peek().kind !== "eof") throw new Error("Unexpected token");
    return expr;
  }

  private parseAddSub(): LinForm {
    let left = this.parseMulDiv();
    while (this.peek().kind === "op" && (this.peek().text === "+" || this.peek().text === "-")) {
      const op = this.consume().text;
      const right = this.parseMulDiv();
      left = op === "+" ? addForm(left, right) : subForm(left, right);
    }
    return left;
  }

  private parseMulDiv(): LinForm {
    let left = this.parseUnary();
    while (true) {
      const next = this.peek();
      if (next.kind === "op" && (next.text === "*" || next.text === "/")) {
        const op = this.consume().text;
        const right = this.parseUnary();
        left = op === "*" ? mulForm(left, right) : divForm(left, right);
      } else if (next.kind === "var" || (next.kind === "op" && next.text === "(")) {
        // Implicit multiplication: 2x, 2(x+y), (1/2)x, (1/2)(x+y)
        const right = this.parsePrimary();
        left = mulForm(left, right);
      } else {
        break;
      }
    }
    return left;
  }

  private parseUnary(): LinForm {
    const next = this.peek();
    if (next.kind === "op" && next.text === "+") {
      this.consume();
      return this.parseUnary();
    }
    if (next.kind === "op" && next.text === "-") {
      this.consume();
      return scaleForm(this.parseUnary(), rational(-1n));
    }
    return this.parsePrimary();
  }

  private parsePrimary(): LinForm {
    const tok = this.peek();
    if (tok.kind === "num") {
      this.consume();
      const val = parseDecimal(tok.text);
      if (!val) throw new Error("Bad number");
      return { coefficients: {}, constant: val, variables: [] };
    }
    if (tok.kind === "var") {
      this.consume();
      return { coefficients: { [tok.text]: ONE }, constant: ZERO, variables: [tok.text] };
    }
    if (tok.kind === "op" && tok.text === "(") {
      this.depth += 1;
      if (this.depth > 32) throw new Error("Too deeply nested");
      this.consume();
      const inner = this.parseAddSub();
      const close = this.peek();
      if (close.kind !== "op" || close.text !== ")") throw new Error("Unclosed parenthesis");
      this.consume();
      this.depth -= 1;
      return inner;
    }
    throw new Error("Unexpected token");
  }
}

export function parseLinearSide(input: string): LinearExpression | null {
  if (!input.trim()) return null;
  const tokens = tokenizeLinear(input);
  if (!tokens || tokens.length <= 1) return null;
  try {
    const form = new LinearParser(tokens).parse();
    return {
      coefficients: withoutZeroCoefficients(form.coefficients),
      constant: form.constant,
      variables: uniqueVariables(form.variables),
    };
  } catch {
    return null;
  }
}

function buildSingleConstraint(
  raw: string,
  leftStr: string,
  sign: string,
  rightStr: string,
  locale: Locale,
): ParsedConstraint | { error: string } {
  const messages = errorCopy(locale);
  const leftExpression = parseLinearSide(leftStr);
  const rightExpression = parseLinearSide(rightStr);
  if (!leftExpression || !rightExpression) {
    return { error: messages.unsupported };
  }

  const variables = uniqueVariables([...leftExpression.variables, ...rightExpression.variables]);
  const coefficients = Object.fromEntries(
    variables.map(variable => [
      variable,
      subtractRational(coefficientOf(leftExpression.coefficients, variable), coefficientOf(rightExpression.coefficients, variable)),
    ]),
  ) as Record<string, Rational>;
  const cleanedCoefficients = withoutZeroCoefficients(coefficients);
  if (!Object.keys(cleanedCoefficients).length) {
    return { error: messages.noVariable };
  }

  let comparator: Comparator;
  let strict = false;
  if (sign === ">=" || sign === "≥") comparator = ">=";
  else if (sign === "<=" || sign === "≤") comparator = "<=";
  else if (sign === ">") {
    comparator = ">";
    strict = true;
  } else if (sign === "<") {
    comparator = "<";
    strict = true;
  } else {
    comparator = "=";
  }

  return {
    raw,
    coefficients: cleanedCoefficients,
    rhs: subtractRational(rightExpression.constant, leftExpression.constant),
    comparator,
    strict,
    variables,
  };
}

/**
 * Parse a constraint string, supporting:
 * - <=, >=, ≤, ≥, strict <, >, equality =
 * - Chained inequalities like "0 <= x <= 10" or "1 < x + y <= 8"
 */
export function parseConstraints(input: string, locale: Locale = "zh-HK"): ParsedConstraint[] | { error: string } {
  const messages = errorCopy(locale);
  const raw = input.trim();
  if (!raw) return { error: messages.comparator };

  const compRe = /(<=|>=|≤|≥|<|>|=)/g;
  const matches: Array<{ sign: string; index: number; end: number }> = [];
  let m: RegExpExecArray | null;
  while ((m = compRe.exec(raw)) !== null) {
    matches.push({ sign: m[0], index: m.index, end: m.index + m[0].length });
  }
  if (matches.length === 0) return { error: messages.comparator };
  if (matches.length > 2) return { error: messages.unsupported };

  if (matches.length === 1) {
    const [{ sign, index, end }] = matches;
    const single = buildSingleConstraint(raw, raw.slice(0, index), sign, raw.slice(end), locale);
    return "error" in single ? single : [single];
  }

  // Chained inequality: A op1 B op2 C -> [A op1 B, B op2 C]
  const [m1, m2] = matches;
  const part1 = raw.slice(0, m1.index).trim();
  const part2 = raw.slice(m1.end, m2.index).trim();
  const part3 = raw.slice(m2.end).trim();
  const c1 = buildSingleConstraint(`${part1} ${m1.sign} ${part2}`, part1, m1.sign, part2, locale);
  if ("error" in c1) return c1;
  const c2 = buildSingleConstraint(`${part2} ${m2.sign} ${part3}`, part2, m2.sign, part3, locale);
  if ("error" in c2) return c2;
  return [c1, c2];
}

export function parseConstraint(input: string, locale: Locale = "zh-HK"): ParsedConstraint | { error: string } {
  const parsed = parseConstraints(input, locale);
  if ("error" in parsed) return parsed;
  return parsed[0];
}

export function parseObjective(input: string) {
  const withoutName = input.includes("=") ? input.slice(input.indexOf("=") + 1) : input;
  return parseLinearSide(withoutName);
}

export function objectiveLabel(input: string) {
  const match = normalise(input).replace(/\s+/g, "").match(new RegExp(`^(${variablePattern})=`, "u"));
  return match ? match[1].toUpperCase() : "P";
}

/**
 * Returns canonical a*x + b*y <= rhs representation(s) for a constraint.
 * Equality "=" produces TWO half-planes (a*x+b*y <= rhs and -a*x-b*y <= -rhs).
 */
function canonicalHalfPlanes(constraint: ParsedConstraint): Array<{ coefficients: Record<string, Rational>; rhs: Rational; strict: boolean }> {
  const negated = () => ({
    coefficients: Object.fromEntries(
      Object.entries(constraint.coefficients).map(([variable, coefficient]) => [variable, negateRational(coefficient)]),
    ) as Record<string, Rational>,
    rhs: negateRational(constraint.rhs),
    strict: Boolean(constraint.strict),
  });
  const direct = () => ({
    coefficients: constraint.coefficients,
    rhs: constraint.rhs,
    strict: Boolean(constraint.strict),
  });
  if (constraint.comparator === "=" ) {
    return [direct(), negated()];
  }
  if (constraint.comparator === "<=" || constraint.comparator === "<") {
    return [direct()];
  }
  return [negated()];
}

function canonical(constraint: ParsedConstraint) {
  return canonicalHalfPlanes(constraint)[0];
}

/**
 * Check mathematical equivalence of two linear inequality constraints (up to positive scaling).
 * E.g. 2x + 2y <= 16, y <= 8 - x, and -x - y >= -8 are all equivalent to x + y <= 8!
 */
export function constraintsEquivalent(a: ParsedConstraint, b: ParsedConstraint, vars: [string, string] = ["x", "y"]): boolean {
  if ((a.comparator === "=") !== (b.comparator === "=")) return false;
  if (Boolean(a.strict) !== Boolean(b.strict)) return false;
  const ca = canonical(a);
  const cb = canonical(b);
  const ax = coefficientOf(ca.coefficients, vars[0]);
  const ay = coefficientOf(ca.coefficients, vars[1]);
  const ar = ca.rhs;
  const bx = coefficientOf(cb.coefficients, vars[0]);
  const by = coefficientOf(cb.coefficients, vars[1]);
  const br = cb.rhs;

  // Find a positive rational scale k such that b = k * a
  let scale: Rational | null = null;
  if (ax.numerator !== 0n) {
    if (bx.numerator === 0n) return false;
    scale = divideRational(bx, ax);
  } else if (bx.numerator !== 0n) {
    return false;
  } else if (ay.numerator !== 0n) {
    if (by.numerator === 0n) return false;
    scale = divideRational(by, ay);
  } else {
    return false;
  }

  if (a.comparator !== "=" && scale.numerator <= 0n) return false;
  if (scale.numerator === 0n) return false;
  return (
    equalRational(multiplyRational(ax, scale), bx) &&
    equalRational(multiplyRational(ay, scale), by) &&
    equalRational(multiplyRational(ar, scale), br)
  );
}

export function constraintNumbers(constraint: ParsedConstraint, variables: [string, string]) {
  const item = canonical(constraint);
  return {
    a: rationalToNumber(coefficientOf(item.coefficients, variables[0])),
    b: rationalToNumber(coefficientOf(item.coefficients, variables[1])),
    rhs: rationalToNumber(item.rhs),
  };
}

function makePoint(exactX: Rational, exactY: Rational): Point {
  return { x: rationalToNumber(exactX), y: rationalToNumber(exactY), exactX, exactY };
}

function satisfiesHalfPlane(
  point: Point,
  plane: { coefficients: Record<string, Rational>; rhs: Rational; strict: boolean },
  variables: [string, string],
  enforceStrict = false,
) {
  const left = addRational(
    multiplyRational(coefficientOf(plane.coefficients, variables[0]), point.exactX),
    multiplyRational(coefficientOf(plane.coefficients, variables[1]), point.exactY),
  );
  const cmp = compareRational(left, plane.rhs);
  return enforceStrict && plane.strict ? cmp < 0 : cmp <= 0;
}

function satisfies(point: Point, constraint: ParsedConstraint, variables: [string, string], enforceStrict = false) {
  return canonicalHalfPlanes(constraint).every(plane => satisfiesHalfPlane(point, plane, variables, enforceStrict));
}

function intersect(first: ParsedConstraint, second: ParsedConstraint, variables: [string, string]): Point | null {
  const a = canonical(first);
  const b = canonical(second);
  const a1 = coefficientOf(a.coefficients, variables[0]);
  const b1 = coefficientOf(a.coefficients, variables[1]);
  const a2 = coefficientOf(b.coefficients, variables[0]);
  const b2 = coefficientOf(b.coefficients, variables[1]);
  const determinant = subtractRational(multiplyRational(a1, b2), multiplyRational(a2, b1));
  if (determinant.numerator === 0n) return null;

  const x = divideRational(
    subtractRational(multiplyRational(a.rhs, b2), multiplyRational(b.rhs, b1)),
    determinant,
  );
  const y = divideRational(
    subtractRational(multiplyRational(a1, b.rhs), multiplyRational(a2, a.rhs)),
    determinant,
  );
  return makePoint(x, y);
}

function uniquePoints(points: Point[]) {
  return points.filter(
    (point, index) =>
      points.findIndex(candidate => equalRational(candidate.exactX, point.exactX) && equalRational(candidate.exactY, point.exactY)) === index,
  );
}

function orderPolygon<T extends { x: number; y: number }>(points: T[]) {
  if (points.length < 3) return points;
  const center = points.reduce(
    (total, point) => ({ x: total.x + point.x / points.length, y: total.y + point.y / points.length }),
    { x: 0, y: 0 },
  );
  return [...points].sort(
    (first, second) =>
      Math.atan2(first.y - center.y, first.x - center.x) -
      Math.atan2(second.y - center.y, second.x - center.x),
  );
}

function clipPolygonByPlane(
  polygon: Array<{ x: number; y: number }>,
  item: { a: number; b: number; rhs: number },
) {
  const next: Array<{ x: number; y: number }> = [];
  const scale = Math.max(1, Math.hypot(item.a, item.b), Math.abs(item.rhs));
  const tol = EPSILON * scale;
  const value = (point: { x: number; y: number }) => item.a * point.x + item.b * point.y - item.rhs;

  for (let index = 0; index < polygon.length; index += 1) {
    const current = polygon[index];
    const previous = polygon[(index + polygon.length - 1) % polygon.length];
    const currentValue = value(current);
    const previousValue = value(previous);
    const currentInside = currentValue <= tol;
    const previousInside = previousValue <= tol;
    if (currentInside !== previousInside) {
      const denom = previousValue - currentValue;
      if (Math.abs(denom) > 1e-18) {
        const ratio = previousValue / denom;
        next.push({
          x: previous.x + ratio * (current.x - previous.x),
          y: previous.y + ratio * (current.y - previous.y),
        });
      }
    }
    if (currentInside) next.push(current);
  }

  return next.filter(
    (point, index) =>
      next.findIndex(candidate => Math.abs(candidate.x - point.x) < 1e-7 * Math.max(1, Math.abs(point.x)) && Math.abs(candidate.y - point.y) < 1e-7 * Math.max(1, Math.abs(point.y))) === index,
  );
}

function clipPolygon(
  polygon: Array<{ x: number; y: number }>,
  constraint: ParsedConstraint,
  variables: [string, string],
) {
  let result = polygon;
  for (const plane of canonicalHalfPlanes(constraint)) {
    const item = {
      a: rationalToNumber(coefficientOf(plane.coefficients, variables[0])),
      b: rationalToNumber(coefficientOf(plane.coefficients, variables[1])),
      rhs: rationalToNumber(plane.rhs),
    };
    result = clipPolygonByPlane(result, item);
  }
  return result;
}

function hasExplicitNonNegative(constraints: ParsedConstraint[], variable: string, variables: [string, string]) {
  return constraints.some(constraint => {
    if (constraint.comparator === "=") return false;
    const item = canonical(constraint);
    const own = coefficientOf(item.coefficients, variable);
    const otherVariable = variables[0] === variable ? variables[1] : variables[0];
    return own.numerator < 0n && coefficientOf(item.coefficients, otherVariable).numerator === 0n && item.rhs.numerator === 0n;
  });
}

function estimateBounds(
  constraints: ParsedConstraint[],
  variables: [string, string],
  feasibleVertices: Point[],
  recessionDirections: ExactDirection[],
): AxisBounds {
  const xValues: number[] = [];
  const yValues: number[] = [];

  // Primary anchor: feasible vertices (NEVER far-away infeasible intersections!)
  if (feasibleVertices.length > 0) {
    feasibleVertices.forEach(p => {
      if (Number.isFinite(p.x) && Number.isFinite(p.y)) {
        xValues.push(p.x);
        yValues.push(p.y);
      }
    });
    // For unbounded regions, extend smoothly along unit recession rays
    if (recessionDirections.length > 0) {
      const baseSpan = Math.max(
        4,
        (Math.max(...xValues) - Math.min(...xValues)),
        (Math.max(...yValues) - Math.min(...yValues)),
      );
      const rayLen = baseSpan * 0.8;
      recessionDirections.forEach(dir => {
        const dx = rationalToNumber(dir.x);
        const dy = rationalToNumber(dir.y);
        const len = Math.hypot(dx, dy);
        if (len > EPSILON) {
          feasibleVertices.forEach(v => {
            xValues.push(v.x + (dx / len) * rayLen);
            yValues.push(v.y + (dy / len) * rayLen);
          });
        }
      });
    }
  } else {
    // Fallback when infeasible or 0 vertices: use finite intercepts & origin
    xValues.push(0);
    yValues.push(0);
    constraints.forEach(constraint => {
      const item = constraintNumbers(constraint, variables);
      if (Math.abs(item.a) > EPSILON) xValues.push(item.rhs / item.a);
      if (Math.abs(item.b) > EPSILON) yValues.push(item.rhs / item.b);
    });
  }

  const finiteX = xValues.filter(Number.isFinite);
  const finiteY = yValues.filter(Number.isFinite);
  const rawMinX = finiteX.length ? Math.min(...finiteX) : 0;
  const rawMaxX = finiteX.length ? Math.max(...finiteX) : 10;
  const rawMinY = finiteY.length ? Math.min(...finiteY) : 0;
  const rawMaxY = finiteY.length ? Math.max(...finiteY) : 10;
  const rawSpan = Math.max(rawMaxX - rawMinX, rawMaxY - rawMinY, 4);
  const span = rawSpan * 1.35;
  const centerX = (rawMinX + rawMaxX) / 2;
  const centerY = (rawMinY + rawMaxY) / 2;
  let minX = centerX - span / 2;
  let maxX = centerX + span / 2;
  let minY = centerY - span / 2;
  let maxY = centerY + span / 2;

  // Snap to 0 only when non-negative and feasible region is close to origin (avoid ruining zoom for [100,120])
  if (hasExplicitNonNegative(constraints, variables[0], variables) && rawMinX >= 0 && rawMinX <= rawSpan * 0.6) {
    minX = 0;
    maxX = Math.max(maxX, span);
  }
  if (hasExplicitNonNegative(constraints, variables[1], variables) && rawMinY >= 0 && rawMinY <= rawSpan * 0.6) {
    minY = 0;
    maxY = Math.max(maxY, span);
  }

  return { minX, maxX, minY, maxY, span: Math.max(maxX - minX, maxY - minY) };
}

function directionValue(coefficients: Record<string, Rational>, direction: ExactDirection, variables: [string, string]) {
  return addRational(
    multiplyRational(coefficientOf(coefficients, variables[0]), direction.x),
    multiplyRational(coefficientOf(coefficients, variables[1]), direction.y),
  );
}

export function findRecessionDirections(constraints: ParsedConstraint[], variables: [string, string]): ExactDirection[] {
  const candidates: ExactDirection[] = [
    { x: ONE, y: ZERO },
    { x: negateRational(ONE), y: ZERO },
    { x: ZERO, y: ONE },
    { x: ZERO, y: negateRational(ONE) },
  ];
  constraints.forEach(constraint => {
    const item = canonical(constraint);
    const a = coefficientOf(item.coefficients, variables[0]);
    const b = coefficientOf(item.coefficients, variables[1]);
    candidates.push(
      { x: negateRational(b), y: a },
      { x: b, y: negateRational(a) },
    );
  });

  const valid = candidates.filter(direction =>
    (direction.x.numerator !== 0n || direction.y.numerator !== 0n) &&
    constraints.every(constraint =>
      canonicalHalfPlanes(constraint).every(plane =>
        compareRational(directionValue(plane.coefficients, direction, variables), ZERO) <= 0,
      ),
    ),
  );

  // Deduplicate parallel directions pointing the same way
  const unique: ExactDirection[] = [];
  for (const dir of valid) {
    const dup = unique.some(existing => {
      const cross = subtractRational(multiplyRational(existing.x, dir.y), multiplyRational(existing.y, dir.x));
      const dot = addRational(multiplyRational(existing.x, dir.x), multiplyRational(existing.y, dir.y));
      return cross.numerator === 0n && dot.numerator > 0n;
    });
    if (!dup) unique.push(dir);
  }
  return unique;
}

export function evaluateExpression(expression: LinearExpression, point: Point, variables: [string, string]) {
  return addRational(
    addRational(
      expression.constant,
      multiplyRational(coefficientOf(expression.coefficients, variables[0]), point.exactX),
    ),
    multiplyRational(coefficientOf(expression.coefficients, variables[1]), point.exactY),
  );
}

function computeIntegerLattice(
  constraints: ParsedConstraint[],
  objective: LinearExpression,
  optimisation: Optimisation,
  variables: [string, string],
  vertices: Point[],
  bounds: AxisBounds,
  continuousOptimum: Optimum | null,
  objectiveUnbounded: boolean,
): { integerPoints: Point[]; integerOptimum: Optimum | null; integerCapped: boolean } {
  const minX = Math.ceil(vertices.length && !objectiveUnbounded ? Math.min(...vertices.map(v => v.x), bounds.minX) : bounds.minX);
  const maxX = Math.floor(vertices.length && !objectiveUnbounded ? Math.max(...vertices.map(v => v.x), bounds.maxX) : bounds.maxX);
  const minY = Math.ceil(vertices.length && !objectiveUnbounded ? Math.min(...vertices.map(v => v.y), bounds.minY) : bounds.minY);
  const maxY = Math.floor(vertices.length && !objectiveUnbounded ? Math.max(...vertices.map(v => v.y), bounds.maxY) : bounds.maxY);

  // Use tighter vertex box when bounded
  const boxMinX = vertices.length > 0 && !objectiveUnbounded ? Math.ceil(Math.min(...vertices.map(v => v.x))) : minX;
  const boxMaxX = vertices.length > 0 && !objectiveUnbounded ? Math.floor(Math.max(...vertices.map(v => v.x))) : maxX;
  const boxMinY = vertices.length > 0 && !objectiveUnbounded ? Math.ceil(Math.min(...vertices.map(v => v.y))) : minY;
  const boxMaxY = vertices.length > 0 && !objectiveUnbounded ? Math.floor(Math.max(...vertices.map(v => v.y))) : maxY;

  const width = Math.max(0, boxMaxX - boxMinX + 1);
  const height = Math.max(0, boxMaxY - boxMinY + 1);
  const totalGrid = width * height;
  const MAX_SCAN = 12000;
  let integerCapped = false;
  const lattice: Point[] = [];
  const seen = new Set<string>();

  const testIntPoint = (ix: number, iy: number) => {
    const key = `${ix},${iy}`;
    if (seen.has(key)) return;
    seen.add(key);
    const pt = makePoint(rational(BigInt(ix)), rational(BigInt(iy)));
    if (constraints.every(c => satisfies(pt, c, variables, true))) {
      lattice.push(pt);
    }
  };

  if (totalGrid <= MAX_SCAN && width > 0 && height > 0) {
    for (let ix = boxMinX; ix <= boxMaxX; ix += 1) {
      for (let iy = boxMinY; iy <= boxMaxY; iy += 1) {
        testIntPoint(ix, iy);
      }
    }
  } else {
    integerCapped = true;
    // Scan neighborhoods around continuous optimum and all vertices so true integer optimum is always found!
    const anchors = [
      ...(continuousOptimum ? continuousOptimum.optimalPoints : []),
      ...vertices,
    ];
    for (const anchor of anchors) {
      const cx = Math.round(anchor.x);
      const cy = Math.round(anchor.y);
      for (let dx = -25; dx <= 25; dx += 1) {
        for (let dy = -25; dy <= 25; dy += 1) {
          testIntPoint(cx + dx, cy + dy);
        }
      }
    }
  }

  let integerOptimum: Optimum | null = null;
  if (!objectiveUnbounded && lattice.length > 0) {
    const evaluated = lattice.map(point => ({
      point,
      value: evaluateExpression(objective, point, variables),
    }));
    const best = evaluated.reduce((cur, next) =>
      (optimisation === "max"
        ? compareRational(next.value, cur.value) > 0
        : compareRational(next.value, cur.value) < 0)
        ? next
        : cur,
    );
    const optimalPoints = evaluated
      .filter(item => equalRational(item.value, best.value))
      .map(item => item.point);
    integerOptimum = {
      point: optimalPoints[0],
      value: best.value,
      optimalPoints,
      multiple: optimalPoints.length > 1,
    };
  }

  // Cap plotted dots to 400 while always keeping optimal integer points
  const displayPoints =
    lattice.length <= 400
      ? lattice
      : [
          ...(integerOptimum?.optimalPoints ?? []),
          ...lattice.slice(0, 380),
        ].filter(
          (p, i, arr) =>
            arr.findIndex(q => equalRational(q.exactX, p.exactX) && equalRational(q.exactY, p.exactY)) === i,
        );

  return { integerPoints: displayPoints, integerOptimum, integerCapped };
}

export function solveLinearProgram(
  objectiveInput: string,
  optimisation: Optimisation,
  constraintInputs: string[],
  locale: Locale = "zh-HK",
  options?: { integerMode?: boolean },
): SolveResult {
  const messages = errorCopy(locale);
  const objective = parseObjective(objectiveInput);
  const errors: string[] = [];
  if (!objective) errors.push(messages.objective);

  const constraints: ParsedConstraint[] = [];
  constraintInputs
    .map(input => input.trim())
    .filter(Boolean)
    .forEach((input, index) => {
      const parsed = parseConstraints(input, locale);
      if ("error" in parsed) errors.push(messages.constraint(index + 1, parsed.error));
      else constraints.push(...parsed);
    });
  if (!constraints.length) errors.push(messages.noConstraints);

  const foundVariables = uniqueVariables([
    ...(objective?.variables ?? []),
    ...constraints.flatMap(constraint => constraint.variables),
  ]).sort((first, second) => {
    const alphabet = `abcdefghijklmnopqrstuvwxyz${GREEK_LETTERS}`;
    return alphabet.indexOf(first) - alphabet.indexOf(second);
  });
  if (foundVariables.length !== 2) {
    errors.push(foundVariables.length > 2 ? messages.tooManyVariables : messages.tooFewVariables);
  }
  const variables: [string, string] = [foundVariables[0] ?? "x", foundVariables[1] ?? "y"];

  if (errors.length || !objective) {
    const fallbackBounds = estimateBounds(constraints, variables, [], []);
    return {
      objective,
      constraints,
      variables,
      errors,
      vertices: [],
      feasiblePolygon: [],
      optimum: null,
      bounds: fallbackBounds,
      isReady: false,
      isFeasible: false,
      hasRecessionDirection: false,
      objectiveUnbounded: false,
      recessionDirections: [],
    };
  }

  const boundaryIntersections = uniquePoints(
    constraints.flatMap((constraint, index) =>
      constraints.slice(index + 1).flatMap(next => {
        const point = intersect(constraint, next, variables);
        return point ? [point] : [];
      }),
    ),
  );
  const vertices = orderPolygon(boundaryIntersections.filter(point => constraints.every(item => satisfies(point, item, variables))));

  const interceptCandidates = constraints.flatMap(constraint => {
    const item = canonical(constraint);
    const a = coefficientOf(item.coefficients, variables[0]);
    const b = coefficientOf(item.coefficients, variables[1]);
    const candidates: Point[] = [];
    if (a.numerator !== 0n) candidates.push(makePoint(divideRational(item.rhs, a), ZERO));
    if (b.numerator !== 0n) candidates.push(makePoint(ZERO, divideRational(item.rhs, b)));
    return candidates;
  });
  const feasibleCandidates = uniquePoints([makePoint(ZERO, ZERO), ...boundaryIntersections, ...interceptCandidates]).filter(point =>
    constraints.every(constraint => satisfies(point, constraint, variables)),
  );

  const recessionDirections = findRecessionDirections(constraints, variables);
  const hasRecessionDirection = recessionDirections.length > 0;
  const bounds = estimateBounds(
    constraints,
    variables,
    vertices.length ? vertices : feasibleCandidates,
    recessionDirections,
  );

  let feasiblePolygon: Array<{ x: number; y: number }> = [
    { x: bounds.minX - bounds.span * 2, y: bounds.minY - bounds.span * 2 },
    { x: bounds.maxX + bounds.span * 2, y: bounds.minY - bounds.span * 2 },
    { x: bounds.maxX + bounds.span * 2, y: bounds.maxY + bounds.span * 2 },
    { x: bounds.minX - bounds.span * 2, y: bounds.maxY + bounds.span * 2 },
  ];
  constraints.forEach(constraint => {
    feasiblePolygon = clipPolygon(feasiblePolygon, constraint, variables);
  });
  feasiblePolygon = orderPolygon(feasiblePolygon);
  const isFeasible = feasibleCandidates.length > 0;

  if (!isFeasible) {
    return {
      objective,
      constraints,
      variables,
      errors,
      vertices,
      feasiblePolygon: [],
      optimum: null,
      bounds,
      isReady: true,
      isFeasible: false,
      hasRecessionDirection: false,
      objectiveUnbounded: false,
      recessionDirections: [],
    };
  }

  const objectiveChange = (direction: ExactDirection) => directionValue(objective.coefficients, direction, variables);
  const objectiveUnbounded = recessionDirections.some(direction =>
    optimisation === "max"
      ? compareRational(objectiveChange(direction), ZERO) > 0
      : compareRational(objectiveChange(direction), ZERO) < 0,
  );

  let optimum: Optimum | null = null;
  if (!objectiveUnbounded) {
    const evaluationPoints = vertices.length ? vertices : feasibleCandidates;
    const values = evaluationPoints.map(point => ({ point, value: evaluateExpression(objective, point, variables) }));
    if (values.length) {
      const best = values.reduce((current, next) =>
        (optimisation === "max" ? compareRational(next.value, current.value) > 0 : compareRational(next.value, current.value) < 0)
          ? next
          : current,
      );
      const optimalPoints = values.filter(item => equalRational(item.value, best.value)).map(item => item.point);
      const multiple = optimalPoints.length > 1 || recessionDirections.some(direction => compareRational(objectiveChange(direction), ZERO) === 0);
      optimum = { point: optimalPoints[0], value: best.value, optimalPoints, multiple };
    }
  }

  let integerPoints: Point[] | undefined;
  let integerOptimum: Optimum | null | undefined;
  let integerCapped: boolean | undefined;
  if (options?.integerMode) {
    const intRes = computeIntegerLattice(
      constraints,
      objective,
      optimisation,
      variables,
      vertices.length ? vertices : feasibleCandidates,
      bounds,
      optimum,
      objectiveUnbounded,
    );
    integerPoints = intRes.integerPoints;
    integerOptimum = intRes.integerOptimum;
    integerCapped = intRes.integerCapped;
  }

  return {
    objective,
    constraints,
    variables,
    errors,
    vertices,
    feasiblePolygon,
    optimum,
    bounds,
    isReady: true,
    isFeasible,
    hasRecessionDirection,
    objectiveUnbounded,
    recessionDirections,
    integerPoints,
    integerOptimum,
    integerCapped,
  };
}

export function latexForExpression(expression: LinearExpression | null) {
  if (!expression) return "\\text{—}";
  const terms = [
    ...expression.variables.map(variable => ({ coefficient: coefficientOf(expression.coefficients, variable), variable })),
    { coefficient: expression.constant, variable: undefined },
  ].filter(term => term.coefficient.numerator !== 0n);

  if (!terms.length) return "0";
  return terms
    .map((term, index) => {
      const negative = term.coefficient.numerator < 0n;
      const absolute = negative ? negateRational(term.coefficient) : term.coefficient;
      const coefficient = term.variable && equalRational(absolute, ONE) ? "" : latexRational(absolute);
      const varTex = term.variable ? variableLatex(term.variable) : "";
      const body = `${coefficient}${varTex}`;
      if (index === 0) return negative ? `-${body}` : body;
      return negative ? ` - ${body}` : ` + ${body}`;
    })
    .join("");
}

export function latexForInput(input: string) {
  let latex = input
    .trim()
    .replace(/−/g, "-")
    .replace(/×/g, " \\times ")
    .replace(/÷/g, " \\div ")
    .replace(/<=|≤/g, " \\le ")
    .replace(/>=|≥/g, " \\ge ")
    .replace(/\*/g, " \\cdot ")
    // Unsigned decimal/integer fractions so 3x-1/2y becomes 3x - \frac{1}{2}y and 0.5/2 becomes \frac{0.5}{2}!
    .replace(/(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)/g, "\\frac{$1}{$2}")
    .replace(/\s+/g, " ");
  // Add trailing space after Greek LaTeX commands so αx -> \alpha x, NEVER \alphax!
  Object.entries(GREEK_LATEX).forEach(([symbol, greekLatex]) => {
    if (greekLatex.startsWith("\\")) {
      latex = latex.replaceAll(symbol, `${greekLatex} `);
    }
  });
  return latex.replace(/\s+/g, " ").trim();
}

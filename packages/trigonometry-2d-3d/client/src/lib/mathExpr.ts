/**
 * mathExpr.ts — Safe, dependency-free recursive-descent math expression parser.
 *
 * Supports:
 * - Decimals, fractions (3/2), arithmetic (+, -, *, /, ^), parentheses (...)
 * - Implicit multiplication: 2sqrt(3), 2√3, 3k, 2(k-1), (k+1)2, 2pi, 2π
 * - Constants: pi, π
 * - Functions: sqrt(...), sin(...), cos(...), tan(...), asin(...), acos(...), atan(...), abs(...)
 *   (trig functions operate in degrees to match HKDSE geometry conventions)
 * - Prefix radical: √2, √(3+1), 2√3/3
 * - Optional symbolic parameter `k`
 * - Zero use of eval() or Function()
 */

const DEG = Math.PI / 180;
const RAD = 180 / Math.PI;
const TRIG_EPS = 1e-12;

type Token =
  | { type: "number"; value: number }
  | { type: "ident"; value: string }
  | { type: "op"; value: "+" | "-" | "*" | "/" | "^" }
  | { type: "sqrt" }
  | { type: "lparen" }
  | { type: "rparen" };

const FUNCTIONS = new Set(["sqrt", "sin", "cos", "tan", "asin", "acos", "atan", "abs"]);

function normaliseInput(raw: string): string {
  return raw
    .normalize("NFKC")
    .replace(/[−–—]/g, "-")
    .replace(/[×·]/g, "*")
    .replace(/÷/g, "/")
    .replace(/°/g, "")
    .replace(/π/g, "pi")
    .trim();
}

function tokenize(input: string): Token[] | null {
  const s = normaliseInput(input).replace(/\s+/g, "").toLowerCase();
  if (!s || s.length > 160) return null;

  const rawTokens: Token[] = [];
  let i = 0;

  while (i < s.length) {
    const ch = s[i];

    if (ch === "√") {
      rawTokens.push({ type: "sqrt" });
      i++;
      continue;
    }

    if (ch === "(") {
      rawTokens.push({ type: "lparen" });
      i++;
      continue;
    }

    if (ch === ")") {
      rawTokens.push({ type: "rparen" });
      i++;
      continue;
    }

    if (ch === "+" || ch === "-" || ch === "*" || ch === "/" || ch === "^") {
      rawTokens.push({ type: "op", value: ch });
      i++;
      continue;
    }

    if ((ch >= "0" && ch <= "9") || ch === ".") {
      const start = i;
      let sawDot = false;
      while (i < s.length && ((s[i] >= "0" && s[i] <= "9") || s[i] === ".")) {
        if (s[i] === ".") {
          if (sawDot) return null;
          sawDot = true;
        }
        i++;
      }
      const numStr = s.slice(start, i);
      if (numStr === ".") return null;
      const value = Number(numStr);
      if (!Number.isFinite(value)) return null;
      rawTokens.push({ type: "number", value });
      continue;
    }

    if (ch >= "a" && ch <= "z") {
      const start = i;
      while (i < s.length && s[i] >= "a" && s[i] <= "z") i++;
      const word = s.slice(start, i);
      if (word === "k" || word === "pi" || FUNCTIONS.has(word)) {
        rawTokens.push({ type: "ident", value: word });
      } else if (word.startsWith("k") && (word.slice(1) === "pi" || FUNCTIONS.has(word.slice(1)))) {
        rawTokens.push({ type: "ident", value: "k" });
        rawTokens.push({ type: "ident", value: word.slice(1) });
      } else if (word.startsWith("pi") && (word.slice(2) === "k" || FUNCTIONS.has(word.slice(2)))) {
        rawTokens.push({ type: "ident", value: "pi" });
        rawTokens.push({ type: "ident", value: word.slice(2) });
      } else {
        return null;
      }
      continue;
    }

    return null;
  }

  // Insert implicit multiplication tokens where mathematically unambiguous:
  // e.g. 2sqrt(3) -> 2*sqrt(3), 2√3 -> 2*√3, 3k -> 3*k, (1+2)(3+4), 2pi, pi(2)
  const tokens: Token[] = [];
  for (let idx = 0; idx < rawTokens.length; idx++) {
    const prev = tokens[tokens.length - 1];
    const curr = rawTokens[idx];
    if (prev) {
      const prevEndsValue =
        prev.type === "number" ||
        prev.type === "rparen" ||
        (prev.type === "ident" && !FUNCTIONS.has(prev.value));
      const currStartsValue =
        curr.type === "number" ||
        curr.type === "lparen" ||
        curr.type === "sqrt" ||
        curr.type === "ident";
      if (prevEndsValue && currStartsValue) {
        tokens.push({ type: "op", value: "*" });
      }
    }
    tokens.push(curr);
  }

  return tokens;
}

/** Returns true if the expression references the symbolic parameter `k`. */
export function hasSymbolicK(raw: string): boolean {
  const tokens = tokenize(raw);
  if (!tokens) return /(?:^|[^a-z])k(?:[^a-z]|$)/i.test(normaliseInput(raw));
  return tokens.some((t) => t.type === "ident" && t.value === "k");
}

/** Returns true if the string contains operators, constants, or functions (not a plain number). */
export function isNonTrivialExpression(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  return !/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(trimmed);
}

function snapZero(v: number): number {
  return Math.abs(v) < TRIG_EPS ? 0 : v;
}

/**
 * Safely evaluate a mathematical expression without eval/Function.
 * Returns null for blank, malformed, unresolved-k, or non-finite results.
 */
export function evaluateMathExpression(
  raw: string,
  options?: { k?: number | null }
): number | null {
  const tokens = tokenize(raw);
  if (!tokens || tokens.length === 0) return null;

  const kVal = options?.k ?? null;
  let pos = 0;

  const peek = (): Token | undefined => tokens[pos];
  const consume = (): Token | undefined => tokens[pos++];

  function parseExpression(): number {
    let left = parseTerm();
    while (true) {
      const t = peek();
      if (t?.type === "op" && (t.value === "+" || t.value === "-")) {
        consume();
        const right = parseTerm();
        left = t.value === "+" ? left + right : left - right;
      } else {
        break;
      }
    }
    return left;
  }

  function parseTerm(): number {
    let left = parseUnary();
    while (true) {
      const t = peek();
      if (t?.type === "op" && (t.value === "*" || t.value === "/")) {
        consume();
        const right = parseUnary();
        if (t.value === "/") {
          if (right === 0) throw new Error("Division by zero");
          left = left / right;
        } else {
          left = left * right;
        }
      } else {
        break;
      }
    }
    return left;
  }

  function parseUnary(): number {
    const t = peek();
    if (t?.type === "op" && t.value === "+") {
      consume();
      return parseUnary();
    }
    if (t?.type === "op" && t.value === "-") {
      consume();
      return -parseUnary();
    }
    return parsePower();
  }

  function parsePower(): number {
    const base = parsePrimary();
    const t = peek();
    if (t?.type === "op" && t.value === "^") {
      consume();
      const exp = parseUnary();
      return Math.pow(base, exp);
    }
    return base;
  }

  function applyFunction(name: string, arg: number): number {
    switch (name) {
      case "sqrt":
        if (arg < 0) throw new Error("Negative sqrt");
        return Math.sqrt(arg);
      case "abs":
        return Math.abs(arg);
      case "sin":
        return snapZero(Math.sin(arg * DEG));
      case "cos":
        return snapZero(Math.cos(arg * DEG));
      case "tan": {
        const c = snapZero(Math.cos(arg * DEG));
        if (c === 0) throw new Error("Undefined tan");
        return snapZero(Math.sin(arg * DEG) / c);
      }
      case "asin":
        if (arg < -1 - 1e-12 || arg > 1 + 1e-12) throw new Error("asin domain");
        return Math.asin(Math.max(-1, Math.min(1, arg))) * RAD;
      case "acos":
        if (arg < -1 - 1e-12 || arg > 1 + 1e-12) throw new Error("acos domain");
        return Math.acos(Math.max(-1, Math.min(1, arg))) * RAD;
      case "atan":
        return Math.atan(arg) * RAD;
      default:
        throw new Error(`Unknown function: ${name}`);
    }
  }

  function parsePrimary(): number {
    const t = consume();
    if (!t) throw new Error("Unexpected end");

    if (t.type === "number") return t.value;

    if (t.type === "sqrt") {
      // Allow √2, √pi, √k, √(3+1)
      const next = peek();
      if (!next) throw new Error("Missing sqrt argument");
      const val = parsePrimary();
      if (val < 0) throw new Error("Negative sqrt");
      return Math.sqrt(val);
    }

    if (t.type === "lparen") {
      const val = parseExpression();
      const close = consume();
      if (close?.type !== "rparen") throw new Error("Missing )");
      return val;
    }

    if (t.type === "ident") {
      if (t.value === "pi") return Math.PI;
      if (t.value === "k") {
        if (kVal === null || !Number.isFinite(kVal)) throw new Error("Unresolved k");
        return kVal;
      }
      if (FUNCTIONS.has(t.value)) {
        const open = consume();
        if (open?.type !== "lparen") throw new Error("Function requires (");
        const arg = parseExpression();
        const close = consume();
        if (close?.type !== "rparen") throw new Error("Missing )");
        return applyFunction(t.value, arg);
      }
    }

    throw new Error("Unexpected token");
  }

  try {
    const value = parseExpression();
    if (pos !== tokens.length || !Number.isFinite(value)) return null;
    return Object.is(value, -0) ? 0 : value;
  } catch {
    return null;
  }
}

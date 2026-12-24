// ============================================================
// mathInput.ts — Safe recursive-descent parser for student math inputs
// Supports integers, decimals, scientific notation, fractions (1/3, -7/12),
// surds (sqrt(2), √3/2), pi (π, pi/4), e, parentheses, and unary/binary ops.
// Preserves exact Rational whenever the input is purely rational.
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
  toNumber,
} from "./rational";

export type ParsedMathValue =
  | { ok: true; value: number; rational: Rational | null }
  | { ok: false };

type Tok =
  | { kind: "num"; text: string }
  | { kind: "id"; text: string }
  | { kind: "op"; text: string }
  | { kind: "eof"; text: "" };

function tokenizeMath(src: string): Tok[] | null {
  const s = src
    .trim()
    .replace(/−/g, "-")
    .replace(/×/g, "*")
    .replace(/÷/g, "/")
    .replace(/π/g, "pi")
    .replace(/√/g, "sqrt");
  const tokens: Tok[] = [];
  let i = 0;
  while (i < s.length) {
    const ch = s[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (ch === ",") {
      // Allow thousand separators inside numbers like 1,200
      if (i > 0 && /\d/.test(s[i - 1]) && i + 1 < s.length && /\d/.test(s[i + 1])) {
        i++;
        continue;
      }
      return null;
    }
    const numMatch = s.slice(i).match(/^(?:\d+(?:,\d{3})*(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?/);
    if (numMatch) {
      tokens.push({ kind: "num", text: numMatch[0].replace(/,/g, "") });
      i += numMatch[0].length;
      continue;
    }
    const idMatch = s.slice(i).match(/^[A-Za-z]+/);
    if (idMatch) {
      tokens.push({ kind: "id", text: idMatch[0].toLowerCase() });
      i += idMatch[0].length;
      continue;
    }
    if ("+-*/^()".includes(ch)) {
      tokens.push({ kind: "op", text: ch });
      i++;
      continue;
    }
    return null;
  }
  tokens.push({ kind: "eof", text: "" });
  return tokens;
}

interface EvalVal {
  value: number;
  rational: Rational | null;
}

function powRat(base: Rational, exp: number): Rational | null {
  if (!Number.isInteger(exp) || Math.abs(exp) > 100) return null;
  if (exp === 0) return rat(1n);
  if (exp < 0) {
    if (base.n === 0n) return null;
    return powRat(div(rat(1n), base), -exp);
  }
  let res = rat(1n);
  let b = base;
  let e = exp;
  while (e > 0) {
    if (e % 2 === 1) res = mul(res, b);
    b = mul(b, b);
    e = Math.floor(e / 2);
  }
  return res;
}

class MathParser {
  private pos = 0;
  constructor(private readonly tokens: Tok[]) {}
  private peek(): Tok {
    return this.tokens[this.pos];
  }
  private consume(): Tok {
    return this.tokens[this.pos++];
  }

  parse(): EvalVal {
    const val = this.parseAdd();
    if (this.peek().kind !== "eof") throw new Error("Unexpected trailing token");
    if (!Number.isFinite(val.value)) throw new Error("Non-finite result");
    return val;
  }

  private parseAdd(): EvalVal {
    let left = this.parseMul();
    while (this.peek().kind === "op" && (this.peek().text === "+" || this.peek().text === "-")) {
      const op = this.consume().text;
      const right = this.parseMul();
      const value = op === "+" ? left.value + right.value : left.value - right.value;
      const rational =
        left.rational && right.rational
          ? op === "+"
            ? add(left.rational, right.rational)
            : sub(left.rational, right.rational)
          : null;
      left = { value, rational };
    }
    return left;
  }

  private parseMul(): EvalVal {
    let left = this.parseUnary();
    while (true) {
      const next = this.peek();
      if (next.kind === "op" && (next.text === "*" || next.text === "/")) {
        const op = this.consume().text;
        const right = this.parseUnary();
        if (op === "/") {
          if (right.value === 0) throw new Error("Division by zero");
          const rational =
            left.rational && right.rational && right.rational.n !== 0n
              ? div(left.rational, right.rational)
              : null;
          left = { value: rational ? toNumber(rational) : left.value / right.value, rational };
        } else {
          const rational =
            left.rational && right.rational ? mul(left.rational, right.rational) : null;
          left = { value: rational ? toNumber(rational) : left.value * right.value, rational };
        }
      } else if (next.kind === "id" || (next.kind === "op" && next.text === "(")) {
        // Implicit multiplication: 2pi, 2sqrt(3), 3(1+2), (1+2)(3+4)
        const right = this.parsePower();
        const rational =
          left.rational && right.rational ? mul(left.rational, right.rational) : null;
        left = { value: rational ? toNumber(rational) : left.value * right.value, rational };
      } else {
        break;
      }
    }
    return left;
  }

  private parseUnary(): EvalVal {
    if (this.peek().kind === "op" && this.peek().text === "+") {
      this.consume();
      return this.parseUnary();
    }
    if (this.peek().kind === "op" && this.peek().text === "-") {
      this.consume();
      const inner = this.parseUnary();
      return {
        value: inner.value === 0 ? 0 : -inner.value,
        rational: inner.rational ? neg(inner.rational) : null,
      };
    }
    return this.parsePower();
  }

  private parsePower(): EvalVal {
    const base = this.parsePrimary();
    if (this.peek().kind === "op" && this.peek().text === "^") {
      this.consume();
      const exp = this.parseUnary();
      const rational =
        base.rational && exp.rational && exp.rational.d === 1n
          ? powRat(base.rational, Number(exp.rational.n))
          : null;
      const value = rational ? toNumber(rational) : Math.pow(base.value, exp.value);
      if (!Number.isFinite(value)) throw new Error("Non-finite power");
      return { value, rational };
    }
    return base;
  }

  private parsePrimary(): EvalVal {
    const tok = this.peek();
    if (tok.kind === "num") {
      this.consume();
      const r = fromFloat(tok.text);
      return { value: toNumber(r), rational: r };
    }
    if (tok.kind === "id") {
      this.consume();
      if (tok.text === "pi") return { value: Math.PI, rational: null };
      if (tok.text === "e") return { value: Math.E, rational: null };
      if (tok.text === "sqrt") {
        // Support both sqrt(2) and √2 (tokenized as sqrt followed by number)
        let arg: EvalVal;
        if (this.peek().kind === "op" && this.peek().text === "(") {
          this.consume();
          arg = this.parseAdd();
          if (this.peek().kind !== "op" || this.peek().text !== ")") {
            throw new Error("Missing closing parenthesis");
          }
          this.consume();
        } else {
          arg = this.parsePrimary();
        }
        if (arg.value < 0) throw new Error("Square root of negative number");
        const s = Math.sqrt(arg.value);
        // Check if exact integer square root
        if (arg.rational && arg.rational.n >= 0n) {
          const rn = BigInt(Math.round(Math.sqrt(Number(arg.rational.n))));
          const rd = BigInt(Math.round(Math.sqrt(Number(arg.rational.d))));
          if (rn * rn === arg.rational.n && rd * rd === arg.rational.d) {
            const exact = rat(rn, rd);
            return { value: toNumber(exact), rational: exact };
          }
        }
        return { value: s, rational: null };
      }
      if (tok.text === "sin" || tok.text === "cos" || tok.text === "tan") {
        if (this.peek().kind !== "op" || this.peek().text !== "(") {
          throw new Error(`Expected '(' after ${tok.text}`);
        }
        this.consume();
        const arg = this.parseAdd();
        if (this.peek().kind !== "op" || this.peek().text !== ")") {
          throw new Error("Missing closing parenthesis");
        }
        this.consume();
        const val =
          tok.text === "sin"
            ? Math.sin(arg.value)
            : tok.text === "cos"
              ? Math.cos(arg.value)
              : Math.tan(arg.value);
        return { value: Math.abs(val) < 1e-15 ? 0 : val, rational: null };
      }
      throw new Error(`Unknown identifier: ${tok.text}`);
    }
    if (tok.kind === "op" && tok.text === "(") {
      this.consume();
      const val = this.parseAdd();
      if (this.peek().kind !== "op" || this.peek().text !== ")") {
        throw new Error("Missing closing parenthesis");
      }
      this.consume();
      return val;
    }
    throw new Error(`Unexpected token: ${tok.text}`);
  }
}

/**
 * Parse a math input string (e.g. "", "0", "-3", "1/3", "-7/12", "sqrt(2)", "pi/4", "0.001").
 * Empty / whitespace input evaluates to 0 (rational 0/1).
 */
export function parseMathInput(raw: string): ParsedMathValue {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: true, value: 0, rational: rat(0n) };
  }
  const tokens = tokenizeMath(trimmed);
  if (!tokens) return { ok: false };
  try {
    const res = new MathParser(tokens).parse();
    return { ok: true, value: res.value, rational: res.rational };
  } catch {
    return { ok: false };
  }
}

/** Format a number cleanly for initial input text display without ugly floating noise */
export function formatCellValue(v: number): string {
  if (!Number.isFinite(v) || Math.abs(v) === 0) return "0";
  if (Number.isInteger(v)) return String(v);
  // Check common simple fractions up to denom 24 for cleaner preset displays
  for (let d = 2; d <= 24; d++) {
    const n = Math.round(v * d);
    if (Math.abs(n / d - v) < 1e-12) {
      return `${n}/${d}`;
    }
  }
  return String(Number(v.toPrecision(10)));
}

import Decimal from "decimal.js";
import { CalcError, type Expr, type ModelId, type Token } from "./types";

export interface ParseOptions {
  /**
   * fx-3650P II gives omitted multiplication a higher priority than × / ÷.
   * Legacy default is same priority; exact 50FH II precedence is unverified.
   */
  implicitMultiplication?: "high" | "same";
  model?: ModelId;
}

class Parser {
  private pos = 0;
  constructor(
    private tokens: Token[],
    private options: ParseOptions = {}
  ) {}

  private get implicitHigh(): boolean {
    return (
      this.options.implicitMultiplication === "high" ||
      (this.options.implicitMultiplication === undefined &&
        this.options.model === "fx-3650PII")
    );
  }

  peek(offset = 0): Token | undefined {
    return this.tokens[this.pos + offset];
  }

  next(): Token | undefined {
    return this.tokens[this.pos++];
  }

  atEnd(): boolean {
    return this.pos >= this.tokens.length;
  }

  get position(): number {
    return this.pos;
  }

  parsePartial(): Expr {
    if (this.tokens.length === 0) throw new CalcError("Syntax ERROR");
    return this.parseExpression();
  }

  parse(): Expr {
    if (this.tokens.length === 0) throw new CalcError("Syntax ERROR");
    const expr = this.parseExpression();
    if (!this.atEnd()) {
      // Allow a trailing colon / print marker to be handled by callers.
      const t = this.peek();
      if (
        t &&
        (t.type === "colon" ||
          t.type === "semicolon" ||
          t.type === "triangle" ||
          t.type === "store")
      )
        return expr;
      throw new CalcError("Syntax ERROR");
    }
    return expr;
  }

  parseExpression(): Expr {
    return this.parseLogic();
  }

  private parseLogic(): Expr {
    let left = this.parseAnd();
    while (true) {
      const t = this.peek();
      if (t && t.type === "op" && ["Or", "Xor", "Xnor"].includes(t.id ?? "")) {
        this.next();
        const right = this.parseAnd();
        left = { type: "binary", operator: t.id!, left, right };
      } else break;
    }
    return left;
  }

  private parseAnd(): Expr {
    let left = this.parseComparison();
    while (this.peek()?.type === "op" && this.peek()?.id === "And") {
      this.next();
      left = {
        type: "binary",
        operator: "And",
        left,
        right: this.parseComparison(),
      };
    }
    return left;
  }

  private parseComparison(): Expr {
    let left = this.parseAdd();
    while (true) {
      const t = this.peek();
      if (
        t &&
        t.type === "op" &&
        ["=", "≠", "<", ">", "≤", "≥"].includes(t.id ?? "")
      ) {
        this.next();
        const right = this.parseAdd();
        left = { type: "binary", operator: t.id!, left, right };
      } else break;
    }
    return left;
  }

  private parseAdd(): Expr {
    let left = this.parseMul();
    while (true) {
      const t = this.peek();
      if (t && t.type === "op" && (t.id === "+" || t.id === "-")) {
        this.next();
        const right = this.parseMul();
        left = { type: "binary", operator: t.id!, left, right };
      } else break;
    }
    return left;
  }

  private parseMul(): Expr {
    let left = this.implicitHigh ? this.parsePermutation() : this.parseUnary();
    while (true) {
      const t = this.peek();
      if (t && t.type === "op" && (t.id === "×" || t.id === "÷")) {
        this.next();
        const right = this.implicitHigh
          ? this.parsePermutation()
          : this.parseUnary();
        left = { type: "binary", operator: t.id!, left, right };
      } else if (!this.implicitHigh && t && this.canStartPrimary(t)) {
        const right = this.parseUnary();
        left = { type: "binary", operator: "implicit", left, right };
      } else break;
    }
    return left;
  }

  private parsePermutation(): Expr {
    let left = this.parseImplicit();
    while (true) {
      const t = this.peek();
      if (
        !t ||
        t.type !== "func" ||
        t.paren ||
        (t.id !== "nPr" && t.id !== "nCr")
      )
        break;
      this.next();
      left = {
        type: "function",
        name: t.id,
        args: [left, this.parseImplicit()],
      };
    }
    return left;
  }

  /**
   * Only used by fx-3650P II, where omitted multiplication binds more tightly
   * than explicit × / ÷: 2÷2(2+2) = 2÷(2(2+2)) = 0.25.
   */
  private parseImplicit(): Expr {
    let left = this.parseUnary();
    while (true) {
      const t = this.peek();
      if (!t) break;
      if (this.canStartPrimary(t)) {
        const right = this.parseUnary();
        left = { type: "binary", operator: "implicit", left, right };
        continue;
      }
      break;
    }
    return left;
  }

  private canStartPrimary(t: Token): boolean {
    if (
      t.type === "num" ||
      t.type === "var" ||
      t.type === "const" ||
      t.type === "lparen"
    )
      return true;
    if (t.type === "func")
      return (
        t.paren ||
        (t.id !== "nPr" && t.id !== "nCr" && !this.isPrediction(t.id))
      );
    // A question mark inside an expression is a prompt; not a primary here.
    return false;
  }

  private isPrediction(id?: string): boolean {
    return /^stat\.(?:yHat|xHat|xHat1|xHat2)$/.test(id ?? "");
  }

  private parseUnary(): Expr {
    const t = this.peek();
    if (t && t.type === "op" && (t.id === "+" || t.id === "-")) {
      this.next();
      return {
        type: "unary",
        operator: t.id as "-" | "+",
        operand: this.parseUnary(),
      };
    }
    return this.parsePower();
  }

  private parsePower(): Expr {
    let left = this.parsePostfix();
    const exponentMarker = this.peek();
    if (
      exponentMarker &&
      exponentMarker.type === "op" &&
      exponentMarker.id === "ᴇ"
    ) {
      this.next();
      let sign = 1;
      if (
        this.peek()?.type === "op" &&
        (this.peek()?.id === "-" || this.peek()?.id === "+")
      )
        sign = this.next()?.id === "-" ? -1 : 1;
      const token = this.next();
      if (token?.type !== "num" || !token.value?.isInteger())
        throw new CalcError("Syntax ERROR");
      const exponent: Expr = {
        type: "number",
        value: token.value.mul(sign),
        text: `${sign < 0 ? "-" : ""}${token.text}`,
      };
      left = { type: "function", name: "sci", args: [left, exponent] };
      left = this.parsePostfix(left);
    }
    const t = this.peek();
    if (t && t.type === "op" && t.id === "^") {
      this.next();
      const right = this.parseUnary();
      left = { type: "binary", operator: "^", left, right };
    } else if (t && t.type === "func" && t.id === "root" && !t.paren) {
      this.next();
      const right = this.parseUnary();
      left = { type: "function", name: "root", args: [left, right] };
    } else if (t && t.type === "op" && (t.id === "∠" || t.id === "angle")) {
      this.next();
      const right = this.parseUnary();
      left = { type: "function", name: "polarLiteral", args: [left, right] };
    }
    if (!this.implicitHigh) {
      const f = this.peek();
      if (
        f &&
        f.type === "func" &&
        (f.id === "nPr" || f.id === "nCr") &&
        !f.paren
      ) {
        this.next();
        const right = this.parseUnary();
        left = { type: "function", name: f.id!, args: [left, right] };
      }
    }
    return left;
  }

  private parsePostfix(seed?: Expr): Expr {
    let expr = seed ?? this.parsePrimary();
    while (true) {
      const t = this.peek();
      if (
        t &&
        ((t.type === "func" && !t.paren) || t.type === "postfix") &&
        this.isPrediction(t.id)
      ) {
        this.next();
        expr = { type: "function", name: t.id!, args: [expr] };
        continue;
      }
      if (!t || t.type !== "postfix") break;
      this.next();
      switch (t.id) {
        case "rad":
        case "gra":
        case "toDeg":
          expr = { type: "postfix", operator: t.id, operand: expr };
          break;
        case "square":
          expr = { type: "postfix", operator: "square", operand: expr };
          break;
        case "cube":
          expr = { type: "postfix", operator: "cube", operand: expr };
          break;
        case "inv":
          expr = { type: "postfix", operator: "inv", operand: expr };
          break;
        case "fact":
          expr = { type: "postfix", operator: "fact", operand: expr };
          break;
        case "percent":
          expr = { type: "postfix", operator: "percent", operand: expr };
          break;
        case "deg": {
          // DMS: 1°30°0 or 1°30'0"
          let minutes: Expr | undefined;
          let seconds: Expr | undefined;
          const n = this.peek();
          if (n && n.type === "num") {
            minutes = this.parsePrimary();
            const sep = this.peek();
            if (
              sep &&
              sep.type === "postfix" &&
              (sep.id === "min" || sep.id === "deg" || sep.id === "sec")
            ) {
              this.next();
              const s = this.peek();
              if (s && s.type === "num") seconds = this.parsePrimary();
              const close = this.peek();
              if (
                close &&
                close.type === "postfix" &&
                (close.id === "min" || close.id === "deg" || close.id === "sec")
              ) {
                this.next();
              }
            }
          }
          expr = { type: "dms", degrees: expr, minutes, seconds };
          break;
        }
        case "min":
        case "sec":
          // A stray minute/second marker: treat it as a DMS marker with no
          // preceding degree part, which is useful when editing.
          expr = { type: "dms", degrees: expr };
          break;
        default:
          break;
      }
    }
    return expr;
  }

  private parsePrimary(): Expr {
    const atom = this.parseAtom();
    if (this.peek()?.type === "frac") {
      this.next();
      const second = this.parseAtom();
      if (this.peek()?.type === "frac") {
        this.next();
        const third = this.parseAtom();
        return {
          type: "fraction",
          whole: atom,
          numerator: second,
          denominator: third,
        };
      }
      return {
        type: "fraction",
        numerator: atom,
        denominator: second,
      };
    }
    return atom;
  }

  private parseAtom(): Expr {
    const t = this.next();
    if (!t) throw new CalcError("Syntax ERROR");
    switch (t.type) {
      case "num": {
        const value = t.value ?? new Decimal(t.text);
        // Expr deliberately stays stable: encode an explicit token radix in
        // its source text, while unprefixed program literals remain dynamic.
        const prefix = t.base
          ? ({ 10: "d", 16: "h", 2: "b", 8: "o" } as Record<number, string>)[
              t.base
            ]
          : undefined;
        const text = prefix && !t.prefix ? `${prefix}${t.text}` : t.text;
        return { type: "number", value, text };
      }
      case "var":
        return { type: "variable", name: t.id! };
      case "const":
        if (t.value !== undefined)
          return { type: "number", value: t.value, text: t.text };
        return { type: "constant", name: t.id! };
      case "lparen": {
        const expr = this.parseExpression();
        if (this.peek()?.type === "rparen") this.next();
        return expr;
      }
      case "func": {
        const args: Expr[] = [];
        if (t.paren) {
          if (this.peek()?.type === "rparen") {
            this.next();
            // A function written with parentheses needs at least one argument.
            // Ran# is the only zero-argument function and is tokenized without
            // parentheses; leaving sin⁻¹() to the evaluator would otherwise
            // crash on args[0].
            if (t.id !== "ran") throw new CalcError("Syntax ERROR");
          } else {
            while (true) {
              args.push(this.parseExpression());
              const sep = this.peek();
              if (sep?.type === "comma") {
                this.next();
                continue;
              }
              if (sep?.type === "rparen") {
                this.next();
                break;
              }
              if (
                !sep ||
                sep.type === "colon" ||
                sep.type === "semicolon" ||
                sep.type === "triangle"
              )
                break;
              throw new CalcError("Syntax ERROR");
            }
          }
        } else if (t.id === "ran") {
          // Ran# has genuinely no arguments.
        } else if (t.id === "integral") {
          // ∫(expression, a, b) is always written with parentheses.
          throw new CalcError("Syntax ERROR");
        } else if (t.id === "derivative") {
          throw new CalcError("Syntax ERROR");
        } else if (t.id?.startsWith("stat.")) {
          // Statistics pseudo-functions (x̄, sx, Σx…) take no arguments.
        } else {
          args.push(this.parseUnary());
        }
        return { type: "function", name: t.id!, args };
      }
      default:
        throw new CalcError("Syntax ERROR");
    }
  }
}

export function parseExpression(
  tokens: Token[],
  options: ParseOptions = {}
): Expr {
  return new Parser(tokens, options).parse();
}

export interface PartialParse {
  expr: Expr;
  consumed: number;
}

/** Parse one expression prefix, leaving statement separators untouched. */
export function parseExpressionPrefix(
  tokens: Token[],
  options: ParseOptions = {}
): PartialParse {
  const parser = new Parser(tokens, options);
  const expr = parser.parsePartial();
  return { expr, consumed: parser.position };
}

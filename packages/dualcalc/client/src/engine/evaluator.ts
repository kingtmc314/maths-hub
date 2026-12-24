import Decimal from "decimal.js";
import {
  assertBaseRange,
  assertNativeFunctionSupported,
  assertNumericRange,
  baseWidth,
  decodeBaseLiteral,
  D,
  dmsToDecimal,
  factorial,
  fromRadians,
  gcd,
  int,
  intg,
  lcm,
  nCr,
  nPr,
  round15,
  roundToDisplay,
  toRadians,
} from "./numeric";
import { cAbs, cAdd, cArg, cConj, cDiv, cMul, cPow, cSub, polar } from "./complex";
import {
  CalcError,
  type EvalContext,
  type Expr,
  type Scalar,
  asComplex,
  asReal,
  complex,
  isReal,
  real,
} from "./types";

const PI = D(Math.PI);
const PI_3650 = D("3.14159265358980");
const E_3650 = D("2.71828182845904");

function requireReal(value: Scalar): Decimal {
  if (!isReal(value)) throw new CalcError("Math ERROR");
  return value.value;
}

function trigInput(x: Decimal, ctx: EvalContext): number {
  if (ctx.model === "fx-3650PII") {
    const limit =
      ctx.angle === "DEG"
        ? D("9e9")
        : ctx.angle === "GRA"
          ? D("1e10")
          : D("157079632.7");
    // E-54 has a strict upper bound, unlike asin/acos's inclusive ±1.
    if (x.abs().gte(limit)) throw new CalcError("Math ERROR");
  }
  return toRadians(x, ctx.angle).toNumber();
}

function snapTrigValue(val: number, rad: number): Decimal {
  if (Math.abs(rad) > 1e-6 && Math.abs(val) < 1e-14) return D(0);
  return round15(D(val));
}

function evalSin(x: Decimal, ctx: EvalContext): Decimal {
  const rad = trigInput(x, ctx);
  if (ctx.angle === "DEG") {
    const m = x.mod(360).plus(360).mod(360);
    if (m.eq(0) || m.eq(180)) return D(0);
    if (m.eq(90)) return D(1);
    if (m.eq(270)) return D(-1);
    if (m.eq(30) || m.eq(150)) return D("0.5");
    if (m.eq(210) || m.eq(330)) return D("-0.5");
  } else if (ctx.angle === "GRA") {
    const m = x.mod(400).plus(400).mod(400);
    if (m.eq(0) || m.eq(200)) return D(0);
    if (m.eq(100)) return D(1);
    if (m.eq(300)) return D(-1);
  }
  return snapTrigValue(Math.sin(rad), rad);
}

function evalCos(x: Decimal, ctx: EvalContext): Decimal {
  const rad = trigInput(x, ctx);
  if (ctx.angle === "DEG") {
    const m = x.mod(360).plus(360).mod(360);
    if (m.eq(90) || m.eq(270)) return D(0);
    if (m.eq(0)) return D(1);
    if (m.eq(180)) return D(-1);
    if (m.eq(60) || m.eq(300)) return D("0.5");
    if (m.eq(120) || m.eq(240)) return D("-0.5");
  } else if (ctx.angle === "GRA") {
    const m = x.mod(400).plus(400).mod(400);
    if (m.eq(100) || m.eq(300)) return D(0);
    if (m.eq(0)) return D(1);
    if (m.eq(200)) return D(-1);
  }
  return snapTrigValue(Math.cos(rad), rad);
}

function evalTan(x: Decimal, ctx: EvalContext): Decimal {
  const rad = trigInput(x, ctx);
  if (ctx.angle === "DEG") {
    const m = x.mod(180).plus(180).mod(180);
    if (m.eq(90)) throw new CalcError("Math ERROR");
    if (m.eq(0)) return D(0);
    if (m.eq(45)) return D(1);
    if (m.eq(135)) return D(-1);
  } else if (ctx.angle === "GRA") {
    const m = x.mod(200).plus(200).mod(200);
    if (m.eq(100)) throw new CalcError("Math ERROR");
    if (m.eq(0)) return D(0);
    if (m.eq(50)) return D(1);
    if (m.eq(150)) return D(-1);
  }
  if (Math.abs(Math.cos(rad)) < 1e-14) throw new CalcError("Math ERROR");
  return snapTrigValue(Math.tan(rad), rad);
}

function trigOutput(x: number, ctx: EvalContext): Decimal {
  return round15(fromRadians(D(x), ctx.angle));
}

function compare(a: Scalar, b: Scalar): number {
  if (a.kind === "complex" || b.kind === "complex") {
    const x = asComplex(a);
    const y = asComplex(b);
    if (x.re.eq(y.re) && x.im.eq(y.im)) return 0;
    return NaN;
  }
  return a.value.comparedTo(b.value);
}

function toInteger(value: Scalar): Decimal {
  const v = requireReal(value);
  if (!v.isInteger()) throw new CalcError("Math ERROR");
  return v;
}

/** Casio's BASE logical operations use 10-bit BIN, 30-bit OCT and 32-bit
 * DEC/HEX words. The result is shown as an unsigned word; formatBase turns
 * values with the top bit set into two's-complement display. */
function baseMask(ctx: EvalContext): number {
  const width = baseWidth(ctx.base);
  return width >= 32 ? -1 : (1 << width) - 1;
}

function logicalResult(value: number, ctx: EvalContext): Scalar {
  const mask = baseMask(ctx);
  if (mask < 0) return real(value | 0);
  const word = value & mask;
  const signBit = 1 << (Math.log2(mask + 1) - 1);
  return real(word & signBit ? word - (mask + 1) : word);
}

/** Public numeric gate, also usable at memory/prompt/statement boundaries.
 * Private cPow and quadrature temporaries intentionally do not call this. */
export function validateResult(value: Scalar, ctx: EvalContext): Scalar {
  if (value.kind === "complex") {
    assertNumericRange(value.re, ctx.model);
    assertNumericRange(value.im, ctx.model);
    if (ctx.mode !== "CMPLX") throw new CalcError("Math ERROR");
    return complex(
      assertNumericRange(round15(value.re), ctx.model),
      assertNumericRange(round15(value.im), ctx.model)
    );
  }
  assertNumericRange(value.value, ctx.model);
  if (ctx.mode === "BASE")
    return real(assertBaseRange(value.value.trunc(), ctx.base));
  return real(assertNumericRange(round15(value.value), ctx.model));
}

export function evaluate(expr: Expr, ctx: EvalContext): Scalar {
  try {
    // Physical-key tokens and caller-constructed ASTs bypass the lexer. Check
    // the entire expression before evaluating even an earlier legal sibling
    // (Ran#, prediction callback, Pol/Rec), not only the forbidden function's
    // own arguments. No Ans/memory callbacks are invoked here.
    if (ctx.model === "fx-3650PII") validateNativeFunctions(expr, ctx);
    return validateResult(evaluateUnchecked(expr, ctx), ctx);
  } catch (error) {
    if (error instanceof CalcError) throw error;
    // Decimal construction/transcendental failures must not escape as an
    // unhandled library exception or be committed to calculator memory.
    if (error instanceof Error && error.message.startsWith("[DecimalError]"))
      throw new CalcError("Math ERROR");
    throw error;
  }
}

function evaluateUnchecked(expr: Expr, ctx: EvalContext): Scalar {
  switch (expr.type) {
    case "number":
      if (ctx.mode === "BASE")
        return real(decodeBaseLiteral(expr.text, ctx.base));
      return real(expr.value);
    case "variable": {
      if (expr.name === "Ans") return ctx.ans;
      if (ctx.model === "fx-3650PII" && /^[EF]$/.test(expr.name))
        throw new CalcError("Syntax ERROR");
      return ctx.variables[expr.name] ?? real(0);
    }
    case "constant":
      if (ctx.mode === "BASE") throw new CalcError("Syntax ERROR");
      if (expr.name === "pi")
        return real(ctx.model === "fx-3650PII" ? PI_3650 : PI);
      if (expr.name === "e")
        return real(ctx.model === "fx-3650PII" ? E_3650 : D(Math.E));
      if (expr.name === "i") {
        if (ctx.mode !== "CMPLX") throw new CalcError("Math ERROR");
        return complex(0, 1);
      }
      throw new CalcError("Syntax ERROR");
    case "unary": {
      // The negative DEC endpoint is legal even though its unsigned magnitude
      // exceeds the positive endpoint. A sign on a literal is part of input.
      if (
        ctx.mode === "BASE" &&
        expr.operator === "-" &&
        expr.operand.type === "number"
      ) {
        const text = expr.operand.text;
        if (
          (ctx.base === "DEC" || text.startsWith("d")) &&
          /^d?0*2147483648$/.test(text)
        )
          return real(decodeBaseLiteral("d-2147483648", ctx.base));
      }
      const v = evaluate(expr.operand, ctx);
      if (expr.operator === "+") return v;
      if (v.kind === "real") return real(round15(v.value.neg()));
      return complex(v.re.neg(), v.im.neg());
    }
    case "binary":
      return evaluateBinary(expr.operator, expr.left, expr.right, ctx);
    case "postfix":
      return evaluatePostfix(expr.operator, expr.operand, ctx);
    case "fraction": {
      if (ctx.mode === "BASE") throw new CalcError("Syntax ERROR");
      const num = requireReal(evaluate(expr.numerator, ctx));
      const den = requireReal(evaluate(expr.denominator, ctx));
      if (den.isZero()) throw new CalcError("Math ERROR");
      let value = num.div(den);
      if (expr.whole) {
        const whole = requireReal(evaluate(expr.whole, ctx));
        value = whole.plus(value);
      }
      return real(round15(value));
    }
    case "dms": {
      if (ctx.mode === "BASE") throw new CalcError("Syntax ERROR");
      const d = requireReal(evaluate(expr.degrees, ctx));
      const m = expr.minutes ? requireReal(evaluate(expr.minutes, ctx)) : D(0);
      const s = expr.seconds ? requireReal(evaluate(expr.seconds, ctx)) : D(0);
      return real(dmsToDecimal(d, m, s, ctx.model));
    }
    case "function":
      return evaluateFunction(expr.name, expr.args, ctx);
    default:
      throw new CalcError("Syntax ERROR");
  }
}

type Rational = { numerator: bigint; denominator: bigint };

function rational(
  numerator: bigint,
  denominator: bigint
): Rational | undefined {
  if (denominator === 0n) return undefined;
  if (denominator < 0n) {
    numerator = -numerator;
    denominator = -denominator;
  }
  let a = numerator < 0n ? -numerator : numerator;
  let b = denominator;
  while (b !== 0n) {
    const remainder = a % b;
    a = b;
    b = remainder;
  }
  return { numerator: numerator / a, denominator: denominator / a };
}

/** Exact input arithmetic only: never guess an odd denominator from a rounded
 * floating-point exponent such as a variable containing 0.333333333333333. */
function exactRational(expr: Expr, ctx: EvalContext): Rational | undefined {
  switch (expr.type) {
    case "number": {
      const value = expr.value;
      if (!value.isFinite() || Math.abs(value.e) > 1000) return undefined;
      const text = value.toFixed();
      const places = text.includes(".")
        ? text.length - text.indexOf(".") - 1
        : 0;
      return rational(BigInt(text.replace(".", "")), 10n ** BigInt(places));
    }
    case "variable": {
      const value = expr.name === "Ans" ? ctx.ans : ctx.variables[expr.name];
      return value?.kind === "real"
        ? exactRational({ type: "number", value: value.value, text: "" }, ctx)
        : undefined;
    }
    case "unary": {
      const r = exactRational(expr.operand, ctx);
      return (
        r &&
        rational(
          expr.operator === "-" ? -r.numerator : r.numerator,
          r.denominator
        )
      );
    }
    case "fraction": {
      const n = exactRational(expr.numerator, ctx),
        d = exactRational(expr.denominator, ctx);
      if (!n || !d || d.numerator === 0n) return undefined;
      const r = rational(
        n.numerator * d.denominator,
        n.denominator * d.numerator
      );
      const whole = expr.whole
        ? exactRational(expr.whole, ctx)
        : rational(0n, 1n);
      return (
        r &&
        whole &&
        rational(
          whole.numerator * r.denominator + r.numerator * whole.denominator,
          whole.denominator * r.denominator
        )
      );
    }
    case "binary": {
      const a = exactRational(expr.left, ctx),
        b = exactRational(expr.right, ctx);
      if (!a || !b) return undefined;
      if (expr.operator === "+" || expr.operator === "-")
        return rational(
          a.numerator * b.denominator +
            (expr.operator === "+" ? 1n : -1n) * b.numerator * a.denominator,
          a.denominator * b.denominator
        );
      if (expr.operator === "×" || expr.operator === "implicit")
        return rational(
          a.numerator * b.numerator,
          a.denominator * b.denominator
        );
      if (expr.operator === "÷")
        return rational(
          a.numerator * b.denominator,
          a.denominator * b.numerator
        );
      return undefined;
    }
    case "postfix": {
      const r = exactRational(expr.operand, ctx);
      if (!r) return undefined;
      if (expr.operator === "inv") return rational(r.denominator, r.numerator);
      if (expr.operator === "square" || expr.operator === "cube") {
        const p = expr.operator === "square" ? 2n : 3n;
        return rational(r.numerator ** p, r.denominator ** p);
      }
      return undefined;
    }
    default:
      return undefined;
  }
}

function realPower(base: Decimal, exponent: Decimal, exact?: Rational): Scalar {
  if (base.isZero()) {
    if (exponent.lte(0)) throw new CalcError("Math ERROR");
    return real(0);
  }
  if (!base.isNegative()) return real(round15(base.pow(exponent)));
  if (exponent.isInteger()) exact = rational(BigInt(exponent.toFixed()), 1n);
  if (!exact || exact.denominator % 2n === 0n)
    throw new CalcError("Math ERROR");
  const power = D(exact.numerator.toString()).div(exact.denominator.toString());
  const magnitude = base.abs().pow(power);
  return real(
    round15(exact.numerator % 2n !== 0n ? magnitude.neg() : magnitude)
  );
}

function evaluateBinary(
  operator: string,
  leftExpr: Expr,
  rightExpr: Expr,
  ctx: EvalContext
): Scalar {
  if (
    operator === "And" ||
    operator === "Or" ||
    operator === "Xor" ||
    operator === "Xnor"
  ) {
    const a = toInteger(evaluate(leftExpr, ctx)).toNumber();
    const b = toInteger(evaluate(rightExpr, ctx)).toNumber();
    switch (operator) {
      case "And":
        return logicalResult(a & b, ctx);
      case "Or":
        return logicalResult(a | b, ctx);
      case "Xor":
        return logicalResult(a ^ b, ctx);
      default:
        return logicalResult(~(a ^ b), ctx);
    }
  }
  if (
    operator === "=" ||
    operator === "≠" ||
    operator === "<" ||
    operator === ">" ||
    operator === "≤" ||
    operator === "≥"
  ) {
    const a = evaluate(leftExpr, ctx);
    const b = evaluate(rightExpr, ctx);
    const c = compare(a, b);
    if (Number.isNaN(c)) {
      if (operator === "=") return real(0);
      if (operator === "≠") return real(1);
      throw new CalcError("Math ERROR");
    }
    switch (operator) {
      case "=":
        return real(c === 0 ? 1 : 0);
      case "≠":
        return real(c !== 0 ? 1 : 0);
      case "<":
        return real(c < 0 ? 1 : 0);
      case ">":
        return real(c > 0 ? 1 : 0);
      case "≤":
        return real(c <= 0 ? 1 : 0);
      default:
        return real(c >= 0 ? 1 : 0);
    }
  }
  const a = evaluate(leftExpr, ctx);
  const b = evaluate(rightExpr, ctx);
  switch (operator) {
    case "+":
      return cAdd(a, b);
    case "-":
      return cSub(a, b);
    case "×":
    case "implicit":
      return cMul(a, b);
    case "÷":
      return cDiv(a, b);
    case "^":
      if (ctx.mode === "BASE") throw new CalcError("Syntax ERROR");
      if (a.kind === "complex" || b.kind === "complex") {
        if (ctx.mode !== "CMPLX") throw new CalcError("Math ERROR");
        return cPow(a, b);
      }
      if (ctx.mode === "CMPLX" && a.value.isNegative()) {
        const exact = exactRational(rightExpr, ctx);
        if (b.value.isInteger() || (exact && exact.denominator % 2n !== 0n)) {
          return realPower(a.value, b.value, exact);
        }
        return cPow(a, b);
      }
      return realPower(
        requireReal(a),
        requireReal(b),
        exactRational(rightExpr, ctx)
      );
    default:
      throw new CalcError("Syntax ERROR");
  }
}

function evaluatePostfix(
  operator: string,
  operandExpr: Expr,
  ctx: EvalContext
): Scalar {
  if (ctx.mode === "BASE") throw new CalcError("Syntax ERROR");
  const v = evaluate(operandExpr, ctx);
  switch (operator) {
    case "rad":
    case "gra":
    case "toDeg": {
      const source =
        operator === "rad" ? "RAD" : operator === "gra" ? "GRA" : "DEG";
      return real(
        round15(fromRadians(toRadians(requireReal(v), source), ctx.angle))
      );
    }
    case "square":
      return cMul(v, v);
    case "cube":
      return cMul(cMul(v, v), v);
    case "inv":
      return cDiv(real(1), v);
    case "fact": {
      const n = requireReal(v);
      const f = factorial(n, ctx.model);
      if (!f) throw new CalcError("Math ERROR");
      return real(round15(f));
    }
    case "percent":
      return cDiv(v, real(100));
    default:
      throw new CalcError("Syntax ERROR");
  }
}

const FUNCTION_ARITY: Record<string, [min: number, max: number]> = {
  sin: [1, 1],
  cos: [1, 1],
  tan: [1, 1],
  asin: [1, 1],
  acos: [1, 1],
  atan: [1, 1],
  sinh: [1, 1],
  cosh: [1, 1],
  tanh: [1, 1],
  asinh: [1, 1],
  acosh: [1, 1],
  atanh: [1, 1],
  ln: [1, 1],
  sqrt: [1, 1],
  cbrt: [1, 1],
  abs: [1, 1],
  arg: [1, 1],
  conjg: [1, 1],
  rep: [1, 1],
  imp: [1, 1],
  rnd: [1, 1],
  int: [1, 1],
  intg: [1, 1],
  not: [1, 1],
  neg: [1, 1],
  log: [1, 2],
  root: [2, 2],
  pol: [2, 2],
  rec: [2, 2],
  polarLiteral: [2, 2],
  ran: [0, 0],
  ranint: [2, 2],
  gcd: [2, 2],
  lcm: [2, 2],
  nPr: [2, 2],
  nCr: [2, 2],
  sci: [2, 2],
  min: [1, Number.POSITIVE_INFINITY],
  max: [1, Number.POSITIVE_INFINITY],
  mean: [1, Number.POSITIVE_INFINITY],
  sum: [1, Number.POSITIVE_INFINITY],
  integral: [3, 4],
  derivative: [2, 3],
};

function evaluateFunction(
  name: string,
  args: Expr[],
  ctx: EvalContext
): Scalar {
  if (ctx.mode === "BASE" && name !== "not" && name !== "neg")
    throw new CalcError("Syntax ERROR");
  assertNativeFunctionSupported(name, ctx.model, ctx.mode);
  const arity = FUNCTION_ARITY[name];
  if (arity && (args.length < arity[0] || args.length > arity[1])) {
    throw new CalcError("Syntax ERROR");
  }
  if (/^stat\.(?:yHat|xHat|xHat1|xHat2)$/.test(name)) {
    if (args.length > 1) throw new CalcError("Syntax ERROR");
    const input = requireReal(
      args.length ? evaluate(args[0], ctx) : validateResult(ctx.ans, ctx)
    );
    if (ctx.statsPredict) return ctx.statsPredict(name.slice(5), input);
    // Preserve generic test contexts that provide precomputed prediction data.
    if (args.length) throw new CalcError("Math ERROR");
    return statValue(name.slice(5) === "xHat1" ? "xHat" : name.slice(5), ctx);
  }
  switch (name) {
    case "sin": {
      const x = requireReal(evaluate(args[0], ctx));
      return real(evalSin(x, ctx));
    }
    case "cos": {
      const x = requireReal(evaluate(args[0], ctx));
      return real(evalCos(x, ctx));
    }
    case "tan": {
      const x = requireReal(evaluate(args[0], ctx));
      return real(evalTan(x, ctx));
    }
    case "asin": {
      const x = requireReal(evaluate(args[0], ctx));
      if (x.abs().gt(1)) throw new CalcError("Math ERROR");
      return real(trigOutput(Math.asin(x.toNumber()), ctx));
    }
    case "acos": {
      const x = requireReal(evaluate(args[0], ctx));
      if (x.abs().gt(1)) throw new CalcError("Math ERROR");
      return real(trigOutput(Math.acos(x.toNumber()), ctx));
    }
    case "atan": {
      const x = requireReal(evaluate(args[0], ctx));
      return real(trigOutput(Math.atan(x.toNumber()), ctx));
    }
    case "sinh": {
      const x = requireReal(evaluate(args[0], ctx));
      if (ctx.model === "fx-3650PII" && x.abs().gt("230.2585092"))
        throw new CalcError("Math ERROR"); // E-54, inclusive endpoint
      return real(round15(D(Math.sinh(x.toNumber()))));
    }
    case "cosh": {
      const x = requireReal(evaluate(args[0], ctx));
      if (ctx.model === "fx-3650PII" && x.abs().gt("230.2585092"))
        throw new CalcError("Math ERROR");
      return real(round15(D(Math.cosh(x.toNumber()))));
    }
    case "tanh": {
      const x = requireReal(evaluate(args[0], ctx));
      return real(round15(D(Math.tanh(x.toNumber()))));
    }
    case "asinh": {
      const x = requireReal(evaluate(args[0], ctx));
      if (ctx.model === "fx-3650PII" && x.abs().gt("4.999999999e99"))
        throw new CalcError("Math ERROR"); // E-54
      return real(round15(D(Math.asinh(x.toNumber()))));
    }
    case "acosh": {
      const x = requireReal(evaluate(args[0], ctx));
      if (x.lt(1)) throw new CalcError("Math ERROR");
      if (ctx.model === "fx-3650PII" && x.gt("4.999999999e99"))
        throw new CalcError("Math ERROR");
      return real(round15(D(Math.acosh(x.toNumber()))));
    }
    case "atanh": {
      const x = requireReal(evaluate(args[0], ctx));
      if (x.abs().gte(1)) throw new CalcError("Math ERROR");
      if (ctx.model === "fx-3650PII" && x.abs().gt("0.9999999999"))
        throw new CalcError("Math ERROR");
      return real(round15(D(Math.atanh(x.toNumber()))));
    }
    case "log": {
      if (args.length === 2) {
        const b = requireReal(evaluate(args[0], ctx));
        const x = requireReal(evaluate(args[1], ctx));
        if (b.lte(0) || b.eq(1)) throw new CalcError("Math ERROR");
        if (x.lte(0)) throw new CalcError("Math ERROR");
        return real(round15(x.ln().div(b.ln())));
      }
      const x = requireReal(evaluate(args[0], ctx));
      if (x.lte(0)) throw new CalcError("Math ERROR");
      return real(round15(x.log(10)));
    }
    case "ln": {
      const x = requireReal(evaluate(args[0], ctx));
      if (x.lte(0)) throw new CalcError("Math ERROR");
      return real(round15(x.ln()));
    }
    case "sqrt": {
      const v = evaluate(args[0], ctx);
      if (v.kind === "complex") {
        if (ctx.mode !== "CMPLX") throw new CalcError("Math ERROR");
        return cPow(v, real("0.5"));
      }
      if (v.value.isNegative()) {
        if (ctx.mode === "CMPLX") {
          return complex(D(0), round15(v.value.abs().sqrt()));
        }
        throw new CalcError("Math ERROR");
      }
      return real(round15(v.value.sqrt()));
    }
    case "cbrt": {
      const x = requireReal(evaluate(args[0], ctx));
      if (x.isNegative()) return real(round15(x.abs().pow(D(1).div(3)).neg()));
      return real(round15(x.pow(D(1).div(3))));
    }
    case "root": {
      const n = requireReal(evaluate(args[0], ctx));
      const x = requireReal(evaluate(args[1], ctx));
      if (n.isZero()) throw new CalcError("Math ERROR");
      const exact = exactRational(args[0], ctx);
      return realPower(
        x,
        D(1).div(n),
        exact && rational(exact.denominator, exact.numerator)
      );
    }
    case "abs": {
      const v = evaluate(args[0], ctx);
      return real(round15(cAbs(v)));
    }
    case "arg": {
      const v = evaluate(args[0], ctx);
      return real(round15(fromRadians(cArg(v), ctx.angle)));
    }
    case "conjg": {
      return cConj(evaluate(args[0], ctx));
    }
    case "rep": {
      return real(asComplex(evaluate(args[0], ctx)).re);
    }
    case "imp": {
      return real(asComplex(evaluate(args[0], ctx)).im);
    }
    case "pol": {
      if (!["COMP", "SD", "REG"].includes(ctx.mode))
        throw new CalcError("Syntax ERROR");
      const x = requireReal(evaluate(args[0], ctx));
      const y = requireReal(evaluate(args[1], ctx));
      const r = round15(x.mul(x).plus(y.mul(y)).sqrt());
      const theta = round15(
        fromRadians(D(Math.atan2(y.toNumber(), x.toNumber())), ctx.angle)
      );
      if (ctx.model === "fx-3650PII" && r.gt("9.999999999e99"))
        throw new CalcError("Math ERROR"); // E-55 coordinate magnitude
      ctx.polar = { r, theta };
      ctx.variables.X = real(r);
      ctx.variables.Y = real(theta);
      return real(r);
    }
    case "rec": {
      if (!["COMP", "SD", "REG"].includes(ctx.mode))
        throw new CalcError("Syntax ERROR");
      const r = requireReal(evaluate(args[0], ctx));
      const theta = requireReal(evaluate(args[1], ctx));
      if (ctx.model === "fx-3650PII" && (r.isNegative() || r.gt("9.999999999e99")))
        throw new CalcError("Math ERROR"); // E-55: r ≥ 0; theta same as sin
      const x = round15(r.mul(evalCos(theta, ctx)));
      const y = round15(r.mul(evalSin(theta, ctx)));
      ctx.rectangular = { x, y };
      ctx.variables.X = real(x);
      ctx.variables.Y = real(y);
      return real(x);
    }
    case "rnd": {
      const x = requireReal(evaluate(args[0], ctx));
      return real(roundToDisplay(x, ctx.display ?? 10));
    }
    case "ran": {
      return real(D(Math.floor(ctx.random() * 1000)).div(1000));
    }
    case "ranint": {
      const a = toInteger(evaluate(args[0], ctx)).toNumber();
      const b = toInteger(evaluate(args[1], ctx)).toNumber();
      const lo = Math.min(a, b);
      const hi = Math.max(a, b);
      return real(Math.floor(ctx.random() * (hi - lo + 1)) + lo);
    }
    case "int": {
      return real(int(requireReal(evaluate(args[0], ctx))));
    }
    case "intg": {
      return real(intg(requireReal(evaluate(args[0], ctx))));
    }
    case "gcd": {
      const g = gcd(
        requireReal(evaluate(args[0], ctx)),
        requireReal(evaluate(args[1], ctx))
      );
      if (!g) throw new CalcError("Math ERROR");
      return real(g);
    }
    case "lcm": {
      const l = lcm(
        requireReal(evaluate(args[0], ctx)),
        requireReal(evaluate(args[1], ctx))
      );
      if (!l) throw new CalcError("Math ERROR");
      return real(l);
    }
    case "nPr": {
      const r = nPr(
        requireReal(evaluate(args[0], ctx)),
        requireReal(evaluate(args[1], ctx)),
        ctx.model
      );
      if (!r) throw new CalcError("Math ERROR");
      return real(r);
    }
    case "nCr": {
      const r = nCr(
        requireReal(evaluate(args[0], ctx)),
        requireReal(evaluate(args[1], ctx)),
        ctx.model
      );
      if (!r) throw new CalcError("Math ERROR");
      return real(r);
    }
    case "sci": {
      const mantissa = requireReal(evaluate(args[0], ctx));
      const exponent = requireReal(evaluate(args[1], ctx));
      if (!exponent.isInteger()) throw new CalcError("Math ERROR");
      return real(round15(mantissa.mul(D(10).pow(exponent))));
    }
    case "not": {
      const n = toInteger(evaluate(args[0], ctx)).toNumber();
      return logicalResult(~n, ctx);
    }
    case "neg": {
      const n = toInteger(evaluate(args[0], ctx)).toNumber();
      // formatBase renders the negative value as a twos-complement word in
      // BIN/OCT/HEX, so keeping the sign is enough here.
      return real(-n);
    }
    case "min": {
      const values = args.map(a => requireReal(evaluate(a, ctx)));
      return real(values.reduce((a, b) => (a.lt(b) ? a : b)));
    }
    case "max": {
      const values = args.map(a => requireReal(evaluate(a, ctx)));
      return real(values.reduce((a, b) => (a.gt(b) ? a : b)));
    }
    case "mean": {
      const values = args.map(a => requireReal(evaluate(a, ctx)));
      return real(
        round15(values.reduce((a, b) => a.plus(b), D(0)).div(values.length))
      );
    }
    case "sum": {
      const values = args.map(a => requireReal(evaluate(a, ctx)));
      return real(round15(values.reduce((a, b) => a.plus(b), D(0))));
    }
    case "det": {
      const values = args.map(a => requireReal(evaluate(a, ctx)));
      if (values.length === 4) {
        return real(
          round15(values[0].mul(values[3]).minus(values[1].mul(values[2])))
        );
      }
      if (values.length === 9) {
        const [a, b, c, d, e, f, g, h, i] = values;
        return real(
          round15(
            a
              .mul(e)
              .mul(i)
              .plus(b.mul(f).mul(g))
              .plus(c.mul(d).mul(h))
              .minus(c.mul(e).mul(g))
              .minus(b.mul(d).mul(i))
              .minus(a.mul(f).mul(h))
          )
        );
      }
      throw new CalcError("Argument ERROR");
    }
    case "polarLiteral": {
      if (ctx.mode !== "CMPLX") throw new CalcError("Math ERROR");
      const r = requireReal(evaluate(args[0], ctx));
      const theta = requireReal(evaluate(args[1], ctx));
      return polar(r, toRadians(theta, ctx.angle));
    }
    case "integral": {
      validateCalculus(args, ctx);
      // Casio fx-3650P II syntax: ∫(f(x), a, b, tol). tol is optional and
      // defaults to 1×10⁻⁵ on the real machine.
      if (args.length !== 3 && args.length !== 4)
        throw new CalcError("Argument ERROR");
      const a = requireReal(evaluate(args[1], ctx));
      const b = requireReal(evaluate(args[2], ctx));
      const tol =
        args.length === 4 ? requireReal(evaluate(args[3], ctx)) : D("1e-5");
      if (!tol.isFinite() || tol.lte(0)) throw new CalcError("Argument ERROR");
      return real(round15(integrate(args[0], a, b, ctx, tol)));
    }
    case "derivative": {
      validateCalculus(args, ctx);
      // Casio fx-3650P II syntax: d/dx(f(x), a, tol). tol is optional and
      // defaults to 1×10⁻¹⁰ on the real machine.
      if (args.length !== 2 && args.length !== 3)
        throw new CalcError("Argument ERROR");
      const x = requireReal(evaluate(args[1], ctx));
      const tol =
        args.length === 3 ? requireReal(evaluate(args[2], ctx)) : D("1e-10");
      if (!tol.isFinite() || tol.lte(0)) throw new CalcError("Argument ERROR");
      return real(round15(derivative(args[0], x, ctx, tol, args.length === 2)));
    }
    case "stat": {
      return statValue(name, ctx);
    }
    default:
      // Statistics pseudo-functions use the "stat.xxx" id.
      if (name.startsWith("stat.")) return statValue(name.slice(5), ctx);
      throw new CalcError("Syntax ERROR");
  }
}

function children(expr: Expr): Expr[] {
  switch (expr.type) {
    case "binary":
      return [expr.left, expr.right];
    case "unary":
    case "postfix":
      return [expr.operand];
    case "function":
      return expr.args;
    case "fraction":
      return [
        ...(expr.whole ? [expr.whole] : []),
        expr.numerator,
        expr.denominator,
      ];
    case "dms":
      return [
        expr.degrees,
        ...(expr.minutes ? [expr.minutes] : []),
        ...(expr.seconds ? [expr.seconds] : []),
      ];
    default:
      return [];
  }
}

function validateNativeFunctions(expr: Expr, ctx: EvalContext): void {
  if (expr.type === "function")
    assertNativeFunctionSupported(expr.name, ctx.model, ctx.mode);
  for (const child of children(expr)) validateNativeFunctions(child, ctx);
}

function containsFunction(expr: Expr, forbidden: ReadonlySet<string>): boolean {
  return (
    (expr.type === "function" && forbidden.has(expr.name)) ||
    children(expr).some(child => containsFunction(child, forbidden))
  );
}

function validateCalculus(args: Expr[], ctx: EvalContext): void {
  if (
    ctx.mode !== "COMP" ||
    (ctx.model !== undefined && ctx.model !== "fx-3650PII")
  )
    throw new CalcError("Syntax ERROR");
  const nested = new Set(["integral", "derivative"]);
  if (args.some(arg => containsFunction(arg, nested)))
    throw new CalcError("Syntax ERROR");
  if (args[0] && containsFunction(args[0], new Set(["pol", "rec"])))
    throw new CalcError("Syntax ERROR");
}

function withX(ctx: EvalContext, x: Decimal, fn: () => Decimal): Decimal {
  const existed = Object.prototype.hasOwnProperty.call(ctx.variables, "X");
  const previous = ctx.variables.X;
  ctx.variables.X = real(x);
  try {
    return fn();
  } finally {
    if (existed) ctx.variables.X = previous;
    else delete ctx.variables.X;
  }
}

function integrate(
  expr: Expr,
  a: Decimal,
  b: Decimal,
  ctx: EvalContext,
  tol: Decimal
): Decimal {
  if (!a.isFinite() || !b.isFinite()) throw new CalcError("Math ERROR");
  if (a.eq(b)) return D(0);

  const eps = tol.abs();
  let evaluations = 0;
  const f = (x: Decimal): Decimal => {
    evaluations += 1;
    if (evaluations > 200_000) throw new CalcError("Time Out Error");
    const y = withX(ctx, x, () => requireReal(evaluate(expr, ctx)));
    if (!y.isFinite()) throw new CalcError("Math ERROR");
    return y;
  };

  // A 15-point Gauss–Kronrod implementation. Casio documents the method,
  // not its order, full error estimator, or iteration limits.
  const nodes = [
    "0.991455371120813",
    "0.949107912342759",
    "0.864864423359769",
    "0.741531185599394",
    "0.586087235467691",
    "0.405845151377397",
    "0.207784955007898",
  ].map(D);
  const kronrodWeights = [
    "0.022935322010529",
    "0.063092092629979",
    "0.104790010322250",
    "0.140653259715525",
    "0.169004726639267",
    "0.190350578064785",
    "0.204432940075298",
  ].map(D);
  const gaussWeights = [
    "0.129484966168870",
    "0.279705391489277",
    "0.381830050505119",
  ].map(D);
  const centerWeightK = D("0.209482141084728");
  const centerWeightG = D("0.417959183673469");

  const quadrature = (
    lo: Decimal,
    hi: Decimal
  ): { value: Decimal; error: Decimal } => {
    const center = lo.plus(hi).div(2);
    const half = hi.minus(lo).div(2);
    const fc = f(center);
    let kronrod = fc.mul(centerWeightK);
    let gauss = fc.mul(centerWeightG);
    for (let i = 0; i < nodes.length; i++) {
      const offset = half.mul(nodes[i]);
      const pair = f(center.minus(offset)).plus(f(center.plus(offset)));
      kronrod = kronrod.plus(pair.mul(kronrodWeights[i]));
      if (i === 1 || i === 3 || i === 5) {
        const gaussIndex = (i - 1) / 2;
        gauss = gauss.plus(pair.mul(gaussWeights[gaussIndex]));
      }
    }
    return {
      value: kronrod.mul(half),
      error: kronrod.minus(gauss).abs().mul(half.abs()),
    };
  };

  const adaptive = (
    lo: Decimal,
    hi: Decimal,
    tolerance: Decimal,
    depth: number
  ): Decimal => {
    const mid = lo.plus(hi).div(2);
    const left = quadrature(lo, mid);
    const right = quadrature(mid, hi);
    const value = left.value.plus(right.value);
    const error = left.error.plus(right.error);
    if (error.lte(tolerance)) return value;
    if (depth <= 0 || mid.eq(lo) || mid.eq(hi))
      throw new CalcError("Time Out Error");
    return adaptive(lo, mid, tolerance.div(2), depth - 1).plus(
      adaptive(mid, hi, tolerance.div(2), depth - 1)
    );
  };

  const initial = quadrature(a, b);
  if (initial.error.lte(eps)) return initial.value;
  return adaptive(a, b, eps, 16);
}

function derivative(
  expr: Expr,
  x: Decimal,
  ctx: EvalContext,
  tol: Decimal,
  automatic: boolean
): Decimal {
  const f = (point: Decimal): Decimal =>
    withX(ctx, point, () => requireReal(evaluate(expr, ctx)));
  const center = f(x);
  const scale = Decimal.max(1, x.abs());
  // Default-tolerance retry adjusts the initial sampling scale, not the
  // promised result tolerance. Neither retry nor refinement is unbounded.
  const starts = automatic ? ["0.01", "0.04", "0.001"] : ["0.01"];
  for (const start of starts) {
    let h = scale.mul(start);
    let previous: Decimal | undefined;
    let previousExtrapolated: Decimal | undefined;
    let previousAsymmetry: Decimal | undefined;
    let nonSmooth = 0;
    for (let iteration = 0; iteration < 24; iteration++) {
      const plus = x.plus(h),
        minus = x.minus(h);
      if (round15(plus).eq(round15(x)) || round15(minus).eq(round15(x))) break;
      const upper = f(plus),
        lower = f(minus);
      const estimate = upper.minus(lower).div(h.mul(2));
      const asymmetry = upper.plus(lower).minus(center.mul(2)).abs().div(h);
      if (
        previousAsymmetry &&
        asymmetry.gt(tol) &&
        asymmetry.gte(previousAsymmetry.mul("0.9"))
      )
        nonSmooth++;
      else nonSmooth = 0;
      if (nonSmooth >= 3) break;
      if (previous) {
        const extrapolated = estimate.mul(4).minus(previous).div(3);
        const roundingFloor = Decimal.max(
          upper.abs(),
          lower.abs(),
          center.abs(),
          D("1e-99")
        )
          .mul("1e-14")
          .div(h);
        const allowed = tol.mul(Decimal.max(1, extrapolated.abs()));
        if (
          previousExtrapolated &&
          extrapolated
            .minus(previousExtrapolated)
            .abs()
            .plus(roundingFloor)
            .lte(allowed) &&
          nonSmooth === 0
        )
          return extrapolated;
        previousExtrapolated = extrapolated;
      }
      previous = estimate;
      previousAsymmetry = asymmetry;
      h = h.div(2);
    }
  }
  throw new CalcError("Time Out Error");
}

function statValue(key: string, ctx: EvalContext): Scalar {
  const s = ctx.stats;
  if (!s) throw new CalcError("Math ERROR");
  const map: Record<string, Decimal | number | undefined> = {
    n: s.n,
    sumX: s.sumX,
    sumX2: s.sumX2,
    sumY: s.sumY,
    sumY2: s.sumY2,
    sumXY: s.sumXY,
    sumX2Y: s.sumX2Y,
    sumX3: s.sumX3,
    sumX4: s.sumX4,
    meanX: s.meanX,
    meanY: s.meanY,
    sx: s.sx,
    sy: s.sy,
    sigmaX: s.sigmaX,
    sigmaY: s.sigmaY,
    minX: s.minX,
    maxX: s.maxX,
    minY: s.minY,
    maxY: s.maxY,
    a: s.a,
    b: s.b,
    c: s.c,
    r: s.r,
    xHat: s.xHat,
    xHat1: s.xHat,
    xHat2: (s as { xHat2?: Decimal }).xHat2,
    yHat: s.yHat,
    q1: s.q1,
    median: s.median,
    q3: s.q3,
  };
  const value = map[key];
  if (value === undefined) throw new CalcError("Math ERROR");
  return real(round15(D(value)));
}

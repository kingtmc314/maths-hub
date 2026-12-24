import {
  addRational,
  compareRational,
  divideRational,
  evaluateExpression,
  multiplyRational,
  negateRational,
  rational,
  rationalToNumber,
  subtractRational,
  type LinearExpression,
  type Point,
  type Rational,
} from "./linear-programming";

const ZERO = rational(0n);
const ONE = rational(1n);

/** Preserve Number's decimal representation, including scientific notation. */
export function plotRational(value: number): Rational {
  if (!Number.isFinite(value)) throw new RangeError("Plot coordinates must be finite");
  const [mantissa, exponentText = "0"] = String(value).toLowerCase().split("e");
  const [integer, fraction = ""] = mantissa.split(".");
  const numerator = BigInt(`${integer}${fraction}`);
  const exponent = Number(exponentText) - fraction.length;
  return exponent >= 0
    ? rational(numerator * 10n ** BigInt(exponent))
    : rational(numerator, 10n ** BigInt(-exponent));
}

function makePoint(exactX: Rational, exactY: Rational): Point {
  return { x: rationalToNumber(exactX), y: rationalToNumber(exactY), exactX, exactY };
}

/** A linear expression attains its rectangular-window extrema at corners. */
export function objectiveLevelRange(
  expression: LinearExpression,
  variables: [string, string],
  bounds: { minX: number; maxX: number; minY: number; maxY: number },
): { min: Rational; max: Rational } {
  const xs = [plotRational(bounds.minX), plotRational(bounds.maxX)];
  const ys = [plotRational(bounds.minY), plotRational(bounds.maxY)];
  const values = xs.flatMap(x => ys.map(y => evaluateExpression(expression, makePoint(x, y), variables)));
  return values.reduce(
    (range, value) => ({
      min: compareRational(value, range.min) < 0 ? value : range.min,
      max: compareRational(value, range.max) > 0 ? value : range.max,
    }),
    { min: values[0], max: values[0] },
  );
}

function validateTotal(total: number): void {
  if (!Number.isSafeInteger(total) || total <= 0) {
    throw new RangeError("Slider total must be a positive safe integer");
  }
}

/** A clean enclosing UI range, not a claim about feasible objective extrema. */
export function teachingLevelRange(min: Rational, max: Rational): { min: Rational; max: Rational } {
  const span = subtractRational(max, min);
  if (span.numerator <= 0n) return { min, max };
  // Choose a decimal grid from the exact span (including very tiny coefficients).
  let exponent = span.numerator.toString().length - span.denominator.toString().length;
  const powerOfTen = (power: number) => power >= 0
    ? rational(10n ** BigInt(power)) : rational(1n, 10n ** BigInt(-power));
  if (compareRational(span, powerOfTen(exponent)) < 0) exponent -= 1;
  const grid = powerOfTen(exponent - 1);
  const gridFloor = (value: Rational) => {
    const scaled = divideRational(value, grid);
    const truncated = scaled.numerator / scaled.denominator;
    return scaled.numerator < 0n && scaled.numerator % scaled.denominator !== 0n ? truncated - 1n : truncated;
  };
  const lower = gridFloor(min);
  const upperFloor = gridFloor(max);
  const upper = compareRational(multiplyRational(rational(upperFloor), grid), max) === 0 ? upperFloor : upperFloor + 1n;
  return { min: multiplyRational(rational(lower), grid), max: multiplyRational(rational(upper), grid) };
}

/** Round/clamp the UI step, then interpolate using only rational arithmetic. */
export function interpolateLevel(min: Rational, max: Rational, step: number, total = 1000): Rational {
  validateTotal(total);
  if (Number.isNaN(step)) throw new RangeError("Slider step must not be NaN");
  const position = Math.max(0, Math.min(total, Math.round(step)));
  return addRational(min, multiplyRational(rational(BigInt(position), BigInt(total)), subtractRational(max, min)));
}

/** A UI-only integer position; a collapsed range uses its first position. */
export function levelPosition(value: Rational, min: Rational, max: Rational, total = 1000): number {
  validateTotal(total);
  const span = subtractRational(max, min);
  if (span.numerator === 0n) return 0;
  const fraction = divideRational(subtractRational(value, min), span);
  if (compareRational(fraction, ZERO) <= 0) return 0;
  if (compareRational(fraction, ONE) >= 0) return total;
  // Exact rounding also avoids Infinity / Infinity for large rational operands.
  const scaled = multiplyRational(fraction, rational(BigInt(total)));
  return Number((2n * scaled.numerator + scaled.denominator) / (2n * scaled.denominator));
}

/** Only nonzero axis coefficients have a uniquely determined intercept. */
export function objectiveIntercepts(
  expression: LinearExpression,
  variables: [string, string],
  level: Rational,
): Array<{ axis: "x" | "y"; point: Point }> {
  const a = expression.coefficients[variables[0]] ?? ZERO;
  const b = expression.coefficients[variables[1]] ?? ZERO;
  const rhs = subtractRational(level, expression.constant);
  const intercepts: Array<{ axis: "x" | "y"; point: Point }> = [];
  if (a.numerator !== 0n) intercepts.push({ axis: "x", point: makePoint(divideRational(rhs, a), ZERO) });
  if (b.numerator !== 0n) intercepts.push({ axis: "y", point: makePoint(ZERO, divideRational(rhs, b)) });
  return intercepts;
}

/** Normalize exactly before conversion so uniformly tiny lines still render. */
export function objectiveLineNumbers(
  expression: LinearExpression,
  variables: [string, string],
  level: Rational,
): { a: number; b: number; rhs: number } | null {
  const a = expression.coefficients[variables[0]] ?? ZERO;
  const b = expression.coefficients[variables[1]] ?? ZERO;
  if (a.numerator === 0n && b.numerator === 0n) return null;
  const absoluteA = a.numerator < 0n ? negateRational(a) : a;
  const absoluteB = b.numerator < 0n ? negateRational(b) : b;
  const scale = compareRational(absoluteA, absoluteB) >= 0 ? absoluteA : absoluteB;
  return {
    a: rationalToNumber(divideRational(a, scale)),
    b: rationalToNumber(divideRational(b, scale)),
    rhs: rationalToNumber(divideRational(subtractRational(level, expression.constant), scale)),
  };
}

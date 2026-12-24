import Decimal from "decimal.js";
import { CalcError, type CalculatorMode, type ModelId, type Token } from "./types";

// Casio SUPER-FX PLUS machines carry 15 significant digits internally.
// We keep a wider working precision, then round to 15 after each operation.
Decimal.set({
  precision: 40,
  rounding: Decimal.ROUND_HALF_UP,
  toExpNeg: -40,
  toExpPos: 40,
});

export type Real = Decimal;
export type AngleUnit = "DEG" | "RAD" | "GRA";
export type DisplayMode = "NORM1" | "NORM2" | "FIX" | "SCI";
export type FractionMode = "dec" | "d/c" | "ab/c";
export type BaseMode = "DEC" | "HEX" | "BIN" | "OCT";
export type ComplexFormat = "a+bi" | "r∠θ";

/** Canonical evaluator IDs, not additional physical keys. Pages are printed
 * E-pages in the exact fx-3650P II guide RJA527880-001V01. This positive list
 * deliberately distinguishes native statistical retrieval from website
 * variadic mean/sum/min/max helpers. It is NOT a verified fx-50FH II profile. */
export const NATIVE_3650_FUNCTION_PAGES: Readonly<Record<string, string>> = {
  sin: "E-17–18", cos: "E-17–18", tan: "E-17–18",
  asin: "E-17–18", acos: "E-17–18", atan: "E-17–18",
  sinh: "E-18", cosh: "E-18", tanh: "E-18",
  asinh: "E-18", acosh: "E-18", atanh: "E-18",
  log: "E-18–19", ln: "E-18–19",
  sqrt: "E-19", cbrt: "E-19", root: "E-19",
  abs: "E-23,28", ran: "E-23", nPr: "E-23–24", nCr: "E-23–24",
  rnd: "E-24,51", pol: "E-20", rec: "E-20",
  integral: "E-21–22", derivative: "E-21–22",
  arg: "E-28", conjg: "E-27", polarLiteral: "E-26–28",
  not: "E-42–43", neg: "E-42–43",
  // Internal AST representation of the EXP/scientific-number input, not a
  // separately advertised Sci() function on the machine.
  sci: "E-8–9",
  "stat.n": "E-31,33", "stat.sumX": "E-31,33",
  "stat.sumX2": "E-31,33", "stat.meanX": "E-31,34",
  "stat.sx": "E-31,34", "stat.sigmaX": "E-31,34",
  "stat.minX": "E-31,35", "stat.maxX": "E-31,36",
  "stat.sumY": "E-33", "stat.sumY2": "E-33", "stat.sumXY": "E-33",
  "stat.sumX2Y": "E-34", "stat.sumX3": "E-34", "stat.sumX4": "E-34",
  "stat.meanY": "E-34", "stat.sy": "E-34", "stat.sigmaY": "E-34",
  "stat.minY": "E-36", "stat.maxY": "E-36",
  "stat.a": "E-34–35", "stat.b": "E-34–35", "stat.c": "E-35",
  "stat.r": "E-35", "stat.xHat": "E-35", "stat.xHat1": "E-35",
  "stat.xHat2": "E-35", "stat.yHat": "E-35",
};

const SD_STAT_FUNCTIONS = new Set([
  "stat.n", "stat.sumX", "stat.sumX2", "stat.meanX", "stat.sx",
  "stat.sigmaX", "stat.minX", "stat.maxX",
]);

/** Static model/mode check usable by tokenization, physical-key validation,
 * Studio preparation and evaluation. No arguments or callbacks are run.
 * Omitting model, or supplying the unverified 50FH profile, preserves the
 * existing generic function catalogue rather than inheriting a 3650 ban. */
export function assertNativeFunctionSupported(
  name: string,
  model?: ModelId,
  mode?: CalculatorMode
): void {
  if (model !== "fx-3650PII") return;
  if (!Object.prototype.hasOwnProperty.call(NATIVE_3650_FUNCTION_PAGES, name))
    throw new CalcError("Syntax ERROR", "此函數沒有 fx-3650P II 手冊支持");
  if (mode === undefined) return; // model-only lexing has no active run mode
  let allowed: boolean;
  if (name === "not" || name === "neg") allowed = mode === "BASE";
  else if (name === "pol" || name === "rec")
    allowed = mode === "COMP" || mode === "SD" || mode === "REG";
  else if (name === "integral" || name === "derivative") allowed = mode === "COMP";
  else if (name === "polarLiteral") allowed = mode === "CMPLX";
  else if (name.startsWith("stat."))
    allowed = mode === "REG" || (mode === "SD" && SD_STAT_FUNCTIONS.has(name));
  else allowed = mode === "COMP" || mode === "CMPLX" || mode === "SD" || mode === "REG";
  if (!allowed) throw new CalcError("Syntax ERROR");
}

export interface DisplaySettings {
  angle: AngleUnit;
  display: DisplayMode;
  digits: number; // FIX / SCI digits
  fraction: FractionMode;
  base: BaseMode;
  complex: ComplexFormat;
  eng: boolean;
  dms: boolean;
}

export const defaultDisplay = (): DisplaySettings => ({
  angle: "DEG",
  display: "NORM1",
  digits: 4,
  fraction: "dec",
  base: "DEC",
  complex: "a+bi",
  eng: false,
  dms: false,
});

export const D = (x: Decimal.Value): Decimal => new Decimal(x);

/** Only the 3650 upper bound is verified; do not invent an underflow policy. */
export function assertNumericRange(x: Decimal, model?: ModelId): Decimal {
  if (!x.isFinite() || (model === "fx-3650PII" && x.abs().gte("1e100"))) {
    throw new CalcError("Math ERROR");
  }
  return x;
}

/** Round to Casio's 15 significant internal digits. */
export function round15(x: Decimal): Decimal {
  if (!x.isFinite()) return x;
  if (x.isZero()) return D(0);
  return x.toSignificantDigits(15, Decimal.ROUND_HALF_UP);
}

/** Round to the 10 significant digits shown on the two-line display. */
export function round10(x: Decimal): Decimal {
  if (!x.isFinite()) return x;
  if (x.isZero()) return D(0);
  return x.toSignificantDigits(10, Decimal.ROUND_HALF_UP);
}

export function normalizeZero(x: Decimal): Decimal {
  return x.isZero() ? D(0) : x;
}

export interface FormattedNumber {
  /** Main display text, e.g. "1.234567891" */
  main: string;
  /** Superscript exponent, e.g. "10" for ×10^10 */
  exponent?: string;
  /** True when the value is shown in exponential form. */
  scientific: boolean;
  /** Optional suffix for base mode, e.g. "h". */
  suffix?: string;
}

/** Complete website/history text; LCD keeps its split mantissa/exponent fields. */
export function formattedNumberText(value: FormattedNumber): string {
  const power = value.scientific && value.exponent !== undefined ? `×10^${value.exponent}` : "";
  return `${value.main}${power}${value.suffix ?? ""}`;
}

const MAX_EXPONENT = 99;

function stripTrailingZeros(text: string): string {
  if (!text.includes(".")) return text;
  return text.replace(/\.?0+$/, "");
}

function decimalToPlain(x: Decimal): string {
  // Avoid Decimal's exponential notation; we format exponents ourselves.
  return x.toFixed();
}

function exponentParts(mantissa: Decimal, exponent: number): FormattedNumber {
  const m = mantissa.toSignificantDigits(10, Decimal.ROUND_HALF_UP);
  let text = stripTrailingZeros(m.toFixed());
  if (text === "-0") text = "0";
  const exp = Math.round(exponent);
  const sign = exp < 0 ? "−" : "";
  const abs = Math.abs(exp);
  return {
    main: text,
    exponent: `${sign}${abs.toString().padStart(2, "0")}`,
    scientific: true,
  };
}

/** Normalise a Decimal to [1,10) × 10^exp. */
function toMantissa(x: Decimal): { mantissa: Decimal; exponent: number } {
  const abs = x.abs();
  if (abs.isZero()) return { mantissa: D(0), exponent: 0 };
  // Decimal.js exposes e = floor(log10|x|), e.g. 123.4 -> e = 2.
  // Dividing by 10^e gives a mantissa in [1, 10).
  const exp = abs.e;
  const mantissa = x.div(D(10).pow(exp));
  return { mantissa, exponent: exp };
}

export interface FormatOptions extends Partial<DisplaySettings> {
  /** Optional exact model; omitted/50FH formatting is not 3650-certified. */
  model?: ModelId;
  /** Force a specific base regardless of settings (BASE mode). */
  forceBase?: BaseMode;
  /** Skip fraction conversion (e.g. for intermediate display). */
  noFraction?: boolean;
}

export function formatReal(
  value: Decimal,
  options: FormatOptions = {}
): FormattedNumber {
  const settings: DisplaySettings = { ...defaultDisplay(), ...options };
  let x = value;
  if (!x.isFinite())
    return { main: x.isNaN() ? "Math ERROR" : "Math ERROR", scientific: false };

  const base =
    options.forceBase ?? (settings.base !== "DEC" ? settings.base : undefined);
  if (base) {
    return formatBase(x, base);
  }

  // Fraction display (Casio converts simple decimals to fractions on demand).
  if (!options.noFraction && settings.fraction !== "dec") {
    const frac = toFraction(x);
    if (frac) {
      const formatted = formatFraction(frac, settings.fraction);
      if (formatted.main.replace(/[-−]/g, "").length <= 10) return formatted;
    }
  }

  if (settings.dms) {
    return { main: formatDMS(x, options.model), scientific: false };
  }

  if (settings.eng) {
    return formatEngineering(x);
  }

  if (settings.display === "FIX") {
    const digits = Math.max(0, Math.min(9, settings.digits));
    let text = x.toFixed(digits, Decimal.ROUND_HALF_UP);
    if (D(text).isZero()) text = D(0).toFixed(digits);
    return { main: text, scientific: false };
  }

  if (settings.display === "SCI") {
    const digits = sciDigits(settings.digits);
    const { mantissa, exponent } = toMantissa(
      x.toSignificantDigits(digits, Decimal.ROUND_HALF_UP)
    );
    const m = mantissa.toFixed(digits - 1, Decimal.ROUND_HALF_UP);
    return {
      main: m,
      exponent: `${exponent < 0 ? "−" : ""}${Math.abs(exponent).toString().padStart(2, "0")}`,
      scientific: true,
    };
  }

  if (x.isZero()) return { main: "0", scientific: false };
  const rounded = round10(x);
  const abs = rounded.abs();
  const lower = settings.display === "NORM2" ? D("1e-9") : D("1e-2");
  const upper = D("1e10");

  if (abs.gte(upper) || abs.lt(lower)) {
    const { mantissa, exponent } = toMantissa(rounded);
    if (Math.abs(exponent) > MAX_EXPONENT) {
      return { main: "Math ERROR", scientific: false };
    }
    return exponentParts(mantissa, exponent);
  }

  // LCD layout must not silently discard significant digits.
  let text = decimalToPlain(rounded);
  text = stripTrailingZeros(text);
  if (text === "-0") text = "0";
  return { main: text, scientific: false };
}

export function formatEngineering(value: Decimal): FormattedNumber {
  if (value.isZero()) return { main: "0", scientific: false };
  const { mantissa, exponent } = toMantissa(value);
  let engExp = Math.floor(exponent / 3) * 3;
  let m = mantissa.mul(D(10).pow(exponent - engExp));
  // Guard against rounding pushing the mantissa to 1000.
  if (m.abs().gte(1000)) {
    m = m.div(1000);
    engExp += 3;
  }
  const text = stripTrailingZeros(
    m.toSignificantDigits(10, Decimal.ROUND_HALF_UP).toFixed()
  );
  if (engExp === 0) return { main: text, scientific: false };
  return {
    main: text,
    exponent: `${engExp < 0 ? "−" : ""}${Math.abs(engExp).toString().padStart(2, "0")}`,
    scientific: true,
  };
}

/** The real fx-50F Plus uses a different signed range for each BASE mode. */
export function baseWidth(base: BaseMode): number {
  if (base === "BIN") return 10;
  if (base === "OCT") return 30;
  if (base === "HEX") return 32;
  return 32;
}

export function baseRadix(base: BaseMode): number {
  return base === "HEX" ? 16 : base === "BIN" ? 2 : base === "OCT" ? 8 : 10;
}

export function assertBaseRange(value: Decimal, base: BaseMode): Decimal {
  assertNumericRange(value);
  const width = baseWidth(base);
  const limit = D(2).pow(width - 1);
  if (value.lt(limit.neg()) || value.gte(limit))
    throw new CalcError("Math ERROR");
  return value;
}

/** Decode a complete literal, never JS parseInt's permissive prefix parsing. */
export function decodeBaseLiteral(text: string, base: BaseMode): Decimal {
  let source = text.trim();
  let selected = base;
  const prefix = source.match(/^([dhbo])(?=[+\-0-9A-Fa-f])/);
  if (prefix) {
    selected = ({ d: "DEC", h: "HEX", b: "BIN", o: "OCT" } as const)[
      prefix[1] as "d" | "h" | "b" | "o"
    ];
    source = source.slice(1);
  }
  const sign = source.startsWith("-") ? -1n : 1n;
  source = source.replace(/^[+-]/, "");
  const radix = baseRadix(selected);
  const pattern =
    radix === 16
      ? /^[0-9A-F]+$/i
      : radix === 8
        ? /^[0-7]+$/
        : radix === 2
          ? /^[01]+$/
          : /^[0-9]+$/;
  if (!pattern.test(source)) throw new CalcError("Syntax ERROR");
  // Reject impossibly long inputs before allocating a huge BigInt.
  if (source.length > 128) throw new CalcError("Math ERROR");
  let word = BigInt(
    (radix === 16 ? "0x" : radix === 8 ? "0o" : radix === 2 ? "0b" : "") +
      source
  );
  if (selected !== "DEC") {
    const width = BigInt(baseWidth(selected));
    if (word >= 1n << width) throw new CalcError("Math ERROR");
    if (sign === 1n && word >= 1n << (width - 1n)) word -= 1n << width;
  }
  const value = D((word * sign).toString());
  return assertBaseRange(value, selected);
}

/** Suitable for Calculator direct-digit input and radix-aware DEL rebuilds. */
export function parseBaseNumberToken(
  text: string,
  radix: number,
  prefix = false
): Token {
  const selected =
    radix === 16
      ? "HEX"
      : radix === 8
        ? "OCT"
        : radix === 2
          ? "BIN"
          : radix === 10
            ? "DEC"
            : undefined;
  if (!selected) throw new CalcError("Syntax ERROR");
  return {
    type: "num",
    text,
    value: decodeBaseLiteral(text, selected),
    base: radix,
    prefix,
  };
}

export function formatBase(value: Decimal, base: BaseMode): FormattedNumber {
  // BASE mode discards anything to the right of the decimal point.
  const rounded = value.trunc();
  if (!rounded.isFinite()) {
    return { main: "Math ERROR", scientific: false };
  }
  const big = BigInt(rounded.toFixed(0));
  const width = baseWidth(base);
  const min = -(1n << BigInt(width - 1));
  const max = (1n << BigInt(width - 1)) - 1n;
  if (big < min || big > max) {
    return { main: "Math ERROR", scientific: false };
  }
  const negative = big < 0n;
  const radix =
    base === "HEX" ? 16 : base === "BIN" ? 2 : base === "OCT" ? 8 : 10;
  // Non-decimal bases show negative values as two's complement, exactly as
  // the real machine does (e.g. −1 in BIN is 1111111111).
  const shown =
    negative && base !== "DEC"
      ? (1n << BigInt(width)) + big
      : negative
        ? -big
        : big;
  const text = shown.toString(radix).toUpperCase();
  const suffix =
    base === "HEX" ? "h" : base === "BIN" ? "b" : base === "OCT" ? "o" : "";
  return {
    main: `${negative && base === "DEC" ? "−" : ""}${text}`,
    suffix,
    scientific: false,
  };
}

export interface Fraction {
  numerator: bigint;
  denominator: bigint;
  /** Integer part for mixed fractions. */
  whole: bigint;
  properNumerator: bigint;
}

/** Continued-fraction approximation, matching Casio's "simple fraction" display. */
export function toFraction(
  value: Decimal,
  maxDenominator = 1_000_000
): Fraction | null {
  if (!value.isFinite()) return null;
  const v = value.toNumber();
  if (!Number.isFinite(v) || Math.abs(v) > 1e12) return null;
  const sign = v < 0 ? -1 : 1;
  let x = Math.abs(v);
  if (x === 0)
    return { numerator: 0n, denominator: 1n, whole: 0n, properNumerator: 0n };
  // Continued fraction with a tolerance close to the 10-digit display.
  let h1 = 1,
    h2 = 0,
    k1 = 0,
    k2 = 1;
  let b = x;
  for (let i = 0; i < 64; i++) {
    const a = Math.floor(b);
    let h = a * h1 + h2;
    let k = a * k1 + k2;
    if (k > maxDenominator) break;
    h2 = h1;
    h1 = h;
    k2 = k1;
    k1 = k;
    const approx = h1 / k1;
    if (Math.abs(approx - x) < 1e-11) break;
    const frac = b - a;
    if (frac < 1e-14) break;
    b = 1 / frac;
  }
  if (k1 === 0) return null;
  if (Math.abs(h1 / k1 - x) > 1e-10) return null;
  const denominator = BigInt(k1);
  const numerator = BigInt(sign * h1);
  const whole = numerator / denominator;
  const properNumerator = numerator % denominator;
  return {
    numerator,
    denominator,
    whole,
    properNumerator: properNumerator < 0n ? -properNumerator : properNumerator,
  };
}

export function formatFraction(
  f: Fraction,
  mode: FractionMode
): FormattedNumber {
  if (f.properNumerator === 0n) {
    return { main: f.whole.toString(), scientific: false };
  }
  if (mode === "d/c") {
    return {
      main: `${f.numerator.toString()}┘${f.denominator.toString()}`,
      scientific: false,
    };
  }
  if (f.whole === 0n) {
    return {
      main: `${f.numerator < 0n ? "−" : ""}${f.properNumerator.toString()}┘${f.denominator.toString()}`,
      scientific: false,
    };
  }
  return {
    main: `${f.whole.toString()}┘${f.properNumerator.toString()}┘${f.denominator.toString()}`,
    scientific: false,
  };
}

const DMS_MAX_SECONDS_3650 = D(9_999_999).mul(3600).plus(3599);

/** E-55 explicitly limits decimal↔sexagesimal conversion to
 * 0 ≤ |x| ≤ 9999999°59′59″. This is NOT the larger DMS input-component
 * range in the preceding row, and does not invent an underflow rule. */
export function assertDMSConversionRange(value: Decimal, model?: ModelId): Decimal {
  assertNumericRange(value, model);
  if (model === "fx-3650PII" && value.abs().gt(DMS_MAX_SECONDS_3650.div(3600)))
    throw new CalcError("Math ERROR");
  return value;
}

export function formatDMS(value: Decimal, model?: ModelId): string {
  assertDMSConversionRange(value, model);
  // Retain the existing six-decimal seconds presentation, but round ONCE
  // before splitting components so 59.9999999 seconds carries into minutes
  // and 59 minutes carries into degrees. Exact LCD seconds precision remains
  // uncalibrated; this is a canonical sexagesimal display invariant.
  const totalSeconds = value.abs().mul(3600).toDecimalPlaces(6, Decimal.ROUND_HALF_UP);
  const sign = value.isNegative() && !totalSeconds.isZero() ? "−" : "";
  const d = totalSeconds.div(3600).floor();
  const remainder = totalSeconds.minus(d.mul(3600));
  const m = remainder.div(60).floor();
  const s = remainder.minus(m.mul(60));
  const sText = stripTrailingZeros(s.toFixed(6));
  return `${sign}${d.toString()}°${m.toString()}′${sText}″`;
}

/** Parse DMS components into decimal degrees. */
export function dmsToDecimal(d: Decimal, m: Decimal, s: Decimal, model?: ModelId): Decimal {
  if (model === "fx-3650PII") {
    // E-55: |a|, b, c < 1e100; b,c ≥ 0. No undocumented <60 input ban.
    for (const component of [d, m, s]) assertNumericRange(component, model);
    if (m.isNegative() || s.isNegative()) throw new CalcError("Math ERROR");
  }
  return d.plus(m.div(60)).plus(s.div(3600));
}

export function toRadians(value: Decimal, unit: AngleUnit): Decimal {
  if (unit === "RAD") return value;
  if (unit === "GRA") return value.mul(Math.PI).div(200);
  return value.mul(Math.PI).div(180);
}

export function fromRadians(value: Decimal, unit: AngleUnit): Decimal {
  if (unit === "RAD") return value;
  if (unit === "GRA") return value.mul(200).div(Math.PI);
  return value.mul(180).div(Math.PI);
}

/** Round a number to the current display precision (used by Rnd and ENG). */
export function sciDigits(digits: number): number {
  return digits === 0 ? 10 : Math.max(1, Math.min(9, Math.trunc(digits)));
}

export function roundToDisplay(
  value: Decimal,
  settings: number | Partial<DisplaySettings> = 10
): Decimal {
  if (typeof settings === "number")
    return value.toSignificantDigits(settings, Decimal.ROUND_HALF_UP);
  if (settings.display === "FIX")
    return value.toDecimalPlaces(
      Math.max(0, Math.min(9, settings.digits ?? 4)),
      Decimal.ROUND_HALF_UP
    );
  return value.toSignificantDigits(
    settings.display === "SCI" ? sciDigits(settings.digits ?? 4) : 10,
    Decimal.ROUND_HALF_UP
  );
}

export function factorial(n: Decimal, model?: ModelId): Decimal | null {
  if (!n.isInteger() || n.isNegative()) return null;
  const v = n.toNumber();
  if (v > (model === "fx-3650PII" ? 69 : 170)) return null;
  let result = D(1);
  for (let i = 2; i <= v; i++) result = result.mul(i);
  return result;
}

export function nPr(n: Decimal, r: Decimal, model?: ModelId): Decimal | null {
  if (
    !n.isInteger() ||
    !r.isInteger() ||
    n.isNegative() ||
    r.isNegative() ||
    r.gt(n)
  )
    return null;
  if (model === "fx-3650PII" && n.gte("1e10")) return null; // E-55
  const nn = n.toNumber();
  const rr = r.toNumber();
  let result = D(1);
  for (let i = 0; i < rr; i++) {
    result = result.mul(nn - i);
    if (model === "fx-3650PII" && result.gte("1e100")) return null;
  }
  return result;
}

export function nCr(n: Decimal, r: Decimal, model?: ModelId): Decimal | null {
  if (
    !n.isInteger() ||
    !r.isInteger() ||
    n.isNegative() ||
    r.isNegative() ||
    r.gt(n)
  )
    return null;
  if (model === "fx-3650PII" && n.gte("1e10")) return null;
  const nn = n.toNumber();
  let rr = r.toNumber();
  if (rr > nn - rr) rr = nn - rr;
  let result = D(1);
  let numerator = D(1);
  for (let i = 1; i <= rr; i++) {
    // E-55 explicitly requires n!/r! OR n!/(n-r)! < 1e100, not merely
    // that the final combination fit. Using min(r,n-r) chooses the smaller
    // numerator ratio. Checking it bounds native work before giant loops.
    if (model === "fx-3650PII") {
      numerator = numerator.mul(nn - i + 1);
      if (numerator.gte("1e100")) return null;
    }
    result = result.mul(nn - rr + i).div(i);
  }
  return result;
}

export function gcd(a: Decimal, b: Decimal): Decimal | null {
  if (!a.isInteger() || !b.isInteger()) return null;
  let x = a.abs();
  let y = b.abs();
  while (!y.isZero()) {
    const t = x.mod(y);
    x = y;
    y = t;
  }
  return x;
}

export function lcm(a: Decimal, b: Decimal): Decimal | null {
  const g = gcd(a, b);
  if (!g || g.isZero()) return null;
  return a.mul(b).abs().div(g);
}

export function intg(x: Decimal): Decimal {
  return x.floor();
}

export function int(x: Decimal): Decimal {
  return x.trunc();
}

/** Number of characters used by a program token (for byte estimates). */
export function digitCount(x: Decimal): number {
  return x.abs().toFixed().replace(".", "").replace("-", "").length;
}

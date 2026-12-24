import Decimal from "decimal.js";
import type { AngleUnit, BaseMode, DisplaySettings } from "./numeric";

export type CalculatorMode = "COMP" | "CMPLX" | "SD" | "REG" | "BASE" | "PROG";
export type ProgramSlot = "P1" | "P2" | "P3" | "P4";
export type ModelId = "fx-50FHII" | "fx-3650PII";
export type RegressionType = "LIN" | "LOG" | "EXP" | "PWR" | "INV" | "QUAD" | "ABEXP";

export interface ModelSpec {
  id: ModelId;
  name: string;
  shortName: string;
  programBytes: number;
  hasConstants: boolean;
  hasFormulas: boolean;
  hasCalculus: boolean;
  hasConstKey: boolean;
  color: "silver" | "graphite";
  accent: string;
  releaseNote: string;
}

export const MODELS: Record<ModelId, ModelSpec> = {
  "fx-50FHII": {
    id: "fx-50FHII",
    name: "CASIO fx-50FH II",
    shortName: "fx-50FH II",
    programBytes: 680,
    hasConstants: true,
    hasFormulas: true,
    hasCalculus: false,
    hasConstKey: true,
    color: "silver",
    accent: "#e85d1f",
    releaseNote: "H.K.E.A.A. APPROVED · 680 B · 40 常數 · 23 內置公式",
  },
  "fx-3650PII": {
    id: "fx-3650PII",
    name: "CASIO fx-3650P II",
    shortName: "fx-3650P II",
    programBytes: 390,
    hasConstants: false,
    hasFormulas: false,
    hasCalculus: true,
    hasConstKey: false,
    color: "graphite",
    accent: "#e85d1f",
    releaseNote: "H.K.E.A.A. APPROVED · 390 B · ∫dx / d/dx",
  },
};

export type Scalar =
  | { kind: "real"; value: Decimal }
  | { kind: "complex"; re: Decimal; im: Decimal };

export const real = (value: Decimal.Value): Scalar => ({ kind: "real", value: new Decimal(value) });
export const complex = (re: Decimal.Value, im: Decimal.Value): Scalar => ({
  kind: "complex",
  re: new Decimal(re),
  im: new Decimal(im),
});

export function isReal(s: Scalar): s is { kind: "real"; value: Decimal } {
  return s.kind === "real";
}

export function asReal(s: Scalar): Decimal {
  if (s.kind !== "real") throw new CalcError("Math ERROR");
  return s.value;
}

export function asComplex(s: Scalar): { re: Decimal; im: Decimal } {
  return s.kind === "complex" ? s : { re: s.value, im: new Decimal(0) };
}

export class CalcError extends Error {
  code: string;
  constructor(code: string, message?: string) {
    super(message ?? code);
    this.code = code;
    this.name = "CalcError";
  }
}

// ---------------------------------------------------------------------------
// Tokens
// ---------------------------------------------------------------------------

export type TokenType =
  | "num"
  | "var"
  | "const"
  | "op"
  | "func"
  | "postfix"
  | "lparen"
  | "rparen"
  | "comma"
  | "semicolon"
  | "colon"
  | "frac"
  | "cmd"
  | "newline"
  | "question"
  | "arrow"
  | "triangle"
  | "store"
  | "compare";

export interface Token {
  type: TokenType;
  /** Text shown on the LCD. */
  text: string;
  /** Canonical identifier used by the parser. */
  id?: string;
  /** Numeric literal value (kept as text for display). */
  value?: Decimal;
  /** Radix used when a BASE-mode literal was typed directly. */
  base?: number;
  /** True for a BASE-mode explicit-radix prefix such as d, h, b or o. */
  prefix?: boolean;
  /** Whether a function token was followed by an opening parenthesis. */
  paren?: boolean;
}

export const op = (text: string, id = text): Token => ({ type: "op", text, id });
export const num = (text: string, value: Decimal): Token => ({ type: "num", text, value });
export const variable = (name: string): Token => ({ type: "var", text: name, id: name });
export const func = (id: string, text?: string, paren?: boolean): Token => {
  const label = text ?? `${id}(`;
  return {
    type: "func",
    text: label,
    id,
    paren: paren ?? label.endsWith("("),
  };
};
export const postfix = (id: string, text: string): Token => ({ type: "postfix", text, id });
export const cmd = (id: string, text?: string): Token => ({ type: "cmd", text: text ?? id, id });

// ---------------------------------------------------------------------------
// Expression AST
// ---------------------------------------------------------------------------

export type Expr =
  | { type: "number"; value: Decimal; text: string }
  | { type: "variable"; name: string }
  | { type: "constant"; name: string }
  | { type: "unary"; operator: "-" | "+"; operand: Expr }
  | { type: "binary"; operator: string; left: Expr; right: Expr }
  | { type: "function"; name: string; args: Expr[] }
  | { type: "postfix"; operator: string; operand: Expr }
  | { type: "fraction"; whole?: Expr; numerator: Expr; denominator: Expr }
  | { type: "dms"; degrees: Expr; minutes?: Expr; seconds?: Expr };

export interface EvalContext {
  variables: Record<string, Scalar>;
  ans: Scalar;
  /** Exact model when running through the calculator UI. */
  model?: ModelId;
  display?: DisplaySettings;
  /** Successful statement-boundary commits, never expression-subtree commits. */
  onAns?: (value: Scalar) => void;
  onMemory?: (value: Scalar) => void;
  onStat?: (x: Scalar, y?: Scalar, freq?: Scalar) => void;
  statsPredict?: (name: string, input: Decimal) => Scalar;
  angle: AngleUnit;
  mode: CalculatorMode;
  base: BaseMode;
  random: () => number;
  /** Result of the last Pol()/Rec() call. */
  polar?: { r: Decimal; theta: Decimal };
  rectangular?: { x: Decimal; y: Decimal };
  /** Statistics values available in SD/REG. */
  stats?: StatsValues;
  /** True when executing a program (affects some display-only behaviour). */
  program?: boolean;
  /** Called by ClrMemory / ClrStat / ClrAll. */
  onClear?: (what: "memory" | "stat" | "all") => void;
  /** Called by Fix / Sci / Norm / Eng inside a program. */
  onSetup?: (what: string, value?: string | number) => void;
}

export interface StatsValues {
  n: number;
  sumX: Decimal;
  sumX2: Decimal;
  sumY?: Decimal;
  sumY2?: Decimal;
  sumXY?: Decimal;
  sumX2Y?: Decimal;
  sumX3?: Decimal;
  sumX4?: Decimal;
  meanX: Decimal;
  meanY?: Decimal;
  sx: Decimal;
  sy?: Decimal;
  sigmaX: Decimal;
  sigmaY?: Decimal;
  minX: Decimal;
  maxX: Decimal;
  minY?: Decimal;
  maxY?: Decimal;
  a?: Decimal;
  b?: Decimal;
  c?: Decimal;
  r?: Decimal;
  xHat?: Decimal;
  xHat2?: Decimal;
  yHat?: Decimal;
  q1?: Decimal;
  median?: Decimal;
  q3?: Decimal;
}

// ---------------------------------------------------------------------------
// Program AST
// ---------------------------------------------------------------------------

export type ProgramStatement =
  | { type: "assign"; target: string; expr: Expr; line: number; print?: boolean }
  | { type: "print"; expr: Expr; line: number }
  | { type: "expr"; expr: Expr; line: number }
  | { type: "memory"; expr?: Expr; subtract: boolean; line: number }
  | { type: "stat"; x: Expr; y?: Expr; freq?: Expr; line: number }
  | { type: "prompt"; target?: string; line: number }
  | { type: "lbl"; label: string; line: number }
  | { type: "goto"; label: string; line: number }
  | { type: "if"; condition: Expr; then: ProgramStatement[]; else?: ProgramStatement[]; line: number }
  | { type: "while"; condition: Expr; body: ProgramStatement[]; line: number }
  | { type: "for"; init: ProgramStatement; to: Expr; step?: Expr; body: ProgramStatement[]; line: number }
  | { type: "break"; line: number }
  | { type: "stop"; line: number }
  | { type: "clr"; what: "memory" | "stat" | "all"; line: number }
  | { type: "setup"; what: string; value?: string | number; line: number }
  | { type: "conditional"; condition: Expr; statement: ProgramStatement; line: number };

export interface Program {
  code: string;
  statements: ProgramStatement[];
  bytes: number;
  prompts: number;
}

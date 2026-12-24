import { func, op, postfix, variable, type Token } from "@/engine/types";

export type KeyAction =
  | { kind: "token"; token: Token }
  | { kind: "digit"; digit: string }
  | { kind: "dot" }
  | { kind: "exp" }
  | { kind: "text"; text: string }
  | { kind: "special"; name: string };

export interface KeyDef {
  id: string;
  main: string;
  shift?: string;
  alpha?: string;
  mainAction: KeyAction;
  shiftAction?: KeyAction;
  alphaAction?: KeyAction;
  tone?: "orange" | "dark" | "numeric" | "function";
}

const token = (t: Token): KeyAction => ({ kind: "token", token: t });
const special = (name: string): KeyAction => ({ kind: "special", name });
const digit = (d: string): KeyAction => ({ kind: "digit", digit: d });
const text = (t: string): KeyAction => ({ kind: "text", text: t });

export const KEYS: KeyDef[] = [
  { id: "shift", main: "SHIFT", mainAction: special("shift"), tone: "dark" },
  { id: "alpha", main: "ALPHA", mainAction: special("alpha"), tone: "dark" },
  { id: "up", main: "▲", mainAction: special("replayUp"), tone: "dark" },
  { id: "down", main: "▼", mainAction: special("replayDown"), tone: "dark" },
  { id: "left", main: "◀", mainAction: special("replayLeft"), tone: "dark" },
  { id: "right", main: "▶", mainAction: special("replayRight"), tone: "dark" },
  { id: "mode", main: "MODE", shift: "SETUP", mainAction: special("mode"), shiftAction: special("setup"), tone: "dark" },
  { id: "on", main: "ON", mainAction: special("on"), tone: "dark" },

  { id: "prog", main: "Prog", shift: "EXIT", mainAction: special("prog"), shiftAction: special("exit"), tone: "orange" },
  { id: "fmla", main: "FMLA", shift: "d/dx", mainAction: special("fmla"), shiftAction: special("derivative"), tone: "orange" },
  { id: "xinv", main: "x⁻¹", shift: "x!", mainAction: token(postfix("inv", "⁻¹")), shiftAction: token(postfix("fact", "!")), tone: "function" },
  { id: "xcube", main: "x³", shift: "∛", mainAction: token(postfix("cube", "³")), shiftAction: token(func("cbrt", "∛(")), tone: "function" },

  { id: "frac", main: "a b/c", shift: "d/c", mainAction: token({ type: "frac", text: "┘" }), shiftAction: special("fracToggle"), tone: "function" },
  { id: "sqrt", main: "√", shift: "x²", mainAction: token(func("sqrt", "√(")), shiftAction: token(postfix("square", "²")), tone: "function" },
  { id: "square", main: "x²", alpha: "DEC", mainAction: token(postfix("square", "²")), alphaAction: special("base:DEC"), tone: "function" },
  { id: "pow", main: "x^", shift: "x√", alpha: "HEX", mainAction: text("^("), shiftAction: token(func("root", "x√")), alphaAction: special("base:HEX"), tone: "function" },
  { id: "log", main: "log", shift: "10^x", alpha: "BIN", mainAction: token(func("log", "log(")), shiftAction: special("logic"), alphaAction: special("base:BIN"), tone: "function" },
  { id: "ln", main: "ln", shift: "e^x", alpha: "OCT", mainAction: token(func("ln", "ln(")), shiftAction: text("e^("), alphaAction: special("base:OCT"), tone: "function" },

  { id: "neg", main: "(−)", shift: "∠", alpha: "A", mainAction: token(op("-")), shiftAction: special("angleInput"), alphaAction: token(variable("A")), tone: "function" },
  { id: "dms", main: "° ' \"", alpha: "B", mainAction: token(postfix("deg", "°")), alphaAction: token(variable("B")), tone: "function" },
  { id: "hyp", main: "hyp", shift: "hyp⁻¹", alpha: "C", mainAction: special("hyp"), shiftAction: special("hyp"), alphaAction: token(variable("C")), tone: "function" },
  { id: "sin", main: "sin", shift: "sin⁻¹", alpha: "D", mainAction: token(func("sin", "sin(")), shiftAction: token(func("asin", "sin⁻¹(")), alphaAction: token(variable("D")), tone: "function" },
  { id: "cos", main: "cos", shift: "cos⁻¹", alpha: "E", mainAction: token(func("cos", "cos(")), shiftAction: token(func("acos", "cos⁻¹(")), alphaAction: token(variable("E")), tone: "function" },
  { id: "tan", main: "tan", shift: "tan⁻¹", alpha: "F", mainAction: token(func("tan", "tan(")), shiftAction: token(func("atan", "tan⁻¹(")), alphaAction: token(variable("F")), tone: "function" },

  { id: "rcl", main: "RCL", shift: "STO", mainAction: special("rcl"), shiftAction: special("sto"), tone: "function" },
  { id: "eng", main: "ENG", shift: "←", alpha: "i", mainAction: special("eng"), shiftAction: special("engBack"), alphaAction: token({ type: "const", text: "i", id: "i" }), tone: "function" },
  { id: "lparen", main: "(", shift: "%", mainAction: token({ type: "lparen", text: "(" }), shiftAction: special("shiftLparen"), tone: "function" },
  { id: "rparen", main: ")", shift: "Abs", alpha: "X", mainAction: token({ type: "rparen", text: ")" }), shiftAction: token(func("abs", "Abs(")), alphaAction: token(variable("X")), tone: "function" },
  { id: "comma", main: ",", shift: ";", alpha: "Y", mainAction: token({ type: "comma", text: "," }), shiftAction: special("shiftComma"), alphaAction: token(variable("Y")), tone: "function" },
  { id: "mplus", main: "M+", shift: "M−", alpha: "M", mainAction: special("mplus"), shiftAction: special("mminus"), alphaAction: token(variable("M")), tone: "function" },

  { id: "7", main: "7", shift: "CONST", mainAction: digit("7"), shiftAction: special("const"), tone: "numeric" },
  { id: "8", main: "8", shift: "CONV", mainAction: digit("8"), shiftAction: special("conv"), tone: "numeric" },
  { id: "9", main: "9", shift: "CLR", mainAction: digit("9"), shiftAction: special("clr"), tone: "numeric" },
  { id: "del", main: "DEL", shift: "INS", mainAction: special("backspace"), shiftAction: special("insertModeToggle"), tone: "numeric" },
  { id: "ac", main: "AC", shift: "OFF", mainAction: special("ac"), shiftAction: special("off"), tone: "numeric" },

  { id: "4", main: "4", mainAction: digit("4"), tone: "numeric" },
  { id: "5", main: "5", mainAction: digit("5"), tone: "numeric" },
  { id: "6", main: "6", mainAction: digit("6"), tone: "numeric" },
  { id: "mul", main: "×", shift: "nPr", mainAction: token(op("×")), shiftAction: token(func("nPr", "P")), tone: "numeric" },
  { id: "div", main: "÷", shift: "nCr", mainAction: token(op("÷")), shiftAction: token(func("nCr", "C")), tone: "numeric" },

  { id: "1", main: "1", shift: "S-SUM", mainAction: digit("1"), shiftAction: special("statSum"), tone: "numeric" },
  { id: "2", main: "2", shift: "S-VAR", mainAction: digit("2"), shiftAction: special("statVar"), tone: "numeric" },
  { id: "3", main: "3", shift: "P-CMD", mainAction: digit("3"), shiftAction: special("pcmd"), tone: "numeric" },
  { id: "add", main: "+", shift: "Pol", alpha: "r∠θ", mainAction: token(op("+")), shiftAction: token(func("pol", "Pol(")), alphaAction: special("toPolar"), tone: "numeric" },
  { id: "sub", main: "−", shift: "Rec", alpha: "a+bi", mainAction: token(op("-")), shiftAction: token(func("rec", "Rec(")), alphaAction: special("toRect"), tone: "numeric" },

  { id: "0", main: "0", shift: "Rnd", mainAction: digit("0"), shiftAction: token(func("rnd", "Rnd(")), tone: "numeric" },
  { id: "dot", main: "·", shift: "Ran#", mainAction: { kind: "dot" }, shiftAction: token(func("ran", "Ran#")), tone: "numeric" },
  { id: "exp", main: "EXP", shift: "π", mainAction: { kind: "exp" }, shiftAction: token({ type: "const", text: "π", id: "pi" }), tone: "numeric" },
  { id: "ans", main: "Ans", shift: "DRG▶", mainAction: token(variable("Ans")), shiftAction: special("drg"), tone: "numeric" },
  { id: "exe", main: "EXE", shift: "Re⇔Im", mainAction: special("exe"), shiftAction: special("shiftExe"), tone: "numeric" },
];

export const KEY_BY_ID = new Map(KEYS.map((k) => [k.id, k]));

/** Physical keyboard mapping: '=' & 'Enter' both trigger EXE, plus CalcX shortcuts. */
export const KEYBOARD_MAP: Record<string, string> = {
  Enter: "exe",
  "=": "exe",
  "+": "add",
  "-": "sub",
  "−": "sub",
  "*": "mul",
  "×": "mul",
  "/": "div",
  "÷": "div",
  ".": "dot",
  ",": "comma",
  "(": "lparen",
  ")": "rparen",
  "^": "pow",
  "%": "lparen", // SHIFT + (
  "!": "xinv", // SHIFT + x⁻¹
  ";": "comma", // SHIFT + ,
  "?": "fmla",
  Backspace: "del",
  Delete: "del",
  Escape: "ac",
  " ": "shift",
  ArrowUp: "up",
  ArrowDown: "down",
  ArrowLeft: "left",
  ArrowRight: "right",
  F1: "mode",
  F2: "prog",
  F3: "fmla",
  e: "exp",
  E: "exp",
  s: "sin",
  c: "cos",
  t: "tan",
  l: "log",
  n: "ln",
  r: "sqrt",
  x: "square",
  q: "square",
  b: "frac",
  k: "frac",
  a: "ans",
  m: "mplus",
  v: "alpha",
  g: "prog",
  o: "mode",
  f: "fmla",
  h: "hyp",
  _: "neg",
};

/** Uppercase letters are the red ALPHA variables on the faceplate. */
export const VARIABLE_KEYBOARD_MAP: Record<string, string> = {
  A: "neg",
  B: "dms",
  C: "hyp",
  D: "sin",
  E: "cos",
  F: "tan",
  X: "rparen",
  Y: "comma",
  M: "mplus",
};

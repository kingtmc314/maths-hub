import Decimal from "decimal.js";
import {
  CalcError,
  type CalculatorMode,
  type ModelId,
  type Token,
} from "./types";
import { assertNativeFunctionSupported, type BaseMode } from "./numeric";

interface AliasDef {
  alias: string;
  token: Token;
}

/** Function catalogue. `paren` is filled by the tokenizer when a "(" follows. */
const FUNCTION_ALIASES: Array<{
  aliases: string[];
  id: string;
  display: string;
}> = [
  {
    aliases: ["arcsin", "asin", "sin^-1", "sin⁻¹"],
    id: "asin",
    display: "sin⁻¹(",
  },
  {
    aliases: ["arccos", "acos", "cos^-1", "cos⁻¹"],
    id: "acos",
    display: "cos⁻¹(",
  },
  {
    aliases: ["arctan", "atan", "tan^-1", "tan⁻¹"],
    id: "atan",
    display: "tan⁻¹(",
  },
  { aliases: ["asinh", "arsinh", "sinh^-1"], id: "asinh", display: "sinh⁻¹(" },
  { aliases: ["acosh", "arcosh", "cosh^-1"], id: "acosh", display: "cosh⁻¹(" },
  { aliases: ["atanh", "artanh", "tanh^-1"], id: "atanh", display: "tanh⁻¹(" },
  { aliases: ["sinh"], id: "sinh", display: "sinh(" },
  { aliases: ["cosh"], id: "cosh", display: "cosh(" },
  { aliases: ["tanh"], id: "tanh", display: "tanh(" },
  { aliases: ["sin"], id: "sin", display: "sin(" },
  { aliases: ["cos"], id: "cos", display: "cos(" },
  { aliases: ["tan"], id: "tan", display: "tan(" },
  { aliases: ["log"], id: "log", display: "log(" },
  { aliases: ["lg"], id: "log", display: "log(" },
  { aliases: ["ln"], id: "ln", display: "ln(" },
  { aliases: ["√", "sqrt"], id: "sqrt", display: "√(" },
  { aliases: ["∛", "cbrt"], id: "cbrt", display: "∛(" },
  { aliases: ["x√", "nroot"], id: "root", display: "x√" },
  { aliases: ["abs"], id: "abs", display: "Abs(" },
  { aliases: ["pol"], id: "pol", display: "Pol(" },
  { aliases: ["rec"], id: "rec", display: "Rec(" },
  { aliases: ["rnd"], id: "rnd", display: "Rnd(" },
  { aliases: ["ran#", "random"], id: "ran", display: "Ran#" },
  { aliases: ["ranint#"], id: "ranint", display: "RanInt#(" },
  { aliases: ["intg"], id: "intg", display: "Intg(" },
  { aliases: ["int"], id: "int", display: "Int(" },
  { aliases: ["gcd"], id: "gcd", display: "GCD(" },
  { aliases: ["lcm"], id: "lcm", display: "LCM(" },
  { aliases: ["npr"], id: "nPr", display: "P" },
  { aliases: ["ncr"], id: "nCr", display: "C" },
  { aliases: ["conjg", "conj"], id: "conjg", display: "Conjg(" },
  { aliases: ["arg"], id: "arg", display: "Arg(" },
  { aliases: ["rep"], id: "rep", display: "ReP(" },
  { aliases: ["imp"], id: "imp", display: "ImP(" },
  { aliases: ["not"], id: "not", display: "Not(" },
  { aliases: ["neg"], id: "neg", display: "Neg(" },
  { aliases: ["det"], id: "det", display: "Det(" },
  { aliases: ["trn"], id: "trn", display: "Trn(" },
  { aliases: ["min"], id: "min", display: "Min(" },
  { aliases: ["max"], id: "max", display: "Max(" },
  { aliases: ["∫", "integral"], id: "integral", display: "∫(" },
  { aliases: ["d/dx", "derive"], id: "derivative", display: "d/dx(" },
  { aliases: ["mean"], id: "mean", display: "Mean(" },
  { aliases: ["sum"], id: "sum", display: "Sum(" },
  { aliases: ["yhat", "ŷ"], id: "stat.yHat", display: "ŷ" },
  { aliases: ["xhat2", "x̂2"], id: "stat.xHat2", display: "x̂2" },
  { aliases: ["xhat1", "x̂1"], id: "stat.xHat1", display: "x̂1" },
  { aliases: ["xhat", "x̂"], id: "stat.xHat", display: "x̂" },
];

const PROGRAM_COMMANDS = [
  "ClrMemory",
  "ClrStat",
  "ClrAll",
  "WhileEnd",
  "IfEnd",
  "If",
  "While",
  "Then",
  "Else",
  "For",
  "To",
  "Step",
  "Next",
  "Break",
  "Stop",
  "Goto",
  "Lbl",
  "Deg",
  "Rad",
  "Gra",
  "Fix",
  "Sci",
  "Norm",
  "Eng",
  "Isz",
  "Dsz",
  "Rtn",
  "Dec",
  "Hex",
  "Bin",
  "Oct",
  "FreqOn",
  "FreqOff",
  "DT",
  "M+",
  "M-",
];

const CONSTANT_ALIASES: Array<{ alias: string; token: Token }> = [
  { alias: "Ans", token: { type: "var", text: "Ans", id: "Ans" } },
  { alias: "π", token: { type: "const", text: "π", id: "pi" } },
  { alias: "pi", token: { type: "const", text: "π", id: "pi" } },
  { alias: "e", token: { type: "const", text: "e", id: "e" } },
  { alias: "i", token: { type: "const", text: "i", id: "i" } },
];

const LOGIC_OPERATORS = ["Xnor", "And", "Xor", "Or"];

const SUPERSCRIPTS: Record<string, string> = {
  "⁰": "0",
  "¹": "1",
  "²": "2",
  "³": "3",
  "⁴": "4",
  "⁵": "5",
  "⁶": "6",
  "⁷": "7",
  "⁸": "8",
  "⁹": "9",
  "⁻": "-",
};

function normalizeSuperscripts(text: string): string {
  return text.replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹⁻]+/g, m => {
    // These are distinct calculator operations, not general powers (CMPLX).
    if (m === "²" || m === "³" || m === "⁻¹") return m;
    let out = "";
    for (const ch of m) out += SUPERSCRIPTS[ch] ?? ch;
    return `^${out}`;
  });
}

function preprocess(input: string): string {
  let text = input
    .replace(/\u00a0/g, " ")
    .replace(/[−–—]/g, "-")
    .replace(/[＊✕]/g, "×")
    .replace(/\//g, "÷")
    .replace(/<=/g, "≤")
    .replace(/>=/g, "≥")
    .replace(/!=/g, "≠")
    .replace(/=>/g, "⇒")
    .replace(/->/g, "→")
    .replace(/<>/g, "≠")
    .replace(/EXP/gi, "ᴇ")
    .replace(/\*\*/g, "^")
    .replace(/\*/g, "×");
  // Do not let the generic "/" replacement break d/dx, which was already
  // tokenized by alias matching. Restore the canonical spelling.
  text = text.replace(/d÷dx/gi, "d/dx");
  text = text.replace(/arcsin/gi, "asin");
  text = text.replace(/arccos/gi, "acos");
  text = text.replace(/arctan/gi, "atan");
  text = text.replace(/sin\^-1/gi, "asin");
  text = text.replace(/cos\^-1/gi, "acos");
  text = text.replace(/tan\^-1/gi, "atan");
  text = text.replace(/sin⁻¹/g, "asin");
  text = text.replace(/cos⁻¹/g, "acos");
  text = text.replace(/tan⁻¹/g, "atan");
  return normalizeSuperscripts(text);
}

export interface TokenizeOptions {
  program?: boolean;
  model?: ModelId;
  mode?: CalculatorMode;
  base?: BaseMode;
}

export function tokenize(
  rawInput: string,
  options: TokenizeOptions = {}
): Token[] {
  const input = preprocess(rawInput);
  const tokens: Token[] = [];
  const isBase =
    options.mode === "BASE" ||
    (options.mode === undefined && options.base !== undefined);
  let i = 0;

  const pushFunction = (id: string, display: string, aliasLength: number) => {
    // A program or explicit run-mode request is a capability-validation
    // boundary (Studio). Model-only expression lexing retains the existing
    // token-producing contract; evaluation and physical-key validation still
    // gate it. In particular, callers that keep old tokens on a lexical error
    // must not accidentally re-execute the previous expression.
    if (options.program || options.mode !== undefined)
      assertNativeFunctionSupported(id, options.model, options.mode);
    i += aliasLength;
    let j = i;
    while (j < input.length && input[j] === " ") j++;
    // Infix x√ must leave its right-hand grouping parenthesis untouched.
    const infixRoot =
      id === "root" &&
      aliasLength === 2 &&
      ["num", "var", "const", "postfix", "rparen"].includes(
        tokens.at(-1)?.type ?? ""
      );
    const paren = input[j] === "(" && !infixRoot;
    tokens.push({ type: "func", text: display, id, paren });
    if (paren) {
      // Consume the opening parenthesis; the parser expects it as part of the
      // function application and will consume the matching close.
      i = j + 1;
    }
  };

  while (i < input.length) {
    const ch = input[i];
    if (ch === " " || ch === "\t") {
      i++;
      continue;
    }
    if (ch === "\n" || ch === ";") {
      tokens.push(
        ch === ";"
          ? { type: "semicolon", text: ";" }
          : { type: "colon", text: ":", id: ":" }
      );
      i++;
      continue;
    }
    // Prefix values are explicit-radix literals. Leave decoding until BASE
    // evaluation so commands can change the default radix during a program.
    if (isBase) {
      const prefix = input.slice(i).match(/^[dhbo](?:[+-])?[0-9A-F]+/);
      if (prefix) {
        tokens.push({
          type: "num",
          text: prefix[0],
          value: new Decimal(0),
          prefix: true,
        });
        i += prefix[0].length;
        continue;
      }
      if (ch === ".") throw new CalcError("Syntax ERROR");
      if (/[0-9]/.test(ch)) {
        const match = input.slice(i).match(/^[0-9][0-9A-F]*/)!;
        tokens.push({
          type: "num",
          text: match[0],
          value: /^[0-9]+$/.test(match[0])
            ? new Decimal(match[0])
            : new Decimal(0),
        });
        i += match[0].length;
        continue;
      }
      if (!options.program && options.base === "HEX" && /[A-F]/.test(ch)) {
        const match = input.slice(i).match(/^[A-F][0-9A-F]*/)!;
        tokens.push({ type: "num", text: match[0], value: new Decimal(0) });
        i += match[0].length;
        continue;
      }
    }
    // Numbers -----------------------------------------------------------------
    if (/[0-9.]/.test(ch)) {
      let j = i;
      let seenDot = false;
      while (j < input.length) {
        const c = input[j];
        if (/[0-9]/.test(c)) {
          j++;
        } else if (c === "." && !seenDot) {
          seenDot = true;
          j++;
        } else {
          break;
        }
      }
      let text = input.slice(i, j);
      if (text === ".") throw new CalcError("Syntax ERROR");
      let value = new Decimal(text);
      // Keyboard-style scientific notation: 1.2E3 or 1.2e-3.
      if (j < input.length && (input[j] === "E" || input[j] === "e")) {
        const m = input.slice(j + 1).match(/^[+-]?[0-9]+/);
        if (m) {
          const exp = Number(m[0]);
          value = value.mul(new Decimal(10).pow(exp));
          tokens.push({ type: "num", text: `${text}×10^${exp}`, value });
          i = j + 1 + m[0].length;
          continue;
        }
      }
      // Scientific notation typed as 1.2E3 or 1.2×10^3.
      if (input.slice(j, j + 3).toUpperCase() === "×10") {
        const rest = input.slice(j + 3);
        const m = rest.match(/^\^(-?[0-9]+)/);
        if (m) {
          const exp = Number(m[1]);
          value = value.mul(new Decimal(10).pow(exp));
          tokens.push({ type: "num", text: `${text}×10^${exp}`, value });
          i = j + 3 + m[0].length;
          continue;
        }
      }
      tokens.push({ type: "num", text, value });
      i = j;
      continue;
    }
    // Function aliases ---------------------------------------------------------
    let matched = false;
    const upper = input.toUpperCase();
    // Program commands must win over function/constant names (e.g. Else vs e).
    if (options.program) {
      const cmds = [...PROGRAM_COMMANDS].sort((a, b) => b.length - a.length);
      for (const c of cmds) {
        if (upper.startsWith(c.toUpperCase(), i)) {
          // Native M+/M− is a statement modifier. Do not steal arithmetic
          // with memory variable M, e.g. M+1, M-X, or (M+B).
          if (c === "M+" || c === "M-") {
            const following = input.slice(i + c.length).replace(/^[ \t]*/, "");
            if (following && !/^[;:\n◢]/.test(following)) continue;
          }
          tokens.push({ type: "cmd", text: c, id: c });
          i += c.length;
          matched = true;
          break;
        }
      }
      if (matched) continue;
    }
    // Logic operators (word tokens) -------------------------------------------
    for (const logic of LOGIC_OPERATORS) {
      if (upper.startsWith(logic.toUpperCase(), i)) {
        tokens.push({ type: "op", text: logic, id: logic });
        i += logic.length;
        matched = true;
        break;
      }
    }
    if (matched) continue;
    const candidates: Array<{ alias: string; id: string; display: string }> =
      [];
    for (const f of FUNCTION_ALIASES) {
      for (const alias of f.aliases) {
        candidates.push({ alias, id: f.id, display: f.display });
      }
    }
    candidates.sort((a, b) => b.alias.length - a.alias.length);
    for (const c of candidates) {
      if (upper.startsWith(c.alias.toUpperCase(), i)) {
        // Avoid matching the "e" in EXP as a constant; EXP was preprocessed.
        pushFunction(c.id, c.display, c.alias.length);
        matched = true;
        break;
      }
    }
    if (matched) continue;

    // Constants ---------------------------------------------------------------
    for (const c of CONSTANT_ALIASES) {
      // Casio uses uppercase E for the memory variable and lowercase e for
      // Euler's number. Keep the two distinct when the source is uppercase.
      if (c.alias === "e" && ch === "E") continue;
      if (upper.startsWith(c.alias.toUpperCase(), i)) {
        tokens.push({ ...c.token });
        i += c.alias.length;
        matched = true;
        break;
      }
    }
    if (matched) continue;

    // Variables ---------------------------------------------------------------
    if (/[A-Za-z]/.test(ch)) {
      const name = ch.toUpperCase();
      if (/^[A-Z]$/.test(name)) {
        if (
          name === "A" ||
          name === "B" ||
          name === "C" ||
          name === "D" ||
          name === "E" ||
          name === "F" ||
          name === "X" ||
          name === "Y" ||
          name === "M"
        ) {
          if (options.model === "fx-3650PII" && (name === "E" || name === "F"))
            throw new CalcError("Syntax ERROR");
          tokens.push({ type: "var", text: name, id: name });
          i++;
          continue;
        }
      }
      // Unknown identifiers are treated as syntax errors rather than silently
      // becoming variables; this catches typos such as "sinn".
      throw new CalcError(
        "Syntax ERROR",
        `Unknown token at ${i}: ${input.slice(i, i + 6)}`
      );
    }

    // Symbols -----------------------------------------------------------------
    const two = input.slice(i, i + 2);
    if (two === "⁻¹") {
      tokens.push({ type: "postfix", text: "⁻¹", id: "inv" });
      i += 2;
      continue;
    }
    switch (ch) {
      case "+":
      case "-":
      case "×":
      case "÷":
      case "^":
      case "=":
      case "<":
      case ">":
      case "≤":
      case "≥":
      case "≠":
        tokens.push({ type: "op", text: ch, id: ch });
        i++;
        continue;
      case "(":
        tokens.push({ type: "lparen", text: "(" });
        i++;
        continue;
      case ")":
        tokens.push({ type: "rparen", text: ")" });
        i++;
        continue;
      case ",":
        tokens.push({ type: "comma", text: "," });
        i++;
        continue;
      case ":":
        tokens.push({ type: "colon", text: ":" });
        i++;
        continue;
      case "?":
        tokens.push({ type: "question", text: "?" });
        i++;
        continue;
      case "◢":
        tokens.push({ type: "triangle", text: "◢" });
        i++;
        continue;
      case "→":
        tokens.push({ type: "store", text: "→" });
        i++;
        continue;
      case "⌐":
      case "┘":
        tokens.push({ type: "frac", text: "┘" });
        i++;
        continue;
      case "ᴇ":
        tokens.push({ type: "op", text: "ᴇ", id: "ᴇ" });
        i++;
        continue;
      case "²":
        tokens.push({ type: "postfix", text: "²", id: "square" });
        i++;
        continue;
      case "³":
        tokens.push({ type: "postfix", text: "³", id: "cube" });
        i++;
        continue;
      case "!":
        tokens.push({ type: "postfix", text: "!", id: "fact" });
        i++;
        continue;
      case "%":
        tokens.push({ type: "postfix", text: "%", id: "percent" });
        i++;
        continue;
      case "°":
        tokens.push({ type: "postfix", text: "°", id: "deg" });
        i++;
        continue;
      case "ʳ":
        tokens.push({ type: "postfix", text: "ʳ", id: "rad" });
        i++;
        continue;
      case "ᵍ":
        tokens.push({ type: "postfix", text: "ᵍ", id: "gra" });
        i++;
        continue;
      case "'":
        tokens.push({ type: "postfix", text: "°", id: "min" });
        i++;
        continue;
      case '"':
        tokens.push({ type: "postfix", text: "°", id: "sec" });
        i++;
        continue;
      case "∠":
        tokens.push({ type: "op", text: "∠", id: "angle" });
        i++;
        continue;
      case "⇒":
        tokens.push({ type: "op", text: "⇒", id: "⇒" });
        i++;
        continue;
      default:
        throw new CalcError("Syntax ERROR", `Unexpected character: ${ch}`);
    }
  }
  return tokens;
}

export function tokensToText(tokens: Token[]): string {
  return tokens.map(t => t.text).join("");
}

export function numberToken(value: Decimal, text?: string): Token {
  return { type: "num", text: text ?? value.toFixed(), value };
}

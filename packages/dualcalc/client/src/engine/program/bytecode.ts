import type { ProgramStatement, Token } from "../types";

/**
 * Approximate program capacity only: the complete exact-model token-byte table
 * has not been verified. Counting decimal points matches the official 3650
 * ?→A:A×2.54 = 010 fixture, but does not certify other token costs, labels,
 * slot overhead, or whether a program fits on physical hardware.
 */
export function estimateTokenBytes(tokens: Token[]): number {
  let bytes = 0;
  for (const t of tokens) {
    switch (t.type) {
      case "num": {
        const text = t.text;
        if (text.includes("×10^")) {
          const [mantissa, exp] = text.split("×10^");
          bytes += mantissa.length + 2 + exp.length;
        } else {
          bytes += text.length;
        }
        break;
      }
      case "var":
      case "const":
        bytes += 1;
        break;
      case "op":
        bytes +=
          t.id === "And" || t.id === "Or" || t.id === "Xor" || t.id === "Xnor"
            ? 2
            : 1;
        break;
      case "func":
        bytes += 2;
        break;
      case "postfix":
        bytes += 1;
        break;
      case "lparen":
      case "rparen":
      case "comma":
      case "semicolon":
      case "colon":
      case "newline":
      case "frac":
      case "question":
      case "store":
      case "triangle":
        bytes += 1;
        break;
      case "cmd": {
        const id = t.id ?? "";
        if (id === "Lbl" || id === "Goto") bytes += 2;
        else if (id === "Deg" || id === "Rad" || id === "Gra" || id === "Eng")
          bytes += 1;
        else if (id === "Fix" || id === "Sci" || id === "Norm") bytes += 2;
        else bytes += 2;
        break;
      }
      default:
        break;
    }
  }
  return bytes;
}

export function countPrompts(statements: ProgramStatement[]): number {
  let count = 0;
  const walk = (list: ProgramStatement[]) => {
    for (const s of list) {
      if (s.type === "prompt") count++;
      if (s.type === "if") {
        walk(s.then);
        if (s.else) walk(s.else);
      }
      if (s.type === "while") walk(s.body);
      if (s.type === "for") walk(s.body);
      if (s.type === "conditional") walk([s.statement]);
    }
  };
  walk(statements);
  return count;
}

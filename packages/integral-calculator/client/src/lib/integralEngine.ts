import { derivative, parse, simplify, fraction, type MathNode } from "mathjs";
import { exactSimplify } from "./exactMath";

export type IntegralStatus = "ok" | "unsupported" | "invalid";

export interface IntegralResult {
  input: string;
  normalized: string;
  status: IntegralStatus;
  integrandLatex: string;
  answerLatex?: string;
  antiderivative?: string;
  method: string;
  methodZh: string;
  stepsLatex: string[];
  hintEn?: string;
  hintZh?: string;
  variable?: string;
  variableLatex?: string;
  /** Total integrations by parts in the successful derivation (at most two). */
  partsCost?: number;
}

export interface DefiniteIntegralResult {
  input: string;
  normalized: string;
  lower: string;
  upper: string;
  lowerLatex: string;
  upperLatex: string;
  status: IntegralStatus;
  integrandLatex: string;
  antiderivativeLatex?: string;
  valueExpr?: string;
  valueLatex?: string;
  method: string;
  methodZh: string;
  stepsLatex: string[];
  hintEn?: string;
  hintZh?: string;
  variable?: string;
  variableLatex?: string;
  indefinite?: IntegralResult;
  partsCost?: number;
  numericValue?: number;
}

interface Integrated {
  expr: string;
  method: string;
  methodZh: string;
  steps: string[];
  exactLatex?: string;
  partsCost?: number;
}

interface IntegrationContext {
  variable: string;
  depth: number;
  partsUsed?: number;
  /** Variables already in use by outer substitutions; do not shadow them. */
  reservedVariables?: string[];
}

class UnsupportedIntegral extends Error {
  hintEn: string;
  hintZh: string;
  constructor(hintEn: string, hintZh: string) {
    super(hintEn);
    this.hintEn = hintEn;
    this.hintZh = hintZh;
  }
}

type AnyNode = MathNode;

const SAMPLE_POINTS = [-2, -1, 0.5, 1, 2, 3, 5];
const GREEK_LOWER = "αβγδεζηθικλμνξοπρστυφχψω";
const CONSTANT_SYMBOLS = new Set(["e", "i", "pi", "Infinity", "NaN"]);
const FUNCTION_NAMES = new Set([
  "sin",
  "cos",
  "tan",
  "sec",
  "csc",
  "cot",
  "asin",
  "acos",
  "atan",
  "sinh",
  "cosh",
  "tanh",
  "sqrt",
  "cbrt",
  "log",
  "ln",
  "exp",
  "abs",
]);

const GREEK_LATEX: Record<string, string> = {
  α: "\\alpha",
  β: "\\beta",
  γ: "\\gamma",
  δ: "\\delta",
  ε: "\\varepsilon",
  ζ: "\\zeta",
  η: "\\eta",
  θ: "\\theta",
  ι: "\\iota",
  κ: "\\kappa",
  λ: "\\lambda",
  μ: "\\mu",
  ν: "\\nu",
  ξ: "\\xi",
  ο: "o",
  π: "\\pi",
  ρ: "\\rho",
  σ: "\\sigma",
  τ: "\\tau",
  υ: "\\upsilon",
  φ: "\\phi",
  χ: "\\chi",
  ψ: "\\psi",
  ω: "\\omega",
  theta: "\\theta",
  phi: "\\phi",
  alpha: "\\alpha",
  beta: "\\beta",
  gamma: "\\gamma",
  lambda: "\\lambda",
  mu: "\\mu",
  pi: "\\pi",
};

function hasTopLevelComma(text: string): boolean {
  let depth = 0;
  for (const ch of text) {
    if (ch === "(") depth++;
    else if (ch === ")") depth--;
    else if (ch === "," && depth === 0) return true;
  }
  return false;
}

function findMatchingParen(text: string, openIndex: number): number {
  let depth = 0;
  for (let i = openIndex; i < text.length; i++) {
    const ch = text[i];
    if (ch === "(") depth++;
    else if (ch === ")") {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

function convertLogNotation(input: string): string {
  let out = "";
  for (let i = 0; i < input.length; i++) {
    const lower = input.slice(i).toLowerCase();
    const prev = i > 0 ? input[i - 1] : "";
    const startsName = !/[A-Za-z0-9_]/.test(prev);

    // Handle log10(...) and log2(...) BEFORE generic log(...) and BEFORE preprocess regex!
    const baseNumLog = startsName
      ? input.slice(i).match(/^log(10|2)\s*\(/i)
      : null;
    if (baseNumLog) {
      const openIndex = i + baseNumLog[0].lastIndexOf("(");
      const closeIndex = findMatchingParen(input, openIndex);
      if (closeIndex >= 0) {
        const inside = convertLogNotation(input.slice(openIndex + 1, closeIndex));
        out += `log(${inside},${baseNumLog[1]})`;
        i = closeIndex;
        continue;
      }
    }

    const subscriptLog = startsName
      ? input.slice(i).match(/^log_\{?([A-Za-z0-9.]+)\}?\s*\(/i)
      : null;
    if (subscriptLog) {
      const openIndex = i + subscriptLog[0].lastIndexOf("(");
      const closeIndex = findMatchingParen(input, openIndex);
      if (closeIndex >= 0) {
        const inside = convertLogNotation(
          input.slice(openIndex + 1, closeIndex)
        );
        out += `log(${inside},${subscriptLog[1]})`;
        i = closeIndex;
        continue;
      }
    }
    const isLn =
      startsName && lower.startsWith("ln") && /^\s*\(/.test(input.slice(i + 2));
    const isLog =
      startsName &&
      lower.startsWith("log") &&
      /^\s*\(/.test(input.slice(i + 3));
    if (!isLn && !isLog) {
      out += input[i];
      continue;
    }

    const nameLength = isLn ? 2 : 3;
    const afterName = i + nameLength;
    const openOffset = input.slice(afterName).search(/\(/);
    const openIndex = afterName + openOffset;
    const closeIndex = findMatchingParen(input, openIndex);
    if (openOffset < 0 || closeIndex < 0) {
      out += input[i];
      continue;
    }

    const inside = convertLogNotation(input.slice(openIndex + 1, closeIndex));
    if (isLn) out += `log(${inside})`;
    else
      out += hasTopLevelComma(inside) ? `log(${inside})` : `log(${inside},10)`;
    i = closeIndex;
  }
  return out;
}

export function preprocess(input: string): string {
  const letters = `A-Za-z${GREEK_LOWER}`;
  const cleaned = input
    .trim()
    .replace(/\u2212|–|—/g, "-")
    .replace(/×|·|⋅/g, "*")
    .replace(/÷/g, "/")
    .replace(/²/g, "^2")
    .replace(/³/g, "^3")
    .replace(/⁴/g, "^4")
    .replace(/√\s*\(/g, "sqrt(")
    .replace(/∛\s*\(/g, "cbrt(")
    .replace(/\barcsin\b/gi, "asin")
    .replace(/\barccos\b/gi, "acos")
    .replace(/\barctan\b/gi, "atan")
    .replace(/∞/g, "Infinity")
    .replace(/\binf\b/gi, "Infinity");
  return convertLogNotation(cleaned)
    .replace(/\be\s*\^\s*\(/gi, "exp(")
    .replace(new RegExp(`(\\d)([${letters}])`, "g"), "$1*$2")
    .replace(new RegExp(`([${GREEK_LOWER}])(\\d)`, "g"), "$1*$2")
    .replace(/([a-zA-Z]+)(\d+)/g, (match, word, digits) => {
      if (word === "log" && (digits === "10" || digits === "2")) return match;
      if (FUNCTION_NAMES.has(word)) return match;
      if (word.length === 1) return `${word}*${digits}`;
      return match;
    })
    .replace(new RegExp(`\\)\\s*([${letters}]|\\d)`, "g"), ")*$1")
    .replace(/(\d)\s*\(/g, "$1*(")
    .replace(new RegExp(`([${GREEK_LOWER}])\\s*\\(`, "g"), "$1*(")
    .replace(/\s+/g, "");
}

function formatCommonLogTex(tex: string): string {
  return tex.replace(
    /\\log_\{10\}\\left\((.*?)\\right\)/g,
    "\\log\\left($1\\right)"
  );
}

function formatFunctionPowerTex(tex: string): string {
  return tex.replace(
    /\{(\\(?:sin|cos|tan|sec|csc|cot|sinh|cosh|tanh)\\left\(((?:(?!\\right).)*?)\\right\))\}\^\{([^{}]+)\}/g,
    (_match, fnWithArg: string, arg: string, power: string) => {
      const fn =
        fnWithArg.match(/^(\\(?:sin|cos|tan|sec|csc|cot|sinh|cosh|tanh))/)?.[1] ??
        "";
      return `${fn}^{${power}}\\left(${arg}\\right)`;
    }
  );
}

function isNumericFactorNode(n: any): boolean {
  const u = n?.type === "ParenthesisNode" ? n.content : n;
  if (!u) return false;
  if (u.type === "ConstantNode") return true;
  if (u.type === "OperatorNode" && u.op === "-" && u.args.length === 1) {
    return isNumericFactorNode(u.args[0]);
  }
  if (u.type === "OperatorNode" && u.op === "/") {
    return isNumericFactorNode(u.args[0]) && isNumericFactorNode(u.args[1]);
  }
  return false;
}

function prepareAstForLatex(node: any): any {
  return node.transform((n: any) => {
    // Render exp(u) as e^{u}
    if (n.type === "FunctionNode" && n.fn?.name === "exp" && n.args?.length === 1) {
      return parse(`e^(${n.args[0].toString()})`);
    }
    // Put numeric constants/fractions FIRST in products: x^2 * 3 -> 3 * x^2
    if (n.type === "OperatorNode" && n.op === "*" && n.args?.length === 2) {
      const [left, right] = n.args;
      if (!isNumericFactorNode(left) && isNumericFactorNode(right)) {
        const cloned = n.clone();
        cloned.args = [right, left];
        return cloned;
      }
    }
    return n;
  });
}

function toLatex(expr: string): string {
  try {
    if (expr === "Infinity") return "\\infty";
    if (expr === "-Infinity") return "-\\infty";
    const ast = prepareAstForLatex(parse(expr));
    let tex = formatFunctionPowerTex(
      formatCommonLogTex(ast.toTex({ parenthesis: "auto", implicit: "hide" }))
    );
    tex = tex
      .replace(/\\mathrm\{e\}/g, "e")
      .replace(/\\cdot\s*\{\s*e\s*\}\^/g, " e^")
      .replace(/\{\s*e\s*\}\^/g, "e^")
      .replace(/\\operatorname\{cbrt\}\\left\((.*?)\\right\)/g, "\\sqrt[3]{$1}")
      .replace(/\\mathrm\{cbrt\}\\left\((.*?)\\right\)/g, "\\sqrt[3]{$1}")
      .replace(/\\infty/g, "\\infty")
      .replace(/\+\s*\\frac\{-([^{}+-]+)\}\{([^{}]+)\}/g, "-\\frac{$1}{$2}")
      .replace(/(^|[=,(])\s*\\frac\{-([^{}+-]+)\}\{([^{}]+)\}/g, "$1-\\frac{$2}{$3}")
      .replace(/\+\s*-/g, "- ")
      .replace(/-\s*-/g, "+ ")
      .replace(/(\d)\s*\\cdot\s*([a-zA-Z\\])/g, "$1$2")
      .replace(/\\cdot\s*(\\pi|\\sqrt|\\ln|\\log|\\sin|\\cos|\\tan|\\sec|\\csc|\\cot|\\sinh|\\cosh|\\tanh|\\arcsin|\\arccos|\\arctan|\\tan\^\{-1\}|\\sin\^\{-1\})/g, " $1")
      .trim();
    return tex;
  } catch {
    return expr;
  }
}

function variableLatex(variable: string): string {
  return GREEK_LATEX[variable] ?? toLatex(variable).trim();
}

function dVar(ctx: IntegrationContext): string {
  return `d${variableLatex(ctx.variable)}`;
}

function intLatex(expr: string, ctx: IntegrationContext): string {
  const n = unwrapNode(parse(expr)) as any;
  const sum =
    n.type === "OperatorNode" &&
    ["+", "-"].includes(n.op) &&
    n.args.length === 2;
  const tex = toLatex(expr);
  return `\\int ${sum ? `\\left(${tex}\\right)` : tex}\\,${dVar(ctx)}`;
}

function simplifyTrigConstants(expr: string): string {
  return expr
    .replace(/\bsin\(0\)/g, "0")
    .replace(/\bcos\(0\)/g, "1")
    .replace(/\btan\(0\)/g, "0")
    .replace(/\bsin\(pi\)/g, "0")
    .replace(/\bcos\(pi\)/g, "-1")
    .replace(/\btan\(pi\)/g, "0")
    .replace(/\bsin\(pi \/ 2\)/g, "1")
    .replace(/\bcos\(pi \/ 2\)/g, "0")
    .replace(/\btan\(pi \/ 4\)/g, "1")
    .replace(/\bsin\(pi \/ 4\)/g, "sqrt(2)/2")
    .replace(/\bcos\(pi \/ 4\)/g, "sqrt(2)/2");
}

function simplifyExpr(expr: string): string {
  try {
    // Strip unit powers before exact constant protection (e^1 remains e, not
    // an opaque protected e^1 distinct from e in an exact endpoint difference).
    expr = (parse(expr) as any)
      .transform((n: AnyNode) => {
        if (n.type === "OperatorNode" && (n as any).op === "^") {
          const [base, power] = (n as any).args as AnyNode[];
          if (constantValue(power.toString()) === 1) return base;
        }
        return n;
      })
      .toString();
  } catch {
    /* Preserve existing parse/error handling. */
  }
  const simplified = exactSimplify(expr);
  try {
    const withoutUnits = (parse(simplified) as any)
      .transform((n: AnyNode) => {
        if (n.type === "OperatorNode" && (n as any).op === "^") {
          const [base, power] = (n as any).args as AnyNode[];
          if (constantValue(power.toString()) === 1) return base;
        }
        return n;
      })
      .toString();
    return withoutUnits === simplified
      ? simplified
      : exactSimplify(withoutUnits);
  } catch {
    return simplified;
  }
}

function derivativeExpr(expr: string, ctx: IntegrationContext): string {
  return simplifyExpr(
    derivative(expr, ctx.variable, { simplify: false }).toString()
  );
}

function isZeroExpr(expr: string, ctx: IntegrationContext): boolean {
  try {
    const s = simplify(expr).toString();
    if (s === "0") return true;
    let checked = 0;
    for (const value of SAMPLE_POINTS) {
      try {
        const y = evalExpr(expr, ctx.variable, value);
        if (!Number.isFinite(y)) continue;
        checked += 1;
        if (Math.abs(y) >= 1e-7) return false;
      } catch {
        continue;
      }
    }
    return checked >= 3;
  } catch {
    return false;
  }
}

function realPow(base: number, exp: number): number {
  if (base >= 0 || Number.isInteger(exp)) return Math.pow(base, exp);
  for (const q of [3, 5, 7, 9]) {
    const p = Math.round(exp * q);
    if (Math.abs(exp - p / q) < 1e-11) {
      const root = Math.pow(-base, 1 / q);
      const val = Math.pow(root, p);
      return Math.abs(p) % 2 === 1 ? -val : val;
    }
  }
  return NaN;
}

function evalExpr(expr: string, variable: string, value: number): number {
  const ast = (parse(expr) as any).transform((n: any) => {
    if (n.type === "OperatorNode" && n.op === "^") {
      const eText = n.args[1].toString();
      if (eText.includes("/")) {
        return parse(`__rpow(${n.args[0].toString()},${eText})`);
      }
    }
    return n;
  });
  const scope: Record<string, unknown> = {
    [variable]: value,
    __rpow: realPow,
  };
  const result = ast.compile().evaluate(scope);
  if (typeof result === "number") return result;
  return Number(result);
}

function collectVariables(
  node: AnyNode,
  output = new Set<string>()
): Set<string> {
  if (node.type === "SymbolNode") {
    const name = node.toString();
    if (!CONSTANT_SYMBOLS.has(name) && !FUNCTION_NAMES.has(name))
      output.add(name);
  }
  const children = (node as any).args as AnyNode[] | undefined;
  if (children) children.forEach(child => collectVariables(child, output));
  const content = (node as any).content as AnyNode | undefined;
  if (content) collectVariables(content, output);
  return output;
}

function detectVariable(node: AnyNode, preferred?: string): string | null {
  const variables = Array.from(collectVariables(node));
  if (preferred && variables.includes(preferred)) return preferred;
  if (variables.length === 0) return preferred ?? "x";
  if (variables.length === 1) return variables[0];
  if (variables.includes("x")) return "__multiple__";
  return "__multiple__";
}

function hasVariable(expr: string, ctx: IntegrationContext): boolean {
  try {
    return collectVariables(parse(expr)).has(ctx.variable);
  } catch {
    return expr.includes(ctx.variable);
  }
}

function isConstantNode(node: AnyNode, ctx: IntegrationContext): boolean {
  try {
    return !hasVariable(node.toString(), ctx);
  } catch {
    return false;
  }
}

function constantValue(expr: string, ctx?: IntegrationContext): number | null {
  try {
    if (ctx && hasVariable(expr, ctx)) return null;
    const value = parse(expr).compile().evaluate({});
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
  } catch {
    return null;
  }
}

function isOne(expr: string): boolean {
  const v = constantValue(expr);
  return v !== null && Math.abs(v - 1) < 1e-10;
}

function isMinusOne(expr: string): boolean {
  const v = constantValue(expr);
  return v !== null && Math.abs(v + 1) < 1e-10;
}

function maybeParenthesize(expr: string): string {
  const s = expr.trim();
  if (/^[A-Za-z0-9_.]+$/.test(s)) return s;
  if (new RegExp(`^[${GREEK_LOWER}]+$`).test(s)) return s;
  const open = s.indexOf("(");
  if (/^[A-Za-z]+\(/.test(s) && findMatchingParen(s, open) === s.length - 1)
    return s;
  return `(${s})`;
}

function substituteVariable(
  expr: string,
  variable: string,
  replacement: string
): string {
  const replacementNode = parse(replacement);
  return (parse(expr) as any)
    .transform((node: AnyNode) => {
      if (node.type === "SymbolNode" && (node as any).name === variable)
        return replacementNode;
      return node;
    })
    .toString();
}

function multiplyExpr(a: string, b: string): string {
  if (isOne(a)) return b;
  if (isOne(b)) return a;
  if (isMinusOne(a)) return simplifyExpr(`-(${b})`);
  if (isMinusOne(b)) return simplifyExpr(`-(${a})`);
  return simplifyExpr(`(${a})*(${b})`);
}

function divideExpr(a: string, b: string): string {
  if (isOne(b)) return a;
  return simplifyExpr(`(${a})/(${b})`);
}

function addOneToExponent(exp: string): string {
  return simplifyExpr(`(${exp})+1`);
}

function freshSubstitutionVariable(ctx: IntegrationContext): string {
  const used = new Set([ctx.variable, ...(ctx.reservedVariables ?? [])]);
  return (
    ["u", "v", "w", "z", "r", "s", "t"].find(name => !used.has(name)) ??
    `u_${ctx.depth}`
  );
}

/** A successful substitution is just another integrator call, not a new budget. */
function integrateSubstitution(
  original: string,
  inner: string,
  du: string,
  transformed: string,
  variable: string,
  ctx: IntegrationContext,
  setup: string[] = []
): Integrated {
  const childCtx: IntegrationContext = {
    ...ctx,
    variable,
    depth: ctx.depth + 1,
    reservedVariables: [...(ctx.reservedVariables ?? []), ctx.variable],
  };
  const child = integrateNode(parse(transformed), childCtx);
  let back = substituteVariable(child.expr, variable, `(${inner})`);
  const innerNode = unwrapNode(parse(inner));
  if (isNaturalLogNode(innerNode)) {
    // e^(ln g)=g on the real logarithm domain; keep existing mixed answers tidy.
    back = (parse(back) as any)
      .transform((raw: AnyNode) => {
        const n = unwrapNode(raw);
        if (
          functionName(n) === "exp" &&
          simplifyExpr(functionArg(n)!.toString()) === simplifyExpr(inner)
        )
          return functionArg(innerNode)!;
        return raw;
      })
      .toString();
  }
  const result = simplifyExpr(back);
  const uv = variableLatex(variable);
  return {
    expr: result,
    partsCost: child.partsCost,
    method: `substitution + ${child.method}`,
    methodZh: `代換法 + ${child.methodZh}`,
    steps: [
      `${uv}=${toLatex(inner)},\\quad d${uv}=${toLatex(du)}\\,${dVar(ctx)}`,
      ...setup,
      `${intLatex(original, ctx)}=${intLatex(transformed, childCtx)}`,
      ...child.steps,
      `\\text{Substitute back: }${uv}=${toLatex(inner)}`,
      `${intLatex(original, ctx)}=${toLatex(result)}+C`,
    ],
  };
}

/**
 * Recognise f(g(x)) g'(x) by exact cancellation, then reuse every existing
 * technique on f(u). Integer-power compression also recognises x^4=(x^2)^2
 * without inverting g or assuming x>0. No sample-point equality authorises a
 * substitution; both the transformed expression and its pullback are checked.
 */
function tryComposedSubstitution(
  node: AnyNode,
  ctx: IntegrationContext
): Integrated | null {
  if (ctx.depth >= 8) return null;
  const original = node.toString();
  const candidates = new Set<string>();
  const add = (text: string) => {
    if (candidates.size >= 24) return;
    try {
      const canonical = simplifyExpr(text);
      if (hasVariable(canonical, ctx) && !affineDerivative(canonical, ctx))
        candidates.add(canonical);
    } catch {
      /* An unsupported derivative is not a substitution candidate. */
    }
  };
  node.traverse((raw: AnyNode) => {
    const n = unwrapNode(raw);
    if (n.type === "FunctionNode") {
      const arg = functionArg(n);
      if (arg) add(arg.toString());
      add(n.toString());
    }
    if (n.type === "OperatorNode" && (n as any).op === "^") {
      const [rawBase, power] = (n as any).args as AnyNode[];
      const base = unwrapNode(rawBase);
      const exponent = constantValue(power.toString(), ctx);
      add(base.toString());
      if (
        hasVariable(base.toString(), ctx) &&
        exponent !== null &&
        Number.isInteger(exponent) &&
        exponent >= 2 &&
        exponent <= 16
      ) {
        // Prefer the largest proper divisor: less nesting, with no branch choices.
        for (let k = (exponent / 2) | 0; k >= 2; k--)
          if (exponent % k === 0) add(`(${base.toString()})^${k}`);
        add(n.toString());
      }
    }
  });
  const variable = freshSubstitutionVariable(ctx);
  for (const inner of Array.from(candidates)) {
    try {
      const du = derivativeExpr(inner, ctx);
      if (simplifyExpr(du) === "0") continue;
      const quotient = simplifyExpr(`(${original})/(${du})`);
      const innerNode = unwrapNode(parse(inner)) as any;
      const powerBase =
        innerNode.type === "OperatorNode" && innerNode.op === "^"
          ? simplifyExpr(innerNode.args[0].toString())
          : null;
      const degree =
        powerBase === null
          ? null
          : constantValue(innerNode.args[1].toString(), ctx);
      const transformed = simplifyExpr(
        (parse(quotient) as any)
          .transform((raw: AnyNode) => {
            const n = unwrapNode(raw);
            if (simplifyExpr(n.toString()) === inner) return parse(variable);
            if (
              degree !== null &&
              Number.isInteger(degree) &&
              degree >= 2 &&
              n.type === "OperatorNode" &&
              (n as any).op === "^"
            ) {
              const [base, power] = (n as any).args as AnyNode[];
              const exponent = constantValue(power.toString(), ctx);
              if (
                simplifyExpr(base.toString()) === powerBase &&
                exponent !== null &&
                Number.isInteger(exponent) &&
                exponent % degree === 0
              )
                return parse(`${variable}^(${exponent / degree})`);
            }
            return raw;
          })
          .toString()
      );
      if (hasVariable(transformed, ctx)) continue;
      const vars = collectVariables(parse(transformed));
      if (Array.from(vars).some(name => name !== variable)) continue;
      const pullback = substituteVariable(transformed, variable, `(${inner})`);
      if (simplifyExpr(`(${pullback})*(${du})-(${original})`) !== "0") continue;
      return integrateSubstitution(
        original,
        inner,
        du,
        transformed,
        variable,
        ctx
      );
    } catch {
      /* Speculative strategies must not consume the parts budget. */
    }
  }
  return null;
}

function affineDerivative(
  inner: string,
  ctx: IntegrationContext
): string | null {
  try {
    const d = derivativeExpr(inner, ctx);
    if (!hasVariable(d, ctx) && !isZeroExpr(d, ctx)) return d;
    return null;
  } catch {
    return null;
  }
}

function flattenOperator(node: AnyNode, op: string): AnyNode[] {
  if (node.type === "OperatorNode" && (node as any).op === op) {
    return [
      ...flattenOperator((node as any).args[0], op),
      ...flattenOperator((node as any).args[1], op),
    ];
  }
  return [node];
}

function isFunctionNode(node: AnyNode, name: string): boolean {
  return (
    node.type === "FunctionNode" &&
    ((node as any).fn?.name === name || (node as any).name === name)
  );
}

function functionName(node: AnyNode): string | null {
  if (node.type !== "FunctionNode") return null;
  return ((node as any).fn?.name || (node as any).name) as string;
}

function functionArg(node: AnyNode): AnyNode | null {
  const args = (node as any).args as AnyNode[] | undefined;
  return args && args.length >= 1 ? args[0] : null;
}

function functionArgs(node: AnyNode): AnyNode[] {
  return ((node as any).args as AnyNode[] | undefined) ?? [];
}

function isLogFunction(node: AnyNode): boolean {
  return functionName(node) === "log";
}

function logBase(node: AnyNode): string | null {
  if (!isLogFunction(node)) return null;
  const args = functionArgs(node);
  if (args.length === 1) return "e";
  if (args.length === 2) return args[1].toString();
  return null;
}

function isNaturalLogNode(node: AnyNode): boolean {
  return logBase(node) === "e";
}

function isCommonLogNode(node: AnyNode): boolean {
  return logBase(node) === "10";
}

function proportionalTo(
  expr: string,
  target: string,
  ctx: IntegrationContext
): string | null {
  try {
    // Numerical agreement is not an exact coefficient. Require symbolic cancellation.
    const ratio = simplifyExpr(`(${expr})/(${target})`);
    if (hasVariable(ratio, ctx) || constantValue(ratio, ctx) === null)
      return null;
    return ratio;
  } catch {
    return null;
  }
}

function algebraicDegree(expr: string, ctx: IntegrationContext): number | null {
  const s = simplifyExpr(expr);
  if (s === ctx.variable) return 1;
  try {
    const node = parse(s);
    if (node.type === "OperatorNode" && (node as any).op === "^") {
      const [baseNode, expNode] = (node as any).args as AnyNode[];
      if (baseNode.toString() === ctx.variable) {
        const n = constantValue(expNode.toString(), ctx);
        return n !== null && Number.isInteger(n) && n >= 1 ? n : null;
      }
    }
  } catch {
    return null;
  }
  return null;
}

function byPartsPriority(node: AnyNode, ctx: IntegrationContext): number {
  const n = unwrapNode(node);
  const text = n.toString();
  const fn = functionName(n);
  if (n.type === "OperatorNode" && (n as any).op === "^") {
    const b = unwrapNode((n as any).args[0]);
    if (functionName(b) === "log") return 55;
  }
  if (fn === "log") return 50;
  if (fn === "asin" || fn === "acos" || fn === "atan") return 40;
  const degree = algebraicDegree(text, ctx);
  if (degree !== null) return 30 + degree / 100;
  if (fn === "sin" || fn === "cos" || fn === "tan" || fn === "sinh" || fn === "cosh") return 20;
  if (fn === "exp") return 10;
  return 0;
}

function combineFactors(factors: AnyNode[]): string {
  return factors.map(f => maybeParenthesize(f.toString())).join("*") || "1";
}

type Polynomial = number[];

function trimPoly(poly: Polynomial): Polynomial {
  const result = [...poly];
  while (result.length > 1 && Math.abs(result[result.length - 1]) < 1e-10)
    result.pop();
  return result.length === 0 ? [0] : result;
}

function polyDegree(poly: Polynomial): number {
  return trimPoly(poly).length - 1;
}

function polyAdd(a: Polynomial, b: Polynomial, sign = 1): Polynomial {
  const n = Math.max(a.length, b.length);
  const out = Array(n).fill(0) as Polynomial;
  for (let i = 0; i < n; i++) out[i] = (a[i] ?? 0) + sign * (b[i] ?? 0);
  return trimPoly(out);
}

function polyMul(a: Polynomial, b: Polynomial): Polynomial {
  const out = Array(a.length + b.length - 1).fill(0) as Polynomial;
  for (let i = 0; i < a.length; i++)
    for (let j = 0; j < b.length; j++) out[i + j] += a[i] * b[j];
  return trimPoly(out);
}

function polyScale(a: Polynomial, c: number): Polynomial {
  return trimPoly(a.map(v => v * c));
}

function polyDivide(
  numerator: Polynomial,
  denominator: Polynomial
): { quotient: Polynomial; remainder: Polynomial } | null {
  const den = trimPoly(denominator);
  if (den.length === 1 && Math.abs(den[0]) < 1e-10) return null;
  let rem = trimPoly(numerator);
  const quotient = Array(
    Math.max(1, polyDegree(rem) - polyDegree(den) + 1)
  ).fill(0) as Polynomial;
  while (
    polyDegree(rem) >= polyDegree(den) &&
    !(rem.length === 1 && Math.abs(rem[0]) < 1e-10)
  ) {
    const power = polyDegree(rem) - polyDegree(den);
    const coeff = rem[rem.length - 1] / den[den.length - 1];
    quotient[power] += coeff;
    const subtractor = Array(power)
      .fill(0)
      .concat(polyScale(den, coeff)) as Polynomial;
    rem = polyAdd(rem, subtractor, -1);
  }
  return { quotient: trimPoly(quotient), remainder: trimPoly(rem) };
}

function rationalNumberString(value: number): string {
  if (Math.abs(value) < 1e-10) return "0";
  const rounded = Math.round(value);
  if (Math.abs(value - rounded) < 1e-10) return String(rounded);
  const sign = value < 0 ? "-" : "";
  const abs = Math.abs(value);
  for (let d = 2; d <= 1000; d++) {
    const n = Math.round(abs * d);
    if (Math.abs(abs - n / d) < 1e-10) return `${sign}${n}/${d}`;
  }
  return fraction(value).toFraction();
}

function polyToExpr(poly: Polynomial, variable: string): string {
  const terms: string[] = [];
  trimPoly(poly).forEach((coeff, degree) => {
    if (Math.abs(coeff) < 1e-10) return;
    const c = rationalNumberString(coeff);
    if (degree === 0) terms.push(c);
    else if (degree === 1)
      terms.push(
        isOne(c)
          ? variable
          : isMinusOne(c)
            ? `-${variable}`
            : `${c}*${variable}`
      );
    else
      terms.push(
        isOne(c)
          ? `${variable}^${degree}`
          : isMinusOne(c)
            ? `-${variable}^${degree}`
            : `${c}*${variable}^${degree}`
      );
  });
  return terms.length ? simplifyExpr(terms.join("+")) : "0";
}

function nodeToPolynomial(
  node: AnyNode,
  ctx: IntegrationContext
): Polynomial | null {
  if (node.type === "ParenthesisNode")
    return nodeToPolynomial((node as any).content, ctx);
  if (node.type === "ConstantNode") {
    const value = constantValue(node.toString(), ctx);
    return value === null ? null : [value];
  }
  if (node.type === "SymbolNode") {
    const text = node.toString();
    if (text === ctx.variable) return [0, 1];
    if (!hasVariable(text, ctx)) return null;
    return null;
  }
  if (node.type !== "OperatorNode") return null;
  const op = (node as any).op as string;
  const args = (node as any).args as AnyNode[];
  if (op === "unaryMinus" || (op === "-" && args.length === 1)) {
    const inner = nodeToPolynomial(args[0], ctx);
    return inner ? polyScale(inner, -1) : null;
  }
  if (op === "+" || op === "-") {
    const left = nodeToPolynomial(args[0], ctx);
    const right = nodeToPolynomial(args[1], ctx);
    return left && right ? polyAdd(left, right, op === "+" ? 1 : -1) : null;
  }
  if (op === "*") {
    const left = nodeToPolynomial(args[0], ctx);
    const right = nodeToPolynomial(args[1], ctx);
    return left && right ? polyMul(left, right) : null;
  }
  if (op === "/") {
    const left = nodeToPolynomial(args[0], ctx);
    const right = nodeToPolynomial(args[1], ctx);
    if (
      !left ||
      !right ||
      polyDegree(right) !== 0 ||
      Math.abs(right[0]) < 1e-10
    )
      return null;
    return polyScale(left, 1 / right[0]);
  }
  if (op === "^") {
    const base = nodeToPolynomial(args[0], ctx);
    const exponent = constantValue(args[1].toString(), ctx);
    if (
      !base ||
      exponent === null ||
      !Number.isInteger(exponent) ||
      exponent < 0 ||
      exponent > 8
    )
      return null;
    let out: Polynomial = [1];
    for (let i = 0; i < exponent; i++) out = polyMul(out, base);
    return out;
  }
  return null;
}

function exprToPolynomial(
  expr: string,
  ctx: IntegrationContext
): Polynomial | null {
  try {
    return nodeToPolynomial(parse(expr), ctx);
  } catch {
    return null;
  }
}

function tryRationalLongDivision(
  numerator: string,
  denominator: string,
  ctx: IntegrationContext
): Integrated | null {
  const numeratorPoly = exprToPolynomial(numerator, ctx);
  const denominatorPoly = exprToPolynomial(denominator, ctx);
  if (!numeratorPoly || !denominatorPoly) return null;
  if (
    polyDegree(denominatorPoly) < 1 ||
    polyDegree(numeratorPoly) < polyDegree(denominatorPoly)
  )
    return null;

  const divided = polyDivide(numeratorPoly, denominatorPoly);
  if (!divided) return null;
  const quotientExpr = polyToExpr(divided.quotient, ctx.variable);
  const denominatorExpr = polyToExpr(denominatorPoly, ctx.variable);
  const remainderExpr = polyToExpr(divided.remainder, ctx.variable);
  const hasRemainder = !(
    trimPoly(divided.remainder).length === 1 &&
    Math.abs(divided.remainder[0]) < 1e-10
  );

  let quotientIntegral: Integrated;
  try {
    quotientIntegral = integrateNode(parse(quotientExpr), {
      ...ctx,
      depth: ctx.depth + 1,
    });
  } catch {
    return null;
  }

  if (!hasRemainder) {
    return {
      partsCost: quotientIntegral.partsCost,
      expr: quotientIntegral.expr,
      method: "rational function long division",
      methodZh: "有理函數多項式長除法",
      steps: [
        `${toLatex(numerator)}\\div ${toLatex(denominator)}=${toLatex(quotientExpr)}`,
        `${intLatex(`(${numerator})/(${denominator})`, ctx)}=${intLatex(quotientExpr, ctx)}`,
        ...quotientIntegral.steps,
        `${intLatex(`(${numerator})/(${denominator})`, ctx)}=${toLatex(quotientIntegral.expr)}+C`,
      ],
    };
  }

  const remainderQuotient = `(${remainderExpr})/(${denominatorExpr})`;
  let remainderIntegral: Integrated;
  try {
    remainderIntegral = integrateNode(parse(remainderQuotient), {
      ...ctx,
      depth: ctx.depth + 1,
      partsUsed: (ctx.partsUsed ?? 0) + (quotientIntegral.partsCost ?? 0),
    });
  } catch {
    return null;
  }
  const result = simplifyExpr(
    `(${quotientIntegral.expr})+(${remainderIntegral.expr})`
  );
  return {
    expr: result,
    partsCost:
      (quotientIntegral.partsCost ?? 0) + (remainderIntegral.partsCost ?? 0),
    method: `rational function long division + ${quotientIntegral.method} + ${remainderIntegral.method}`,
    methodZh: `有理函數多項式長除法 + ${quotientIntegral.methodZh} + ${remainderIntegral.methodZh}`,
    steps: [
      `${toLatex(numerator)}\\div ${toLatex(denominator)}=${toLatex(quotientExpr)}+\\frac{${toLatex(remainderExpr)}}{${toLatex(denominatorExpr)}}`,
      `${intLatex(`(${numerator})/(${denominator})`, ctx)}=${intLatex(quotientExpr, ctx)}+${intLatex(remainderQuotient, ctx)}`,
      ...quotientIntegral.steps,
      ...remainderIntegral.steps,
      `${intLatex(`(${numerator})/(${denominator})`, ctx)}=${toLatex(result)}+C`,
    ],
  };
}

function exponentialInner(node: AnyNode): string | null {
  if (functionName(node) === "exp")
    return functionArg(node)?.toString() ?? null;
  if (node.type === "OperatorNode" && (node as any).op === "^") {
    const [baseNode, exponentNode] = (node as any).args as AnyNode[];
    const base = baseNode.toString();
    if (base === "e" || simplifyExpr(base) === "e")
      return exponentNode.toString();
  }
  return null;
}

function equivalentExpr(
  a: string,
  b: string,
  ctx: IntegrationContext
): boolean {
  return (
    simplifyExpr(a) === simplifyExpr(b) || isZeroExpr(`(${a})-(${b})`, ctx)
  );
}

function tryRepeatedByPartsExpTrig(
  factors: AnyNode[],
  ctx: IntegrationContext
): Integrated | null {
  if (factors.length !== 2 || (ctx.partsUsed ?? 0) > 2) return null;
  const exp = factors.find(f => exponentialInner(f) !== null);
  const trig = factors.find(f =>
    ["sin", "cos"].includes(functionName(f) ?? "")
  );
  if (!exp || !trig) return null;
  const A = exponentialInner(exp)!;
  const B = functionArg(trig)!.toString();
  const a = affineDerivative(A, ctx);
  const b = affineDerivative(B, ctx);
  if (!a || !b) return null;
  const sine = functionName(trig) === "sin";
  const result = simplifyExpr(
    `exp(${A})*((${a})*${sine ? "sin" : "cos"}(${B})${sine ? "-" : "+"}(${b})*${sine ? "cos" : "sin"}(${B}))/((${a})^2+(${b})^2)`
  );
  const E = toLatex(`exp(${A})`);
  const T = toLatex(`${sine ? "sin" : "cos"}(${B})`);
  const U = toLatex(`${sine ? "cos" : "sin"}(${B})`);
  const p = [ctx.variable, ...(ctx.reservedVariables ?? [])].includes("u")
    ? "p"
    : "u";
  const q = p === "p" ? "q" : "v";
  return {
    expr: result,
    partsCost: 2,
    method: "two integrations by parts and solving the cycle",
    methodZh: "兩次分部積分並移項解循環",
    steps: [
      `I=${intLatex(combineFactors(factors), ctx)}`,
      `${p}=${T},\\quad d${q}=${E}\\,${dVar(ctx)},\\quad ${q}=\\frac{${E}}{${toLatex(a)}}`,
      `d${p}=${sine ? "" : "-"}${toLatex(b)}${U}\\,${dVar(ctx)},\\quad \\int ${p}\\,d${q}=${p}${q}-\\int ${q}\\,d${p}`,
      `I=\\frac{${E}${T}}{${toLatex(a)}}${sine ? "-" : "+"}\\frac{${toLatex(b)}}{${toLatex(a)}}J`,
      `J=${intLatex(`exp(${A})*${sine ? "cos" : "sin"}(${B})`, ctx)}`,
      `${p}=${U},\\quad d${q}=${E}\\,${dVar(ctx)},\\quad d${p}=${sine ? "-" : ""}${toLatex(b)}${T}\\,${dVar(ctx)},\\quad ${q}=\\frac{${E}}{${toLatex(a)}}`,
      `J=\\frac{${E}${U}}{${toLatex(a)}}${sine ? "+" : "-"}\\frac{${toLatex(b)}}{${toLatex(a)}}I`,
      `\\left(1+\\frac{${toLatex(b)}^2}{${toLatex(a)}^2}\\right)I=\\frac{${E}${T}}{${toLatex(a)}}${sine ? "-" : "+"}\\frac{${toLatex(b)}${E}${U}}{${toLatex(a)}^2}`,
      `${intLatex(combineFactors(factors), ctx)}=${toLatex(result)}+C`,
    ],
  };
}

function isVariableNode(node: AnyNode, ctx: IntegrationContext): boolean {
  return node.toString() === ctx.variable;
}

function isNaturalLogOfVariable(
  node: AnyNode,
  ctx: IntegrationContext
): boolean {
  return (
    isNaturalLogNode(node) &&
    !!functionArg(node) &&
    isVariableNode(functionArg(node)!, ctx)
  );
}

function isCommonLogOfVariable(
  node: AnyNode,
  ctx: IntegrationContext
): boolean {
  return (
    isCommonLogNode(node) &&
    !!functionArg(node) &&
    isVariableNode(functionArg(node)!, ctx)
  );
}

function isFixedBaseLogOfVariable(
  node: AnyNode,
  ctx: IntegrationContext
): boolean {
  if (
    !isLogFunction(node) ||
    !functionArg(node) ||
    !isVariableNode(functionArg(node)!, ctx)
  )
    return false;
  const base = logBase(node);
  if (!base) return false;
  const baseValue = constantValue(base, ctx);
  return baseValue !== null && baseValue > 0 && Math.abs(baseValue - 1) > 1e-10;
}

function logBaseDisplay(
  base: string,
  v: string
): { expr: string; latex: string; setup: string[]; du: string } {
  const vl = variableLatex(v);
  if (base === "e") {
    return {
      expr: `log(${v})`,
      latex: `\\ln ${vl}`,
      setup: [],
      du: `\\frac{1}{${vl}}`,
    };
  }
  if (base === "10") {
    return {
      expr: `log(${v},10)`,
      latex: `\\log ${vl}`,
      setup: [`\\log ${vl}=\\frac{\\ln ${vl}}{\\ln 10}`],
      du: `\\frac{1}{${vl}\\ln 10}`,
    };
  }
  const baseLatex = toLatex(base);
  return {
    expr: `log(${v},${base})`,
    latex: `\\log_{${baseLatex}} ${vl}`,
    setup: [`\\log_{${baseLatex}} ${vl}=\\frac{\\ln ${vl}}{\\ln ${baseLatex}}`],
    du: `\\frac{1}{${vl}\\ln ${baseLatex}}`,
  };
}

function isSqrtOfVariable(node: AnyNode, ctx: IntegrationContext): boolean {
  if (functionName(node) === "sqrt" && functionArg(node))
    return isVariableNode(functionArg(node)!, ctx);
  if (node.type === "OperatorNode" && (node as any).op === "^") {
    const [baseNode, expNode] = (node as any).args as AnyNode[];
    const expVal = constantValue(expNode.toString(), ctx);
    return (
      isVariableNode(baseNode, ctx) &&
      expVal !== null &&
      Math.abs(expVal - 0.5) < 1e-10
    );
  }
  return false;
}

function tryTrigLogSubstitution(
  fn: string,
  arg: AnyNode,
  ctx: IntegrationContext
): Integrated | null {
  if (
    (ctx.partsUsed ?? 0) > 2 ||
    (fn !== "sin" && fn !== "cos") ||
    !isNaturalLogOfVariable(arg, ctx)
  )
    return null;
  const v = ctx.variable;
  const vl = variableLatex(v);
  const u = freshSubstitutionVariable(ctx);
  const ul = variableLatex(u);
  try {
    return integrateSubstitution(
      `${fn}(log(${v}))`,
      `log(${v})`,
      `1/${v}`,
      `exp(${u})*${fn}(${u})`,
      u,
      ctx,
      [`${vl}=e^{${ul}},\\quad ${dVar(ctx)}=e^{${ul}}\\,d${ul}`]
    );
  } catch {
    return null;
  }
}

function tryTrigSqrtSubstitution(
  fn: string,
  arg: AnyNode,
  ctx: IntegrationContext
): Integrated | null {
  if (
    (ctx.partsUsed ?? 0) >= 4 ||
    (fn !== "sin" && fn !== "cos") ||
    !isSqrtOfVariable(arg, ctx)
  )
    return null;
  const v = ctx.variable;
  const vl = variableLatex(v);
  const sqrtV = `sqrt(${v})`;
  const u = freshSubstitutionVariable(ctx);
  const ul = variableLatex(u);
  try {
    return integrateSubstitution(
      `${fn}(${sqrtV})`,
      sqrtV,
      `1/(2*${sqrtV})`,
      `2*${u}*${fn}(${u})`,
      u,
      ctx,
      [`${vl}=${ul}^2,\\quad ${dVar(ctx)}=2${ul}\\,d${ul},\\quad ${ul}\\geq0`]
    );
  } catch {
    return null;
  }
}

function tryValidatedMixedFunctionTechnique(
  fn: string,
  arg: AnyNode,
  ctx: IntegrationContext
): Integrated | null {
  return (
    tryTrigLogSubstitution(fn, arg, ctx) ??
    tryTrigSqrtSubstitution(fn, arg, ctx)
  );
}

function unwrapNode(node: AnyNode): AnyNode {
  return node.type === "ParenthesisNode"
    ? unwrapNode((node as any).content)
    : node;
}

function tryTrigIdentities(
  node: AnyNode,
  ctx: IntegrationContext
): Integrated | null {
  node = unwrapNode(node);
  let rewritten: string | null = null;
  let identity = "";
  if (node.type === "OperatorNode" && (node as any).op === "^") {
    const [rawBase, power] = (node as any).args as AnyNode[];
    const base = unwrapNode(rawBase);
    const fn = functionName(base);
    const arg = functionArg(base)?.toString();
    const n = constantValue(power.toString(), ctx);
    if (arg && affineDerivative(arg, ctx)) {
      if (n === 2 && (fn === "sin" || fn === "cos")) {
        rewritten = `(1${fn === "sin" ? "-" : "+"}cos(2*(${arg})))/2`;
        identity = `\\${fn}^2 u=\\frac{1${fn === "sin" ? "-" : "+"}\\cos 2u}{2}`;
      }
      if (n === 3 && (fn === "sin" || fn === "cos")) {
        rewritten =
          fn === "sin"
            ? `(3*sin(${arg})-sin(3*(${arg})))/4`
            : `(3*cos(${arg})+cos(3*(${arg})))/4`;
        identity =
          fn === "sin"
            ? "\\sin^3 u=\\frac{3\\sin u-\\sin 3u}{4}"
            : "\\cos^3 u=\\frac{3\\cos u+\\cos 3u}{4}";
      }
      if (n === 4 && (fn === "sin" || fn === "cos")) {
        rewritten = `(3${fn === "sin" ? "-" : "+"}4*cos(2*(${arg}))+cos(4*(${arg})))/8`;
        identity = `\\${fn}^4 u=\\frac{3${fn === "sin" ? "-" : "+"}4\\cos 2u+\\cos 4u}{8}`;
      }
      if (n === 2 && (fn === "tan" || fn === "cot")) {
        rewritten = `${fn === "tan" ? "sec" : "csc"}(${arg})^2-1`;
        identity =
          fn === "tan" ? "\\tan^2 u=\\sec^2 u-1" : "\\cot^2 u=\\csc^2 u-1";
      }
    }
  }
  if (node.type === "OperatorNode" && (node as any).op === "*") {
    const factors = flattenOperator(node, "*").map(unwrapNode);
    if (factors.length === 2) {
      const [a, b] = factors;
      const fa = functionName(a);
      const fb = functionName(b);
      const A = functionArg(a)?.toString();
      const B = functionArg(b)?.toString();
      if (
        A &&
        B &&
        affineDerivative(A, ctx) &&
        affineDerivative(B, ctx) &&
        ["sin", "cos"].includes(fa ?? "") &&
        ["sin", "cos"].includes(fb ?? "")
      ) {
        if (fa === "cos" && fb === "cos")
          rewritten = `(cos((${A})-(${B}))+cos((${A})+(${B})))/2`;
        else if (fa === "sin" && fb === "sin")
          rewritten = `(cos((${A})-(${B}))-cos((${A})+(${B})))/2`;
        else {
          const s = fa === "sin" ? A : B;
          const c = fa === "cos" ? A : B;
          rewritten = `(sin((${s})+(${c}))+sin((${s})-(${c})))/2`;
        }
        identity = `${toLatex(node.toString())}=${toLatex(rewritten)}`;
      }
    }
  }
  if (!rewritten) return null;
  try {
    const inner = integrateNode(parse(simplifyExpr(rewritten)), {
      ...ctx,
      depth: ctx.depth + 1,
    });
    return {
      expr: inner.expr,
      partsCost: inner.partsCost,
      method: `trigonometric identities + ${inner.method}`,
      methodZh: `三角恆等式 + ${inner.methodZh}`,
      steps: [
        identity,
        `${intLatex(node.toString(), ctx)}=${intLatex(rewritten, ctx)}`,
        ...inner.steps,
        `${intLatex(node.toString(), ctx)}=${toLatex(inner.expr)}+C`,
      ],
    };
  } catch {
    return null;
  }
}

function tryQuadraticRational(
  numerator: string,
  denominator: string,
  ctx: IntegrationContext
): Integrated | null {
  const p = exprToPolynomial(numerator, ctx);
  const q = exprToPolynomial(denominator, ctx);
  if (!p || !q || polyDegree(q) !== 2 || polyDegree(p) > 1) return null;
  const [c, b, a] = q;
  const alpha = (p[1] ?? 0) / (2 * a);
  const beta = (p[0] ?? 0) - alpha * b;
  const shift = rationalNumberString(b / (2 * a));
  const z = simplifyExpr(`${ctx.variable}+(${shift})`);
  const k = c / a - (b * b) / (4 * a * a);
  const aExpr = rationalNumberString(a);
  const kExpr = rationalNumberString(k);
  const betaExpr = rationalNumberString(beta);
  if (betaExpr === "0") {
    const coefficient = rationalNumberString(alpha);
    const dq = derivativeExpr(denominator, ctx);
    const result = multiplyExpr(coefficient, `log(abs(${denominator}))`);
    return {
      expr: result,
      partsCost: 0,
      method: "reverse chain logarithmic rule",
      methodZh: "反鏈式對數法則",
      steps: [
        `${variableLatex(freshSubstitutionVariable(ctx))}=${toLatex(denominator)},\\quad d${variableLatex(freshSubstitutionVariable(ctx))}=${toLatex(dq)}\\,${dVar(ctx)}`,
        `${intLatex(`(${numerator})/(${denominator})`, ctx)}=${toLatex(coefficient)}${intLatex(`(${dq})/(${denominator})`, ctx)}`,
        `${intLatex(`(${numerator})/(${denominator})`, ctx)}=${toLatex(result)}+C`,
      ],
    };
  }
  const shifted = shift !== "0";
  const zv = shifted ? freshSubstitutionVariable(ctx) : ctx.variable;
  const zl = variableLatex(zv);
  const zCtx = { ...ctx, variable: zv };
  const angle = substitutionAngle({
    ...ctx,
    reservedVariables: [...(ctx.reservedVariables ?? []), zv],
  });
  const theta = variableLatex(angle);
  const coreIntegral = intLatex(
    `(${betaExpr})/((${aExpr})*(${zv}^2+(${kExpr})))`,
    zCtx
  );
  const steps = [
    `${toLatex(denominator)}=${toLatex(`${aExpr}*((${z})^2+(${kExpr}))`)}`,
    ...(shifted ? [`${zl}=${toLatex(z)},\\quad d${zl}=${dVar(ctx)}`] : []),
    ...(rationalNumberString(alpha) === "0"
      ? []
      : [
          `${toLatex(`(${numerator})/(${denominator})`)}=${toLatex(`(${rationalNumberString(alpha)})*(${derivativeExpr(denominator, ctx)})/(${denominator})+(${betaExpr})/(${denominator})`)}`,
          `${intLatex(`(${rationalNumberString(alpha)})*(${derivativeExpr(denominator, ctx)})/(${denominator})`, ctx)}=${toLatex(multiplyExpr(rationalNumberString(alpha), `log(abs(${denominator}))`))}+C`,
        ]),
  ];
  let primitive: string;
  if (Math.abs(k) < 1e-10) {
    primitive = `-1/((${aExpr})*(${z}))`;
    steps.push(
      `${coreIntegral}=${toLatex(`-(${betaExpr})/((${aExpr})*${zv})`)}+C`
    );
  } else if (k > 0) {
    const scale = exactSqrtExpr(k);
    const sl = toLatex(scale);
    const coefficient = simplifyExpr(`(${betaExpr})/((${aExpr})*(${scale}))`);
    primitive = `atan((${z})/(${scale}))/((${aExpr})*(${scale}))`;
    steps.push(
      `${zl}=${sl}\\tan${theta},\\quad d${zl}=${sl}\\sec^2${theta}\\,d${theta},\\quad -\\frac{\\pi}{2}<${theta}<\\frac{\\pi}{2}`,
      `${toLatex(`${zv}^2+(${kExpr})`)}=${toLatex(kExpr)}\\sec^2${theta}`,
      `${coreIntegral}=\\int\\frac{${toLatex(betaExpr)}\\cdot${sl}\\sec^2${theta}}{${toLatex(aExpr)}\\cdot${toLatex(kExpr)}\\sec^2${theta}}\\,d${theta}=${toLatex(coefficient)}\\int 1\\,d${theta}`,
      `${coreIntegral}=${toLatex(coefficient)}${theta}+C`,
      `${theta}=\\tan^{-1}\\left(\\frac{${zl}}{${sl}}\\right)`
    );
  } else {
    const scale = exactSqrtExpr(-k);
    const sl = toLatex(scale);
    primitive = `log(abs(((${z})-(${scale}))/((${z})+(${scale}))))/(2*(${aExpr})*(${scale}))`;
    steps.push(
      `\\frac{1}{${zl}^2-${toLatex(rationalNumberString(-k))}}=\\frac{1}{2\\cdot${sl}}\\left(\\frac{1}{${zl}-${sl}}-\\frac{1}{${zl}+${sl}}\\right)`,
      `${coreIntegral}=${toLatex(`(${betaExpr})*log(abs((${zv}-(${scale}))/(${zv}+(${scale}))))/(2*(${aExpr})*(${scale}))`)}+C`
    );
  }
  const result = simplifyExpr(
    `(${rationalNumberString(alpha)})*log(abs(${denominator}))+(${rationalNumberString(beta)})*(${primitive})`
  );
  return {
    expr: result,
    partsCost: 0,
    method:
      k > 0
        ? "quadratic decomposition + trigonometric substitution"
        : "quadratic decomposition and substitution",
    methodZh: k > 0 ? "二次式分拆 + 三角代換法" : "二次式分拆及代換",
    steps: [
      ...steps,
      ...(shifted ? [`\\text{Substitute back: }${zl}=${toLatex(z)}`] : []),
      `${intLatex(`(${numerator})/(${denominator})`, ctx)}=${toLatex(result)}+C`,
    ],
  };
}

function trySquareRootQuadratic(
  inner: string,
  multiplier: string,
  reciprocal: boolean,
  ctx: IntegrationContext
): Integrated | null {
  const q = exprToPolynomial(inner, ctx);
  if (!q || polyDegree(q) !== 2 || Math.abs(q[2]) < 1e-12) return null;
  const [c, b, a] = q;
  const h = -b / (2 * a);
  const z = simplifyExpr(`${ctx.variable}-(${rationalNumberString(h)})`);
  const theta = variableLatex(substitutionAngle(ctx));

  if (a < 0) {
    const radius2 = -(c - (b * b) / (4 * a)) / a;
    if (radius2 <= 0) return null;
    const radius = exactSqrtExpr(radius2);
    const scale = exactSqrtExpr(-a);
    const coefficient = reciprocal
      ? divideExpr(multiplier, scale)
      : multiplyExpr(multiplier, scale);
    const core = reciprocal
      ? `asin((${z})/(${radius}))`
      : `((${z})*sqrt((${rationalNumberString(radius2)})-(${z})^2)+(${rationalNumberString(radius2)})*asin((${z})/(${radius})))/2`;
    const result = multiplyExpr(coefficient, core);
    return {
      expr: result,
      method: "trigonometric substitution",
      methodZh: "三角代換法",
      steps: [
        `${toLatex(z)}=${toLatex(radius)}\\sin${theta},\\quad ${dVar(ctx)}=${toLatex(radius)}\\cos${theta}\\,d${theta}`,
        `-\\frac{\\pi}{2}\\leq${theta}\\leq\\frac{\\pi}{2},\\quad \\cos${theta}\\geq0`,
        `\\sqrt{${toLatex(inner)}}=${toLatex(multiplyExpr(scale, radius))}\\cos${theta}`,
        reciprocal
          ? `\\int ${toLatex(coefficient)}\\,d${theta}=${toLatex(coefficient)}${theta}+C`
          : `\\cos^2${theta}=\\frac{1+\\cos2${theta}}{2}`,
        `${theta}=\\sin^{-1}\\left(\\frac{${toLatex(z)}}{${toLatex(radius)}}\\right)`,
        `${intLatex(reciprocal ? `(${multiplier})/sqrt(${inner})` : `(${multiplier})*sqrt(${inner})`, ctx)}=${toLatex(result)}+C`,
      ],
    };
  }

  // a > 0: sqrt(x^2 + s) or sqrt(x^2 - s), and 1/sqrt(x^2 ± s)
  const s = (c - (b * b) / (4 * a)) / a;
  if (Math.abs(s) < 1e-12) return null;
  // Let pure sqrt(x^2 + a^2) fall through to tryTrigSubstitution for the textbook sec^3 derivation
  if (!reciprocal && s > 0 && Math.abs(h) < 1e-12 && Math.abs(a - 1) < 1e-12) {
    return null;
  }
  const scale = exactSqrtExpr(a);
  const sExpr = rationalNumberString(s);
  const absS = Math.abs(s);
  const aRad = exactSqrtExpr(absS);
  const radExpr = `sqrt((${z})^2+(${sExpr}))`;
  const coefficient = reciprocal
    ? divideExpr(multiplier, scale)
    : multiplyExpr(multiplier, scale);
  const core = reciprocal
    ? `log(abs((${z})+${radExpr}))`
    : `((${z})*${radExpr}+(${sExpr})*log(abs((${z})+${radExpr})))/2`;
  const result = multiplyExpr(coefficient, core);
  const subStep = s > 0
    ? `${toLatex(z)}=${toLatex(aRad)}\\tan${theta},\\quad ${dVar(ctx)}=${toLatex(aRad)}\\sec^2${theta}\\,d${theta}`
    : `${toLatex(z)}=${toLatex(aRad)}\\sec${theta},\\quad ${dVar(ctx)}=${toLatex(aRad)}\\sec${theta}\\tan${theta}\\,d${theta}`;
  return {
    expr: result,
    method: "trigonometric / hyperbolic substitution",
    methodZh: "三角／雙曲代換法",
    steps: [
      subStep,
      `\\sqrt{${toLatex(inner)}}=${toLatex(multiplyExpr(scale, radExpr))}`,
      `${intLatex(reciprocal ? `(${multiplier})/sqrt(${inner})` : `(${multiplier})*sqrt(${inner})`, ctx)}=${toLatex(result)}+C`,
    ],
  };
}

// ── LINEAR SYSTEM SOLVER (GAUSSIAN ELIMINATION) FOR EXACT PARTIAL FRACTIONS ──
function solveLinearSystem(A: number[][], b: number[]): number[] | null {
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]]);
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let r = col + 1; r < n; r++) {
      if (Math.abs(M[r][col]) > Math.abs(M[pivot][col])) pivot = r;
    }
    if (Math.abs(M[pivot][col]) < 1e-11) return null;
    [M[col], M[pivot]] = [M[pivot], M[col]];
    const div = M[col][col];
    for (let j = col; j <= n; j++) M[col][j] /= div;
    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const f = M[r][col];
      for (let j = col; j <= n; j++) M[r][j] -= f * M[col][j];
    }
  }
  return M.map((row) => row[n]);
}

function evalPolyNum(poly: Polynomial, x: number): number {
  let acc = 0;
  for (let i = poly.length - 1; i >= 0; i--) acc = acc * x + poly[i];
  return acc;
}

// General Partial Fractions for proper rational P(x)/Q(x), deg(Q) in [2..4]
function tryGeneralPartialFractions(
  numerator: string,
  denominator: string,
  ctx: IntegrationContext
): Integrated | null {
  const P = exprToPolynomial(numerator, ctx);
  const Q = exprToPolynomial(denominator, ctx);
  if (!P || !Q) return null;
  const degQ = polyDegree(Q);
  if (degQ < 2 || degQ > 4 || polyDegree(P) >= degQ) return null;

  // Normalize Q to be monic (track leading coeff leadQ)
  const leadQ = Q[degQ];
  if (Math.abs(leadQ) < 1e-12) return null;
  let remQ = polyScale(Q, 1 / leadQ);
  const normP = polyScale(P, 1 / leadQ);

  // Extract rational roots via Rational Root Theorem
  const rootCounts = new Map<number, number>();
  const addRoot = (r: number) => {
    const key = Math.abs(r) < 1e-10 ? 0 : Math.round(r * 1e9) / 1e9;
    rootCounts.set(key, (rootCounts.get(key) ?? 0) + 1);
  };

  let progress = true;
  while (polyDegree(remQ) >= 1 && progress) {
    progress = false;
    // Check 0 first, then small rationals p/q
    const testRoots: number[] = [0];
    for (let q = 1; q <= 6; q++) {
      for (let p = 1; p <= 12; p++) {
        testRoots.push(p / q, -p / q);
      }
    }
    for (const r of testRoots) {
      if (Math.abs(evalPolyNum(remQ, r)) < 1e-9) {
        const div = polyDivide(remQ, [-r, 1]);
        if (div && Math.abs(div.remainder[0]) < 1e-7) {
          addRoot(r);
          remQ = div.quotient;
          progress = true;
          break;
        }
      }
    }
  }

  // Remaining factor must be constant (deg 0) or irreducible quadratic (deg 2)
  const remDeg = polyDegree(remQ);
  if (remDeg !== 0 && remDeg !== 2) return null;

  // Need at least 2 factors (or a quadratic + linear factor, or repeated linear factor of deg >= 3)
  const distinctRoots = Array.from(rootCounts.entries());
  const totalLinear = distinctRoots.reduce((s, [, m]) => s + m, 0);
  if (degQ === 2 && remDeg === 2) return null; // handled by tryQuadraticRational
  if (distinctRoots.length === 1 && remDeg === 0 && totalLinear === 2) return null; // single (x-r)^2 handled directly

  // Build partial fraction basis: each item has { numPoly (1 or x), factorPoly }
  interface PFBasis {
    kind: "lin" | "quad0" | "quad1";
    root?: number;
    power?: number;
    quad?: Polynomial;
    polyContrib: Polynomial;
  }
  const basis: PFBasis[] = [];
  const fullQ = polyScale(Q, 1 / leadQ);

  for (const [r, mult] of distinctRoots) {
    for (let k = 1; k <= mult; k++) {
      let linPow: Polynomial = [1];
      for (let j = 0; j < k; j++) linPow = polyMul(linPow, [-r, 1]);
      const div = polyDivide(fullQ, linPow);
      if (!div) return null;
      basis.push({ kind: "lin", root: r, power: k, polyContrib: div.quotient });
    }
  }
  if (remDeg === 2) {
    const div = polyDivide(fullQ, remQ);
    if (!div) return null;
    basis.push({ kind: "quad0", quad: remQ, polyContrib: div.quotient });
    basis.push({ kind: "quad1", quad: remQ, polyContrib: polyMul([0, 1], div.quotient) });
  }

  if (basis.length !== degQ) return null;

  const mat: number[][] = Array.from({ length: degQ }, () => Array(degQ).fill(0));
  const rhs: number[] = Array.from({ length: degQ }, (_, deg) => normP[deg] ?? 0);
  for (let col = 0; col < degQ; col++) {
    for (let row = 0; row < degQ; row++) {
      mat[row][col] = basis[col].polyContrib[row] ?? 0;
    }
  }
  const sol = solveLinearSystem(mat, rhs);
  if (!sol) return null;

  const v = ctx.variable;
  const termExprs: string[] = [];
  let q0Coeff = 0;
  let q1Coeff = 0;
  let quadFactor: Polynomial | null = null;

  for (let i = 0; i < basis.length; i++) {
    const coeff = sol[i];
    if (Math.abs(coeff) < 1e-10) continue;
    const item = basis[i];
    if (item.kind === "lin") {
      const cStr = rationalNumberString(coeff);
      const rStr = rationalNumberString(item.root!);
      const linExpr = rStr === "0" ? v : `(${v}-(${rStr}))`;
      const denExpr = item.power === 1 ? linExpr : `(${linExpr})^${item.power}`;
      termExprs.push(`(${cStr})/(${denExpr})`);
    } else if (item.kind === "quad0") {
      q0Coeff = coeff;
      quadFactor = item.quad!;
    } else if (item.kind === "quad1") {
      q1Coeff = coeff;
      quadFactor = item.quad!;
    }
  }
  if (quadFactor && (Math.abs(q0Coeff) > 1e-10 || Math.abs(q1Coeff) > 1e-10)) {
    const qNum = polyToExpr([q0Coeff, q1Coeff], v);
    const qDen = polyToExpr(quadFactor, v);
    termExprs.push(`(${qNum})/(${qDen})`);
  }

  if (termExprs.length < 2) return null;

  const integratedTerms: Integrated[] = [];
  for (const term of termExprs) {
    try {
      const res = integrateNode(parse(simplifyExpr(term)), {
        ...ctx,
        depth: ctx.depth + 1,
      });
      integratedTerms.push(res);
    } catch {
      return null;
    }
  }

  const combinedExpr = simplifyExpr(integratedTerms.map((t) => `(${t.expr})`).join("+"));
  const decompLatex = termExprs.map((t) => toLatex(simplifyExpr(t))).join(" + ").replace(/\+\s*-/g, "- ");
  return {
    expr: combinedExpr,
    partsCost: integratedTerms.reduce((s, t) => s + (t.partsCost ?? 0), 0),
    method: "partial fractions decomposition",
    methodZh: "部分分式分解法",
    steps: [
      `\\frac{${toLatex(numerator)}}{${toLatex(denominator)}}=${decompLatex}`,
      `${intLatex(`(${numerator})/(${denominator})`, ctx)}=${termExprs.map((t) => intLatex(simplifyExpr(t), ctx)).join("+")}`,
      ...integratedTerms.flatMap((t) => t.steps),
      `${intLatex(`(${numerator})/(${denominator})`, ctx)}=${toLatex(combinedExpr)}+C`,
    ],
  };
}

// ── EXPANDED TRIG POWERS & PRODUCTS: sin^m cos^n, sec^4, tan^3, cot^3, sec^2*tan^n ──
function tryExpandedTrigPowers(node: AnyNode, ctx: IntegrationContext): Integrated | null {
  const n = unwrapNode(node);
  const text = n.toString();

  // Single trig power: sec^4, tan^3, cot^3, tan^4
  if (n.type === "OperatorNode" && (n as any).op === "^") {
    const [rawBase, rawExp] = (n as any).args as AnyNode[];
    const base = unwrapNode(rawBase);
    const fn = functionName(base);
    const arg = functionArg(base)?.toString();
    const expVal = constantValue(rawExp.toString(), ctx);
    const d = arg ? affineDerivative(arg, ctx) : null;
    if (arg && d && expVal !== null && Number.isInteger(expVal)) {
      if (fn === "sec" && expVal === 4) {
        const res = simplifyExpr(`(tan(${arg})+tan(${arg})^3/3)/(${d})`);
        return {
          expr: res,
          partsCost: 0,
          method: "secant-tangent substitution",
          methodZh: "正割與正切代換法",
          steps: [
            `\\sec^4(${toLatex(arg)})=\\sec^2(${toLatex(arg)})(1+\\tan^2(${toLatex(arg)}))`,
            `u=\\tan(${toLatex(arg)}),\\quad du=${toLatex(d)}\\sec^2(${toLatex(arg)})\\,${dVar(ctx)}`,
            `${intLatex(text, ctx)}=${toLatex(res)}+C`,
          ],
        };
      }
      if (fn === "tan" && expVal === 3) {
        const res = simplifyExpr(`(tan(${arg})^2/2+log(abs(cos(${arg}))))/(${d})`);
        return {
          expr: res,
          partsCost: 0,
          method: "tangent power reduction",
          methodZh: "正切高次降冪法",
          steps: [
            `\\tan^3(${toLatex(arg)})=\\tan(${toLatex(arg)})(\\sec^2(${toLatex(arg)})-1)`,
            `${intLatex(text, ctx)}=${toLatex(res)}+C`,
          ],
        };
      }
      if (fn === "cot" && expVal === 3) {
        const res = simplifyExpr(`(-cot(${arg})^2/2-log(abs(sin(${arg}))))/(${d})`);
        return {
          expr: res,
          partsCost: 0,
          method: "cotangent power reduction",
          methodZh: "餘切高次降冪法",
          steps: [
            `\\cot^3(${toLatex(arg)})=\\cot(${toLatex(arg)})(\\csc^2(${toLatex(arg)})-1)`,
            `${intLatex(text, ctx)}=${toLatex(res)}+C`,
          ],
        };
      }
      if (fn === "tan" && expVal === 4) {
        const res = simplifyExpr(`(tan(${arg})^3/3-tan(${arg})+(${arg}))/(${d})`);
        return {
          expr: res,
          partsCost: 0,
          method: "tangent power reduction",
          methodZh: "正切高次降冪法",
          steps: [
            `\\tan^4(${toLatex(arg)})=\\tan^2(${toLatex(arg)})\\sec^2(${toLatex(arg)})-\\sec^2(${toLatex(arg)})+1`,
            `${intLatex(text, ctx)}=${toLatex(res)}+C`,
          ],
        };
      }
    }
  }

  // Product of trig powers: sin^m(u)*cos^n(u), sec^m(u)*tan^n(u)
  if (n.type === "OperatorNode" && (n as any).op === "*") {
    const factors = flattenOperator(n, "*").map(unwrapNode);
    const trigInfo: Array<{ fn: string; arg: string; power: number }> = [];
    for (const f of factors) {
      if (f.type === "FunctionNode" && ["sin", "cos", "sec", "tan"].includes(functionName(f) ?? "")) {
        const arg = functionArg(f)?.toString();
        if (!arg) return null;
        trigInfo.push({ fn: functionName(f)!, arg, power: 1 });
      } else if (f.type === "OperatorNode" && (f as any).op === "^") {
        const b = unwrapNode((f as any).args[0]);
        const p = constantValue((f as any).args[1].toString(), ctx);
        const fn = functionName(b);
        const arg = functionArg(b)?.toString();
        if (fn && arg && ["sin", "cos", "sec", "tan"].includes(fn) && p !== null && Number.isInteger(p) && p >= 1 && p <= 6) {
          trigInfo.push({ fn, arg, power: p });
        } else {
          return null;
        }
      } else {
        return null;
      }
    }
    if (trigInfo.length !== 2) return null;
    const sameArg = simplifyExpr(trigInfo[0].arg) === simplifyExpr(trigInfo[1].arg);
    if (!sameArg) return null;
    const arg = trigInfo[0].arg;
    const d = affineDerivative(arg, ctx);
    if (!d) return null;

    const sinF = trigInfo.find((t) => t.fn === "sin");
    const cosF = trigInfo.find((t) => t.fn === "cos");
    if (sinF && cosF) {
      const m = sinF.power, k = cosF.power;
      const u = freshSubstitutionVariable(ctx);
      // Odd sin power -> sub u = cos(arg)
      if (m % 2 === 1 && m >= 3) {
        const half = (m - 1) / 2;
        const poly = `-(1-${u}^2)^${half}*${u}^${k}/(${d})`;
        return integrateSubstitution(text, `cos(${arg})`, `-(${d})*sin(${arg})`, poly, u, ctx, [
          `\\sin^2(${toLatex(arg)})=1-\\cos^2(${toLatex(arg)})`,
        ]);
      }
      // Odd cos power -> sub u = sin(arg)
      if (k % 2 === 1 && k >= 3) {
        const half = (k - 1) / 2;
        const poly = `${u}^${m}*(1-${u}^2)^${half}/(${d})`;
        return integrateSubstitution(text, `sin(${arg})`, `(${d})*cos(${arg})`, poly, u, ctx, [
          `\\cos^2(${toLatex(arg)})=1-\\sin^2(${toLatex(arg)})`,
        ]);
      }
      // Both even: sin^2 * cos^2 -> (1 - cos(4*arg))/8
      if (m === 2 && k === 2) {
        const rewritten = `(1-cos(4*(${arg})))/8`;
        const inner = integrateNode(parse(simplifyExpr(rewritten)), { ...ctx, depth: ctx.depth + 1 });
        return {
          expr: inner.expr,
          partsCost: inner.partsCost,
          method: "double-angle identity",
          methodZh: "倍角公式降冪法",
          steps: [
            `\\sin^2(${toLatex(arg)})\\cos^2(${toLatex(arg)})=\\frac{\\sin^2(2${toLatex(arg)})}{4}=\\frac{1-\\cos(4${toLatex(arg)})}{8}`,
            ...inner.steps,
            `${intLatex(text, ctx)}=${toLatex(inner.expr)}+C`,
          ],
        };
      }
    }

    const secF = trigInfo.find((t) => t.fn === "sec");
    const tanF = trigInfo.find((t) => t.fn === "tan");
    if (secF && tanF) {
      const u = freshSubstitutionVariable(ctx);
      if (secF.power % 2 === 0 && secF.power >= 2) {
        const half = (secF.power - 2) / 2;
        const poly = `${u}^${tanF.power}*(1+${u}^2)^${half}/(${d})`;
        return integrateSubstitution(text, `tan(${arg})`, `(${d})*sec(${arg})^2`, poly, u, ctx);
      }
      if (tanF.power % 2 === 1 && secF.power >= 1) {
        const half = (tanF.power - 1) / 2;
        const poly = `${u}^${secF.power - 1}*(${u}^2-1)^${half}/(${d})`;
        return integrateSubstitution(text, `sec(${arg})`, `(${d})*sec(${arg})*tan(${arg})`, poly, u, ctx);
      }
    }
  }
  return null;
}

// ── WEIERSTRASS SUBSTITUTION t = tan(u/2) FOR K / (A*sin(u) + B*cos(u) + C) ──
function tryWeierstrassSub(
  numerator: string,
  denominator: string,
  ctx: IntegrationContext
): Integrated | null {
  if (hasVariable(numerator, ctx)) return null;
  const K = constantValue(numerator, ctx);
  if (K === null || Math.abs(K) < 1e-12) return null;
  const denNode = unwrapNode(parse(denominator));
  // Split denominator sum into terms of const, sin(u), cos(u)
  const terms: Array<{ sign: number; node: AnyNode }> = [];
  const walk = (nd: AnyNode, sign: number) => {
    const u = unwrapNode(nd) as any;
    if (u.type === "OperatorNode" && u.args.length === 2 && (u.op === "+" || u.op === "-")) {
      walk(u.args[0], sign);
      walk(u.args[1], u.op === "-" ? -sign : sign);
    } else if (u.type === "OperatorNode" && u.op === "-" && u.args.length === 1) {
      walk(u.args[0], -sign);
    } else {
      terms.push({ sign, node: u });
    }
  };
  walk(denNode, 1);

  let A = 0, B = 0, C = 0;
  let sharedArg: string | null = null;
  for (const item of terms) {
    const tStr = item.node.toString();
    if (!hasVariable(tStr, ctx)) {
      const cVal = constantValue(tStr, ctx);
      if (cVal === null) return null;
      C += item.sign * cVal;
      continue;
    }
    // Check c * sin(arg) or c * cos(arg)
    const factors = item.node.type === "OperatorNode" && (item.node as any).op === "*"
      ? flattenOperator(item.node, "*").map(unwrapNode)
      : [item.node];
    let coef = item.sign;
    let trigFn: string | null = null;
    let trigArg: string | null = null;
    for (const f of factors) {
      if (!hasVariable(f.toString(), ctx)) {
        const cv = constantValue(f.toString(), ctx);
        if (cv === null) return null;
        coef *= cv;
      } else if (["sin", "cos"].includes(functionName(f) ?? "") && !trigFn) {
        trigFn = functionName(f);
        trigArg = functionArg(f)?.toString() ?? null;
      } else {
        return null;
      }
    }
    if (!trigFn || !trigArg) return null;
    if (sharedArg === null) sharedArg = trigArg;
    else if (simplifyExpr(sharedArg) !== simplifyExpr(trigArg)) return null;
    if (trigFn === "sin") A += coef;
    else B += coef;
  }

  if (!sharedArg || (Math.abs(A) < 1e-12 && Math.abs(B) < 1e-12)) return null;
  const k = affineDerivative(sharedArg, ctx);
  if (!k) return null;

  // Under t = tan(u/2): sin(u) = 2t/(1+t^2), cos(u) = (1-t^2)/(1+t^2), du = 2 dt/(1+t^2)
  // Integral = (2*K/k) * int dt / ((C-B)*t^2 + 2*A*t + (C+B))
  const tVar = freshSubstitutionVariable(ctx);
  const quadPoly = [C + B, 2 * A, C - B];
  const quadExpr = polyToExpr(quadPoly, tVar);
  if (quadExpr === "0") return null;

  const numExpr = simplifyExpr(`(2*(${numerator}))/(${k})`);
  const transformed = simplifyExpr(`(${numExpr})/(${quadExpr})`);
  try {
    const childCtx: IntegrationContext = {
      ...ctx,
      variable: tVar,
      depth: ctx.depth + 1,
      reservedVariables: [...(ctx.reservedVariables ?? []), ctx.variable],
    };
    const child = integrateNode(parse(transformed), childCtx);
    const halfArg = simplifyExpr(`(${sharedArg})/2`);
    const back = simplifyExpr(substituteVariable(child.expr, tVar, `tan(${halfArg})`));
    const tl = variableLatex(tVar);
    return {
      expr: back,
      partsCost: child.partsCost,
      method: "Weierstrass tangent half-angle substitution",
      methodZh: "萬能半角代換法 (t = tan(u/2))",
      steps: [
        `${tl}=\\tan\\left(${toLatex(halfArg)}\\right),\\quad \\sin(${toLatex(sharedArg)})=\\frac{2${tl}}{1+${tl}^2},\\quad \\cos(${toLatex(sharedArg)})=\\frac{1-${tl}^2}{1+${tl}^2}`,
        `${intLatex(`(${numerator})/(${denominator})`, ctx)}=${intLatex(transformed, childCtx)}`,
        ...child.steps,
        `\\text{Substitute back: }${tl}=\\tan\\left(${toLatex(halfArg)}\\right)`,
        `${intLatex(`(${numerator})/(${denominator})`, ctx)}=${toLatex(back)}+C`,
      ],
    };
  } catch {
    return null;
  }
}

// ── EXPONENTIAL SUBSTITUTION u = exp(k*x) (e.g., e^x/(1+e^{2x}), 1/(1+e^x)) ──
function tryExpSubstitution(node: AnyNode, ctx: IntegrationContext): Integrated | null {
  if (ctx.depth >= 6) return null;
  const text = node.toString();
  // Find exponential terms exp(k*x + b)
  const expInners: Array<{ k: number; expr: string }> = [];
  node.traverse((raw: AnyNode) => {
    const n = unwrapNode(raw);
    const inner = exponentialInner(n);
    if (inner && hasVariable(inner, ctx)) {
      const d = affineDerivative(inner, ctx);
      const kv = d ? constantValue(d, ctx) : null;
      if (kv !== null && Math.abs(kv) > 1e-12) {
        expInners.push({ k: kv, expr: inner });
      }
    }
  });
  if (expInners.length === 0) return null;
  // Choose smallest positive |k| as base u = exp(baseK * x)
  const baseK = Math.min(...expInners.map((e) => Math.abs(e.k)));
  const uExpr = baseK === 1 ? `exp(${ctx.variable})` : `exp(${rationalNumberString(baseK)}*${ctx.variable})`;
  const uVar = freshSubstitutionVariable(ctx);

  // Transform node by replacing exp(m*baseK*x + c) -> exp(c) * u^m
  let ok = true;
  const replaced = (node.clone() as any)
    .transform((raw: AnyNode) => {
      const n = unwrapNode(raw);
      const inner = exponentialInner(n);
      if (inner && hasVariable(inner, ctx)) {
        const p = exprToPolynomial(inner, ctx);
        if (p && polyDegree(p) === 1) {
          const ratio = p[1] / baseK;
          if (Number.isInteger(Math.round(ratio)) && Math.abs(ratio - Math.round(ratio)) < 1e-9) {
            const m = Math.round(ratio);
            const c0 = p[0];
            const cFactor = Math.abs(c0) < 1e-12 ? "" : `exp(${rationalNumberString(c0)})*`;
            return parse(`${cFactor}(${uVar})^(${m})`);
          }
        }
        ok = false;
      }
      return raw;
    })
    .toString();
  if (!ok || hasVariable(replaced, ctx)) return null;

  // dx = du / (baseK * u)
  const transformed = simplifyExpr(`(${replaced})/((${rationalNumberString(baseK)})*${uVar})`);
  try {
    const childCtx: IntegrationContext = {
      ...ctx,
      variable: uVar,
      depth: ctx.depth + 1,
      reservedVariables: [...(ctx.reservedVariables ?? []), ctx.variable],
    };
    const child = integrateNode(parse(transformed), childCtx);
    const back = simplifyExpr(substituteVariable(child.expr, uVar, `(${uExpr})`));
    const ul = variableLatex(uVar);
    return {
      expr: back,
      partsCost: child.partsCost,
      method: `exponential substitution + ${child.method}`,
      methodZh: `指數代換法 + ${child.methodZh}`,
      steps: [
        `${ul}=${toLatex(uExpr)},\\quad d${ul}=${toLatex(rationalNumberString(baseK))}${ul}\\,${dVar(ctx)}`,
        `${intLatex(text, ctx)}=${intLatex(transformed, childCtx)}`,
        ...child.steps,
        `\\text{Substitute back: }${ul}=${toLatex(uExpr)}`,
        `${intLatex(text, ctx)}=${toLatex(back)}+C`,
      ],
    };
  } catch {
    return null;
  }
}

// ── LOGARITHMIC POWERS & QUADRATIC LOGS: ln(x)^2, x^m*ln(x)^2, ln(x^2±a^2) ──
function tryLogSpecial(node: AnyNode, ctx: IntegrationContext): Integrated | null {
  const n = unwrapNode(node);
  const v = ctx.variable;
  const vl = variableLatex(v);
  const text = n.toString();

  // ln(x)^2 or ln(ax+b)^2
  if (n.type === "OperatorNode" && (n as any).op === "^") {
    const b = unwrapNode((n as any).args[0]);
    const expV = constantValue((n as any).args[1].toString(), ctx);
    if (isNaturalLogNode(b) && expV === 2) {
      const inner = functionArg(b)!.toString();
      const d = affineDerivative(inner, ctx);
      if (d) {
        const res = simplifyExpr(`((${inner})*log(${inner})^2 - 2*(${inner})*log(${inner}) + 2*(${inner}))/(${d})`);
        return {
          expr: res,
          partsCost: 2,
          method: "repeated integration by parts",
          methodZh: "重複分部積分法",
          steps: [
            `u=\\left(\\ln(${toLatex(inner)})\\right)^2,\\quad dv=1\\,${dVar(ctx)}`,
            `${intLatex(text, ctx)}=${toLatex(res)}+C`,
          ],
        };
      }
    }
  }

  // ln(A*x^2 + C) -> by parts: x*ln(Ax^2+C) - int 2Ax^2/(Ax^2+C) dx
  if (isNaturalLogNode(n)) {
    const inner = functionArg(n)!.toString();
    const q = exprToPolynomial(inner, ctx);
    if (q && polyDegree(q) === 2 && Math.abs(q[1]) < 1e-12 && Math.abs(q[0]) > 1e-12 && Math.abs(q[2]) > 1e-12) {
      const ratio = q[0] / q[2]; // inner = A*(x^2 + ratio)
      let res: string;
      if (ratio > 0) {
        const aStr = exactSqrtExpr(ratio);
        res = simplifyExpr(`${v}*log(${inner}) - 2*${v} + 2*(${aStr})*atan(${v}/(${aStr}))`);
      } else {
        const aStr = exactSqrtExpr(-ratio);
        res = simplifyExpr(`${v}*log(abs(${inner})) - 2*${v} + (${aStr})*log(abs((${v}-(${aStr}))/(${v}+(${aStr}))))`);
      }
      return {
        expr: res,
        partsCost: 1,
        method: "integration by parts + rational decomposition",
        methodZh: "分部積分法 + 有理分拆",
        steps: [
          `u=\\ln(${toLatex(inner)}),\\quad dv=1\\,${dVar(ctx)},\\quad du=\\frac{${toLatex(derivativeExpr(inner, ctx))}}{${toLatex(inner)}}\\,${dVar(ctx)},\\quad v=${vl}`,
          `${intLatex(text, ctx)}=${vl}\\ln(${toLatex(inner)})-${intLatex(`${v}*(${derivativeExpr(inner, ctx)})/(${inner})`, ctx)}`,
          `${intLatex(text, ctx)}=${toLatex(res)}+C`,
        ],
      };
    }
  }

  return null;
}

// ── ALGEBRAIC LINEAR RADICAL SUB: P(x)*(ax+b)^(p/q) or P(x)/(ax+b)^(p/q) ──
function extractLinRad(node: AnyNode, ctx: IntegrationContext): { inner: string; a: number; b: number; expStr: string } | null {
  const n = unwrapNode(node);
  if (functionName(n) === "sqrt" || functionName(n) === "cbrt") {
    const inner = functionArg(n)!.toString();
    const p = exprToPolynomial(inner, ctx);
    if (p && polyDegree(p) === 1 && Math.abs(p[1]) > 1e-12) {
      return { inner, a: p[1], b: p[0], expStr: functionName(n) === "sqrt" ? "1/2" : "1/3" };
    }
  }
  if (n.type === "OperatorNode" && (n as any).op === "^") {
    const base = unwrapNode((n as any).args[0]);
    const expStr = (n as any).args[1].toString();
    const expVal = constantValue(expStr, ctx);
    const p = exprToPolynomial(base.toString(), ctx);
    if (p && polyDegree(p) === 1 && Math.abs(p[1]) > 1e-12 && expVal !== null && !Number.isInteger(expVal)) {
      return { inner: base.toString(), a: p[1], b: p[0], expStr };
    }
  }
  return null;
}

function tryLinearRadicalSub(node: AnyNode, ctx: IntegrationContext): Integrated | null {
  const n = unwrapNode(node);
  if (n.type !== "OperatorNode" || ((n as any).op !== "*" && (n as any).op !== "/")) return null;
  const op = (n as any).op as string;
  const args = (n as any).args as AnyNode[];
  let poly: Polynomial | null = null;
  let rad: { inner: string; a: number; b: number; expStr: string } | null = null;
  let negExp = false;

  if (op === "*") {
    const rRight = extractLinRad(args[1], ctx);
    const pLeft = exprToPolynomial(args[0].toString(), ctx);
    if (rRight && pLeft && polyDegree(pLeft) >= 1 && polyDegree(pLeft) <= 3) {
      poly = pLeft; rad = rRight;
    } else {
      const rLeft = extractLinRad(args[0], ctx);
      const pRight = exprToPolynomial(args[1].toString(), ctx);
      if (rLeft && pRight && polyDegree(pRight) >= 1 && polyDegree(pRight) <= 3) {
        poly = pRight; rad = rLeft;
      }
    }
  } else {
    const rRight = extractLinRad(args[1], ctx);
    const pLeft = exprToPolynomial(args[0].toString(), ctx);
    if (rRight && pLeft && polyDegree(pLeft) >= 1 && polyDegree(pLeft) <= 3) {
      poly = pLeft; rad = rRight; negExp = true;
    }
  }
  if (!poly || !rad) return null;

  const u = freshSubstitutionVariable(ctx);
  const ul = variableLatex(u);
  const aStr = rationalNumberString(rad.a);
  const bStr = rationalNumberString(rad.b);
  // Express P(x) in terms of u = a*x + b => x = (u - b)/a
  let qPoly: Polynomial = [0];
  let uStep: Polynomial = [1];
  const linStep: Polynomial = [-rad.b / rad.a, 1 / rad.a];
  for (let k = 0; k < poly.length; k++) {
    if (Math.abs(poly[k]) > 1e-12) qPoly = polyAdd(qPoly, polyScale(uStep, poly[k]));
    uStep = polyMul(uStep, linStep);
  }
  const expActual = negExp ? simplifyExpr(`-(${rad.expStr})`) : rad.expStr;
  const terms: string[] = [];
  for (let k = 0; k < qPoly.length; k++) {
    const ck = qPoly[k] / rad.a;
    if (Math.abs(ck) < 1e-12) continue;
    const totalExp = simplifyExpr(`${k}+(${expActual})`);
    terms.push(`(${rationalNumberString(ck)})*(${u})^(${totalExp})`);
  }
  if (!terms.length) return null;
  const transformed = terms.join("+");
  return integrateSubstitution(
    n.toString(),
    rad.inner,
    aStr,
    transformed,
    u,
    ctx,
    [`${variableLatex(ctx.variable)}=\\frac{${ul}-${toLatex(bStr)}}{${toLatex(aStr)}},\\quad ${dVar(ctx)}=\\frac{d${ul}}{${toLatex(aStr)}}`]
  );
}

// ── EXTENDED RADICAL RATIONALS: x^2/sqrt(a^2-x^2), 1/(x^2±a^2)^(3/2), 1/(a^2-x^2)^(3/2) ──
function tryExtendedRadicalSub(numerator: string, denominator: string, ctx: IntegrationContext): Integrated | null {
  const v = ctx.variable;
  const vl = variableLatex(v);
  const denNode = unwrapNode(parse(denominator));
  const theta = variableLatex(substitutionAngle(ctx));

  // Case A: c*x^2 / sqrt(a^2 - x^2)
  const sqrtIn = sqrtOf(denNode);
  if (sqrtIn) {
    const numP = exprToPolynomial(numerator, ctx);
    const a2 = detectSquareConstant(sqrtIn, (k) => `${k}-(${v})^2`);
    if (numP && polyDegree(numP) === 2 && Math.abs(numP[0]) < 1e-12 && Math.abs(numP[1]) < 1e-12 && a2 !== null) {
      const cStr = rationalNumberString(numP[2]);
      const aStr = exactSqrtExpr(a2);
      const a2Str = rationalNumberString(a2);
      const res = multiplyExpr(cStr, `(-${v}*sqrt(${a2Str}-${v}^2)+(${a2Str})*asin(${v}/(${aStr})))/2`);
      return {
        expr: res,
        partsCost: 0,
        method: "trigonometric substitution",
        methodZh: "三角代換法",
        steps: [
          `${vl}=${toLatex(aStr)}\\sin${theta},\\quad ${dVar(ctx)}=${toLatex(aStr)}\\cos${theta}\\,d${theta}`,
          `${intLatex(`(${numerator})/(${denominator})`, ctx)}=${toLatex(multiplyExpr(cStr, a2Str))}\\int\\sin^2${theta}\\,d${theta}`,
          `${intLatex(`(${numerator})/(${denominator})`, ctx)}=${toLatex(res)}+C`,
        ],
      };
    }
  }

  // Case B: c / (x^2 + a^2)^(3/2) or c / (a^2 - x^2)^(3/2)
  if (!hasVariable(numerator, ctx) && denNode.type === "OperatorNode" && (denNode as any).op === "^") {
    const baseStr = unwrapNode((denNode as any).args[0]).toString();
    const expVal = constantValue((denNode as any).args[1].toString(), ctx);
    if (expVal !== null && Math.abs(expVal - 1.5) < 1e-9) {
      const a2Plus = detectSquareConstant(baseStr, (k) => `${k}+(${v})^2`);
      if (a2Plus !== null) {
        const a2Str = rationalNumberString(a2Plus);
        const res = simplifyExpr(`(${numerator})*${v}/((${a2Str})*sqrt(${v}^2+(${a2Str})))`);
        return {
          expr: res,
          partsCost: 0,
          method: "trigonometric substitution",
          methodZh: "三角代換法",
          steps: [
            `${vl}=${toLatex(exactSqrtExpr(a2Plus))}\\tan${theta},\\quad ${dVar(ctx)}=${toLatex(exactSqrtExpr(a2Plus))}\\sec^2${theta}\\,d${theta}`,
            `${intLatex(`(${numerator})/(${denominator})`, ctx)}=${toLatex(res)}+C`,
          ],
        };
      }
      const a2Minus = detectSquareConstant(baseStr, (k) => `${k}-(${v})^2`);
      if (a2Minus !== null) {
        const a2Str = rationalNumberString(a2Minus);
        const res = simplifyExpr(`(${numerator})*${v}/((${a2Str})*sqrt((${a2Str})-${v}^2))`);
        return {
          expr: res,
          partsCost: 0,
          method: "trigonometric substitution",
          methodZh: "三角代換法",
          steps: [
            `${vl}=${toLatex(exactSqrtExpr(a2Minus))}\\sin${theta},\\quad ${dVar(ctx)}=${toLatex(exactSqrtExpr(a2Minus))}\\cos${theta}\\,d${theta}`,
            `${intLatex(`(${numerator})/(${denominator})`, ctx)}=${toLatex(res)}+C`,
          ],
        };
      }
    }
  }
  return null;
}

function integrateNode(node: AnyNode, ctx: IntegrationContext): Integrated {
  const result = integrateNodeImpl(node, ctx);
  const cost =
    result.partsCost ??
    (result.method.includes("integration by parts") ? 1 : 0);
  if ((ctx.partsUsed ?? 0) + cost > 4) {
    throw new UnsupportedIntegral(
      "This derivation requires more than four integrations by parts.",
      "此推導需要超過四次分部積分。"
    );
  }
  return { ...result, partsCost: cost };
}

function integrateNodeImpl(node: AnyNode, ctx: IntegrationContext): Integrated {
  node = unwrapNode(node);
  const text = node.toString();

  if (ctx.depth > 12) {
    throw new UnsupportedIntegral(
      "The recursive method became too long for this expression.",
      "此題的遞迴計算過長，暫未能安全處理。"
    );
  }
  const identities = tryTrigIdentities(node, ctx);
  if (identities) return identities;
  const expandedTrig = tryExpandedTrigPowers(node, ctx);
  if (expandedTrig) return expandedTrig;
  const logSpec = tryLogSpecial(node, ctx);
  if (logSpec) return logSpec;
  const linRad = tryLinearRadicalSub(node, ctx);
  if (linRad) return linRad;

  if (!hasVariable(text, ctx)) {
    return {
      expr: simplifyExpr(`(${text})*(${ctx.variable})`),
      method: "constant rule",
      methodZh: "常數積分法",
      steps: [
        `${intLatex(text, ctx)}=${toLatex(text)}${variableLatex(ctx.variable)}+C`,
      ],
    };
  }

  if (node.type === "SymbolNode" && text === ctx.variable) {
    return {
      expr: `${ctx.variable}^2/2`,
      method: "power rule",
      methodZh: "冪次法則",
      steps: [
        `${intLatex(ctx.variable, ctx)}=\\frac{${variableLatex(ctx.variable)}^2}{2}+C`,
      ],
    };
  }

  if (node.type === "ParenthesisNode") {
    return integrateNode((node as any).content, ctx);
  }

  if (node.type === "OperatorNode") {
    const op = (node as any).op as string;
    const args = (node as any).args as AnyNode[];

    if (op === "unaryMinus" || (op === "-" && args.length === 1)) {
      const inner = integrateNode(args[0], ctx);
      return {
        partsCost: inner.partsCost,
        expr: simplifyExpr(`-(${inner.expr})`),
        method: `constant multiple + ${inner.method}`,
        methodZh: `常數倍法則 + ${inner.methodZh}`,
        steps: [
          `${intLatex(`-(${args[0].toString()})`, ctx)}=-${intLatex(args[0].toString(), ctx)}`,
          ...inner.steps,
        ],
      };
    }

    if (op === "+") {
      const left = integrateNode(args[0], ctx);
      const right = integrateNode(args[1], {
        ...ctx,
        partsUsed: (ctx.partsUsed ?? 0) + (left.partsCost ?? 0),
      });
      return {
        expr: simplifyExpr(`(${left.expr})+(${right.expr})`),
        partsCost: (left.partsCost ?? 0) + (right.partsCost ?? 0),
        method: `linearity + ${left.method} + ${right.method}`,
        methodZh: `線性法則 + ${left.methodZh} + ${right.methodZh}`,
        steps: [
          `${intLatex(`(${args[0].toString()})+(${args[1].toString()})`, ctx)}`,
          ...left.steps,
          ...right.steps,
        ],
      };
    }

    if (op === "-") {
      const left = integrateNode(args[0], ctx);
      const right = integrateNode(args[1], {
        ...ctx,
        partsUsed: (ctx.partsUsed ?? 0) + (left.partsCost ?? 0),
      });
      return {
        expr: simplifyExpr(`(${left.expr})-(${right.expr})`),
        partsCost: (left.partsCost ?? 0) + (right.partsCost ?? 0),
        method: `linearity + ${left.method} + ${right.method}`,
        methodZh: `線性法則 + ${left.methodZh} + ${right.methodZh}`,
        steps: [
          `${intLatex(`(${args[0].toString()})-(${args[1].toString()})`, ctx)}`,
          ...left.steps,
          ...right.steps,
        ],
      };
    }

    if (op === "*") {
      const factors = flattenOperator(node, "*").map(unwrapNode);
      const constants = factors
        .filter(f => isConstantNode(f, ctx))
        .map(f => f.toString());
      const variableFactors = factors.filter(f => !isConstantNode(f, ctx));
      if (constants.length > 0 && variableFactors.length > 0) {
        const c = simplifyExpr(constants.join("*"));
        const rest = combineFactors(variableFactors);
        const inner = integrateNode(parse(rest), {
          ...ctx,
          depth: ctx.depth + 1,
        });
        return {
          partsCost: inner.partsCost,
          expr: multiplyExpr(c, inner.expr),
          method: `constant multiple + ${inner.method}`,
          methodZh: `常數倍法則 + ${inner.methodZh}`,
          steps: [
            `${intLatex(`${c}*(${rest})`, ctx)}=${toLatex(c)}${intLatex(rest, ctx)}`,
            ...inner.steps,
          ],
        };
      }

      const repeatedByParts = tryRepeatedByPartsExpTrig(factors, ctx);
      if (repeatedByParts) return repeatedByParts;

      const reverse = tryReverseChainFromProduct(factors, ctx);
      if (reverse) return reverse;

      const polynomial = exprToPolynomial(text, ctx);
      if (polynomial) {
        const expanded = polyToExpr(polynomial, ctx.variable);
        if (expanded !== text) {
          const integrated = integrateNode(parse(expanded), {
            ...ctx,
            depth: ctx.depth + 1,
          });
          return {
            ...integrated,
            method: "expand polynomial then power rule",
            methodZh: "展開多項式後用冪次法則",
            steps: [
              `${toLatex(text)}=${toLatex(expanded)}`,
              ...integrated.steps,
            ],
          };
        }
      }
      const composedProd = tryComposedSubstitution(node, ctx);
      if (composedProd) return composedProd;
      const byParts = tryByParts(factors, ctx);
      if (byParts) return byParts;
    }

    if (op === "/") {
      let numNode = unwrapNode(args[0]);
      let denArgNode = unwrapNode(args[1]);
      if (numNode.type === "OperatorNode" && (numNode as any).op === "/") {
        const [a0, b0] = (numNode as any).args as AnyNode[];
        const flattened = `(${a0.toString()})/((${b0.toString()})*(${denArgNode.toString()}))`;
        return integrateNode(parse(flattened), { ...ctx, depth: ctx.depth + 1 });
      }
      if (denArgNode.type === "OperatorNode" && (denArgNode as any).op === "/") {
        const [b0, c0] = (denArgNode as any).args as AnyNode[];
        const flattened = `((${numNode.toString()})*(${c0.toString()}))/(${b0.toString()})`;
        return integrateNode(parse(flattened), { ...ctx, depth: ctx.depth + 1 });
      }
      const numerator = args[0].toString();
      const denominator = args[1].toString();
      if (!hasVariable(denominator, ctx)) {
        const inner = integrateNode(args[0], { ...ctx, depth: ctx.depth + 1 });
        const result = divideExpr(inner.expr, denominator);
        return {
          ...inner,
          expr: result,
          steps: [
            ...inner.steps,
            `${intLatex(text, ctx)}=${toLatex(result)}+C`,
          ],
        };
      }
      const denNode = unwrapNode(args[1]);
      const rootInner = sqrtOf(denNode);
      if (rootInner && !hasVariable(numerator, ctx)) {
        const root = trySquareRootQuadratic(rootInner, numerator, true, ctx);
        if (root) return root;
      }
      const extRad = tryExtendedRadicalSub(numerator, denominator, ctx);
      if (extRad) return extRad;
      let reciprocal: string | null = null;
      if (rootInner) reciprocal = `(${rootInner})^(-1/2)`;
      else if (denNode.type === "OperatorNode" && (denNode as any).op === "^") {
        const [base, power] = (denNode as any).args as AnyNode[];
        if (constantValue(power.toString(), ctx) !== null)
          reciprocal = `(${base.toString()})^(-(${power.toString()}))`;
      }
      if (reciprocal) {
        try {
          const converted = simplifyExpr(`(${numerator})*(${reciprocal})`);
          const inner = integrateNode(parse(converted), {
            ...ctx,
            depth: ctx.depth + 1,
          });
          return {
            ...inner,
            steps: [`${toLatex(text)}=${toLatex(converted)}`, ...inner.steps],
          };
        } catch {}
      }
      const quadratic = tryQuadraticRational(numerator, denominator, ctx);
      if (quadratic) return quadratic;
      const quotientReverse = tryReverseChainFromProduct(
        [args[0], parse(`1/(${denominator})`)],
        ctx
      );
      if (quotientReverse) return quotientReverse;
      const longDivision = tryRationalLongDivision(numerator, denominator, ctx);
      if (longDivision) return longDivision;
      const generalPF = tryGeneralPartialFractions(numerator, denominator, ctx);
      if (generalPF) return generalPF;
      const weierstrass = tryWeierstrassSub(numerator, denominator, ctx);
      if (weierstrass) return weierstrass;
      const denomDerivative = derivativeExpr(denominator, ctx);
      const reverseLogCoeff = proportionalTo(numerator, denomDerivative, ctx);
      if (reverseLogCoeff) {
        return {
          expr: multiplyExpr(reverseLogCoeff, `log(abs(${denominator}))`),
          method: "reverse chain logarithmic rule",
          methodZh: "反鏈式對數法則",
          steps: [
            `u=${toLatex(denominator)},\\quad du=${toLatex(denomDerivative)}\\,${dVar(ctx)}`,
            `${intLatex(`(${numerator})/(${denominator})`, ctx)}=${toLatex(reverseLogCoeff)}\\ln\\left|${toLatex(denominator)}\\right|+C`,
          ],
        };
      }
      if (!hasVariable(numerator, ctx)) {
        const denomDeriv = affineDerivative(denominator, ctx);
        if (denomDeriv) {
          const coeff = simplifyExpr(`(${numerator})/(${denomDeriv})`);
          return {
            expr: multiplyExpr(coeff, `log(abs(${denominator}))`),
            method: "logarithmic rule",
            methodZh: "對數積分法",
            steps: [
              `${intLatex(`(${numerator})/(${denominator})`, ctx)}=${toLatex(coeff)}\\ln\\left|${toLatex(denominator)}\\right|+C`,
            ],
          };
        }
      }
    }

    if (op === "^") {
      const base = args[0].toString();
      const exponent = args[1].toString();
      const expVal = constantValue(exponent, ctx);
      const baseConst = constantValue(base, ctx);
      const deriv = affineDerivative(base, ctx);

      if (
        baseConst !== null &&
        baseConst > 0 &&
        baseConst !== 1 &&
        hasVariable(exponent, ctx)
      ) {
        const expDeriv = affineDerivative(exponent, ctx);
        if (expDeriv) {
          const denom = simplifyExpr(`(${expDeriv})*log(${base})`);
          const naturalExponent = `(${exponent})*log(${base})`;
          return {
            expr: divideExpr(`${base}^(${exponent})`, denom),
            method: "exponential rule by conversion to base e",
            methodZh: "轉為自然指數後積分",
            steps: [
              `${toLatex(`${base}^(${exponent})`)}=e^{${toLatex(naturalExponent)}}`,
              `u=${toLatex(naturalExponent)},\\quad du=${toLatex(denom)}\\,${dVar(ctx)}`,
              `${intLatex(`${base}^(${exponent})`, ctx)}=\\frac{${toLatex(`${base}^(${exponent})`)}}{${toLatex(denom)}}+C`,
            ],
          };
        }
      }

      if (expVal !== null && deriv) {
        if (Math.abs(expVal + 1) < 1e-10) {
          return {
            expr: divideExpr(`log(abs(${base}))`, deriv),
            method: "logarithmic rule",
            methodZh: "對數積分法",
            steps: [
              `${intLatex(`(${base})^(-1)`, ctx)}=\\frac{1}{${toLatex(deriv)}}\\ln\\left|${toLatex(base)}\\right|+C`,
            ],
          };
        }
        const newExp = addOneToExponent(exponent);
        const denom = simplifyExpr(`(${deriv})*(${newExp})`);
        return {
          expr: divideExpr(`(${base})^(${newExp})`, denom),
          method: "power rule with affine substitution",
          methodZh: "一次式代換冪次法則",
          steps: [
            `u=${toLatex(base)},\\quad du=${toLatex(deriv)}\\,${dVar(ctx)}`,
            `${intLatex(`(${base})^(${exponent})`, ctx)}=\\frac{${toLatex(`(${base})^(${newExp})`)}}{${toLatex(denom)}}+C`,
          ],
        };
      }

      if (
        (isFunctionNode(args[0], "sec") || isFunctionNode(args[0], "csc")) &&
        expVal === 2
      ) {
        const arg = functionArg(args[0]);
        if (arg) {
          const inner = arg.toString();
          const d = affineDerivative(inner, ctx);
          if (d) {
            if (isFunctionNode(args[0], "sec")) {
              return {
                expr: divideExpr(`tan(${inner})`, d),
                method: "trigonometric rule",
                methodZh: "三角函數積分法",
                steps: [
                  `${intLatex(`sec(${inner})^2`, ctx)}=\\frac{${toLatex(`tan(${inner})`)}}{${toLatex(d)}}+C`,
                ],
              };
            }
            return {
              expr: simplifyExpr(`-(${divideExpr(`cot(${inner})`, d)})`),
              method: "trigonometric rule",
              methodZh: "三角函數積分法",
              steps: [
                `${intLatex(`csc(${inner})^2`, ctx)}=-\\frac{${toLatex(`cot(${inner})`)}}{${toLatex(d)}}+C`,
              ],
            };
          }
        }
      }
      const trigBase = unwrapNode(args[0]);
      if (
        expVal === 3 &&
        isFunctionNode(trigBase, "sec") &&
        (ctx.partsUsed ?? 0) < 4
      ) {
        const inner = functionArg(trigBase)!.toString();
        const d = affineDerivative(inner, ctx);
        if (d) {
          const S = toLatex(`sec(${inner})`);
          const T = toLatex(`tan(${inner})`);
          const coefficient = simplifyExpr(`1/(${d})`);
          const result = simplifyExpr(
            `(sec(${inner})*tan(${inner})+log(abs(sec(${inner})+tan(${inner}))))/(2*(${d}))`
          );
          return {
            expr: result,
            partsCost: 1,
            method: "integration by parts and secant identity",
            methodZh: "分部積分法及正割恆等式",
            steps: [
              `I=${intLatex(text, ctx)}`,
              `p=${S},\\quad dq=${S}^2\\,${dVar(ctx)},\\quad dp=${toLatex(d)}${S}${T}\\,${dVar(ctx)},\\quad q=${toLatex(coefficient)}${T}`,
              `\\int p\\,dq=pq-\\int q\\,dp`,
              `I=${toLatex(coefficient)}${S}${T}-${intLatex(`sec(${inner})*tan(${inner})^2`, ctx)}`,
              `${T}^2=${S}^2-1`,
              `I=${toLatex(coefficient)}${S}${T}-I+${intLatex(`sec(${inner})`, ctx)}`,
              `2I=${toLatex(coefficient)}${S}${T}+${toLatex(coefficient)}\\ln\\left|${S}+${T}\\right|`,
              `${intLatex(text, ctx)}=${toLatex(result)}+C`,
            ],
          };
        }
      }
    }
  }

  if (node.type === "FunctionNode") {
    const fn = functionName(node) ?? "";
    const arg = functionArg(node);
    if (arg) {
      if (fn === "sqrt") {
        const root = trySquareRootQuadratic(arg.toString(), "1", false, ctx);
        if (root) return root;
      }
      const mixed = tryValidatedMixedFunctionTechnique(fn, arg, ctx);
      if (mixed) return mixed;
      const inner = arg.toString();
      const d = affineDerivative(inner, ctx);
      if (d) {
        if (fn === "sin")
          return {
            expr: simplifyExpr(`-cos(${inner})/(${d})`),
            method: "trigonometric rule",
            methodZh: "三角函數積分法",
            steps: [
              `${intLatex(`sin(${inner})`, ctx)}=-\\frac{\\cos\\left(${toLatex(inner)}\\right)}{${toLatex(d)}}+C`,
            ],
          };
        if (fn === "cos")
          return {
            expr: divideExpr(`sin(${inner})`, d),
            method: "trigonometric rule",
            methodZh: "三角函數積分法",
            steps: [
              `${intLatex(`cos(${inner})`, ctx)}=\\frac{\\sin\\left(${toLatex(inner)}\\right)}{${toLatex(d)}}+C`,
            ],
          };
        if (fn === "tan")
          return {
            expr: simplifyExpr(`-log(abs(cos(${inner})))/(${d})`),
            method: "trigonometric logarithmic rule",
            methodZh: "三角對數積分法",
            steps: [
              `${intLatex(`tan(${inner})`, ctx)}=-\\frac{1}{${toLatex(d)}}\\ln\\left|\\cos\\left(${toLatex(inner)}\\right)\\right|+C`,
            ],
          };
        if (fn === "sinh")
          return {
            expr: divideExpr(`cosh(${inner})`, d),
            method: "hyperbolic rule",
            methodZh: "雙曲函數積分法",
            steps: [
              `${intLatex(`sinh(${inner})`, ctx)}=\\frac{\\cosh\\left(${toLatex(inner)}\\right)}{${toLatex(d)}}+C`,
            ],
          };
        if (fn === "cosh")
          return {
            expr: divideExpr(`sinh(${inner})`, d),
            method: "hyperbolic rule",
            methodZh: "雙曲函數積分法",
            steps: [
              `${intLatex(`cosh(${inner})`, ctx)}=\\frac{\\sinh\\left(${toLatex(inner)}\\right)}{${toLatex(d)}}+C`,
            ],
          };
        if (fn === "tanh")
          return {
            expr: divideExpr(`log(cosh(${inner}))`, d),
            method: "hyperbolic logarithmic rule",
            methodZh: "雙曲對數積分法",
            steps: [
              `${intLatex(`tanh(${inner})`, ctx)}=\\frac{\\ln\\left(\\cosh\\left(${toLatex(inner)}\\right)\\right)}{${toLatex(d)}}+C`,
            ],
          };
        if (fn === "exp")
          return {
            expr: divideExpr(`exp(${inner})`, d),
            method: "exponential rule",
            methodZh: "指數積分法",
            steps: [
              `${intLatex(`exp(${inner})`, ctx)}=\\frac{e^{${toLatex(inner)}}}{${toLatex(d)}}+C`,
            ],
          };
        if (fn === "sqrt")
          return {
            expr: divideExpr(`(${inner})^(3/2)`, `(${d})*(3/2)`),
            method: "power rule with affine substitution",
            methodZh: "一次式代換冪次法則",
            steps: [
              `\\sqrt{${toLatex(inner)}}=${toLatex(`(${inner})^(1/2)`)}`,
              `${intLatex(`(${inner})^(1/2)`, ctx)}=\\frac{${toLatex(`(${inner})^(3/2)`)}}{${toLatex(`(${d})*(3/2)`)}}+C`,
            ],
          };
        if (fn === "cbrt") {
          const result = divideExpr(`3*(${inner})^(4/3)`, `4*(${d})`);
          return {
            expr: result,
            method: "power rule with cube-root rewriting",
            methodZh: "立方根轉冪次法則",
            steps: [
              `\\sqrt[3]{${toLatex(inner)}}=${toLatex(`(${inner})^(1/3)`)}`,
              `${intLatex(`(${inner})^(1/3)`, ctx)}=${toLatex(result)}+C`,
            ],
          };
        }
        if (fn === "atan" && (ctx.partsUsed ?? 0) < 4) {
          const result = divideExpr(`(${inner})*atan(${inner})-log(1+(${inner})^2)/2`, d);
          return {
            expr: result,
            partsCost: 1,
            method: "integration by parts (inverse tangent)",
            methodZh: "分部積分法（反正切）",
            steps: [
              `u=\\tan^{-1}\\left(${toLatex(inner)}\\right),\\quad dv=1\\,${dVar(ctx)}`,
              `${intLatex(text, ctx)}=${toLatex(result)}+C`,
            ],
          };
        }
        if (fn === "asin" && (ctx.partsUsed ?? 0) < 4) {
          const result = divideExpr(`(${inner})*asin(${inner})+sqrt(1-(${inner})^2)`, d);
          return {
            expr: result,
            partsCost: 1,
            method: "integration by parts (inverse sine)",
            methodZh: "分部積分法（反正弦）",
            steps: [
              `u=\\sin^{-1}\\left(${toLatex(inner)}\\right),\\quad dv=1\\,${dVar(ctx)}`,
              `${intLatex(text, ctx)}=${toLatex(result)}+C`,
            ],
          };
        }
        if (fn === "acos" && (ctx.partsUsed ?? 0) < 4) {
          const result = divideExpr(`(${inner})*acos(${inner})-sqrt(1-(${inner})^2)`, d);
          return {
            expr: result,
            partsCost: 1,
            method: "integration by parts (inverse cosine)",
            methodZh: "分部積分法（反餘弦）",
            steps: [
              `u=\\cos^{-1}\\left(${toLatex(inner)}\\right),\\quad dv=1\\,${dVar(ctx)}`,
              `${intLatex(text, ctx)}=${toLatex(result)}+C`,
            ],
          };
        }
        if (fn === "log" && (ctx.partsUsed ?? 0) < 4) {
          const base = logBase(node)!;
          if (simplifyExpr(inner) === ctx.variable) {
            const parts = tryByParts([node, parse("1")], ctx);
            if (parts) return parts;
          } else {
            const u = freshSubstitutionVariable(ctx);
            return integrateSubstitution(
              text,
              inner,
              d,
              `log(${u}${base === "e" ? "" : `,${base}`})/(${d})`,
              u,
              ctx
            );
          }
        }
        if (fn === "cot") {
          const result = divideExpr(`log(abs(sin(${inner})))`, d);
          return {
            expr: result,
            method: "trigonometric logarithmic rule",
            methodZh: "三角對數積分法",
            steps: [`${intLatex(text, ctx)}=${toLatex(result)}+C`],
          };
        }
        if (fn === "sec" || fn === "csc") {
          const result = divideExpr(
            fn === "sec"
              ? `log(abs(sec(${inner})+tan(${inner})))`
              : `log(abs(csc(${inner})-cot(${inner})))`,
            d
          );
          return {
            expr: result,
            method: "substitution for a trigonometric logarithmic form",
            methodZh: "代換成三角對數型",
            steps: [`${intLatex(text, ctx)}=${toLatex(result)}+C`],
          };
        }
      }
    }
  }

  const trigSub = tryTrigSubstitution(node, ctx);
  if (trigSub) return trigSub;
  const composed = tryComposedSubstitution(node, ctx);
  if (composed) return composed;
  const expSub = tryExpSubstitution(node, ctx);
  if (expSub) return expSub;

  throw new UnsupportedIntegral(
    "This expression has no elementary antiderivative in the implemented methods. Try expanding brackets, rewriting radicals as powers, or using a single variable.",
    "此式暫未能以已實作的方法求得初等原函數。可嘗試展開括號、把根號改寫成冪次或使用單一變數。"
  );
}

function tryReverseChainFromProduct(
  factors: AnyNode[],
  ctx: IntegrationContext
): Integrated | null {
  const total = combineFactors(factors);
  for (const candidate of factors) {
    if (functionName(candidate) !== "log") continue;
    const u = candidate.toString();
    const du = derivativeExpr(u, ctx);
    const k = proportionalTo(total, `(${u})*(${du})`, ctx);
    if (k) {
      const result = multiplyExpr(k, `(${u})^2/2`);
      return {
        expr: result,
        method: "logarithmic substitution",
        methodZh: "對數代換",
        steps: [
          `u=${toLatex(u)},\\quad du=${toLatex(du)}\\,${dVar(ctx)}`,
          `${intLatex(total, ctx)}=${toLatex(result)}+C`,
        ],
      };
    }
  }
  for (const candidate of factors) {
    if (!["sec", "csc"].includes(functionName(candidate) ?? "")) continue;
    const d = derivativeExpr(candidate.toString(), ctx);
    const k = proportionalTo(total, d, ctx);
    if (k) {
      const result = multiplyExpr(k, candidate.toString());
      return {
        expr: result,
        method: "reverse chain rule",
        methodZh: "反鏈式法則",
        steps: [
          `\\frac{d}{${dVar(ctx)}}${toLatex(candidate.toString())}=${toLatex(d)}`,
          `${intLatex(total, ctx)}=${toLatex(result)}+C`,
        ],
      };
    }
  }
  for (let i = 0; i < factors.length; i++) {
    const candidate = factors[i];
    const rest = combineFactors(factors.filter((_, idx) => idx !== i));

    if (candidate.type === "OperatorNode" && (candidate as any).op === "^") {
      const [baseNode, expNode] = (candidate as any).args as AnyNode[];
      const base = baseNode.toString();
      const exponent = expNode.toString();
      const expVal = constantValue(exponent, ctx);
      if (
        expVal === 2 &&
        ["sec", "csc"].includes(functionName(unwrapNode(baseNode)) ?? "")
      ) {
        const trig = unwrapNode(baseNode);
        const inner = functionArg(trig)!.toString();
        const d = derivativeExpr(inner, ctx);
        const k = proportionalTo(rest, d, ctx);
        if (k) {
          const result = multiplyExpr(
            k,
            functionName(trig) === "sec" ? `tan(${inner})` : `-cot(${inner})`
          );
          return {
            expr: result,
            method: "reverse chain rule",
            methodZh: "反鏈式法則",
            steps: [
              `u=${toLatex(inner)},\\quad du=${toLatex(d)}\\,${dVar(ctx)}`,
              `${intLatex(combineFactors(factors), ctx)}=${toLatex(result)}+C`,
            ],
          };
        }
      }
      if (expVal !== null) {
        const d = derivativeExpr(base, ctx);
        const k = proportionalTo(rest, d, ctx);
        if (k) {
          if (Math.abs(expVal + 1) < 1e-10) {
            return {
              expr: multiplyExpr(k, `log(abs(${base}))`),
              method: "reverse chain rule",
              methodZh: "反鏈式法則",
              steps: [
                `u=${toLatex(base)},\\quad du=${toLatex(d)}\\,${dVar(ctx)}`,
                `${intLatex(`${rest}*(${base})^(${exponent})`, ctx)}=${toLatex(k)}\\ln\\left|${toLatex(base)}\\right|+C`,
              ],
            };
          }
          const newExp = addOneToExponent(exponent);
          return {
            expr: multiplyExpr(k, divideExpr(`(${base})^(${newExp})`, newExp)),
            method: "reverse chain rule",
            methodZh: "反鏈式法則",
            steps: [
              `u=${toLatex(base)},\\quad du=${toLatex(d)}\\,${dVar(ctx)}`,
              `${intLatex(`${rest}*(${base})^(${exponent})`, ctx)}=${toLatex(k)}\\cdot\\frac{${toLatex(`(${base})^(${newExp})`)}}{${toLatex(newExp)}}+C`,
            ],
          };
        }
      }
    }

    if (candidate.type === "FunctionNode") {
      const fn = functionName(candidate) ?? "";
      const arg = functionArg(candidate);
      if (!arg) continue;
      const inner = arg.toString();
      const d = derivativeExpr(inner, ctx);
      const k = proportionalTo(rest, d, ctx);
      if (!k) continue;
      if (fn === "sqrt") {
        const result = multiplyExpr(k, `2*(${inner})^(3/2)/3`);
        return {
          expr: result,
          method: "reverse chain rule",
          methodZh: "反鏈式法則",
          steps: [
            `u=${toLatex(inner)},\\quad du=${toLatex(d)}\\,${dVar(ctx)}`,
            `${intLatex(combineFactors(factors), ctx)}=${toLatex(result)}+C`,
          ],
        };
      }
      if (fn === "exp")
        return {
          expr: multiplyExpr(k, `exp(${inner})`),
          method: "reverse chain rule",
          methodZh: "反鏈式法則",
          steps: [
            `u=${toLatex(inner)},\\quad du=${toLatex(d)}\\,${dVar(ctx)}`,
            `${intLatex(`${rest}*exp(${inner})`, ctx)}=${toLatex(k)}e^{${toLatex(inner)}}+C`,
          ],
        };
      if (fn === "sin")
        return {
          expr: multiplyExpr(k, `-cos(${inner})`),
          method: "reverse chain rule",
          methodZh: "反鏈式法則",
          steps: [
            `u=${toLatex(inner)},\\quad du=${toLatex(d)}\\,${dVar(ctx)}`,
            `${intLatex(`${rest}*sin(${inner})`, ctx)}=-${toLatex(k)}\\cos(${toLatex(inner)})+C`,
          ],
        };
      if (fn === "cos")
        return {
          expr: multiplyExpr(k, `sin(${inner})`),
          method: "reverse chain rule",
          methodZh: "反鏈式法則",
          steps: [
            `u=${toLatex(inner)},\\quad du=${toLatex(d)}\\,${dVar(ctx)}`,
            `${intLatex(`${rest}*cos(${inner})`, ctx)}=${toLatex(k)}\\sin(${toLatex(inner)})+C`,
          ],
        };
    }
  }
  return null;
}

function tryBaseLogByParts(ctx: IntegrationContext, base: string): Integrated {
  const v = ctx.variable;
  const vl = variableLatex(v);
  const display = logBaseDisplay(base, v);
  const isNatural = base === "e";
  const result = isNatural
    ? `${v}*log(${v})-${v}`
    : `${v}*log(${v},${base})-${v}/log(${base})`;
  return {
    expr: result,
    method: isNatural
      ? "integration by parts"
      : "integration by parts with change of base",
    methodZh: isNatural ? "分部積分法" : "換底後分部積分法",
    steps: [
      ...display.setup,
      `u=${display.latex},\\quad dv=1\\,${dVar(ctx)}`,
      `du=${display.du}\\,${dVar(ctx)},\\quad v=${vl}`,
      `${intLatex(display.expr, ctx)}=${vl}${display.latex}-${intLatex(isNatural ? "1" : `1/log(${base})`, ctx)}`,
      isNatural
        ? `${intLatex(display.expr, ctx)}=${vl}\\ln ${vl}-${vl}+C`
        : `${intLatex(display.expr, ctx)}=${vl}${display.latex}-\\frac{${vl}}{\\ln ${toLatex(base)}}+C`,
    ],
  };
}

function tryNaturalLogByParts(ctx: IntegrationContext): Integrated {
  return tryBaseLogByParts(ctx, "e");
}

function tryCommonLogByParts(ctx: IntegrationContext): Integrated {
  return tryBaseLogByParts(ctx, "10");
}

function tryByParts(
  factors: AnyNode[],
  ctx: IntegrationContext
): Integrated | null {
  if (factors.length < 2 || ctx.depth > 10 || (ctx.partsUsed ?? 0) >= 4)
    return null;

  const shadowed = [ctx.variable, ...(ctx.reservedVariables ?? [])].some(
    name => name === "u" || name === "v"
  );
  const p = shadowed ? "p" : "u";
  const q = shadowed ? "q" : "v";
  const logIndex = factors.findIndex(factor =>
    isFixedBaseLogOfVariable(factor, ctx)
  );
  if (logIndex >= 0) {
    const logFactor = factors[logIndex];
    const base = logBase(logFactor)!;
    const isNatural = base === "e";
    const dvExpr = combineFactors(factors.filter((_, idx) => idx !== logIndex));
    const degree = algebraicDegree(dvExpr, ctx);
    if (degree !== null || dvExpr === "1") {
      const n = degree ?? 0;
      const denom = n + 1;
      const power = `${ctx.variable}^${denom}`;
      const display = logBaseDisplay(base, ctx.variable);
      const logExpr = display.expr;
      const first = `(${power})*(${logExpr})/${denom}`;
      const second = isNatural
        ? `(${power})/(${denom * denom})`
        : `(${power})/(${denom * denom}*log(${base}))`;
      const result = simplifyExpr(`(${first})-(${second})`);
      const vl = variableLatex(ctx.variable);
      const logLatex = display.latex;
      const duLatex = display.du;
      const method = isNatural
        ? "integration by parts"
        : "integration by parts with change of base";
      const methodZh = isNatural ? "分部積分法" : "換底後分部積分法";
      const setup = display.setup;
      return {
        expr: result,
        method,
        methodZh,
        steps: [
          ...setup,
          `${p}=${logLatex},\\quad d${q}=${toLatex(dvExpr)}\\,${dVar(ctx)}`,
          `d${p}=${duLatex}\\,${dVar(ctx)},\\quad ${q}=\\frac{${vl}^{${denom}}}{${denom}}`,
          `\\int ${p}\\,d${q}=${p}${q}-\\int ${q}\\,d${p}`,
          `${intLatex(combineFactors(factors), ctx)}=\\frac{${vl}^{${denom}}}{${denom}}${logLatex}-${intLatex(isNatural ? `(${ctx.variable}^${denom}/${denom})/${ctx.variable}` : `(${ctx.variable}^${denom}/${denom})/(${ctx.variable}*log(${base}))`, ctx)}`,
          `${intLatex(combineFactors(factors), ctx)}=${toLatex(result)}+C`,
        ],
      };
    }
  }

  const ranked = factors
    .map((factor, index) => ({
      factor,
      index,
      priority: byPartsPriority(factor, ctx),
    }))
    .filter(item => item.priority > 0)
    .sort((a, b) => b.priority - a.priority);

  for (const item of ranked) {
    const u = item.factor.toString();
    const du = simplifyExpr(derivativeExpr(u, ctx));
    if (!du || isZeroExpr(du, ctx)) continue;
    const dvExpr = combineFactors(
      factors.filter((_, idx) => idx !== item.index)
    );
    try {
      const vIntegral = integrateNode(parse(dvExpr), {
        ...ctx,
        depth: ctx.depth + 1,
        partsUsed: (ctx.partsUsed ?? 0) + 1,
      });
      const vExpr = vIntegral.expr;
      const remainingIntegrand = multiplyExpr(vExpr, du);
      const remainingIntegral = integrateNode(parse(remainingIntegrand), {
        ...ctx,
        depth: ctx.depth + 1,
        partsUsed: (ctx.partsUsed ?? 0) + 1 + (vIntegral.partsCost ?? 0),
      });
      const result = simplifyExpr(
        `(${u})*(${vExpr})-(${remainingIntegral.expr})`
      );
      return {
        expr: result,
        partsCost:
          1 + (vIntegral.partsCost ?? 0) + (remainingIntegral.partsCost ?? 0),
        method: `integration by parts + ${vIntegral.method} + ${remainingIntegral.method}`,
        methodZh: `分部積分法 + ${vIntegral.methodZh} + ${remainingIntegral.methodZh}`,
        steps: [
          ...vIntegral.steps,
          `${p}=${toLatex(u)},\\quad d${q}=${toLatex(dvExpr)}\\,${dVar(ctx)}`,
          `d${p}=${toLatex(du)}\\,${dVar(ctx)},\\quad ${q}=${toLatex(vExpr)}`,
          `\\int ${p}\\,d${q}=${p}${q}-\\int ${q}\\,d${p}`,
          `${intLatex(combineFactors(factors), ctx)}=${toLatex(`(${u})*(${vExpr})`)}-${intLatex(remainingIntegrand, ctx)}`,
          ...remainingIntegral.steps,
          `${intLatex(combineFactors(factors), ctx)}=${toLatex(result)}+C`,
        ],
      };
    } catch {
      continue;
    }
  }
  return null;
}

function structuralZero(expr: string): boolean {
  try {
    return simplify(expr).toString() === "0";
  } catch {
    return false;
  }
}

function matches(expr: string, pattern: string): boolean {
  return structuralZero(`(${expr})-(${pattern})`);
}

function detectSquareConstant(
  inner: string,
  patternFactory: (a2: number) => string
): number | null {
  const vars = Array.from(collectVariables(parse(inner)));
  const ctx = { variable: vars[0] ?? "x", depth: 0 };
  const p = exprToPolynomial(inner, ctx);
  if (!p || polyDegree(p) !== 2 || p[0] <= 0) return null;
  return matches(inner, patternFactory(p[0])) ? p[0] : null;
}

function sqrtOf(node: AnyNode): string | null {
  if (isFunctionNode(node, "sqrt")) {
    const arg = functionArg(node);
    return arg ? arg.toString() : null;
  }
  if (node.type === "OperatorNode" && (node as any).op === "^") {
    const [baseNode, expNode] = (node as any).args as AnyNode[];
    if (matches(expNode.toString(), "1/2")) return baseNode.toString();
  }
  return null;
}

function sqrtExpr(inner: string): string {
  return `sqrt(${inner})`;
}

function isPerfectSquareInteger(n: number): boolean {
  const root = Math.sqrt(n);
  return Number.isInteger(root);
}

function exactSqrtExpr(n: number): string {
  return isPerfectSquareInteger(n)
    ? String(Math.sqrt(n))
    : `sqrt(${rationalNumberString(n)})`;
}

function exactSqrtLatex(n: number): string {
  return isPerfectSquareInteger(n)
    ? toLatex(String(Math.sqrt(n)))
    : `\\sqrt{${toLatex(String(n))}}`;
}

function substitutionAngle(ctx: IntegrationContext): string {
  const used = [ctx.variable, ...(ctx.reservedVariables ?? [])].map(
    variableLatex
  );
  return (
    ["θ", "φ", "α", "β"].find(name => !used.includes(variableLatex(name))) ??
    "θ"
  );
}

function tryTrigSubstitution(
  node: AnyNode,
  ctx: IntegrationContext
): Integrated | null {
  const v = ctx.variable;
  const vl = variableLatex(v);
  const expr = node.toString();
  const angle = substitutionAngle(ctx);
  const angleLatex = variableLatex(angle);

  const divisionNode =
    node.type === "OperatorNode" && (node as any).op === "/"
      ? (node as any)
      : null;
  const reciprocalNumerator = divisionNode
    ? divisionNode.args[0].toString()
    : "1";
  const reciprocalDenominator =
    divisionNode && !hasVariable(reciprocalNumerator, ctx)
      ? (divisionNode.args[1] as AnyNode)
      : null;

  if (reciprocalDenominator) {
    const denomText = reciprocalDenominator.toString();
    const sqrtInner = sqrtOf(reciprocalDenominator);

    const a2ForAtan = detectSquareConstant(denomText, a2 => `${a2}+(${v})^2`);
    if (a2ForAtan !== null) {
      const numerator = simplifyExpr(reciprocalNumerator);
      const aExpr = exactSqrtExpr(a2ForAtan);
      const aLatex = exactSqrtLatex(a2ForAtan);
      const numeratorLatex = toLatex(numerator);
      const coefficientLatex = isOne(numerator)
        ? ""
        : `${numeratorLatex}\\cdot `;
      const result = isOne(numerator)
        ? `atan((${v})/(${aExpr}))/(${aExpr})`
        : `(${numerator})*atan((${v})/(${aExpr}))/(${aExpr})`;
      const exactLatex = `\\frac{${isOne(numerator) ? "1" : numeratorLatex}}{${aLatex}}\\tan^{-1}\\left(\\frac{${vl}}{${aLatex}}\\right)`;
      return {
        expr: result,
        method: "trigonometric substitution / arctangent rule",
        methodZh: "三角代換法／反正切公式",
        exactLatex,
        steps: [
          `${vl}=${aLatex}\\tan ${angleLatex},\\quad ${dVar(ctx)}=${aLatex}\\sec^2 ${angleLatex}\\,d${angleLatex}`,
          `${toLatex(`${a2ForAtan}+(${v})^2`)}=${toLatex(String(a2ForAtan))}\\sec^2 ${angleLatex}`,
          `${intLatex(expr, ctx)}=\\int\\frac{${coefficientLatex}${aLatex}\\sec^2 ${angleLatex}}{${toLatex(String(a2ForAtan))}\\sec^2 ${angleLatex}}\\,d${angleLatex}`,
          `${intLatex(expr, ctx)}=\\frac{${isOne(numerator) ? "1" : numeratorLatex}}{${aLatex}}${angleLatex}+C`,
          `${angleLatex}=\\tan^{-1}\\left(\\frac{${vl}}{${aLatex}}\\right)`,
          `${intLatex(expr, ctx)}=${exactLatex}+C`,
        ],
      };
    }

    if (sqrtInner) {
      const a2ForAsin = detectSquareConstant(sqrtInner, a2 => `${a2}-(${v})^2`);
      if (a2ForAsin !== null) {
        const a = exactSqrtExpr(a2ForAsin);
        const aLatex = toLatex(a);
        const result = `asin((${v})/${a})`;
        return {
          expr: result,
          method: "trigonometric substitution",
          methodZh: "三角代換法",
          steps: [
            `${vl}=${aLatex}\\sin ${angleLatex},\\quad ${dVar(ctx)}=${aLatex}\\cos ${angleLatex}\\,d${angleLatex}`,
            `\\sqrt{${toLatex(`${a2ForAsin}-(${v})^2`)}}=${aLatex}\\cos ${angleLatex}`,
            `${intLatex(expr, ctx)}=\\int\\frac{${aLatex}\\cos ${angleLatex}}{${aLatex}\\cos ${angleLatex}}\\,d${angleLatex}`,
            `${intLatex(expr, ctx)}=${angleLatex}+C`,
            `${angleLatex}=\\sin^{-1}\\left(\\frac{${vl}}{${aLatex}}\\right)`,
            `${intLatex(expr, ctx)}=${toLatex(result)}+C`,
          ],
        };
      }
    }
  }

  const sqrtInner = sqrtOf(node);
  if (sqrtInner) {
    const a2Minus = detectSquareConstant(sqrtInner, a2 => `${a2}-(${v})^2`);
    if (a2Minus !== null) {
      const a = exactSqrtExpr(a2Minus);
      const aLatex = toLatex(a);
      const result = simplifyExpr(
        `(${v})*sqrt(${a2Minus}-(${v})^2)/2+(${a2Minus})*asin((${v})/${a})/2`
      );
      return {
        expr: result,
        method: "trigonometric substitution",
        methodZh: "三角代換法",
        steps: [
          `${vl}=${aLatex}\\sin ${angleLatex},\\quad ${dVar(ctx)}=${aLatex}\\cos ${angleLatex}\\,d${angleLatex}`,
          `\\sqrt{${toLatex(`${a2Minus}-(${v})^2`)}}=${aLatex}\\cos ${angleLatex}`,
          `${intLatex(expr, ctx)}=\\int ${toLatex(String(a2Minus))}\\cos^2 ${angleLatex}\\,d${angleLatex}`,
          `\\cos^2 ${angleLatex}=\\frac{1+\\cos 2${angleLatex}}{2}`,
          `${intLatex(expr, ctx)}=\\frac{${toLatex(String(a2Minus))}}{2}${angleLatex}+\\frac{${toLatex(String(a2Minus))}}{4}\\sin 2${angleLatex}+C`,
          `${angleLatex}=\\sin^{-1}\\left(\\frac{${vl}}{${aLatex}}\\right),\\quad \\sin 2${angleLatex}=\\frac{2${vl}\\sqrt{${toLatex(`${a2Minus}-(${v})^2`)}}}{${toLatex(String(a2Minus))}}`,
          `${intLatex(expr, ctx)}=${toLatex(result)}+C`,
        ],
      };
    }

    const a2Plus = detectSquareConstant(sqrtInner, a2 => `${a2}+(${v})^2`);
    if (a2Plus !== null) {
      const a = exactSqrtExpr(a2Plus);
      const aLatex = toLatex(a);
      let transformed: Integrated;
      try {
        transformed = integrateNode(
          parse(`(${rationalNumberString(a2Plus)})*sec(${angle})^3`),
          {
            ...ctx,
            variable: angle,
            depth: ctx.depth + 1,
            reservedVariables: [...(ctx.reservedVariables ?? []), ctx.variable],
          }
        );
      } catch {
        return null;
      }
      const result = simplifyExpr(
        `(${v})*sqrt((${v})^2+${a2Plus})/2+(${a2Plus})*log(abs(${v}+sqrt((${v})^2+${a2Plus})))/2`
      );
      return {
        expr: result,
        partsCost: transformed.partsCost,
        method: `trigonometric substitution + ${transformed.method}`,
        methodZh: `三角代換法 + ${transformed.methodZh}`,
        steps: [
          `${vl}=${aLatex}\\tan ${angleLatex},\\quad ${dVar(ctx)}=${aLatex}\\sec^2 ${angleLatex}\\,d${angleLatex}`,
          `-\\frac{\\pi}{2}<${angleLatex}<\\frac{\\pi}{2},\\quad \\sec${angleLatex}>0`,
          `\\sqrt{${toLatex(`${a2Plus}+(${v})^2`)}}=${aLatex}\\sec ${angleLatex}`,
          `${intLatex(expr, ctx)}=\\int ${toLatex(String(a2Plus))}\\sec^3 ${angleLatex}\\,d${angleLatex}`,
          ...transformed.steps,
          `${angleLatex}=\\tan^{-1}\\left(\\frac{${vl}}{${aLatex}}\\right),\\quad \\tan${angleLatex}=\\frac{${vl}}{${aLatex}},\\quad \\sec${angleLatex}=\\frac{\\sqrt{${toLatex(sqrtInner)}}}{${aLatex}}`,
          `\\ln\\left|\\sec${angleLatex}+\\tan${angleLatex}\\right|=\\ln\\left|${vl}+\\sqrt{${toLatex(sqrtInner)}}\\right|-\\ln\\left(${aLatex}\\right)`,
          `\\text{The constant term is absorbed into }C`,
          `${intLatex(expr, ctx)}=${toLatex(result)}+C`,
        ],
      };
    }
  }

  return null;
}

export function calculateIntegral(
  input: string,
  preferredVariable?: string
): IntegralResult {
  const normalized = preprocess(input);
  if (!normalized) {
    return {
      input,
      normalized,
      status: "invalid",
      integrandLatex: "",
      method: "invalid input",
      methodZh: "輸入無效",
      stepsLatex: [],
      hintEn:
        "Please enter an expression, for example x^2 + sin(2*x), t^2, or sin(θ).",
      hintZh: "請輸入式子，例如 x^2 + sin(2*x)、t^2 或 sin(θ)。",
    };
  }

  try {
    const node = parse(normalized);
    const detected = detectVariable(
      node,
      preferredVariable ? preprocess(preferredVariable) : undefined
    );
    if (detected === "__multiple__" || !detected) {
      return {
        input,
        normalized,
        status: "unsupported",
        integrandLatex: toLatex(normalized),
        method: "ambiguous variable",
        methodZh: "積分變數不明確",
        stepsLatex: [],
        hintEn:
          "The expression contains more than one variable. Please use a single integration variable, such as x, t, y, α, β, θ, or φ.",
        hintZh:
          "此式含有多於一個變數。請使用單一積分變數，例如 x、t、y、α、β、θ 或 φ。",
      };
    }
    const ctx: IntegrationContext = { variable: detected, depth: 0 };
    let integrated: Integrated;
    try {
      integrated = integrateNode(node, ctx);
    } catch (error) {
      const simplified = simplifyExpr(normalized);
      if (simplified === normalized) throw error;
      try {
        integrated = integrateNode(parse(simplified), ctx);
        integrated.steps.unshift(
          `${toLatex(normalized)}=${toLatex(simplified)}`
        );
      } catch {
        throw error;
      }
    }
    const preserveExactForm = integrated.method.includes("arctangent rule");
    const simplifiedAnswer = preserveExactForm
      ? integrated.expr
      : simplifyExpr(integrated.expr);
    return {
      input,
      normalized,
      status: "ok",
      integrandLatex: toLatex(normalized),
      answerLatex: `${integrated.exactLatex ?? toLatex(simplifiedAnswer)}+C`,
      antiderivative: simplifiedAnswer,
      method: integrated.method,
      methodZh: integrated.methodZh,
      partsCost: integrated.partsCost ?? 0,
      stepsLatex: integrated.steps,
      variable: detected,
      variableLatex: variableLatex(detected),
    };
  } catch (error) {
    if (error instanceof UnsupportedIntegral) {
      return {
        input,
        normalized,
        status: "unsupported",
        integrandLatex: toLatex(normalized),
        method: "unsupported HKDSE M2 pattern",
        methodZh: "暫未支援的 HKDSE M2 模式",
        stepsLatex: [],
        hintEn: error.hintEn,
        hintZh: error.hintZh,
      };
    }
    return {
      input,
      normalized,
      status: "invalid",
      integrandLatex: input,
      method: "invalid input",
      methodZh: "輸入無效",
      stepsLatex: [],
      hintEn:
        "The expression could not be parsed. Use * for multiplication, ^ for powers, and function brackets such as sin(x), sin(t), or sin(θ).",
      hintZh:
        "系統未能讀取此表達式。請使用 * 表示乘法、^ 表示冪次，函數請寫成 sin(x)、sin(t) 或 sin(θ) 等格式。",
    };
  }
}

function intervalIssue(
  node: AnyNode,
  ctx: IntegrationContext,
  lower: number,
  upper: number
): string | null {
  const lo = Math.min(lower, upper),
    hi = Math.max(lower, upper);
  let issue: string | null = null;
  const argumentRange = (arg: AnyNode): [number, number] | null => {
    try {
      const text = arg.toString();
      const points = [lo, hi];
      if (hasVariable(text, ctx)) {
        const d1 = derivativeExpr(text, ctx);
        const d2 = derivativeExpr(d1, ctx);
        if (hasVariable(d2, ctx)) return null;
        const curvature = constantValue(d2, ctx);
        if (curvature === null) return null;
        if (Math.abs(curvature) > 1e-12) {
          const vertex = -evalExpr(d1, ctx.variable, 0) / curvature;
          if (vertex > lo && vertex < hi) points.push(vertex);
        } else if (hasVariable(d1, ctx)) return null;
      }
      const values = points.map(x => evalExpr(text, ctx.variable, x));
      if (!values.every(Number.isFinite)) return null;
      return [Math.min(...values), Math.max(...values)];
    } catch {
      return null;
    }
  };
  const crossesTrigZero = (arg: AnyNode, offset: number): boolean => {
    const range = argumentRange(arg);
    if (!range) {
      issue = "unverified-domain";
      return false;
    }
    return (
      Math.ceil((range[0] - offset) / Math.PI - 1e-10) <=
      Math.floor((range[1] - offset) / Math.PI + 1e-10)
    );
  };
  // Conservative interval bounds certify nonzero composed denominators. Never
  // infer absence of a pole from a finite grid of samples (x^4-a, exp(x)^2-a).
  const composedRange = (raw: AnyNode, depth = 0): [number, number] | null => {
    if (depth > 16) return null;
    const n = unwrapNode(raw) as any;
    const text = n.toString();
    if (!hasVariable(text, ctx)) {
      const value = constantValue(text, ctx);
      return value === null ? null : [value, value];
    }
    if (n.type === "SymbolNode" && n.name === ctx.variable) return [lo, hi];
    const exactRange = argumentRange(n);
    if (exactRange) return exactRange;
    const args: AnyNode[] = n.args ?? [];
    const A = args[0] && composedRange(args[0], depth + 1);
    if (!A) return null;
    let range: [number, number] | null = null;
    if (n.type === "FunctionNode") {
      const fn = functionName(n);
      if (fn === "exp") range = [Math.exp(A[0]), Math.exp(A[1])];
      if (fn === "sqrt" && A[0] >= 0)
        range = [Math.sqrt(A[0]), Math.sqrt(A[1])];
      if (fn === "abs")
        range = [
          A[0] <= 0 && A[1] >= 0 ? 0 : Math.min(Math.abs(A[0]), Math.abs(A[1])),
          Math.max(Math.abs(A[0]), Math.abs(A[1])),
        ];
      if (fn === "sin" || fn === "cos") {
        const f = fn === "sin" ? Math.sin : Math.cos;
        const extrema = [f(A[0]), f(A[1])];
        const offset = fn === "sin" ? Math.PI / 2 : 0;
        const first = Math.ceil((A[0] - offset) / Math.PI);
        const last = Math.floor((A[1] - offset) / Math.PI);
        if (last - first >= 1) extrema.push(-1, 1);
        else if (first === last) extrema.push(first % 2 === 0 ? 1 : -1);
        range = [Math.min(...extrema), Math.max(...extrema)];
      }
    }
    if (n.type === "OperatorNode") {
      if (n.op === "-" && args.length === 1) range = [-A[1], -A[0]];
      else if (n.op === "^") {
        const exponent = constantValue(args[1].toString(), ctx);
        if (exponent !== null && Number.isInteger(exponent) && exponent >= 0) {
          const ends = [A[0] ** exponent, A[1] ** exponent];
          range = [
            exponent > 0 && exponent % 2 === 0 && A[0] <= 0 && A[1] >= 0
              ? 0
              : Math.min(...ends),
            Math.max(...ends),
          ];
        }
      } else {
        const B = args[1] && composedRange(args[1], depth + 1);
        if (!B) return null;
        if (n.op === "+") range = [A[0] + B[0], A[1] + B[1]];
        if (n.op === "-") range = [A[0] - B[1], A[1] - B[0]];
        if (n.op === "*" || (n.op === "/" && (B[0] > 0 || B[1] < 0))) {
          const values = [A[0], A[1]].flatMap(a =>
            [B[0], B[1]].map(b => (n.op === "*" ? a * b : a / b))
          );
          range = [Math.min(...values), Math.max(...values)];
        }
      }
    }
    return range?.every(Number.isFinite) ? range : null;
  };
  const containsRoot = (raw: AnyNode): boolean => {
    const n = unwrapNode(raw) as any;
    if (n.type === "FunctionNode") {
      const fn = functionName(n);
      if (fn === "sqrt" || fn === "abs") return containsRoot(n.args[0]);
      if (fn === "exp" || fn === "sec" || fn === "csc") return false;
      if (fn === "log")
        return containsRoot(parse(`(${n.args[0].toString()})-1`));
      if (["sin", "cos", "tan", "cot"].includes(fn ?? ""))
        return crossesTrigZero(
          n.args[0],
          fn === "cos" || fn === "cot" ? Math.PI / 2 : 0
        );
    }
    if (n.type === "OperatorNode" && n.op === "*")
      return n.args.some(containsRoot);
    if (n.type === "OperatorNode" && n.op === "^") {
      const power = constantValue(n.args[1].toString(), ctx);
      if (power !== null) return power !== 0 && containsRoot(n.args[0]);
      if (!hasVariable(n.args[0].toString(), ctx)) return false;
    }
    const p = nodeToPolynomial(n, ctx);
    if (p) {
      if (polyDegree(p) === 0) return p[0] === 0;
      if (polyDegree(p) === 1) {
        const r = -p[0] / p[1];
        return r >= lo - 1e-10 && r <= hi + 1e-10;
      }
      if (polyDegree(p) === 2) {
        const [c, b, a] = p,
          discriminant = b * b - 4 * a * c;
        return (
          discriminant >= 0 &&
          [
            (-b + Math.sqrt(discriminant)) / (2 * a),
            (-b - Math.sqrt(discriminant)) / (2 * a),
          ].some(r => r >= lo - 1e-10 && r <= hi + 1e-10)
        );
      }
    }
    const range = composedRange(n);
    if (!range) {
      issue = "unverified-domain";
      return false;
    }
    if (range[0] > 0 || range[1] < 0) return false;
    // Interval arithmetic may overestimate; rejecting is safer than claiming
    // that an unverified interval is regular. It is not an out-of-syllabus claim.
    issue = "unverified-domain";
    return true;
  };
  node.traverse((n: any) => {
    if (issue) return;
    if (n.type === "OperatorNode" && n.op === "/" && containsRoot(n.args[1]))
      issue = "singularity";
    if (
      n.type === "OperatorNode" &&
      n.op === "^" &&
      Number(constantValue(n.args[1].toString(), ctx) ?? 0) < 0 &&
      containsRoot(n.args[0])
    )
      issue = "singularity";
    if (
      n.type === "FunctionNode" &&
      ["tan", "sec", "cot", "csc"].includes(n.fn?.name)
    ) {
      if (
        crossesTrigZero(
          n.args[0],
          ["tan", "sec"].includes(n.fn.name) ? Math.PI / 2 : 0
        )
      )
        issue = "singularity";
    }
    if (n.type === "FunctionNode" && ["log", "sqrt"].includes(n.fn?.name)) {
      const arg = n.args[0];
      const p = nodeToPolynomial(arg, ctx);
      const points = [lo, hi];
      if (p && polyDegree(p) === 2) {
        const vertex = -p[1] / (2 * p[2]);
        if (vertex > lo && vertex < hi) points.push(vertex);
      } else
        for (let i = 1; i < 32; i++) points.push(lo + ((hi - lo) * i) / 32);
      if (
        points.some(x => {
          const y = evalExpr(arg.toString(), ctx.variable, x);
          return (
            !Number.isFinite(y) || (n.fn.name === "log" ? y <= 0 : y < -1e-10)
          );
        })
      )
        issue = "real-domain";
    }
  });
  // Also reject non-real interiors (e.g. a fractional power of a negative number).
  if (!issue)
    for (let i = 1; i < 32; i++) {
      try {
        const y = evalExpr(
          node.toString(),
          ctx.variable,
          lo + ((hi - lo) * i) / 32
        );
        if (!Number.isFinite(y)) {
          issue = "real-domain";
          break;
        }
      } catch {
        issue = "real-domain";
        break;
      }
    }
  return issue;
}

function tryAbsoluteSymmetry(
  node: AnyNode,
  ctx: IntegrationContext,
  lower: string,
  upper: string
): DefiniteIntegralResult | null {
  let absolute = false,
    eligible = true;
  node.traverse((n: any) => {
    if (n.type === "FunctionNode") {
      if (
        n.fn?.name === "abs" &&
        unwrapNode(n.args[0]).toString() === ctx.variable
      )
        absolute = true;
      else eligible = false;
    }
  });
  if (!absolute || !eligible) return null;
  const a = constantValue(lower),
    b = constantValue(upper);
  if (a === null || b === null || Math.abs(a + b) > 1e-10 || a === b)
    return null;
  const text = node.toString();
  const odd = [0.3, 0.7, 1.2].every(
    x =>
      Math.abs(
        evalExpr(text, ctx.variable, x) + evalExpr(text, ctx.variable, -x)
      ) < 1e-9
  );
  const even = [0.3, 0.7, 1.2].every(
    x =>
      Math.abs(
        evalExpr(text, ctx.variable, x) - evalExpr(text, ctx.variable, -x)
      ) < 1e-9
  );
  if (!odd && !even) return null;
  let partsCost = 0;
  let value = "0",
    steps = [
      `f(-${variableLatex(ctx.variable)})=-f(${variableLatex(ctx.variable)})`,
      `\\int_{${toLatex(lower)}}^{${toLatex(upper)}}${toLatex(text)}\\,${dVar(ctx)}=0`,
    ];
  if (even) {
    const positive = (node as any)
      .transform((n: any) =>
        n.type === "FunctionNode" && n.fn?.name === "abs" ? n.args[0] : n
      )
      .toString();
    const limit = b > 0 ? upper : lower;
    const result = calculateDefiniteIntegral(
      positive,
      "0",
      limit,
      ctx.variable
    );
    if (result.status !== "ok" || !result.valueExpr) return null;
    partsCost = result.partsCost ?? 0;
    value = multiplyExpr(b > 0 ? "2" : "-2", result.valueExpr);
    steps = [
      `f(-${variableLatex(ctx.variable)})=f(${variableLatex(ctx.variable)})`,
      `\\int_{${toLatex(lower)}}^{${toLatex(upper)}}${toLatex(text)}\\,${dVar(ctx)}=${b > 0 ? "2" : "-2"}\\int_0^{${toLatex(limit)}}${toLatex(positive)}\\,${dVar(ctx)}`,
      ...result.stepsLatex,
      `=${toLatex(value)}`,
    ];
  }
  return {
    input: text,
    normalized: text,
    lower,
    upper,
    lowerLatex: toLatex(lower),
    upperLatex: toLatex(upper),
    integrandLatex: toLatex(text),
    status: "ok",
    valueExpr: value,
    valueLatex: toLatex(value),
    partsCost,
    method: odd ? "odd-function symmetry" : "even-function symmetry",
    methodZh: odd ? "奇函數對稱性" : "偶函數對稱性",
    stepsLatex: steps,
    variable: ctx.variable,
    variableLatex: variableLatex(ctx.variable),
  };
}

const GL16_X = [
  -0.9894009349916499, -0.9445750230732326, -0.8656312023878318, -0.755404408355003,
  -0.6178762444026438, -0.4580167776572274, -0.2816035507792589, -0.0950125098376374,
  0.0950125098376374, 0.2816035507792589, 0.4580167776572274, 0.6178762444026438,
  0.755404408355003, 0.8656312023878318, 0.9445750230732326, 0.9894009349916499,
];
const GL16_W = [
  0.0271524594117541, 0.0622535239386479, 0.0951585116824928, 0.1246289712555339,
  0.1495959888165767, 0.1691565193950025, 0.1826034150449236, 0.1894506104550685,
  0.1894506104550685, 0.1826034150449236, 0.1691565193950025, 0.1495959888165767,
  0.1246289712555339, 0.0951585116824928, 0.0622535239386479, 0.0271524594117541,
];

function gl16Panel(fn: (x: number) => number, a: number, b: number): number {
  const half = (b - a) / 2;
  const mid = (a + b) / 2;
  let sum = 0;
  for (let i = 0; i < 16; i++) {
    const y = fn(mid + half * GL16_X[i]);
    if (!Number.isFinite(y)) return NaN;
    sum += GL16_W[i] * y;
  }
  return sum * half;
}

function numericIntegrateFinite(
  expr: string,
  variable: string,
  a: number,
  b: number
): number | null {
  if (Math.abs(a - b) < 1e-15) return 0;
  const sign = a <= b ? 1 : -1;
  const lo = Math.min(a, b);
  const hi = Math.max(a, b);
  const len = hi - lo;
  const fn = (x: number) => evalExpr(expr, variable, x);
  // Geometric endpoint clustering + uniform interior panels
  const pts: number[] = [lo];
  const epsSteps = [1e-9, 1e-7, 1e-5, 1e-3, 0.02];
  for (const r of epsSteps) pts.push(lo + r * len);
  const nMid = 16;
  for (let i = 1; i < nMid; i++) pts.push(lo + (0.02 + (0.96 * i) / nMid) * len);
  for (let i = epsSteps.length - 1; i >= 0; i--) pts.push(hi - epsSteps[i] * len);
  pts.push(hi);
  let total = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    if (pts[i + 1] <= pts[i]) continue;
    const panel = gl16Panel(fn, pts[i], pts[i + 1]);
    if (!Number.isFinite(panel)) return null;
    total += panel;
  }
  return Number.isFinite(total) ? sign * total : null;
}

function numericIntegrateInfinite(
  expr: string,
  variable: string,
  a: number,
  b: number
): number | null {
  const fn = (x: number) => evalExpr(expr, variable, x);
  const integrateHalfInf = (start: number, dir: 1 | -1): number | null => {
    // Map t in (0, 1) -> x = start + dir * t / (1 - t), dx = dt / (1 - t)^2
    const g = (t: number) => {
      const denom = 1 - t;
      const x = start + (dir * t) / denom;
      const y = fn(x);
      return Number.isFinite(y) ? y / (denom * denom) : NaN;
    };
    const panels = 24;
    let sum = 0;
    for (let i = 0; i < panels; i++) {
      const t0 = i / panels;
      const t1 = (i + 1) / panels;
      const p = gl16Panel(g, t0, t1);
      if (!Number.isFinite(p)) return null;
      sum += p;
    }
    return Number.isFinite(sum) ? sum : null;
  };
  if (Number.isFinite(a) && b === Infinity) return integrateHalfInf(a, 1);
  if (a === -Infinity && Number.isFinite(b)) return integrateHalfInf(b, -1);
  if (a === -Infinity && b === Infinity) {
    const left = integrateHalfInf(0, -1);
    const right = integrateHalfInf(0, 1);
    return left !== null && right !== null ? left + right : null;
  }
  return null;
}

function recognizeExactConstant(val: number, tol = 1e-8): string | null {
  if (!Number.isFinite(val)) return null;
  if (Math.abs(val) < tol) return "0";
  const rounded = Math.round(val);
  if (Math.abs(val - rounded) < tol) return String(rounded);
  for (let d = 2; d <= 24; d++) {
    const n = Math.round(val * d);
    if (Math.abs(val - n / d) < tol) return simplifyExpr(`${n}/${d}`);
  }
  for (let d = 1; d <= 12; d++) {
    const n = Math.round((val * d) / Math.PI);
    if (n !== 0 && Math.abs(val - (n * Math.PI) / d) < tol) {
      return simplifyExpr(`${n}*pi/${d}`);
    }
  }
  return null;
}

function evalEndpointOrLimit(
  F: string,
  variable: string,
  boundExpr: string,
  boundVal: number,
  side: "left" | "right" | "inf" | "neginf"
): { expr: string; num: number } | null {
  if (side === "inf" || side === "neginf") {
    const dir = side === "inf" ? 1 : -1;
    const probes = [50, 500, 1e4, 1e6, 1e8, 1e10].map(v => dir * v);
    const vals: number[] = [];
    for (const x of probes) {
      try {
        const y = evalExpr(F, variable, x);
        if (Number.isFinite(y)) vals.push(y);
      } catch {
        break;
      }
    }
    if (vals.length < 3) return null;
    const last = vals[vals.length - 1];
    const prev = vals[vals.length - 2];
    const prev2 = vals[vals.length - 3];
    if (
      Math.abs(last - prev) > 1e-3 * (1 + Math.abs(last)) ||
      Math.abs(prev - prev2) > 5e-2 * (1 + Math.abs(prev))
    ) {
      return null;
    }
    // Check non-oscillation with shifted probes
    try {
      const extra1 = evalExpr(F, variable, dir * 1.3579e9);
      const extra2 = evalExpr(F, variable, dir * 2.4681e9);
      if (
        !Number.isFinite(extra1) ||
        !Number.isFinite(extra2) ||
        Math.abs(extra1 - last) > 1e-3 * (1 + Math.abs(last)) ||
        Math.abs(extra2 - last) > 1e-3 * (1 + Math.abs(last))
      ) {
        return null;
      }
    } catch {
      return null;
    }
    const exact = recognizeExactConstant(last, 1e-6);
    if (!exact) return null;
    return { expr: exact, num: constantValue(exact) ?? last };
  }

  // Finite endpoint: try exact substitution first
  try {
    const sub = simplifyExpr(substituteVariable(F, variable, `(${boundExpr})`));
    const num = constantValue(sub);
    if (num !== null && Number.isFinite(num)) {
      return { expr: sub, num };
    }
  } catch {
    /* fall through to one-sided limit probe */
  }
  // One-sided limit (e.g. x*ln(x) as x -> 0+ = 0)
  const dir = side === "right" ? 1 : -1;
  const epsList = [1e-4, 1e-6, 1e-8, 1e-10];
  const vals: number[] = [];
  for (const e of epsList) {
    try {
      const y = evalExpr(F, variable, boundVal + dir * e);
      if (Number.isFinite(y)) vals.push(y);
    } catch {
      return null;
    }
  }
  if (vals.length < 3) return null;
  const last = vals[vals.length - 1];
  const prev = vals[vals.length - 2];
  if (Math.abs(last - prev) > 1e-4 * (1 + Math.abs(last))) return null;
  const exact = recognizeExactConstant(last);
  if (!exact) return null;
  return { expr: exact, num: constantValue(exact) ?? last };
}

function tryPiecewiseAbsDefinite(
  node: AnyNode,
  ctx: IntegrationContext,
  lower: string,
  upper: string,
  low: number,
  high: number
): DefiniteIntegralResult | null {
  const absNodes: Array<{ inner: string; root: number; rootExpr: string }> = [];
  let supported = true;
  node.traverse((n: any) => {
    if (n.type === "FunctionNode" && n.fn?.name === "abs") {
      const inner = unwrapNode(n.args[0]).toString();
      const p = exprToPolynomial(inner, ctx);
      if (!p || polyDegree(p) !== 1 || Math.abs(p[1]) < 1e-12) {
        supported = false;
        return;
      }
      const root = -p[0] / p[1];
      const rootExpr = rationalNumberString(root);
      absNodes.push({ inner, root, rootExpr });
    }
  });
  if (!supported || absNodes.length === 0) return null;

  const lo = Math.min(low, high);
  const hi = Math.max(low, high);
  const reversed = low > high;
  const breakPoints = Array.from(
    new Set(
      absNodes
        .map(a => a.root)
        .filter(r => r > lo + 1e-9 && r < hi - 1e-9)
        .map(r => Math.round(r * 1e9) / 1e9)
    )
  ).sort((a, b) => a - b);

  const boundsNum = [lo, ...breakPoints, hi];
  const boundsExpr = [
    reversed ? upper : lower,
    ...breakPoints.map(r => rationalNumberString(r)),
    reversed ? lower : upper,
  ];

  const subResults: DefiniteIntegralResult[] = [];
  const subPiecesLatex: string[] = [];
  for (let i = 0; i < boundsNum.length - 1; i++) {
    const mid = (boundsNum[i] + boundsNum[i + 1]) / 2;
    const stripped = (node.clone() as any)
      .transform((n: any) => {
        if (n.type === "FunctionNode" && n.fn?.name === "abs") {
          const innerStr = n.args[0].toString();
          const val = evalExpr(innerStr, ctx.variable, mid);
          return val >= 0 ? n.args[0] : parse(`-(${innerStr})`);
        }
        return n;
      })
      .toString();
    const res = calculateDefiniteIntegral(
      stripped,
      boundsExpr[i],
      boundsExpr[i + 1],
      ctx.variable
    );
    if (res.status !== "ok" || !res.valueExpr) return null;
    subResults.push(res);
    subPiecesLatex.push(
      `\\int_{${toLatex(boundsExpr[i])}}^{${toLatex(boundsExpr[i + 1])}} ${toLatex(simplifyExpr(stripped))}\\,${dVar(ctx)}`
    );
  }

  let totalExpr = simplifyExpr(subResults.map(r => `(${r.valueExpr})`).join("+"));
  if (reversed) totalExpr = simplifyExpr(`-(${totalExpr})`);
  const numVal = constantValue(totalExpr) ?? undefined;
  const text = node.toString();
  const splitStep =
    `\\int_{${toLatex(lower)}}^{${toLatex(upper)}} ${toLatex(text)}\\,${dVar(ctx)}=` +
    (reversed ? `-\\left(${subPiecesLatex.join("+")}\\right)` : subPiecesLatex.join("+"));
  const evalParts = subResults.map(r => toLatex(r.valueExpr!)).join("+");
  const steps = [
    splitStep,
    ...subResults.flatMap(r => r.stepsLatex),
    `=${reversed ? `-\\left(${evalParts}\\right)=` : ""}${toLatex(totalExpr)}`,
  ];

  return {
    input: text,
    normalized: text,
    lower,
    upper,
    lowerLatex: toLatex(lower),
    upperLatex: toLatex(upper),
    integrandLatex: toLatex(text),
    status: "ok",
    valueExpr: totalExpr,
    valueLatex: toLatex(totalExpr),
    numericValue: numVal,
    partsCost: subResults.reduce((s, r) => s + (r.partsCost ?? 0), 0),
    method: "piecewise splitting of absolute value",
    methodZh: "絕對值分段積分法",
    stepsLatex: steps,
    variable: ctx.variable,
    variableLatex: variableLatex(ctx.variable),
  };
}

function tryGeneralOddSymmetry(
  normalized: string,
  ctx: IntegrationContext,
  lower: string,
  upper: string,
  low: number,
  high: number
): DefiniteIntegralResult | null {
  if (Math.abs(low + high) > 1e-10 || Math.abs(low - high) < 1e-12) return null;
  const radius = Math.abs(high);
  let valid = 0;
  for (let k = 1; k <= 11; k++) {
    const x = (radius * k) / 12;
    try {
      const fp = evalExpr(normalized, ctx.variable, x);
      const fm = evalExpr(normalized, ctx.variable, -x);
      if (!Number.isFinite(fp) || !Number.isFinite(fm)) return null;
      if (Math.abs(fp + fm) > 1e-8 * (1 + Math.abs(fp))) return null;
      valid++;
    } catch {
      return null;
    }
  }
  if (valid < 11) return null;
  const numCheck = numericIntegrateFinite(normalized, ctx.variable, low, high);
  if (numCheck === null || Math.abs(numCheck) > 1e-7) return null;
  const vl = variableLatex(ctx.variable);
  return {
    input: normalized,
    normalized,
    lower,
    upper,
    lowerLatex: toLatex(lower),
    upperLatex: toLatex(upper),
    integrandLatex: toLatex(normalized),
    status: "ok",
    valueExpr: "0",
    valueLatex: "0",
    numericValue: 0,
    partsCost: 0,
    method: "odd-function symmetry",
    methodZh: "奇函數對稱性",
    stepsLatex: [
      `f(-${vl})=-f(${vl})`,
      `\\int_{${toLatex(lower)}}^{${toLatex(upper)}} ${toLatex(normalized)}\\,${dVar(ctx)}=0`,
    ],
    variable: ctx.variable,
    variableLatex: vl,
  };
}

function tryKingsProperty(
  node: AnyNode,
  normalized: string,
  ctx: IntegrationContext,
  lower: string,
  upper: string,
  low: number,
  high: number
): DefiniteIntegralResult | null {
  if (!Number.isFinite(low) || !Number.isFinite(high) || Math.abs(high - low) < 1e-12) {
    return null;
  }
  const v = ctx.variable;
  const vl = variableLatex(v);
  const lo = Math.min(low, high);
  const hi = Math.max(low, high);
  const sumExpr = simplifyExpr(`(${lower})+(${upper})`);
  const diffExpr = simplifyExpr(`(${upper})-(${lower})`);
  const sumVal = low + high;

  // Case 1: f(x) + f(a + b - x) = C (constant)
  const sums: number[] = [];
  let okSum = true;
  for (let k = 1; k <= 12; k++) {
    const x = lo + ((hi - lo) * k) / 13;
    try {
      const f1 = evalExpr(normalized, v, x);
      const f2 = evalExpr(normalized, v, sumVal - x);
      if (!Number.isFinite(f1) || !Number.isFinite(f2)) {
        okSum = false;
        break;
      }
      sums.push(f1 + f2);
    } catch {
      okSum = false;
      break;
    }
  }
  if (okSum && sums.length === 12) {
    const avg = sums.reduce((s, val) => s + val, 0) / sums.length;
    const maxDev = Math.max(...sums.map(val => Math.abs(val - avg)));
    if (maxDev < 1e-8 * (1 + Math.abs(avg))) {
      const cExact = recognizeExactConstant(avg);
      if (cExact !== null) {
        const valueExpr = simplifyExpr(`(${cExact})*(${diffExpr})/2`);
        const numVal = constantValue(valueExpr);
        const glCheck = numericIntegrateFinite(normalized, v, low, high);
        if (
          numVal !== null &&
          glCheck !== null &&
          Math.abs(numVal - glCheck) < 1e-5 * (1 + Math.abs(numVal))
        ) {
          const shiftedLatex = toLatex(`${sumExpr}-${v}`);
          return {
            input: normalized,
            normalized,
            lower,
            upper,
            lowerLatex: toLatex(lower),
            upperLatex: toLatex(upper),
            integrandLatex: toLatex(normalized),
            status: "ok",
            valueExpr,
            valueLatex: toLatex(valueExpr),
            numericValue: numVal,
            partsCost: 0,
            method: "King's property (symmetry substitution)",
            methodZh: "對稱性質（King's Property）",
            stepsLatex: [
              `I=\\int_{${toLatex(lower)}}^{${toLatex(upper)}} ${toLatex(normalized)}\\,${dVar(ctx)}`,
              `I=\\int_{${toLatex(lower)}}^{${toLatex(upper)}} f\\left(${shiftedLatex}\\right)\\,${dVar(ctx)}`,
              `f(${vl})+f\\left(${shiftedLatex}\\right)=${toLatex(cExact)}`,
              `2I=\\int_{${toLatex(lower)}}^{${toLatex(upper)}} ${toLatex(cExact)}\\,${dVar(ctx)}=${toLatex(simplifyExpr(`(${cExact})*(${diffExpr})`))}`,
              `I=${toLatex(valueExpr)}`,
            ],
            variable: v,
            variableLatex: vl,
          };
        }
      }
    }
  }

  // Case 2: f(x) = x * h(x) where h(a + b - x) = h(x)
  // Check top-level multiplication or quotient numerator containing factor x
  let hExpr: string | null = null;
  const uNode = unwrapNode(node) as any;
  if (uNode.type === "OperatorNode" && uNode.op === "*") {
    const facs = flattenOperator(uNode, "*").map(unwrapNode);
    const idx = facs.findIndex(f => f.toString() === v);
    if (idx >= 0) {
      hExpr = combineFactors(facs.filter((_, i) => i !== idx));
    }
  } else if (uNode.type === "OperatorNode" && uNode.op === "/") {
    const numFacs = flattenOperator(unwrapNode(uNode.args[0]), "*").map(unwrapNode);
    const idx = numFacs.findIndex(f => f.toString() === v);
    if (idx >= 0) {
      const remNum = combineFactors(numFacs.filter((_, i) => i !== idx));
      hExpr = `(${remNum})/(${uNode.args[1].toString()})`;
    }
  }

  if (hExpr && Math.abs(sumVal) > 1e-12) {
    let hSym = true;
    for (let k = 1; k <= 12; k++) {
      const x = lo + ((hi - lo) * k) / 13;
      try {
        const h1 = evalExpr(hExpr, v, x);
        const h2 = evalExpr(hExpr, v, sumVal - x);
        if (!Number.isFinite(h1) || !Number.isFinite(h2) || Math.abs(h1 - h2) > 1e-8 * (1 + Math.abs(h1))) {
          hSym = false;
          break;
        }
      } catch {
        hSym = false;
        break;
      }
    }
    if (hSym) {
      const hDef = calculateDefiniteIntegral(hExpr, lower, upper, v);
      if (hDef.status === "ok" && hDef.valueExpr) {
        const valueExpr = simplifyExpr(`(${sumExpr})*(${hDef.valueExpr})/2`);
        const numVal = constantValue(valueExpr);
        const glCheck = numericIntegrateFinite(normalized, v, low, high);
        if (
          numVal !== null &&
          glCheck !== null &&
          Math.abs(numVal - glCheck) < 1e-5 * (1 + Math.abs(numVal))
        ) {
          const shiftedLatex = toLatex(`${sumExpr}-${v}`);
          const hLatex = toLatex(simplifyExpr(hExpr));
          return {
            input: normalized,
            normalized,
            lower,
            upper,
            lowerLatex: toLatex(lower),
            upperLatex: toLatex(upper),
            integrandLatex: toLatex(normalized),
            status: "ok",
            valueExpr,
            valueLatex: toLatex(valueExpr),
            numericValue: numVal,
            partsCost: hDef.partsCost ?? 0,
            method: "King's property (linear factor elimination)",
            methodZh: "對稱性質（消去一次因子 x）",
            stepsLatex: [
              `I=\\int_{${toLatex(lower)}}^{${toLatex(upper)}} ${toLatex(normalized)}\\,${dVar(ctx)}`,
              `h(${vl})=${hLatex},\\quad h\\left(${shiftedLatex}\\right)=h(${vl})`,
              `2I=${toLatex(sumExpr)}\\int_{${toLatex(lower)}}^{${toLatex(upper)}} ${hLatex}\\,${dVar(ctx)}`,
              ...hDef.stepsLatex,
              `I=\\frac{${toLatex(sumExpr)}}{2}\\cdot\\left(${hDef.valueLatex}\\right)=${toLatex(valueExpr)}`,
            ],
            variable: v,
            variableLatex: vl,
          };
        }
      }
    }
  }
  return null;
}

export function calculateDefiniteIntegral(
  input: string,
  lowerInput: string,
  upperInput: string,
  preferredVariable?: string
): DefiniteIntegralResult {
  const normalized = preprocess(input);
  const lower = preprocess(lowerInput);
  const upper = preprocess(upperInput);
  const invalidBase = {
    input,
    normalized,
    lower,
    upper,
    lowerLatex: lower ? toLatex(lower) : "",
    upperLatex: upper ? toLatex(upper) : "",
    integrandLatex: normalized ? toLatex(normalized) : "",
    stepsLatex: [] as string[],
  };

  if (!normalized || !lower || !upper) {
    return {
      ...invalidBase,
      status: "invalid",
      method: "invalid input",
      methodZh: "輸入無效",
      hintEn: "Please enter an integrand, a lower limit, and an upper limit.",
      hintZh: "請輸入被積函數、下限及上限。",
    };
  }

  try {
    const node = parse(normalized);
    const detected = detectVariable(
      node,
      preferredVariable ? preprocess(preferredVariable) : undefined
    );
    if (detected === "__multiple__" || !detected) {
      return {
        ...invalidBase,
        status: "unsupported",
        method: "ambiguous variable",
        methodZh: "積分變數不明確",
        hintEn:
          "The integrand contains more than one variable. Please use a single integration variable, such as x, t, y, α, β, θ, or φ.",
        hintZh:
          "被積函數含有多於一個變數。請使用單一積分變數，例如 x、t、y、α、β、θ 或 φ。",
      };
    }

    const ctx: IntegrationContext = { variable: detected, depth: 0 };
    if (hasVariable(lower, ctx) || hasVariable(upper, ctx)) {
      return {
        ...invalidBase,
        status: "unsupported",
        method: "variable limits are not supported",
        methodZh: "暫不支援含積分變數的上下限",
        variable: detected,
        variableLatex: variableLatex(detected),
        hintEn:
          "For this student version, the limits should be constants, for example 0, 1, 2, pi/2, or e.",
        hintZh: "學生版定積分上下限請使用常數，例如 0、1、2、pi/2 或 e。",
      };
    }

    const isLowInf = lower === "-Infinity" || lower === "Infinity";
    const isHighInf = upper === "Infinity" || upper === "-Infinity";
    const low = isLowInf
      ? lower === "Infinity"
        ? Infinity
        : -Infinity
      : constantValue(lower);
    const high = isHighInf
      ? upper === "Infinity"
        ? Infinity
        : -Infinity
      : constantValue(upper);
    if (
      low === null ||
      high === null ||
      (isLowInf && isHighInf && low === high) ||
      low === Infinity ||
      high === -Infinity
    )
      return {
        ...invalidBase,
        status: "invalid",
        method: "invalid limits",
        methodZh: "上下限無效",
        hintEn: "Use real constant limits, such as 0, pi/2, sqrt(3), or Infinity.",
        hintZh: "上下限請使用實數常數，例如 0、pi/2、sqrt(3) 或 ∞。",
      };

    const vLatex = variableLatex(detected);

    // ── CONVERGENT IMPROPER INTEGRALS WITH INFINITE LIMITS ──
    if (isLowInf || isHighInf) {
      // Quick interior sanity check on a representative finite slice
      const testLo = Number.isFinite(low) ? low + 1e-4 : -10;
      const testHi = Number.isFinite(high) ? high - 1e-4 : 10;
      const interiorIssue = intervalIssue(node, ctx, testLo, testHi);
      if (interiorIssue) {
        return {
          ...invalidBase,
          status: "unsupported",
          method: "divergent or invalid improper integral",
          methodZh: "瑕積分發散或區間含奇點",
          hintEn:
            "This improper integral diverges or has a singularity on the integration range.",
          hintZh: "此瑕積分發散或在積分區間內存在未定義奇點。",
        };
      }
      const indefinite = calculateIntegral(input, detected);
      if (indefinite.status === "ok" && indefinite.antiderivative) {
        const F = indefinite.antiderivative;
        const upperEval = isHighInf
          ? evalEndpointOrLimit(F, detected, upper, Infinity, "inf")
          : evalEndpointOrLimit(F, detected, upper, high, "left");
        const lowerEval = isLowInf
          ? evalEndpointOrLimit(F, detected, lower, -Infinity, "neginf")
          : evalEndpointOrLimit(F, detected, lower, low, "right");
        const numCheck = numericIntegrateInfinite(normalized, detected, low, high);
        if (upperEval && lowerEval && numCheck !== null) {
          const valueExpr = simplifyExpr(`(${upperEval.expr})-(${lowerEval.expr})`);
          const exactNum = constantValue(valueExpr) ?? upperEval.num - lowerEval.num;
          if (Math.abs(exactNum - numCheck) < 1e-3 * (1 + Math.abs(exactNum))) {
            const antiderivativeLatex = toLatex(F);
            const valueLatex = toLatex(valueExpr);
            const stepsLatex = [
              `F(${vLatex})=${antiderivativeLatex}`,
              `\\int_{${toLatex(lower)}}^{${toLatex(upper)}} ${toLatex(normalized)}\\,d${vLatex}=\\lim_{t\\to ${isHighInf ? "\\infty" : "-\\infty"}}\\left[F\\left(${isHighInf ? "t" : toLatex(upper)}\\right)-F\\left(${isLowInf ? "t" : toLatex(lower)}\\right)\\right]`,
              `=${toLatex(upperEval.expr)}-\\left(${toLatex(lowerEval.expr)}\\right)`,
              `=${valueLatex}`,
            ];
            return {
              input,
              normalized,
              lower,
              upper,
              lowerLatex: toLatex(lower),
              upperLatex: toLatex(upper),
              status: "ok",
              integrandLatex: toLatex(normalized),
              antiderivativeLatex,
              valueExpr,
              valueLatex,
              numericValue: exactNum,
              partsCost: indefinite.partsCost ?? 0,
              method: `convergent improper integral (${indefinite.method})`,
              methodZh: `收斂瑕積分（${indefinite.methodZh}）`,
              stepsLatex,
              variable: detected,
              variableLatex: vLatex,
              indefinite,
            };
          }
        }
      }
      return {
        ...invalidBase,
        status: "unsupported",
        method: "divergent or unsupported improper integral",
        methodZh: "瑕積分發散或暫未支援",
        hintEn:
          "This improper integral does not converge to an elementary value supported by the engine.",
        hintZh: "此瑕積分可能發散，或暫未支援其解析極限求解。",
      };
    }

    const issue = intervalIssue(node, ctx, low, high);
    if (issue) {
      // Check if singularity is STRICTLY at an endpoint and the improper integral converges!
      const lo = Math.min(low, high);
      const hi = Math.max(low, high);
      const len = hi - lo;
      const eps = Math.min(1e-5, len * 1e-4);
      const interiorClean =
        len > 1e-9 && intervalIssue(node, ctx, lo + eps, hi - eps) === null;
      if (interiorClean) {
        // Verify numerical convergence as cutoff shrinks from 1e-5*len to 1e-8*len
        const cut1 = numericIntegrateFinite(normalized, detected, lo + len * 1e-5, hi - len * 1e-5);
        const cut2 = numericIntegrateFinite(normalized, detected, lo + len * 1e-8, hi - len * 1e-8);
        const fullNum = numericIntegrateFinite(normalized, detected, low, high);
        const sign = low <= high ? 1 : -1;
        if (
          cut1 !== null &&
          cut2 !== null &&
          fullNum !== null &&
          Math.abs(cut2 - cut1) < 0.05 * (1 + Math.abs(cut2)) &&
          Math.abs(sign * cut2 - fullNum) < 0.01 * (1 + Math.abs(fullNum))
        ) {
          const indefinite = calculateIntegral(input, detected);
          if (indefinite.status === "ok" && indefinite.antiderivative) {
            const F = indefinite.antiderivative;
            const upperEval = evalEndpointOrLimit(
              F,
              detected,
              upper,
              high,
              low <= high ? "left" : "right"
            );
            const lowerEval = evalEndpointOrLimit(
              F,
              detected,
              lower,
              low,
              low <= high ? "right" : "left"
            );
            if (upperEval && lowerEval) {
              const valueExpr = simplifyExpr(`(${upperEval.expr})-(${lowerEval.expr})`);
              const exactNum = constantValue(valueExpr) ?? upperEval.num - lowerEval.num;
              if (Math.abs(exactNum - fullNum) < 1e-3 * (1 + Math.abs(exactNum))) {
                const antiderivativeLatex = toLatex(F);
                const valueLatex = toLatex(valueExpr);
                return {
                  input,
                  normalized,
                  lower,
                  upper,
                  lowerLatex: toLatex(lower),
                  upperLatex: toLatex(upper),
                  status: "ok",
                  integrandLatex: toLatex(normalized),
                  antiderivativeLatex,
                  valueExpr,
                  valueLatex,
                  numericValue: exactNum,
                  partsCost: indefinite.partsCost ?? 0,
                  method: `convergent improper integral (${indefinite.method})`,
                  methodZh: `端點收斂瑕積分（${indefinite.methodZh}）`,
                  stepsLatex: [
                    `F(${vLatex})=${antiderivativeLatex}`,
                    `\\int_{${toLatex(lower)}}^{${toLatex(upper)}} ${toLatex(normalized)}\\,d${vLatex}=\\lim\\left[F\\left(${toLatex(upper)}\\right)-F\\left(${toLatex(lower)}\\right)\\right]`,
                    `=${toLatex(upperEval.expr)}-\\left(${toLatex(lowerEval.expr)}\\right)`,
                    `=${valueLatex}`,
                  ],
                  variable: detected,
                  variableLatex: vLatex,
                  indefinite,
                };
              }
            }
          }
        }
      }

      return {
        ...invalidBase,
        status: "unsupported",
        method: "check interval and real domain",
        methodZh: "請檢查區間及實數定義域",
        hintEn:
          issue === "singularity"
            ? "The interval contains a divergent singularity or interior pole where the integrand is undefined."
            : issue === "unverified-domain"
              ? "The calculator cannot yet certify that this composed denominator or nonlinear trigonometric argument avoids every pole on the interval. Please check the domain; this is not an automatic claim that the question is outside the syllabus."
              : "The integrand is not real and defined throughout this interval. Check logarithm and square-root domains.",
        hintZh:
          issue === "singularity"
            ? "此區間含有發散奇點或內部極點，被積函數在該點未定義且積分不收斂。"
            : issue === "unverified-domain"
              ? "計算器暫未能確認此複合分母或非一次三角內函數在區間內避開所有極點。請先檢查定義域；這不代表題目一定超綱。"
              : "被積函數在此區間並非處處為已定義的實數；請檢查對數與根號的定義域。",
      };
    }

    const absoluteSymmetry = tryAbsoluteSymmetry(node, ctx, lower, upper);
    if (absoluteSymmetry) {
      const nv = absoluteSymmetry.valueExpr
        ? constantValue(absoluteSymmetry.valueExpr) ?? undefined
        : undefined;
      return { ...absoluteSymmetry, input, numericValue: nv };
    }

    const piecewiseAbs = tryPiecewiseAbsDefinite(node, ctx, lower, upper, low, high);
    if (piecewiseAbs) return { ...piecewiseAbs, input };

    const indefinite = calculateIntegral(input, detected);

    // If indefinite fails OR requires >= 2 IBPs on a symmetric interval, check odd symmetry / King's property!
    if (
      indefinite.status !== "ok" ||
      !indefinite.antiderivative ||
      (indefinite.partsCost ?? 0) >= 2
    ) {
      const oddSym = tryGeneralOddSymmetry(normalized, ctx, lower, upper, low, high);
      if (oddSym) return { ...oddSym, input };
    }

    if (indefinite.status !== "ok" || !indefinite.antiderivative) {
      const kings = tryKingsProperty(node, normalized, ctx, lower, upper, low, high);
      if (kings) return { ...kings, input };
      return {
        ...invalidBase,
        status: indefinite.status,
        method: indefinite.method,
        methodZh: indefinite.methodZh,
        stepsLatex: indefinite.stepsLatex,
        hintEn:
          indefinite.hintEn ??
          "The corresponding indefinite integral is not supported yet, so the definite integral cannot be evaluated automatically.",
        hintZh:
          indefinite.hintZh ??
          "系統暫未支援相應的不定積分，因此未能自動計算此定積分。",
        variable: detected,
        variableLatex: vLatex,
        indefinite,
      };
    }

    const F = indefinite.antiderivative;
    const upperSub = simplifyExpr(substituteVariable(F, detected, `(${upper})`));
    const lowerSub = simplifyExpr(substituteVariable(F, detected, `(${lower})`));
    const valueExpr = simplifyExpr(`(${upperSub})-(${lowerSub})`);
    const valueLatex = toLatex(valueExpr);
    const antiderivativeLatex = toLatex(F);
    const numericValue =
      constantValue(valueExpr) ??
      numericIntegrateFinite(normalized, detected, low, high) ??
      undefined;
    const stepsLatex = [
      `F(${vLatex})=${antiderivativeLatex}`,
      `\\int_{${toLatex(lower)}}^{${toLatex(upper)}} ${toLatex(normalized)}\\,d${vLatex}=F\\left(${toLatex(upper)}\\right)-F\\left(${toLatex(lower)}\\right)`,
      `=${toLatex(upperSub)}-\\left(${toLatex(lowerSub)}\\right)`,
      `=${valueLatex}`,
    ];

    return {
      input,
      normalized,
      lower,
      upper,
      lowerLatex: toLatex(lower),
      upperLatex: toLatex(upper),
      status: "ok",
      integrandLatex: toLatex(normalized),
      antiderivativeLatex,
      valueExpr,
      valueLatex,
      numericValue,
      partsCost: indefinite.partsCost ?? 0,
      method: `definite integral using ${indefinite.method}`,
      methodZh: `利用「${indefinite.methodZh}」先求原函數，再代入上下限`,
      stepsLatex,
      variable: detected,
      variableLatex: vLatex,
      indefinite,
    };
  } catch {
    return {
      ...invalidBase,
      status: "invalid",
      method: "invalid input",
      methodZh: "輸入無效",
      hintEn:
        "The definite integral could not be parsed. Use * for multiplication, ^ for powers, and constant limits such as 0, 1, 2 or pi/2.",
      hintZh:
        "系統未能讀取此定積分。請使用 * 表示乘法、^ 表示冪次，並使用常數上下限如 0、1、2 或 pi/2。",
    };
  }
}

export const definiteIntegralExamples = [
  { expression: "x^2", lower: "0", upper: "2" },
  { expression: "sin(x)", lower: "0", upper: "pi" },
  { expression: "cos(2*x)", lower: "0", upper: "pi/4" },
  { expression: "sec(x)^2", lower: "0", upper: "pi/4" },
  { expression: "2^x", lower: "0", upper: "3" },
  { expression: "log(x,2)", lower: "1", upper: "2" },
  { expression: "θ*sin(θ)", lower: "0", upper: "pi" },
];

export const integralExamples = [
  "x^2 + 3*x - 1",
  "sin(2*x+1)",
  "t^2 + 3*t",
  "sin(θ)",
  "x*sin(x)",
  "x*exp(x)",
  "x^2*ln(x)",
  "x^2*log(x)",
  "log(x,2)",
  "2^x",
  "10^t",
  "exp(x)*sin(x)",
  "exp(x)*cos(x)",
  "sin(ln(x))",
  "cos(sqrt(x))",
  "(x^3+1)/(x+1)",
  "log(y)",
  "1/(4+x^2)",
  "1/sqrt(9-x^2)",
  "sqrt(9-x^2)",
  "sqrt(4+x^2)",
  "(3*x+2)^5",
  "2*x/(x^2+1)",
  "sec(x)^2",
];

export function latexOfExpression(input: string): string {
  try {
    return toLatex(preprocess(input));
  } catch {
    return input;
  }
}

export function checkAntiderivative(
  integrand: string,
  proposedAnswer: string
): {
  correct: boolean;
  messageEn: string;
  messageZh: string;
  derivativeLatex?: string;
  variable?: string;
  variableLatex?: string;
} {
  try {
    const cleanAnswer = preprocess(proposedAnswer).replace(/\+?C$/i, "");
    const cleanIntegrand = preprocess(integrand);
    const integrandNode = parse(cleanIntegrand);
    const detected = detectVariable(integrandNode);
    if (!detected || detected === "__multiple__") {
      return {
        correct: false,
        messageEn:
          "The practice question contains more than one possible variable, so the answer cannot be checked automatically.",
        messageZh: "此練習題含有多於一個可能變數，系統未能自動檢查答案。",
      };
    }
    const ctx: IntegrationContext = { variable: detected, depth: 0 };
    const d = simplify(derivative(cleanAnswer, detected)).toString();
    const difference = `(${d})-(${cleanIntegrand})`;
    const correct = isZeroExpr(difference, ctx);
    return {
      correct,
      derivativeLatex: toLatex(d),
      variable: detected,
      variableLatex: variableLatex(detected),
      messageEn: correct
        ? "Correct. The derivative of your answer matches the integrand."
        : "Not quite. Differentiate your answer and compare it with the integrand.",
      messageZh: correct
        ? "正確。你的答案微分後與被積函數相同。"
        : "未完全正確。請把你的答案微分後與被積函數比較。",
    };
  } catch {
    return {
      correct: false,
      messageEn:
        "The answer could not be parsed. Use one variable such as x, t, y, α or θ; use *, ^ and function brackets; omit or write +C at the end only.",
      messageZh:
        "系統未能讀取你的答案。請使用單一變數如 x、t、y、α 或 θ，並使用 *、^ 及函數括號；+C 可省略或只放在最後。",
    };
  }
}

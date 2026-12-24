import type { Calculator } from "./calculator";
import { evaluate } from "./evaluator";
import { formatReal, formattedNumberText } from "./numeric";
import { parseExpression } from "./parser";
import type { EvalContext, Expr, Scalar } from "./types";

export interface Step {
  title: string;
  detail: string;
  latex: string;
  resultLatex: string;
  note?: string;
  kind: "substitute" | "operation" | "function" | "result";
}

function scalarLatex(value: Scalar): string {
  if (value.kind === "real") {
    const f = formatReal(value.value);
    if (f.scientific && f.exponent !== undefined) {
      return `${f.main.replace("−", "-")}\\times 10^{${f.exponent.replace("−", "-")}}`;
    }
    return f.main.replace("−", "-");
  }
  const re = formatReal(value.re).main.replace("−", "-");
  const im = formatReal(value.im.abs()).main.replace("−", "-");
  if (value.im.isZero()) return re;
  const imPart = im === "1" ? "i" : `${im}i`;
  if (value.re.isZero()) return value.im.isNegative() ? `-${imPart}` : imPart;
  return `${re}${value.im.isNegative() ? " - " : " + "}${imPart}`;
}

function scalarText(value: Scalar): string {
  if (value.kind === "real") return formattedNumberText(formatReal(value.value));
  const re = formattedNumberText(formatReal(value.re));
  const im = formattedNumberText(formatReal(value.im.abs()));
  if (value.im.isZero()) return re;
  const imPart = im === "1" ? "i" : `${im}i`;
  if (value.re.isZero()) return `${value.im.isNegative() ? "−" : ""}${imPart}`;
  return `${re}${value.im.isNegative() ? "−" : "+"}${imPart}`;
}

function needsParens(node: Expr): boolean {
  return node.type === "binary" && (node.operator === "+" || node.operator === "-");
}

function wrapParens(node: Expr, inner: string): string {
  return needsParens(node) ? `\\left(${inner}\\right)` : inner;
}

export function exprToLatex(node: Expr): string {
  switch (node.type) {
    case "number": {
      if (node.text.includes("×10^")) {
        const [m, e] = node.text.split("×10^");
        return `${m}\\times 10^{${e}}`;
      }
      return node.text;
    }
    case "variable":
      return node.name === "Ans" ? "\\mathrm{Ans}" : node.name;
    case "constant":
      if (node.name === "pi") return "\\pi";
      if (node.name === "e") return "e";
      if (node.name === "i") return "i";
      return node.name;
    case "unary": {
      const inner = exprToLatex(node.operand);
      return `${node.operator}${needsParens(node.operand) ? `\\left(${inner}\\right)` : inner}`;
    }
    case "binary": {
      const l = exprToLatex(node.left);
      const r = exprToLatex(node.right);
      switch (node.operator) {
        case "+":
          return `${l} + ${r}`;
        case "-":
          return `${l} - ${r}`;
        case "×":
        case "implicit":
          return `${wrapParens(node.left, l)} \\times ${wrapParens(node.right, r)}`;
        case "÷":
          return `${wrapParens(node.left, l)} \\div ${wrapParens(node.right, r)}`;
        case "^": {
          const base =
            node.left.type === "binary" || node.left.type === "unary" || node.left.type === "fraction"
              ? `\\left(${l}\\right)`
              : l;
          return `{${base}}^{${r}}`;
        }
        case "≤":
          return `${l} \\le ${r}`;
        case "≥":
          return `${l} \\ge ${r}`;
        case "≠":
          return `${l} \\ne ${r}`;
        default:
          return `${l} ${node.operator} ${r}`;
      }
    }
    case "postfix": {
      const base =
        node.operand.type === "binary" || node.operand.type === "unary" || node.operand.type === "fraction"
          ? `\\left(${exprToLatex(node.operand)}\\right)`
          : exprToLatex(node.operand);
      switch (node.operator) {
        case "square":
          return `{${base}}^{2}`;
        case "cube":
          return `{${base}}^{3}`;
        case "inv":
          return `{${base}}^{-1}`;
        case "fact":
          return `${base}!`;
        case "percent":
          return `${base}\\%`;
        case "toDeg":
          return `${base}^{\\circ}`;
        case "rad":
          return `${base}\\,\\mathrm{rad}`;
        case "gra":
          return `${base}\\,\\mathrm{grad}`;
        default:
          return base;
      }
    }
    case "fraction": {
      const num = exprToLatex(node.numerator);
      const den = exprToLatex(node.denominator);
      if (node.whole) {
        return `${exprToLatex(node.whole)}\\frac{${num}}{${den}}`;
      }
      return `\\frac{${num}}{${den}}`;
    }
    case "dms": {
      const d = exprToLatex(node.degrees);
      const m = node.minutes ? `${exprToLatex(node.minutes)}'` : "";
      const s = node.seconds ? `${exprToLatex(node.seconds)}''` : "";
      return `${d}^{\\circ}${m}${s}`;
    }
    case "function": {
      const a = node.args.map(exprToLatex);
      switch (node.name) {
        case "sqrt":
          return `\\sqrt{${a[0] ?? ""}}`;
        case "cbrt":
          return `\\sqrt[3]{${a[0] ?? ""}}`;
        case "root":
          return `\\sqrt[${a[0] ?? ""}]{${a[1] ?? ""}}`;
        case "sin":
        case "cos":
        case "tan":
        case "sinh":
        case "cosh":
        case "tanh":
        case "ln":
          return `\\${node.name}\\!\\left(${a[0] ?? ""}\\right)`;
        case "log":
          return a.length === 2
            ? `\\log_{${a[0]}}\\left(${a[1]}\\right)`
            : `\\log\\!\\left(${a[0] ?? ""}\\right)`;
        case "asin":
          return `\\sin^{-1}\\!\\left(${a[0] ?? ""}\\right)`;
        case "acos":
          return `\\cos^{-1}\\!\\left(${a[0] ?? ""}\\right)`;
        case "atan":
          return `\\tan^{-1}\\!\\left(${a[0] ?? ""}\\right)`;
        case "asinh":
          return `\\sinh^{-1}\\!\\left(${a[0] ?? ""}\\right)`;
        case "acosh":
          return `\\cosh^{-1}\\!\\left(${a[0] ?? ""}\\right)`;
        case "atanh":
          return `\\tanh^{-1}\\!\\left(${a[0] ?? ""}\\right)`;
        case "abs":
          return `\\left|${a[0] ?? ""}\\right|`;
        case "nCr":
          return `{}_{${a[0] ?? ""}}\\mathrm{C}_{${a[1] ?? ""}}`;
        case "nPr":
          return `{}_{${a[0] ?? ""}}\\mathrm{P}_{${a[1] ?? ""}}`;
        case "sci":
          return `${a[0] ?? ""}\\times 10^{${a[1] ?? ""}}`;
        case "polarLiteral":
          return `${a[0] ?? ""}\\angle ${a[1] ?? ""}`;
        case "integral":
          return `\\int_{${a[1] ?? "a"}}^{${a[2] ?? "b"}} \\left(${a[0] ?? "f(x)"}\\right)\\,dx`;
        case "derivative":
          return `\\left.\\frac{d}{dx}\\left(${a[0] ?? "f(x)"}\\right)\\right|_{x=${a[1] ?? "a"}}`;
        case "conjg":
          return `\\overline{${a[0] ?? ""}}`;
        case "arg":
          return `\\arg\\left(${a[0] ?? ""}\\right)`;
        case "rep":
          return `\\mathrm{Re}\\left(${a[0] ?? ""}\\right)`;
        case "imp":
          return `\\mathrm{Im}\\left(${a[0] ?? ""}\\right)`;
        case "pol":
          return `\\mathrm{Pol}\\left(${a.join(", ")}\\right)`;
        case "rec":
          return `\\mathrm{Rec}\\left(${a.join(", ")}\\right)`;
        default:
          return `\\mathrm{${node.name.replace(/^stat\./, "")}}\\left(${a.join(", ")}\\right)`;
      }
    }
  }
}

function binaryOpLatex(op: string): string {
  switch (op) {
    case "×":
    case "implicit":
      return "\\times";
    case "÷":
      return "\\div";
    case "≤":
      return "\\le";
    case "≥":
      return "\\ge";
    case "≠":
      return "\\ne";
    default:
      return op;
  }
}

function collectVariables(node: Expr, names: Set<string>): void {
  switch (node.type) {
    case "variable":
      names.add(node.name);
      return;
    case "unary":
      collectVariables(node.operand, names);
      return;
    case "binary":
      collectVariables(node.left, names);
      collectVariables(node.right, names);
      return;
    case "function":
      node.args.forEach((a) => collectVariables(a, names));
      return;
    case "postfix":
      collectVariables(node.operand, names);
      return;
    case "fraction":
      if (node.whole) collectVariables(node.whole, names);
      collectVariables(node.numerator, names);
      collectVariables(node.denominator, names);
      return;
    case "dms":
      collectVariables(node.degrees, names);
      if (node.minutes) collectVariables(node.minutes, names);
      if (node.seconds) collectVariables(node.seconds, names);
      return;
    default:
      return;
  }
}

function buildContext(calc: Calculator): EvalContext {
  return {
    variables: { ...calc.state.variables },
    ans: calc.state.ans,
    angle: calc.state.display.angle,
    mode: calc.state.mode,
    base: calc.state.display.base,
    random: Math.random,
    stats: calc.computeStats() ?? undefined,
  };
}

function walk(node: Expr, steps: Step[], ctx: EvalContext): void {
  switch (node.type) {
    case "number":
    case "variable":
    case "constant":
      return;
    case "unary": {
      walk(node.operand, steps, ctx);
      const val = evaluate(node, ctx);
      const ltx = exprToLatex(node);
      const res = scalarLatex(val);
      steps.push({
        title: ltx,
        detail: `= ${scalarText(val)}`,
        latex: ltx,
        resultLatex: res,
        kind: "operation",
      });
      return;
    }
    case "binary": {
      walk(node.left, steps, ctx);
      walk(node.right, steps, ctx);
      const leftVal = evaluate(node.left, ctx);
      const rightVal = evaluate(node.right, ctx);
      const resultVal = evaluate(node, ctx);
      const leftL = scalarLatex(leftVal);
      const rightL = scalarLatex(rightVal);
      const ltx =
        node.operator === "^"
          ? `{${leftL.includes(" ") || leftL.startsWith("-") ? `\\left(${leftL}\\right)` : leftL}}^{${rightL}}`
          : `${leftL} ${binaryOpLatex(node.operator)} ${rightL}`;
      steps.push({
        title: `${scalarText(leftVal)} ${node.operator === "implicit" ? "×" : node.operator} ${scalarText(rightVal)}`,
        detail: `= ${scalarText(resultVal)}`,
        latex: ltx,
        resultLatex: scalarLatex(resultVal),
        kind: "operation",
      });
      return;
    }
    case "function": {
      if (node.name === "ran") return;
      if (node.name !== "integral" && node.name !== "derivative") {
        node.args.forEach((a) => walk(a, steps, ctx));
      }
      const val = evaluate(node, ctx);
      const ltx = exprToLatex(node);
      steps.push({
        title: ltx,
        detail: `= ${scalarText(val)}`,
        latex: ltx,
        resultLatex: scalarLatex(val),
        note: node.name.match(/sin|cos|tan/) ? ctx.angle : undefined,
        kind: "function",
      });
      return;
    }
    case "postfix": {
      walk(node.operand, steps, ctx);
      const val = evaluate(node, ctx);
      const ltx = exprToLatex(node);
      steps.push({
        title: ltx,
        detail: `= ${scalarText(val)}`,
        latex: ltx,
        resultLatex: scalarLatex(val),
        kind: "operation",
      });
      return;
    }
    case "fraction": {
      if (node.whole) walk(node.whole, steps, ctx);
      walk(node.numerator, steps, ctx);
      walk(node.denominator, steps, ctx);
      const val = evaluate(node, ctx);
      const ltx = exprToLatex(node);
      steps.push({
        title: ltx,
        detail: `= ${scalarText(val)}`,
        latex: ltx,
        resultLatex: scalarLatex(val),
        kind: "operation",
      });
      return;
    }
    case "dms": {
      walk(node.degrees, steps, ctx);
      const val = evaluate(node, ctx);
      const ltx = exprToLatex(node);
      steps.push({
        title: ltx,
        detail: `= ${scalarText(val)}`,
        latex: ltx,
        resultLatex: scalarLatex(val),
        note: "十進度",
        kind: "operation",
      });
      return;
    }
  }
}

export function explainTokens(calc: Calculator): Step[] {
  if (calc.state.tokens.length === 0 || calc.state.mode === "BASE") return [];
  let ast: Expr;
  try {
    ast = parseExpression(calc.state.tokens, {
      implicitMultiplication: calc.state.model === "fx-3650PII" ? "high" : "same",
    });
  } catch {
    return [];
  }
  try {
    const ctx = buildContext(calc);
    const steps: Step[] = [];
    const names = new Set<string>();
    collectVariables(ast, names);
    names.forEach((name) => {
      const value = name === "Ans" ? calc.state.ans : calc.state.variables[name];
      if (value) {
        const varLatex = name === "Ans" ? "\\mathrm{Ans}" : name;
        const valLatex = scalarLatex(value);
        steps.push({
          title: `${name} = ${scalarText(value)}`,
          detail: "代入變數",
          latex: `${varLatex} = ${valLatex}`,
          resultLatex: valLatex,
          note: "變數代入",
          kind: "substitute",
        });
      }
    });
    walk(ast, steps, ctx);
    const evaluated = evaluate(ast, ctx);
    steps.push({
      title: "最終結果",
      detail: scalarText(evaluated),
      latex: exprToLatex(ast),
      resultLatex: scalarLatex(evaluated),
      kind: "result",
    });
    return steps.slice(-10);
  } catch {
    return [];
  }
}

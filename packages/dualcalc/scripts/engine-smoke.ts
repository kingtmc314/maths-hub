import { D, formatReal } from "../client/src/engine/numeric";
import { evaluate } from "../client/src/engine/evaluator";
import { parseExpression } from "../client/src/engine/parser";
import { tokenize } from "../client/src/engine/tokenizer";
import { real, type EvalContext } from "../client/src/engine/types";
import { parseProgramTokens } from "../client/src/engine/program/parser";
import { runProgram } from "../client/src/engine/program/runner";
import { estimateTokenBytes } from "../client/src/engine/program/bytecode";

const ctx = (): EvalContext => ({
  variables: { A: real(3), B: real(0), C: real(0), D: real(0), E: real(0), F: real(0), X: real(0), Y: real(0), M: real(0) },
  ans: real(0),
  angle: "DEG",
  mode: "COMP",
  base: "DEC",
  random: () => 0.5,
});

function calc(text: string, c = ctx(), implicitMultiplication: "high" | "same" = "same"): string {
  const value = evaluate(parseExpression(tokenize(text), { implicitMultiplication }), c);
  if (value.kind === "real") return formatReal(value.value).main;
  return `${formatReal(value.re).main}${value.im.isNegative() ? "−" : "+"}${formatReal(value.im.abs()).main}i`;
}

const cases: Array<[string, string, string?]> = [
  ["2+3×4", "14"],
  ["2÷2(2+2)", "4"],
  ["12÷2A", "18"],
  ["2A nCr 2", "6"],
  ["2÷2(2+2)", "0.25", "high"],
  ["12÷2A", "2", "high"],
  ["2A nCr 2", "15", "high"],
  ["2×2(2+2)", "16"],
  ["sin(30)", "0.5"],
  ["cos(60)", "0.5"],
  ["tan(45)", "1"],
  ["log(100)", "2"],
  ["log(2,8)", "3"],
  ["log(8,2)", "0.3333333333"],
  ["ln(e)", "1"],
  ["√(9)", "3"],
  ["∛(27)", "3"],
  ["3x√8", "2"],
  ["5!", "120"],
  ["5nPr2", "20"],
  ["5nCr2", "10"],
  ["1┘2+1┘3", "0.8333333333"],
  ["100×30%", "30"],
  ["Pol(1,1)", "1.414213562"],
  ["2^10", "1024"],
  ["(-2)^2", "4"],
  ["-2^2", "-4"],
  ["1÷3", "0.3333333333"],
  ["2÷3", "0.6666666667"],
  ["0.1+0.2", "0.3"],
];

let failed = 0;
for (const [input, expected, mode] of cases) {
  let actual = "";
  try {
    actual = calc(input, ctx(), mode === "high" ? "high" : "same");
  } catch (e) {
    actual = `ERROR:${(e as Error).message}`;
  }
  if (actual !== expected) {
    failed++;
    console.log(`FAIL ${input}: got ${actual}, want ${expected}`);
  } else {
    console.log(`ok   ${input} = ${actual}`);
  }
}

// Complex mode
const cctx = { ...ctx(), mode: "CMPLX" as const };
try { calc("√(-1)", cctx); failed++; console.log("FAIL restricted CMPLX square root accepted"); } catch (e) { if ((e as Error).message !== "Math ERROR") failed++; else console.log("ok restricted CMPLX square root"); }
console.log("(1+2i)+(3+4i) =", calc("(1+2i)+(3+4i)", cctx));
console.log("(1+2i)×(3+4i) =", calc("(1+2i)×(3+4i)", cctx));

// Program: quadratic with real roots
const code = "?→A:?→B:?→C:B²-4AC→D:D<0⇒Goto 1:(-B+√(D))÷(2A)◢(-B-√(D))÷(2A)◢Goto 2:Lbl 1:-B÷(2A)◢√(-D)÷(2A)◢Lbl 2";
const tokens = tokenize(code, { program: true });
console.log("program tokens:", tokens.map((t) => t.text).join(""));
console.log("program bytes:", estimateTokenBytes(tokens));
const statements = parseProgramTokens(tokens);
console.log("statements:", JSON.stringify(statements, null, 1).slice(0, 1200));

const pctx = ctx();
pctx.variables = { A: real(0), B: real(0), C: real(0), D: real(0), E: real(0), F: real(0), X: real(0), Y: real(0), M: real(0) };
const inputs = [1, -3, 2];
let idx = 0;
const prints: string[] = [];
const gen = runProgram(statements, pctx);
let step = gen.next();
while (!step.done) {
  const ev = step.value;
  if (ev.type === "prompt") {
    step = gen.next(real(inputs[idx++]));
  } else if (ev.type === "print") {
    prints.push(ev.value.kind === "real" ? formatReal(ev.value.value).main : "complex");
    step = gen.next();
  } else if (ev.type === "error") {
    console.log("program error:", ev.message);
    break;
  } else {
    step = gen.next();
  }
}
console.log("quadratic prints:", prints, "expected 2,1");

if (failed > 0) {
  console.log(`\n${failed} failures`);
  process.exit(1);
}

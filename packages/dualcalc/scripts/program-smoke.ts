import { D, formatReal } from "../client/src/engine/numeric";
import { tokenize } from "../client/src/engine/tokenizer";
import { real, type EvalContext } from "../client/src/engine/types";
import { parseProgramTokens } from "../client/src/engine/program/parser";
import { runProgram } from "../client/src/engine/program/runner";

function run(code: string, inputs: number[] = []): string[] {
  const ctx: EvalContext = {
    variables: { A: real(0), B: real(0), C: real(0), D: real(0), E: real(0), F: real(0), X: real(0), Y: real(0), M: real(0) },
    ans: real(0),
    angle: "DEG",
    mode: "COMP",
    base: "DEC",
    random: () => 0.5,
  };
  const statements = parseProgramTokens(tokenize(code, { program: true }));
  const gen = runProgram(statements, ctx);
  const out: string[] = [];
  let idx = 0;
  let step = gen.next();
  while (!step.done) {
    const ev = step.value;
    if (ev.type === "prompt") step = gen.next(real(inputs[idx++]));
    else if (ev.type === "print") {
      out.push(ev.value.kind === "real" ? formatReal(ev.value.value).main : "C");
      step = gen.next();
    } else if (ev.type === "error") {
      out.push(`ERROR:${ev.message}`);
      break;
    } else if (ev.type === "done" && ev.value && out.length === 0) {
      out.push(ev.value.kind === "real" ? formatReal(ev.value.value).main : "C");
      step = gen.next();
    } else step = gen.next();
  }
  return out;
}

const cases: Array<[string, string, number[]]> = [
  ["For 1→A To 5:A◢Next", "1,2,3,4,5", []],
  ["1→A:While A<5:A+1→A:WhileEnd:A", "5", []],
  ["?→A:If A>0:Then 1◢Else -1◢IfEnd", "1", [3]],
  ["?→A:If A>0:Then 1◢Else -1◢IfEnd", "-1", [-3]],
  ["?→B:1→F:For 1→E To B:F×E→F:Next:F", "120", [5]],
  ["0→A:Lbl 0:A+1→A:A<3⇒Goto 0:A", "3", []],
  ["1→A:1→B:Lbl 0:A+B→C:A→B:C→A:D+1→D:D<5⇒Goto 0:C", "13", []],
  ["?→A:?→B:A+B", "7", [3, 4]],
];

let fail = 0;
for (const [code, expected, inputs] of cases) {
  let got: string;
  try {
    got = run(code, inputs).join(",");
  } catch (e) {
    got = `THROW:${(e as Error).message}`;
  }
  if (got !== expected) {
    fail++;
    console.log(`FAIL ${code}\n  got ${got}\n  want ${expected}`);
  } else {
    console.log(`ok   ${code} => ${got}`);
  }
}
if (fail) process.exit(1);

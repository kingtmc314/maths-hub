import { tokenize } from "../client/src/engine/tokenizer";
import { parseProgramTokens } from "../client/src/engine/program/parser";
import { runProgram } from "../client/src/engine/program/runner";
import { real } from "../client/src/engine/types";

const code = `RanInt#(1,100)→M
Lbl 0
?→B
B=M⇒Goto 1
B<M⇒1◢
B>M⇒-1◢
Goto 0
Lbl 1
0`;
const ctx: any = {
  variables: { A: real(0), B: real(0), C: real(0), D: real(0), E: real(0), F: real(0), X: real(0), Y: real(0), M: real(0) },
  ans: real(0),
  angle: "DEG",
  mode: "COMP",
  base: "DEC",
  random: () => 0.5,
};
const st = parseProgramTokens(tokenize(code, { program: true }));
try {
  const g = runProgram(st, ctx);
  let s = g.next();
  let i = 0;
  while (!s.done) {
    console.log(s.value);
    if (s.value.type === "prompt") s = g.next(real(51));
    else s = g.next();
    if (i++ > 10) break;
  }
  console.log("done", s.value);
} catch (e) {
  console.error(e);
}

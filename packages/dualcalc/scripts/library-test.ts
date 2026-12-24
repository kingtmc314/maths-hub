import { PROGRAMS, programFits, type ProgramModel } from "../shared/programs";
import { tokenize } from "../client/src/engine/tokenizer";
import { parseProgramTokens } from "../client/src/engine/program/parser";
import { runProgram } from "../client/src/engine/program/runner";
import { estimateTokenBytes } from "../client/src/engine/program/bytecode";
import { real, type EvalContext } from "../client/src/engine/types";
import { formatReal } from "../client/src/engine/numeric";

function run(code: string, inputs: number[] = []): string[] {
  const ctx: EvalContext = {
    variables: {
      A: real(0),
      B: real(0),
      C: real(0),
      D: real(0),
      E: real(0),
      F: real(0),
      X: real(0),
      Y: real(0),
      M: real(0),
    },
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

const normalize = (s: string) => s.replace(/−/g, "-").replace(/,/g, "").trim();

let fail = 0;
let total = 0;
const bytesRows: Array<[string, number]> = [];

for (const program of PROGRAMS) {
  total++;
  let bytes = 0;
  try {
    bytes = estimateTokenBytes(tokenize(program.code, { program: true }));
  } catch (error) {
    console.log(`FAIL ${program.id}: tokenize error ${(error as Error).message}`);
    fail++;
    continue;
  }
  bytesRows.push([program.id, bytes]);

  let got: string[];
  try {
    got = run(program.code, program.test.inputs);
  } catch (error) {
    console.log(`FAIL ${program.id}: throw ${(error as Error).message}`);
    fail++;
    continue;
  }

  const expected = program.test.expected;
  const tolerance = program.test.tolerance ?? 1e-6;
  let ok = got.length === expected.length;
  if (ok) {
    for (let i = 0; i < expected.length; i++) {
      const g = normalize(got[i]);
      const e = normalize(expected[i]);
      const gn = Number(g);
      const en = Number(e);
      if (Number.isFinite(gn) && Number.isFinite(en)) {
        const diff = Math.abs(gn - en);
        const scale = Math.max(1, Math.abs(en));
        if (diff > tolerance * scale) {
          ok = false;
          break;
        }
      } else if (g !== e) {
        ok = false;
        break;
      }
    }
  }

  if (!ok) {
    fail++;
    console.log(`FAIL ${program.id}\n  got  ${got.join(", ")}\n  want ${expected.join(", ")}`);
  } else {
    console.log(`ok   ${program.id.padEnd(18)} ${String(bytes).padStart(3)} B  ${got.join(", ")}`);
  }
}

console.log(`\n${total - fail}/${total} programs passed`);
const tooBig = bytesRows.filter(([, b]) => b > 390);
console.log(`Over 390 B (fx-3650P II): ${tooBig.length ? tooBig.map(([id, b]) => `${id}=${b}B`).join(", ") : "none"}`);
const over680 = bytesRows.filter(([, b]) => b > 680);
console.log(`Over 680 B (fx-50FH II): ${over680.length ? over680.map(([id, b]) => `${id}=${b}B`).join(", ") : "none"}`);
const fits = (model: ProgramModel) =>
  PROGRAMS.filter((program) => {
    const bytes = bytesRows.find(([id]) => id === program.id)?.[1] ?? 0;
    return programFits(program, bytes, model);
  });
const fits3650 = fits("fx-3650PII");
const fits50 = fits("fx-50FHII");
const only50 = fits50.filter((program) => !fits3650.includes(program));
console.log(`Estimated capacity fits only (NOT verified compatibility): fx-50FH II ${fits50.length}/${PROGRAMS.length}, fx-3650P II ${fits3650.length}/${PROGRAMS.length}`);
console.log(`Estimated capacity fits fx-50FH II only (${only50.length}): ${only50.map((program) => program.id).join(", ") || "none"}`);
if (over680.length) fail++;
if (fail) process.exit(1);

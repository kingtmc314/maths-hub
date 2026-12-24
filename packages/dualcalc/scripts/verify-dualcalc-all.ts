import assert from "node:assert/strict";
import { Calculator, formatScalar } from "../client/src/engine/calculator";
import { defaultDisplay, formattedNumberText, formatDMS, D } from "../client/src/engine/numeric";
import { explainTokens } from "../client/src/engine/explain";
import { KEYBOARD_MAP } from "../client/src/data/keypad";
import { PROGRAMS, type Program, type ProgramTestCase } from "../shared/programs";
import { runProgram } from "../client/src/engine/program/runner";
import { real, type Scalar } from "../client/src/engine/types";

let passed = 0;
let failed = 0;

function check(name: string, fn: () => void) {
  try {
    fn();
    passed++;
    console.log(`  ✓ ${name}`);
  } catch (err) {
    failed++;
    console.error(`  ✗ ${name}:`, err instanceof Error ? err.message : err);
  }
}

function pressSeq(calc: Calculator, keys: string[]) {
  for (const k of keys) calc.press(k);
}

function resultText(calc: Calculator): string {
  assert.ok(calc.state.resultText, `Expected resultText, got error=${calc.state.error}`);
  return formattedNumberText(calc.state.resultText);
}

console.log("=== 1. CORE CALCULATOR ENGINE & AUTHENTIC CASIO BEHAVIOR ===");

check("CMPLX: i^2 = -1", () => {
  const c = new Calculator("fx-50FHII");
  c.setMode("CMPLX");
  c.setExpression("i^2");
  c.press("exe");
  assert.equal(resultText(c), "-1");
});

check("CMPLX: (1+i)^4 = -4", () => {
  const c = new Calculator("fx-50FHII");
  c.setMode("CMPLX");
  c.setExpression("(1+i)^4");
  c.press("exe");
  assert.equal(resultText(c), "-4");
});

check("CMPLX: sqrt(-4) = 2i", () => {
  const c = new Calculator("fx-50FHII");
  c.setMode("CMPLX");
  c.setExpression("√(-4)");
  c.press("exe");
  assert.equal(resultText(c), "2i");
});

check("CMPLX: (2+3i)(1-i) = 5+i and Re⇔Im cycles", () => {
  const c = new Calculator("fx-50FHII");
  c.setMode("CMPLX");
  c.setExpression("(2+3i)(1-i)");
  c.press("exe");
  assert.equal(resultText(c), "5+i");
  pressSeq(c, ["shift", "exe"]);
  assert.equal(resultText(c), "5");
  pressSeq(c, ["shift", "exe"]);
  assert.equal(resultText(c), "1");
  pressSeq(c, ["shift", "exe"]);
  assert.equal(resultText(c), "5+i");
});

check("Trig near-zero snap: cos(90°)=0, sin(180°)=0, tan(180°)=0, tan(90°)=Math ERROR", () => {
  const c = new Calculator("fx-50FHII");
  c.setExpression("cos(90)");
  c.press("exe");
  assert.equal(resultText(c), "0");
  c.setExpression("sin(180)");
  c.press("exe");
  assert.equal(resultText(c), "0");
  c.setExpression("tan(180)");
  c.press("exe");
  assert.equal(resultText(c), "0");
  c.setExpression("tan(90)");
  c.press("exe");
  assert.equal(c.state.error, "Math ERROR");
});

check("STO / RCL / ALPHA authentic keystroke order (<expr> → SHIFT RCL A shows →A)", () => {
  const c = new Calculator("fx-50FHII");
  pressSeq(c, ["2", "add", "3", "shift", "rcl", "neg"]); // 2+3 STO A
  assert.equal(c.state.variables.A.kind === "real" ? c.state.variables.A.value.toNumber() : NaN, 5);
  assert.ok(c.state.tokens.map((t) => t.text).join("").includes("→A"), "LCD should show →A");
  assert.equal(resultText(c), "5");
  pressSeq(c, ["ac", "rcl", "neg"]); // RCL A
  assert.equal(resultText(c), "5");
  pressSeq(c, ["alpha", "neg", "mul", "4", "exe"]); // A × 4 = 20
  assert.equal(resultText(c), "20");
});

check("Fractions: 1┘2, 1┘2┘3, d/c mixed↔improper, frac↔dec, (1+2)┘4, A┘B", () => {
  const c = new Calculator("fx-50FHII");
  pressSeq(c, ["1", "frac", "2", "exe"]);
  assert.equal(resultText(c), "1┘2");
  c.press("frac"); // toggle to decimal
  assert.equal(resultText(c), "0.5");
  c.press("frac"); // toggle back to fraction
  assert.equal(resultText(c), "1┘2");

  pressSeq(c, ["1", "frac", "2", "frac", "3", "exe"]);
  assert.equal(resultText(c), "1┘2┘3");
  pressSeq(c, ["shift", "frac"]); // mixed -> improper
  assert.equal(resultText(c), "5┘3");
  pressSeq(c, ["shift", "frac"]); // improper -> mixed
  assert.equal(resultText(c), "1┘2┘3");

  c.setExpression("(1+2)┘4");
  c.press("exe");
  assert.equal(resultText(c), "3┘4");

  c.setVariable("A", real(3));
  c.setVariable("B", real(4));
  c.setExpression("A┘B");
  c.press("exe");
  assert.equal(resultText(c), "3┘4");
});

check("DMS formatting: 12.5125 → 12°30′45″", () => {
  assert.equal(formatDMS(D("12.5125")), "12°30′45″");
});

check("MODE cycling (3x MODE returns to calc screen) & SETUP menu", () => {
  const c = new Calculator("fx-50FHII");
  c.press("mode");
  assert.equal(c.state.menu?.kind, "mode");
  assert.equal(c.state.menu?.page, 0);
  c.press("mode");
  assert.equal(c.state.menu?.page, 1);
  c.press("mode");
  assert.equal(c.state.menu, null);

  c.press("mode");
  c.press("2"); // CMPLX
  assert.equal(c.state.mode, "CMPLX");

  pressSeq(c, ["shift", "mode"]); // SETUP
  assert.equal(c.state.menu?.kind, "setup");
  c.press("2"); // Rad
  assert.equal(c.state.display.angle, "RAD");
});

check("SD statistics: DT shows n=1, frequency x;f M+ shows n=4, S-SUM & S-VAR", () => {
  const c = new Calculator("fx-50FHII");
  pressSeq(c, ["mode", "4"]); // SD
  assert.equal(c.state.mode, "SD");
  pressSeq(c, ["1", "0", "mplus"]); // 10 DT
  assert.equal(resultText(c), "n=1");
  pressSeq(c, ["2", "0", "shift", "comma", "3", "mplus"]); // 20;3 DT
  assert.equal(resultText(c), "n=4");
  pressSeq(c, ["shift", "2", "1", "exe"]); // S-VAR -> 1:x̄ -> EXE
  assert.equal(resultText(c), "17.5");
  pressSeq(c, ["shift", "1", "2", "exe"]); // S-SUM -> 2:Σx -> EXE
  assert.equal(resultText(c), "70");
});

check("Formula 01 Quadratic supports BOTH real and complex roots", () => {
  const c = new Calculator("fx-50FHII");
  pressSeq(c, ["fmla", "0", "1"]); // Formula 01
  pressSeq(c, ["1", "exe", "neg", "2", "exe", "5", "exe"]); // x² - 2x + 5 = 0
  assert.ok(c.state.formulaRun?.completed);
  assert.equal(resultText(c), "1+2i");
  c.selectFormulaOutput(1);
  assert.equal(resultText(c), "1−2i");
});

check("Keyboard map '=' maps to 'exe' (NOT 'add')", () => {
  assert.equal(KEYBOARD_MAP["="], "exe");
  assert.equal(KEYBOARD_MAP["Enter"], "exe");
});

check("StepPanel explainTokens produces clean LaTeX with ZERO 'implicit' or 'square'", () => {
  const c = new Calculator("fx-50FHII");
  c.setExpression("2(3)+5²");
  const steps = explainTokens(c);
  assert.ok(steps.length >= 3);
  for (const s of steps) {
    assert.ok(!s.title.includes("implicit"), `Found 'implicit' in ${s.title}`);
    assert.ok(!s.title.includes("square"), `Found 'square' in ${s.title}`);
    assert.ok(!s.latex.includes("implicit"), `Found 'implicit' in ${s.latex}`);
    assert.ok(!s.latex.includes("square"), `Found 'square' in ${s.latex}`);
  }
});

check("CONV menu (SHIFT 8): 100 °C▶°F = 212", () => {
  const c = new Calculator("fx-50FHII");
  c.setExpression("100");
  pressSeq(c, ["shift", "8"]);
  assert.equal(c.state.menu?.kind, "conv");
  const idx = c.state.menu!.items.findIndex((i) => i.action === "conv:12");
  assert.ok(idx >= 0);
  c.selectMenu(idx);
  assert.equal(resultText(c), "212");
});

check("Pol(3,4) & Rec(5,90°) update X/Y registers", () => {
  const c = new Calculator("fx-50FHII");
  c.setExpression("Pol(3,4)");
  c.press("exe");
  assert.equal(resultText(c), "5");
  assert.equal(c.state.variables.X.kind === "real" ? c.state.variables.X.value.toNumber() : NaN, 5);
  c.setExpression("Rec(5,90)");
  c.press("exe");
  assert.equal(resultText(c), "0");
  assert.equal(c.state.variables.Y.kind === "real" ? c.state.variables.Y.value.toNumber() : NaN, 5);
});

console.log(`\n=== 2. VERIFYING ALL ${PROGRAMS.length} PROG DATABASE PROGRAMS ===`);

function compareOutput(actual: string, expected: string, tol = 1e-6): boolean {
  const norm = (s: string) => s.replace(/−/g, "-").trim();
  const a = norm(actual);
  const e = norm(expected);
  if (a === e) return true;
  const an = Number(a);
  const en = Number(e);
  if (Number.isFinite(an) && Number.isFinite(en)) {
    const scale = Math.max(1, Math.abs(en));
    return Math.abs(an - en) <= tol * scale;
  }
  return false;
}

function executeProgramTest(prog: Program, tc: ProgramTestCase, model: "fx-50FHII" | "fx-3650PII") {
  const calc = new Calculator(model);
  const prepared = calc.prepareProgram(prog.code, prog.runMode, model);
  assert.ok(
    prepared.bytes <= (model === "fx-50FHII" ? 680 : 390),
    `Bytes ${prepared.bytes} exceeds capacity for ${model}`
  );
  const ctx = {
    variables: { A: real(0), B: real(0), C: real(0), D: real(0), E: real(0), F: real(0), X: real(0), Y: real(0), M: real(0) },
    ans: real(0),
    model,
    display: defaultDisplay(),
    angle: "DEG" as const,
    mode: prog.runMode,
    base: "DEC" as const,
    random: () => 0.5,
    program: true,
  };
  const gen = runProgram(prepared.statements, ctx);
  const outputs: string[] = [];
  let inputIdx = 0;
  let nextArg: Scalar | undefined = undefined;
  for (let guard = 0; guard < 10000; guard++) {
    const step = gen.next(nextArg as Scalar);
    nextArg = undefined;
    if (step.done) break;
    const ev = step.value;
    if (ev.type === "prompt") {
      assert.ok(inputIdx < tc.inputs.length, `Program asked for more inputs than provided (${inputIdx})`);
      nextArg = real(tc.inputs[inputIdx++]);
    } else if (ev.type === "print") {
      outputs.push(formattedNumberText(formatScalar(ev.value, ctx.display, model)));
    } else if (ev.type === "error") {
      throw new Error(`Program runtime error: ${ev.message} (${ev.detail ?? ""})`);
    } else if (ev.type === "done") {
      break;
    }
  }
  assert.equal(
    outputs.length,
    tc.expected.length,
    `Output count mismatch: got [${outputs.join(", ")}], expected [${tc.expected.join(", ")}]`
  );
  for (let i = 0; i < tc.expected.length; i++) {
    assert.ok(
      compareOutput(outputs[i], tc.expected[i], tc.tolerance ?? 1e-6),
      `Output #${i + 1} mismatch: got "${outputs[i]}", expected "${tc.expected[i]}"`
    );
  }
  return prepared.bytes;
}

let totalProgramTests = 0;
for (const prog of PROGRAMS) {
  const cases = [prog.test, ...(prog.extraTests ?? [])];
  for (const model of prog.models) {
    cases.forEach((tc, idx) => {
      totalProgramTests++;
      const tag = tc.label ? ` [${tc.label}]` : idx > 0 ? ` [#${idx + 1}]` : "";
      check(`${prog.id} (${model}, ${prog.runMode})${tag}`, () => {
        executeProgramTest(prog, tc, model);
      });
    });
  }
}

console.log(`\n=== SUMMARY ===`);
console.log(`Programs verified: ${PROGRAMS.length} | Program test runs: ${totalProgramTests}`);
console.log(`Total checks passed: ${passed} | Failed: ${failed}`);
if (failed > 0) process.exit(1);

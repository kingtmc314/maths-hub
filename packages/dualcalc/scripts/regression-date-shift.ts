import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { Calculator } from "../client/src/engine/calculator";
import { runProgram } from "../client/src/engine/program/runner";
import { real, type EvalContext, type ModelId, type Scalar } from "../client/src/engine/types";
import { DATE_SHIFT_PROGRAM as program } from "../shared/program-repairs/date-shift";

// Standalone import: never replaces PROGRAMS or modifies engine/UI/model capacity.
// Finite tests; no Git, hardware claims, network research, or precision overrides.
const outDir = process.env.DATE_SHIFT_REGRESSION_DIR ?? path.resolve("artifacts/date-shift");
fs.mkdirSync(outDir, { recursive: true });
const models: ModelId[] = ["fx-3650PII", "fx-50FHII"];
const dayMs = 86400000;
type Input = [number, number, number, number];
type Probe = { name: string; inputs: Input; expected?: number[] };
type Row = {
  name: string; model: ModelId; dirty: boolean; inputs: Input; expected?: number[];
  outputs: string[]; prompts: string[]; error?: string; done: boolean;
  steps: number; pass: boolean; displayAfter: string; angleAfter: string;
};
const text = (s: Scalar) => s.kind === "real" ? s.value.toString() : `${s.re}+${s.im}i`;
function utcDate(y: number, m: number, d: number): Date {
  const date = new Date(0);
  // Date.UTC(y,...) remaps 1..99 to 1901..1999. This setter does not.
  date.setUTCFullYear(y, m - 1, d);
  return date;
}
function oracle([y, m, d, delta]: Input): number[] | undefined {
  if (![y, m, d, delta].every(Number.isInteger) || y < 1 || y > 9999 || m < 1 || m > 12 || d < 1) return;
  const start = utcDate(y, m, d);
  if (start.getUTCFullYear() !== y || start.getUTCMonth() !== m - 1 || start.getUTCDate() !== d) return;
  const date = new Date(start.getTime() + delta * dayMs);
  const year = date.getUTCFullYear();
  if (!Number.isFinite(date.getTime()) || year < 1 || year > 9999) return;
  const first = utcDate(year, 1, 1), next = utcDate(year + 1, 1, 1);
  const doy = (date.getTime() - first.getTime()) / dayMs + 1;
  const days = (next.getTime() - first.getTime()) / dayMs;
  return [year, date.getUTCMonth() + 1, date.getUTCDate(), (date.getUTCDay() + 6) % 7, doy, days - 365, days - doy + 1];
}
function fresh(model: ModelId, dirty: boolean): Calculator {
  const calc = new Calculator(model);
  if (dirty) {
    Object.keys(calc.state.variables).forEach((v, i) => { calc.state.variables[v] = real(-135.25 * (i + 1)); });
    calc.state.memory = real(74321.125); calc.state.variables.M = calc.state.memory;
    calc.state.ans = real(987654.321);
    calc.state.display.angle = "GRA"; calc.state.display.display = "SCI";
    calc.state.display.digits = 2; calc.state.display.eng = true;
    calc.state.statFreq = false;
  }
  return calc;
}
const syntax = models.map(model => {
  const calc = fresh(model, false);
  const prepared = calc.prepareProgram(program.code, "COMP", model);
  const canonical = calc.prepareProgram(program.code.replace(/\r?\n/g, ":"), "COMP", model);
  const variables = [...new Set(prepared.tokens.filter(t => t.type === "var").map(t => t.id))].sort();
  const functions = [...new Set(prepared.tokens.filter(t => t.type === "func").map(t => t.id))];
  const commands = [...new Set(prepared.tokens.filter(t => t.type === "cmd").map(t => t.id))];
  const save = calc.saveProgram("P1", program.code, "COMP", program.nameEn);
  assert.equal(prepared.prompts, 4); assert.equal(canonical.bytes, prepared.bytes);
  assert.deepEqual(variables, ["A", "B", "C", "D", "M", "X", "Y"]);
  assert.deepEqual(functions, ["rnd"]);
  assert.ok(commands.every(c => ["Fix", "Lbl", "Goto", "Norm"].includes(c!)));
  const capacity = model === "fx-3650PII" ? 390 : 680;
  assert.ok(prepared.bytes <= 680, "Hard 680-byte estimate exceeded");
  assert.equal(save.ok, prepared.bytes <= capacity);
  if (!save.ok) assert.match(save.error!, /容量/); // Never label a capacity rejection Syntax ERROR.
  return { model, strictSyntaxPass: true, estimatedBytes: prepared.bytes, canonicalEstimatedBytes: canonical.bytes,
    prompts: prepared.prompts, variables, functions, commands, sharedCapacity: capacity,
    fitsEstimate: prepared.bytes <= capacity, save, bytesUsedAfterSave: calc.programBytesUsed() };
});
const probes: Probe[] = [];
function add(name: string, inputs: Input) { probes.push({ name, inputs, expected: oracle(inputs) }); }
const landmarks: Input[] = [
  [2024, 1, 1, 31], [2024, 2, 28, 1], [2024, 3, 1, -1],
  [1900, 2, 28, 1], [2000, 2, 28, 1], [2100, 3, 1, -1],
  [1600, 2, 29, 146097], [2000, 2, 29, -146097],
  [2024, 1, 1, 1000000], [2024, 1, 1, -500000],
  [1, 1, 1, 0], [1, 1, 1, 3652058], [9999, 12, 31, -3652058],
  [9999, 12, 31, 0], [1582, 10, 4, 1], [4, 2, 28, 1],
];
landmarks.forEach((inputs, i) => add(`landmark-${i}`, inputs));
assert.deepEqual(oracle([1, 1, 1, 0]), [1, 1, 1, 0, 1, 0, 365]);
assert.deepEqual(oracle([2024, 1, 1, 31]), program.test.expected.map(Number));
const years = [1, 4, 99, 100, 399, 400, 1582, 1899, 1900, 1999, 2000, 2023, 2024, 2099, 2100, 2399, 2400, 9998, 9999];
for (const y of years) for (let m = 1; m <= 12; m++) {
  const last = utcDate(y, m + 1, 1); last.setUTCDate(0);
  for (const d of [1, last.getUTCDate()]) for (const delta of [-40, -1, 0, 1, 40]) add(`month-${y}-${m}-${d}-${delta}`, [y, m, d, delta]);
}
// Every century: February/March boundaries and century divisibility.
for (let y = 100; y <= 9900; y += 100) {
  add(`century-${y}-forward`, [y, 2, 28, 1]);
  add(`century-${y}-backward`, [y, 3, 1, -1]);
  add(`century-${y}-Feb29`, [y, 2, 29, 0]);
}
// Every year: January/December checks cover candidate-year correction extremes.
// Optional exhaustive year endpoints are finite, but opt-in to keep default run quick.
if (process.env.DATE_SHIFT_ALL_YEARS === "1") for (let y = 1; y <= 9999; y++) {
  add(`all-years-Jan1-${y}`, [y, 1, 1, 0]); add(`all-years-Dec31-${y}`, [y, 12, 31, 0]);
}
let seed = 20261208;
function random() { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; }
for (let i = 0; i < 240; i++) {
  const y = 1 + Math.floor(random() * 9999), m = 1 + Math.floor(random() * 12), d = 1 + Math.floor(random() * 28);
  const start = utcDate(y, m, d), lower = utcDate(1, 1, 1), upper = utcDate(9999, 12, 31);
  const min = (lower.getTime() - start.getTime()) / dayMs, max = (upper.getTime() - start.getTime()) / dayMs;
  const delta = Math.floor(min + random() * (max - min + 1));
  add(`seeded-large-${i}`, [y, m, d, delta]);
}
const invalid: Input[] = [
  [2024, 2, 30, 0], [2023, 2, 29, 0], [1900, 2, 29, -1], [2100, 2, 29, 1],
  [2024, 4, 31, -1], [2024, 6, 31, 0], [2024, 9, 31, 0], [2024, 11, 31, 0],
  [2024, 0, 1, 0], [2024, 13, 1, 0], [2024, -2, 1, 0], [2024, 1, 0, 0], [2024, 1, 32, 0], [2024, 1, -1, 0],
  [0, 1, 1, 0], [-1, 1, 1, 0], [10000, 1, 1, 0], [1e12, 1, 1, 0],
  [2024.5, 1, 1, 0], [2024, 1.5, 1, 0], [2024, 1, 1.5, 0],
  [2024, 1, 1, .5], [2024, 1, 1, -.5], [2024, 1, 1, -.49], [2024, 1, 1, 2.1],
  [2024, 1, 1, 1e-7], [2024.000001, 1, 1, 0],
  [1, 1, 1, -1], [1, 1, 1, -366], [9999, 12, 31, 1],
  [1, 1, 1, 3652059], [9999, 12, 31, -3652059], [2024, 1, 1, -2000000],
  [2024, 1, 1, 1e14], [2024, 1, 1, -1e14], [2024, 1, 1, 1e90], [2024, 1, 1, -1e90],
];
invalid.forEach((inputs, i) => { assert.equal(oracle(inputs), undefined); add(`invalid-${i}`, inputs); });
function execute(probe: Probe, model: ModelId, dirty: boolean): Row {
  const calc = fresh(model, dirty), state = calc.state;
  // This is standalone execution of Calculator.prepareProgram's strict statements.
  // It is NOT storage or runProgram('P1') on the capacity-blocked 3650.
  const prepared = calc.prepareProgram(program.code, "COMP", model);
  const angleBefore = state.display.angle, freqBefore = state.statFreq;
  const ctx: EvalContext = { model, variables: state.variables, ans: state.ans, angle: angleBefore,
    mode: "COMP", base: "DEC", display: state.display, program: true,
    onAns: v => { state.ans = v; }, onMemory: v => { state.memory = v; }, random: () => .5 };
  const row: Row = { name: probe.name, model, dirty, inputs: probe.inputs, expected: probe.expected,
    outputs: [], prompts: [], done: false, steps: 0, pass: false, displayAfter: "", angleAfter: "" };
  let gen: ReturnType<typeof runProgram> | undefined;
  try {
    gen = runProgram(prepared.statements, ctx);
    let next = gen.next(), consumed = 0, events = 0;
    while (!next.done) {
      if (++events > 100) throw Error("REGRESSION_EVENT_CAP");
      const event = next.value;
      if (event.type === "prompt") {
        row.prompts.push(event.target ?? "?");
        if (consumed === 4) throw Error("FIFTH_PROMPT");
        next = gen.next(real(probe.inputs[consumed++]));
      } else if (event.type === "print") {
        row.outputs.push(text(event.value)); next = gen.next();
      } else if (event.type === "tick") {
        row.steps = event.steps; throw Error("UNEXPECTED_2000_STEP_TICK");
      } else if (event.type === "error") {
        row.error = event.message; row.steps = event.steps ?? 0; break;
      } else {
        row.done = true; row.steps = event.steps ?? 0; next = gen.next();
      }
    }
  } catch (error) {
    row.error = error instanceof Error && "code" in error ? String(error.code) : String(error);
  } finally { gen?.return(); }
  row.displayAfter = state.display.display; row.angleAfter = state.display.angle;
  const promptsOK = row.prompts.join(",") === "A,B,C,D";
  const setupOK = row.displayAfter === "NORM1" && row.angleAfter === angleBefore && state.statFreq === freqBefore && !state.display.eng;
  row.pass = promptsOK && setupOK && row.steps < 1000 && (probe.expected
    ? row.done && !row.error && row.outputs.length === 7 && row.outputs.every((v, i) => Number(v) === probe.expected![i])
    : !row.done && row.error === "Math ERROR" && row.outputs.length === 0);
  return row;
}
const rows: Row[] = [];
for (const [i, probe] of probes.entries()) for (const model of models) rows.push(execute(probe, model, i % 2 !== 0));
// Repeat representative cases under both cold and dirty setup (not just alternation).
for (const probe of probes.slice(0, landmarks.length).concat(probes.slice(-invalid.length)))
  for (const model of models) for (const dirty of [false, true]) rows.push(execute(probe, model, dirty));

// Capacity-respecting public Calculator path, including output pauses and error state.
const publicRuns: { name: string; model: ModelId; dirty: boolean; pass: boolean; outputs: string[]; error: string | null; status: string }[] = [];
for (const probe of probes.slice(0, landmarks.length).concat(probes.slice(-invalid.length))) for (const model of models) {
  const calc = fresh(model, true), save = calc.saveProgram("P1", program.code, "COMP");
  if (!save.ok) continue; // Do not bypass capacity by mutating slots.
  calc.runProgram("P1"); let n = 0, events = 0; const prompts: string[] = [], outputs: string[] = [];
  while (calc.state.running) {
    if (++events > 100) throw Error("PUBLIC_API_EVENT_CAP");
    const run = calc.state.running;
    if (run.waiting === "prompt") { prompts.push(run.promptTarget ?? "?"); calc.setExpression(String(probe.inputs[n++])); }
    else if (run.waiting === "print") outputs.push(text(calc.state.result!));
    calc.resumeRun();
  }
  const pass = prompts.join(",") === "A,B,C,D" && calc.state.display.display === "NORM1" &&
    calc.state.display.angle === "GRA" && (probe.expected
      ? calc.state.programStatus === "completed" && !calc.state.error && outputs.length === 7 && outputs.every((v, i) => Number(v) === probe.expected![i])
      : calc.state.programStatus === "failed" && calc.state.error === "Math ERROR" && outputs.length === 0);
  publicRuns.push({ name: probe.name, model, dirty: true, pass, outputs, error: calc.state.error, status: calc.state.programStatus });
}
// Shared capacity: a fitting program must still fail when other slots consume the remainder.
const sharedCapacityChecks = models.map(model => {
  const calc = fresh(model, false), capacity = model === "fx-3650PII" ? 390 : 680;
  const filler = "1:".repeat(Math.floor(capacity / 2) - 1) + "1";
  assert.ok(calc.saveProgram("P2", filler, "COMP").ok);
  const save = calc.saveProgram("P1", program.code, "COMP");
  assert.equal(save.ok, false); assert.match(save.error!, /容量/);
  return { model, fillerBytes: calc.programInfo("P2").bytes, dateShiftSave: save, pass: true };
});
const failed = rows.filter(r => !r.pass), publicFailed = publicRuns.filter(r => !r.pass);
const summary = { id: program.id, category: program.category, probes: probes.length, executions: rows.length,
  passed: rows.length - failed.length, failed: failed.length, publicApiExecutions: publicRuns.length, publicApiFailed: publicFailed.length,
  maxSteps: Math.max(...rows.map(r => r.steps)), allYearsEndpoints: process.env.DATE_SHIFT_ALL_YEARS === "1",
  syntax, sharedCapacityChecks, hardwareVerified: false, capacityEstimatesOnly: true,
  precisionPolicy: "Unchanged engine/model precision; no Int/E/F or external function; no capacity suppression" };
fs.writeFileSync(path.join(outDir, "date-shift-results.json"), JSON.stringify({ summary, rows, publicRuns }, null, 2) + "\n");
const bytes = syntax[0].estimatedBytes;
const capacityText = bytes <= 390
  ? `Estimated ${bytes} B: fits an otherwise empty 390 B or 680 B shared memory in DualCalc.`
  : `Estimated ${bytes} B: the 390 B target was NOT achieved (${bytes - 390} B over). Exact-3650 syntax prepares successfully, but its public save correctly rejects capacity; this is NOT a 3650 stored/executable-program claim. It fits the 680 B estimate with ${680 - bytes} B left in otherwise empty shared memory. No assertion that a <=390 B solution is mathematically impossible is made.`;
const report = `# date-shift completion\n\n## Result and important capacity limit\n\n${capacityText} All byte numbers are DualCalc estimates, not a verified physical token-byte table. Four program slots share each model's total; the regression also confirms a fitting program is rejected when other slots consume capacity. No save guard was disabled and no slot was injected.\n\nPreserved ID \`date-shift\`, category \`date\`, four prompts A/B/C/D, and seven outputs: year, month, day, weekday (0=Monday), day-of-year, leap flag, remaining days including today. Input and result years are 1…9999. All inputs must be integers; invalid Gregorian dates now report native \`Math ERROR\`, not normalization or a fictional date.\n\n## Actual tests\n\n- ${summary.probes} probes / ${summary.executions} strict prepared-statement executions on fresh Calculator instances: ${summary.passed} passed, ${summary.failed} failed. Cold and dirty memory/Ans/Sci/engineering/GRA settings exercised.\n- ${summary.publicApiExecutions} capacity-respecting public Calculator save/run/resume executions: ${summary.publicApiFailed} failed. Capacity-blocked 3650 public runs are explicitly NOT performed.\n- Maximum observed runner steps: ${summary.maxSteps}; every execution bounded below 1,000. Valid dates must complete with exactly seven values, never Simulator Limit.\n- Month starts/ends, negative/zero/positive shifts, every century 100…9900, 1900/2000/2100, years 1 and 9999, 400-year shifts, +1,000,000/−500,000 days, full-domain ±3,652,058-day shifts, 240 seeded large shifts, invalid dates, noninteger inputs, and out-of-range results.\n- Independent JavaScript UTC oracle uses \`setUTCFullYear\` (not Date.UTC's 1900 remapping for years 1…99), confirms input components before shifting, and derives weekday/year length from UTC dates. Optional exhaustive January/December endpoints for all years: ${summary.allYearsEndpoints ? "enabled" : "not enabled in this run"}.\n\n## Algorithm and native grammar\n\nOnly A/B/C/D/X/Y/M, arithmetic, Rnd, Fix, Norm, single-digit Lbl/Goto, ⇒, and ◢. Run mode COMP. The official local fx-3650P II manual supports variables/independent M (E-15…E-16), Rnd/display rounding (E-24), assignments/prompts/separators/outputs (E-46…E-47), labels/conditional branches (E-47), and setup/Rnd commands (E-49…E-51). No external research was needed. Official source: \`/home/ubuntu/DualCalc-audit-20261207/sources/fx-3650PII_EN.pdf\`.\n\nWith Fix 0, Rnd is nearest integer. For nonnegative integer n, \`Rnd(n/k-.499)\` is floor for k=100/400; \`Rnd(n/k-.4)\` is floor for k=4/5/8. At n=0 the argument is strictly above −.5. Nonzero remainders stay strictly between the relevant half-integer boundaries; no exact tie or negative floor is assumed. Month parity uses positive integer X and \`2Rnd(X/2)-X\`; weekday uses \`Rnd((Y-4)/7)=floor((Y-1)/7)\`, valid even for Y=1.\n\nThe shared prefix is F(n)=365n+floor(n/4)−floor(n/100)+floor(n/400). March-based input conversion gives ordinal Y; bounds 1…3,652,059 are checked before decoding. F(n)−365.2425n is periodic every 400 years, ranging −1.4775…0.72. Therefore \`Rnd(Y/365.2425+.51)\` estimates the result year exactly or one too high. Comparing Y with the candidate's preceding-year prefix corrects that one-year overshoot. Then at most 11 month subtractions recover the day. There is no daily traversal and no huge-delta loop. All operations remain small after the ordinal range check; the engine precision policy was not altered.\n\n## Setup and evidence limits\n\nProgram sets Fix 0 itself. After the seventh output, EXE completes a Norm 1 reset; controlled invalid-input branches reset Norm 1 before native 1÷0. Previous Fix/Sci/Norm is not saved/restored. Input-evaluation errors, manual cancellation or other early interrupts may retain Fix 0: manually select Norm 1. Angle and statistical frequency remain unchanged. All seven memories and Ans may be overwritten.\n\nMetadata: repaired; fx-3650P II handbook-supported *syntax* independent of capacity; fx-50FH II pending exact-model handbook confirmation. No physical hardware validation or precise hardware capacity assertion. Newlines must be entered as native colon separators.\n\n## Files and API\n\n- Program: \`/home/ubuntu/dualcalc/shared/program-repairs/date-shift.ts\`; exports \`DATE_SHIFT_PROGRAM\`, imports Program as type only. Parent replaces the old library entry.\n- Regression: \`/home/ubuntu/dualcalc/scripts/regression-date-shift.ts\`.\n- Results: \`/home/ubuntu/DualCalc-completion-20261208/date-shift-results.json\`.\n- Reproduce: \`cd /home/ubuntu/dualcalc && ./node_modules/.bin/tsx scripts/regression-date-shift.ts\`. Add \`DATE_SHIFT_ALL_YEARS=1\` for exhaustive year endpoints.\n- API: fresh \`Calculator(model)\`; strict \`prepareProgram(code, 'COMP', model)\` (no extension opt-out), independent \`saveProgram\` capacity record; standalone execution of those strict statements through existing runner; public save/run/resume only where save succeeds.\n\n## Source\n\n\`\`\`text\n${program.code}\n\`\`\`\n\n## Failures\n\n${failed.length || publicFailed.length ? [...failed, ...publicFailed].map(r => JSON.stringify(r)).join("\n") : "None."}\n`;
fs.writeFileSync(path.join(outDir, "date-shift.md"), report);
console.log(JSON.stringify(summary, null, 2));
for (const row of [...failed, ...publicFailed]) console.error("FAIL", JSON.stringify(row));
if (failed.length || publicFailed.length) process.exitCode = 1;

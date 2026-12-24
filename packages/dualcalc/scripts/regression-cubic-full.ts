import assert from "node:assert/strict";
import { Calculator } from "../client/src/engine/calculator";
import { D } from "../client/src/engine/numeric";
import { real, type ModelId } from "../client/src/engine/types";
import { CUBIC_FULL_PROGRAM as program } from "../shared/program-repairs/cubic-full";

const nativeCode = program.code.replace(/\r?\n/g, ":");
// Independent oracle: expand known linear factors over C. No Cardano, library
// expected-output copying, or roots derived from the calculator under test.
type Z = { re: number; im: number };
type Case = { name: string; coefficients: number[]; roots: Z[]; count?: number; tolerance?: number; residualTolerance?: number };
const z = (re: number, im = 0): Z => ({ re, im });
const add = (a: Z, b: Z): Z => z(a.re + b.re, a.im + b.im);
const neg = (a: Z): Z => z(-a.re, -a.im);
const mul = (a: Z, b: Z): Z => z(a.re * b.re - a.im * b.im, a.re * b.im + a.im * b.re);
const abs = (a: Z) => Math.hypot(a.re, a.im);
const metrics = { maximumScaledResidual: 0, maximumScaledVieteError: 0, maximumScaledRootError: 0 };
function coefficients(roots: Z[], scale = 1): number[] {
  let p = [z(1)];
  for (const root of roots) {
    const next = Array.from({ length: p.length + 1 }, () => z(0));
    for (let j = 0; j < p.length; j++) {
      next[j] = add(next[j], p[j]);
      next[j + 1] = add(next[j + 1], mul(p[j], neg(root)));
    }
    p = next;
  }
  for (const c of p) assert.ok(Math.abs(c.im) < 1e-6 * Math.max(1, Math.abs(c.re)), "factors must form a real polynomial");
  return [...Array(4 - p.length).fill(0), ...p.map(c => c.re * scale)];
}
function factored(name: string, roots: Z[], scale = 1, tolerance = 2e-7): Case {
  return { name, roots, coefficients: coefficients(roots, scale), tolerance };
}
const cases: Case[] = [
  factored("three distinct 1,2,3", [z(1), z(2), z(3)]),
  factored("three negative", [z(-1), z(-2), z(-3)]),
  factored("mixed roots", [z(-7), z(0.5), z(3)]),
  factored("zero and ±1", [z(0), z(-1), z(1)]),
  factored("double at old Newton seed", [z(1), z(1), z(-2)]),
  factored("double zero", [z(0), z(0), z(4)]),
  factored("double negative", [z(-2), z(-2), z(5)]),
  factored("double positive", [z(4), z(4), z(1)]),
  factored("triple zero", [z(0), z(0), z(0)]),
  factored("triple old seed", [z(1), z(1), z(1)]),
  factored("triple negative", [z(-3), z(-3), z(-3)]),
  factored("triple half", [z(0.5), z(0.5), z(0.5)]),
  factored("complex pair", [z(1), z(-0.5, Math.sqrt(7) / 2), z(-0.5, -Math.sqrt(7) / 2)]),
  factored("negative unique real", [z(-2), z(1, 2), z(1, -2)]),
  factored("shifted complex pair", [z(8), z(3, 4), z(3, -4)]),
  factored("zero with imaginary pair", [z(0), z(0, 2), z(0, -2)]),
  { name: "pure cubic positive large", coefficients: [1, 0, 0, -1e9], roots: [z(1000), z(-500, 500 * Math.sqrt(3)), z(-500, -500 * Math.sqrt(3))] },
  { name: "pure cubic negative large", coefficients: [1, 0, 0, 1e9], roots: [z(-1000), z(500, 500 * Math.sqrt(3)), z(500, -500 * Math.sqrt(3))] },
  { name: "pure cubic small", coefficients: [1, 0, 0, -1e-9], roots: [z(0.001), z(-0.0005, 0.0005 * Math.sqrt(3)), z(-0.0005, -0.0005 * Math.sqrt(3))] },
  factored("quadratic real", [z(1), z(2)]),
  factored("quadratic repeated", [z(-3), z(-3)]),
  factored("quadratic zero pair", [z(0), z(0)]),
  factored("quadratic one zero", [z(0), z(9)]),
  factored("quadratic complex", [z(0, 1), z(0, -1)]),
  factored("quadratic negative scale complex", [z(2, 3), z(2, -3)], -4),
  factored("quadratic negative real", [z(-1), z(-2)], -3),
  factored("quadratic cancellation positive", [z(1e8), z(1e-8)], 1, 1e-10),
  factored("quadratic cancellation negative", [z(-1e8), z(-1e-8)], 1, 1e-10),
  factored("linear", [z(2)]),
  factored("linear zero", [z(0)]),
  factored("linear negative scale", [z(-7)], -8),
  { name: "constant nonzero", coefficients: [0, 0, 0, 1], roots: [], count: 0 },
  { name: "constant negative", coefficients: [0, 0, 0, -1e90], roots: [], count: 0 },
  { name: "identity", coefficients: [0, 0, 0, 0], roots: [], count: -1 },
];
for (const scale of [2, -3, 1e-12, 1e12, 1e-60, 1e60, 1e-90, 1e90]) {
  cases.push(factored(`common cubic scale ${scale}`, [z(1), z(2), z(3)], scale));
  cases.push(factored(`common quadratic scale ${scale}`, [z(1), z(2)], scale));
}
// Near-cancellation of u+v when P>0 and Q≈0: the expected tiny root
// is known in advance from factors, not from numerical Cardano.
for (const t of [1e-6, -1e-6, 1e-12, -1e-12]) {
  const h = Math.sqrt(1 + 0.75 * t * t);
  cases.push(factored(`Cardano sum cancellation ${t}`, [z(t), z(-t / 2, h), z(-t / 2, -h)], 1, 2e-10));
}
// Dominant-term selection with P<0 and |Q| large: smaller radicand is
// near zero, so subtracting two independently evaluated cube roots is bad.
cases.push(factored("dominant term cancellation", [z(-10000), z(5000, Math.sqrt(75000001)), z(5000, -Math.sqrt(75000001))], 1, 2e-7));
cases.push(factored("separated real roots", [z(-100), z(0.1), z(25)], 1, 2e-7));
cases.push(factored("resolved near double", [z(1), z(1.0001), z(-2.0001)], 1, 2e-7));

function close(actual: number, expected: number, tolerance: number, label: string) {
  assert.ok(Number.isFinite(actual), `${label}: not finite`);
  assert.ok(Math.abs(actual - expected) <= tolerance * Math.max(1, Math.abs(expected)), `${label}: ${actual} ≠ ${expected}`);
}
function checkRoots(c: Case, actual: Z[]) {
  const remaining = [...actual];
  for (const root of c.roots) {
    const index = remaining.reduce((best, item, j) => abs(add(item, neg(root))) < abs(add(remaining[best], neg(root))) ? j : best, 0);
    const item = remaining.splice(index, 1)[0];
    assert.ok(item, `${c.name}: missing root`);
    close(item.re, root.re, c.tolerance ?? 2e-7, `${c.name} Re`);
    close(item.im, root.im, c.tolerance ?? 2e-7, `${c.name} Im`);
    metrics.maximumScaledRootError = Math.max(metrics.maximumScaledRootError, abs(add(item, neg(root))) / Math.max(1, abs(root)));
    // Tiny nonzero real roots require relative accuracy, not a permissive
    // absolute tolerance that would wrongly accept zero.
    if (root.im === 0 && root.re !== 0 && Math.abs(root.re) < 1e-5) {
      assert.ok(Math.abs((item.re - root.re) / root.re) < 1e-6, `${c.name}: lost tiny root`);
    }
  }
  assert.equal(remaining.length, 0, "extra roots");
  const degree = c.roots.length;
  if (!degree) return;
  const p = c.coefficients.slice(3 - degree).map(v => v / c.coefficients[3 - degree]);
  for (const root of actual) {
    let value = z(p[0]);
    let denominator = Math.abs(p[0]);
    for (const coefficient of p.slice(1)) {
      value = add(mul(value, root), z(coefficient));
      // Normwise residual: evaluate |coefficients| at max(1,|x|).
      // Dividing by |x| at an exact zero root wrongly reports residual 1
      // for an otherwise harmless trig roundoff of ~10^-16.
      denominator = denominator * Math.max(1, abs(root)) + Math.abs(coefficient);
    }
    const residual = abs(value) / Math.max(denominator, 1e-300);
    metrics.maximumScaledResidual = Math.max(metrics.maximumScaledResidual, residual);
    assert.ok(residual < (c.residualTolerance ?? 3e-8), `${c.name}: relative polynomial residual ${residual}`);
  }
  // Every elementary symmetric sum must satisfy Viète; this additionally
  // catches duplicated/missing roots even when each residual is small.
  const rebuilt = coefficients(actual).slice(3 - degree);
  const sumMagnitudes = [1, ...Array(degree).fill(0)];
  for (const root of actual) for (let k = degree; k >= 1; k--) sumMagnitudes[k] += abs(root) * sumMagnitudes[k - 1];
  for (let j = 1; j <= degree; j++) {
    // Cancellation in the symmetric sum itself sets its attainable error.
    // Expectations stay the original factor-expanded coefficients.
    const scale = Math.max(1, Math.abs(p[j]), sumMagnitudes[j]);
    const error = Math.abs(rebuilt[j] - p[j]) / scale;
    metrics.maximumScaledVieteError = Math.max(metrics.maximumScaledVieteError, error);
    assert.ok(error < 3e-8, `${c.name} Viète coefficient ${j}: scaled error ${error}`);
  }
}
async function execute(model: ModelId, c: Case, angle: "DEG" | "RAD" | "GRA", dirty: boolean) {
  const calc = new Calculator(model);
  calc.setMode("SD"); // Program must enter COMP and restore its caller's mode.
  calc.state.display.angle = angle;
  calc.state.display.display = dirty ? "SCI" : "NORM1";
  calc.state.display.digits = 10;
  if (dirty) {
    for (const [i, key] of ["A", "B", "C", "D", "X", "Y", "M"].entries()) calc.state.variables[key] = real(D(i * 31 - 91));
    calc.state.ans = real(98765);
    calc.state.memory = real(-4567);
  }
  const saved = calc.saveProgram("P1", nativeCode, "COMP", program.nameEn);
  assert.ok(saved.ok, `${model} ${c.name} save: ${saved.error}`);
  assert.equal(calc.programInfo("P1").prompts, 4);
  assert.equal(calc.programBytesUsed(), calc.prepareProgram(program.code, "COMP").bytes);
  calc.runProgram("P1");
  let prompts = 0;
  const output: number[] = [];
  const targets: string[] = [];
  for (let steps = 0; calc.state.running; steps++) {
    assert.ok(steps < 2000, "bounded run/EXE guard");
    const waiting = calc.state.running.waiting;
    if (waiting === "prompt") {
      assert.ok(prompts < 4, "extra prompt");
      targets.push(calc.state.running.promptTarget ?? "");
      calc.setExpression(String(c.coefficients[prompts++]));
      calc.resumeRun();
    } else if (waiting === "print") {
      assert.equal(calc.state.result?.kind, "real", "COMP scalar component");
      if (calc.state.result?.kind === "real") output.push(calc.state.result.value.toNumber());
      calc.resumeRun();
    } else await new Promise(resolve => setTimeout(resolve, 0));
  }
  assert.equal(calc.state.error, null, `${model} ${c.name}: ${calc.state.error}`);
  assert.equal(calc.state.programStatus, "completed");
  assert.equal(calc.state.running, null);
  assert.equal(calc.state.mode, "SD", "caller mode restored");
  assert.equal(calc.state.display.angle, "DEG", "native Deg sets and retains angle");
  assert.equal(prompts, 4);
  assert.deepEqual(targets, ["A", "B", "C", "D"]);
  assert.equal(output[0], c.count ?? c.roots.length, "root count / constant sentinel");
  assert.equal(output.length, 1 + 2 * c.roots.length, "exact pause/output count");
  const roots: Z[] = [];
  for (let i = 1; i < output.length; i += 2) roots.push(z(output[i], output[i + 1]));
  checkRoots(c, roots);
  return output;
}

async function main() {
  let checks = 0;
  let failures = 0;
  const capacities: Record<string, number> = {};
  for (const model of ["fx-3650PII", "fx-50FHII"] as ModelId[]) {
    // This is a native-function probe, NOT a truncated cubic replacement.
    // The 3650 must still refuse the oversized complete program below.
    const native = new Calculator(model);
    native.state.display.angle = "GRA";
    assert.ok(native.saveProgram("P1", "Deg:∛(-8)◢:cos⁻¹(0)◢:cos(120)◢", "COMP").ok);
    native.runProgram("P1");
    for (const expected of [-2, 90, -0.5]) {
      assert.equal(native.state.running?.waiting, "print");
      assert.equal(native.state.result?.kind, "real");
      if (native.state.result?.kind === "real") close(native.state.result.value.toNumber(), expected, 1e-12, `${model} native function`);
      native.resumeRun();
    }
    assert.equal(native.state.programStatus, "completed");
    assert.equal(native.state.error, null);
    assert.equal(native.state.display.angle, "DEG");
    checks++;
    const calc = new Calculator(model);
    const prepared = calc.prepareProgram(program.code, "COMP");
    capacities[model] = prepared.bytes;
    assert.equal(calc.prepareProgram(nativeCode, "COMP").bytes, prepared.bytes, "colon canonicalization has no hidden capacity discount");
    assert.ok(prepared.bytes <= 680, "hard 680 B limit");
    assert.equal(prepared.prompts, 4);
    const vars = new Set(prepared.tokens.filter(t => t.type === "var").map(t => t.id));
    assert.ok([...vars].every(v => ["A", "B", "C", "D", "X", "Y", "M"].includes(v ?? "")), "only seven native variables");
    const functions = new Set(prepared.tokens.filter(t => t.type === "func").map(t => t.id));
    assert.ok([...functions].every(f => ["abs", "sqrt", "cbrt", "acos", "cos"].includes(f ?? "")), "only handbook-supported native functions, no custom hooks");
    const save = calc.saveProgram("P1", program.code, "COMP");
    const fits = prepared.bytes <= (model === "fx-3650PII" ? 390 : 680);
    assert.equal(save.ok, fits, "actual save honors shared capacity");
    if (!fits) {
      assert.match(save.error ?? "", /容量/);
      assert.equal(calc.state.programSlots.P1.code, "", "no capacity bypass or partial save");
      console.log(`CAPACITY ${model}: ${prepared.bytes} B; full program cannot be saved (${save.error})`);
      checks++;
      continue;
    }
    // Also check remaining shared memory, rather than pretending every slot
    // has its own 390/680 byte allowance.
    const filler = "1:".repeat(Math.floor(((model === "fx-3650PII" ? 390 : 680) - prepared.bytes) / 2) + 1) + "1";
    const shared = new Calculator(model);
    assert.ok(shared.saveProgram("P2", filler, "COMP").ok);
    assert.equal(shared.saveProgram("P1", program.code, "COMP").ok, false, "shared capacity enforcement");
    shared.deleteProgram("P2");
    for (const c of cases) {
      for (const angle of ["DEG", "RAD", "GRA"] as const) {
        for (const dirty of [false, true]) {
          try { await execute(model, c, angle, dirty); checks++; }
          catch (error) { failures++; console.error("FAIL", model, c.name, angle, dirty, error); }
        }
      }
    }
    // The public sample has a documented order; do not replace expected
    // with observed output from a former bounded one-root contract.
    const sample = await execute(model, cases[0], "GRA", true);
    assert.deepEqual(sample.map(n => Math.round(n)), [3, 3, 0, 1, 0, 2, 0]);
    checks++;
  }
  const bounded = new Calculator("fx-3650PII");
  bounded.setExpression("1e99×10"); bounded.evaluate();
  assert.equal(bounded.state.error, "Math ERROR", "normal <1e100 bound must remain intact");
  checks++;
  console.log(JSON.stringify({ cases: cases.length, capacities, checks, failures, metrics }, null, 2));
  if (failures) process.exitCode = 1;
}
main().catch(error => { console.error(error); process.exitCode = 1; });

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PROGRAMS, programCompatibility, programFits, programCanonicalCode, type ProgramModel } from "../shared/programs";
import { tokenize } from "../client/src/engine/tokenizer";
import { parseProgramTokens } from "../client/src/engine/program/parser";
import { runProgram } from "../client/src/engine/program/runner";
import { estimateTokenBytes } from "../client/src/engine/program/bytecode";
import { real, type EvalContext, type Scalar } from "../client/src/engine/types";
import { defaultDisplay } from "../client/src/engine/numeric";

// Finite current-task regressions; no browser, Git, research, source rewriting,
// global precision change, or model grammar bypass. Outputs are artifacts only.
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outDir = process.env.LIBRARY_REGRESSION_DIR ?? path.join(root, "artifacts/library-regression");
fs.mkdirSync(outDir, { recursive: true });
const frozenIds = JSON.parse(fs.readFileSync(path.join(root, "scripts/fixtures/library-ids.json"), "utf8")) as string[];
const models: ProgramModel[] = ["fx-50FHII", "fx-3650PII"];
const program = (id: string) => { const p = PROGRAMS.find(p => p.id === id); if (!p) throw Error(`Missing ${id}`); return p; };
const scalarText = (v: Scalar) => v.kind === "real" ? v.value.toString() : `${v.re}+${v.im}i`;
type Case = { name: string; id: string; inputs: number[]; expected?: (string | number)[]; error?: string; rtol?: number; atol?: number; angle?: EvalContext["angle"]; random?: number[]; code?: string; onlyModel?: ProgramModel; validate?: (v: number[]) => boolean };
type Row = { name: string; id: string; model: ProgramModel; pass: boolean; outputs: string[]; error?: string; done: boolean; consumed: number; prompts: string[]; steps: number; expected?: (string | number)[]; expectedError?: string; angleAfter: string; displayAfter: string };
function execute(c: Case, model: ProgramModel, dirty = true): Row {
  const p = program(c.id), code = c.code ?? p.code;
  const ctx: EvalContext = {
    model, variables: Object.fromEntries(["A", "B", "C", "D", "X", "Y", "M", ...(model === "fx-50FHII" ? ["E", "F"] : [])].map((v, i) => [v, real(dirty ? -31.25 * (i + 1) : 0)])),
    ans: real(dirty ? 812345 : 0), angle: c.angle ?? "DEG", mode: "COMP", base: "DEC", display: defaultDisplay(), random: () => 0.5, program: true,
  };
  ctx.display!.angle = ctx.angle;
  let randomIndex = 0;
  ctx.random = () => c.random?.[Math.min(randomIndex++, c.random.length - 1)] ?? 0.5;
  const row: Row = { name: c.name, id: c.id, model, pass: false, outputs: [], done: false, consumed: 0, prompts: [], steps: 0, expected: c.expected, expectedError: c.error, angleAfter: ctx.angle, displayAfter: ctx.display!.display };
  let gen: ReturnType<typeof runProgram> | undefined;
  try {
    const statements = parseProgramTokens(tokenize(code, { program: true }), { model, mode: "COMP", implicitMultiplication: model === "fx-3650PII" ? "high" : "same" });
    gen = runProgram(statements, ctx);
    let next = gen.next(), events = 0;
    while (!next.done) {
      if (++events > 20000) throw Error("REGRESSION_EVENT_CAP");
      const ev = next.value;
      if (ev.type === "prompt") {
        row.prompts.push(ev.target ?? "?");
        if (row.consumed >= c.inputs.length) throw Error("REGRESSION_INPUT_EXHAUSTED");
        next = gen.next(real(c.inputs[row.consumed++]));
      } else if (ev.type === "print") {
        row.outputs.push(scalarText(ev.value)); next = gen.next();
      } else if (ev.type === "tick") {
        row.steps = ev.steps;
        if (ev.steps > 150000) throw Error("REGRESSION_STEP_CAP");
        next = gen.next();
      } else if (ev.type === "error") {
        row.error = ev.message; row.steps = ev.steps ?? row.steps; break;
      } else {
        row.done = true; row.steps = ev.steps ?? row.steps;
        // New runner terminal results travel through done, not a synthetic print.
        // Explicit output is authoritative; never append hidden lastValue.
        if (row.outputs.length === 0 && ev.value) row.outputs.push(scalarText(ev.value));
        next = gen.next();
      }
    }
  } catch (e) { row.error = e instanceof Error && "code" in e ? String(e.code) : e instanceof Error ? e.message : String(e); }
  finally { gen?.return(); }
  row.angleAfter = ctx.angle; row.displayAfter = ctx.display?.display ?? "none";
  if (c.error) row.pass = row.error === c.error && !row.done && (!c.expected || nearOutputs(row.outputs, c));
  else row.pass = !row.error && row.done && row.consumed === c.inputs.length && (c.validate ? c.validate(row.outputs.map(Number)) : nearOutputs(row.outputs, c));
  return row;
}
function nearOutputs(actual: string[], c: Case): boolean {
  if (!c.expected || actual.length !== c.expected.length) return false;
  return actual.every((v, i) => {
    const a = Number(v), e = Number(c.expected![i]);
    return Number.isFinite(a) && Math.abs(a - e) <= (c.atol ?? 1e-10) + (c.rtol ?? 1e-8) * Math.abs(e);
  });
}
const cases: Case[] = [];
function add(id: string, name: string, inputs: number[], expected: (string | number)[], extra: Partial<Case> = {}) { cases.push({ id, name, inputs, expected, ...extra }); }
function err(id: string, name: string, inputs: number[], expected: (string | number)[] = [], extra: Partial<Case> = {}) { cases.push({ id, name, inputs, expected, error: "Math ERROR", ...extra }); }
for (const p of PROGRAMS) {
  add(p.id, "library-sample", p.test.inputs, p.test.expected, { rtol: p.test.tolerance ?? 1e-6 });
}
// Frozen audit counterexamples, not freshly researched independent items.
for (const [y, m, d] of [[2023,3,1],[1900,3,1],[2100,3,1],[2024,3,1],[2000,3,1],[2400,12,31],[1,3,1],[9999,12,31]]) {
  const date = new Date(Date.UTC(2000, m - 1, d)); date.setUTCFullYear(y);
  const first = new Date(Date.UTC(2000, 0, 1)); first.setUTCFullYear(y);
  add("dat-doy", `Gregorian-${y}-${m}-${d}`, [y,m,d], [Math.round((date.getTime()-first.getTime())/86400000)+1], { atol: 0, rtol: 0 });
  add("dat-dow", `weekday-${y}-${m}-${d}`, [y,m,d], [(date.getUTCDay()+1)%7], { atol: 0, rtol: 0 });
  add("dat-leap", `leap-${y}`, [y], [Number(y%400===0 || (y%4===0 && y%100!==0))], { atol: 0, rtol: 0 });
}
add("web-normal", "negative-tails", [-1], [.341344741,.841344741,.158655259], { atol: 1e-7, rtol: 0 });
add("web-normal", "negative-zero", [0], [0,.5,.5], { atol: 1e-7, rtol: 0 });
for (const n of [1,6,7,15,17,18,22,24,26,29,34,35,36,100]) {
  for (const a of [1,-1,0]) add("calc-trapezoid", `integer-index-${a}-${n}`, [a,n], [a**3*(2*n*n+1)/(6*n*n)], { rtol: 1e-11 });
}
add("fin-loan", "zero-rate", [100000,0,30], [100000/360]);
add("fin-loan", "zero-rate-short", [12000,0,1], [1000]);
add("fin-loan", "zero-rate-zero-principal", [0,0,30], [0]);
add("sta-mean", "large-offset-unit-variance", [3,100000001,100000002,100000003], [100000002,1], { rtol: 1e-11 });
add("sta-mean", "constant-large", [3,100000000,100000000,100000000], [100000000,0]);
add("sta-reg", "large-offset-cancellation", [3,100000001,2,100000002,4,100000003,6,2,4,6], [2,-200000000,1], { rtol: 1e-11 });
add("sta-reg", "large-offset-perfect", [3,10000001,20000002,10000002,20000004,10000003,20000006,20000002,20000004,20000006], [2,0,1], { rtol: 1e-11 });
err("sta-reg", "constant-y-r-undefined", [3,0,5,1,5,2,5,5,5,5], [0,5]);
err("sta-reg", "constant-x-slope-undefined", [3,2,1,2,2,2,3]);
add("web-combine-sd", "common-large-mean", [0,3,100000000,1,3,100000000,1,0], [100000000,1]);
add("web-combine-sd", "between-group-large-offset", [0,2,100000000,0,2,100000002,0,0], [100000001,1]);
add("web-combine-sd", "sample-between-groups", [1,2,100000000,0,2,100000002,0,0], [100000001,Math.sqrt(4/3)]);
add("web-triangle-area", "translated-unit-right-triangle", [100000000,100000000,100000001,100000000,100000000,100000001], [.5], { atol: 0, rtol: 0 });
add("web-triangle-area", "translated-reversed-winding", [100000000,100000000,100000000,100000001,100000001,100000000], [.5], { atol: 0, rtol: 0 });
add("eq-linear2", "seven-variable-pivot", [1,1,3,2,-1,0], [1,2]);
add("web-det3", "seven-variable-identity", [1,0,0,0,1,0,0,0,1], [1]);
add("web-det3", "singular", [1,2,3,2,4,6,3,6,9], [0]);
for (const b of [1e8,-1e8]) add("eq-quadratic", `stable-small-root-${b}`, [1,b,1], [b*b-4, b>0 ? -1e-8 : 1e8, b>0 ? -1e8 : 1e-8], { rtol: 1e-7, atol: 1e-18 });
add("eq-quadratic", "zero-q", [1,0,0], [0,0,0]);
err("eq-quadratic", "zero-leading-coefficient", [0,0,0]);
add("tri-cosine", "tiny-angle-half-angle", [1,1,1e-6], [2*Math.sin(1e-6*Math.PI/360)], { atol: 1e-18, rtol: 1e-8, angle: "RAD" });
add("geo-heron", "skinny-valid-triangle", [1,1,1e-10], [5e-11], { atol: 1e-20, rtol: 1e-8 });
add("alg-gp", "zero-r-first-term", [2,0,1], [2,2]);
add("alg-gp", "unit-r", [2,1,4], [2,8]);
add("alg-gp", "zero-r-later-term", [2,0,4], [0,2]);
for (const [n,k,p,e] of [[0,0,0,1],[0,0,1,1],[5,0,0,1],[5,1,0,0],[5,5,1,1],[5,4,1,0],[69,0,.5,2**-69]]) add("sta-binomial", `endpoint-${n}-${k}-${p}`, [n,k,p], [e], { rtol: 1e-8, atol: 1e-30 });
err("sta-binomial", "factorial-70-model-domain", [70,35,.5], [], { onlyModel: "fx-3650PII" });
for (const [a,b] of [[0,0],[27,0],[-27,2],[1e-18,1],[1e-60,1]]) add("calc-newton", `residual-root-${a}`, [a,b], [Math.cbrt(a)], { rtol: 1e-8, atol: a===0 ? 0 : 1e-35 });
add("calc-derivative", "h-not-overwritten", [.1,2], [12.01], { rtol: 1e-11 });
err("calc-derivative", "zero-h-rejected", [0,2]);
err("calc-derivative", "unresolvable-h-rejected", [.001,1e14]);
add("calc-bisect", "exact-hit-without-stop", [8,0,4], [2]);
add("nth-gcd", "previous-watchdog-neighbours", [66666,66667], [1], { atol: 0, rtol: 0 });
add("nth-gcd", "zero-input", [0,25], [25], { atol: 0, rtol: 0 });
add("nth-lcm", "previous-watchdog-neighbours", [66666,66667], [66666*66667], { atol: 0, rtol: 0 });
for (const [n,e] of [[1,0],[2,1],[4,0],[99991,1],[199982,0]]) add("nth-prime", `binary-remainder-${n}`, [n], [e], { atol: 0, rtol: 0 });
add("nth-factor", "previous-watchdog-prime", [99991], [99991]);
add("nth-factor", "remaining-prime-shortcut", [199982], [2,99991]);
add("nth-reverse", "ten-digits", [1234567890], [987654321], { atol: 0, rtol: 0 });
err("nth-reverse", "sixteen-digit-rejected", [1234567890123456]);
err("nth-reverse", "fraction-rejected", [123.5]);
add("fun-guess", "portable-ran-lower", [1], [0], { random: [0] });
add("fun-guess", "portable-ran-upper", [100], [0], { random: [.999] });
add("fun-dice", "rejection-then-first", [], [1], { random: [.999,0] });
for (const [u,e] of [[0,1],[.165,1],[.166,2],[.331,2],[.332,3],[.497,3],[.498,4],[.663,4],[.664,5],[.829,5],[.830,6],[.995,6]]) add("fun-dice", `finite-Ran-boundary-${u}`, [], [e], { random:[u], atol:0, rtol:0 });
add("geo-cone", "documented-cylinder-removal", [3,4], [Math.PI*9*4], { code: program("geo-cone").code.replace("÷3", ""), rtol:1e-12 });
add("web-simpson", "documented-x-squared-sample", [1,2,10], [7/3], { code: program("web-simpson").code.replace("ln(A+XD)", "(A+XD)²"), angle:"RAD", rtol:1e-12 });
for (const [name,coeff] of [["newton-cycle",[1,0,-2,2]],["triple-zero",[1,0,0,0]],["triple-one",[1,-3,3,-1]],["large-root",[1,0,0,-1e18]]] as [string,number[]][]) {
  cases.push({ name, id:"eq-cubic-full", inputs:coeff, validate: v => {
    if (v.length!==7 || v[0]!==3 || !v.every(Number.isFinite)) return false;
    const [a,b,c,d]=coeff;
    const roots=[1,3,5].map(i=>({re:v[i],im:v[i+1]}));
    const residuals=roots.every(({re:x,im:y})=>{
      const re=a*(x*x*x-3*x*y*y)+b*(x*x-y*y)+c*x+d;
      const im=a*(3*x*x*y-y*y*y)+2*b*x*y+c*y;
      const r=Math.hypot(x,y), scale=Math.abs(a)*r**3+Math.abs(b)*r*r+Math.abs(c)*r+Math.abs(d);
      return Math.hypot(re,im)<=1e-9*Math.max(scale,1);
    });
    return residuals && Math.abs(roots.reduce((s,z)=>s+z.re,0)+b/a)<=1e-9*Math.max(1,Math.abs(b/a));
  }});
}
add("eq-cubic-full", "quadratic-degree-reduction", [0,1,-3,2], [2,2,0,1,0]);
add("date-shift", "century-negative-shift", [2100,3,1,-1], [2100,2,28,6,59,0,307], {atol:0,rtol:0});
err("date-shift", "invalid-Feb30-not-normalized", [2024,2,30,0]);
// Numeric-agent dependencies, deliberately reported distinctly from library algorithms.
err("geo-cone", "model-intermediate-overflow", [6e49,1], [], { onlyModel:"fx-3650PII" });
err("fin-loan", "model-power-overflow", [100000,1200,30], [], { onlyModel:"fx-3650PII" });

const syntax = PROGRAMS.flatMap(p => models.map(model => {
  const tokens=tokenize(p.code,{program:true}), bytes=estimateTokenBytes(tokens);
  let parseError: string|undefined;
  try { parseProgramTokens(tokens,{model,mode:"COMP",implicitMultiplication:model==="fx-3650PII"?"high":"same"}); }
  catch(e) { parseError=e instanceof Error?e.message:String(e); }
  const variables=[...new Set(tokens.filter(t=>t.type==="var").map(t=>t.id))];
  const unsupported=programCompatibility(p,model)==="unsupported";
  return { id:p.id,model,status:p.status,compatibility:programCompatibility(p,model),estimatedBytes:bytes,capacityFitsEstimateOnly:programFits(p,bytes,model),variables,parseError,pass:unsupported?!!parseError:!parseError,canonicalEstimatedBytes:estimateTokenBytes(tokenize(programCanonicalCode(p),{program:true})) };
}));
const invariant = PROGRAMS.length===55 && frozenIds.join("|")===PROGRAMS.map(p=>p.id).join("|") && new Set(PROGRAMS.map(p=>p.id)).size===55;
const rows: Row[]=[];
for (const c of cases) for(const model of models) if(!c.onlyModel || c.onlyModel===model) rows.push(execute(c,model));
// Cold memory plus GRA setup on critical repaired programs checks accidental state dependence.
for(const id of ["dat-doy","dat-dow","sta-mean","sta-reg","web-combine-sd","web-triangle-area","calc-trapezoid","tri-cosine","web-simpson"]) {
  const p=program(id); for(const model of models) rows.push(execute({id,name:"cold-GRA-sample",inputs:p.test.inputs,expected:p.test.expected,angle:id==="web-simpson"||id==="tri-cosine"?"GRA":"DEG",rtol:p.test.tolerance??1e-6},model,false));
}
const failed=rows.filter(r=>!r.pass), syntaxFailed=syntax.filter(r=>!r.pass);
const summary={ invariant,programs:PROGRAMS.length,cases:cases.length,executions:rows.length,passed:rows.length-failed.length,failed:failed.length,syntaxChecks:syntax.length,syntaxFailed:syntaxFailed.length,experimental:PROGRAMS.filter(p=>p.status==="experimental").map(p=>p.id),capacityBlocked:syntax.filter(r=>!r.capacityFitsEstimateOnly).map(r=>`${r.model}/${r.id}: ${r.estimatedBytes} B`),hardwareVerified:false,precisionPolicy:"unchanged 15-significant-digit engine; no global precision changes",allCapacityNumbersEstimated:true };
fs.writeFileSync(path.join(outDir,"library-regression-results.json"),JSON.stringify({summary,syntax,rows},null,2)+"\n");
console.log(JSON.stringify(summary,null,2));
for(const row of [...syntaxFailed,...failed]) console.log("FAIL "+JSON.stringify(row));
fs.writeFileSync(path.join(outDir,"library-regression-summary.md"),"# Library generic-engine regression\n\n```json\n"+JSON.stringify(summary,null,2)+"\n```\n\nMathematical execution and model syntax are checked separately from storage. Date shift and full cubic use native seven-variable source but exceed the 3650 shared capacity; only the capacity-respecting model pipeline certifies that save refusal. No hardware certification.\n\n"+failed.map(r=>`- FAIL ${r.model} ${r.id} ${r.name}: ${r.error??r.outputs.join(", ")}`).join("\n")+"\n");
if(!invariant || failed.length || syntaxFailed.length) process.exitCode=1;

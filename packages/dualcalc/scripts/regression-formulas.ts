import assert from "node:assert/strict";
import { Calculator } from "../client/src/engine/calculator";
import { FORMULAS } from "../client/src/data/formulas";
import { CONSTANTS } from "../client/src/data/constants";
import { buildLcdView } from "../client/src/components/calculator/Display";
import { tokensToText } from "../client/src/engine/tokenizer";
let checks = 0;
const check = (name: string, fn: () => void) => { try { fn(); checks++; console.log("PASS", name); } catch (e) { console.error("FAIL", name, e); process.exitCode = 1; } };
const press = (c: Calculator, ...keys: string[]) => keys.forEach(k => c.press(k));
const start = (c: Calculator, id: number) => press(c, "fmla", ...String(id).padStart(2, "0").split(""));
const submit = (c: Calculator, ...values: number[]) => values.forEach(x => { c.setExpression(String(x)); c.press("exe"); });
const result = (c: Calculator) => c.state.result?.kind === "real" ? c.state.result.value.toNumber() : NaN;
const near = (a: number, b: number, tol = 1e-10) => assert.ok(Number.isFinite(a) && Math.abs(a - b) <= tol * Math.max(1, Math.abs(b)), `${a} != ${b}`);
const g = Number(CONSTANTS.find(x => x.id === 35)!.value), gasR = Number(CONSTANTS.find(x => x.id === 27)!.value);
const cases: [number, number[], number][] = [
  [1,[1,-3,2],2], [2,[3,4,60],Math.sqrt(13)], [3,[8,5,5],12],
  [4,[1],0.8413447460685429], [5,[1],0.3413447460685429],
  [6,[1e-6,1e-6,.1],1e-12/(4*Math.PI*Number(CONSTANTS[31].value)*.01)],
  [7,[1.7e-8,1,1e-6],.017], [8,[2,1,.5,90],1], [9,[5,1e-6,1000,.001],5/Math.E],
  [10,[1,10],20], [11,[100,50,.1,1e-6],Math.hypot(100,10*Math.PI-10000/Math.PI)],
  [12,[100,50,.1,1e-6],1/Math.hypot(.01,Math.PI/10000-1/(10*Math.PI))],
  [13,[.1,1e-6],1/(2*Math.PI*Math.sqrt(1e-7))], [14,[3,2],6+2*g],
  [15,[1],2*Math.PI/Math.sqrt(g)], [16,[1,10],2*Math.PI/Math.sqrt(10)],
  [17,[440,340,34,20],440*320/306], [18,[1,293,.024],gasR*293/.024],
  [19,[2,3,2],9], [20,[10,.1],.05], [21,[2,3,1000,100],2+.1+3*g],
  [22,[100,2,30,0],50*Math.sqrt(3)], [23,[100,2,30,0],150],
];
for (const [id, values, expected] of cases) check(`comparison formula ${id} principal LCD`, () => {
  const c = new Calculator("fx-50FHII"); start(c,id); submit(c,...values);
  assert.equal(c.state.error,null); assert.ok(c.state.formulaRun?.completed); near(result(c),expected);
  assert.match(buildLcdView(c).line1,/FMLA/);
});
for (const f of FORMULAS) check(`comparison formula ${f.id} invalid domain`, () => {
  const c=new Calculator("fx-50FHII"); start(c,f.id);
  const values=f.inputs.map(() => 0); if(f.id===4 || f.id===5) values[0]=-1;
  submit(c,...values); assert.equal(c.state.error,"Math ERROR"); assert.ok(!c.state.formulaRun?.completed);
});
check("Formula No scrolling begins separately; DOWN three selects 03", () => {
  const c=new Calculator("fx-50FHII");press(c,"fmla","down","down","down","exe"); assert.equal(c.state.formulaRun?.formula.id,3);
});
check("EXE restart and retained blank inputs", () => {
  const c=new Calculator("fx-50FHII");start(c,3);submit(c,8,5,5);near(result(c),12);
  press(c,"exe"); assert.equal(c.state.formulaRun?.index,0);assert.equal(buildLcdView(c).line2,"8");
  press(c,"exe","exe","exe");near(result(c),12);assert.ok(c.state.formulaRun?.completed);
});
check("dedicated same-named formula variables; no ordinary register overwrite", () => {
  const c=new Calculator("fx-50FHII");start(c,3);submit(c,8,5,5);start(c,2);
  assert.equal(buildLcdView(c).line2,"5");press(c,"exe","exe");submit(c,60);near(result(c),5);
  assert.equal(c.state.variables.A.kind==="real" && c.state.variables.A.value.toNumber(),0);
});
check("LOOK scroll and shifted EXIT preserve partially typed input", () => {
  const c=new Calculator("fx-50FHII");start(c,3);press(c,"8","shift","fmla");
  assert.equal(c.state.error,null);const before=buildLcdView(c).line1;
  press(c,"right","right");assert.notEqual(buildLcdView(c).line1,before);press(c,"1");
  assert.equal(tokensToText(c.state.tokens),"8");press(c,"shift","prog");assert.equal(c.state.formulaRun?.lookOffset,undefined);
  assert.equal(tokensToText(c.state.tokens),"8");press(c,"exe");assert.equal(c.state.formulaMemory.a,8);
  press(c,"shift","fmla","ac");assert.ok(c.state.formulaRun);assert.equal(c.state.formulaRun?.lookOffset,undefined);
});
check("mode and memory clear remove formula memory", () => {
  const c=new Calculator("fx-50FHII");start(c,3);submit(c,8,5,5);c.setMode("CMPLX");assert.deepEqual(c.state.formulaMemory,{});
  c.setMode("COMP");start(c,3);assert.equal(buildLcdView(c).line2,"0");submit(c,8,5,5);
  press(c,"shift","9","1","exe");assert.deepEqual(c.state.formulaMemory,{});assert.equal(c.state.formulaRun,null);
});
check("invalid formula AC actually clears error; valid rerun", () => {
  const c=new Calculator("fx-50FHII");start(c,3);submit(c,0,0,0);assert.equal(c.state.error,"Math ERROR");press(c,"ac");
  assert.equal(c.state.error,null);assert.equal(c.state.formulaRun,null);start(c,3);submit(c,8,5,5);near(result(c),12);
});
check("formula expressions auto-close parentheses", () => {
  const c=new Calculator("fx-50FHII");start(c,3);c.setExpression("sqrt(64");press(c,"exe");submit(c,5,5);near(result(c),12);
});
check("website second-root navigation updates LCD and Ans", () => {
  const c=new Calculator("fx-50FHII");start(c,1);submit(c,1,-3,2);c.selectFormulaOutput(1);near(result(c),1);
  assert.equal(c.state.ans.kind==="real" && c.state.ans.value.toNumber(),1);press(c,"exe");assert.equal(c.state.formulaRun?.index,0);
});
check("new calculation leaves completed formula; 3650 still gets derivative", () => {
  const c=new Calculator("fx-50FHII");start(c,3);submit(c,8,5,5);press(c,"add","2","exe");near(result(c),14);assert.equal(c.state.formulaRun,null);
  c.setModel("fx-3650PII");press(c,"shift","fmla");assert.match(tokensToText(c.state.tokens),/d\/dx/);assert.deepEqual(c.state.formulaMemory,{});
});
console.log(`Formula regression: ${checks} successful checks; comparison-source software behavior, not exact hardware certification.`);

import assert from "node:assert/strict";
import { Calculator } from "../client/src/engine/calculator";
import { CONSTANTS } from "../client/src/data/constants";
import { FORMULAS } from "../client/src/data/formulas";
import type { ModelId } from "../client/src/engine/types";
let checks=0;
const test=(name:string,fn:()=>void)=>{fn();checks++;console.log('PASS',name)};
for(const model of ['fx-50FHII','fx-3650PII'] as ModelId[]){
for(let i=0;i<6;i++)test(`${model} MODE ${i+1}`,()=>{const c=new Calculator(model);c.press('mode');assert.equal(c.state.menu?.items.length,6);c.selectMenu(i);assert.equal(c.state.error,null);});
for(const type of ['fix','sci'])for(let digits=0;digits<=9;digits++)test(`${model} ${type}${digits}`,()=>{const c=new Calculator(model);c.press('shift');c.press('mode');c.selectMenu(type==='fix'?3:4);c.press(String(digits));assert.equal(c.state.display.display,type==='fix'?'FIX':'SCI');assert.equal(c.state.display.digits,digits);});
test(`${model} PRGM EDIT RUN DEL and mode-preserving draft`,()=>{const c=new Calculator(model);c.saveProgram('P1','1+2→A:A◢','COMP');c.setMode('PROG');assert.deepEqual(c.state.menu?.items.map(x=>x.label),['1:EDIT','2:RUN','3:DEL']);c.press('1');c.press('1');assert.equal(c.state.programEditor,'P1');assert.equal(c.state.programDraft,'1+2→A:A◢');c.press('ac');c.setMode('PROG');c.press('3');c.press('1');assert.equal(c.state.programSlots.P1.code,'');});
test(`${model} P-CMD accessible pages`,()=>{const c=new Calculator(model);c.openProgramEditor('P1');c.press('shift');c.press('3');const commands=c.state.menu!.items;assert.ok(commands.some(x=>x.action==='pcmd:?'));assert.ok(c.state.menu!.pages!.every(p=>p.items.length<=3));commands.forEach((item,i)=>{const d=new Calculator(model);d.openProgramEditor('P1');d.press('shift');d.press('3');d.selectMenu(i);assert.equal(d.state.programDraft.trim(),item.action.slice(5));});});
}
for(let i=0;i<CONSTANTS.length;i++)test(`50FH CONST ${i+1} atomic token`,()=>{const c=new Calculator('fx-50FHII');c.press('shift');c.press('7');c.selectMenu(i);assert.equal(c.state.tokens[0]?.type,'const');assert.equal(c.state.tokens[0]?.id,`const.${i+1}`);c.press('del');assert.equal(c.state.tokens.length,0);});
// Software coverage of the current catalogue, not exact-FH firmware certification.
for(let i=0;i<FORMULAS.length;i++)test(`50FH FMLA ${i+1} current catalogue sample`,()=>{const c=new Calculator('fx-50FHII');c.press('fmla');c.selectMenu(i);for(const input of FORMULAS[i].inputs){c.setExpression(input.defaultValue??'1');c.press('exe');}assert.equal(c.state.formulaRun,null);assert.equal(c.state.error,null);assert.ok(c.state.resultText);});
console.log(`Menu audit: ${checks} checks passed; exact fx-50FH II catalogue remains unverified.`);

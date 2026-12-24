import assert from 'node:assert/strict';
import {Calculator} from '../client/src/engine/calculator';
import {CalcError, type ModelId} from '../client/src/engine/types';
import {PROGRAMS} from '../shared/programs';
import {buildProgramHtml} from '../client/src/lib/pdf';
let passed=0;
function check(name:string,fn:()=>void){try{fn();passed++;console.log('PASS',name)}catch(e){process.exitCode=1;console.error('FAIL',name,e)}}
for(const model of ['fx-50FHII','fx-3650PII'] as ModelId[]){
 check(`${model} BASE alphanumeric source is not implicit multiplication`,()=>{
  const c=new Calculator(model);assert.ok(c.saveProgram('P1','Hex:2A+1◢','BASE').ok);assert.equal(c.programInfo('P1').error,undefined);
  c.runProgram('P1');assert.equal(c.state.error,null);assert.equal(c.state.resultText?.main,'2B');assert.equal(c.state.result?.kind==='real'&&c.state.result.value.toNumber(),43);
  c.resumeRun();assert.equal(c.state.programStatus,'completed');
 });
 check(`${model} BASE runtime changes and bare variables`,()=>{
  const c=new Calculator(model);assert.ok(c.saveProgram('P1','Dec:10→A:Hex:2A+A◢','BASE').ok);c.runProgram('P1');assert.equal(c.state.error,null);assert.equal(c.state.resultText?.main,'34');
 });
 check(`${model} physical AC uses shared new CMPLX mode`,()=>{
  const c=new Calculator(model);c.openProgramEditor('P2');c.setProgramDraftMode('CMPLX');c.setProgramDraft('2+3i');c.press('ac');
  assert.equal(c.state.programEditor,null);assert.equal(c.state.programSlots.P2.mode,'CMPLX');c.runProgram('P2');assert.equal(c.state.error,null);assert.equal(c.state.result?.kind,'complex');assert.equal(c.state.programStatus,'completed');
 });
 check(`${model} existing editor mode cannot be silently changed`,()=>{
  const c=new Calculator(model);assert.ok(c.saveProgram('P1','1','BASE').ok);c.openProgramEditor('P1');c.setProgramDraftMode('COMP');assert.equal(c.state.programDraftMode,'BASE');c.setProgramDraft('2');c.press('ac');assert.equal(c.state.programSlots.P1.mode,'BASE');
 });
}
for(const text of ['Int(2.5)','Intg(-2.5)','RanInt#(1,1)']){
 check(`3650 direct unsupported ${text} does not commit`,()=>{
  const c=new Calculator('fx-3650PII');c.setExpression('7');c.evaluate();const n=c.state.history.length;c.setExpression(text);c.evaluate();assert.equal(c.state.error,'Syntax ERROR');assert.equal(c.state.ans.kind==='real'&&c.state.ans.value.toNumber(),7);assert.equal(c.state.history.length,n);
 });
 check(`3650 Studio shared preparation rejects ${text}`,()=>{
  const c=new Calculator('fx-3650PII');assert.throws(()=>c.prepareProgram(`${text}◢`,'COMP'),e=>e instanceof CalcError&&e.code==='Syntax ERROR');
 });
}
check('3650 shared Studio preparation rejects E/F read variables',()=>{const c=new Calculator('fx-3650PII');for(const v of ['E','F'])assert.throws(()=>c.prepareProgram(`${v}+1◢`,'COMP'),CalcError)});
check('50FH unknown command evidence does not silently inherit 3650 ban',()=>{const c=new Calculator('fx-50FHII');c.setExpression('Int(2.5)');c.evaluate();assert.equal(c.state.error,null);assert.equal(c.state.result?.kind==='real'&&c.state.result.value.toNumber(),2)});
check('notes-off handbook always shows per-model evidence',()=>{
 const html=buildProgramHtml(PROGRAMS[0],100,0,2,2,{includeNotes:false,includeExample:false,includeToc:false});assert.match(html,/50FH II — 待核實/);assert.match(html,/3650P II — 手冊支持語法/);assert.match(html,/未經實機驗證/);
});
check('notes-off full-program handbook retains evidence and capacity warning',()=>{
 for(const id of ['date-shift','eq-cubic-full']){
  const p=PROGRAMS.find(p=>p.id===id)!;const bytes=new Calculator('fx-50FHII').prepareProgram(p.code,'COMP').bytes;
  const html=buildProgramHtml(p,bytes,0,2,2,{includeNotes:false,includeExample:false,includeToc:false});
  assert.match(html,/50FH II — 待核實/);assert.match(html,/3650P II — 手冊支持語法/);assert.match(html,/3650P II 超出估算/);assert.match(html,/未經實機驗證/);
 }
});
console.log(`Integration regression: ${passed} passed`);

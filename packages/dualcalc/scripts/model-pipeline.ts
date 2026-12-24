import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { Calculator } from "../client/src/engine/calculator";
import { PROGRAMS } from "../shared/programs";
import { MODELS, type ModelId } from "../client/src/engine/types";
const normalize=(s:string)=>s.replace(/−/g,"-").trim();
const rows:any[]=[];
const outDir=process.env.MODEL_PIPELINE_DIR ?? path.resolve("artifacts/model-pipeline");
async function main(){
 const original=Math.random;Math.random=()=>0.5;
 try{
 for(const model of ["fx-50FHII","fx-3650PII"] as ModelId[])for(const program of PROGRAMS){
  const c=new Calculator(model),mode=program.runMode??"COMP";
  const bytes=c.prepareProgram(program.code,mode).bytes;
  const capacity=MODELS[model].programBytes;
  const save=c.saveProgram("P1",program.code,mode,program.nameZh);
  if(bytes>capacity){
   const ok=!save.ok && /容量/.test(save.error??"") && c.state.programSlots.P1.code==="";
   rows.push({model,id:program.id,status:ok?"capacity-rejected-expected":"failed",estimatedBytes:bytes,capacity,error:save.error});
   console.log(model,program.id,ok?"EXPECTED CAPACITY REJECTION":"FAIL",bytes,capacity,save.error);continue;
  }
  if(!save.ok){rows.push({model,id:program.id,status:"failed",error:save.error});console.log(model,program.id,"UNEXPECTED SAVE REJECTION",save.error);continue;}
  let outputs:string[]=[],input=0,actions=0;
  const unsub=c.subscribe(()=>{if(c.state.running)outputs=c.state.running.output.map(o=>o.value.kind==="real"?o.value.value.toString():"complex");});
  c.runProgram("P1");const start=Date.now();
  while(c.state.running&&!c.state.error){
   if(++actions>10000||Date.now()-start>20000)throw new Error(`Harness cap ${model}/${program.id}`);
   if(c.state.running.waiting==="prompt"){assert.ok(input<program.test.inputs.length,`Unexpected prompt ${program.id}`);c.setExpression(String(program.test.inputs[input++]));c.press("exe");}
   else if(c.state.running.waiting==="print")c.press("exe");
   else await new Promise(resolve=>setTimeout(resolve,0));
  }
  unsub();
  if(!outputs.length&&c.state.result?.kind==="real")outputs=[c.state.result.value.toString()];
  const tolerance=program.test.tolerance??1e-6;
  const match=(a:string,b:string)=>{const x=Number(normalize(a)),y=Number(normalize(b));return Number.isFinite(x)&&Number.isFinite(y)?Math.abs(x-y)<=tolerance*Math.max(1,Math.abs(y)):normalize(a)===normalize(b);};
  const last=c.state.result?.kind==="real"?c.state.result.value.toString():"complex";
  const ok=!c.state.error&&c.state.programStatus==="completed"&&input===program.test.inputs.length&&outputs.length===program.test.expected.length&&outputs.every((v,i)=>match(v,program.test.expected[i]))&&match(last,outputs[outputs.length-1]);
  rows.push({model,id:program.id,status:ok?"passed-sample-and-terminal":"failed",estimatedBytes:bytes,inputsUsed:input,outputs,expected:program.test.expected,lastLCD:c.state.resultText,lastValue:last,programStatus:c.state.programStatus,error:c.state.error});
  console.log(model,program.id,ok?"PASS":"FAIL",JSON.stringify(outputs),"terminal",last,c.state.error??"");
 }
 }finally{Math.random=original;fs.mkdirSync(outDir,{recursive:true});fs.writeFileSync(path.join(outDir,"model-pipeline.json"),JSON.stringify(rows,null,2)+"\n");}
 const count=(status:string)=>rows.filter(r=>r.status===status).length;
 console.log(`MODEL PIPELINE: passed=${count("passed-sample-and-terminal")}; expected-capacity-rejected=${count("capacity-rejected-expected")}; failed=${count("failed")}`);
 console.log("Software sample/terminal and capacity coverage only; no hardware equivalence certificate.");
 if(count("failed"))process.exitCode=1;
}
main().catch(e=>{console.error(e);process.exitCode=1});

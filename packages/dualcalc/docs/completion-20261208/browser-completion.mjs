import fs from 'node:fs';
import assert from 'node:assert/strict';
import {chromium} from '/tmp/pw/node_modules/playwright-core/index.mjs';
const url=process.env.TEST_URL||'http://localhost:3000/';
const out='/home/ubuntu/DualCalc-completion-20261208';
const browser=await chromium.launch({executablePath:'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
const rows=[];
try{
 for(const viewport of [{width:1280,height:900},{width:393,height:852}]){
  const context=await browser.newContext({viewport,deviceScaleFactor:2});
  const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(String(e)));
  await page.goto(url,{waitUntil:'networkidle'});
  const key=async(...ids)=>{for(const id of ids)await page.locator(`[data-key="${id}"]`).evaluate(e=>e.click());};
  const label=()=>page.locator('canvas.real-lcd-canvas').getAttribute('aria-label');
  const record=async(id)=>{const actual=await label();rows.push({viewport,id,actual});return actual;};
  const select=page.locator('[role=group][aria-label="切換計算機型號"] button').filter({hasText:'fx-50FH II'});
  if(await select.count())await select.first().evaluate(e=>e.click());
  assert.match(await page.locator('[data-key="fmla"]').getAttribute('aria-label'),/LOOK/);
  await key('ac','fmla','down','down','down','exe','8','shift','fmla');
  const look=await record('LOOK-partial-input');assert.match(look,/03:/);
  await key('right','right','right');assert.notEqual(await record('LOOK-scroll'),look);
  await key('shift','prog');assert.match(await record('LOOK-return-input'),/8/);
  await key('exe','5','exe','5','exe');assert.match(await record('Heron-main-result'),/12/);
  await page.locator('.calc-photo').screenshot({path:`${out}/formula-LCD-${viewport.width}${process.env.TEST_URL?'-production':''}.png`});
  await key('exe');assert.match(await record('EXE-restart-default'),/8/);
  await key('exe','exe','exe');assert.match(await record('EXE-accept-defaults'),/12/);
  await key('ac','fmla','0','9','5','exe','1','exp','neg','6','exe','1','0','0','0','exe','0','dot','0','0','1','exe');
  assert.match(await record('RC-R-terminal'),/1\.839397206/);
  await key('ac','fmla','1','0','1','exe','1','0','exe');assert.match(await record('dB-main-result'),/20/);
  await key('ac','fmla','0','6','1','exp','neg','6','exe','1','exp','neg','6','exe','1','0','0','exe');
  assert.match(await record('FMLA06-scientific-LCD'),/8\.987551788/);
  const resultButton=page.getByRole('button').filter({hasText:/F.*8\.987551788×10\^−07 N/});
  assert.equal(await resultButton.count(),1);rows.push({viewport,id:'FMLA06-scientific-website-text',actual:await resultButton.textContent()});
  const model3650=page.locator('[role=group][aria-label="切換計算機型號"] button').filter({hasText:'fx-3650P II'});
  await model3650.first().evaluate(e=>e.click());
  assert.match(await page.locator('[data-key="fmla"]').getAttribute('aria-label'),/d\/dx/);
  await key('ac','1','div','2','exe','shift','sin','exe');assert.match(await record('3650-unary-Ans'),/30/);
  assert.deepEqual(errors,[]);await context.close();
 }
 fs.writeFileSync(`${out}/browser-completion${process.env.TEST_URL?'-production':''}.json`,JSON.stringify({url,rows},null,2)+'\n');
 console.log(JSON.stringify({url,checks:rows.length,rows},null,2));
}finally{await browser.close();}

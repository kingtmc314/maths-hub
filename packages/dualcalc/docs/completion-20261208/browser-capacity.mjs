import {chromium} from '/tmp/pw/node_modules/playwright-core/index.mjs';
import fs from 'node:fs';
import assert from 'node:assert/strict';
const root=process.env.TEST_URL||'http://localhost:3000/';
const out='/home/ubuntu/DualCalc-completion-20261208';
const code=fs.readFileSync('/home/ubuntu/dualcalc/shared/program-repairs/date-shift.ts','utf8').match(/code: `([\s\S]*?)`,/)[1];
const browser=await chromium.launch({executablePath:'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
try{
 const page=await browser.newPage({viewport:{width:1280,height:900}}),errors=[];
 page.on('pageerror',e=>errors.push(String(e)));
 await page.goto(root,{waitUntil:'networkidle'});
 const modelButton=name=>page.getByRole('group',{name:'切換計算機型號'}).getByRole('button',{name,exact:true});
 await modelButton('fx-50FH II').click();
 await page.goto(new URL('/studio',root).href,{waitUntil:'networkidle'});
 await page.locator('textarea').fill(code);
 await page.getByRole('button',{name:'儲存並執行',exact:true}).click();
 await page.getByText('等待輸入',{exact:true}).waitFor();
 const sourceBefore=await page.evaluate(()=>JSON.parse(localStorage.getItem('dualcalc:v1')).programSlots.P1.code);
 assert.equal(sourceBefore,code);
 await page.goto(root,{waitUntil:'networkidle'});await modelButton('fx-3650P II').click();
 const key=async id=>page.locator(`[data-key="${id}"]`).evaluate(e=>e.click());
 await key('prog');await key('1');
 const lcd=await page.locator('canvas.real-lcd-canvas').getAttribute('aria-label');assert.match(lcd,/Memory ERROR/);
 const sourceAfter=await page.evaluate(()=>JSON.parse(localStorage.getItem('dualcalc:v1')).programSlots.P1.code);assert.equal(sourceAfter,code);
 assert.deepEqual(errors,[]);
 const result={url:root,savedModel:'fx-50FHII',switchedModel:'fx-3650PII',lcd,sourceRetained:true,pageErrors:errors};
 fs.writeFileSync(`${out}/browser-capacity${process.env.TEST_URL?'-production':''}.json`,JSON.stringify(result,null,2)+'\n');
 console.log(JSON.stringify(result,null,2));
}finally{await browser.close();}

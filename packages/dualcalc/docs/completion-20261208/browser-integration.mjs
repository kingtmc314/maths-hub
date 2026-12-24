import {chromium} from '/tmp/pw/node_modules/playwright-core/index.mjs';
import fs from 'node:fs';import assert from 'node:assert/strict';
const root=process.env.TEST_URL||'http://localhost:3000/';
const browser=await chromium.launch({executablePath:'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
try{
 const page=await browser.newPage({viewport:{width:1280,height:900}});const errors=[];page.on('pageerror',e=>errors.push(String(e)));
 await page.goto(root,{waitUntil:'networkidle'});
 await page.getByRole('group',{name:'切換計算機型號'}).getByRole('button',{name:'fx-3650P II',exact:true}).click();
 const key=async(...ids)=>{for(const id of ids)await page.locator(`[data-key="${id}"]`).evaluate(e=>e.click());};
 await key('mode','6','1','2','1');
 await page.getByLabel('執行模式',{exact:false}).selectOption('CMPLX');await page.locator('textarea').fill('2+3i');await key('ac');
 const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('dualcalc:v1')).programSlots.P2);
 assert.equal(saved.mode,'CMPLX');assert.equal(saved.code,'2+3i');
 await page.goto(new URL('/studio',root).href,{waitUntil:'networkidle'});
 await page.locator('textarea').fill('1+2');await page.getByRole('button',{name:'儲存並執行',exact:true}).click();
 await page.getByText('終端結果',{exact:true}).waitFor();const terminal=await page.getByText('終端結果',{exact:true}).locator('..').textContent();assert.match(terminal,/3/);
 await page.getByRole('button',{name:/^P3/}).click();await page.getByLabel('新程式執行模式').selectOption('BASE');await page.locator('textarea').fill('Hex:2A+1◢');await page.getByRole('button',{name:'儲存並執行',exact:true}).click();
 const baseText=await page.getByText('2Bh',{exact:true}).textContent();assert.equal(baseText,'2Bh');
 await page.getByRole('button',{name:'繼續（EXE）',exact:true}).click();
 await page.getByRole('button',{name:/^P4/}).click();await page.getByLabel('新程式執行模式').selectOption('COMP');await page.locator('textarea').fill('Int(2.5)◢');await page.getByText('Syntax ERROR',{exact:true}).waitFor();
 assert.equal(await page.getByText('模擬器語法檢查通過',{exact:true}).count(),0);assert.deepEqual(errors,[]);
 const result={url:root,physicalAcMode:saved.mode,terminal,baseWebsiteOutput:baseText,unsupportedAnalysis:'Syntax ERROR',pageErrors:errors};
 fs.writeFileSync(`/home/ubuntu/DualCalc-completion-20261208/browser-integration${process.env.TEST_URL?'-production':''}.json`,JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result,null,2));
}finally{await browser.close();}

import fs from 'node:fs';
import path from 'node:path';
import {tmpdir} from 'node:os';
import http from 'node:http';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const root=fileURLToPath(new URL('.',import.meta.url));
const evidence=process.argv[2]?path.resolve(process.argv[2]):fs.mkdtempSync(path.join(tmpdir(),'ga-queue-'));
console.log('Saving browser evidence in',evidence);
fs.mkdirSync(evidence,{recursive:true});
const server=http.createServer((req,res)=>{
 const file=path.resolve(root,'.'+new URL(req.url,'http://local').pathname);
 if(!file.startsWith(root)||!fs.statSync(file,{throwIfNoEntry:false})?.isFile()){res.writeHead(404);res.end();return;}
 res.writeHead(200,{'Content-Type':file.endsWith('.mjs')?'text/javascript':file.endsWith('.json')?'application/json':file.endsWith('.html')?'text/html':'text/plain'});res.end(fs.readFileSync(file));
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
let browser;
try{
 browser=await chromium.launch({headless:true,channel:'chromium',chromiumSandbox:true});
 const page=await browser.newPage({viewport:{width:1100,height:760}}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:'+server.address().port+'/demo.html');
 const state=()=>page.locator('[data-ga-state]').textContent().then(JSON.parse);
 await page.waitForSelector('[data-job="3"]');
 const before=await state();
 await page.click('#preempt');
 const preempt=await state();assert.equal(preempt.jobs.find(j=>j.urgent).state,'done');
 const victim=preempt.jobs.find(j=>preempt.events.some(e=>e.kind==='preempt-out'&&e.job===j.id));
 assert.equal(victim.progress,before.jobs.find(j=>j.id===victim.id).progress);
 await page.screenshot({path:path.join(evidence,'preempt.jpg'),quality:85});
 await page.click('#restart');assert.deepEqual(await state(),before);
 await page.click('#tick');await page.click('#tick');
 const wait=await state();assert.equal(wait.jobs.find(j=>j.urgent).state,'left');assert.equal(wait.status,'lost');
 await page.screenshot({path:path.join(evidence,'wait.jpg'),quality:85});
 await page.locator('#patience').fill('4');
 await page.click('#tick');await page.click('#tick');
 const tuned=await state();assert.equal(tuned.status,'playing');assert.equal(tuned.jobs.find(j=>j.urgent).patience,2);
 await page.setViewportSize({width:390,height:844});
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 assert.deepEqual(errors,[]);
 fs.writeFileSync(path.join(evidence,'browser-check.json'),JSON.stringify({before,preempt,wait,tuned,errors},null,2)+'\n');
 console.log('Browser verified preempt vs wait from identical state, changed tolerance, mobile width and no page errors');
}finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}

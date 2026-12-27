import {readFileSync,writeFileSync} from 'node:fs';
import path from 'node:path';
import {openBrowser,serve,gameEntryURL} from '../../harness/core/runtime.mjs';
import {playableIdentity} from '../../harness/cli/lib/blind.mjs';
import {run} from './evaluate.mjs';

const out=path.resolve(process.argv[2]),root=path.join(out,'project');
const read=name=>JSON.parse(readFileSync(path.join(out,name)));
const manifest=read('project/ga.json');
if(playableIdentity(root,manifest).digest!==read('score.json').build) throw Error('Wrong source');
const plans=Array.from({length:729},(_,n)=>[...n.toString(3).padStart(6,'0')].map(i=>'abc'[i]).join(''));
const server=await serve(root,{scope:'game'});
const browser=await openBrowser('chromium',{manifest});
const url=gameEntryURL(server.base,manifest.entry);
const results={},prefixes=new Map();
let index=0;
async function worker() {
  const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,locale:'zh-CN',
    reducedMotion:'reduce',serviceWorkers:'block'});
  page.setDefaultTimeout(3000);
  await page.context().routeWebSocket('**/*',s=>s.close());
  await page.context().route('**/*',r=>new URL(r.request().url()).origin===new URL(url).origin &&
    ['GET','HEAD'].includes(r.request().method())?r.continue():r.abort());
  let fresh=true;
  try {
    while(index<plans.length) {
      const plan=plans[index++];
      const prefix=[...prefixes.keys()].find(k=>plan.startsWith(k));
      if(prefix){results[plan]=prefixes.get(prefix);continue;}
      if(fresh) {
        await page.goto(url);
        await page.waitForTimeout(110);
      }
      const answer=await page.evaluate(async ({plan,fresh})=>{
        const el=id=>document.getElementById(id);
        const visible=b=>b && !b.disabled && b.checkVisibility({checkOpacity:true,checkVisibilityCSS:true});
        const wait=ms=>new Promise(r=>setTimeout(r,ms));
        const text=()=>document.body.innerText;
        const end=()=>{
          const hit=text().split(/\n/).map(s=>s.trim()).filter(t=>/^(胜利|失败)[！!。]?$/.test(t));
          return new Set(hit.map(t=>t.slice(0,2))).size!==1?null:hit[0].startsWith('胜利')?'win':'loss';
        };
        if(!fresh) {
          if(!visible(el('retry'))) return;
          el('retry').click();
          if(end()) await wait(180);
          if(end()) return;
        }
        let moves='';
        for(const key of plan){
          for(let j=0;j<12 && !visible(el(key));j++) {
            if(end()) break;
            await wait(50);
          }
          if(end()) return {moves,outcome:end()};
          if(!visible(el(key))) return;
          const before=text();
          el(key).click();
          for(let j=0;j<15 && before===text();j++) await wait(40);
          if(before===text()) return;
          moves+=key;
          if(end()) return {moves,outcome:end()};
        }
        for(let j=0;j<12 && !end();j++) await wait(50);
        if(end()) return {moves,outcome:end()};
      },{plan,fresh});
      if(!answer && !fresh) {
        await page.goto(url);
        await page.waitForTimeout(160);
        const retry=await page.evaluate(async seq=>{
          let moves='';
          for(const k of seq) {
            const b=document.getElementById(k);
            if(!b || b.disabled) return;
            moves+=k;b.click();await new Promise(r=>setTimeout(r,165));
            const hit=document.body.innerText.split(/\n/).map(t=>t.trim()).filter(t=>/^(胜利|失败)[！!。]?$/.test(t));
            if(new Set(hit.map(t=>t.slice(0,2))).size===1)return {moves,outcome:hit[0].startsWith('胜利')?'win':'loss'};
          }
        },plan);
        results[plan]=retry ?? {outcome:'unknown'};
      } else results[plan]=answer ?? {outcome:'unknown'};
      fresh=!answer;
      if(answer?.moves.length && answer.moves.length<6) prefixes.set(answer.moves,answer);
    }
  } finally {await page.close();}
}
try {
  await Promise.all(Array.from({length:3},worker));
  const selected=read('rows.json');
  const disagreements=selected.filter(r=>results[r.plan].outcome!==r.outcome).map(r=>r.plan);
  const wins=plans.filter(p=>results[p].outcome==='win'),losses=plans.filter(p=>results[p].outcome==='loss');
  const probes=[...new Set(wins.map(p=>p[0]))].map(a=>wins.find(p=>p.startsWith(a)));
  const confirmed=[];
  for(const plan of probes) {
    const row=await run(browser,url,plan,out,()=>false);
    if(row.outcome==='win')confirmed.push(plan);
    else disagreements.push(plan);
  }
  const summary={wins:wins.length,losses:losses.length,unknown:729-wins.length-losses.length,
    openings:Object.fromEntries([...'abc'].map(k=>[k,wins.filter(p=>p.startsWith(k)).length])),
    confirmed,disagreements};
  writeFileSync(path.join(out,'all.json'),JSON.stringify({summary,results},null,2));
  console.log(path.basename(out),JSON.stringify(summary));
} finally {await browser.close();await server.close();}

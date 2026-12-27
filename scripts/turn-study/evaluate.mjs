// Holdout player for the two fixed briefs in this directory. Not shipped with
// the authoring CLI. Evaluate anonymized output copies, never repair a game.
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {gameEntryURL,openBrowser,serve} from '../../harness/core/runtime.mjs';
import {playableIdentity} from '../../harness/cli/lib/blind.mjs';
import {sha256} from '../../harness/cli/lib/reuse-files.mjs';
import {basicQualityProblems} from '../../harness/cli/lib/basic-quality.mjs';

const battery=JSON.parse(readFileSync(new URL('./routes.json',import.meta.url)));
const actions=['a','b','c'];
const sorted=s=>[...s].sort().join('');
const opposite=(w,l)=>w.moves.length===6 && l.moves.length===6;

export function score(rows,eligible) {
  const wins=rows.filter(r=>r.outcome==='win'),losses=rows.filter(r=>r.outcome==='loss');
  const pairs=wins.flatMap(w=>losses.filter(l=>opposite(w,l)).map(l=>[w.moves,l.moves]));
  const order=pairs.find(([a,b])=>sorted(a)===sorted(b));
  const pivot=pairs.find(([a,b])=>[...a].filter((ch,i)=>ch!==b[i]).length===1);
  const complete=rows.length===battery.length && rows.every((r,i)=>r.plan===battery[i]);
  const metrics={
    touchable:complete && rows.every(r=>r.aboveFold),
    length:complete && rows.every(r=>r.moves.length===6 && ['win','loss'].includes(r.outcome)),
    both:wins.length>0 && losses.length>0,
    routes:new Set(wins.map(r=>r.moves[0])).size>=2,
    repetition:wins.length>0 && actions.every(id=>losses.some(r=>r.plan===id.repeat(6))),
    order:Boolean(order),pivot:Boolean(pivot),
    balance:complete && wins.length/rows.length>=0.1 && wins.length/rows.length<=0.75,
    retry:wins.some(r=>r.reset) && losses.some(r=>r.reset),
    feedback:complete && actions.every(a=>rows.some(r=>r.moves[0]===a && r.first && r.first!==r.start)) &&
      new Set(actions.map(a=>rows.find(r=>r.moves[0]===a)?.first)).size===3,
  };
  const diagnostic=Object.values(metrics).filter(Boolean).length;
  return {eligible,score:eligible?diagnostic:0,diagnostic,metrics,
    wins:wins.length,losses:losses.length,unresolved:rows.length-wins.length-losses.length,
    witnesses:{order,pivot,win:wins[0]?.moves,loss:losses[0]?.moves}};
}

export function endingOf(tokens) {
  const values=new Set(tokens.filter(t=>/^(胜利|失败)[！!。]?$/.test(t)).map(t=>t.slice(0,2)));
  return values.size===1?(values.has('胜利')?'win':'loss'):null;
}

async function frame(page) {
  const data=await page.evaluate(()=>{
    const hit=el=>{
      if(!el || el.disabled || el.closest('[inert],[hidden],[aria-disabled=true]') ||
        !el.checkVisibility({checkOpacity:true,checkVisibilityCSS:true})) return false;
      const r=el.getBoundingClientRect();
      return r.width>0 && r.height>0 && r.top>=0 && r.bottom<=innerHeight &&
        r.left>=0 && r.right<=innerWidth && el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
    };
    const keys=['a','b','c'].map(k=>document.getElementById(k));
    const labels=keys.map(el=>el?.innerText.trim() ?? null);
    const tokens=document.body.innerText.split(/\n/).map(t=>t.trim()).filter(Boolean);
    const content=tokens.filter(t=>!labels.some(s=>s?.split('\n').map(w=>w.trim()).includes(t))).join('\n');
    return {labels,content,aboveFold:keys.every(hit),tokens};
  });
  return {...data,end:endingOf(data.tokens)};
}

export async function run(browser,url,plan,out,checkRetry) {
  const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true,
    locale:'zh-CN',serviceWorkers:'block',reducedMotion:'reduce'});
  const row={plan,moves:'',outcome:'unknown',aboveFold:false};
  const errors=[];
  try {
    page.setDefaultTimeout(1800);
    await page.context().routeWebSocket('**/*',s=>s.close());
    await page.context().route('**/*',r=>{
      const req=r.request();
      return new URL(req.url()).origin===new URL(url).origin && ['GET','HEAD'].includes(req.method()) ? r.continue():r.abort();
    });
    page.context().on('page',p=>{errors.push('popup');void p.close().catch(()=>{});});
    page.on('pageerror',err=>errors.push(err.message.slice(0,120)));
    await page.goto(url,{timeout:5000});
    await page.waitForTimeout(180);
    const opening=await frame(page);
    row.aboveFold=opening.aboveFold;
    row.start=sha256(opening.content);
    if(plan===battery[0]) await page.screenshot({path:path.join(out,'opening.png')});
    const press=async key=>{
      await page.locator('#'+key).tap();
      await page.waitForTimeout(145);
      return frame(page);
    };
    let last=opening;
    for(const key of plan) {
      let next=await press(key);
      if(next.content===last.content || row.moves.length===5 || !next.aboveFold) {
        await page.waitForTimeout(390);
        next=await frame(page);
      }
      if(next.content===last.content && JSON.stringify(next.labels)===JSON.stringify(last.labels))
        throw Error('No visible response');
      row.moves+=key;
      if(row.moves.length===1) row.first=sha256(next.content);
      if(errors.length) throw Error(errors[0]);
      last=next;
      if(next.end) {
        row.outcome=next.end;
        if(checkRetry(next.end)) {
          await page.screenshot({path:path.join(out,next.end+'.png')});
          const reset=await press('retry');
          row.reset=!reset.end && JSON.stringify(reset.labels)===JSON.stringify(opening.labels) &&
            sha256((await press(plan[0])).content)===row.first;
        }
        break;
      }
    }
  } catch(error) {row.error=error.message.split('\n')[0].slice(0,160);}
  finally {await page.close();}
  return row;
}

async function evaluate(root,out,delivered) {
  const manifest=JSON.parse(readFileSync(path.join(root,'ga.json')));
  const build=playableIdentity(root,manifest).digest;
  const problems=basicQualityProblems(root);
  const server=await serve(root,{scope:'game'});
  let browser;
  try {
    browser=await openBrowser('chromium',{manifest});
    const url=gameEntryURL(server.base,manifest.entry);
    const rows=[],checked=new Set();
    const retry=key=>{if(checked.has(key)) return false;checked.add(key);return true;};
    for(let i=0;i<battery.length;i+=3) {
      const cases=battery.slice(i,i+3);
      rows.push(...await Promise.all(cases.map(plan=>run(browser,url,plan,out,retry))));
      writeFileSync(path.join(out,'rows.json'),JSON.stringify(rows,null,2));
    }
    if(build!==playableIdentity(root,manifest).digest) throw Error('Game changed during evaluation');
    return {build,problems,...score(rows,delivered && !problems.length)};
  } finally {await browser?.close();await server.close();}
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  const [root,out,status]=process.argv.slice(2);
  mkdirSync(out,{recursive:true});
  const report=await evaluate(path.resolve(root),path.resolve(out),status==='delivered');
  writeFileSync(path.join(out,'score.json'),JSON.stringify(report,null,2));
  console.log(out,report.score,report.wins,report.losses,report.unresolved);
}

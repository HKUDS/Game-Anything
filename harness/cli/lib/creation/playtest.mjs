// Describe observed paths. Their value depends on the player's goals.
import {gameEntryURL,openBrowser,serve} from '../../../core/runtime.mjs';
import {platformViewport} from '../presentation.mjs';
import {boundedReplay} from '../flow/budget.mjs';
import {sha256} from '../reuse-files.mjs';

export function plans(count,depth) {
  const rows=[];
  for(let slot=0;slot<count;slot++) {
    rows.push(Array(depth).fill(slot));
    rows.push(Array.from({length:depth},(_,i)=>(slot+i)%count));
    rows.push(Array.from({length:depth},(_,i)=>(slot+Math.floor(i/2))%count));
  }
  return rows;
}

export function transferPlans(count,depth,pattern) {
  const base=plans(count,depth);
  if(!pattern?.length || pattern.length>depth || pattern.some(x=>!Number.isInteger(x) || x<0 || x>=count)) return base;
  const swap=pattern.slice(), index=swap.findIndex(x=>x!==swap[0]);
  if(index<1) return base;
  [swap[0],swap[index]]=[swap[index],swap[0]];
  // Spend the existing probe budget on a counterfactual pair and all
  // single-action policies first. Keep control plans distinct.
  const ordered=[pattern,swap,...base.filter((_,i)=>i%3===0),...base];
  return ordered.filter((p,i)=>ordered.findIndex(q=>q.join()===p.join())===i).slice(0,base.length);
}

export function strategyReport(build,platform,runs) {
  const wins=runs.filter(r=>r.end==='won'),losses=runs.filter(r=>r.end==='lost');
  const repeated=wins.filter(r=>r.moves.length>1 && new Set(r.moves).size===1);
  const openings=new Set(wins.map(r=>r.moves[0])).size;
  const byMoves=r=>r.moves.join(',');
  const contrast=wins.flatMap(w=>losses.filter(l=>l.moves.length===w.moves.length &&
    [...l.moves].sort().join() === [...w.moves].sort().join()).map(l=>[byMoves(w),byMoves(l)]))[0];
  return {status:'sampled',build,platform,wins:wins.length,losses:losses.length,
    repeatedWins:repeated.length,openings,contrast,
    witness:{win:wins[0]?.moves,loss:losses[0]?.moves},runs};
}

export function strategyAdvice(row,zh) {
  if(row?.status!=='sampled') return;
  const move=path=>path?.map(i=>i+1).join('→') || '—';
  const summary=zh?'试玩 '+row.wins+' 胜 / '+row.losses+' 负。按按钮位置，胜 '+move(row.witness.win)+'，负 '+move(row.witness.loss)+'。':
    'Sampled wins '+row.wins+', losses '+row.losses+'. Button positions, win '+move(row.witness.win)+', loss '+move(row.witness.loss)+'. ';
  const transfer=row.transfer;
  const evidence=transfer?.map(({moves,end})=>move(moves)+' '+(zh?({won:'胜',lost:'负',unknown:'未定'})[end]:end)).join(' / ');
  return summary+(evidence?(zh?' 前作次序对照：':' Previous pattern trials: ')+evidence:'');
}

async function inspect(page) {
  return page.evaluate(()=>{
    function visible(el) {
      if(!el.checkVisibility({checkOpacity:true,checkVisibilityCSS:true})) return false;
      const r=el.getBoundingClientRect();
      return r.height>0 && r.width>0 && el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
    }
    const buttons=[...document.querySelectorAll('button,[role="button"]')].filter(el=>
      !el.disabled && !el.closest('[inert],[aria-disabled=true]') && visible(el));
    const auxiliary=/重开|重来|再来|重新|再玩|返回|帮助|规则|暂停|声音|音乐|教程|restart|retry|again|reset|pause|help|sound|mute/i;
    const choices=buttons.filter(el=>!auxiliary.test(el.innerText+' '+el.id));
    const text=document.body.innerText;
    const won=/(?:^|\n)\s*(?:胜利|成功|获胜|victory|you win|won)\s*[!！]?\s*(?:\n|$)/i.test(text);
    const lost=/(?:^|\n)\s*(?:失败|落败|defeat|you lose|lost)\s*[!！]?\s*(?:\n|$)/i.test(text);
    const retry=buttons.some(el=>/重开|重来|再来|重新|再玩|restart|retry|again|reset/i.test(el.innerText+' '+el.id));
    return {end:retry && won!==lost?(won?'won':'lost'):null,text,
      buttons:choices.map(el=>{const r=el.getBoundingClientRect();return {id:el.id,x:r.x+r.width/2,y:r.y+r.height/2};})};
  });
}

export async function sampleStrategies(root,manifest,request,platform,build,deadline,prior) {
  if(!/回合|轮次|\bturns?\b|\brounds?\b/i.test(request) || Date.now()+2500>deadline) return;
  const server=await serve(root,{scope:'game',responseHeaders:{'Content-Security-Policy':
    "connect-src 'self'; object-src 'none'; frame-src 'none'; worker-src 'none'; form-action 'none'; base-uri 'none'"}});
  let browser;
  try {
    browser=await openBrowser('chromium',{manifest});
    const url=gameEntryURL(server.base,manifest.entry);
    const touch=platform!=='desktop';
    const run=async (plan,signature)=>{
      const page=await browser.newPage({viewport:platformViewport(manifest,platform),hasTouch:touch,serviceWorkers:'block'});
      let fault=false;
      try {
        page.on('pageerror',()=>{fault=true;});
        page.context().on('page',popup=>{fault=true;void popup.close().catch(()=>{});});
        await page.context().routeWebSocket('**/*',s=>s.close());
        await page.context().route('**/*',r=>{
          const req=r.request();
          if(!['GET','HEAD'].includes(req.method()) || new URL(req.url()).origin!==new URL(url).origin) return r.abort();
          return r.continue();
        });
        await page.goto(url,{waitUntil:'load',timeout:3000});
        await page.waitForTimeout(100);
        let frame=await inspect(page);
        const ids=frame.buttons.map(x=>x.id);
        if(fault || ids.length<2 || ids.length>5 || !ids.every(Boolean) || new Set(ids).size!==ids.length || frame.end) return;
        const opening=sha256(JSON.stringify([frame.text,ids]));
        if(!plan) return {opening,count:ids.length};
        if(opening!==signature) return;
        const moves=[],states=[];
        for(const slot of plan) {
          const button=frame.buttons.find(b=>b.id===ids[slot]);
          if(!button || Date.now()>=deadline) break;
          const before=frame.text;
          if(touch) await page.touchscreen.tap(button.x,button.y);
          else await page.mouse.click(button.x,button.y);
          await page.waitForTimeout(65);
          frame=await inspect(page);
          if(fault || page.url()!==url) return;
          if(frame.text===before) {
            await page.waitForTimeout(220);
            frame=await inspect(page);
            if(frame.text===before || fault) break;
          }
          moves.push(slot);states.push(sha256(frame.text));
          if(frame.end) break;
        }
        if(moves.length) return {moves,end:frame.end ?? 'unknown',states};
      } finally {await page.close().catch(()=>{});}
    };
    return await boundedReplay(async()=>{
      const start=await run();
      if(!start) return;
      const runs=[];
      const paths=transferPlans(start.count,10,prior?.pattern);
      for(let i=0;i<paths.length;i+=2) {
        if(Date.now()+1500>=deadline) break;
        const batch=await Promise.all(paths.slice(i,i+2).map(p=>run(p,start.opening)));
        runs.push(...batch.filter(Boolean));
      }
      if(!runs.length) return;
      const repeat=await run(runs[0].moves,start.opening);
      if(JSON.stringify(repeat)!==JSON.stringify(runs[0])) return;
      const report=strategyReport(build,platform,runs);
      if(paths[0]===prior?.pattern) {
        report.transfer=paths.slice(0,2).flatMap(plan=>{
          const r=runs.find(row=>row.moves.join()===plan.join());
          return r?[{source:prior.build,moves:r.moves,end:r.end}]:[];
        });
      }
      return report;
    },deadline);
  } catch {return;}
  finally {await browser?.close();await server.close();}
}

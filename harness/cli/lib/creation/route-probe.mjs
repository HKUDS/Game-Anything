import {readFileSync} from 'node:fs';
import {isDeepStrictEqual as equal} from 'node:util';
import {gameEntryURL,openBrowser,serve} from '../../../core/runtime.mjs';
import {playerClick} from '../../../core/input-failure.mjs';
import {platformViewport} from '../presentation.mjs';
import {regularFile,sha256} from '../reuse-files.mjs';
import {boundedReplay} from '../flow/budget.mjs';
import {startSupply} from '../../../../gamehub/capabilities/start-supply.mjs';

// The adapter is optional. For a custom scene, change a single argument of a
// pinned rule during a real action. Never replace the scene or its controller.
const controls=Object.fromEntries(startSupply.filter(s=>s.control).map(s=>[s.id,s.control]));

export function routeSources(root,modules) {
  return modules.flatMap(m=>{
    const rule=startSupply.find(s=>s.id===m.id && s.revision===m.revision);
    if(!rule || !controls[m.id] || !m.installed || m.entry!=='game/reuse/'+m.id+'/index.mjs') return [];
    const bytes=readFileSync(regularFile(root,m.entry));
    if(sha256(bytes)!==rule.fileDigest) return [];
    return [{id:m.id,entry:m.entry,revision:m.revision,fileDigest:rule.fileDigest,code:bytes.toString('utf8')}];
  }).slice(0,3);
}

function instrument(source,target) {
  const spec=controls[source.id];
  return source.code.replace('export function create()', 'function factory()')+`
export function create(){
  const api=factory(),method=${JSON.stringify(spec.method)},fn=api[method];
  api[method]=function(...args){
    const trace=globalThis.__gaVariant;
    if(trace) {
      trace.calls.push(${JSON.stringify(source.id)});
      if(${target===source.id}) {
        const index=${spec.index}, value=${spec.copy==null?JSON.stringify(spec.value):'args['+spec.copy+']'};
        if(index<args.length && value!==args[index]){
          trace.changed++;
          args[index]=value;
        }
      }
    }
    return fn.apply(api,args);
  };
  return api;
}`;
}

async function inspect(page) {
  const {choices,text,outcome}=await page.evaluate(()=>{
    const choices=[];
    for(const el of document.querySelectorAll('button,[role=button],[data-ga-action]')) {
      if(el.disabled || el.closest('[aria-disabled=true],[hidden],[inert]') ||
         !el.checkVisibility({checkOpacity:true,checkVisibilityCSS:true})) continue;
      const id=el.dataset.gaAction || el.dataset.action || el.id;
      if(!id) continue;
      const r=el.getBoundingClientRect();
      if(el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))) choices.push(id);
    }
    return {choices:choices.sort(),text:document.body.innerText,
      outcome:typeof window.__GA__?.status==='function'?window.__GA__.status():null};
  });
  if(new Set(choices).size!==choices.length || choices.length>80) throw Error('Ambiguous action set');
  return {choices:choices.map(sha256),text:sha256(text),outcome:['won','lost','playing','ended','draw'].includes(outcome)?outcome:null};
}

async function run(browser,base,manifest,platform,sources,target,limit,deadline) {
  const touch=platform!=='desktop',viewport=platformViewport(manifest,platform);
  const page=await browser.newPage({viewport,hasTouch:touch,serviceWorkers:'block'});
  const faults=[];
  try {
    page.on('pageerror',()=>faults.push('script error'));
    page.on('dialog',dialog=>{faults.push('dialog');void dialog.dismiss().catch(()=>{});});
    page.context().on('page',popup=>{faults.push('popup');void popup.close().catch(()=>{});});
    await page.context().routeWebSocket('**/*',socket=>socket.close());
    await page.context().route('**/*',route=>{
      const request=route.request(),url=new URL(request.url());
      if(url.origin!==new URL(base).origin || !['GET','HEAD'].includes(request.method())) return route.abort();
      const source=sources.find(s=>url.pathname==='/'+s.entry);
      if(source) return route.fulfill({contentType:'text/javascript',body:instrument(source,target)});
      return route.continue();
    });
    const url=gameEntryURL(base,manifest.entry);
    page.setDefaultTimeout(Math.min(4000,Math.max(1,deadline-Date.now())));
    await page.goto(url,{waitUntil:'domcontentloaded'});
    const steps=[];
    for(const event of manifest.play.steps.slice(0,limit)) {
      if(!event.click) break;
      await page.locator(event.click).waitFor({state:'visible'});
      const before=await inspect(page);
      await page.evaluate(()=>{globalThis.__gaVariant={calls:[],changed:0};});
      await playerClick(page,event.click,{touch,stroke:event.stroke,timeout:2000});
      if(!target || steps.length+1<limit)
        await page.getByText(event.expect,{exact:true}).filter({visible:true}).first().waitFor({state:'visible'});
      await page.waitForTimeout(120);
      const after=await inspect(page);
      const trace=await page.evaluate(()=>{const t=globalThis.__gaVariant;delete globalThis.__gaVariant;return t;});
      if(faults.length || page.url().split('#')[0]!==url) throw Error('Unstable player route');
      steps.push({before,after,...trace});
    }
    return steps;
  } finally {await page.close().catch(()=>{});}
}

export async function probeRoute(root,manifest,sources,deadline,build,platform) {
  if(!sources.length || !manifest.play?.steps?.length || deadline<=Date.now()) return;
  const server=await serve(root,{scope:'game',responseHeaders:{'X-DNS-Prefetch-Control':'off',
    'Content-Security-Policy':"connect-src 'self'; worker-src 'none'; frame-src 'none'; object-src 'none'; form-action 'none'; base-uri 'none'"}});
  let browser;
  try {
    browser=await openBrowser('chromium',{manifest});
    const play=(target,limit=6)=>boundedReplay(()=>run(browser,server.base,manifest,platform,sources,target,limit,deadline),deadline);
    const on=await play(),results=[];
    for(const s of sources) {
      const index=on.findIndex(row=>row.calls.includes(s.id));
      if(index===-1) continue;
      const original=on[index],off=await play(s.id,index+1),control=off[index];
      if(!control?.changed || !equal(on.slice(0,index),off.slice(0,index)) ||
        !equal(original.before,control.before) || !equal([...new Set(control.calls)].sort(),[...new Set(original.calls)].sort())) continue;
      const choicesChanged=!equal(original.after.choices,control.after.choices);
      const outcomeChanged=original.after.outcome!=null && control.after.outcome!=null && original.after.outcome!==control.after.outcome;
      const observed=choicesChanged || original.after.text!==control.after.text;
      const evidence=sha256(JSON.stringify([build,platform,s.id,s.revision,index,original,control]));
      results.push({action:'input-'+(index+1),platform,next:original.after.choices,outcome:original.after.outcome,
        effects:[{id:s.id,scope:'route-input',observed,parameter:controls[s.id].parameter,choicesChanged,outcomeChanged,
          without:control.after.choices,withoutOutcome:control.after.outcome,evidence:[evidence]}]});
    }
    if(!results.length) return;
    if(!equal(on,await play())) throw Error('Restored route did not reproduce');
    return results;
  } finally {await browser?.close();await server.close();}
}

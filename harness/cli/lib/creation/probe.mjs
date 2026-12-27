import {isDeepStrictEqual as equal} from 'node:util';
import {gameEntryURL,openBrowser,serve} from '../../../core/runtime.mjs';
import {platformViewport} from '../presentation.mjs';
import {runtimeDigest} from '../preview-runtime.mjs';
import {evaluateInheritance} from '../feedback/innovation.mjs';
import {boundedReplay} from '../flow/budget.mjs';
import {sha256} from '../reuse-files.mjs';

// Only the browser response in this disposable context changes. The public
// module never contains a test switch, and the player's files stay untouched.
function instrument(body,off) {
  return body.replace('export const {initial,available,step,replay}', 'export const {initial,available,step:original,replay}')+
    `\nexport function step(state,action,switches={}) {
      if(!globalThis.__gaRun || globalThis.__gaRun.length) return original(state,action,switches);
      const result=original(state,action,{...switches,...${JSON.stringify(off?{[off]:false}:{})}});
      if(globalThis.__gaRun && !globalThis.__gaRun.length) globalThis.__gaRun.push(structuredClone(result));
      return result;
    }`;
}

async function sample(browser,server,manifest,start,trial,off,run,deadline) {
  const page=await browser.newPage({viewport:run.viewport,hasTouch:run.platform!=='desktop',serviceWorkers:'block'});
  try {
    const errors=[];
    page.on('pageerror',()=>errors.push('script-error'));
    page.context().on('page',popup=>{errors.push('popup');void popup.close().catch(()=>{});});
    const url=new URL('/game/start-'+start.id+'.mjs',server.base);
    await page.context().routeWebSocket('**/*',socket=>socket.close());
    await page.context().route('**/*',route=>{
      const req=new URL(route.request().url());
      if(req.origin!==url.origin || !['GET','HEAD'].includes(route.request().method())) return route.abort();
      if(req.pathname===url.pathname) return route.fulfill({contentType:'text/javascript',body:instrument(start.body,off)});
      return route.continue();
    });
    const remaining=()=>{
      if(Date.now()>=deadline) throw Error('Comparison budget exhausted');
      return Math.min(4000,deadline-Date.now());
    };
    await page.goto(gameEntryURL(server.base,manifest.entry),{timeout:remaining()});
    const controls=page.locator('[data-ga-action]:visible:enabled');
    const snapshot=async()=>({
      choices:await controls.evaluateAll(items=>items.map(el=>el.dataset.gaAction)),
      text:sha256(await page.locator('body').innerText({timeout:remaining()}))
    });
    const before=await snapshot();
    if(!equal(before.choices,trial.available)) throw Error('Opening actions differ from the reviewed decision');
    await page.evaluate(()=>{globalThis.__gaRun=[]});
    const target=controls.nth(before.choices.indexOf(trial.action));
    if(run.platform==='desktop') await target.click({timeout:remaining()});
    else await target.tap({timeout:remaining()});
    await page.waitForTimeout(80);
    const [step]=await page.evaluate(()=>globalThis.__gaRun);
    const after=await snapshot();
    if(errors.length || !step || step.action!==trial.action || !equal(step.before,trial.before) ||
      !equal(step.calls,trial.calls.filter(id=>id!==off)) || !equal(after.choices,step.nextAvailable) ||
      (!off && !equal(step,trial))) throw Error('Player input and reviewed transition disagree');
    return {schemaVersion:2,run,errors,steps:[step],before,after,
      evidence:[sha256(JSON.stringify([run,before,step,after]))],
      switches:Object.fromEntries(start.plan.switches.map(id=>[id,id!==off])),
      composition:{...start.plan,status:step.calls.length?'executed':'planned'}};
  } finally {await page.close();}
}

export async function probe(root,manifest,start,build,deadline,platform) {
  const server=await serve(root,{scope:'game'});
  let browser;
  try {
    browser=await openBrowser('chromium',{manifest});
    const viewport=platformViewport(manifest,platform);
    const results=[];
    for(const trial of start.trials.slice(0,4)) {
      const run={buildDigest:build,caseId:start.id+'/'+trial.action,initial:trial.before,platform,
        viewport,engine:'chromium',runtimeDigest:runtimeDigest(manifest)};
      const play=off=>boundedReplay(()=>sample(browser,server,manifest,start,trial,off,run,deadline),deadline);
      const on=await play(),disabled=[];
      if(results.length && results[0].opening!==on.before.text) throw Error('Opening changed between choices');
      for(const id of start.plan.switches) disabled.push(await play(id));
      const restored=await play();
      if(!equal(on,restored)) throw Error('Restored opening did not reproduce');
      const effects=disabled.map((control,i)=>{
        const id=start.plan.switches[i];
        const report=evaluateInheritance(control,{...on,restored});
        const choicesChanged=!equal(control.after.choices,on.after.choices);
        const outcomeChanged=control.steps[0].after.outcome!==on.steps[0].after.outcome;
        const visible=control.after.text!==on.after.text || choicesChanged;
        const isolated=equal(control.before.choices,on.before.choices) && control.before.text===on.before.text;
        return {id,scope:'opening-input',observed:isolated && visible && report.target===id && report.level>=3,
          isolated,choicesChanged,outcomeChanged,changes:report.changes,edges:report.edges,
          without:control.after.choices,withoutOutcome:control.steps[0].after.outcome,
          evidence:report.evidence};
      });
      results.push({action:trial.action,opening:on.before.text,platform,next:on.after.choices,outcome:trial.after.outcome,effects});
    }
    return results;
  } finally {await browser?.close();await server.close();}
}

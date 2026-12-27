// Single-route fallback for randomized drills. Inspect rendered interactions
// only. No game variables, injected seed, simulated responses or source scan.
import {gameEntryURL,serve} from '../../../core/runtime.mjs';
import {boundedReplay,replayDeadline} from '../flow/budget.mjs';
import {playableIdentity} from '../blind.mjs';
import {platformViewport} from '../presentation.mjs';
import {safeRelative,sha256} from '../reuse-files.mjs';

const selector='button,[role=button]';
function inspect(selector) {
  const restart=/^(?:再来一次|重新开始|再玩一[次轮]|重玩|重开|restart\b|play again\b|try again\b|retake\b)/i;
  const ending=/全部(?:完成|通过)|(?:挑战|闯关|游戏|答题|测验)(?:完成|结束|成功)|通关成功|\b(?:all (?:done|words complete)|(?:quiz|game|challenge) complete(?:d)?|you (?:won|win))\b/i;
  const shown=el=>el.checkVisibility({checkOpacity:true,checkVisibilityCSS:true}) &&
    el.getBoundingClientRect().width && el.getBoundingClientRect().height;
  const text=el=>el.innerText.trim().replace(/\s+/g,' ').slice(0,160);
  const items=[...document.querySelectorAll('[draggable=true]')].filter(shown);
  const feedback=[...document.querySelectorAll('[aria-live],[role=status],[role=alert]')].filter(shown).map(text).join(' ').trim();
  const buttons=[];
  let otherRoutes=[...document.querySelectorAll('a[href],select,input:not([type=button]),canvas,[role=tab]')].some(shown);
  let hasRestart=false;
  for(const [i,el] of document.querySelectorAll(selector).entries()) {
    if(!shown(el) || el.matches(':disabled') || el.closest('[inert],[aria-disabled=true]')) continue;
    const label=text(el);
    if(!label || /朗读|听一听|音效|设置|支付|删除|分享|登录|\b(mute|audio|listen|speak|pay|buy|delete|login|share|reset)\b/i.test(label)) continue;
    if(restart.test(label)) { hasRestart=true; continue; }
    if(el.closest('header,nav,footer,form')) { otherRoutes=true; continue; }
    const r=el.getBoundingClientRect();
    if(!el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))) continue;
    buttons.push({i,label});
  }
  const word=items.length===1 ? text(items[0]):'';
  const remainder=document.body.cloneNode(true);
  for(const el of remainder.querySelectorAll('script,style,noscript,button,[role=button],[draggable=true],[aria-live],[role=status],[role=alert]')) el.remove();
  const world=remainder.textContent.replace(/[❤🤍💔\uFE0F\s]+/gu,' ').trim();
  return {buttons,feedback,word,otherRoutes,world,
    complete:!word && !buttons.length && hasRestart && ending.test(document.body.innerText),
    hearts:(document.body.innerText.match(/❤/g)??[]).length};
}

async function probe(browser,base,manifest,platform,end) {
  const context=await browser.newContext({viewport:platformViewport(manifest,platform),
    hasTouch:platform!=='desktop',serviceWorkers:'block',acceptDownloads:false,permissions:[]});
  await context.routeWebSocket('**/*',socket=>socket.close());
  await context.route('**/*',route=>{
    const req=route.request();
    return new URL(req.url()).origin===base && ['GET','HEAD'].includes(req.method()) ? route.continue():route.abort();
  });
  const page=await context.newPage(), url=gameEntryURL(base,manifest.entry);
  let fault=false;
  context.on('page',p=>{fault=true;void p.close().catch(()=>{});});
  page.on('pageerror',()=>{fault=true;});
  page.on('dialog',d=>{fault=true;void d.dismiss().catch(()=>{});});
  page.setDefaultTimeout(Math.max(1,end-Date.now()));
  if(!(await page.goto(url,{waitUntil:'domcontentloaded'}))?.ok()) return;
  const receipts=[];
  async function sample(action) {
    await page.waitForTimeout(120);
    if(fault || page.url().split('#')[0]!==url) throw Error('Unstable page');
    const view=await page.evaluate(inspect,selector);
    receipts.push(sha256(JSON.stringify([action,view,sha256(await page.screenshot())])));
    return view;
  }
  async function act(button) {
    const target=page.locator(selector).nth(button.i);
    if((await target.innerText()).trim().replace(/\s+/g,' ')!==button.label) throw Error('Changed action');
    if(platform==='desktop') await target.click();
    else await target.tap();
    return sample(button);
  }
  let s=await sample();
  let otherRoutes=s.otherRoutes;
  const start=s.buttons.find(b=>/^(开始|进入游戏|start\b|play\b|begin\b)/i.test(b.label));
  if(start && s.buttons.length!==1) otherRoutes=true;
  if(start) s=await act(start);
  otherRoutes ||= s.otherRoutes;
  const labels=JSON.stringify(s.buttons.map(b=>b.label));
  const world=s.world;
  const words=new Set();
  let retry=false,worldChanged=false;
  // Require two independent corrections/advances with unchanged operations,
  // and at least one penalty followed by a successful retry of the same word.
  for(let round=0;round<3;round++) {
    if(!/^[\p{L}’' -]{1,60}$/u.test(s.word) || words.has(s.word) || s.feedback || !s.hearts ||
       JSON.stringify(s.buttons.map(b=>b.label))!==labels) return;
    const word=s.word;
    let penalty=false;
    for(const button of s.buttons.slice(0,8)) {
      const result=await act(button);
      otherRoutes ||= result.otherRoutes;
      worldChanged ||= !result.complete && result.world!==world;
      if(!result.feedback || JSON.stringify(result.buttons.map(b=>b.label))!==labels) return;
      if(/^(?:✓|✔|✅|答对|正确|correct\b)/i.test(result.feedback) && result.hearts===s.hearts) {
        await page.waitForFunction(()=>![...document.querySelectorAll('[aria-live],[role=status],[role=alert]')]
          .some(el=>el.innerText.trim()),undefined,{timeout:2500});
        s=await sample();
        otherRoutes ||= s.otherRoutes;
        worldChanged ||= !s.complete && s.world!==world;
        if(s.feedback || (!s.complete && (!s.word || s.word===word || JSON.stringify(s.buttons.map(b=>b.label))!==labels))) return;
        words.add(word);
        retry ||= penalty;
        if(words.size>=2 && retry && !fault) return {receipts,
          scope:s.complete && !otherRoutes && !worldChanged ? 'complete':'sample'};
        if(s.complete) return;
        break;
      }
      if(result.hearts<s.hearts) penalty=true;
      await page.waitForTimeout(760);
      s=await sample();
      if(s.word!==word || !s.feedback || s.hearts!==result.hearts) return;
    }
    if(!words.has(word)) return;
  }
}

export async function gradeProbe(root,manifest,platform,{deadline=Infinity}={}) {
  const unknown={status:'unknown',reason:'Repeated grading and retry were not established.',
    fix:'Observe a retry and follow the next task before classifying this route.',evidence:[]};
  let browser,server;
  try {
    const end=Math.min(deadline,replayDeadline(root),Date.now()+20000);
    if(!Number.isSafeInteger(end) || end<=Date.now() || !safeRelative(manifest.entry) ||
      !['phone','desktop','tablet'].includes(platform)) return unknown;
    const build=playableIdentity(root,manifest).digest;
    const {chromium}=await import('playwright');
    server=await serve(root,{scope:manifest.entry.split('/')[0],responseHeaders:{
      'Content-Security-Policy':"default-src 'self' data: blob: 'unsafe-inline' 'unsafe-eval'; connect-src 'none'; worker-src 'none'; frame-src 'none'; object-src 'none'; form-action 'none'; base-uri 'none'",
      'X-DNS-Prefetch-Control':'off'}});
    if(end<=Date.now()) return unknown;
    browser=await chromium.launch({timeout:end-Date.now(),args:['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1',
      '--force-webrtc-ip-handling-policy=disable_non_proxied_udp']});
    const observed=await boundedReplay(()=>probe(browser,server.base,manifest,platform,end),end);
    if(!observed || build!==playableIdentity(root,manifest).digest || Date.now()>=end) return unknown;
    const {receipts:evidence,scope}=observed;
    return {status:'quiz-only',scope,reason:scope==='complete'
      ? 'The observed linear route repeatedly graded answers and reached a completion screen. No other stage was observed.'
      : 'The sampled route repeatedly graded answers. Other stages and routes were not assessed.',
      fix:'Give the player a choice that changes available resources or future actions beyond grading.',
      evidence:[sha256(JSON.stringify([build,platform,evidence])),...evidence]};
  } catch { return unknown; }
  finally { await browser?.close().catch(()=>{}); await server?.close(); }
}

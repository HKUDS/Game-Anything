import { isDeepStrictEqual as equal } from 'node:util';
import { gameEntryURL, serve } from '../../../core/runtime.mjs';
import { playableIdentity } from '../blind.mjs';
import { boundedReplay, replayDeadline } from '../flow/budget.mjs';
import { platformViewport } from '../presentation.mjs';
import { runtimeDigest } from '../preview-runtime.mjs';
import { comparisonRuntimeDigest } from '../reuse-observe.mjs';
import { safeRelative, sha256 } from '../reuse-files.mjs';
import { fromReuse } from './index.mjs';
import { traceOf } from './state.mjs';
import { decision } from './decision.mjs';

const selector = 'button,[role=button],[data-ga-action],input[type=button]';

// Runs in the page. Observe public state and visible meters only. No private
// game variables, simulated rules, injected RNG or dispatch through the API.
function inspect(selector) {
  const api = window.__GA__;
  const legal = typeof api?.legalActions === 'function'
    ? api.legalActions().map(a => typeof a === 'string' ? a : a.id) : null;
  const state = typeof api?.state === 'function' ? JSON.parse(JSON.stringify(api.state())) : {};
  if (typeof api?.status === 'function') state.status = api.status();
  const controls = [];
  for (const [i, el] of document.querySelectorAll(selector).entries()) {
    if (el.matches(':disabled') || el.closest('[aria-disabled=true],[inert],[hidden],nav') ||
        !el.checkVisibility({ checkOpacity:true, checkVisibilityCSS:true })) continue;
    const r = el.getBoundingClientRect();
    const x = r.x + r.width/2, y = r.y + r.height/2;
    if (!r.width || !r.height || !el.contains(document.elementFromPoint(x,y))) continue;
    const label = (el.innerText || el.getAttribute('aria-label') || el.value || '').trim().replace(/\s+/g,' ').slice(0,120);
    const named = el.dataset.gaAction || el.dataset.action || el.id;
    // Keep labels out of identity so a copy edit cannot create new options.
    const id = named || (el.parentElement.closest('[id]')?.id || 'control') + '-' + i;
    if (/音效|静音|朗读|重开|撤回|设置|分享|登录|支付|删除|\b(sound|mute|music|reset|restart|undo|settings|share|login|delete|checkout)\b/i.test(id+' '+label)) continue;
    const start = /^(start|play|begin)\b|开始|进入游戏/i.test(label) || /^(start|play|begin)$/i.test(id);
    if (legal && !(start && !legal.length) && !legal.includes(id)) continue;
    controls.push({ i, id, label, start, drag:el.draggable, ready:el.matches('.ready,[data-ready=true]') });
    if (controls.length >= 40) break;
  }
  if (!api?.state) {
    state.meters = [...document.querySelectorAll('meter,progress,output,span,[data-resource],[role=meter],strong,b,[id*=score i],[id*=coin i],[id*=health i]')]
      .filter(node => !node.children.length && !node.closest(selector+',nav,[aria-live]') &&
        node.checkVisibility({ checkOpacity:true, checkVisibilityCSS:true }) && node.getBoundingClientRect().width>0)
      .map(node => node.getAttribute('aria-valuenow') ?? node.value ?? node.innerText)
      .filter(value => /\d/.test(value) && String(value).length < 100)
      .slice(0,24).map(value => String(value).match(/[-+]?\d+(?:\.\d+)?/g).map(Number));
  }
  return { state, controls, available:controls.map(c=>c.id), visible:document.body.innerText.slice(0,4096) };
}

function pair(controls, selected) {
  // Prefer a highlighted destination and a second matching draggable item.
  const preferred = selected && controls.find(c=>c.ready);
  const matching = selected && controls.find(c=>c.drag && c.id!==selected.id && c.label===selected.label);
  const candidates = [preferred, matching, ...controls].filter(c=>c && !c.start && c.id!==selected?.id);
  const first = candidates[0];
  return [first,candidates.find(c=>c.id!==first.id)];
}

async function observe(browser, base, manifest, platform, viewport, deadline) {
  const url = gameEntryURL(base,manifest.entry);
  const faults = [];
  const runs = await Promise.all([0,1].map(async () => {
    const context = await browser.newContext({ viewport, hasTouch:platform!=='desktop',
      serviceWorkers:'block', acceptDownloads:false, permissions:[] });
    await context.routeWebSocket('**/*', socket=>socket.close());
    await context.route('**/*', route=>{
      const request = route.request();
      return new URL(request.url()).origin===base && ['GET','HEAD'].includes(request.method())
        ? route.continue() : route.abort();
    });
    const page = await context.newPage();
    context.on('page', popup=>{ faults.push('Unexpected popup'); void popup.close().catch(()=>{}); });
    page.on('pageerror',()=>faults.push('Game script error'));
    page.on('dialog', d=>{ faults.push('Unexpected dialog'); void d.dismiss().catch(()=>{}); });
    page.setDefaultTimeout(Math.max(1,deadline-Date.now()));
    const response = await page.goto(url, { waitUntil:'domcontentloaded' });
    if (!response?.ok()) throw Error('Entry unavailable');
    await page.waitForSelector(selector,{ state:'attached', timeout:Math.min(2000,Math.max(1,deadline-Date.now())) });
    return { page, samples:[], events:[], screenshots:[] };
  }));
  async function sample(run) {
    const { page, samples, events, screenshots } = run;
    await page.waitForTimeout(150);
    if (page.url().split('#')[0]!==url || faults.length) throw Error(faults[0] || 'Unexpected navigation');
    const snapshot = await page.evaluate(inspect,selector);
    if (new Set(snapshot.available).size!==snapshot.available.length) throw Error('Ambiguous control identity');
    const step = events.length-1;
    const phase = step<0 ? 'opening' : 'step-'+step;
    samples.push({ ...snapshot, phase, step });
    screenshots.push({ sha256:sha256(await page.screenshot()), phase, step });
    return snapshot;
  }
  async function act(run, control) {
    const target = run.page.locator(selector).nth(control.i);
    const current = await run.page.evaluate(inspect,selector);
    const previous = run.samples.at(-1);
    if (!equal(current.state,previous.state) || !equal(current.controls,previous.controls))
      throw Error('Unstable state or controls before input');
    if (platform==='desktop') await target.click();
    else await target.tap();
    run.events.push({ click:control.id, label:control.label });
    return sample(run);
  }
  let snapshots = await Promise.all(runs.map(sample));
  let selected, branched = false;
  for (let step=0; step<3; step++) {
    const [left,right] = snapshots;
    if (snapshots.some(s=>['won','lost','draw','ended'].includes(s.state.status))) break;
    const controls = left.controls;
    let choices;
    if (!branched) {
      if (!equal(left,right)) throw Error('Different observed starting conditions');
      const start = step===0 && controls.find(c=>c.start);
      const drag = !selected && controls.find(c=>c.drag);
      const prefix = step<2 && (start || drag || (controls.length===1 && controls[0]));
      if (prefix) {
        if (prefix.drag) selected = prefix;
        choices = [prefix,prefix];
      } else {
        choices = pair(controls,selected);
        if (!choices[1]) break;
        branched = true;
      }
    } else {
      const common = controls.find(c=>!c.start && !runs[0].events.some(e=>e.click===c.id) &&
        !runs[1].events.some(e=>e.click===c.id) && right.controls.some(r=>r.id===c.id && r.label===c.label));
      if (!common) break;
      choices = [common,right.controls.find(r=>r.id===common.id)];
    }
    snapshots = await Promise.all(runs.map((run,i)=>act(run,choices[i])));
  }
  if (!branched || faults.length) throw Error(faults[0] || 'No paired actionable choice within three inputs');
  return runs;
}

// Two short observed routes are diagnostics, never verification or source credit.
export async function exploreUI(root, manifest, platform, { deadline = Infinity } = {}) {
  let server, browser;
  try {
    if (!safeRelative(manifest.entry) || !['desktop','phone','tablet'].includes(platform))
      throw Error('Invalid local entry or platform');
    const end = Math.min(deadline, replayDeadline(root), Date.now()+20000);
    if (!Number.isSafeInteger(end) || end<=Date.now()) throw Error('UI exploration budget exhausted');
    const viewport = platformViewport(manifest,platform);
    const fingerprints = new Map();
    const buildDigest = playableIdentity(root,manifest,fingerprints).digest;
    const { chromium } = await import('playwright');
    server = await serve(root,{ scope:manifest.entry.split('/')[0], responseHeaders:{
      'Content-Security-Policy': "default-src 'self' data: blob: 'unsafe-inline' 'unsafe-eval'; connect-src 'self'; worker-src 'none'; frame-src 'none'; object-src 'none'; form-action 'none'; base-uri 'none'",
      'X-DNS-Prefetch-Control':'off',
    } });
    if (end<=Date.now()) throw Error('UI exploration budget exhausted');
    browser = await chromium.launch({ timeout:Math.max(1,end-Date.now()), args:[
      '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1',
      '--force-webrtc-ip-handling-policy=disable_non_proxied_udp',
    ] });
    const runs = await boundedReplay(()=>observe(browser,server.base,manifest,platform,viewport,end),end);
    if (buildDigest!==playableIdentity(root,manifest).digest) throw Error('Build changed during exploration');
    if (Date.now()>=end) throw Error('UI exploration budget exhausted');
    const observedAt = new Date().toISOString();
    const [first,other] = runs.map(({ samples,events,screenshots })=>{
      const route = { steps:events };
      const observation = fromReuse({ version:1, game:manifest.id, observedAt, buildDigest,
        fingerprints:Object.fromEntries(fingerprints), runtimeDigest:runtimeDigest(manifest),
        comparisonRuntimeDigest:comparisonRuntimeDigest(manifest), play:route,
        cases:[{ id:'explore-ui', platform, viewport, samples, events, screenshots, status:'PASS' }] });
      observation.evidence = [{ sha256:sha256(JSON.stringify({buildDigest,platform,events,samples,screenshots})) }];
      observation.limitations = ['PASS covers observed UI dispatch only. No source contribution, player benefit or formal gate verified.',
        'Only public state and visible counters were sampled. Hidden state, randomness and unobserved endings remain unknown. Screenshot hashes only.'];
      return observation;
    });
    const comparison = decision(traceOf(first),traceOf(other));
    if (!comparison) throw Error('Could not isolate a single decision');
    first.alternatives = [other];
    first.comparison = comparison;
    if (!comparison.consequences.length) {
      for (const observation of [first,other]) {
        observation.result = 'NOT_RUN';
        observation.limitations.push('No distinct decision consequence established.');
      }
    }
    return first;
  } catch (error) {
    return { reason:String(error.message).split('\n')[0].slice(0,200) };
  } finally {
    await browser?.close().catch(()=>{});
    await server?.close();
  }
}

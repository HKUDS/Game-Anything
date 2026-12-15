import { studioPlan } from './studio.mjs';
import { existsSync, lstatSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { parse } from 'parse5';
import { openBrowser, serve } from '../../core/runtime.mjs';
import { tuneFrame } from './frame-tune.mjs';
import { bindArt } from './bind-art.mjs';

const kits = ['ink','city','atrium','coast','alpine','orbit'];
const script = '<script type="module" src="./ga-scene/player.js"></script>';
const read = file => readFileSync(file,'utf8');
const settingsSource = options => 'export default ' + JSON.stringify(options, null, 2) + ';\n';

function local(pkg, relative) {
  const file = pkg.path(relative);
  let at = pkg.root;
  for (const part of relative.split('/')) {
    at = path.join(at,part);
    if (lstatSync(at,{throwIfNoEntry:false})?.isSymbolicLink()) throw new Error('Linked assembly target: ' + relative);
  }
  return file;
}

function sceneSlot(html) {
  const slots = [], studio = [];
  const walk = node => {
    const asset=node.attrs?.find(a=>a.name==='data-ga-studio');
    if(asset){
      if(node.attrs.some(a=>['data-ga-scene','data-ga-asset'].includes(a.name)))throw new Error('Use one binding per studio element');
      studio.push({tag:node.tagName,id:asset.value});
    }
    if (node.tagName === 'canvas'  && node.attrs.some(a => a.name === 'data-ga-scene')) slots.push(node);
    for (const child of node.childNodes ?? []) walk(child);
  };
  const doc = parse(html, {sourceCodeLocationInfo:true});
  walk(doc);
  if (slots.length > 1) throw new Error('Use one canvas[data-ga-scene] per entry');
  const body = doc.childNodes.find(n=>n.tagName==='html')?.childNodes.find(n=>n.tagName==='body');
  return {studio,slot:slots[0], end:body?.sourceCodeLocation?.endTag?.startOffset ?? html.length};
}

export function assemble(pkg,plan) {
  if(pkg.manifest.entry !== 'game/index.html') throw new Error('Scene assembly requires game/index.html');
  const entry = local(pkg,pkg.manifest.entry);
  const original = read(entry);
  const bound = bindArt(pkg,plan,original);
  let html=bound.html;
  const {slot,end,studio}=sceneSlot(html);
  const kit=studioPlan(pkg,html,studio,plan.studio);
  let settings;
  if(slot){
    const spec = plan.scene ?? {};
    const scene = spec.id || slot.attrs.find(a=>a.name==='data-ga-scene').value;
    if(!kits.includes(scene)) throw new Error('Choose ink, coast, city, atrium, alpine or orbit for data-ga-scene or plan.scene.id');
    const {quality='high',exposure=1,distance=14,view='wide',effect=true}=spec;
    if(!['wide','close','high'].includes(view)||!['low','high'].includes(quality)||typeof effect!=='boolean'||
      !Number.isFinite(exposure)||exposure<.1||exposure>4||!Number.isFinite(distance)||distance<11||distance>32)
      throw new Error('Check scene view, quality, effect, exposure (0.1–4) and distance (11–32)');
    settings={scene,quality,view,effect,exposure,distance};
    if(['alpine','orbit'].includes(scene) && !['three.module.js','three.core.js'].every(name=>existsSync(local(pkg,'game/assets/three/'+name))))
      throw new Error('This scene requires the bundled Three.js runtime. Use the diorama or 3d starter.');
    const folder=local(pkg,'game/ga-scene');
    if(existsSync(folder)&&!html.includes(script)) throw new Error('game/ga-scene already exists outside the managed scene');
    const files=['stage','player',scene].map(name=>[local(pkg,'game/ga-scene/'+name+'.js'),
      read(new URL('../../tools/art-kits/cinematic/'+name+'.js',import.meta.url))]);
    const config=local(pkg,'game/ga-scene/settings.js');
    for(const [target,source] of files) if(existsSync(target)&&read(target)!==source)
      throw new Error('Preserve local changes before replacing '+target);
    mkdirSync(folder,{recursive:true});
    for(const [target,source] of files) if(!existsSync(target)) writeFileSync(target,source,{flag:'wx'});
    if(!existsSync(config)||read(config)!==settingsSource(settings)) writeFileSync(config,settingsSource(settings));
    if(!html.includes(script)) html=html.slice(0,end)+script+'\n'+html.slice(end);
  }
  kit.install();
  if(kit.script)html=html.slice(0,end)+kit.script+html.slice(end);
  if(html!==original) writeFileSync(entry,html);
  return {bound:bound.bound,settings,studio:kit.ids};
}

// Compare identical animation times. Only the best measured camera is persisted.
export async function repairScene(pkg,settings) {
  const server=await serve(pkg.root,{scope:'game'});
  let browser;
  const rounds=[];
  try {
    const folder=local(pkg,'qa/scene');
    browser=await openBrowser('chromium');
    const page=await browser.newPage({viewport:{width:1152,height:648},deviceScaleFactor:1});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.route('**/*',route=>route.request().url().startsWith(server.base+'/')?route.continue():route.abort());
    await page.goto(server.base+'/game/index.html?ga-frame=1',{waitUntil:'domcontentloaded'});
    const canvas=page.locator('canvas[data-ga-scene]');
    await page.waitForFunction(()=>document.querySelector('canvas[data-ga-scene]')?.gaFrame instanceof Function,null,{timeout:18000});
    mkdirSync(folder,{recursive:true});
    let current={exposure:settings.exposure,distance:settings.distance},best;
    for(let i=0;i<9;i++){
      const bounds=await canvas.evaluate((c,s)=>c.gaFrame(1.25,s),current);
      const png=await canvas.screenshot({timeout:15000});
      if(errors.length) throw new Error(errors.join('\n'));
      const check=await tuneFrame(png,{...current,bounds});
      const file='frame-'+i+'.png';
      writeFileSync(local(pkg,'qa/scene/'+file),png);
      const row={file,current,score:check.score,issues:check.issues,metrics:check.metrics};
      rounds.push(row);
      if(best && row.score<=best.score) break;
      best=row;
      if(!check.issues.length||check.issues.includes('blank-frame')) break;
      // Use the kit's authored exposure as a candidate for strong outliers.
      // As with incremental changes, roll back if the measured result regresses.
      const outlier=check.issues.includes('underexposed')&&current.exposure<.5 ||
        check.issues.includes('overexposed')&&current.exposure>2;
      const next={exposure:outlier?1:Math.max(.1,Math.min(4,check.exposure)),distance:check.distance};
      if(next.exposure===current.exposure&&next.distance===current.distance) break;
      current=next;
    }
    if(best.issues.includes('blank-frame'))throw new Error('Blank scene capture. Inspect the canvas and its visibility.');
    const chosen={...settings,...best.current};
    const report={settings:chosen,selected:best.file,rounds};
    writeFileSync(local(pkg,'qa/scene/review.json'),JSON.stringify(report,null,2)+'\n');
    if(best!==rounds[0])writeFileSync(local(pkg,'game/ga-scene/settings.js'),settingsSource(chosen));
    return report;
  } finally {await browser?.close();await server.close();}
}

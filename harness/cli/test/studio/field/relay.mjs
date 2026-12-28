import {createHash} from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {patch,runBrowser} from './browser.mjs';

const root=path.resolve(process.argv[2]),pkg=path.resolve(process.argv[3]||'.');
const src=path.join(root,'source');
fs.mkdirSync(root);
fs.cpSync('games/relay/game',src,{recursive:true});
const field=fileURLToPath(new URL('.',import.meta.url));
const run=(...args)=>execFileSync(process.execPath,args,{encoding:'utf8'});
const tools=['atelier','director','soundscape','handheld','weather','languages','pipeline'];
for(const name of tools){
  const dist=path.join(root,name);
  const cli=path.join(pkg,'harness/cli');
  const receipt=JSON.parse(run(path.join(cli,'ga.mjs'),'project','invoke','--tool',name,'--operation','build',
    '--input',path.join(cli,'lib/project/production/examples',name+'.json'),'--out',dist,'--json'));
  for(const file of receipt.changed.filter(f=>f.endsWith('.mjs')))fs.copyFileSync(path.join(dist,file),path.join(src,file));
}
const edit=(...args)=>patch(src,...args);
edit('view.js',"import {receiver}",`import {inspectCast,applyLook} from './cast3d.mjs'
import {reflectionBudget} from './reflection.mjs'
import {receiver}`);
edit('view.js','scene.add(crew.root)',`scene.add(crew.root)
 const budget=reflectionBudget(r)
 const identity=inspectCast(crew.root)
 const look=applyLook(T,crew.root,identity,[{from:'#ff6924',to:'#f59a21'}])
 window.stage={T,scene,cam,r,crew,identity,look,budget,inspectCast,applyLook}`);
edit('view.js','reflect(r,cam,t,flash,Math.max(0,s.travel-2),!walk)',
  'reflect(r,cam,t,flash,Math.max(0,s.travel-2),!walk,budget)');
edit('ocean.js','import * as T',`import {atmosphere} from './reflection.mjs'
import * as T`);
edit('ocean.js','scene.add(water)',"scene.add(water);window.mist=atmosphere(T,water,{density:.006})");
edit('ocean.js','flash,dawn,sea)=>','flash,dawn,sea,budget)=>');
edit('ocean.js','   deck.visible=water.visible=false',`   return budget.draw(camera,[sea,flash>.02,dawn.toFixed(1)],()=>{
   deck.visible=water.visible=false`);
edit('ocean.js','   return count','   return count\n   })');
edit('sound.js','const masterLevel',`import {mixer} from './mixer.mjs'
let audio,beacon
const masterLevel`);
edit('sound.js',' const noise=',` audio=mixer(a,master,[{name:'air',db:-6},{name:'radio',db:-3},{name:'signals',db:0}])
 beacon=audio.spatial('signals',100)
 window.soundField={audio,beacon,context:a}
 const noise=`);
edit('sound.js','connect(level).connect(master)',"connect(level).connect(audio.input('air'))");
edit('sound.js','mix.connect(master)',"mix.connect(audio.input('radio'))");
edit('sound.js','osc.connect(g).connect(master)','osc.connect(g).connect(beacon.input)');
edit('main.js','function rudder(x){',`import {steering} from './pointer.mjs'
const pointer=steering($('canvas'),x=>{held=x},{active:()=>s.mode==='guide'&&!paused&&!ready})
function rudder(x){`);
edit('main.js',' if(paused||ready)return\n manual=false;origin='," if(paused||ready||s.mode==='guide')return\n manual=false;origin=");
edit('main.js','function clear(){keys.clear();','function clear(){pointer.cancel();keys.clear();');
edit('main.js','const tr=',`import {catalog} from './locale-ui.mjs'
import zh from './i18n/zh-CN.json'
import english from './i18n/en.json'
import {sequence} from './shots3d.mjs'
const strings=catalog({'zh-CN':zh,en:english},'en')
const tr=`);
edit('main.js',"document.title=tr('09 号中继站','Relay 09')","document.title=strings.line(document.documentElement.lang,'title')");
// Migrate the game's literal UI pairs into the project's two existing locale tables.
const tables=['zh-CN','en'].map(code=>JSON.parse(fs.readFileSync(path.join(src,'i18n',code+'.json'))));
const source=path.join(src,'main.js');
const revisedUI=fs.readFileSync(source,'utf8').replace(/tr\('([^'\\]*)','([^'\\]*)'\)/g,(_,zh,en)=>{
  const key='ui_'+createHash('sha256').update(en).digest('hex').slice(0,12);
  tables[0][key]=zh;tables[1][key]=en;
  return "strings.line(document.documentElement.lang,'"+key+"')";
});
fs.writeFileSync(source,revisedUI);
for(const [i,code] of ['zh-CN','en'].entries())
  fs.writeFileSync(path.join(src,'i18n',code+'.json'),JSON.stringify(tables[i],null,2));
fs.appendFileSync(path.join(src,'main.js'),`
window.field={strings,sequence,pointer,draw,frame,advance,steer,ping,show:()=>s,
  setManual:v=>{manual=v},getHeld:()=>held}
`);
const pack=path.join(root,'pipeline/web-build.mjs');
function build(name,previous){
  const dest=path.join(root,name);
  run(pack,src,'index.html',dest,...(previous?[path.join(root,previous)]:[]));
  return JSON.parse(fs.readFileSync(path.join(dest,'web-report.json')));
}
const base=build('base');
const locale=path.join(src,'i18n/en.json');
const en=JSON.parse(fs.readFileSync(locale));
en.title+=' · Watch';
fs.writeFileSync(locale,JSON.stringify(en));
const revised=build('revised','base');
assert.deepEqual(revised.changed,['i18n/en.json']);
assert.ok(revised.affected.includes('main.js')&&revised.affected.includes('index.html'));
assert.deepEqual(revised.outputs,build('clean').outputs);
assert.notDeepEqual(revised.outputs,base.outputs);
const dest=path.join(root,'revised');
const html=fs.readFileSync(path.join(dest,'index.html'),'utf8');
fs.writeFileSync(path.join(dest,'test.html'),html.replace('</body>','<script type="module" src="./exercise.mjs"></script></body>'));
fs.copyFileSync(path.join(field,'exercise.mjs'),path.join(dest,'exercise.mjs'));
for(const [mode,w,h] of [['desktop',880,512],['phone',390,844]]){
  const result=await runBrowser(dest,'test.html',w,h,path.join(root,mode));
  console.log(mode,JSON.stringify(result));
  assert.equal(result.status,'won');
  assert.equal(result.leg,3);
  assert.ok(result.audio.every(v=>v>0));
  assert.deepEqual(result.locale.errors,[]);
  assert.deepEqual(result.locale.missing,[]);
  assert.ok(result.locale.used.length>=15);
}

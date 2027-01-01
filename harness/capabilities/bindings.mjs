import {engineBinding} from './engine-source.mjs';
// Discover local entry points without evaluating project code.
import fs from 'node:fs';
import path from 'node:path';
import {parse} from 'parse5';
import {regularFile,sha256} from '../cli/lib/reuse-files.mjs';

const stat=file=>fs.lstatSync(file,{throwIfNoEntry:false});
const read=file=>fs.readFileSync(file,'utf8');
const runtime=read(new URL('./callbacks.mjs',import.meta.url));
const supported=['hud','effects','handheld','languages','soundscape'];

function discover(root,html,entry){
  const doc=parse(html,{sourceCodeLocationInfo:true});
  const texts=[],seen=new Set();
  let end,blocked=false,shop=false;
  function local(file,ref){
    if(!/^[\w./-]+\.m?js$/.test(ref)||seen.size>=64)return;
    const name=path.posix.join(path.posix.dirname(file),ref);
    if(!name.startsWith('game/')||name.includes('/vendor/')||name.includes('/ga-tools/')||seen.has(name))return;
    seen.add(name);
    let disk;
    try{disk=regularFile(root,name);}catch{return;}
    if(stat(disk).size<=512000)source(name,read(disk));
  }
  function source(file,text){
    texts.push(text);
    for(const m of text.matchAll(/(?:\bfrom\s*|\bimport\s*)['"](\.{1,2}\/[^'"]+)['"]/g))local(file,m[1]);
  }
  function visit(el){
    if(el.tagName==='body')end=el.sourceCodeLocation?.endTag?.startOffset;
    if(el.tagName==='base')blocked=true;
    if(el.attrs?.some(a=>a.name==='data-ga-shop'))shop=true;
    if(el.tagName==='script'){
      const src=el.attrs.find(a=>a.name==='src');
      if(src)local(entry,src.value);
      else source(entry,el.childNodes.map(n=>n.value).join(''));
    }
    for(const child of el.childNodes??[])visit(child);
  }
  visit(doc);
  const text=texts.join('\n');
  const keys=new Set();
  if(/['"]keydown['"]/.test(text)){
    for(const [,key] of text.matchAll(/\.key\s*===?\s*['"](Arrow(?:Right|Left|Down|Up)|Enter|Backspace|[0-9])['"]/g))keys.add(key);
    for(const [,digits] of text.matchAll(/['"]([0-9]{2,10})['"]\.includes\(\w+\.key\)/g))for(const digit of digits)keys.add(digit);
    if(/\.code\s*===?\s*['"]Space['"]/.test(text))keys.add('Space');
  }
  const globals=new Set([...text.matchAll(/\b(?:window|globalThis)\.(\w+)\s*=(?!=)/g)].map(m=>m[1]));
  const candidates=['__GA__','game','Game'].filter(name=>globals.has(name));
  return {end,blocked,shop,keys:[...keys],api:candidates[0],
    direct:text.includes('ga-tools/index.mjs')};
}

// Preserve all bytes outside the single owned tag, including subsequent author edits.
function replace(file,before,after){
  const temp=fs.mkdtempSync(path.join(path.dirname(file),'.ga-bind-'));
  try{
    const next=path.join(temp,'entry');
    fs.writeFileSync(next,after,{mode:stat(file).mode&0o777});
    if(!stat(file)?.isFile()||!fs.readFileSync(file).equals(Buffer.from(before)))throw Error('Entry changed during binding');
    fs.renameSync(next,file);
  }finally{fs.rmSync(temp,{recursive:true,force:true});}
}

function publicCallbacks(root,kit,recipe,{install=false,bind=false,undo=false,api}={}){
  const available=kit.browser.filter(t=>supported.includes(t));
  const pending=kit.browser.filter(t=>!available.includes(t));
  if(!available.length&&!pending.includes('commerce'))return {state:'unsupported',pending};
  if(!stat(path.join(root,'ga.json'))?.isFile())return {state:'waiting-for-entry'};
  const {entry}=JSON.parse(read(regularFile(root,'ga.json')));
  if(!/^game\/(?:[\w-]+\/)*[\w.-]+\.html?$/.test(entry))return {state:'waiting-for-entry'};
  const file=regularFile(root,entry),html=read(file);
  const receipt=path.join(root,kit.directory,'callbacks.json');
  const prefix=path.posix.relative(path.posix.dirname(entry),'game/ga-tools');
  const tag=id=>'<script type="module" data-ga-callbacks="'+id+'" src="'+prefix+'/callbacks-'+id+'.mjs"></script>';
  const saved=stat(receipt);
  if(saved&&!saved.isFile())throw Error('Unsafe callback record');
  const previous=saved?read(receipt):null;
  const prior=saved?JSON.parse(previous):null;
  if(prior?.disabled&&!bind)return {state:'disabled'};
  const found=discover(root,html,entry);
  if(found.blocked||found.end===undefined)return {state:'unsupported-entry'};
  if(found.shop&&pending.includes('commerce')){
    pending.splice(pending.indexOf('commerce'),1);
    available.push('commerce');
  }
  // Removing the shop mount must not prevent undo of its verified script tag.
  if(!available.length&&!(undo&&prior?.id))return {state:'unsupported',pending};
  const name=api??prior?.api??found.api??(available.includes('effects')?'$visual':'__GA__');
  if(!/^[a-zA-Z_$][\w$]{0,80}$/.test(name))throw Error('Expected a public game API name');
  const visual=available.includes('effects');
  const hasApi=name!=='$visual'&&(api||prior?.api||found.api);
  if(!hasApi&&visual){
    for(const tool of available.filter(t=>t!=='effects')){
      available.splice(available.indexOf(tool),1);
      pending.push(tool);
    }
  }
  if(!hasApi&&!visual)return {state:found.direct?'direct':'missing-api',pending:kit.browser};
  const groups=recipe.jobs.find(j=>j.tool==='soundscape')?.input.groups;
  const config={api:name,keys:found.keys,groups};
  const adapter=available.includes('hud')?runtime
    .replace('function connect(game){','function connect(game){const hud=kit.hud.mount(game);')
    .replace('const s=game.state(),','const s=game.state(),ui=hud.refresh(s),'):runtime;
  const connected=available.includes('commerce')?adapter.replace('function connect(game){',`function connect(game){
    const shopRoot=document.querySelector('[data-ga-shop]');
    if(shopRoot&&game.shop){
      kit.commerce.mount(shopRoot,game.shop).then(()=>{stats.shop='mounted';},fail);
    }else stats.shop='missing-session';
`):adapter;
  const code=(available.some(t=>t!=='effects')?'const config='+JSON.stringify(config)+';\n'+connected:'')+
    (visual?"\nimport {mount} from './effect.mjs';\nmount(document.body,{onUnavailable:e=>console.warn('Effect skipped:',e.message)});\n":'');
  const id=sha256(code).slice(0,20);
  const info={api:name,keys:found.keys,available,pending,entry};
  const conflict={...info,state:'conflict',action:'Keep local edits. Review the entry and game/ga-tools before rebinding.'};
  const target=path.join(root,'game','ga-tools','callbacks-'+id+'.mjs');
  if(prior?.id){
    if(!/^[a-f0-9]{20}$/.test(prior.id)||prior.entry!==entry||html.split(tag(prior.id)).length!==2)return conflict;
    if(undo){
      replace(file,html,html.replace(tag(prior.id),''));
      replace(receipt,previous,JSON.stringify({disabled:true}));
      return {state:'disabled'};
    }
    if(prior.id!==id||!stat(target)?.isFile()||read(target)!==code)return conflict;
    return {...info,state:'linked'};
  }
  if(undo)return {state:'disabled'};
  if(html.includes('data-ga-callbacks')||html.includes('ga-tools/callbacks-'))return conflict;
  if(found.direct)return {...info,state:'direct'};
  if(!install||kit.state!=='installed')return {...info,state:'ready',action:'ga project bind <dir> --json'};
  if(stat(target)&&(!stat(target).isFile()||read(target)!==code))return conflict;
  if(!stat(target))fs.writeFileSync(target,code,{flag:'wx'});
  const record=JSON.stringify({entry,id,api:name});
  if(saved)replace(receipt,previous,record);
  else fs.writeFileSync(receipt,record,{flag:'wx'});
  replace(file,html,html.slice(0,found.end)+tag(id)+html.slice(found.end));
  return {...info,state:'linked'};
}


export function callbacks(root,kit,recipe,options={}){
  const publicKit=publicCallbacks(root,kit,recipe,options);
  if(!kit.browser.some(t=>['weather','dynamics','director','atelier'].includes(t))||
    !stat(path.join(root,'ga.json'))?.isFile())return publicKit;
  const {entry}=JSON.parse(read(regularFile(root,'ga.json')));
  if(!/^game\/(?:[\w-]+\/)*[\w.-]+\.html?$/.test(entry))return publicKit;
  const file=regularFile(root,entry);
  const engine=engineBinding(root,kit,recipe,entry,read(file),options,replace);
  if(!engine||engine.state==='unsupported')return publicKit;
  const pending=kit.browser.filter(t=>!publicKit.available?.includes(t)&&!engine.tools?.includes(t));
  const state=[publicKit.state,engine.state].includes('conflict')?'conflict':engine.state;
  return {...publicKit,state,entry,engine,pending,...(engine.action&&{action:engine.action})};
}

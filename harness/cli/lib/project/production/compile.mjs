import fs from 'node:fs';
import {verify} from './ugc-check.mjs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';

const hash = data => createHash('sha256').update(data).digest('hex');
const read = file => JSON.parse(fs.readFileSync(file,'utf8'));
const write = (file,text) => fs.writeFileSync(file,text,{flag:'wx'});
const valid = (condition,message) => { if(!condition) throw Error(message); };
const safe = value => typeof value==='string' && /^[A-Za-z][A-Za-z0-9_-]{0,63}$/.test(value);

// These are reserved working files, including in a copied kit below a project root.
export function publicAsset(relative){
  const file=relative.replaceAll('\\','/').toLowerCase();
  const parts=file.split('/');
  const name=parts.at(-1), category=parts.at(-2);
  const blocked=name==='recipe.json'||privateFiles.get(category)?.test(name);
  valid(!blocked,'Private asset '+relative+'. Export reviewed runtime data separately');
}

const privateFiles=new Map([
  ['backend',/^checkpoint\.json$/],
  ['collab',/^(manifest|hashes)\.json$/],
  ['ugc',/^(source|history)\.json$/],
  ['study',/^(study|allocation)\.json$/],
  ['graybox',/^(editable|routes)\.json$/],
  ['loadout',/^(saves|roster|fighters)\.json$/],
  ['preflight',/^((design|cost|trials)\.json|gdd\.md)$/],
  ['tables',/^(history|versions|config-\d+)\.json$/],
  ['marketing',/^wishlist\.json$/],
  ['society',/^(snapshot|timeline)\.json$/],
  ['balance',/^(comparison|replays)\.json$/],
  ['league',/^(seasons|spectators|matches)\.json$/],
]);

export function order(assets) {
  valid(Array.isArray(assets) && assets.length>0,'Empty graph');
  const pending = new Map(), consumers = new Map(), queue = [], names = new Set();
  for(const a of assets) {
    valid(safe(a.name) && !names.has(a.name.toLowerCase()),'Invalid or duplicate name '+a.name);
    names.add(a.name.toLowerCase());
    valid(typeof a.path==='string' && a.path.split('/').every(p=>p && !/^\.|[\\:\0]/.test(p)),'Unsafe source path');
    publicAsset(a.path);
    valid(Array.isArray(a.deps) && new Set(a.deps).size===a.deps.length,'Invalid dependencies');
    pending.set(a,a.deps.length);
    consumers.set(a.name,[]);
    if(!a.deps.length) queue.push(a);
  }
  for(const a of assets) for(const d of a.deps) {
    valid(consumers.has(d),'Missing dependency '+d);
    consumers.get(d).push(a);
  }
  for(const a of queue) for(const b of consumers.get(a.name)) {
    pending.set(b,pending.get(b)-1);
    if(!pending.get(b)) queue.push(b);
  }
  valid(queue.length===assets.length,'Dependency cycle');
  return queue;
}

function source(root,relative) {
  valid(relative.split('/').every(part=>part && !/^\.|[\\:\0]/.test(part)),'Unsafe source path');
  for(const part of relative.split('/')) {
    root=path.join(root,part);
    valid(!fs.lstatSync(root).isSymbolicLink(),'Symlink '+relative);
  }
  valid(fs.statSync(root).isFile(),'Expected regular asset');
  return fs.readFileSync(root);
}

// Follow only literal references in text resources. Never execute project scripts.
export function discover(manifest,root){
  order(manifest.assets);
  const assets=structuredClone(manifest.assets);
  const names=new Map(assets.map(a=>[a.path,a.name]));
  valid(names.size===assets.length,'Ambiguous source aliases');
  for(const asset of assets){
    if(!/\.(tscn|tres|gd|gdshader|gdshaderinc)$/i.test(asset.path)) continue;
    const text=source(root,asset.path).toString('utf8');
    const deps=new Set(asset.deps);
    for(const line of text.split(/\r?\n/)){
      const match=/^\s*\[ext_resource\s+[^\]]*?\bpath="([^"]+)"/.exec(line)
        || /^\s*#include\s+"([^"]+)"/.exec(line);
      const refs=match?[match[1]]:[];
      if(asset.path.endsWith('.gd') && !/^\s*#/.test(line)){
        for(const m of line.matchAll(/\b(?:preload|load)\(\s*["']([^"']+)["']\s*\)/g)) refs.push(m[1]);
      }
      for(const ref of refs){
        valid(!ref.includes('://') || ref.startsWith('res://'),'Unsupported reference '+ref);
        const relative=ref.startsWith('res://')?ref.slice(6):path.posix.join(path.posix.dirname(asset.path),ref);
        valid(!path.posix.isAbsolute(ref) && !relative.startsWith('../') && !relative.includes('\\'),'Reference outside project');
        if(!names.has(relative)){
          const name='dep_'+hash(relative).slice(0,24);
          publicAsset(relative);
          source(root,relative);
          names.set(relative,name);
          assets.push({name,path:relative,deps:[]});
        }
        deps.add(names.get(relative));
      }
    }
    asset.deps=[...deps];
  }
  order(assets);
  return {...manifest,assets};
}

function plan(manifest,root,previous){
  const {version,targets,assets}=manifest;
  valid(version===2 && Array.isArray(targets) && targets.length && new Set(targets).size===targets.length &&
    targets.every(t=>['web','godot'].includes(t)),'Invalid version or target');
  const sorted=order(assets);
  const cache=previous ? JSON.parse(source(previous,'cache.json')) : {};
  const next=Object.create(null), changed=[], reused=[], causes=Object.create(null);
  const publications=new Map();
  for(const a of sorted){
    const bytes=source(root,a.path);
    const publication=/^((?:.*\/)?)ugc\/(manifest|release)\.json$/i.exec(a.path);
    const fingerprint=hash(bytes);
    if(publication||a.sha256!==undefined)valid(fingerprint===a.sha256,'Asset digest mismatch '+a.path);
    if(publication){
      const prefix=publication[1].toLowerCase(), key=publication[2].toLowerCase();
      if(!publications.has(prefix))publications.set(prefix,{});
      const pair=publications.get(prefix);
      valid(!pair[key],'Duplicate UGC '+key);
      pair[key]=JSON.parse(bytes);
    }
    const deps=a.deps.map(d=>[d,next[d].key]);
    const key=hash(JSON.stringify([2,a.name,a.path,fingerprint,deps]));
    const old=Object.hasOwn(cache,a.name)?cache[a.name]:null;
    if(old?.key===key){
      reused.push(a.name);
    } else {
      changed.push(a.name);
      causes[a.name]={source:old?.fingerprint!==fingerprint,upstream:a.deps.filter(d=>Object.hasOwn(causes,d)),
        topology:old?.path!==a.path || JSON.stringify(old?.deps)!==JSON.stringify(a.deps)};
    }
    next[a.name]={key,fingerprint,deps:a.deps,path:a.path};
  }
  for(const {manifest,release} of publications.values()){
    valid(manifest&&release,'Expected UGC manifest and release pair');
    verify(manifest,release);
  }
  return {sorted,cache,next,report:{changed,reused,causes,removed:Object.keys(cache).filter(k=>!Object.hasOwn(next,k))}};
}

export function impact(manifest,root,previous){
  return plan(manifest,root,previous).report;
}

export function compile(manifest,root,out,previous){
  valid(!fs.existsSync(out),'Output already exists');
  const {sorted,cache,next,report}=plan(manifest,root,previous);
  const dir=fs.mkdtempSync(path.resolve(out)+'.stage-');
  const files=[];
  const emit=(file,data)=>{write(path.join(dir,file),data);files.push(file);};
  const streams=[];
  const start=(name,prefix)=>{
    emit(name,prefix);
    const fd=fs.openSync(path.join(dir,name),'a');
    streams.push(fd);
    return fd;
  };
  const finish=()=>{while(streams.length)fs.closeSync(streams.pop());};
  try{
    const web=manifest.targets.includes('web')?start('assets.mjs','export default ['):null;
    const godot=manifest.targets.includes('godot')?start('assets.json','['):null;
    const digest=createHash('sha256').update('[');
    let separator='';
    for(const a of sorted){
      const item=next[a.name];
      let part;
      if(!Object.hasOwn(report.causes,a.name)){
        part=source(previous,a.name+'.part').toString('utf8');
        valid(hash(part)===cache[a.name].digest,'Damaged cache '+a.name);
      }
      // A cache receipt alone cannot attest to a reviewed payload. Compare
      // every pinned shard with the canonical serialization of its source.
      if(part===undefined||a.sha256!==undefined){
        const bytes=source(root,a.path);
        valid(hash(bytes)===item.fingerprint,'Source changed during build '+a.path);
        const isJson=a.path.endsWith('.json');
        const data=isJson ? JSON.parse(bytes.toString('utf8')) : bytes.toString('base64');
        const deps=a.deps.map(d=>[d,next[d].key]);
        const canonical=JSON.stringify({name:a.name,path:a.path,deps,key:item.key,encoding:isJson?'json':'base64',data});
        valid(part===undefined||part===canonical,'Damaged cache '+a.name);
        part=canonical;
      }
      item.digest=hash(part);
      emit(a.name+'.part',part);
      digest.update(separator).update(part);
      if(web!==null)fs.writeFileSync(web,separator+'JSON.parse('+JSON.stringify(part)+')');
      if(godot!==null)fs.writeFileSync(godot,separator+part);
      separator=',';
    }
    if(web!==null)fs.writeFileSync(web,'];\n');
    if(godot!==null){
      fs.writeFileSync(godot,']');
      emit('assets.gd',`extends RefCounted
static func unpack():
	var table = {}
	var file = load_asset_path()
	for item in JSON.parse_string(FileAccess.get_file_as_string(file)):
		table[item.name] = item.data if item.encoding=="json" else Marshalls.base64_to_raw(item.data)
	return table
static func load_asset_path():
	return new().get_script().resource_path.get_base_dir()+"/assets.json"
`);
    }
    finish();
    report.digest=digest.update(']').digest('hex');
    emit('cache.json',JSON.stringify(next));
    emit('report.json',JSON.stringify(report));
    // Claim an unused directory, publishing the completion receipt last.
    fs.mkdirSync(out);
    for(const file of files) fs.linkSync(path.join(dir,file),path.join(out,file));
    return report;
  } finally {
    finish();
    fs.rmSync(dir,{recursive:true,force:true});
  }
}
// Migration always targets a new file. The original bytes stay available for rollback.
export function migrate(from,to) {
  const bytes=fs.readFileSync(from), old=JSON.parse(bytes);
  valid(old.version===1 && Array.isArray(old.files),'Expected v1 files');
  const assets=old.files.map(({id,file,requires})=>({name:id,path:file,deps:requires}));
  order(assets);
  const upgraded=JSON.stringify({version:2,targets:['web','godot'],assets},null,2);
  write(to+'.rollback',JSON.stringify({before:bytes.toString('base64'),after:hash(upgraded),original:hash(bytes)}));
  write(to,upgraded);
}
export function rollback(from,to) {
  const receipt=read(from+'.rollback'), bytes=Buffer.from(receipt.before,'base64');
  valid(hash(fs.readFileSync(from))===receipt.after && hash(bytes)===receipt.original,'Migration edited');
  write(to,bytes);
}

if(process.argv[1] && fs.existsSync(process.argv[1]) && fs.realpathSync(process.argv[1])===fileURLToPath(import.meta.url)){
  const [op,file,out,previous,override]=process.argv.slice(2);
  if(op==='migrate') migrate(file,out);
  else if(op==='rollback') rollback(file,out);
  else if(op==='scan') write(out,JSON.stringify(discover(read(previous || new URL('./manifest.json',import.meta.url)),file),null,2));
  else if(op==='impact') console.log(JSON.stringify(impact(read(previous || new URL('./manifest.json',import.meta.url)),file,out)));
  else if(op==='build') {
    const result=compile(read(override || new URL('./manifest.json',import.meta.url)),file,out,previous==='-'?undefined:previous);
    console.log(JSON.stringify(result));
  } else throw Error('Use scan ROOT OUT [MANIFEST], impact ROOT PREVIOUS [MANIFEST], build ROOT OUT [PREVIOUS|-] [MANIFEST], migrate V1 NEW or rollback NEW RESTORED');
}

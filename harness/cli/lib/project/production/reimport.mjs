// Keep the generated baseline separate from the artist's version across revisions.
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';

const hash=s=>createHash('sha256').update(s).digest('hex');
const read=(dir,file)=>{
  const src=path.join(dir,file);
  if(!fs.lstatSync(src).isFile()) throw Error('Expected regular file '+src);
  return fs.readFileSync(src,'utf8');
};
function split(text) {
  const map=new Map(), headers=[];
  let node;
  const lines=text.split('\n');
  for(const [i,line] of lines.entries()){
    if(line.startsWith('[')){
      headers.push(line);
      const name=/^\[node name="([^"]+)"/.exec(line)?.[1];
      const parent=/ parent="([^"]+)"/.exec(line)?.[1]??'';
      const type=/ type="([^"]+)"/.exec(line)?.[1]??'instance';
      node=name?parent+'/'+name+':'+type:null;
      continue;
    }
    const prop=/^([\w/]+) = (.+)$/.exec(line);
    if(!node || !prop) continue;
    const key=node+' '+prop[1];
    if(map.has(key)) throw Error('Ambiguous property '+key);
    map.set(key,{value:prop[2],i});
  }
  return {map,lines,headers};
}

// Godot serializes float32 values and may change spacing, property order and UIDs.
function equal(a,b){
  if(a===b) return true;
  const parse=s=>/^(Vector2|Color|PackedVector2Array)\(([-+0-9eE., ]+)\)$/.exec(s);
  const left=parse(a), right=parse(b);
  if(!left || !right || left[1]!==right[1]) return false;
  const x=left[2].split(',').map(Number), y=right[2].split(',').map(Number);
  return x.length===y.length && x.every((n,i)=>Math.fround(n)===Math.fround(y[i]));
}

function merge(file,base,local,next,edits){
  if(local===base || local===next) return next;
  edits.push(file);
  if(next===base) return local;
  if(!base || !next || !local) throw Error('Add/delete conflict '+file);
  const [a,b,c]=[base,local,next].map(split);
  if(JSON.stringify(a.headers)!==JSON.stringify(c.headers) || a.map.size!==c.map.size)
    throw Error('Structure conflict '+file);
  for(const [key,change] of c.map){
    const old=a.map.get(key), artist=b.map.get(key);
    if(!old) throw Error('Structure conflict '+file+' '+key);
    if(old.value===change.value) continue;
    if(!artist) throw Error('Deleted property '+file+' '+key);
    if(equal(artist.value,change.value)) continue;
    if(!equal(artist.value,old.value)) throw Error('Property conflict '+file+' '+key);
    b.lines[artist.i]=c.lines[change.i];
  }
  return b.lines.join('\n');
}
export function reimport(current,generated,out){
  const baseline=dir=>{
    const table=JSON.parse(read(dir,'baseline.json'));
    for(const [name,value] of Object.entries(table)){
      if(!/^(actor|stage)_[A-Za-z0-9_-]+\.tscn$/.test(name) || typeof value!=='string')
        throw Error('Invalid baseline');
    }
    return table;
  };
  const a=baseline(current), b=baseline(generated), edits=[], files=new Map();
  for(const name of new Set([...Object.keys(a),...Object.keys(b)])){
    if(b[name]!==undefined && read(generated,name)!==b[name]) throw Error('Edited candidate '+name);
    const local=fs.existsSync(path.join(current,name))?read(current,name):undefined;
    if(local===undefined && a[name]!==undefined && b[name]!==undefined) throw Error('Deleted locally '+name);
    const merged=merge(name,a[name],local,b[name],edits);
    if(merged!==undefined) files.set(name,merged);
  }
  const concepts=JSON.parse(read(generated,'concepts.json'));
  for(const variants of Object.values(concepts.identities))
    for(const v of variants) v.sha256=hash(files.get(v.file));
  files.set('concepts.json',JSON.stringify(concepts,null,2));
  files.set('baseline.json',JSON.stringify(b));
  files.set('reimport.mjs',fs.readFileSync(fileURLToPath(import.meta.url),'utf8'));
  if(fs.existsSync(path.join(generated,'cast3d.mjs'))) files.set('cast3d.mjs',read(generated,'cast3d.mjs'));
  const report={edits,removed:Object.keys(a).filter(k=>!Object.hasOwn(b,k)),scenes:[...files.keys()].filter(k=>k.endsWith(".tscn")).length};
  files.set('merge.json',JSON.stringify(report,null,2));
  fs.mkdirSync(out);
  for(const [name,value] of files) fs.writeFileSync(path.join(out,name),value,{flag:'wx'});
  return report;
}
if(process.argv[1] && fs.existsSync(process.argv[1]) && fs.realpathSync(process.argv[1])===fileURLToPath(import.meta.url))
  console.log(JSON.stringify(reimport(...process.argv.slice(2))));

// Only bundled, reviewed components are resolved as executable imports.
// No remote catalog entry can replace a local factory by matching its ID.
import {readFileSync,existsSync,lstatSync,mkdirSync,readdirSync,writeFileSync,renameSync,rmSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {regularFile} from '../reuse-files.mjs';
import {installReuse} from '../reuse.mjs';

const library=fileURLToPath(new URL('../../../reuse/',import.meta.url));
const renderer=fileURLToPath(new URL('../../../../modes/guided/starters/3d/',import.meta.url));
const read=file=>JSON.parse(readFileSync(file,'utf8'));
const index=read(path.join(library,'index.json'));

const kits=read(path.join(library,'components/index.json')).modules;
const kitEntry=id=>'./vendor/'+id+'/index.mjs';

export function partsList() {
  return index.modules.map(({id,kind,api,game,entry})=>({id,kind,game,api,entry:'./reuse/'+id+'/'+path.basename(entry)}))
    .concat(kits.map(row=>({...row,entry:kitEntry(row.id)})));
}

function child(parent,name) {
  const dir=path.join(parent,name);
  if(!lstatSync(dir,{throwIfNoEntry:false})) mkdirSync(dir);
  if(!lstatSync(dir).isDirectory()) throw Error('Expected a real directory: '+name);
  return dir;
}

function supplyThree(root,helper) {
  const assets=child(child(root,'game'),'assets'), dir=child(assets,'three');
  const ledger=path.join(assets,'manifest.json');
  const data=existsSync(ledger)?read(regularFile(assets,'manifest.json')):{version:1,assets:[]};
  const originals=read(path.join(renderer,'game/assets/manifest.json')).assets;
  for(const file of ['three.core.js','three.module.js','LICENSE']) {
    const bytes=readFileSync(path.join(renderer,'renderer-min',file));
    if(!existsSync(path.join(dir,file))) writeFileSync(path.join(dir,file),bytes,{flag:'wx'});
    else if(!bytes.equals(readFileSync(regularFile(dir,file)))) throw Error('Preserving local Three.js version. Check '+file);
    const row=file==='LICENSE'?
      {...originals.find(r=>r.path==='three/three.core.js'),path:'three/LICENSE'}:
      originals.find(r=>r.path==='three/'+file);
    if(!data.assets.some(r=>r.path===row.path)) data.assets.push(row);
  }
  const tmp=ledger+'.'+randomUUID();
  try {
    writeFileSync(tmp,JSON.stringify(data,null,2)+'\n',{flag:'wx'});
    renameSync(tmp,ledger);
  } finally {rmSync(tmp,{force:true});}
  if(helper) writeFileSync(path.join(root,'game/ga-scene.mjs'),readFileSync(new URL('./scene-runtime.mjs',import.meta.url)),{flag:'wx'});
}

// Only materialize explicitly referenced, package-owned modules. Never replace
// the author's local implementation or silently change its license.
function supplyKit(root,kit) {
  const dir=child(child(child(root,'game'),'vendor'),kit.id);
  const license=readFileSync(regularFile(library,path.posix.dirname(kit.entry)+'/LICENSE'));
  const file=path.join(dir,'LICENSE');
  if(!existsSync(file)) writeFileSync(file,license,{flag:'wx'});
  else if(!readFileSync(regularFile(dir,'LICENSE')).equals(license)) throw Error('Conflicting component license: '+kit.id);
  writeFileSync(path.join(dir,'index.mjs'),readFileSync(regularFile(library,kit.entry)),{flag:'wx'});
}

export async function resolveImports(root) {
  if(!existsSync(path.join(root,'game'))) return;
  const flow=read(regularFile(root,'production/flow.json'));
  if(flow.engine!=='creation'||flow.timeline?.at(-1)?.stage==='delivered') return;
  const wanted=new Set(),selected=new Set();
  let helper=false,three=false,left=4*1024*1024;
  function scan(dir,depth) {
    if(depth>8 || !lstatSync(path.join(root,dir)).isDirectory()) return;
    for(const item of readdirSync(path.join(root,dir),{withFileTypes:true})) {
      const file=dir+'/'+item.name;
      if(item.isDirectory() && !['assets','reuse','node_modules','vendor'].includes(item.name)) scan(file,depth+1);
      if(!item.isFile()||!/(?:\.html|\.m?js)$/i.test(item.name)) continue;
      const local=regularFile(root,file);
      if(lstatSync(local).size>left) continue;
      const bytes=readFileSync(local);
      left-=bytes.length;
      for(const [,ref] of bytes.toString().matchAll(/(?:\bfrom\s*|\bimport\s*\(?\s*|\bsrc\s*=\s*)["'](\.{1,2}\/[^"'\s]+)["']/g)) {
        const target=path.posix.join(path.posix.dirname(file),ref);
        if(existsSync(path.join(root,target))) continue;
        if(target==='game/ga-scene.mjs') helper=true;
        if(target==='game/assets/three/three.module.js') three=true;
        const kit=kits.find(k=>target==='game/'+kitEntry(k.id).slice(2));
        if(kit) selected.add(kit);
        const row=index.modules.find(m=>target==='game/reuse/'+m.id+'/'+path.basename(m.entry));
        if(row) wanted.add(row.id);
      }
    }
  }
  scan('game',0);
  for(const kit of selected) supplyKit(root,kit);
  if(three||helper) supplyThree(root,helper);
  if(wanted.size) await installReuse(root,[...wanted],{root:library,index});
  if(three||helper||wanted.size||selected.size) return {three:three||helper,modules:[...wanted,...Array.from(selected,k=>k.id)]};
}

// Offline mirror. Only the local maintainer writes the review history.
// No package or example is evaluated by discovery, preview, import or sync.
import fs from 'node:fs';
import path from 'node:path';
import {tmpdir} from 'node:os';

import {digest,requireThat as check} from '../harness/cli/lib/project/core/index.mjs';

const id = /^[a-z][a-z0-9-]{0,62}$/;
const version = /^\d+\.\d+\.\d+$/;
const hash = /^[a-f0-9]{64}$/;
const rights = ['display','evaluate','reuse','distribute','commercial','modify','environment'];
const limit = 8*1024*1024;
const privateData = /(?:\/Users\/|\/home\/|[A-Z]:\\Users\\|localhost|127\.0\.0\.1|\b10\.\d+\.\d+\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.|\.internal\b|\.local\b|-----BEGIN .*PRIVATE KEY|(?:token|password|api[_-]?key|secret)\s*[:=]|Bearer\s+\S+|gh[pousr]_|sk-[\w-]{16}|https?:\/\/[^/]+@)/i;
const pin = m=>m.id+'@'+m.version;
const ref = m=>pin(m)+'#'+m.digest;
const text = s=>typeof s==='string' && s.trim() && !privateData.test(s);
function safe(file) {
  check(typeof file==='string' && file.length<=180 && file.split('/').every(p=>
    /^[A-Za-z0-9_][A-Za-z0-9_.-]*$/.test(p) && !p.endsWith('.') &&
    !/^(?:aux|com\d|lpt\d|nul|prn|con|node_modules|export_credentials)(?:\.|$)/i.test(p)), 'Unsafe path '+file);
  return file;
}
function read(root,file) {
  let target=fs.realpathSync(root);
  for(const part of safe(file).split('/')) {
    target=path.join(target,part);
    const stat=fs.lstatSync(target);
    check(!stat.isSymbolicLink() && (stat.isDirectory() || stat.isFile() && stat.nlink===1 && stat.size<=limit),'Unsafe entry '+file);
  }
  return fs.readFileSync(target);
}
function exact(o,keys) {
  check(o && Object.getPrototypeOf(o)===Object.prototype && Object.keys(o).every(k=>keys.includes(k)),'Unexpected metadata field');
}
function identity(m) {
  check(typeof m.id==='string' && id.test(m.id) && typeof m.version==='string' && version.test(m.version) &&
    typeof m.digest==='string' && hash.test(m.digest),'Expected exact identity');
}
function validate(m) {
  exact(m,['schema','id','version','kind','source','authors','parents','targets','permissions','license','licenseFile',
    'dependencies','example','effects','files','title','guide','failure','testedAt','changes','digest']);
  check(m.schema==='ga.hub.extension/1' && ['game','component','tool','asset','case','environment'].includes(m.kind),'Invalid extension');
  identity({...m,digest:'0'.repeat(64)});
  check(m.authors?.length && m.authors.every(a=>typeof a==='string'&&id.test(a)),'Author handles required');
  check(m.permissions && rights.every(k=>typeof m.permissions[k]==='boolean'),'Declare all permissions explicitly');
  exact(m.permissions,rights);
  check(['MIT','CC0-1.0','CC-BY-4.0','LicenseRef-Display','LicenseRef-Private'].includes(m.license),'Unknown license');
  if(m.license==='LicenseRef-Display')check(rights.slice(1).every(k=>!m.permissions[k]),'Display only');
  for(const key of ['guide','title','failure']) {
    exact(m[key],['zh','en']);
    check(text(m[key].zh)&&text(m[key].en),'Provide bilingual '+key);
  }
  check(Array.isArray(m.targets)&&m.targets.length && m.targets.every(t=>{
    exact(t,['adapter','platform','tested']);
    return typeof t.adapter==='string' && id.test(t.adapter) && typeof t.platform==='string' && id.test(t.platform)
      && Array.isArray(t.tested) && t.tested.length && t.tested.every(v=>typeof v==='string' && version.test(v));
  }),'Invalid target');
  check(m.effects?.length && m.effects.every(text) && text(m.changes) &&
    /^\d{4}-\d{2}-\d{2}$/.test(m.testedAt),'Missing effects, change notes or test date');
  if(m.source){exact(m.source,['id','version','digest']);identity(m.source);}
  for(const links of [m.dependencies,m.parents]){
    check(Array.isArray(links) && links.length<=128 && new Set(links.map(ref)).size===links.length,'Invalid or duplicate references');
  }
  for(const d of m.dependencies){exact(d,['id','version','digest']);identity(d);}
  for(const p of m.parents){
    exact(p,['id','version','digest','authors','changes']);
    identity(p);
    check(text(p.changes) && p.authors?.length,'Missing parent attribution');
  }
  check(m.files.length>0 && m.files.length<=128,'File count');
  const seen=new Set();
  for(const f of m.files) {
    exact(f,['path','license']);
    const name=safe(f.path).toLowerCase();
    check(!seen.has(name) && f.license===m.license,'Duplicate or incompatible license '+name);
    seen.add(name);
  }
  for(const file of [m.licenseFile,m.example])check(m.files.some(f=>f.path===file),'Missing '+file);
  check(Buffer.byteLength(JSON.stringify(m))<=65536,'Metadata exceeds 64 KiB');
  check(!privateData.test(JSON.stringify(m)),'Private metadata');
}

export function preview(root,manifest) {
  validate(manifest);
  const {digest:prior,...metadata}=manifest;
  let bytes=0;
  const files=manifest.files.map(({path:file})=>{
    const b=read(root,file);
    bytes+=b.length;
    check(bytes<=limit,'Package exceeds 8 MiB');
    const binary=/\.(?:png|ogg|wav|glb)$/i.test(file);
    const code=/\.(?:gd|js|mjs|cs|gdshader|tscn|tres|godot)$/i.test(file);
    check(binary || code || /(?:^|\/)LICENSE$|\.(?:md|txt|json|csv)$/i.test(file),'Unsupported type '+file);
    check(!privateData.test(b.toString()) && (binary || Buffer.from(b.toString()).equals(b) && !b.includes(0)), 'Private or invalid content '+file);
    if(file===manifest.licenseFile)check(!binary&&!code&&text(b.toString()),'Missing license text');
    return {path:file,kind:binary?'binary':code?'code':'data',digest:digest(b),data:b.toString('base64')};
  });
  const fingerprint=digest({metadata,files});
  check(!prior || prior===fingerprint,'Stale package digest');
  return {manifest:{...metadata,digest:fingerprint},bytes,files};
}
export function summary(pkg) {
  return {...pkg.manifest,ref:ref(pkg.manifest),bytes:pkg.bytes,
    contents:pkg.files.map(({data,...f})=>f),excluded:'All files outside the selection'};
}
function verify(pkg) {
  const {digest:expected,...metadata}=pkg.manifest;
  validate(metadata);
  check(hash.test(expected)&&digest({metadata,files:pkg.files})===expected,'Package digest mismatch');
  check(metadata.files.length===pkg.files.length && pkg.files.every((f,i)=>f.path===metadata.files[i].path &&
    digest(Buffer.from(f.data,'base64'))===f.digest),'File digest mismatch');
}
export const empty=()=>({schema:'ga.hub.mirror/1',entries:[],history:[],events:[]});
function find(db,pinned) {
  const e=db.entries.find(e=>ref(e.pkg.manifest)===pinned);
  check(e,'Unknown or mismatched reference '+pinned);
  return e;
}
function closure(db,root,permissions=[]) {
  const out=new Map(),stack=new Set();
  function visit(e) {
    const m=e.pkg.manifest;
    check(!stack.has(m.id),'Dependency cycle '+m.id);
    check(e===root || ['published','deprecated'].includes(e.status),'Unavailable dependency '+pin(m));
    for(const key of permissions)check(m.permissions[key],pin(m)+' denies '+key);
    if(out.has(m.id)){
      check(out.get(m.id)===e,'Conflicting dependency '+m.id);
      return;
    }
    verify(e.pkg);
    stack.add(m.id);
    for(const d of m.dependencies)visit(find(db,ref(d)));
    stack.delete(m.id);
    out.set(m.id,e);
  }
  visit(root);
  return [...out.values()];
}
export function submit(db,pkg) {
  const m=pkg.manifest;
  check(!db.entries.some(e=>pin(e.pkg.manifest)===pin(m)),'Immutable version');
  for(const p of m.parents){
    const parent=find(db,ref(p));
    const original=parent.pkg.manifest;
    check(['published','deprecated'].includes(parent.status) && original.permissions.modify &&
      original.permissions.reuse && original.permissions.distribute &&
      JSON.stringify(p.authors)===JSON.stringify(original.authors),'Parent permission or attribution mismatch');
    for(const k of rights)check(!m.permissions[k] || original.permissions[k],'Parent denies '+k);
  }
  const root=fs.mkdtempSync(path.join(tmpdir(),'ga-component-'));
  try {unpack(pkg,path.join(root,'selection'));} finally {fs.rmSync(root,{recursive:true,force:true});}
  const e={pkg,status:'pending'};
  closure(db,e,rights.filter(k=>m.permissions[k]));
  db.entries.push(e);
  return summary(pkg);
}
const transitions={pending:['published','rejected','withdrawn'],published:['deprecated','withdrawn'],deprecated:['withdrawn']};
export function moderate(db,pinned,action,reason,actor) {
  const e=find(db,pinned);
  check(text(reason)&&id.test(actor)&&typeof actor==='string','Provide a reason and reviewer');
  if(action==='appeal'||action==='report') {
    if(action==='appeal')check(['withdrawn','rejected'].includes(e.status),'Nothing to appeal');
  } else {
    check(typeof action==='string' && transitions[e.status]?.includes(action),'Invalid review transition');
    if(action==='published'){
      check(!e.pkg.manifest.authors.includes(actor),'Independent reviewer required');
      closure(db,e,rights.filter(k=>e.pkg.manifest.permissions[k]));
    }
    e.status=action;
    e.note=reason;
    if(action==='withdrawn')for(const f of e.pkg.files)delete f.data;
  }
  const event={pinned,action,reason,actor,time:new Date().toISOString()};
  db.history.push(event);
  return event;
}
export function discover(db,{query='',adapter,engine,platform,license,budget,require=[],kind,source}={}) {
  check(Array.isArray(require)&&require.every(k=>rights.includes(k)),'Unknown permission');
  return db.entries.flatMap(e=>{
    const m=e.pkg.manifest;
    if(e.status!=='published'||kind&&kind!==m.kind||source&&source!==m.source?.id)return [];
    let tree;
    try{tree=closure(db,e,['display',...require]);}catch{return [];}
    const bytes=tree.reduce((sum,item)=>sum+item.pkg.bytes,0);
    if(budget!==undefined && !(bytes<=Number(budget)))return [];
    for(const {pkg:{manifest:d}} of tree){
      if(license&&license!==d.license || !d.targets.some(t=>(!adapter||adapter===t.adapter)&&
        (!engine||t.tested.includes(engine))&&(!platform||platform===t.platform||t.platform==='any')))return [];
    }
    const words=query.toLowerCase().match(/[a-z0-9-]+|[\u3400-\u9fff]/g)||[];
    const haystack=JSON.stringify([m.id,m.effects,m.title,m.guide]).toLowerCase();
    const hits=words.filter(w=>haystack.includes(w));
    if(words.length&&!hits.length)return [];
    const active=new Set();
    for(const v of db.events){
      if(v.sourceDigest!==m.digest||m.authors.includes(v.author)||v.project===m.source?.id)continue;
      const k=v.author+'/'+v.project;
      if(v.kind==='retained')active.add(k);
      if(v.kind==='removed')active.delete(k);
    }
    const retained=active.size;
    return [{...summary(e.pkg),totalBytes:bytes,matched:hits,retained,
      variants:db.entries.filter(v=>v.status==='published'&&v.pkg.manifest.permissions.display&&
        v.pkg.manifest.parents.some(p=>ref(p)===ref(m))).map(v=>ref(v.pkg.manifest))}];
  }).sort((a,b)=>b.matched.length-a.matched.length||b.retained-a.retained||b.testedAt.localeCompare(a.testedAt));
}
function unpack(pkg,dir) {
  verify(pkg);
  fs.mkdirSync(dir);
  for(const f of pkg.files) {
    const name=path.join(dir,safe(f.path));
    fs.mkdirSync(path.dirname(name),{recursive:true});
    fs.writeFileSync(name,Buffer.from(f.data,'base64'),{flag:'wx'});
  }
  check(preview(dir,pkg.manifest).bytes===pkg.bytes,'Package size mismatch');
}
export function install(db,pinned,target,require=[],filters={}) {
  return materialize(db,pinned,target,['reuse','modify',...require],filters);
}
export function stageExample(db,pinned,target) {
  return materialize(db,pinned,target,['evaluate'],{adapter:'godot',platform:'macos'});
}
function materialize(db,pinned,target,require,filters) {
  const e=find(db,pinned);
  check(['published','deprecated'].includes(e.status),'Unavailable version');
  check(require.every(k=>rights.includes(k)),'Unknown permission');
  const tree=closure(db,e,require);
  const {adapter,platform,engine,license,budget}=filters;
  if(budget!==undefined)check(tree.reduce((sum,row)=>sum+row.pkg.bytes,0)<=Number(budget),'Budget exceeded');
  for(const {pkg:{manifest:m}} of tree) {
    check(!license||license===m.license,'License mismatch '+pin(m));
    check(m.targets.some(t=>(!adapter||adapter===t.adapter)&&(!platform||t.platform==='any'||platform===t.platform)
      && (!engine||t.tested.includes(engine))),'Incompatible target '+pin(m)+' tested '+JSON.stringify(m.targets));
  }
  const lock={schema:'ga.hub.lock/1',root:pinned,packages:tree.map(item=>({
    ...summary(item.pkg),notice:item.status==='deprecated'?item.note:null
  }))};
  const temp=fs.mkdtempSync(path.join(path.dirname(path.resolve(target)),'.hub-'));
  try {
    for(const {pkg} of tree)unpack(pkg,path.join(temp,pkg.manifest.id));
    fs.writeFileSync(path.join(temp,'hub-lock.json'),JSON.stringify(lock,null,2),{flag:'wx'});
    fs.mkdirSync(target);
    try {fs.renameSync(temp,target);}catch(err){fs.rmdirSync(target);throw err;}
    return lock;
  } finally {fs.rmSync(temp,{recursive:true,force:true});}
}
export function audit(db,target) {
  const lock=JSON.parse(read(target,'hub-lock.json'));
  check(lock.schema==='ga.hub.lock/1','Invalid lock');
  const root=find(db,lock.root);
  const visited=new Set();
  function scan(item) {
    if(visited.has(item))return;
    visited.add(item);
    for(const d of item.pkg.manifest.dependencies)scan(find(db,ref(d)));
  }
  scan(root);
  check(lock.packages.length===visited.size && [...visited].every(e=>
    lock.packages.some(p=>p.ref===ref(e.pkg.manifest) && p.digest===e.pkg.manifest.digest)), 'Modified lock');
  return [...visited].map(({pkg,status,note})=>{
    const m=pkg.manifest;
    const changed=pkg.files.filter(f=>{
      try{return digest(read(target,m.id+'/'+f.path))!==f.digest;}catch{return true;}
    }).map(f=>f.path);
    return {ref:ref(m),authors:m.authors,license:m.license,status,note,changed};
  });
}

// The downstream identity must come from a reviewed public release, never
// from the installation path, a workstation ID or an unauthenticated beacon.
export function admit(db,record,release) {
  const {kind,sourceDigest,sourceVersion,downstreamRevision,evidenceRef,consent}=record;
  check(consent===true && release.public===true && release.revision===downstreamRevision &&
    hash.test(downstreamRevision) && id.test(release.author) && id.test(release.project),'Public release and consent required');
  check(['shown','selected','locked','used','retained','removed'].includes(kind) && hash.test(evidenceRef),'Invalid evidence');
  const e=db.entries.find(x=>x.pkg.manifest.digest===sourceDigest);
  check(e?.status==='published' && e.pkg.manifest.version===sourceVersion &&
    e.pkg.manifest.permissions.display && release.proofs?.some(p=>p.ref===ref(e.pkg.manifest)&&p.digest===evidenceRef&&p.kind===kind),
    'Unverified source or evidence');
  check(typeof release.author==='string' && typeof release.project==='string' && typeof evidenceRef==='string'
    && typeof downstreamRevision==='string','Expected public IDs');
  const entry={kind,sourceVersion,sourceDigest,downstreamRevision,evidenceRef,consent,
    author:release.author,project:release.project};
  const eventId=digest(entry);
  if(!db.events.some(v=>v.eventId===eventId))db.events.push({...entry,eventId,time:new Date().toISOString()});
  return eventId;
}
export function library() {
  const db=empty();
  for(const name of ['pier','beacon','breaker']){
    const root=new URL('./library/'+name+'/',import.meta.url);
    const pkg=preview(root,JSON.parse(fs.readFileSync(new URL('extension.json',root))));
    // Curated first-party recipes shipped with this checkout.
    db.entries.push({pkg,status:'published'});
  }
  return db;
}

// A mirror accepts lifecycle updates from the selected upstream only for
// exact, already cached references. Never replace private forks or roll back.
export function sync(db,upstream) {
  check(upstream.schema===db.schema,'Invalid upstream');
  const notices=[];
  for(const e of db.entries){
    if(!['published','deprecated'].includes(e.status))continue;
    const pinned=ref(e.pkg.manifest);
    const source=upstream.entries.find(row=>ref(row.pkg.manifest)===pinned);
    if(!source||!['deprecated','withdrawn'].includes(source.status)||e.status===source.status)continue;
    check(text(source.note),'Missing lifecycle note');
    moderate(db,pinned,source.status,source.note,'mirror');
    notices.push({pinned,status:e.status,note:e.note});
  }
  return notices;
}

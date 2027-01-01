import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';

const hash=data=>createHash('sha256').update(data).digest('hex');
const check=(valid,msg)=>{if(!valid)throw Error(msg);};

function fileHash(file){
  const hasher=createHash('sha256'),chunk=Buffer.alloc(1024*1024);
  const fd=fs.openSync(file,'r');
  try{
    for(let n;(n=fs.readSync(fd,chunk,0,chunk.length,null))>0;)hasher.update(chunk.subarray(0,n));
    return hasher.digest('hex');
  }finally{fs.closeSync(fd);}
}

// A binding resolves async calls after the matching Steam completion callback.
export function steam({stats,ugc,cloud}){
  const writes=new Map();
  async function read(slot){
    check(typeof slot==='string'&&/^[a-z0-9_-]{1,48}$/i.test(slot),'Invalid slot');
    const bytes=await cloud.FileRead(slot+'.json');
    if(bytes==null)return null;
    const remote=JSON.parse(Buffer.from(bytes).toString());
    check(remote&&Object.hasOwn(remote,'value')&&remote.version===hash(JSON.stringify(remote.value)),
      'Corrupt remote save');
    return remote;
  }
  return {
    read,
    async unlock(id){
      check(config.achievements.includes(id),'Unknown achievement');
      check(await stats.SetAchievement(id)&&await stats.StoreStats(),'Achievement not stored');
    },
    async update(item,title,folder,preview){
      check(config.app&&/^[1-9][0-9]*$/.test(item)&&typeof item==='string','Missing app or item');
      check(path.isAbsolute(folder)&&path.isAbsolute(preview)&&fs.statSync(folder).isDirectory()&&
        fs.statSync(preview).isFile(),'Expected local Workshop files');
      const handle=await ugc.StartItemUpdate(config.app,item);
      check(handle&&await ugc.SetItemTitle(handle,title)&&await ugc.SetItemContent(handle,folder)&&
        await ugc.SetItemPreview(handle,preview),'Workshop metadata rejected');
      check(await ugc.SubmitItemUpdate(handle,'Content revision'),'Workshop update failed');
    },
    async sync(slot,value,base=null){
      const data=JSON.stringify(value);
      check(data&&Buffer.byteLength(data)<=1024*1024,'Save too large');
      const version=hash(data),local=JSON.parse(data);
      const task=(writes.get(slot)??Promise.resolve()).catch(()=>{}).then(async()=>{
        const remote=await read(slot);
        if(remote?.version===version)return {version,unchanged:true};
        if((remote?.version??null)!==base)return {conflict:true,remote,local};
        const bytes=Buffer.from(JSON.stringify({version,value:local}));
        check(await cloud.FileWrite(slot+'.json',bytes),'Cloud write failed');
        const saved=await read(slot);
        return saved?.version===version?{version}:{conflict:true,remote:saved,local};
      });
      writes.set(slot,task);
      try{return await task;}finally{if(writes.get(slot)===task)writes.delete(slot);}
    }
  };
}

// Bind one local account DB to one initialized platform session.
// Keep both sides of a conflict until an explicit choice and a fresh read.
export function offline(file,account,adapter,currentAccount){
  const {DatabaseSync}=process.getBuiltinModule('node:sqlite');
  check(typeof account==='string'&&account.length>0&&currentAccount()===account,'Account changed');
  const db=new DatabaseSync(file);
  db.exec(`PRAGMA busy_timeout=3000;
    CREATE TABLE IF NOT EXISTS pending(owner TEXT,kind TEXT,name TEXT,body TEXT,base TEXT,
      PRIMARY KEY(owner,kind,name))`);
  const owner=JSON.stringify([config.app,account]);
  let running=false;
  const same=()=>check(currentAccount()===account,'Account changed');
  function pending(){
    same();
    return db.prepare('SELECT kind,name,body,base FROM pending WHERE owner=? ORDER BY rowid').all(owner)
      .map(({body,...row})=>({...row,value:JSON.parse(body)}));
  }
  function queue(kind,name,value,base=null){
    same();
    const body=JSON.stringify(value);
    check(body&&Buffer.byteLength(body)<=1048576,'Save too large');
    const result=db.prepare('INSERT OR IGNORE INTO pending VALUES(?,?,?,?,?)').run(owner,kind,name,body,base);
    if(!result.changes){
      check(db.prepare('SELECT 1 FROM pending WHERE owner=? AND kind=? AND name=? AND body=? AND base IS ?')
        .get(owner,kind,name,body,base),'Resolve existing queued change first');
    }
  }
  async function flush(choices={}){
    same();
    check(!running,'Already syncing');
    running=true;
    const conflicts=[],completed=[];
    try{
      for(const row of pending()){
        const {kind,name,value,base}=row;
        same();
        let result;
        if(kind==='achievement')await adapter.unlock(name);
        else{
          const decision=Object.hasOwn(choices,name)?choices[name]:null;
          if(decision){
            check(['local','remote'].includes(decision.keep)&&Object.hasOwn(decision,'version'),'Select a version');
            const remote=await adapter.read(name);
            same();
            if((remote?.version??null)!==decision.version){
              conflicts.push({name,remote,local:value});continue;
            }
            if(decision.keep==='remote')result={remote};
            else result=await adapter.sync(name,value,decision.version);
          }else result=await adapter.sync(name,value,base);
          if(result.conflict){conflicts.push({name,...result});continue;}
        }
        same();
        check(db.prepare('DELETE FROM pending WHERE owner=? AND kind=? AND name=? AND body=? AND base IS ?')
          .run(owner,kind,name,JSON.stringify(value),base).changes===1,'Queued operation changed');
        completed.push({kind,name,...result});
      }
      return {completed,conflicts};
    }finally{running=false;}
  }
  return {pending,flush,
    unlock(name){check(config.achievements.includes(name),'Unknown achievement');queue('achievement',name,true);},
    save(name,value,base){
      check(typeof name==='string'&&/^[a-z0-9_-]{1,48}$/i.test(name),'Invalid slot');
      queue('save',name,value,base);
    },
    close(){check(!running,'Already syncing');db.close();}
  };
}

function inventory(root){
  check(fs.lstatSync(root).isDirectory(),'Expected a build directory');
  const files=[];
  function visit(rel){
    const file=path.join(root,rel),s=fs.lstatSync(file);
    if(s.isDirectory()){
      const portable=new Set();
      for(const child of fs.readdirSync(file).sort()){
        const key=child.normalize('NFC').toLowerCase();
        check(!portable.has(key)&&!/[<>:"/\\|?*\x00-\x1f]|[. ]$/.test(child)&&
          !/^(con|prn|aux|nul|lpt[1-9]|com[1-9])(\.|$)/i.test(child),'Nonportable build path '+child);
        portable.add(key);
        check(!child.startsWith('.')&&!/^(production|node_modules|steam_appid.txt)$/i.test(child)&&
          !/\.(pem|key|p12|db|sqlite3?|env)(?:-(?:wal|shm|journal))?$/i.test(child),'Review private file '+child);
        visit(rel?rel+'/'+child:child);
      }
    }else{
      check(s.isFile()&&s.nlink===1,'Expected regular file');
      files.push({file:rel,bytes:s.size,sha256:fileHash(file)});
    }
  }
  visit('');
  check(files.some(f=>f.file===config.entry&&f.bytes),'Missing entry');
  const blockers=[];
  if(!config.app||!config.depot)blockers.push('Configure AppID and DepotID');
  if(config.rights!=='reviewed')blockers.push('Review rights');
  return {...config,files,blockers,previewOnly:true,platformVerified:false};
}

// Produce a local SteamPipe preview only. No SDK, login, upload or publishing.
export function stage(source,out){
  const root=fs.realpathSync(source);
  const target=path.join(fs.realpathSync(path.dirname(out)),path.basename(out));
  check(!fs.existsSync(target)&&!target.startsWith(root+path.sep),'Choose fresh output outside the build');
  const report=inventory(root),{files}=report;
  const temp=fs.mkdtempSync(path.join(path.dirname(target),'.stage-'));
  try{
    for(const {file,sha256} of files){
      const dst=path.join(temp,'content',file);
      fs.mkdirSync(path.dirname(dst),{recursive:true});
      fs.copyFileSync(path.join(root,file),dst);
      check(fileHash(dst)===sha256,'Build changed');
    }
    fs.writeFileSync(path.join(temp,'store.json'),JSON.stringify(report,null,2));
    fs.writeFileSync(path.join(temp,'preview.vdf'),vdf());
    check(!fs.existsSync(target),'Output exists');
    fs.renameSync(temp,target);
    return report;
  }finally{fs.rmSync(temp,{force:true,recursive:true});}
}
function vdf(){
  return `"AppBuild"
{
  "AppID" "${config.app}"
  "Preview" "1"
  "ContentRoot" "content"
  "BuildOutput" "output"
  "Depots"
  {
    "${config.depot}"
    {
      "FileMapping" { "LocalPath" "*" "DepotPath" "." "Recursive" "1" }
    }
  }
}
`;
}

export function verifyStage(dir,pin){
  function read(name){
    const file=path.join(dir,name),stat=fs.lstatSync(file);
    check(stat.isFile()&&stat.nlink===1,'Invalid package metadata');
    return fs.readFileSync(file,'utf8');
  }
  check(fs.lstatSync(dir).isDirectory()&&fs.readdirSync(dir).sort().join('/')==='content/preview.vdf/store.json',
    'Unexpected package files');
  const report=inventory(path.join(dir,'content'));
  const manifest=read('store.json');
  check(manifest===JSON.stringify(report,null,2),'Manifest or package contents changed');
  check(read('preview.vdf')===vdf(),'Preview script changed');
  const digest=hash(manifest);
  check(pin===undefined||pin===digest,'Different approved build');
  return {digest,blockers:report.blockers,files:report.files.length,previewOnly:true,platformVerified:false};
}

if(process.argv[1]&&fs.existsSync(process.argv[1])&&pathToFileURL(fs.realpathSync(process.argv[1])).href===import.meta.url){
  const [op,source,out]=process.argv.slice(2);
  check(['stage','verify'].includes(op),'Use stage BUILD OUT or verify OUT [expectedDigest]');
  if(op==='stage')stage(source,out);
  const result=op==='stage'?verifyStage(out):verifyStage(source,out);
  console.log(JSON.stringify(result,null,2));
  if(result.blockers.length)process.exitCode=2;
}

// Run inside a reviewed tables bundle. Destinations are existing content directories.
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';

const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const fail=message=>{throw Error(message);};
const stat=file=>fs.lstatSync(file,{throwIfNoEntry:false});

export function sync(bundle,expected,revision,targets,preview=false){
  const {revisions}=JSON.parse(fs.readFileSync(path.join(bundle,'versions.json')));
  function read(version){
    const bytes=fs.readFileSync(path.join(bundle,'config-'+version+'.json'));
    if(sha(bytes)!==revisions[version-1]?.sha256||JSON.parse(bytes).revision!==version)fail('Broken revision '+version);
    return bytes;
  }
  if(!Number.isSafeInteger(expected)||expected<0||!Number.isSafeInteger(revision)||revision<1||!targets.length)
    fail('Expected previous version, new version and content directories');
  const before=expected?read(expected):null,after=read(revision);
  const files=targets.map(dir=>path.join(fs.realpathSync(dir),'ga-config.json'));
  if(new Set(files).size!==files.length)fail('Duplicate destination');
  function verify(file,bytes){
    const info=stat(file);
    if(bytes===null?!info:info?.isFile()&&info.nlink===1&&fs.readFileSync(file).equals(bytes))return;
    fail('Conflict at '+file);
  }
  const changes=[],locks=[];
  let committed=false;
  const report={expected,revision,files,sha256:sha(after),preview};
  for(const file of files)verify(file,before);
  if(preview)return report;
  try{
    for(const file of files){
      const lock=file+'.lock';
      fs.mkdirSync(lock);
      locks.push(lock);
      verify(file,before);
      fs.writeFileSync(path.join(lock,'next'),after,{flag:'wx'});
    }
    for(const file of files){
      const lock=file+'.lock';
      verify(file,before);
      if(before)fs.renameSync(file,path.join(lock,'old'));
      const change={file,lock,installed:false};
      changes.push(change);
      if(before)verify(path.join(lock,'old'),before);
      fs.linkSync(path.join(lock,'next'),file);
      change.installed=true;
      fs.unlinkSync(path.join(lock,'next'));
    }
    for(const file of files)verify(file,after);
    committed=true;
    return report;
  }catch(error){
    const failures=[];
    for(const {file,lock,installed} of changes.reverse()){
      try{
        if(installed){
          const next=path.join(lock,'next');
          if(stat(next))fs.unlinkSync(next);
          verify(file,after);
          fs.unlinkSync(file);
        }
        if(before){
          if(stat(file))fail('Concurrent edit. Recover from '+lock);
          fs.renameSync(path.join(lock,'old'),file);
        }
      }catch(problem){failures.push(problem.message);}
    }
    if(failures.length)throw Error(error.message+'. Check retained locks: '+failures.join(', '),{cause:error});
    throw error;
  }finally{
    // After all destinations verify, a cleanup failure cannot trigger a partial rollback.
    const retained=[];
    for(const lock of locks){
      try{
        const temp=path.join(lock,'next');
        if(stat(temp))fs.unlinkSync(temp);
        if(committed&&before)fs.unlinkSync(path.join(lock,'old'));
        if(!fs.readdirSync(lock).length)fs.rmdirSync(lock);
      }catch{retained.push(lock);}
    }
    if(retained.length&&committed)report.retainedLocks=retained;
  }
}

if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const [from,to,...args]=process.argv.slice(2);
  console.log(JSON.stringify(sync(path.dirname(process.argv[1]),Number(from),Number(to),
    args.filter(s=>s!=='--preview'),args.includes('--preview'))));
}

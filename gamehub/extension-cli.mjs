import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {randomUUID} from 'node:crypto';
import {engineInventory} from '../harness/cli/lib/doctor-engines.mjs';
import {requireThat as check} from '../harness/cli/lib/project/core/index.mjs';
import {preview,summary,discover,install,stageExample,audit,library,empty,submit,moderate,admit,sync} from './extensions.mjs';

const json=file=>JSON.parse(fs.readFileSync(file));
function trial(db,pinned) {
  check(process.platform==='darwin' && fs.existsSync('/usr/bin/sandbox-exec'),'Requires macOS sandbox-exec',3);
  const godot=engineInventory({godotOnly:true}).godot?.bin;
  check(godot,'Godot required',3);
  const temp=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'ga-trial-')));
  try {
    const lock=stageExample(db,pinned,path.join(temp,'parts'));
    const item=lock.packages.at(-1);
    check(item.example==='project.godot','Expected Godot example');
    const root=path.join(temp,'parts',item.id);
    check(!/["\\\n]/.test(temp+fs.realpathSync(godot)),'Unsafe executable or temporary path');
    const policy=`(version 1)(deny default)(import "system.sb")(deny network*)(allow process-exec (literal "${fs.realpathSync(godot)}"))
      (allow sysctl-read mach-lookup file-read-metadata)
      (allow file-read* (subpath "/System")(subpath "/usr")(subpath "/Library/Apple")
        (subpath "/private/var/db/dyld")(subpath "/dev")(subpath "${temp}")(literal "${fs.realpathSync(godot)}"))
      (allow file-write* (subpath "${temp}")(literal "/dev/null"))`;
    const r=spawnSync('/usr/bin/sandbox-exec',['-p',policy,godot,'--headless','--path',root,'--quit-after','120'],
      {cwd:temp,env:{HOME:temp,TMPDIR:temp},timeout:12000,maxBuffer:256*1024,encoding:'utf8',killSignal:'SIGKILL'});
    // macOS denies system trust-store access inside the offline trial.
    const diagnostics=r.stderr.replace(/ERROR: Condition "ret != noErr" is true. Returning: ""\s+at: get_system_ca_certificates \(platform\/macos\/os_macos.mm:\d+\)/g,'');
    check(r.status===0 && !/ERROR:/.test(diagnostics) && /^EXAMPLE_OK /m.test(r.stdout),
      'Example failed '+(r.error?.message||r.stderr+' '+r.stdout).slice(-600),5);
    return {pinned,offline:true,diagnostics:r.stderr,test:r.stdout.match(/^EXAMPLE_OK .+$/m)[0]};
  } finally {fs.rmSync(temp,{recursive:true,force:true});}
}
export function component(args) {
  const [,action,pinned]=args._;
  if(args.agx)return import('./agx-components.mjs').then(m=>m.onlineComponent(args));
  check(args.limit===undefined && args.offset===undefined,'Pagination requires find --agx');
  const file=args.library && path.resolve(args.library);
  const change=['submit','review','feedback','mirror','sync'].includes(action);
  if(change)check(file,'Choose a writable --library file');
  let fd;
  try {
    if(change)fd=fs.openSync(file+'.lock','wx',0o600);
    const db=file?(fs.existsSync(file)?json(file):action==='submit'?empty():action==='mirror'?library():null):library();
    check(db?.schema==='ga.hub.mirror/1','Missing mirror');
    let result;
    const required=args.require?.split(',')??[];
    switch(action) {
      case 'find':result=discover(db,{...args,require:required,query:pinned??args.query});break;
      case 'mirror':check(!fs.existsSync(file),'Choose a new mirror file');result=discover(db);break;
      case 'sync':result=sync(db,json(args.input));break;
      case 'preview':
      case 'submit':{
        const pkg=preview(args.project,json(args.input));
        result=action==='submit'?submit(db,pkg):summary(pkg);
        break;
      }
      case 'review':result=moderate(db,pinned,args.status,args.reason,args.actor);break;
      case 'history':result={reviews:db.history.filter(h=>h.pinned===pinned),events:db.events.filter(e=>pinned.endsWith('#'+e.sourceDigest))};break;
      case 'feedback':result=admit(db,json(args.input),json(args.release));break;
      case 'install':result=install(db,pinned,args.out,required,args);break;
      case 'audit':result=audit(db,args.project);break;
      case 'try':result=trial(db,pinned);break;
      default:throw Error('Expected find, mirror, sync, preview, submit, review, history, feedback, install, audit or try');
    }
    if(change){
      const tmp=file+'.'+randomUUID();
      fs.writeFileSync(tmp,JSON.stringify(db),{flag:'wx',mode:0o600});
      fs.renameSync(tmp,file);
    }
    return result;
  } finally {
    if(fd!==undefined){fs.closeSync(fd);fs.unlinkSync(file+'.lock');}
  }
}

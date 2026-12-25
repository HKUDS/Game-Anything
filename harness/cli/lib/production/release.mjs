import { isDeepStrictEqual } from 'node:util';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { digest, requireThat } from '../project/core/index.mjs';
import { fileDigest } from '../project/core/files.mjs';
import { build, inventory, machine, playOnce, scenario } from '../runtime/runner.mjs';

// Rehearse a file-level patch on a second clean extraction. No original install is touched.
function delta(old, next, archives, scratch, folder) {
  const previous=new Map(old.files.map(([name,hash,mode])=>[name,[hash,mode]]));
  const changed=next.files.filter(([name,hash,mode])=>{
    const prior=previous.get(name);
    return !prior || prior[0]!==hash || prior[1]!==mode;
  });
  const keep=new Set(next.files.map(([name])=>name));
  const removed=old.files.map(([name])=>name).filter(name=>!keep.has(name));
  const stage=path.join(scratch,'patch');
  fs.mkdirSync(stage);
  for (const [name,hash,mode] of changed) {
    const dst=path.join(stage,name);
    fs.mkdirSync(path.dirname(dst),{recursive:true});
    fs.copyFileSync(path.join(next.root,name),dst);
    fs.chmodSync(dst,mode);
    requireThat(fileDigest(dst)===hash,'Source changed during patch creation',4);
  }
  const archive=path.join(folder,'delta.tar.gz');
  execFileSync('tar',['-czf',archive,'-C',stage,'.'],{env:{...process.env,COPYFILE_DISABLE:'1'}});
  const dir=path.join(scratch,'patched');
  fs.mkdirSync(dir);
  execFileSync('tar',['-xzpf',archives[0].filename,'-C',dir]);
  requireThat(digest(inventory(dir))===digest(old.files),'Unexpected base installation',5);
  for (const name of removed) fs.unlinkSync(path.join(dir,name));
  for (const [name] of changed) {
    const file=path.join(dir,name);
    if (fs.existsSync(file)) fs.rmSync(file,{recursive:true});
  }
  execFileSync('tar',['-xzpf',archive,'-C',dir]);
  requireThat(digest(inventory(dir))===digest(next.files),'Incremental update differs from full install',5);
  const manifest={base:old.id,target:next.id,archive,digest:fileDigest(archive),changed,removed};
  fs.writeFileSync(path.join(folder,'delta.json'),JSON.stringify(manifest,null,2),{flag:'wx'});
  return manifest;
}

export function rehearse({ previous, candidate, first, upgrade, rollback, rights, languages, saveVersions, offline = true, destination }) {
  requireThat(!offline || (process.platform === 'darwin' && fs.existsSync('/usr/bin/sandbox-exec')),
    'Offline enforcement unavailable. Use offline:false for a connected rehearsal only.',3);
  const old = build(previous,first.scene), next = build(candidate,upgrade.scene);
  requireThat(old.id !== next.id, 'Use two different builds');
  requireThat(Array.isArray(rights) && rights.length && rights.every(r => r.asset && r.license && r.owner) &&
    Array.isArray(languages) && languages.length && languages.every(l=>typeof l === 'string' && l.trim()),
    'Provide asset rights and language declarations');
  requireThat(Array.isArray(saveVersions) && saveVersions.length === 2 && saveVersions.every(Number.isSafeInteger),
    'Specify previous and updated saveVersions');
  const routes = [first,upgrade,rollback].map(scenario);
  const dir = fs.realpathSync(destination);
  for (const pkg of [old,next]) {
    const rel = path.relative(pkg.root,dir);
    requireThat(rel === '..' || rel.startsWith('..'+path.sep) || path.isAbsolute(rel),'Store releases outside builds');
  }
  const folder = fs.mkdtempSync(path.join(dir,'candidate-'));
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(),'ga-install-'));
  const save = (name,data) => {
    const filename=path.join(folder,name);
    fs.writeFileSync(filename,JSON.stringify(data,null,2),{flag:'wx',mode:0o600});
    return filename;
  };
  const steps=[];
  const receipt={schema:'ga.release/1',folder, machine:machine(), offline, rights, languages, saveVersions,
    previous:old.id,candidate:next.id,steps, issues:[], status:'failed'};
  try {
    const archives=[old,next].map((pkg,i)=>{
      const filename=path.join(folder,i?'update.tar.gz':'previous.tar.gz');
      execFileSync('tar',['-czf',filename,'-C',pkg.root,'.'],{env:{...process.env,COPYFILE_DISABLE:'1'}});
      return {filename,digest:fileDigest(filename),command:pkg.command,runner:pkg.runner};
    });
    receipt.archives=archives;
    receipt.delta=delta(old,next,archives,scratch,folder);
    const install = (index, label, route) => {
      const pkg=index?next:old;
      const archive=archives[index];
      requireThat(fileDigest(archive.filename) === archive.digest,'Archive changed',4);
      const cwd=path.join(scratch,index?'patched':label);
      if (index) {
        const clean=path.join(scratch,'full');
        fs.mkdirSync(clean);
        execFileSync('tar',['-xzpf',archive.filename,'-C',clean]);
        requireThat(digest(inventory(clean))===digest(pkg.files),'Full install differs from the candidate',5);
      } else {
        fs.mkdirSync(cwd);
        execFileSync('tar',['-xzpf',archive.filename,'-C',cwd]);
      }
      const result=playOnce(pkg,route,cwd,offline);
      steps.push({ label, inputSave:digest([route.save]), ...result });
      requireThat(!result.difference && result.observed.save?.version === saveVersions[index], 'Checkpoint or save failed at '+label,5);
      const state = result.observed.save;
      requireThat(Object.keys(state).some(k=>k !== 'version'), 'Version-only save at '+label,5);
      if (label !== 'first') {
        requireThat(isDeepStrictEqual(result.observed.loadedSave,route.save), 'Missing restored state at '+label,5);
        requireThat(route.expected.length > 0, 'Missing continuation assertion',5);
      }
      return state;
    };
    const backup=save('previous-save.json',install(0,'first',routes[0]));
    const original=fileDigest(backup);
    const restore=()=>JSON.parse(fs.readFileSync(backup,'utf8'));
    const migrated=install(1,'upgrade',{...routes[1],save:restore()});
    save('updated-save.json',migrated);
    requireThat(fileDigest(backup)===original,'Old save overwritten',5);
    save('rollback-save.json',install(0,'rollback',{...routes[2],save:restore()}));
    if (!offline) receipt.issues.push('Network isolation not verified');
    if (old.runner || next.runner) receipt.issues.push('External runtime required');
    receipt.status=receipt.issues.length ? 'partial':'passed';
    fs.writeFileSync(path.join(folder,'INSTALL.txt'),[
      'Extract update.tar.gz into a new empty directory. Start the recorded command from that directory.',
      JSON.stringify(next.command),'For an incremental upgrade start with the exact previous build on a private copy.',
      'Delete paths in delta.json removed, extract delta.tar.gz and verify the target files before launching.',
      'Keep previous-save.json separate. Never overwrite it with the migrated save.',
      'For rollback extract previous.tar.gz into a different directory and use the preserved previous save.',
      JSON.stringify(old.command),'Declared languages and rights require publisher review. No signing or upload performed.',
    ].join('\n'));
    return receipt;
  } catch (e) {
    receipt.issues.push(e.message);
    e.message += ' See ' + folder;
    throw e;
  } finally {
    save('release.json',receipt);
    fs.rmSync(scratch,{recursive:true,force:true});
  }
}

// From repo root, with a trusted local checkout or installed package.
import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {metalLauncher} from '../../../lib/project/production/offscreen.mjs';

const [dest,pkg='.']=process.argv.slice(2);
if(!dest)throw Error('Specify a fresh results path');
const root=path.resolve(dest),cli=path.resolve(pkg,'harness/cli');
const here=fileURLToPath(new URL('.',import.meta.url));
fs.mkdirSync(root);
function run(name,cmd,args,options={}){
  const r=spawnSync(cmd,args,{encoding:'utf8',timeout:300000,...options});
  const log=r.stdout+'\n'+r.stderr;
  fs.writeFileSync(path.join(root,name+'.log'),log);
  if(r.status!==0)throw Error(name+' failed: '+(r.error||log.slice(-1400)));
  console.log(name+' OK');
  return log;
}
const space=path.join(root,'space');
run('build',process.execPath,[path.join(cli,'ga.mjs'),'project','invoke','--tool','dynamics','--operation','space',
  '--input',path.join(cli,'lib/project/production/examples/space.json'),'--out',space,'--json']);
const task=(name,...args)=>run(name,process.execPath,[path.join(here,name+'.mjs'),...args]);
task('wreck',space);
task('boom',space);
task('recovery',path.resolve(pkg));
task('site',space);
fs.copyFileSync(path.join(here,'site.gd'),path.join(space,'probe.gd'));
fs.writeFileSync(path.join(space,'project.godot'),'config_version=5\n[display]\nwindow/size/viewport_width=640\nwindow/size/viewport_height=360\nwindow/vsync/vsync_mode=0\n');
const {bin,flags,env}=metalLauncher();
for(const hz of ['30','60','120']){
  const log=run('godot'+hz,bin,[...flags,'--path',space,'--fixed-fps',hz,'--quit-after','800','--script','res://probe.gd'],{env,timeout:45000});
  if(!log.includes('PASS native')||/ERROR|instances were leaked/.test(log))throw Error(log.slice(-1200));
}
task('contract',path.join(root,'cafe'),space);
task('relay',path.join(root,'relay'),path.resolve(pkg));

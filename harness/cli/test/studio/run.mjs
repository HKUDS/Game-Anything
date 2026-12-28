// Explicit opt-in only. Run from checkout against the source or an offline installed CLI.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync,spawnSync} from 'node:child_process';
import {metalLauncher} from '../../lib/project/production/offscreen.mjs';

const [destination,packageRoot='.']=process.argv.slice(2);
if(!destination) throw Error('Specify a new evidence directory');
const root=path.resolve(destination), cli=path.resolve(packageRoot,'harness/cli');
const {bin,flags,env}=metalLauncher();
fs.mkdirSync(root);
const run=(file,...args)=>execFileSync(process.execPath,[file,...args],{encoding:'utf8'});
const probes=['atelier','dynamics','director','soundscape','handheld','weather','languages','pipeline'];
for(const name of probes) {
  const input=path.join(cli,'lib/project/production/examples',name+'.json');
  const receipt=run(path.join(cli,'ga.mjs'),'project','invoke','--tool',name,'--operation','build','--input',input,'--out',path.join(root,name),'--json');
  fs.writeFileSync(path.join(root,name+'-receipt.json'),receipt);
}
const pack=path.join(root,'packs');
console.log(run(path.join(root,'pipeline/compile.mjs'),'build',root,pack));
const web=(await import(path.join(pack,'assets.mjs'))).default;
if(web.length!==3 || web.find(item=>item.name==='dialogue').data[0].speaker!=='Finch') throw Error('Web pack mismatch');

for(const name of [...probes,'combined','save','merged']) {
  const dir=name==='pipeline'?pack:path.join(root,name);
  if(name==='save') fs.cpSync(path.join(root,'atelier'),dir,{recursive:true});
  if(name==='merged'){
    const input=JSON.parse(fs.readFileSync(path.join(cli,'lib/project/production/examples/atelier.json')));
    input.palette[0].color='#007744';
    const request=path.join(root,'recolor.json'), candidate=path.join(root,'candidate');
    fs.writeFileSync(request,JSON.stringify(input));
    run(path.join(cli,'ga.mjs'),'project','invoke','--tool','atelier','--operation','build','--input',request,'--out',candidate,'--json');
    console.log(run(path.join(candidate,'reimport.mjs'),path.join(root,'save'),candidate,dir));
  }
  if(name==='combined'){
    fs.mkdirSync(dir);
    for(const tool of ['atelier','director','languages','soundscape']){
      const receipt=JSON.parse(fs.readFileSync(path.join(root,tool+'-receipt.json')));
      fs.mkdirSync(path.join(dir,tool));
      for(const file of receipt.changed) fs.copyFileSync(path.join(root,tool,file),path.join(dir,tool,file));
    }
  }
  fs.copyFileSync(fileURLToPath(new URL(name+'.gd',import.meta.url)),path.join(dir,'probe.gd'));
  fs.writeFileSync(path.join(dir,'project.godot'),'config_version=5\n[display]\nwindow/size/viewport_width=640\nwindow/size/viewport_height=360\nwindow/vsync/vsync_mode=0\n');
  for(const hz of name==='dynamics'?[30,60,120]:[60]){
    const timing=['soundscape','combined'].includes(name)?['--max-fps','120']:['--fixed-fps',String(hz)];
    const r=spawnSync(bin,[...flags,'--path',dir,...timing,'--quit-after','1200','--script','res://probe.gd','--',String(hz)],
      {env,encoding:'utf8',timeout:45000});
    const log=r.stdout+'\n'+r.stderr;
    fs.writeFileSync(path.join(root,name+hz+'.log'),log);
    console.log(name,hz,log);
    if(r.status!==0 || !r.stdout.includes('PASS') || /ERROR|instances were leaked/.test(log)) throw Error('Probe failed '+name);
  }
}

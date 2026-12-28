import fs from 'node:fs';
import path from 'node:path';
import {execFileSync,spawnSync} from 'node:child_process';
import {metalLauncher} from '../../../lib/project/production/offscreen.mjs';
const [src,out,pkg='.']=process.argv.slice(2);
const cli=path.resolve(pkg,'harness/cli');
execFileSync(process.execPath,[cli+'/ga.mjs','project','invoke','--tool','weather','--operation','build','--input',cli+'/lib/project/production/examples/weather.json','--out',out,'--json']);
fs.copyFileSync(src,out+'/forest.json');
fs.copyFileSync(new URL('./forest.gd',import.meta.url),out+'/forest.gd');
fs.writeFileSync(out+'/project.godot','config_version=5\n[display]\nwindow/size/viewport_width=960\nwindow/size/viewport_height=540\nwindow/vsync/vsync_mode=0\n');
const {bin,flags,env}=metalLauncher();
const result=spawnSync(bin,[...flags,'--path',out,'--quit-after','3000','--script','res://forest.gd'],{env,timeout:45000,encoding:'utf8'});
const log=result.stdout+result.stderr;
fs.writeFileSync(out+'/metal.log',log);
if(result.status||!log.includes('PASS forest')||/ERROR|instances were leaked/.test(log))throw Error(log.slice(-900));

const rows=log.split('\n').filter(s=>s.startsWith('sample ')).map(s=>JSON.parse(s.slice(7)));
if(rows.length!==60||!log.includes('Apple')||!log.includes('Metal'))throw Error('Missing Metal frame samples');
const report={};
for(const size of [0,12,24,-1]){
  const samples=rows.filter(r=>r[0]===size);
  const ms=samples.map(r=>r[2]).sort((a,b)=>a-b);
  if(new Set(samples.map(r=>r[1])).size!==5||samples.some(r=>!(r[2]>0&&r[3]>0&&r[4]>=0&&r[4]<.01)))throw Error('Incomplete forest trial');
  report[size]={segments:ms.length,median:(ms[ms.length/2-1]+ms[ms.length/2])/2,p95:ms[Math.ceil(ms.length*.95)-1],
    maxError:Math.max(...samples.map(r=>r[4]))};
}
fs.writeFileSync(out+'/summary.json',JSON.stringify(report,null,2));
console.log(report);

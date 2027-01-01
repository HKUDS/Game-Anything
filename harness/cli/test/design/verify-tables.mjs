// Explicit local smoke test. Use a licensed Unity 6 editor in batch mode.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {setTimeout as delay} from 'node:timers/promises';
import {projectHost} from '../../lib/project/index.mjs';
import {writeBundle} from '../../lib/project/production/common.mjs';
import {sync} from '../../lib/project/production/sync.mjs';

const [root,workbook]=process.argv.slice(2);
const editor=process.env.GA_UNITY_EDITOR;
assert.ok(root&&editor&&fs.existsSync(editor),'Set GA_UNITY_EDITOR and pass a new output folder');
const input=JSON.parse(fs.readFileSync(workbook||new URL('../../lib/project/production/examples/tables.json',import.meta.url)));
// Classes.attack is text while Gear.attack is an integer. A typed consumer must skip unrelated rows.
if(!workbook)for(const book of input.history){
  const jobs=book.sheets.find(s=>s.name==='Classes');
  jobs.columns.push('attack:text');
  for(const row of jobs.rows)row.push('melee');
  const gear=book.sheets.find(s=>s.name==='Gear');
  gear.columns.push('total:long');
  for(const row of gear.rows)row.push(String(4294967297+input.history.indexOf(book)));
}
fs.mkdirSync(root);
const at=(...parts)=>path.resolve(root,...parts);
const bundle=at('tables'),project=at('unity'),assets=at('unity/Assets'),stream=at('unity/Assets/StreamingAssets');
writeBundle(bundle,projectHost().invoke('tables','build',input));
fs.mkdirSync(stream,{recursive:true});
if(input.history.every(book=>book.sheets.find(s=>s.name==='Gear').columns.includes('total:long')))
  fs.writeFileSync(at('unity/check-long'),'');
fs.mkdirSync(at('unity/Packages'));
fs.mkdirSync(at('unity/ProjectSettings'));
fs.writeFileSync(at('unity/Packages/manifest.json'),JSON.stringify({dependencies:{'com.unity.modules.jsonserialize':'1.0.0'}}));
const version=editor.match(/\/(6000\.\d+\.\d+f\d+)\//)?.[1]||process.env.GA_UNITY_VERSION;
assert.ok(version,'Supply GA_UNITY_VERSION when using a custom editor location');
fs.writeFileSync(at('unity/ProjectSettings/ProjectVersion.txt'),'m_EditorVersion: '+version+'\n');
fs.copyFileSync(path.join(bundle,'ConfigReader.cs'),path.join(assets,'ConfigReader.cs'));
fs.copyFileSync(new URL('CheckTables.cs',import.meta.url),path.join(assets,'CheckTables.cs'));
const child=spawn(editor,['-batchmode','-nographics','-projectPath',project,'-executeMethod','CheckTables.Begin','-logFile',at('unity.log')],{stdio:'ignore'});
const done=new Promise((resolve,reject)=>{
  child.once('error',reject);
  child.once('exit',(code,signal)=>resolve(code??signal));
});
const timeout=Date.now()+360000;
try{
  let previous=0;
  for(const [index,revision] of [1,2,1].entries()){
    sync(bundle,previous,revision,[stream]);
    fs.writeFileSync(at('unity/request-'+index),'',{flag:'wx'});
    const ack=at('unity/accepted-'+index);
    while(!fs.existsSync(ack)){
      if(Date.now()>=timeout||child.exitCode!==null||child.signalCode)throw Error('Check Unity output in '+at('unity.log'));
      await delay(250);
    }
    assert.equal(Number(fs.readFileSync(ack)),revision+5);
    console.log('Play Mode verified revision',revision,'attack',revision+5);
    previous=revision;
  }
  assert.equal(await Promise.race([done,delay(60000,'timeout',{ref:false})]),0);
}finally{
  if(child.exitCode===null&&!child.signalCode)child.kill();
}

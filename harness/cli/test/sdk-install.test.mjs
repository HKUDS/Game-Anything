import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { digest } from '../lib/project/core/index.mjs';

const stage=fileURLToPath(new URL('../lib/project/pack-sdk.mjs',import.meta.url));
const fixtures={
  godot:['project.godot','config_version=5\n'],
  unity:['ProjectSettings/ProjectVersion.txt','m_EditorVersion: 6000.3.31f1\n'],
  unreal:['Demo.uproject','{"FileVersion":3}']
};
for (const name of [...Object.keys(fixtures),'qa','performance','release']) {
  test('standalone offline SDK '+name,t=>{
    const cwd=fs.mkdtempSync(path.join(os.tmpdir(),'ga-sdk-'));
    t.after(()=>fs.rmSync(cwd,{recursive:true,force:true}));
    const file=p=>path.join(cwd,p);
    const run=(bin,...args)=>execFileSync(bin,args,{cwd,encoding:'utf8'}).trim();
    const npm=(...args)=>run(process.platform==='win32'?'npm.cmd':'npm',...args,
      '--offline','--no-audit','--no-fund','--ignore-scripts','--cache',file('empty'),'--silent');
    const id='@game-anything/'+name;
    fs.writeFileSync(file('package.json'),'{"private":true}');
    const pin=run(process.execPath,stage,name,'stage');
    npm('install','./'+npm('pack','./stage'));
    const dir=file('node_modules/'+id);
    const lock=JSON.parse(fs.readFileSync(path.join(dir,'sdk-lock.json')));
    assert.equal(digest(lock.files),pin);
    for(const [p,hash] of Object.entries(lock.files))assert.equal(digest(fs.readFileSync(path.join(dir,p))),hash,p);
    const fixture=fixtures[name] || ['source','unchanged'];
    const f=file('demo/'+fixture[0]);
    fs.mkdirSync(path.dirname(f),{recursive:true});
    fs.writeFileSync(f,fixture[1]);
    fs.mkdirSync(file('emptyProject'));
    if(name==='unity') fs.mkdirSync(file('demo/Assets'));
    run(process.execPath,'--input-type=module','-e',`
      import * as sdk from '${id}';
      import assert from 'node:assert/strict';
      ${fixtures[name] ? `
        assert.equal(sdk.open('demo').execute('inspect',{}).project.adapter,'${name}');
        assert.throws(()=>sdk.open('emptyProject').execute('inspect',{}));
      ` : `
        assert.ok(sdk.operations.length);
        assert.throws(()=>sdk.invoke('unknown',{}));
        for (const action of sdk.operations) assert.throws(()=>sdk.invoke(action,{}),{exit:3});
        ${name==='qa'?"assert.equal(sdk.invoke('repro',{report:'stuck'},{trusted:true}).status,'unreproduced')":''}
      `}
    `);
    npm('uninstall',id);
    assert.ok(!fs.existsSync(dir));
    assert.equal(fs.readFileSync(f,'utf8'),fixture[1]);
  });
}

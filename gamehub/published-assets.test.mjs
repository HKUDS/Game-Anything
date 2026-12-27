import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,rmSync} from 'node:fs';
import path from 'node:path';
import {tmpdir} from 'node:os';
import {publishedAssets} from './published-assets.mjs';
import {sha256} from '../harness/cli/lib/reuse-files.mjs';

test('publish only licensed media with matching bytes and without private authoring context',t=>{
  const root=mkdtempSync(path.join(tmpdir(),'ga-release-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  const folder=path.join(root,'game/assets');
  mkdirSync(folder,{recursive:true});
  const generated={kind:'background',path:'lake.webp',source:{kind:'generated',prompt:'private',license:'MIT'}};
  writeFileSync(path.join(folder,'lake.webp'),'fixture');
  const assets=[generated,{...generated,path:'script.js'},{...generated,sha256:'0'.repeat(64)},
    {...generated,source:{kind:'reuse',license:'MIT'}},{...generated,source:{kind:'made',license:'unknown'}}];
  writeFileSync(path.join(folder,'manifest.json'),JSON.stringify({version:1,assets}));
  assert.deepEqual(publishedAssets(root,[{name:'Designer'}]),[{path:'game/assets/lake.webp',type:'image',
    kind:'background',bytes:7,sha256:sha256('fixture'),author:'Designer',license:'MIT'}]);
});

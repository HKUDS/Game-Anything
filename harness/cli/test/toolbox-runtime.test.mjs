import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,rmSync,existsSync,symlinkSync} from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {tmpdir} from 'node:os';
import {partsList,resolveImports} from '../lib/creation/imports.mjs';

function project(t) {
  const root=mkdtempSync(path.join(tmpdir(),'ga-toolbox-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  for(const d of ['production','game']) mkdirSync(path.join(root,d));
  writeFileSync(path.join(root,'production/flow.json'),JSON.stringify({engine:'creation'}));
  return root;
}

test('kit imports are optional, licensed, executable and editable',async t=>{
  const root=project(t);
  const entry=partsList().find(p=>p.id==='object-storage').entry;
  const main=path.join(root,'game/index.html');
  writeFileSync(main,'<p>object-storage pointer-drag</p>');
  assert.equal(await resolveImports(root),undefined);
  assert.equal(existsSync(path.join(root,'game/vendor')),false);
  writeFileSync(main,`<script type="module">import {create} from '${entry}'</script>`);
  assert.deepEqual((await resolveImports(root)).modules,['object-storage']);
  const file=path.join(root,'game',entry);
  assert.match(readFileSync(path.join(path.dirname(file),'LICENSE'),'utf8'),/MIT/);
  assert.equal(typeof (await import(pathToFileURL(file))).create,'function');
  assert.equal(existsSync(path.join(root,'game/vendor/pointer-drag')),false);
  writeFileSync(file,'// owned');
  assert.equal(await resolveImports(root),undefined);
  assert.equal(readFileSync(file,'utf8'),'// owned');
});

test('vendor imports reject redirected directories and conflicting credits',async t=>{
  const root=project(t),vendor=path.join(root,'game/vendor');
  writeFileSync(path.join(root,'game/index.html'),'<script type="module" src="./vendor/pointer-drag/index.mjs"></script>');
  symlinkSync(path.join(root,'production'),vendor,'dir');
  await assert.rejects(resolveImports(root),/real directory/);
  assert.equal(existsSync(path.join(root,'production/pointer-drag')),false);
  rmSync(vendor);
  mkdirSync(path.join(vendor,'pointer-drag'),{recursive:true});
  writeFileSync(path.join(vendor,'pointer-drag/LICENSE'),'local');
  await assert.rejects(resolveImports(root),/Conflicting component license/);
  assert.equal(existsSync(path.join(vendor,'pointer-drag/index.mjs')),false);
});

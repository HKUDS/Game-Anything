import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,realpathSync,rmSync,readFileSync,writeFileSync,mkdirSync,symlinkSync,existsSync,readdirSync} from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {tmpdir} from 'node:os';
import {execFileSync} from 'node:child_process';
import {exportKit,copyKitBundle} from '../../../scripts/component-kit.mjs';
import {sha256} from '../lib/reuse-files.mjs';
function temp(t){const dir=realpathSync(mkdtempSync(path.join(tmpdir(),'ga-kit-copy-')));t.after(()=>rmSync(dir,{recursive:true,force:true}));return dir;}
test('portable copy command includes the complete Three bundle and original license',async t=>{
 const root=temp(t),kit=path.join(root,'kit'),destination=path.join(root,'game/vendor/three');exportKit(kit);
 const report=JSON.parse(execFileSync(process.execPath,[path.join(kit,'copy.mjs'),'three',destination],{cwd:root,encoding:'utf8'}));
 assert.ok(report.files.includes('three.core.js'));assert.ok(report.licenses.includes('LICENSE'));
 for(const name of report.files)assert.equal(sha256(readFileSync(path.join(destination,name))),sha256(readFileSync(path.join(kit,'assets/three',name))));
 const THREE=await import(pathToFileURL(path.join(destination,'three.module.js')));
 assert.equal(new THREE.Vector3(1,2,3).lengthSq(),14);
 assert.match(readFileSync(path.join(destination,'LICENSE'),'utf8'),/MIT License/);
 assert.match(readFileSync(path.join(kit,'catalog.txt'),'utf8'),/node kit\/copy.mjs three game\/vendor\/three/);
});
test('scene and module copy retain local imports and support standalone import after kit removal',async t=>{
 const root=temp(t),kit=path.join(root,'kit');exportKit(kit);
 const scene=path.join(root,'runtime');const copied=copyKitBundle(kit,'scene',scene);
 assert.ok(copied.files.includes('assets/three/three.core.js'));assert.ok(copied.licenses.includes('assets/three/LICENSE'));
 const modules=path.join(root,'modules');const module=copyKitBundle(kit,'reuse/examples/composition/lagoon.mjs',modules);
 assert.ok(module.files.includes('reuse/b/reef-fish-school/index.mjs'));
 rmSync(kit,{recursive:true});
 const api=await import(pathToFileURL(path.join(scene,'ga-scene.mjs')));
 assert.equal(typeof api.createScene,'function');assert.equal(typeof api.THREE.Scene,'function');
 const physics=await import(pathToFileURL(path.join(scene,'physics.mjs')));assert.equal(typeof physics.spatialControl,'function');
 const stage=await import(pathToFileURL(module.entries[0]));assert.equal(typeof stage.lagoon,'function');
});
test('copy refuses existing work, traversal, source links and destination links before publishing',t=>{
 const root=temp(t),kit=path.join(root,'kit');exportKit(kit);
 const destination=path.join(root,'existing');mkdirSync(destination);writeFileSync(path.join(destination,'work.txt'),'keep');
 assert.throws(()=>copyKitBundle(kit,'three',destination),{code:'EEXIST'});
 assert.equal(readFileSync(path.join(destination,'work.txt'),'utf8'),'keep');
 assert.throws(()=>copyKitBundle(kit,'reuse/../../escape.mjs',path.join(root,'escape')),/kit-relative|Choose/);
 symlinkSync(destination,path.join(root,'linked-parent'));
 assert.throws(()=>copyKitBundle(kit,'three',path.join(root,'linked-parent/new')),/real directories/);
 assert.equal(existsSync(path.join(destination,'new')),false);
 symlinkSync(path.join(kit,'assets/three/three.core.js'),path.join(kit,'assets/three/extra.js'));
 assert.throws(()=>copyKitBundle(kit,'three',path.join(root,'bad-source')),/regular files/);
 assert.equal(existsSync(path.join(root,'bad-source')),false);
 assert.equal(readdirSync(root).some(name=>name.startsWith('.ga-kit-copy-')),false);
});

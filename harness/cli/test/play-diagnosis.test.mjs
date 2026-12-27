import test from 'node:test';
import assert from 'node:assert/strict';
import {diagnoseScript} from '../lib/creation/play-diagnosis.mjs';
test('an extra directory in a module URL suggests only an unambiguous local path',()=>{
  const script='assets/three/three.module.js';
  const found='assets/three.module.js';
  assert.equal(diagnoseScript(script,p=>p===found).found,found);
  assert.equal(diagnoseScript(script,()=>true),undefined);
  assert.equal(diagnoseScript(script,()=>false),undefined);
  assert.equal(diagnoseScript('../'+script,()=>assert.fail()),undefined);
});

import {scriptHints} from '../lib/creation/play-diagnosis.mjs';
test('inline module preflight distinguishes verified paths, mapped URLs and comments',async()=>{
  const html='<script type="module">import * as T from "./assets/three/three.module.js";</script>';
  const available=p=>p==='assets/three.module.js';
  assert.equal((await scriptHints(html,available))[0].found,'assets/three.module.js');
  assert.deepEqual(await scriptHints(html,()=>true),[]);
  assert.deepEqual(await scriptHints('<!--'+html+'-->',available),[]);
  assert.deepEqual(await scriptHints('<script type="importmap">{}</script>'+html,available),[]);
  assert.deepEqual(await scriptHints('<base href="other/">'+html,available),[]);
});

import {failedLookup} from '../lib/creation/play-diagnosis.mjs';
test('DOM failure hints require a direct lookup or an explicit ID helper',()=>{
  const read="$('compass').style.left='10px'";
  assert.equal(failedLookup(read,1),undefined);
  assert.equal(failedLookup("const $=id=>document.getElementById(id);\n"+read,2),'compass');
  assert.equal(failedLookup("document.getElementById('needle').style.left='0'",1),'needle');
  assert.equal(failedLookup("document.getElementById('x').style.top=document.getElementById('y').style.top",1),undefined);
});

import {fogAliasHint} from '../lib/creation/play-diagnosis.mjs';
test('a shared fog color is a hint only for an explicitly fog-enabled material',()=>{
  const src='mat.fog = true;\n  mat.uniforms.fogColor = { value: world.fog.color };';
  assert.equal(fogAliasHint(Buffer.from(src)).signature,'three-shared-fog-color');
  for(const code of [src.replace('.color ','.color.clone() '),src.replace('true','false'),src.replace('mat.fog','sky.fog'),src.replace('mat.uniforms','//mat.uniforms')])
    assert.equal(fogAliasHint(Buffer.from(code)),undefined);
});

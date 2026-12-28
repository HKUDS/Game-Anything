// Exercise the installed web adapters against the shipped actor and camera library.
import assert from 'node:assert/strict';
import path from 'node:path';
import * as T from '../../../../../games/relay/game/vendor/three.js';
import {makeCharacter} from '../../../../../games/relay/game/pilot.js';

const lib=path.resolve(process.argv[2]||'.','harness/cli/lib/project/production');
const {inspectCast,applyLook}=await import(path.join(lib,'cast3d.mjs'));
const {sequence}=await import(path.join(lib,'shots3d.mjs'));
const {catalog}=await import(path.join(lib,'locale-ui.mjs'));
const hero=makeCharacter(T).root;
const approved=JSON.parse(JSON.stringify(inspectCast(hero)));
const other=makeCharacter(T).root;
const rules=[{from:'#ff6924',to:'#f59a21'}];
assert.deepEqual(inspectCast(other),approved);
assert.throws(()=>applyLook(T,makeCharacter(T,{coat:0x223344}).root,approved,rules),/Changed actor/);
const preview=applyLook(T,other,approved,rules);
const mesh=preview.changed.at(-1).split('/').slice(1).reduce((node,k)=>node.children[k],other);
const attr=mesh.geometry.attributes.position;
const x=attr.getX(0);
attr.setX(0,x+1e-7);
assert.notEqual(attr.getX(0),x);
assert.throws(()=>preview.restore(),/Artist changes/);
assert.deepEqual(inspectCast(hero),approved);
attr.setX(0,x);
preview.restore();
assert.deepEqual(inspectCast(other),approved);
const camera=new T.PerspectiveCamera(70);
camera.position.set(2,3,5);
let held=false;
const track=sequence(camera,[{from:[1,3,4],to:[0,1,2],aim:[0,0,0],fov:50,duration:1}],{
  lock(){held=true;return ()=>{held=false;};},
  pose(){},caption(){},cue(){throw Error('Interrupted');}
});
assert.throws(()=>track.play(),/Interrupted/);
assert.ok(!held&&!track.active);
assert.deepEqual(camera.position.toArray(),[2,3,5]);
assert.equal(camera.fov,70);
const en={arrival:'Dock {id}'};
assert.throws(()=>catalog({en,zh:{arrival:'码头 {i}'}},'en'),/Variable mismatch/);
const c=catalog({en,zh:{}},'en');
assert.throws(()=>c.line('zh','arrival'),/Missing variable/);
assert.equal(c.line('zh','arrival',{id:2}),'Dock 2');
console.log('PASS independent actors, sculpt conflict, camera release on cue error, placeholder and fallback');

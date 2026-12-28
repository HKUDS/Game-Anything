// Sweep every reachable keyboard step on either side of the default aim.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
const {crossing}=await import(path.resolve(process.argv[2],'space.mjs'));
const script=fs.readFileSync('games/sky/game/sky.js','utf8');
const trips=JSON.parse(script.match(/^const trips=(.+)$/m)[1]);
assert.ok(script.includes('origin=v(0,8.2,0)')&&script.includes('Math.abs(dx)<1.78&&Math.abs(dy)<1.47'));
const v=(x,y,z)=>({x,y,z});
const results=[];
for(const [i,[x,y,z,f]] of trips.entries()){
  const t=z/10;
  const gate={center:v(x,y,-z-i*7),right:v(1,0,0),up:v(0,1,0),width:3.56,height:2.94};
  const origin=v(0,8.2,-i*7),acceleration=v(f,-2.06,0);
  let accepted=0,rejected=0;
  const start=performance.now();
  for(let h=-32;h<=32;h++)for(let k=-18;k<=22;k++){
    const u=Math.min(5.6,Math.max(-5.6,h*.18)),w=Math.min(6,Math.max(-1,2.1+k*.18));
    const pass=Math.abs(u*t+.5*f*t*t-x)<1.78&&Math.abs(8.2+w*t-1.03*t*t-y)<1.47;
    const hit=crossing({origin,velocity:v(u,w,-10),acceleration},gate,t-1/120,t);
    assert.equal(!!hit,pass,'Aim mismatch '+[i,h,k]);
    if(hit)accepted++;else rejected++;
  }
  assert.ok(accepted&&rejected);
  results.push({i,accepted,rejected,ms:performance.now()-start});
}
console.log(JSON.stringify(results));

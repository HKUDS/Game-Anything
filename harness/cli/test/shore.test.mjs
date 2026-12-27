import test from 'node:test';
import assert from 'node:assert/strict';
import {inflateSync} from 'node:zlib';
import fs from 'node:fs';
import {projectHost} from '../lib/project/index.mjs';
import {digest} from '../lib/project/production/common.mjs';

const sample = name=>JSON.parse(fs.readFileSync(new URL('../lib/project/production/examples/'+name+'.json',import.meta.url)));

// Independent point-to-segment oracle. Sample off texel centres, alongside
// concavities, outside each end cap, and at oblique approaches to both banks.
test('shore distance follows the nearest waterline through headlands and end caps',()=>{
  const files=projectHost().invoke('world','landscape',{...sample('landscape'),headlands:sample('headlands')}).files;
  const read=name=>files.find(f=>f.name===name).content;
  const recipe=read('coast.json');
  const {waterline,west}=JSON.parse(recipe);
  const header=JSON.parse(read('coast_header.json'));
  assert.equal(header.recipe,digest(recipe));
  assert.equal(header.checksum,digest(header.payload));
  const {shore,start}=JSON.parse(recipe);
  assert.deepEqual(JSON.parse(header.payload),{shore,start,waterline,west});
  const envelope=JSON.parse(read('shore.json'));
  assert.equal(envelope.recipe,digest(recipe));
  assert.equal(envelope.checksum,digest(envelope.payload));
  const {area,data}=JSON.parse(envelope.payload);
  const bytes=inflateSync(Buffer.from(data,'base64'));
  assert.equal(bytes.length,512*512);
  function decode(x,z){
    const u=512*(x-area[0])/area[2]-0.5, v=512*(z-area[1])/area[3]-0.5;
    const i=Math.floor(u), j=Math.floor(v), du=u-i, dv=v-j;
    const line=row=>bytes[row*512+i]*(1-du)+bytes[row*512+i+1]*du;
    return 66*(((1-dv)*line(j)+dv*line(j+1))/255)**2;
  }
  const rim=[...waterline,...west.slice().reverse(),waterline[0]];
  function distance(x,z){
    let best=Infinity;
    for(let k=1;k<rim.length;k++){
      const [a,b]=rim[k-1],dz=rim[k][0]-a,dx=rim[k][1]-b;
      const t=Math.min(1,Math.max(0,((z-a)*dz+(x-b)*dx)/(dz*dz+dx*dx)));
      best=Math.min(best,Math.hypot(x-b-t*dx,z-a-t*dz));
    }
    return best;
  }
  // Recreate the original 1024-column, bilinear, clamp-to-edge profile.
  const first=waterline[0][0],last=waterline.at(-1)[0];
  function bank(points){
    let k=1;
    const values=Array.from({length:1024},(_,i)=>{
      const z=first+(i+0.5)*(last-first)/1024;
      while(z>points[k][0]) k++;
      const [a,x]=points[k-1],[b,y]=points[k];
      return x+(y-x)*(z-a)/(b-a);
    });
    return z=>{
      const u=Math.min(1023,Math.max(0,(z-first)*1024/(last-first)-0.5));
      const i=Math.floor(u);
      return values[i]+(values[Math.ceil(u)]-values[i])*(u-i);
    };
  }
  const eastAt=bank(waterline),westAt=bank(west);
  let count=0,max=0,oldMax=0,sum=0,oldSum=0;
  function check(x,z){
    const profile=Math.max(first-z,z-last,x-eastAt(z),westAt(z)-x);
    const truth=distance(x,z);
    const err=Math.abs(decode(x,z)-truth),oldErr=Math.abs(profile-truth);
    assert.ok(err<0.45,JSON.stringify({x,z,truth,err}));
    max=Math.max(err,max);
    oldMax=Math.max(oldErr,oldMax);
    sum+=err;
    oldSum+=oldErr;
    count++;
  }
  for(const [z,x] of waterline) for(const d of [0.9,2.5,4.3,12.1,28.4,58.9]) check(x+d,z);
  for(const [z,x] of west) for(const d of [1.1,2.4,13.7,46.2]) check(x-d,z);
  for(const sign of [-1,1]){
    const [z,x]=waterline.at(sign===1?-1:0);
    for(let d=1;d<=35;d++) check(x+d,z+sign*d);
  }
  assert.ok(count>1900 && sum*10<oldSum);
  console.log({count,max,mean:sum/count,oldMax,oldMean:oldSum/count});
});

test('sea stack waterlines stay attached after reordering and leave channels open',()=>{
  const stacks=sample('stacks'), input=sample('landscape');
  const generate=entries=>projectHost().invoke('world','landscape',{...input,stacks:entries}).files;
  assert.throws(()=>generate([stacks[0],stacks[0]]),/Duplicate sea stack/);
  assert.throws(()=>generate([{...stacks[0],at:[0,-75]}]),/north edge/);
  const read=(files,name)=>JSON.parse(files.find(f=>f.name===name).content);
  const files=generate(stacks), bases=read(files,'coast.json').stackBases;
  assert.deepEqual(read(generate([...stacks].reverse()),'coast.json').stackBases.reverse(),bases);
  const {area,data}=JSON.parse(read(files,'shore.json').payload);
  const bytes=inflateSync(Buffer.from(data,'base64'));
  function sampleAt(x,z){
    const u=Math.floor((x-area[0])*512/area[2]), v=Math.floor((z-area[1])*512/area[3]);
    return 66*(bytes[v*512+u]/255)**2;
  }
  for(const footprint of bases)for(const point of footprint)assert.ok(sampleAt(...point)<0.8);
  // The open channel is north of the mainland. Compare the raster to
  // the closest segment on any stack, including each closing edge.
  for(let z=-155;z<=-128;z++)for(let x=29;x<=40;x++){
    let actual=Infinity;
    for(const polygon of bases)for(const [i,[a,b]] of polygon.entries()){
      const [c,d]=polygon[(i+1)%polygon.length],dx=c-a,dz=d-b;
      const t=Math.max(0,Math.min(1,((x-a)*dx+(z-b)*dz)/(dx*dx+dz*dz)));
      actual=Math.min(actual,Math.hypot(x-a-t*dx,z-b-t*dz));
    }
    assert.ok(actual>3 && Math.abs(sampleAt(x,z)-actual)<0.8);
  }
});

test('reef spines preserve edited stacks, channel disks and explicit budgets',()=>{
  const host=projectHost();
  const source=sample('reef'), {reef}=source;
  const run=spec=>host.invoke('world','reef',{...source,reef:spec});
  const read=(bundle,file)=>JSON.parse(bundle.files.find(f=>f.name===file).content);
  const result=run(reef), stacks=read(result,'stacks.json'), report=read(result,'reef-report.json');
  assert.equal(run({...reef,groups:[...reef.groups].reverse()}).buildDigest,result.buildDigest);
  assert.equal(report.triangles,3042);
  assert.equal(stacks.length,10);
  assert.equal(report.sources.filter(v=>v.pinned).length,1);
  assert.ok(report.channels[0].marginMeters>5);
  const pin={...stacks.find(s=>s.id==='Spire_3'),height:80};
  const edited={...reef,pinned:[...reef.pinned,pin]};
  const pinned=read(run(edited),'stacks.json');
  assert.equal(pinned.length,stacks.length);
  for(const s of stacks)assert.deepEqual(pinned.find(p=>p.id===s.id),s.id===pin.id?pin:s);
  assert.throws(()=>run({...reef,triangleBudget:3041}),/3042 > 3041/);
  assert.throws(()=>run({...reef,pinned:[{...pin,at:[34,-130]}]}),/channel Approach/);
  assert.throws(()=>run({...reef,pinned:[{...pin,at:[50,-184]}]}),/channel Approach/);
  assert.throws(()=>run({...reef,pinned:[pin,pin]}),/Duplicate pinned/);
  assert.throws(()=>run({...reef,gap:90}),/Cannot place/);
  assert.throws(()=>run({...reef,channels:[{...reef.channels[0],halfWidth:20}]}),/north edge/);
  const landscape={...sample('landscape'),reef,treeProxy:'hull',treeTransition:5};
  assert.throws(()=>host.invoke('world','landscape',{...landscape,stacks}),/exactly one/);
  assert.throws(()=>host.invoke('world','landscape',{...landscape,morphRoadDistance:1}),/requires treeProxy/);
  const district=host.invoke('world','landscape',landscape);
  const recipe=read(district,'coast.json');
  assert.deepEqual(recipe.stacks,stacks);
  assert.deepEqual(read(district,'reef-report.json'),report);
  assert.deepEqual(JSON.parse(read(district,'coast_header.json').payload).reefChannels,reef.channels);
  const forest=host.invoke('world','woodland',{...sample('stands'),landscape:{...sample('landscape'),reef},treeProxy:'hull'});
  assert.deepEqual(read(forest,'coast.json').stackBases,recipe.stackBases);
});

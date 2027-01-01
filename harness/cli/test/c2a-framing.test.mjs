import {test} from 'node:test';
import assert from 'node:assert/strict';
import {composeShot,frameShot,stageShot} from '../../../integrations/skills/ga-threejs/references/composition.mjs';

const projects=(shot,plan,w,h)=>{
 const {width,aim}=frameShot(shot,plan,w/h),c=Math.cos(shot.yaw),s=Math.sin(shot.yaw),u=Math.cos(shot.elevation),v=Math.sin(shot.elevation);
 return shot.slots.map(p=>{
  const [x,y,z]=p.map((n,i)=>n-aim[i]);
  return [w/2+(x*c-z*s)*w/width,h/2-(y*u-(x*s+z*c)*v)*w/width];
 });
};

test('framing preserves all target order, travel bounds and touch separation for every style',()=>{
 for(const [mode,layout,counts] of [['route','trail',[5,6,7]],['route','rise',[5,6,7]],['timing','arc',[5]],['timing','duet',[3]],['queue','bench',[5]],['queue','arc',[5]],['switch','orbit',[3,5,7]],['switch','arc',[3,5,7]],['switch','bench',[3,5,7]]])
 for(const count of counts)for(const framing of ['auto','portrait','tableau'])for(const body of ['runner','crawler','none'])for(const [w,h]of [[1100,720],[390,844]]){
  const plan={subject:'原创角色',body,mode,layout,count,framing,scenery:'canopy'},shot=composeShot(plan,w/h),pts=projects(shot,plan,w,h);
  assert.equal(pts.length,count);assert.equal(shot.framing,framing);
  for(const [i,[x,y]]of pts.entries()){
   assert.ok(x>16&&x<w-16&&y>70&&y<h-65,[mode,layout,count,framing,body,w,x,y].join('/'));
   for(const [a,b]of pts.slice(i+1))assert.ok(Math.hypot(x-a,y-b)>36,[mode,layout,count,framing,body,w,'separation'].join('/'));
  }
  assert.deepEqual(stageShot(plan,w/h,s=>s),shot);
 }
});

test('portrait enlarges the subject without changing the rule map and tableau keeps overview',()=>{
 for(const [mode,layout,count,body='runner']of [['route','trail',5],['queue','bench',5],['timing','duet',3],['switch','orbit',7,'none']])for(const aspect of [1100/720,390/844]){
  const plan={subject:'试验角色',body,mode,layout,count},a=composeShot(plan,aspect),p=composeShot({...plan,framing:'portrait'},aspect),t=composeShot({...plan,framing:'tableau'},aspect);
  assert.deepEqual(a.slots,p.slots);assert.deepEqual(a.slots,t.slots);
  const fraction=s=>(body==='none'?s.deviceScale:s.scale)/frameShot(s,{...plan,framing:s.framing},aspect).width;
  assert.ok(fraction(p)>fraction(a));assert.ok(fraction(a)>fraction(t));
 }
 assert.throws(()=>composeShot({mode:'route',framing:'zoom'}),/framing/);
});


test('wide trails keep a low horizon while every future actor position stays in frame',()=>{
 for(const count of [5,6,7])for(const framing of ['auto','portrait','tableau'])for(const side of ['left','right']){
  const p={mode:'route',layout:'trail',count,framing,side,body:'runner'},s=composeShot(p,1100/720);
  assert.ok(s.elevation<=.32);assert.ok(s.scale>=.65);
  const f=frameShot(s,p,1100/720),c=Math.cos(s.yaw),q=Math.sin(s.yaw),u=Math.cos(s.elevation),v=Math.sin(s.elevation);
  for(const a of s.slots)for(const height of [0,2.84*s.scale]){
   const [x,y,z]=[a[0]-f.aim[0],a[1]+height-f.aim[1],a[2]-f.aim[2]];
   const px=550+(x*c-z*q)*1100/f.width,py=360-(y*u-(x*q+z*c)*v)*1100/f.width;
   assert.ok(px>20&&px<1080&&py>80&&py<665,[count,framing,side,px,py].join('/'));
  }
 }
});

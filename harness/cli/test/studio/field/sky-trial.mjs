import {partitionInstances} from './reflection.mjs';
const {T,scene,camera,renderer:r,canvas,advance}=window.engine;
const game=window.__GA__,{trips,origin}=window.route;
const check=(x,s)=>{if(!x)throw Error(s);};
const forest={sets:[],views:[]},perf=[],batches=[];
scene.traverse(o=>{if(o.isInstancedMesh&&o.count>50)batches.push(o);});
advance(.016);scene.updateMatrixWorld(true);
for(const m of batches){
  const g=m.geometry;
  forest.sets.push({vertices:Array.from(g.attributes.position.array),indices:g.index?Array.from(g.index.array):[],
    color:m.material.color.toArray(),transform:m.matrixWorld.toArray(),instances:Array.from(m.instanceMatrix.array)});
}
check(batches.length>0,'no forest');
const gl=r.getContext();
function draw(){
  r.render(scene,camera);
  const bytes=new Uint8Array(canvas.width*canvas.height*4);
  gl.readPixels(0,0,canvas.width,canvas.height,gl.RGBA,gl.UNSIGNED_BYTE,bytes);
  check(!gl.getError(),'GL error');
  return bytes;
}
async function sample(i){
  draw();const ref=draw();
  forest.views.push({camera:camera.matrixWorld.toArray(),fov:camera.fov});
  const base=r.info.render.triangles;
  const parts=partitionInstances(T,batches,12);
  const image=draw(),count=r.info.render.triangles;
  let diff=0;
  for(let j=0;j<image.length;j++)diff+=Math.abs(image[j]-ref[j]);
  check(diff/image.length<.1,'pixel error '+diff/image.length);
  check(parts.cells.reduce((a,c)=>a+c.count,0)===batches.reduce((a,c)=>a+c.count,0),'lost trees');
  perf.push({base,count,cells:parts.cells.length,mae:diff/image.length});
  await window.capture('leg'+i,canvas);
  parts.restore();
}
for(const hz of [30,60,120]){
  game.reset();
  for(const [i,[x,y,z,f]] of trips.entries()){
    if(i)document.querySelector('#next').click();
    const t=z/10;
    for(const [n,plus,minus] of [[x/t-f*t/2,'Right','Left'],[(y-origin.y)/t+1.03*t-2.1,'Up','Down']])
      for(let j=0;j<Math.abs(Math.round(n/.18));j++)dispatchEvent(new KeyboardEvent('keydown',{key:'Arrow'+(n>0?plus:minus)}));
    document.querySelector('#go').click();
    for(let j=0;j<=Math.ceil(t*hz);j++){
      advance(1/hz);
      if(hz===60&&j===Math.floor(t*hz/2))await sample(i);
    }
    check(game.state().mode==='caught','failed leg '+i);
  }
  check(game.status()==='won'&&game.state().feathers===5,'flight mismatch');
}
await window.report({forest,perf,status:game.status(),state:game.state()});

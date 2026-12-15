import {wing} from './touch.js'
// Each species has its own painted atlas. The upper third holds the blooms,
// the lower two thirds the stalks and leaves.
const TAU = Math.PI * 2;
const { sin, cos, sqrt } = Math;
function random(seed) {
  return () => ((seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296);
}

function gradient(c, top, bottom, stops) {
  const g = c.createLinearGradient(0,top,0,bottom);
  stops.forEach((color,i) => g.addColorStop(i/(stops.length-1),color));
  return g;
}

function dab(c,x,y,r,h,angle,color) {
  c.beginPath(); c.ellipse(x,y,r,h,angle,0,TAU);
  c.fillStyle=color; c.fill();
}

// A bristle stroke, retraced with a glint on one edge.
function brush(c,color,w,x,y,bx,by,tx,ty) {
  c.beginPath(); c.moveTo(x,y); c.quadraticCurveTo(bx,by,tx,ty);
  c.strokeStyle=color; c.lineWidth=w; c.stroke();
}

function blossom(c,r,index) {
  const palette=[
    ['#fff9a8','#ffe629','#ef9a07','#9a420c'],
    ['#fff9b9','#ffcc13','#e88e09','#973212'],
    ['#fffccd','#fff171','#ffc119','#b8500e']
  ][index];
  const radius=[83,95,73][index];
  // Overlapping ranks of individually bent petals, dark ochre at the roots.
  for(let row=0;row<3;row++) {
    const count=[28,24,19][row];
    for(let i=0;i<count;i++) {
      c.save(); c.rotate((i+r()*0.4)*TAU/count+row*1.2);
      const h=239-r()*30-row*29, bend=(r()-.5)*54, w=(19+r()*14)*(1-row*.09);
      const y=-radius*.66;
      c.beginPath(); c.moveTo(-6,y);
      c.bezierCurveTo(-w*1.45,y-56,-w+bend*.3,-h+47,bend,-h);
      c.quadraticCurveTo(bend+5,-h+11,bend+8,-h+13);
      c.bezierCurveTo(w+bend,-h+32,w*1.32,y-44,5,y);
      c.closePath();
      c.fillStyle=gradient(c,-h,y,[palette[0],palette[1],palette[1],palette[2],palette[3]]);
      c.fill(); c.strokeStyle='#a85816'; c.lineWidth=2.9; c.stroke(); c.clip();
      for(let j=0;j<17;j++) {
        const delta=(r()-.5)*w*2;
        brush(c,['#ffe525b3','#ff9a088a','#fffdb987','#c96a1477'][j%4],.7+r()*4,
          delta,y-r()*39,delta*1.3,(y-h)*.5,bend+delta*.4,-h+r()*24);
      }
      brush(c,palette[0],4,-w*.74,(y-h)/2,bend*.7-w*.6,-h+45,bend,-h);
      c.restore();
    }
  }
  dab(c,0,0,radius+8,radius+6,0,'#ae530b');
  dab(c,0,0,radius,radius,0,'#552515');
  // Phyllotaxis keeps the seeds in continuous counter-rotating spirals.
  for(let i=0;i<690;i++){
    const t=sqrt(i/690),a=i*2.399963;
    const x=radius*t*cos(a),y=radius*t*sin(a);
    const colors=t>.89?['#ffad14','#f5cf32','#d37205']:t>.61?['#7b390f','#c26b0e','#a9500b']:
      ['#45271b','#6a3715','#312528','#763317'];
    dab(c,x,y,3.6+2*t,2.6+t,a,colors[Math.floor(r()*colors.length)]);
    if(i%3)dab(c,x-.8,y-1,2.7,1.15,a,t>.83?'#ffe965':'#f2ab355f');
  }
}

function foliage(c,r,index) {
  const palettes=[
    ['#153d35','#226345','#5b8a3e','#a6b847','#e3db69'],
    ['#102e39','#11504a','#497a49','#83ab4e','#ddd364'],
    ['#193b2c','#3b6936','#719c32','#c2c844','#fff495']
  ];
  const p=palettes[index];
  const lean=40-index*43;
  const stemX=t=>256+2*t*(1-t)*lean;
  brush(c,p[0],34,256,1014,256+lean,503,256,24);
  brush(c,p[2],24,256,1014,256+lean,503,256,24);
  brush(c,p[4],7,251,1014,251+lean,503,251,24);
  for(let i=0;i<11;i++){
    const t=.91-i*.078,sign=i%2?-1:1;
    const x=stemX(t),y=t*970;
    const length=(129+r()*46)*(1.08-.24*(i/10));
    const drop=(r()-.52)*.8+(i<5?.31:-.16);
    brush(c,p[1],14,x,y,x+30*sign,y-45,x+73*sign,y-45);
    brush(c,p[3],5,x,y-4,x+30*sign,y-50,x+73*sign,y-50);
    c.save(); c.translate(x+60*sign,y-43); c.scale(sign*length/160,length/160); c.rotate(drop);
    c.beginPath();c.moveTo(0,0);
    c.bezierCurveTo(-34,-81,78,-124,163,21);
    c.bezierCurveTo(117,8,37,96,0,0);
    c.closePath();c.fillStyle=gradient(c,-79,58,[p[4],p[3],p[2],p[1],p[0]]);
    c.fill();c.lineWidth=4;c.strokeStyle=p[0];c.stroke();c.clip();
    for(let j=0;j<56;j++){
      const a=r(),v=160*a,h=-81*a*(1-a)+18*a;
      const side=j%2?-1:1;
      brush(c,p[j%3+1]+'9e',2+r()*7,v,h,v+19,h+side*35,v+61,h+side*67);
      if(j%4===0)brush(c,p[4]+'bb',1+r()*2,v,h,v+20,h+side*24,v+75,h+side*61);
    }
    brush(c,p[0],8,0,3,70,-33,163,24);
    brush(c,p[4],4,0,-1,70,-37,163,19);
    c.restore();
  }
}

// Three upright standards, three arching falls, and a golden beard. The
// irregular edge is painted separately from the veins that radiate up each petal.
function irisBloom(c,r,index) {
  const p=[
    ['#211f50','#273b8a','#465fd5','#829cfa','#dfecff'],
    ['#2d1b47','#4a268c','#6543be','#b091ee','#ffeede'],
    ['#485055','#b89f75','#f7eac7','#fff9e8','#fffefa']
  ][index];
  function petal(angle,length,w,bend,fall) {
    c.save();c.rotate(angle);c.scale(w/80,length/200);
    c.beginPath();c.moveTo(0,12);
    c.bezierCurveTo(-20,-45,-106+bend,-92,-73+bend,-168);
    for(let i=0;i<12;i++){
      const x=bend-73+146*(i+1)/12;
      const y=-168-30*sin((i+1)*Math.PI/12);
      c.quadraticCurveTo(x-8,y-r()*29,x,y+4*r());
    }
    c.bezierCurveTo(112+bend,-95,10,-52,0,12);
    c.fillStyle=gradient(c,-222,0,fall?[p[3],p[2],p[1],p[2],p[4]]:[p[4],p[3],p[2],p[1],p[0]]);
    c.fill();c.lineWidth=4;c.strokeStyle=p[0];c.stroke();c.clip();
    for(let i=0;i<58;i++) {
      const x=(r()-.5)*181;
      brush(c,p[i%5]+(i%4?'77':'c4'),1+4*r(),x*.12,-19-r()*53,x*.5+bend*.97,-132,
        x+bend,-213+r()*55);
    }
    brush(c,p[4],5,15,-36,93+bend,-142,35+bend,-189);
    if(fall) {
      for(let i=-5;i<=5;i++)brush(c,p[4],4,i*2,-17,i*4,-79,i*10+bend,-123+14*r());
      for(let i=0;i<68;i++){
        const h=r()*90;
        dab(c,(r()-.5)*29+bend*h/180,-11-h,4,9,.26,i%3?'#ffd32c':'#ff9516');
      }
    }
    c.restore();
  }
  for(const d of [-1,1])petal(d*(1.75+r()*.21),205,65,15*d,true);
  petal(-.67,172,54,-18,false);
  petal(.61,185,65,23,false);
  petal(-.2+r()*.4,213,60,8,false);
  petal(Math.PI+.1*sin(index),170,90,-16,true);
  for(const d of [-1,1])petal(d*1.12,108,27,-24*d,false);
  dab(c,0,0,16,10,0,'#ffde35');
}

function irisLeaves(c,r,index){
  const p=['#0c3434','#14645a','#24897a','#83b978','#d7de89'];
  brush(c,p[0],29,256,1016,179+index*76,490,256,23);
  brush(c,p[2],19,256,1016,179+index*76,490,256,23);
  brush(c,p[4],4,251,1016,174+index*76,490,251,23);
  for(let i=0;i<14;i++){
    const x=183+r()*141,y=1021,tip=30+r()*452,h=96+r()*467;
    const bend=(i%2?1:-1)*(62+r()*126),w=19+24*r();
    c.save();c.beginPath();c.moveTo(x-w,y);
    c.bezierCurveTo(x+bend-w,791,tip-bend*.6-w,410,tip,h);
    c.bezierCurveTo(tip-bend*.5+w,471,x+bend+w,773,x+w,y);
    c.closePath();c.fillStyle=gradient(c,h,y,[p[4],p[3],p[2],p[1],p[0]]);
    c.fill();c.strokeStyle=p[0];c.lineWidth=4;c.stroke();c.clip();
    for(let j=0;j<9;j++){
      c.beginPath();c.moveTo(x+w*(r()*2-1),y);
      c.bezierCurveTo(x+bend+w*(r()*2-1),791,tip-bend*.6,410,tip,h);
      c.lineWidth=1+5*r();c.strokeStyle=p[j%5]+'99';c.stroke();
    }
    c.restore();
  }
}

function atlas(T,iris) {
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=1536;
  const c=canvas.getContext('2d'),r=random(23947);
  c.lineCap=c.lineJoin='round';
  for(let i=0;i<3;i++){
    c.save();c.translate(i*512+256,256);(iris?irisBloom:blossom)(c,r,i);c.restore();
    c.save();c.translate(i*512,512);
    c.beginPath(); c.rect(10,8,492,1006); c.clip();
    (iris?irisLeaves:foliage)(c,r,i);c.restore();
  }
  c.globalCompositeOperation='source-atop';
  for(let i=0;i<1536;i+=3){
    c.fillStyle=i%2?'#170f2017':'#fffed419';
    c.fillRect(i,0,1,1536);c.fillRect(0,i,1536,1);
  }
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;
  return map;
}

// Build the stalk and the inclined, saucer-shaped corolla into the same mesh.
// The far representation uses four triangles and the same texture coordinates.
function geometry(T,kind,near,iris) {
  const pos=[],uv=[],indices=[],coarse=[];
  function add(x,y,z,u,v,fx=x,fy=y,fz=z) {
    pos.push(x,y,z);coarse.push(fx,fy,fz);
    uv.push((kind+u)/3,v/3);
    return pos.length/3-1;
  }
  function quad(a,b,c,d){indices.push(a,b,c,a,c,d)}
  function stalk(a) {
    const span=iris?1.64:1.22,x=span*cos(a),z=span*sin(a);
    const width=a===0?span:0;
    quad(add(-x,0,-z,.01,.01,-width,0,0),add(x,0,z,.99,.01,width,0,0),
      add(x,1,z,.99,1.99,width,1,0),add(-x,1,-z,.01,1.99,-width,1,0));
  }
  stalk(0);
  if(near)stalk(1.42);
  const tilt=(iris?[.43,.55,.3]:[.57,.87,.37])[kind],up=cos(tilt),depth=sin(tilt);
  function petal(x,y,bow) {
    const rise=iris ? .255 : .215;
    return add(x,1+rise*(y*up+bow*depth),-y*depth+bow*up,.5+x*.495,2.5+y*.495,x,1+rise*y*up,-y*depth);
  }
  if(near&&iris){
    // A folded upright fan above a lip that curls towards the viewer.
    for(let j=0;j<=4;j++)for(let i=0;i<=4;i++){
      const x=i*.5-1,y=j*.5-1;
      const bow=y<0?-.12*y+.52*sin(-Math.PI*y):y*.3*cos(x*5+kind);
      const corner=petal(x,y,bow);
      if(i&&j)quad(corner-6,corner-5,corner,corner-1);
    }
  }else if(near){
    const core=petal(0,0,.105);
    for(let i=0;i<=10;i++){
      const a=i*TAU/10;
      const inner=petal(.41*cos(a),.41*sin(a),-.055);
      const outer=petal(cos(a),sin(a),.064+.11*sin(a*3+kind));
      if(i){
        indices.push(core,inner-2,inner);
        quad(inner-2,outer-2,outer,inner);
      }
    }
  }else quad(petal(-1,-1,0),petal(1,-1,0),petal(1,1,0),petal(-1,1,0));
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geo.setAttribute('coarsePosition',new T.Float32BufferAttribute(coarse,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geo.setIndex(indices);
  return geo;
}

function paintedMaterial(T,iris,wind){
  const material=new T.MeshBasicMaterial({
    map:atlas(T,iris),side:T.DoubleSide,alphaTest:.38,toneMapped:false
  });
  material.customProgramCacheKey=()=>iris?'iris-grove':'sunflower-grove';
  material.onBeforeCompile=shader=>{
    shader.uniforms.gardenWind=wind;shader.uniforms.wing=wing;
    shader.vertexShader='uniform vec4 wing; uniform float gardenWind; attribute vec2 flowers; attribute vec3 coarsePosition;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vec3 root = instanceMatrix[3].xyz;
      float distanceAhead = cameraPosition.z - (modelMatrix*vec4(root,1.)).z;
      transformed = mix(transformed,coarsePosition,smoothstep(7.,13.,distanceAhead));
      float gust = sin(root.x*.54+(root.z+modelMatrix[3].z)*.22-gardenWind*1.57)
                 + .4*sin(root.z*1.64-gardenWind*2.2);
      transformed.x += .21*gust*min(1.,transformed.y*transformed.y);
      vec3 delta=wing.xyz-(modelMatrix*vec4(root,1.)).xyz;
      float reach=wing.w*(1.-smoothstep(1.,7.,length(delta.xz)))*(1.-smoothstep(5.,9.,wing.y));
      if(uv.y>.66667){
        float turn=clamp(delta.x*.26,-.88,.88)*reach;
        transformed.xz=mat2(cos(turn),-sin(turn),sin(turn),cos(turn))*transformed.xz;
      }
      transformed.x+=clamp(delta.x,-3.,3.)*.16*reach*min(1.,transformed.y*transformed.y);
      // Each root has its own handover time, stable through camera movement.
      float phase = fract(dot(root.xz,vec2(.7537,.4591)));
      float irisShare = smoothstep(.8*phase,.8*phase+.2,flowers.y);
      float density = flowers.x * (1.-smoothstep(82.,114.,distanceAhead));
      float size = density * ${iris?'irisShare':'(1.-irisShare)'};
      transformed *= vec3(size, sqrt(size), size);
    `);
  };
  return material;
}

export function makeFlowers(T,scene,height){
  const wind={value:0};
  const r=random(24383),transform=new T.Object3D(),tint=new T.Color();
  const species=[false,true].map(iris=>({
    iris,material:paintedMaterial(T,iris,wind),
    shapes:[0,1,2].map(i=>[geometry(T,i,false,iris),geometry(T,i,true,iris)])
  }));
  const beds=[],depth=12.5,period=depth*14;
  for(let b=0;b<14;b++){
    const front=10-b*depth,rows=[[],[],[],[],[],[]];
    for(let row=0;row<16;row++) for(let col=0;col<83;col++){
      const z=front-(row+.08+.84*r())*depth/16;
      const x=-32+(col+.1+.8*r())*64/83;
      const wave=sin(x*.34+sin(z*.39))+cos(z*.68+x*.16);
      const h=1.85+wave*.22+r()*.91;
      const radius=(.38+.22*r())*(.62+.16*h);
      const kind=Math.floor(r()*3);
      rows[Math.abs(x)>16?kind+3:kind].push({x,z,y:height(x,z)-.055,h,radius,angle:(r()-.5)*1.44,
        value:.78+.19*r()+.046*wave});
    }
    const meshes=[];
    const irisRows=rows.map(()=>[]);
    // A single pale iris rises above the indigo mass, as in the painting.
    rows.forEach((row,i)=>row.forEach(plant=>{
      const a=sin(plant.x*37.97+plant.z*17.52);
      const kind=a>.68?1:0;
      irisRows[(i<3?0:3)+kind].push(plant);
    }));
    if(front>=-156&&front-12.5< -156){
      irisRows[2].push({x:-5.25,z:-156,y:height(-5.25,-156),h:4.15,radius:1.13,angle:.14,value:1.23});
    }
    for(const {iris,material,shapes} of species)(iris?irisRows:rows).forEach((row,i)=>{
      if(!row.length)return;
      const flowers=new T.InstancedBufferAttribute(new Float32Array(row.length*2),2);
      const levels=shapes[i%3].map(base=>{
        const geo=base.clone();
        geo.setAttribute('flowers',flowers);
        return geo;
      });
      const mesh=new T.InstancedMesh(levels[0],material,row.length);
      mesh.name=iris?'Irises':'Sunflowers';
      row.forEach(({x,y,z,h,radius,angle,value},j)=>{
        transform.position.set(x,y,z);
        transform.rotation.y=angle;
        transform.scale.set(radius,iris ? h*.88 : h,radius);
        transform.updateMatrix();
        mesh.setMatrixAt(j,transform.matrix);
        tint.setRGB(value,value,(iris?1:.9)*value);
        mesh.setColorAt(j,tint);
      });
      mesh.computeBoundingSphere();
      mesh.boundingSphere.radius+=.6;
      scene.add(mesh);
      meshes.push({iris,mesh,levels,central:i<3,row,flowers});
    });
    beds.push({front,meshes});
  }
  function update(t,z,sample){
    wind.value=t;
    for(const {front,meshes} of beds){
      // Recycle only after the back edge passes the camera. Its new position
      // is beyond the far fade, so neither growing plants nor wind pop.
      const offset=period*Math.floor((z-front+25)/period);
      const distance=z-front-offset;
      for(const plant of meshes){
        const {mesh,levels,central}=plant;
        if(plant.offset!==offset){
          plant.offset=offset;
          plant.present=false;
          plant.row.forEach(({x,z},i)=>{
            const d=-z-offset+3.5*sin(.42*x)+.23*x;
            const cover=1-T.MathUtils.smoothstep(sample(-z-offset,'water'),.04,.42);
            const a=sample(d,'sunflower')*cover,b=sample(d,'iris')*cover;
            plant.flowers.setXY(i,Math.min(1,a+b),a+b>0?b/(a+b):0);
            if(plant.iris?b>0:a>0)plant.present=true;
          });
          plant.flowers.needsUpdate=true;
        }
        mesh.visible=distance<114&&plant.present;
        if(!mesh.visible)continue;
        mesh.position.z=offset;
        mesh.geometry=levels[central&&distance<8&&distance>=-21?1:0];
      }
    }
  }

  return update;
}

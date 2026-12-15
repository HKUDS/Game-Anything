import {sway} from './wind.js'
// Provençal hamlets along the route. The paint is geometry: tapered ribbons ride the
// surface of every tree, and short, overlapping strokes follow the pitch of each roof.
export function makeVillage(T, scene, height) {
  const tau = 2 * Math.PI, {sin,cos,abs} = Math;
  let rng = 38459;
  const random = () => ((rng = Math.imul(rng,1664525)+1013904223 >>> 0) / 4294967296);
  const pick = colors => colors[Math.floor(random()*colors.length)];
  const paint = new Map();
  function pigment(hex) {
    if (!paint.has(hex)) paint.set(hex,new T.Color(hex));
    return paint.get(hex);
  }
  // A block keeps its buildings and trees for its entire visible lifetime.
  const walls = new T.MeshLambertMaterial({vertexColors:true, side:T.DoubleSide, flatShading:true});
  const leaves = walls.clone(),clock={value:0};
  sway(leaves,clock,2,15,.33);
  const lights = new T.MeshBasicMaterial({vertexColors:true, side:T.DoubleSide, transparent:true, depthWrite:false});
  const batches = [];
  const garden = new T.Group();
  garden.name = 'Cypresses and villages';
  scene.add(garden);
  let matte, glow, originX, originY, originZ, scale, co, si;
  function begin(x,z,s=1,angle=0) {
    originX=x;originY=height(x,z);originZ=z;scale=s;co=cos(angle);si=sin(angle);
  }
  function vertex(batch,p,c) {
    const [x,y,z] = p;
    batch.xyz.push(originX+scale*(co*x+si*z),originY+scale*y,originZ+scale*(co*z-si*x));
    batch.rgb.push(c.r,c.g,c.b);
  }
  function patch(hex,a,b,c,d,lit=false) {
    const batch=lit?glow:matte, k=batch.xyz.length/3, color=pigment(hex);
    vertex(batch,a,color);vertex(batch,b,color);vertex(batch,c,color);
    batch.index.push(k,k+1,k+2);
    if(d){vertex(batch,d,color);batch.index.push(k,k+2,k+3);}
  }
  function wall(c,x,y,z,w,h,lit=false){
    patch(c,[x-w/2,y,z],[x+w/2,y,z],[x+w/2,y+h,z],[x-w/2,y+h,z],lit);
  }
  function box(c,x,y,z,w,h,d){
    const l=x-w/2,r=x+w/2,f=z+d/2,b=z-d/2;
    wall(c,x,y,f,w,h);wall(c,x,y,b,w,h);
    for(const a of [l,r])patch(c,[a,y,b],[a,y,f],[a,y+h,f],[a,y+h,b]);
    patch(c,[l,y+h,f],[r,y+h,f],[r,y+h,b],[l,y+h,b]);
  }
  function slash(c,a,b,w,lit=false) {
    const [x,y,z]=a, [u,v,k]=b;
    const dx=u-x,dy=v-y,dz=k-z;
    const length=Math.hypot(dx,dy,dz)||1;
    const width=w/length;
    const edge=[-dy*width,dx*width,abs(dz)>abs(dx)+abs(dy)?w:0];
    if (abs(dz)>abs(dx)+abs(dy)) { edge[0]=w;edge[1]=0;edge[2]=0; }
    patch(c,a,[x+dx*.34+edge[0],y+dy*.34+edge[1],z+dz*.34+edge[2]],b,
      [x+dx*.62-edge[0],y+dy*.62-edge[1],z+dz*.62-edge[2]],lit);
  }
  // One closed sweep and two layers of flame-shaped needles. Their paths turn with
  // the trunk so a tree keeps its flowing silhouette from the side as well as head-on.
  const greens=[0x102e35,0x103e3e,0x143f3a,0x244930,0x123439,0x0d2938];
  const blades=[0x245d4f,0x326652,0x16365c,0x758340,0x48806c,0x092837,0x0b3343,0x526f34];
  function plume(x,y,z,h,r,phase,lean,main) {
    const sections=main?13:8, sides=main?9:6;
    function point(t,a,rise=1) {
      const wave=phase+8*t, roll=a+.55*sin(phase+t*5)+t*.59;
      const width=r*(.32+.8*Math.pow(sin(Math.PI*t),.72))*(1-t**2.4);
      return [x+lean*t*t+r*.28*sin(wave)+width*rise*cos(roll),
        y+h*t,z+.18*r*cos(wave*1.11)+width*rise*sin(roll)];
    }
    for(let i=0;i<sections;i++)for(let j=0;j<sides;j++){
      const t=i/sections,u=(i+1)/sections,a=tau*j/sides,b=tau*(j+1)/sides;
      patch(pick(greens),point(t,a),point(t,b),point(u,b),i===sections-1?null:point(u,a));
    }
    const count=main?71:26;
    for(let j=0;j<count;j++){
      const start=random()*.86, duration=Math.min(1-start,.11+random()*.34);
      const a=random()*tau, spread=.054+random()*.12, curl=.35+random()*.34;
      const tone=j%17===0?0xa49d43:pick(blades);
      function tip(u,side) {
        const t=start+duration*u;
        return point(t,a+curl*sin(4*u+phase)+side*spread*sin(Math.PI*u),
          1.025+.167*sin(Math.PI*u)+.13*u);
      }
      for(let k=0;k<4;k++){
        const t=k/4,u=(k+1)/4;
        patch(tone,tip(t,-1),tip(u,-1),tip(u,1),tip(t,1));
      }
    }
  }
  function tree(x,z,h) {
    begin(x,z,h,random()*tau);
    box(0x482f29,0,-.18,0,.064,.49,.057);
    const r=.081+random()*.041, phase=random()*tau;
    plume(0,.065,0,.935,r,phase,.095*(random()-.5),true);
    for(const side of [-1,1])plume(side*r*.75,.036,.008,.54+random()*.29,r*.57,phase+side,side*.043,false);
    plume(0,.051,r*.74,.39+random()*.2,r*.55,phase+1.8,-.043,false);
  }
  function grove(x,z,h,count) {
    const sign=Math.sign(x);
    for(let i=0;i<count;i++){
      tree(x+sign*i*1.85,z-i*1.97+(random()-.5)*1.2,h*(i===0?1:.53+random()*.58));
    }
  }

  const wallColors=[0xe8ca83,0xf0ddaf,0xd9a66b,0xbbb08a,0xe6b772,0xf2d499];
  const stoneMarks=[0xffdf99,0xa97b53,0xb49171,0xe2ad64,0xf1da9d,0xbba47e,0xf7e7af];
  const tiles=[0xc55429,0xd67532,0xf39743,0xb64427,0xdd592b,0xffad4d,0xb4633d];
  const blues=[0x143451,0x215087,0x366b8a,0x447d99];
  const lightColors=[0xffc335,0xffe15c,0xffed85,0xffaf28];
  function windowAt(x,y,z,night,shutters=true) {
    const lit=night&&random()>.11;
    wall(0x222c42,x,y,z,.55,.78);
    wall(lit?pick(lightColors):pick(blues),x,y+.048,z+.013,.433,.675,lit);
    wall(0x283246,x,y+.03,z+.022,.036,.71);
    wall(0x283246,x,y+.448,z+.025,.5,.041);
    box(0xf8d390,x,y-.071,z+.015,.698,.074,.166);
    if(!shutters)return;
    for(const s of [-1,1]){
      const k=x+s*.408;
      box(pick(blues),k,y+.008,z,.22,.73,.067);
      for(let j=0;j<5;j++)slash(j%2?0x123455:0x4e92ae,[k-.108,y+.09+.131*j,z+.046],
        [k+.094,y+.135+.131*j,z+.046],.024);
    }
  }
  function roof(w,d,y,h,slate=false) {
    const a=w/2+.21,b=d/2+.21;
    for(const side of [-1,1]){
      function tile(u,v,r=0){return [(2*u-1)*a,y+h*(1-v)+r,side*b*v];}
      patch(slate?0x29394e:0x883522,tile(0,0),tile(1,0),tile(1,1),tile(0,1));
      const cols=Math.round(w*4.3),rows=6;
      for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
        const x=(i+random()*.14)/cols,v=(j+random()*.15)/rows;
        const right=(i+.96)/cols,end=(j+.96)/rows;
        const color=pick(slate?blues:tiles);
        patch(color,tile(x,v,.018),tile(right,v,.02),tile(right,end,.032),tile(x,end,.04));
        if((i+j)%3===1)slash(slate?0x7991ab:0xfbc153,tile(x+.004,v,.057),tile(x+.008,end,.065),.021);
      }
      box(0x6b412e,0,y-.096,side*b,w+.48,.107,.11);
      patch(slate?0xb69863:0xe3bc79,[side*w/2,y,-b],[side*w/2,y,b],[side*w/2,y+h,0]);
    }
    box(slate?0x1f324c:0xd87631,0,y+h-.04,0,w+.59,.114,.17);
  }
  function cottage(x,z,size,night=false,angle=0) {
    begin(x,z,size,angle);
    const w=3.8+random()*1.21,d=2.75+random()*.7,f=d/2,h=random()<.37?3.54:2.21;
    // A low stone course keeps the threshold on the same ground as the trees.
    box(0x997554,0,-.19,0,w+.37,.27,d+.38);
    for(let j=0;j<8;j++){
      const step=(w+.37)/8;
      box(stoneMarks[j%stoneMarks.length],(j-3.5)*step,-.09,f+.19,step*.965,.19,.06);
    }
    box(pick(wallColors),0,-1.96,0,w,h+1.96,d);
    box(0x735441,0,-.39,0,w+.064,.57,d+.071);
    for(let i=0;i<94;i++){
      const a=(random()-.5)*(w-.43),b=.08+random()*(h-.21);
      slash(pick(stoneMarks),[a-.19,b,f+.013],[a+.186,b+random()*.094,f+.013],.041);
    }
    box(0x54402d,0,-.41,f+.05,.84,1.935,.15);
    wall(pick(blues),0,-.27,f+.133,.711,1.73);
    for(let i=-2;i<3;i++)wall(0x1d384b,i*.135,-.17,f+.15,.023,1.57);
    wall(0xdcb359,0,.997,f+.164,.64,.094);
    box(0xf9da8b,0,1.526,f+.074,1.041,.129,.279);
    for(const s of [-1,1]){
      windowAt(s*w*.313,.63,f+.039,night);
      if(h>3)windowAt(s*w*.313,2.126,f+.038,night);
      const saved=[originX,originZ,co,si];
      originX+=scale*co*s*w/2;originZ-=scale*si*s*w/2;
      [co,si]=[-si*s,co*s];
      windowAt(0,.68,.03,night);
      if(h>3)windowAt(0,2.19,.03,night,false);
      [originX,originZ,co,si]=saved;
    }
    if(h>3)windowAt(0,2.13,f+.04,night,false);
    roof(w,d,h,1.08+random()*.36);
    box(0xa97755,-w*.29,h+.43,-.49,.48,1.138,.41);
    box(0x773c2b,-w*.29,h+1.53,-.49,.62,.14,.474);
  }
  function church(x,z,s) {
    begin(x,z,s,0.39);
    box(0xcba969,0,-2.1,0,5.9,5.3,3.36);
    roof(5.9,3.36,3.2,2.05,true);
    for(let i=-2;i<=2;i++){
      const k=i*1.114;
      wall(0x223760,k,.57,1.724,.52,1.56);
      wall(0xffbf40,k,.64,1.74,.32,1.41,true);
      patch(0xffd963,[k-.16,2.05,1.74],[k+.16,2.05,1.74],[k,2.42,1.74],null,true);
      wall(0x4b453d,k,.637,1.76,.048,1.488);
      box(0xc5945d,k-.49,.09,1.74,.163,2.51,.273);
    }
    const cx=-2.46;
    box(0xd9b778,cx,-1.7,1.237,1.86,8.49,1.967);
    for(const y of [3.67,5.49,6.71])box(0x495675,cx,y,1.237,2.03,.135,2.09);
    wall(0x212e49,cx,.046,2.243,1.162,2.101);
    for(const side of [-1,1])windowAt(cx+.41*side,5.765,2.254,true,false);
    for(let i=0;i<24;i++){
      const a=i*tau/24,b=(i+1)*tau/24;
      const P=(angle,r,z)=>[cx+r*cos(angle),4.638+r*sin(angle),z];
      patch(0xfdd65d,P(a,.574,2.255),P(b,.574,2.255),P(0,0,2.255),null,true);
      patch(0x343754,P(a,.574,2.26),P(b,.574,2.26),P(b,.678,2.26),P(a,.678,2.26));
      if(i%2===0)slash(0x303453,P(a,.466,2.265),P(a,.556,2.265),.033);
    }
    slash(0x102038,[cx,4.638,2.278],[cx-.263,4.86,2.278],.048);
    slash(0x102038,[cx,4.638,2.28],[cx+.067,5.115,2.28],.047);
    for(let i=0;i<8;i++){
      const P=(j,t)=>[cx+1.405*cos((j+.5)*tau/8)*(1-t),6.837+t*5.23,1.237+1.405*sin((j+.5)*tau/8)*(1-t)];
      patch(pick(blues),P(i,0),P(i+1,0),P(i,1));
      for(let k=0;k<19;k++){
        const t=random()*.87,j=i+random();
        slash(pick([0x44537c,0x7688a4,0x1b2744,0x56658a]),P(j,t),P(j,t+.108),.038);
      }
    }
    box(0xd4a03b,cx,11.91,1.237,.112,1.176,.112);
    box(0xfce280,cx,12.576,1.237,.748,.115,.134);
  }

  function cluster(z,material,draw) {
    const fresh=()=>({xyz:[],rgb:[],index:[]});
    matte=fresh();glow=fresh();draw();
    for(const data of [matte,glow]){
      if(!data.index.length)continue;
      const geometry=new T.BufferGeometry();
      geometry.setAttribute('position',new T.Float32BufferAttribute(data.xyz,3));
      geometry.setAttribute('color',new T.Float32BufferAttribute(data.rgb,3));
      geometry.setIndex(data.index);
      geometry.computeVertexNormals();geometry.computeBoundingSphere();
      const mesh=new T.Mesh(geometry,data===glow?lights:material);
      mesh.name=data===glow?'Window light':material===leaves?'Cypresses':'Village';
      garden.add(mesh);batches.push({z,mesh});
    }
  }
  // A full ring is longer than the view frustum plus a whole block on
  // either side. All offsets below are fixed in world space, never camera-relative.
  const count=7, block=50, period=block*count;
  for(let i=0;i<count;i++){
    const base=-block*i;
    const s=i%2?1:-1;
    cluster(base-26,walls,()=>{
      for(const side of [s,-s]){
        const z=base-(side===s?12:33);
        const x=side*(15.7+random()*2.6);
        cottage(x,z,1.08+random()*.33,true,-side*(.28+random()*.44));
        cottage(x+side*7.6,z+3.8,1.05+random()*.27,true,-side*(.15+random()*.37));
        cottage(side*12.4,z-10,1.08,true,-side*.52);
        cottage(side*20.2,z-13,.94,true,-side*.21);
        if((i+side+1)%3!==0)cottage(x+side*3.4,z-7.2,1.04+random()*.23,true,-side*.32);
      }
      if(i===2||i===6)church(-s*14.3,base-9,1.36);
      if(i===0||i===4)church(s*19.8,base-34,1.35);
    });
    cluster(base-26,leaves,()=>{
      for(const side of [s,-s]){
        const near=side===s?1.5:22.5;
        grove(side*(13.5+random()*1.3),base-near,9.2+random()*4.6,3);
        grove(side*(13.2+random()*1.2),base-near-22,8.6+random()*3.7,2);
        tree(side*(25+random()*2.2),base-near-18,10.7+random()*3.6);
      }
    });
  }
  matte=glow=null;
  return function update(t,z,sample,night) {
    clock.value=t;
    lights.opacity=T.MathUtils.smoothstep(night,0,1)*(.965+.035*sin(t*1.65));
    for(const {mesh,z:origin} of batches){
      const laps=Math.floor((z+65-origin)/period);
      mesh.position.z=laps*period;
      const d=-origin-mesh.position.z;
      const key=mesh.material===leaves?'cypress':'town';
      const local=sample(d,key);
      mesh.visible=local>.12&&mesh.material.opacity>0&&z+d>=-48&&z+d<=245;
    }
  };
}

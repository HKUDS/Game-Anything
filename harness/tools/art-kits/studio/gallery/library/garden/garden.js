// 听枫小筑 · all dimensions in metres, pond surface y = 0.
// Edit the shot table or pass your own seed to buildGarden.
import * as T from '../../../../../../../modes/guided/starters/3d/game/assets/three/three.module.js';
import {optics} from './optics.js';
export const shots=[
  {name:'隔水望亭',eye:[5.4,3.45,19.4],end:[1.35,2.42,15.8],aim:[-.2,2.93,0],to:[-.55,2.45,0],fov:36},
  {name:'穿花拂水',eye:[-1.43,.54,10.44],end:[.93,.76,9.45],aim:[-.14,.13,1],to:[-1.4,2.25,0],fov:38},
  {name:'夜渡月门',eye:[9,2.28,7.6],end:[7,2.63,6.65],aim:[.3,2.18,-.6],to:[-1.8,2.3,-1],fov:39}
];
export function buildGarden(width,height,seed=173,geometryOnly=false,extend=null){
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(35,width/height,.08,180);
  const V=(...a)=>new T.Vector3(...a),C=c=>new T.Color(c),pi=Math.PI,tau=pi*2;
  const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  const R=(a,b)=>a+rand()*(b-a),pick=a=>a[Math.floor(rand()*a.length)];
  const paint=(c,g=1)=>C(c).multiplyScalar(g);
  const ambient=new T.HemisphereLight(0xc2dcff,0x79647a,1.14);
  const light=new T.DirectionalLight(0xffbd7e,2.45);
  light.position.set(-9,7,3.2);light.castShadow=true;
  Object.assign(light.shadow.camera,{left:-14,right:14,top:13,bottom:-13,near:.1,far:44});
  light.shadow.mapSize.set(2048,2048);light.shadow.bias=-.00022;light.shadow.normalBias=.012;
  light.shadow.radius=2.5;
  scene.add(light,ambient);
  scene.fog=new T.FogExp2(0x758398,.0165);
  const foliage=new T.MeshLambertMaterial({side:T.DoubleSide});
  foliage.onBeforeCompile=s=>{s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>',`
    outgoingLight+=diffuseColor.rgb*(.12+smoothstep(.08,.42,diffuseColor.r)*.33);
    #include <opaque_fragment>`);};
  const wind={value:0};
  const colorLeaves=foliage.onBeforeCompile;
  foliage.onBeforeCompile=s=>{
    colorLeaves(s);
    s.uniforms.wind=wind;
    s.vertexShader='uniform float wind;\n'+s.vertexShader.replace('#include <project_vertex>',`
      vec3 p=instanceMatrix[3].xyz;
      float breeze=sin(p.x*1.8+p.y+p.z*.7+wind*1.5)+.3*sin(p.z*5.+wind*3.4);
      transformed.y+=breeze*.46;
      transformed.x+=.17*breeze;
      #include <project_vertex>`);
  };
  const solid=new T.MeshLambertMaterial({side:T.DoubleSide});
  const bright=new T.MeshBasicMaterial({side:T.DoubleSide});
  const grain=new T.MeshLambertMaterial({side:T.DoubleSide});
  grain.onBeforeCompile=s=>{
    s.vertexShader='varying vec3 wp;\n'+s.vertexShader.replace('#include <worldpos_vertex>',`
      #include <worldpos_vertex>
      vec4 p=vec4(transformed,1.);
      #ifdef USE_INSTANCING
        p=instanceMatrix*p;
      #endif
      wp=(modelMatrix*p).xyz;`);
    s.fragmentShader=`varying vec3 wp;
      float hash(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
      float grit(vec3 p){
        vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
        vec3 a=vec3(1,0,0),b=a.yxz,c=a.yzx;
        return mix(mix(mix(hash(i),hash(i+a),f.x),mix(hash(i+b),hash(i+a+b),f.x),f.y),
          mix(mix(hash(i+c),hash(i+c+a),f.x),mix(hash(i+b+c),hash(i+a+b+c),f.x),f.y),f.z);}
      `+s.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      float n=grit(wp*5.)*.37+grit(wp*24.)*.34+grit(wp*103.)*.29;
      diffuseColor.rgb*=.43+.95*n;
      `);
  };
  let part='pavilion';
  const shapes=new Map(),batches=new Map(),obj=new T.Object3D(),up=V(0,1,0);
  function geometry(key){
    if(!shapes.has(key)){
      const g=key==='box'?new T.BoxGeometry():key==='ball'?new T.SphereGeometry(1,14,9):
        key==='leaf'?new T.OctahedronGeometry(1):key==='twig'?new T.CylinderGeometry(.64,1,1,6):
        key==='rod'?new T.CylinderGeometry(1,1,1,10):key==='pillar'?new T.CylinderGeometry(1,1,1,20):
        new T.IcosahedronGeometry(1,2);
      if(key.startsWith('rock')){
        const p=g.attributes.position;
        for(let i=0;i<p.count;i++){
          let x=p.getX(i),y=p.getY(i),z=p.getZ(i);
          const n=1+.13*Math.sin(x*5+z*8+y*5+shapes.size)+.066*Math.sin(y*13+x*11);
          p.setXYZ(i,x*n+.25*y,Math.min(.82,y*n),z*n);
        }
        g.computeVertexNormals();
      }
      shapes.set(key,g);
    }
    return shapes.get(key);
  }
  function put(key,pos,scale,c,rot=[0,0,0],mat=solid){
    const id=key+mat.id+(geometryOnly?part:"");
    if(!batches.has(id))batches.set(id,{g:geometry(key),mat,part,parts:[]});
    obj.position.copy(pos);obj.scale.set(...scale);
    if(rot.isQuaternion)obj.quaternion.copy(rot);else obj.rotation.set(...rot);
    obj.updateMatrix();
    batches.get(id).parts.push([obj.matrix.clone(),C(c)]);
  }
  function box(x,y,z,w,h,d,c,ry=0,mat=grain){
    put('box',V(x,y,z),[w,h,d],c,[0,ry,0],mat);
  }
  function line(a,b,r,c,key='rod',mat=solid){
    const d=b.clone().sub(a),l=d.length();
    put(key,a.clone().lerp(b,.5),[r,l,r],c,new T.Quaternion().setFromUnitVectors(up,d.normalize()),mat);
  }
  function surface(points,indices,c,mat=solid){
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(points,3));g.setIndex(indices);g.computeVertexNormals();
    const m=mat.clone();m.color.set(c);m.onBeforeCompile=mat.onBeforeCompile;
    const o=new T.Mesh(g,m);o.name=part;o.receiveShadow=o.castShadow=true;scene.add(o);return o;
  }
  const tiles=0x263238,edge=0x485357,wood=0x55271b,red=0x8e3322,brass=0x916336,jade=0x23545a;
  const glows=[];
  function lantern(x,y,z,r){
    const hot=paint(0xff9236,3.25);
    put('ball',V(x,y,z),[r,r*1.32,r],hot,undefined,bright);
    for(let j=-5;j<=5;j++){
      const u=j/6;
      put('rod',V(x,y+r*1.32*u,z),[r*Math.sqrt(1-u*u)*1.033,.009,r*Math.sqrt(1-u*u)*1.033],0xc55018);
    }
    for(const s of [-1,1])put('rod',V(x,y+s*r*1.27,z),[r*.44,r*.24,r*.44],wood);
    line(V(x,y-r,z),V(x,y-r*2.52,z),r*.077,0xca3818);
    line(V(x,y+r,z),V(x,y+r*2.7,z),.009,wood);
    glows.push([x,y,z,r*10]);
  }
  // Hip roofs. Each row follows a quadratic sag and a corner lift.
  function roof(cx,y,cz,w,d,h,ridge,detailed=true){
    const sides=[[w,d,ridge,1,0],[w,d,ridge,-1,0],[d,w-ridge,0,1,1],[d,w-ridge,0,-1,1]];
    for(const [span,depth,top,sign,swap] of sides){
      const at=(u,v)=>{
        const offset=u*(span*(1-v)+top*v),run=(swap?w:d)-v*depth;
        const lift=.19*Math.min(span,3)*Math.pow(Math.abs(u),4)*(1-v)**2;
        return V(cx+(swap?sign*run:offset),y+h*(v*.29+v*v*.71)+lift,cz+(swap?offset:sign*run));
      };
      const N=Math.ceil(span*(detailed?14:6)),M=detailed?9:5,pts=[],idx=[];
      for(let i=0;i<=N;i++){
        const u=2*i/N-1;
        for(let j=0;j<=M;j++){
          const p=at(u,j/M),k=i*(M+1)+j;
          pts.push(...p.toArray());
          if(i*j)idx.push(k,k-1,k-M-2,k,k-M-2,k-M-1);
          if(j&&detailed)line(at(u,(j-1)/M),p,i===0||i===N?.079:.036,paint(edge,R(.72,1.17)));
        }
        if(i){
          const a=at(u-2/N,0),b=at(u,0);
          line(a,b,.09,tiles);
          line(a.add(V(0,-.105,0)),b.add(V(0,-.105,0)),.048,wood);
          if(detailed){
            line(at(u,0).add(V(0,-.095,0)),at(u,.39).add(V(0,-.115,0)),.04,red);
            put('ball',at(u,0),[.047,.048,.047],0x69736c);
          }
        }
      }
      surface(pts,idx,tiles);
      for(const s of [-1,1]){
        let p=at(s,0);
        for(let k=1;k<6;k++){
          const b=at(s,0).add(V((swap?sign:s)*k*.054,k*k*.017,(swap?s:sign)*k*.054));
          line(p,b,.09-k*.012,tiles);p=b;
        }
      }
    }
    box(cx,y+h+.055,cz,ridge*2+.18,.21,.22,edge);
    for(const s of [-1,1]){
      let p=V(cx+ridge*s,y+h+.07,cz);
      for(let i=1;i<8;i++){
        const b=V(cx+s*(ridge+i*.04),y+h+.07+.006*i*i,cz);
        line(p,b,.124-i*.011,edge);p=b;
      }
    }
  }
  function balustrade(x,y,z,len,angle=0){
    const at=(u,v)=>V(x+u*Math.cos(angle),y+v,z-u*Math.sin(angle));
    const n=Math.ceil(len/1.26);
    for(const v of [.09,.42,.66])line(at(0,v),at(len,v),v===.66?.046:.027,red);
    for(let j=0;j<=n;j++){
      const t=len*j/n;
      line(at(t,0),at(t,.78),.062,wood);put('ball',at(t,.79),[.07,.08,.07],brass);
      if(j<n)for(let k=1;k<6;k++)line(at(t+len/n*k/6,.1),at(t+len/n*k/6,.43),.022,red);
    }
  }
  // A waterside reading room with a recessed lattice screen and a covered veranda.
  function hall(cx,cz){
    box(cx,.31,cz,5.8,.87,4.85,0x625e55);
    box(cx,.77,cz,6,.15,5,0xa09a87);
    for(let i=0;i<32;i++)box(cx,.859,cz-2.34+i*.15,5.8,.06,.145,paint(wood,R(.8,1.38)));
    for(let i=-6;i<=6;i++)for(let j=0;j<3;j++)
      box(cx+i*.434,.154+j*.205,cz+2.44,.425,.194,.04,paint(0x777472,R(.63,1.15)));
    for(const dx of [-2.3,-.86,.86,2.3])for(const dz of [-1.8,1.8]){
      const x=cx+dx,z=cz+dz;
      put('pillar',V(x,2.42,z),[.112,3.13,.112],red,undefined,grain);
      for(const [v,r,h,c] of [[.96,.17,.16,0x77746f],[1.11,.13,.12,wood],[3.5,.129,.044,brass],[3.6,.15,.11,jade]])
        put('pillar',V(x,v,z),[r,h,r],c);
      for(let i=0;i<4;i++){
        const l=.34+i*.18;
        box(x,3.62+i*.12,z,l,.105,.16,i%2?red:jade);
        box(x,3.68+i*.12,z,.16,.09,l,i%2?jade:wood);
      }
      if(dz>0)for(const s of [-1,1])line(V(x,3.15,z),V(x+.44*s,3.59,z),.044,wood);
    }
    for(const dz of [-1.8,1.8]){
      for(const [v,h,c] of [[3.6,.18,wood],[3.77,.14,jade],[3.86,.035,brass],[4,.18,red]])
        box(cx,v,cz+dz,5.22,h,.23,c);
      for(let k=-21;k<=21;k++)box(cx+k*.12,3.76,cz+dz+.125,.047,.092,.018,brass);
    }
    for(const dx of [-2.31,2.31]){
      box(cx+dx,3.83,cz,.2,.35,4.3,red);
      balustrade(cx+dx,.89,cz+1.82,3.63,pi/2);
    }
    for(let j=0;j<10;j++){
      const x=cx+(j-4.5)*.45,z=cz-.88;
      box(x,2.25,z,.441,2.68,.12,wood);
      box(x,2.47,z+.074,.376,1.79,.02,paint(0xff963a,R(.78,1.48)),0,bright);
      for(const i of [-1,1])box(x+i*.105,2.47,z+.1,.019,1.81,.03,wood);
      for(let k=-5;k<=5;k++)box(x,2.47+k*.16,z+.115,.4,.017,.025,wood);
      for(let k=-2;k<=2;k++)for(const s of [-1,1]){
        const mid=V(x,2.47+k*.32,z+.137);
        for(const t of [-1,1])line(mid.clone().add(V(.1*s,0,0)),mid.clone().add(V(0,.16*t,0)),.009,wood);
      }
      box(x,1.255,z+.065,.34,.45,.04,red);
    }
    box(cx,4.08,cz,5.14,.16,4.1,wood);
    balustrade(cx-2.32,.89,cz+1.8,1.46);balustrade(cx+.86,.89,cz+1.8,1.46);
    for(let i=0;i<3;i++)box(cx,.75-i*.2,cz+2.55+i*.24,1.94,.22,.36,0x79776e);
    for(const i of [-1,1])for(const j of [-1,1])lantern(cx+2.59*i,3.45,cz+j*2.24,.21);
    roof(cx,4.09,cz,3.18,2.68,1.45,1.42);
    const lamp=new T.PointLight(0xff8039,13,5);lamp.position.set(cx,2.36,cz+.45);scene.add(lamp);
  }
  hall(-2.15,-1.15);
  function wall(){
    const cx=5.15,z=-2.5,y=1.96,r=1.55;
    const path=new T.Shape();
    path.moveTo(-5,-2.4);path.lineTo(9,-2.4);path.lineTo(9,1.98);path.lineTo(-5,1.98);path.closePath();
    const hole=new T.Path();hole.absarc(0,0,r,0,tau,true);path.holes.push(hole);
    const g=new T.ExtrudeGeometry(path,{depth:.34,bevelEnabled:false,curveSegments:80});
    const mat=grain.clone();mat.color.set(0xe6dfc9);mat.onBeforeCompile=grain.onBeforeCompile;
    const m=new T.Mesh(g,mat);m.name='gate';m.position.set(cx,y,z);m.receiveShadow=m.castShadow=true;scene.add(m);
    for(let j=0;j<76;j++){
      const a=tau*j/76;
      put('box',V(cx+(r+.11)*Math.cos(a),y+(r+.11)*Math.sin(a),z+.2),[.25,.133,.48],paint(edge,R(.72,1.24)),[0,0,a],grain);
    }
    for(let j=0;j<100;j++){
      const x=j*.14;
      for(const s of [-1,1])line(V(x,4.25,z+.15),V(x,3.99,z+.15+.59*s),.082,paint(edge,R(.65,1.03)));
      if(j<24||j>49)box(x,.27,z+.28,.135,1.04,.28,paint(edge,R(.75,1.13)));
    }
    box(7,3.94,z+.15,14,.17,1.04,tiles);box(7,4.29,z+.15,14,.13,.18,edge);
  part='bridge';
    // A raised footbridge crosses the pool to the circular opening.
    const pt=(t,s,h)=>V(4.36+t*1.58+s*.94,.62+.66*Math.sin(pi*t)+h,3.85-7*t);
    for(let j=0;j<45;j++){
      const t=j/44,p=pt(t,0,0);
      put('box',p,[2.15,.19,.158],paint(0x948c7c,R(.81,1.14)),[.285*Math.cos(t*pi),-.2,0],grain);
      for(const s of [-1,1]){
        if(j<44)for(const h of [-.2,.34,.69])line(pt(t,s,h),pt((j+1)/44,s,h),h<0?.16:.044,h<0?edge:wood);
        if(j%5===0){
          line(pt(t,s,-.2),pt(t,s,.81),.073,red);
          put('ball',pt(t,s,.84),[.069,.076,.069],brass);
        }
        if(j%2===0)line(pt(t,s,.06),pt(t,s,.33),.021,wood);
      }
    }
    for(const j of [0,10,34])for(const s of [-1,1])line(pt(j/44,s,-1.5),pt(j/44,s,-.14),.14,wood);
  part='gate';
    for(const i of [-1,1])lantern(cx+i*1.95,2.62,z+.73,.175);
  }
  part='gate';
  wall();
  part='background';
  box(0,.025,-9,49,.32,12,0x2e402f);
  for(let i=0;i<8;i++)box(5,.353,-3.1-i*.69,2.2,.13,.677,0x736559);
  for(const x of [-10,-6,3,8]){
    const l=new T.PointLight(0xff8835,3.5,3.4);
    l.position.set(x,2.53,-1.34);scene.add(l);
  }
  // Layered distant rooflines and mountain silhouettes.
  for(let j=0;j<9;j++){
    const x=j*6-24,z=R(-18,-11),y=R(3.1,5.4);
    box(x,y*.5,z,5.75,y,4,0xbdb6a4);roof(x,y,z,3.68,2.66,1.58,1.9,false);
  }
  for(let j=0;j<4;j++){
    const w=2.85-j*.48;
    box(8,5+j*1.47,-21,w*1.3,1.35,w*1.3,wood);
    roof(8,5.55+j*1.47,-21,w,w,1.3,.03,false);
  }
  line(V(8,10.8,-21),V(8,12.8,-21),.083,wood);
  for(let j=0;j<4;j++){
    let pts=[],idx=[];
    for(let i=0;i<=480;i++){
      const x=i*.4-96,h=6.4+j*3.1+Math.sin(i*.044+j*4)*4.3+Math.sin(i*.116+j)*2+Math.sin(i*.426)*.61+rand()*.59;
      pts.push(x,-1,-25-j*10,x,h,-25-j*10);
      const k=2*i;if(i)idx.push(k-2,k-1,k,k,k-1,k+1);
    }
    const hill=surface(pts,idx,[0x435466,0x586474,0x7b7c85,0x997e7b][j],bright);
    hill.material.onBeforeCompile=s=>{
      s.vertexShader='varying float alt;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n alt=position.y;');
      s.fragmentShader='varying float alt;\n'+s.fragmentShader.replace('#include <opaque_fragment>',`
        outgoingLight+=vec3(.31,.19,.14)*exp(-max(0.,alt-3.)*.35);
        #include <opaque_fragment>`);
    };
  }
  part='bank';
  const moss=[0x63703a,0x777c34,0x34492b,0x535c2a];
  function rock(x,y,z,r,h,d){
    const pos=V(x,y,z);
    put('rock'+Math.floor(rand()*7),pos,[r,h,d],paint(pick([0x566067,0x514f4c,0x847771,0x474946]),R(.68,1.1)),[R(-.22,.22),R(-.45,.45),R(-.18,.18)],grain);
    for(let j=0;j<8;j++){
      const a=rand()*tau,v=rand()*.74;
      put('rock1',V(x+r*(Math.cos(a)*v+.17),y+h*(.81-.35*v*v),z+d*Math.sin(a)*v),[r*.28,h*.12,d*.3],pick(moss),[0,a,0],grain);
    }
  }
  function tuft(x,y,z,r){
    for(let j=0;j<16;j++){
      const a=rand()*tau,l=r*R(.38,1.22);
      put('leaf',V(x+Math.cos(a)*l*.35,y+l*.46,z+Math.sin(a)*l*.35),[.024,l*.66,.012],pick(moss),[0,-a,R(-.87,-.21)]);
    }
  }
  for(const [x,z,rx,rz,h] of [[-7.4,0,3.65,3.55,1.21],[1.65,-1.17,2.45,2.54,.79],[8.8,1,3.43,4.3,1.3],[6.2,5,3,1.68,.88],[-8,6.6,2.93,1.81,.95],[-6,9,1.5,1,.55]]){
    put('ball',V(x,-.11,z),[rx,h,rz],0x2f4227,undefined,grain);
    for(let j=0;j<48;j++){
      const a=rand()*tau,u=R(.68,1.06),p=x+rx*Math.cos(a)*u,q=z+rz*Math.sin(a)*u;
      const y=h*Math.sqrt(Math.max(0,1-u*u))-.12,r=R(.13,.76);
      rock(p,y,q,r,r*R(.6,1.45),r*.78);
      if(j%2===0)tuft(p,y+r*.66,q,R(.26,.71));
    }
  }
  part='background';
  // A distant tree line screens the water horizon at the side of the court.
  for(let i=0;i<15;i++)put('ball',V(-19,1,-18+i*1.8),[4,3+Math.cos(i*4.5),3],0x29402e);
  part='bank';
  // Small shoreline stones with sparse reeds.
  for(let j=0;j<38;j++){
    const x=R(-9,9),z=R(-2.15,-1.5);
    if(Math.abs(x-5)<1.45)continue;
    rock(x,.02,z,.5,R(.25,.68),.48);
  }
  for(let j=0;j<7;j++)rock(1.4+R(-.66,.47),.45,R(-.53,.25),R(.35,.7),R(.64,2.4),.44);
  const autumn=[0xe44b14,0xff8420,0xb51e0d,0xe46911,0x86250f,0xf2a12c];
  const pine=[0x1a3928,0x526938,0x677033,0x213f2c,0x41582d];
  function crown(p,r,palette,detail){
    const base=pick(palette);
    for(let i=0;i<detail;i++){
      const a=rand()*tau,v=Math.sqrt(rand()),b=R(-1,1),s=R(.032,.085)*r**.45;
      const pos=p.clone().add(V(Math.cos(a)*v*r,(b*.32-v*v*.3)*r,Math.sin(a)*v*r));
      const col=paint(rand()<.58?base:pick(palette),(.9+b*.36)*R(.45,1.65));
      put('leaf',pos,[s,.16*s,s*.56],col,[R(-.85,.85),a,R(-.9,.9)],foliage);
    }
  }
  function tree(p,scale,lean,palette,depth){
    const flat=palette===pine;
    function branch(start,dir,len,r,k){
      const mid=start.clone().addScaledVector(dir,len*.54);
      mid.x+=R(-.14,.14)*len;mid.z+=R(-.1,.1)*len;
      const end=start.clone().addScaledVector(dir,len);
      const bark=paint(0x36271e,R(.61,1.45));
      line(start,mid,r,bark,'twig',grain);line(mid,end,r*.74,bark,'twig',grain);
      if(k===0){crown(end,len*(flat?1.5:1.26),palette,depth===4?310:95);return;}
      const a0=rand()*tau;
      for(let j=0;j<3;j++){
        const a=a0+tau*j/3+R(-.43,.43);
        const next=V(Math.cos(a),j===0?1.5:R(flat?-.49:-.25,.46),Math.sin(a));
        next.addScaledVector(dir,.88).normalize();
        branch(j===2?mid:end,next,len*R(.6,.86),r*(j===0?.65:.47),k-1);
      }
    }
    branch(p,V(lean,1,.04).normalize(),scale,scale*.125,depth);
  }
  part='maple';
  tree(V(-6.8,.3,1.4),2.87,.34,autumn,4);
  part='pine';
  tree(V(2,.53,-.94),1.42,.03,pine,4);
  part='grove';
  tree(V(9.55,.31,.45),2.45,-.36,pine,4);
  tree(V(5,0,-6.24),2.23,.14,autumn,4);
  tree(V(-9,.33,5.77),1.6,.38,pine,3);
  part='background';
  for(let i=0;i<22;i++)tree(V(R(-18,18),0,R(-13,-5)),R(1.8,3.29),R(-.35,.35),rand()<.32?autumn:pine,2);
  for(const s of [-1,1])for(let i=0;i<4;i++)tree(V(s*R(11,15),0,R(-4,3)),R(2,3.9),-.23*s,pine,2);
  part='pool';
  // Lotus pads and petals. The open centre keeps the pavilion reflection readable.
  for(const [cx,cz,r] of [[-3.6,5.2,1.45],[2.77,5.9,1.65],[-.19,8.63,1.56],[.6,2.38,.61],[-5,3.6,.88]]){
    for(let j=0;j<44;j++){
      const a=rand()*tau,u=r*Math.sqrt(rand()),x=cx+u*Math.cos(a),z=cz+u*Math.sin(a)*.58;
      const size=R(.092,.26),y=R(.01,.084);
      put('ball',V(x,y,z),[size,.013,size*.9],pick([0x345631,0x668345,0x546931,0x7a8637]),[R(-.21,.21),a,.09]);
      if(j%13)continue;
      const h=R(.22,.46);
      line(V(x,0,z),V(x,h,z),.009,0x425721);
      for(let k=0;k<19;k++){
        const t=k*2.4,v=k/19;
        put('ball',V(x+.084*v*Math.cos(t),h+.028*(1-v),z+.084*v*Math.sin(t)),[.031,.081,.023],
          paint(k<7?0xffe4d9:0xff91a5,R(.72,1.34)),[0,-t,-.21-v*1.02]);
      }
    }
  }
  part='lotus';
  // A near bloom for the low tracking shot, with cupped petals and a seed pod.
  {
    const x=-1.48,z=8.32,y=.334;
    line(V(x,0,z),V(x,y,z),.012,0x637536);
    for(let n=0;n<30;n++){
      const a=n*2.39996,l=n/30,pts=[],idx=[];
      for(let j=0;j<=12;j++)for(let i=0;i<=6;i++){
        const u=j/12,v=i/3-1,k=j*7+i;
        const w=Math.sin(pi*u)**.67*.058*v,b=.035+.064*l+(.045+.127*l)*u*u;
        pts.push(x+Math.cos(a)*b+Math.sin(a)*w,y+.166*u-.097*l*u*u+.019*v*v*Math.sin(pi*u)-.28*Math.sin(a)*b,z+Math.sin(a)*b-Math.cos(a)*w);
        if(i*j)idx.push(k-8,k-7,k,k-8,k,k-1);
      }
      surface(pts,idx,C(0xffeed4).lerp(C(0xf67695),l),solid).material.emissive.set(0x722533);
    }
    put('ball',V(x,y+.09,z),[.051,.039,.051],0xfdb635);
    for(let i=0;i<35;i++){
      const a=i*2.4;
      line(V(x,y,z),V(x+.057*Math.cos(a),y+.12+.013*Math.sin(i*3),z+.057*Math.sin(a)),.003,0xffcf50);
    }
  }
  part='pool';
  for(let i=0;i<210;i++){
    const a=rand()*tau,r=rand()*4;
    put('leaf',V(-3.65+r*Math.cos(a),.013,3.5+r*Math.sin(a)),[.05,.005,.027],pick(autumn),[0,a,0]);
  }
  function stoneLight(x,y,z){
    const slate=0x535251;
    box(x,y+.09,z,.58,.18,.58,slate);
    put('rod',V(x,y+.38,z),[.126,.54,.126],slate,undefined,grain);
    for(const [dy,w,h] of [[.18,.38,.08],[.62,.51,.11],[.72,.44,.11],[1.11,.53,.07],[1.17,.63,.063],[1.225,.46,.047],[1.274,.32,.05],[1.33,.18,.068]])box(x,y+dy,z,w,h,w,slate);
    box(x,y+.927,z,.308,.302,.308,paint(0xffab4a,2.2),0,bright);
    for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)if(i||j)
      box(x+i*.16,y+.929,z+j*.16,.029,.37,.029,wood);
    put('ball',V(x,y+1.44,z),[.092,.12,.092],slate);
    const l=new T.PointLight(0xff912f,2.6,2.54);
    l.position.set(x-.12,y+.95,z+.28);
    glows.push([x,y+.93,z,1.64]);scene.add(l);
  }
  part='lamp';
  stoneLight(3.2,.53,3.79);
  part='bank';
  stoneLight(-5.38,.69,2.1);
  stoneLight(6.24,.56,-1.42);
  part='tea';
  // Tea service visible through the open bay.
  box(-2.14,1.47,-.26,1.58,.105,.71,wood);
  box(-2.14,1.391,-.26,1.48,.058,.59,red);
  for(const x of [-2.78,-1.5])for(const z of [-.51,-.025])box(x,1.149,z,.079,.55,.079,wood);
  if(!extend){
  for(const x of [-2.27,-1.77,-1.61]){
    put('ball',V(x,1.563,-.09),[.061,.047,.061],0xdfdcc4);
    put('rod',V(x,1.59,-.09),[.053,.008,.053],0x56341a);
  }
  put('ball',V(-2.06,1.615,-.28),[.138,.104,.138],0x783116);
  put('ball',V(-2.06,1.723,-.28),[.061,.033,.061],wood);
  line(V(-2.15,1.61,-.28),V(-2.28,1.706,-.28),.039,wood,'twig');
  }
  put('ball',V(-2.65,1.696,-.21),[.088,.185,.088],0x93a594);
  for(let i=0;i<13;i++){
    const base=V(-2.65,1.78,-.21),tip=V(-2.7+Math.sin(i*1.22)*.26,2.27+Math.sin(i*5)*.33,-.26+Math.cos(i)*.16);
    line(base,tip,.007,wood);
    for(let j=0;j<3;j++)put('ball',tip.clone().add(V(.027*j,.04*j,0)),[.04,.033,.033],0xffaea2);
  }
  part='maple';
  // Parallel strands along the trunk suggest twisted, fissured bark.
  for(let n=0;n<50;n++){
    const a=n*tau/50;
    let p=V(-6.8+Math.cos(a)*.33,.4,1.4+Math.sin(a)*.33);
    for(let i=1;i<=9;i++){
      const t=i/9,u=a+.5*t+.05*Math.sin(t*11+n*8),w=.35-.19*t;
      const b=V(-6.8+.92*t+w*Math.cos(u),.4+t*2.6,1.4+.1*t+w*Math.sin(u));
      line(p,b,.037*(1-.38*t),n%3?0x301e17:0x513624);p=b;
    }
  }

  part='bank';
  // Low sprigs tucked between the large stones.
  for(const [x,y,z] of [[1.36,1.28,1.23],[2.19,.91,1.54],[6.36,.96,3.6],[-5.76,1.18,2.22],[-4.86,.86,2.19],[3.65,.76,4.32]]){
    for(let i=0;i<16;i++){
      const a=rand()*tau,dir=V(Math.cos(a),0,Math.sin(a)),r=R(.3,.74);
      let last=V(x,y-.26,z);
      for(let k=1;k<=9;k++){
        const u=k/9,pos=V(x,y-.26+Math.sin(u*2.66)*r*.52,z).addScaledVector(dir,u*r);
        line(last,pos,.006,0x747c3d);last=pos;
        for(const s of [-1,1])put('leaf',pos.clone().add(V(-dir.z,.12,dir.x).multiplyScalar(s*r*.1*(1-u*.7))),[r*.16*(1-u*.59),.011,.03],pick(moss),[.2,-a+s*1.12,.11]);
      }
    }
  }
  // Assemble each geometry/material pair as one instanced draw.
  for(const {g,mat,parts,part:group} of batches.values()){
    const m=new T.InstancedMesh(g,mat,parts.length);
    parts.forEach(([matrix,c],i)=>{m.setMatrixAt(i,matrix);m.setColorAt(i,c);});
    m.name=group;m.castShadow=mat!==bright;m.receiveShadow=true;scene.add(m);
  }
  batches.clear();
  if(geometryOnly){
    const pond=new T.Mesh(new T.BoxGeometry(24,.055,15),new T.MeshStandardMaterial({color:0x275957}));
    pond.position.set(1,-.03,3);pond.name='pool';scene.add(pond);
    return scene;
  }
  extend?.(scene);
  const render=optics(scene,camera,width,height,glows,rand);
  function frame(time,index=0,progress=.5,orbit=0,pitch=0,zoom=1){
    const shot=shots[index],u=progress;
    const target=V(...shot.aim).lerp(V(...shot.to),index===1?T.MathUtils.smoothstep(u,.04,.86):u);
    const pos=V(...shot.eye).lerp(V(...shot.end),u);
    pos.sub(target).applyAxisAngle(up,orbit).multiplyScalar(zoom).add(target);
    pos.y=Math.max(.34,pos.y+pitch);
    camera.position.copy(pos);camera.lookAt(target);
    camera.fov=shot.fov;camera.updateProjectionMatrix();
    wind.value=time;
    const night=index===2;
    ambient.intensity=night?.61:1.14;light.intensity=night?.59:2.45;
    light.color.set(night?0x9ccaff:0xffbd7e);
    scene.fog.color.set(night?0x324775:0x758398);
    const rack=index===1?T.MathUtils.smoothstep(u,.08,.47):1;
    const focus=T.MathUtils.lerp(2.08+1.75*u,pos.distanceTo(target),rack);
    return render.draw(time,focus,night,index===1?1-rack:0);
  }
  function take(time,pos,aim,fov,focus,night,rack){
    camera.position.set(...pos);camera.lookAt(...aim);
    camera.fov=fov;camera.updateProjectionMatrix();
    wind.value=time;
    ambient.intensity=night?.66:1.08;light.intensity=night?.61:2.28;
    light.color.set(night?0xaacfff:0xffc78c);
    scene.fog.color.set(night?0x324775:0x758398);
    return render.draw(time,focus,night,rack);
  }
  return {take,frame,canvas:render.canvas,dispose:render.dispose};
}

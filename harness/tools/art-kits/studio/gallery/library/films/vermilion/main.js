import * as T from '../../../../../../../../modes/guided/starters/3d/game/assets/three/three.module.js';
import {lighting} from './lighting.js';
const {sin,cos,sqrt,PI,abs,max,min,pow,exp}=Math, tau=2*PI;
export function movie(w,h,preview=false){
 let seed=37281;
 const U=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296),R=(a,b)=>a+U()*(b-a),pick=a=>a[Math.floor(U()*a.length)];
 let section='gate';
 const scene=new T.Scene(), V=(...p)=>new T.Vector3(...p);
 const plaster=1,stone=2,wood=3,metal=4,tile=5,leaf=6,light=7,path=8,bark=9,floorLeaf=10,grass=11;
 const rgb=new T.Color(),matrices=[],cache=new Map(),obj=new T.Object3D(),up=V(0,1,0);
 function add(g,x,y,z,a,b,c,color,kind,rot=0,tint=1){
  if(!cache.has(g))cache.set(g,[]);
  obj.position.set(x,y,z);obj.scale.set(a,b,c);
  if(rot.isQuaternion)obj.quaternion.copy(rot);else if(Array.isArray(rot))obj.rotation.set(...rot);else obj.rotation.set(0,rot,0);
  obj.updateMatrix();
  rgb.set(color).multiplyScalar(tint);
  cache.get(g).push([obj.matrix.clone(),rgb.r,rgb.g,rgb.b,kind,U(),section]);
 }
 const block=new T.BoxGeometry(),bulb=new T.SphereGeometry(1,22,14),twig=new T.CylinderGeometry(.78,1,1,7),pole=new T.CylinderGeometry(1,1,1,16);
 const box=(x,y,z,a,b,c,C,K=wood,r=0,g=1)=>add(block,x,y,z,a,b,c,C,K,r,g);
 const orb=(x,y,z,a,b,c,C,K,r=0,g=1)=>add(bulb,x,y,z,a,b,c,C,K,r,g);
 function line(p,q,r,C,K=wood,cone=false,g=1){
  const d=q.clone().sub(p),l=d.length(),m=p.clone().lerp(q,.5);
  add(cone?twig:pole,m.x,m.y,m.z,r,l,r,C,K,new T.Quaternion().setFromUnitVectors(up,d.normalize()),g)
 }
 function ring(x,y,z,r,d,C,K=metal,rot=0){
  const key=r/d;
  if(!matrices[key])matrices[key]=new T.TorusGeometry(1,d/r,10,72);
  add(matrices[key],x,y,z,r,r,r,C,K,rot)
 }
 const slate=0x444441,black=0x241817,red=0x862612,gold=0xba843c,grey=0x77746a,ash=0xb4a898;
 // Curved barrel tile with a concave underside. Local Z is the direction of runoff.
 const pan=new T.CylinderGeometry(1,1,1,10,1,false,-PI/2,PI);
 const cap=new T.CylinderGeometry(1,1,1,20);
 function eave(x,y,z,span,run,rise,n,lift=.25){
  const count=Math.round(span/.162),pitch=span/count;
  function at(i,j){
   const u=i/count*2-1,v=j/n;
   return V(x+u*(span*.5-v*.32),y+rise*(v*.58+v*v*.42)+lift*u**6*(1-v*.7),z-v*run);
  }
  for(let i=0;i<=count;i++){
   for(let j=0;j<n;j++){
    const p=at(i,j),q=at(i,j+1),d=q.clone().sub(p),m=p.clone().lerp(q,.5),rot=new T.Quaternion().setFromUnitVectors(up,d.clone().normalize());
    add(pan,m.x,m.y,m.z,.053,d.length()+.032,.053,slate,tile,rot,R(.58,1.21));
    if(i<count){
     const a=at(i+.5,j+.5);
     add(block,a.x,a.y-.008,a.z,pitch*1.06,d.length()+.043,.051,0x535653,tile,rot,R(.53,1.05));
    }
    if(!j){
     add(cap,p.x,p.y,p.z+.016,.057,.037,.057,0x414340,tile,rot);
     ring(p.x,p.y,p.z+.037,.047,.005,0x5a5850,tile);
     orb(p.x,p.y,p.z+.042,.024,.024,.008,0x514f49,tile);
     if(i<count){
      const a=at(i+.5,0);
      box(a.x,a.y-.092,a.z-.25,.071,.086,.61,black,wood,[Math.atan(rise/run*.6),0,0]);
      box(a.x,a.y-.139,a.z-.084,pitch*1.14,.052,.14,0x363433,tile);
     }
    }
   }
  }
  box(x,y+rise+.02,z-run,span-.49,.168,.196,slate,tile);
  for(let i=0;i<count;i++)box(x+(i-count/2+.5)*(span-.45)/count,y+rise+.119,z-run,pitch*.96,.048,.225,0x555654,tile,0,R(.76,1.14));
 }
 // Moon gate with a through-cut arch, recessed brick reveals and header tiles.
 const mx=-.35,my=1.53,mr=1.61;
 const outline=new T.Shape();
 outline.moveTo(-10,-1);outline.lineTo(10,-1);outline.lineTo(10,3.69);outline.lineTo(-10,3.69);outline.closePath();
 const hole=new T.Path();hole.absarc(mx,my,mr,0,tau,true);outline.holes.push(hole);
 const wall=new T.ExtrudeGeometry(outline,{depth:.41,bevelEnabled:false,curveSegments:92});
 add(wall,0,0,-.41,1,1,1,0xe6ddc7,plaster);
 for(let k=0;k<3;k++){
  const r=mr+[.06,.155,.201][k],n=[82,112,104][k];
  for(let i=0;i<n;i++){
   const a=(i+.25*k)*tau/n;
   box(mx+cos(a)*r,my+sin(a)*r,-.191,[.172,.047,.042][k],tau*r/n*.977,[.53,.548,.481][k],k===1?0x77776b:0x525451,stone,[0,0,a],R(.68,1.27));
  }
 }
 for(const s of [-1,1]){
  for(let i=0;i<21;i++){
   for(let j=0;j<5;j++){
    const x=mx+s*(1.67+i*.36+(j%2)*.18);
    box(x,j*.105+.057,.014,.354,.1,.094,slate,stone,0,R(.72,1.48));
   }
   box(mx+s*(1.68+i*.36),.565,.029,.358,.069,.13,grey,stone);
  }
 }
 box(0,3.61,-.17,18,.14,.73,0x484941,stone);
 box(0,3.697,-.18,18,.066,.85,grey,tile);
 eave(0,3.89,.52,17,1.13,.344,6,.08);
 // A recessed courtyard house in three bays. Individually assembled lattice joints.
 function building(cx,z,span){
  const beam=0x53261a;
  box(cx,.21,z-1,span+.5,.405,4,grey,stone);
  box(cx,.438,z-.91,span+.63,.092,4.03,ash,stone);
  for(let k=0;k<3;k++){
   for(let i=0;i<5;i++)box(cx+(i-2)*.76,.08+k*.149,z+1.91-k*.33,.755,.149,.346,ash,stone,0,R(.7,1.05));
  }
  box(cx,2.33,z-.32,span,3.7,.36,black,wood);
  for(let i=-8;i<=8;i++){
   const x=cx+i*.62;
   box(x,2.16,z-.103,.603,3.31,.11,beam);
   box(x,2.376,z-.038,.527,2.102,.046,0xffcd95,light,0,R(.23,.79));
   for(const s of [-1,1]){
    box(x+s*.279,2.16,z,.042,3.27,.075,black);
    box(x+s*.225,.928,z,.022,.63,.052,0x954631);
   }
   for(const y of [.62,1.24,1.292,3.448,3.51,3.729])box(x,y,z,.588,.032,.071,black);
   for(let j=-2;j<=2;j++)box(x+j*.09,2.37,z,.015,2.13,.044,black);
   for(let j=0;j<=14;j++){
    const y=1.36+j*.145;
    box(x,y,z,.544,.014,.042,black);
    if(j%3===0)for(const s of [-1,1])for(const v of [-1,1])
     box(x+s*.089,y+.064*v,z+.012,.012,.205,.021,black,wood,[0,0,s*v*.913]);
   }
   if(i%2===0)orb(x+.239,1.26,z+.064,.021,.021,.022,gold,metal)
  }
  for(let j=-2;j<=2;j++){
   const x=cx+2.48*j;
   line(V(x,.55,z+.638),V(x,3.87,z+.638),.115,beam);
   for(const [y,r,h,C] of [[.565,.21,.145,grey],[.687,.151,.096,ash],[.81,.124,.04,black],[3.36,.126,.034,gold],[3.56,.145,.089,red]]){
    add(pole,x,y,z+.638,r,h,r,C,y<.8?stone:wood);
   }
   for(let i=0;i<4;i++){
    box(x,3.58+i*.113,z+.638,.501+i*.22,.103,.226,i%2?beam:black);
    box(x,3.64+i*.113,z+.638,.218,.099,.58+i*.25,beam)
   }
   for(let s of [-1,1])line(V(x,3.13,z+.638),V(x+s*.66,3.69,z+.638),.064,beam);
  }
  for(const [y,d,c] of [[3.79,.172,beam],[3.91,.061,0xad7752],[4.01,.141,black],[4.145,.113,beam]])box(cx,y,z+.517,span,d,1.57,c);
  eave(cx,4.34,z+1.64,span+.81,3.97,1.68,18,.73);
 }
 section='hall';
 building(-.6,-7.32,11.3);
 // Repeating hand-turned ribs, bamboo hoops and tassel strands.
 function lantern(x,y,z,r){
  const c=0xc6461e;
  orb(x,y,z,r,1.27*r,r,0xff6417,light,0,1.72);
  for(let k=-9;k<=9;k++){
   const v=k/10;
   ring(x,y+v*1.26*r,z,r*sqrt(1-v*v)*1.009,.0031,c,wood,[PI/2,0,0]);
  }
  for(const s of [-1,1]){
   add(pole,x,y+s*1.21*r,z,r*.48,.062,r*.48,black,wood);
   add(pole,x,y+s*1.31*r,z,r*.43,.012,r*.43,gold,metal)
  }
  line(V(x,y+r,z),V(x,4.1,z),.009,black);
  line(V(x,y-r,z),V(x,y-1.72*r,z),.009,red);
  orb(x,y-1.68*r,z,.033,.044,.033,gold,metal);
  for(let i=0;i<32;i++)line(V(x,y-1.7*r,z),V(x+R(-.04,.04),y-2.76*r+U()*.039,z+R(-.036,.036)),.004,red);
 }
 for(let i=-2;i<=1;i++)lantern(-.6+(i+.5)*2.48,3.08,-6.08,.254);
 section='door';
 // Carved antique doors at the entrance, joint pins, raised brass lotus reliefs.
 for(const s of [-1,1]){
  const xc=s*1.86-.04,z=6.83;
  for(let j=0;j<8;j++){
   box(xc+s*(j-3.5)*.246,1.96,z,.244,4.4,.137,0x932a16,wood,0,R(.77,1.16));
  }
  for(const dx of [-.927,.927])box(xc+dx,1.96,z+.078,.072,4.4,.049,red);
  for(let j=0;j<4;j++)for(let k=-3;k<=4;k++){
   if(!j&&!k)continue;
   const x=xc+s*(j*.445-.642),y=1.44+k*.502;
   ring(x,y,z+.073,.05,.005,black);
   orb(x,y,z+.077,.047,.047,.041,gold,metal);
  }
  const x=xc-s*.642,y=1.44;
  orb(x,y,z+.07,.179,.179,.027,0x44220d,metal);
  for(const [r,d,t] of [[.172,.005,.082],[.144,.006,.087],[.117,.003,.092],[.072,.006,.11]])ring(x,y,z+t,r,d,gold);
  for(const [n,r,l,a,t] of [[24,.154,.019,.014,.082],[16,.093,.031,.017,.096],[12,.047,.023,.012,.114],[48,.129,.006,.006,.093]]){
   for(let j=0;j<n;j++){
    const v=tau*j/n;orb(x+sin(v)*r,y+cos(v)*r,z+t,a,l,min(a,.012),gold,metal,[0,0,-v],R(.59,1.18));
   }
  }
  orb(x,y,z+.115,.043,.043,.061,gold,metal);
  ring(x,y-.119,z+.159,.126,.014,gold,metal,[-.18,0,0]);
  orb(x,y,z+.171,.026,.026,.016,gold,metal);
  box(xc+s*2.78,2,z,3.77,4.55,.29,black);
 }
 section='court';
 // Stone pavement. Vary the running bond, bevels and joints.
 box(0,-.113,2,28,.145,24,0x32291f,bark);
 const slab=new T.ExtrudeGeometry(new T.Shape([[-.5,-.5],[.5,-.5],[.5,.5],[-.5,.5]].map(a=>new T.Vector2(...a))),{depth:1,bevelSegments:2,bevelSize:.006,bevelThickness:.05});
 for(let j=0;j<32;j++){
  let x=-1.74;
  const z=10-j*.516;
  for(const width of (j%2?[.665,1.34,.832]:[1.054,.94,.843])){
   add(slab,x+width/2,.004+R(0,.009),z,width-.013,.503,.091,pick([0x85847e,0x737373,0x88847a,0x7b7973]),path,[PI/2,R(-.003,.003),0],R(.81,1.1));x+=width;
  }
  for(const s of [-1,1]){
   box(-.32+s*1.52,.016,z,.166,.131,.509,slate,stone,0,R(.75,1.24));
   for(let i=0;i<6;i++)box(-.32+s*(1.91+(i%2)*.035),.001,z+i*.084-.21,.55,.081,.079,slate,stone,0,R(.77,1.5));
  }
 }
 // Split fieldstone, ground cover and fern clumps.
 const rocks=Array.from({length:7},(_,j)=>{
  const g=new T.IcosahedronGeometry(1,4),p=g.attributes.position;
  for(let i=0;i<p.count;i++){
   const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
   const r=1+.15*sin(x*3.6+y*5+j)*cos(z*6)+.076*cos(x*11+z*7+j*2)*sin(y*12)+.034*sin(z*34+x*11);
   p.setXYZ(i,x*r+.23*y,min(.96,y*r)+.08*cos(x*9+z*7),z*r);
  }
  g.computeVertexNormals();return g;
 });
 const blade=new T.PlaneGeometry(1,1,1,3);
 for(let i=0;i<8;i++){
  const b=blade.attributes.position,k=b.getY(i)+.5;
  b.setXYZ(i,b.getX(i)*(1-k*k),k,.56*k*k);
 }
 for(const s of [-1,1]){
  for(let i=0;i<194;i++){
   const x=-.32+s*R(2.09,5.68),z=R(-5.41,6.48),a=R(.1,.57);
   add(pick(rocks),x,-.03,z,a,a*R(.36,1.19),a*.77,pick([0x68685a,0x535144,0x414338,0x3f4631]),bark,R(0,6));
  }
  for(let i=0;i<222;i++){
   const x=-.32+s*R(1.47,3.64),z=R(-5.54,6.23),a=R(.08,.58);
   for(let j=0;j<42;j++){
    add(blade,x+R(-.067,.067),0,z+R(-.067,.067),R(.007,.021),a*R(.42,1.52),a*R(.23,1.26),pick([0x768239,0x475c1c,0x444f19,0x7d883b,0x374123]),grass,[R(-.16,.18),R(0,tau),R(-.93,.93)],R(.6,1.13))
   }
  }
 }
 for(const [x,z,k] of [[-3.27,.95,1.01],[-2.64,1.16,.83],[2.24,1.91,.84],[2.61,-3.17,1.36],[-3.1,-2.5,1.1]]){
  for(let i=0;i<18;i++){
   const v=k*(1-i/24);
   add(pick(rocks),x+R(-1.15,1.15)*k,.11,z+R(-.54,.54),.51*v,v*R(.51,1.22),.52*v,0x53524a,bark,R(0,tau))
  }
 }
 // Lobed maple silhouette, toothed margins and curled tips.
 const shape=new T.Shape();shape.moveTo(0,0);
 for(let j=-3;j<=3;j++){
  const a=j*.583,L=1-.043*j*j;
  for(let k=0;k<=16;k++){
   const u=k/16,v=a+(u-.5)*.58,r=L*(.27+.73*(1-abs(2*u-1))**1.47)*(k%2?.93:1);
   shape.lineTo(sin(v)*r,cos(v)*r);
  }
 }
 shape.lineTo(0,0);
 const maple=new T.ShapeGeometry(shape);
 const crown=new T.Shape();
 crown.moveTo(0,0);
 for(let i=-2;i<=2;i++){
  const a=i*.646,l=1-.088*i*i;
  for(const [o,k] of [[-.32,.3],[-.19,.56],[0,1],[.19,.56]])crown.lineTo(sin(a+o)*k*l,cos(a+o)*k*l);
 }
 crown.lineTo(0,0);
 const stars=new T.ShapeGeometry(crown);
 const simple=new T.BufferGeometry();
 simple.setAttribute('position',new T.Float32BufferAttribute([0,0,0,-.39,.42,.12,0,1,-.19,.39,.42,.12,0,.44,0],3));
 simple.setIndex([0,4,1,1,4,2,2,4,3,3,4,0]);simple.computeVertexNormals();
 const tones=[0xf7760d,0xc93606,0xb81f05,0xe34407,0xda3808,0xf56304,0xff8d0f,0x952000];
 const olive=[0x929333,0x758336,0x506029,0x414525,0x343e1d];
 for(let i=0;i<1270;i++){
  const s=U()>.5?1:-1,x=s*(1.87*pow(U(),.45))-.32,z=R(-5.19,8.1),r=R(.026,.085);
  add(maple,x,abs(x+.32)>1.41?.087:.019,z,r,r,r,pick(tones),floorLeaf,[PI/2+R(-.04,.04),0,R(-PI,PI)],R(.47,1.15));
 }
 function tree(x,z,size,lean,colors,detail){
  const origin=V(x,0,z);
  function branch(p,dir,r,len,level){
   let d=dir.clone();
   for(let j=0;j<4;j++){
    d.add(V(R(-.26,.26),R(-.09,.14),R(-.21,.21))).normalize();
    const q=p.clone().addScaledVector(d,len*.25);
    line(p,q,r*(1-j*.071),0x483220,bark,true,R(.73,1.02));
    if(level>2)orb(q.x,q.y,q.z,r*(.99-j*.069),r*(.99-j*.069),r*(.99-j*.069),0x3a2a20,bark);
    p=q;
   }
   if(level===0){
    const shade=R(.73,1.36),col=pick(colors);
    for(let j=0;j<68;j++){
     const a=R(0,tau),b=U()**.5*.41*size,l=R(.043,.103)*min(1.4,size);
     const X=p.x+cos(a)*b,Y=p.y+R(-.116,.14)-b*.32,Z=p.z+sin(a)*b;
     add(detail?(j%7===0?maple:stars):simple,X,Y+((Z< -5.63&&Y>2.52&&Y<3.6)?.63:0),Z,l,l,l,U()<.68?col:pick(colors),leaf,[R(.54,2.46),R(-1.2,1.2),a],shade*R(.59,1.28));
    }
    return;
   }
   const angle=R(0,tau),num=level===5?4:3;
   for(let j=0;j<num;j++){
    const a=angle+j*tau/num+R(-.45,.45);
    const v=V(cos(a),R(-.33,.76),sin(a)).addScaledVector(d,level>3?1.16:.69);
    if(level<4)v.y*=.66;
    branch(p.clone(),v.normalize(),r*R(.48,.66),len*R(.61,.8),level-1);
   }
  }
  branch(origin,V(lean,1,0).normalize(),size*.208,1.96*size,5);
 }
 tree(3.18,2.22,1.12,-.4,tones,true);
 tree(-3.8,4.79,1.03,.31,olive,false);
 tree(-3.3,-2.42,1.06,.5,tones,true);
 tree(3.11,-4.53,1.4,-.09,olive,false);
 for(let j=0;j<12;j++){
  const x=R(-8,8),z=R(-17,-14),a=R(2.5,4.6);
  add(pick(rocks),x,4,z,a,a,a,0x46522c,bark);
 }
 // Irregular understorey along the stone borders, separate fronds and serrated maple litter.
 for(const s of [-1,1]){
  for(let j=0;j<70;j++){
   const x=-.32+s*R(1.55,2.83),z=R(-5.3,6.45),y=R(-.1,.38),size=R(.17,.59);
   for(let i=0;i<172;i++){
    const a=R(-PI,PI),r=U()**.32*size,b=R(.1,1.45),k=R(.036,.105);
    add(simple,x+r*cos(a)*cos(b),y+r*sin(b),z+r*sin(a)*cos(b),k*.59,k,k,pick(olive),leaf,[R(.9,1.92),R(-.4,.42),a],R(.52,1.29))
   }
  }
  for(let j=0;j<47;j++){
   const x=-.32+s*R(1.51,2.5),z=R(-5.23,6.41);
   for(let i=0;i<7;i++){
    const a=R(-PI,PI),r=R(.18,.65),d=V(cos(a),0,sin(a));
    for(let k=0;k<12;k++){
     const t=(k+.5)/12;
     const p=V(x,.06+sin(t*2.31)*r*.77,z).addScaledVector(d,r*t);
     for(const side of [-1,1]){
      const size=(1-.7*t)*r*.185;
      add(simple,p.x,p.y,p.z,size*.44,size,size,pick(olive),grass,[1.36,0,-a+side*.81],R(.61,1.36));
     }
    }
   }
  }
 }
 for(let j=0;j<36;j++){
  const r=R(.048,.107);
  add(maple,R(-2.11,1.34),R(0,5),R(-5.4,5.6),r,r,r,pick(tones),12,[0,R(0,6),0]);
 }
 // A few extended off-camera branches form broken shadows on the plaster.
 for(let j=0;j<78;j++){
  const x=R(-7,-3.32),z=R(2.07,6.46),y=R(4.1,6.75);
  for(let k=0;k<180;k++){
   const l=R(.092,.211);
   add(simple,x+R(-.52,.53),y+R(-.36,.38),z+R(-.61,.63),l,l,l,pick(olive),leaf,[R(.51,2.29),R(0,2),R(0,6)])
  }
 }
 for(const s of [-1,1]){
  box(s*6.07,1.64,-3.91,.48,3.91,7.41,0xdac9ab,plaster);
  box(s*6.07,3.61,-3.91,.78,.16,7.48,0x504e47,tile);
 }
 for(let j=0;j<250;j++){
  const x=R(-9,-5.3),z=R(-8,-3.68),y=R(3.34,7.72);
  for(let k=0;k<37;k++)add(stars,x+R(-.45,.45),y+R(-.52,.52),z+R(-.52,.52),.11,.125,.13,pick(olive),leaf,[R(0,PI),0,R(0,6)]);
 }
 if(preview==='model'){
  const rgb=new T.Color();
  for(const name of ['gate','hall','door']){
   for(const [g,parts] of cache){
    const arr=parts.filter(a=>a[6]===name&&(name!=="door"||Math.abs(a[0].elements[12])<3));
    if(!arr.length)continue;
    const m=new T.InstancedMesh(g,new T.MeshBasicMaterial(),arr.length);m.name=name;
    arr.forEach(([mat,r,g,b],i)=>{m.setMatrixAt(i,mat);m.setColorAt(i,rgb.setRGB(r,g,b))});
    scene.add(m);
   }
  }
  scene.updateMatrixWorld(true);return scene;
 }
 const material=new T.ShaderMaterial();
 for(const [g,arr] of cache){
  const mesh=new T.InstancedMesh(g,material,arr.length);
  const attr=new Float32Array(arr.length*4);
  arr.forEach(([m,r,b,c,k,u],i)=>{
   mesh.setMatrixAt(i,m);attr.set([r,b,c,k+u*.8],i*4);
  });
  g.setAttribute('pigment',new T.InstancedBufferAttribute(attr,4));
  mesh.frustumCulled=false;scene.add(mesh);
 }
 cache.clear();
 return lighting(scene,w,h,preview);
}

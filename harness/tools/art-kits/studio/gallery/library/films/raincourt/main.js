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
 const slate=0x444441,black=0x241817,red=0x862612,gold=0x886839,grey=0x77746a,ash=0xb4a898;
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
 add(wall,0,0,-.41,1,1,1,0xcac6b8,plaster);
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
  // Leave a central bay open. Through it, an inner court lit through bamboo blinds.
 box(cx,2.1,z-3.89,span,4.3,.14,0x382621);
 box(cx,.37,z-1.35,span,.24,5.7,0x462b1b);
 for(const dx of [-1.63,1.63]){
  box(cx+dx,2.27,z-1.67,.18,3.59,4.28,0x371d12);
  box(cx+dx,2.58,z-.23,.21,2.16,.59,0x673322);
 }
 for(let j=0;j<4;j++){
  const x=cx+(j-1.5)*.71;
  box(x,2.35,z-3.72,.685,2.88,.034,0xffd297,light,0,.87);
  for(let k=-3;k<=3;k++)box(x+k*.087,2.35,z-3.66,.013,2.88,.024,0x502d1d);
  for(let k=0;k<18;k++)box(x,.93+k*.163,z-3.67,.7,.012,.027,0x4b2611);
 }
 for(let j=0;j<29;j++)box(cx,3.66-j*.023,z-.041,3.11,.02,.027,0x7f5e37,wood,0,.47+.24*sin(j*21));
 for(const dx of [-1.33,-.72,.71,1.29])box(cx+dx,3.331,z-.02,.015,.655,.017,0x20140e);
 box(cx,3.004,z-.019,3.11,.043,.06,0x412617);
 box(cx,1.246,z-1.726,2.58,.079,.91,0x2f1711);
 box(cx,1.161,z-1.726,2.421,.089,.81,0x58301c);
 for(const dx of [-1.09,1.09])for(const dz of [-.34,.34]){
  box(cx+dx,.822,z-1.726+dz,.082,.672,.082,0x3b2119);
  box(cx+dx,.616,z-1.726,.069,.083,.77,0x3c2517);
 }
 for(let k=0;k<3;k++){
  const x=cx+k*.24-.25;
  orb(x,1.327,z-1.51,.082,.057,.082,0xa7ac91,stone);
  ring(x,1.36,z-1.51,.069,.007,0xf6dab1,stone,[PI/2,0,0])
 }
 for(const dx of [-.43,.82])line(V(cx+dx,.68,z-1.726),V(cx+dx,1.14,z-1.726),.03,0x402014);
 orb(cx-.74,1.492,z-1.694,.149,.211,.149,0x213a32,stone);
 add(pole,cx-.74,1.702,z-1.694,.064,.163,.064,0x29372b,stone);
 for(let j=0;j<18;j++){
  let p=V(cx-.74,1.749,z-1.694);
  for(let k=0;k<5;k++){
   const a=j*2.4,q=V(p.x+.095*sin(a+k*.24),p.y+.095+.05*cos(a),p.z+.069*cos(a+k*.3));
   line(p,q,.005,0x24140d,bark,true);p=q;
   orb(q.x+.028,q.y,q.z,.051,.017,.023,0x844620,leaf,[.43,a,.7]);
  }
 }

  for(let i=-8;i<=8;i++){
   const x=cx+i*.62;
   if(Math.abs(i)<=2){U();U();U();continue;}
   box(x,2.16,z-.103,.603,3.31,.11,beam);
   box(x,2.376,z-.038,.527,2.102,.046,0xfca253,light,0,R(.18,.56));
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
   if(j===0)continue;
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
 for(const i of [-1,0])lantern(-.6+(i+.5)*3.71,2.81,-6.08,.201);
 section='door';
 // Carved antique doors at the entrance, joint pins, raised brass lotus reliefs.
 for(const s of [-1,1]){
  const xc=s*1.86-.04,z=6.83;
  for(let j=0;j<8;j++){
   box(xc+s*(j-3.5)*.246,1.96,z,.244,4.4,.137,0x7e2111,wood,0,R(.77,1.16));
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
 seed=7693;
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
   add(pick(rocks),x,-.03,z,a,a*R(.26,.81),a*.77,pick([0x68685a,0x535144,0x414338,0x3f4631]),bark,R(0,6));
  }
  for(let i=0;i<222;i++){
   const x=-.32+s*R(1.47,3.64),z=R(-5.54,6.23),a=R(.11,.65);
   for(let j=0;j<42;j++){
    add(blade,x+R(-.067,.067),0,z+R(-.067,.067),R(.007,.021),a*R(.42,1.52),a*R(.23,1.26),pick([0x768239,0x475c1c,0x444f19,0x7d883b,0x374123]),grass,[R(-.16,.18),R(0,tau),R(-.93,.93)],R(.6,1.13))
   }
  }
 }
 for(const [x,z,k] of [[-3.27,.95,1.01],[-2.64,1.16,.83],[2.24,1.91,.84],[2.74,-3.17,1.05],[-3.3,-2.5,.94]]){
  for(let i=0;i<18;i++){
   const v=k*(1-i/24);
   add(pick(rocks),x+R(-1.15,1.15)*k,.11,z+R(-.54,.54),.51*v,v*R(.39,.91),.52*v,0x53524a,bark,R(0,tau))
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
 const pts=[],idx=[];
 for(let j=0;j<=5;j++){
  let t=j/5,w=.334*pow(sin(PI*t),.72);
  pts.push(-w,t,.105*sin(t*4.),0,t,.03*sin(t*5.)-.047,w,t,.12*sin(t*4.2));
  const k=j*3;
  if(k)idx.push(k-3,k-2,k,k-2,k+1,k,k-2,k-1,k+1,k+1,k-1,k+2)
 }
 simple.setAttribute('position',new T.Float32BufferAttribute(pts,3));simple.setIndex(idx);simple.computeVertexNormals();
 const tones=[0xe57619,0xa0360a,0xa83009,0x904318,0xce5711,0xf08313,0xce6607,0x792e0c];
 const olive=[0x929333,0x758336,0x506029,0x414525,0x343e1d];
 for(let i=0;i<1170;i++){
  const s=U()>.5?1:-1,x=s*(1.87*pow(U(),.45))-.32,z=R(-5.19,8.1),r=R(.021,.059);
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
    if(level>2){
     const radius=r*(.94-j*.07);
     orb(q.x,q.y,q.z,radius,radius,radius,0x3a2a20,bark);
     for(let h=0;h<17;h++){
      const m=h*tau/17+.13*j;
      const normal=V(cos(m),0,sin(m)).cross(d).normalize();
      line(p.clone().addScaledVector(normal,radius),q.clone().addScaledVector(normal,radius*.92),r*.075,0x2e2119,bark,true);
     }
    }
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
 tree(3.86,2.48,1.14,-.35,tones,true);
 tree(-3.8,4.79,1.03,.31,olive,false);
 tree(-3.47,-2.3,1.26,.33,tones,true);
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
 for(let j=0;j<12;j++){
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
 // Bronze spacer plates, tiny rivets, cinched escutcheon rings and rain beads.
 for(const s of [-1,1]){
  const x=s*1.218-.04,z=6.83,y=1.44;
  const copper=0x7b5125;
  section='door';
  for(let k=0;k<72;k++){
   const a=tau*k/72;
   orb(x+sin(a)*.164,y+cos(a)*.164,z+.086,.004,.004,.005,copper,metal,[0,0,-a],R(.65,1.06));
  }
  for(let k=0;k<13;k++){
   const a=R(1.9,4.34),rr=.126+R(-.009,.008),v=R(.001,.0034);
   orb(x+sin(a)*rr,y-.125+cos(a)*rr,z+.17-.022*cos(a),v,v*1.46,v,0x5b3620,13)
  }
  for(let k=0;k<256;k++){
   const X=x+R(-.52,.53),Y=y+R(-.59,.56),r=R(.00085,.0036);
   if(X*s<.978)continue;
   orb(X,Y,z+.068,r,R(.94,1.91)*r,r*.8,0x6b180d,13)
  }
 }
 // Timber brackets and bowed silk lanterns under the moon-gate eaves.
 section='gate';
 for(const [x,y,z,r] of [[-2.64,2.81,.465,.255],[1.89,2.84,.455,.234]]){
  box(x,3.46,.29,.064,.079,.675,black);
  line(V(x,3.06,.023),V(x,3.46,.51),.031,black);
  for(const a of [-.03,.072])box(x,3.472,.54+a,.076,.112,.022,gold,metal);
  const bowl=new T.LatheGeometry(Array.from({length:49},(_,k)=>{
   const t=k/48;
   return new T.Vector2(r*(.429+.59*pow(sin(PI*t),.58)),(t-.5)*2.22*r)
  }),72);
  add(bowl,x,y,z,1,1,1,0xd54917,light);
  for(let j=0;j<25;j++){
   const t=j/24;
   ring(x,y+(t-.5)*r*2.22,z,r*(.429+.59*pow(sin(PI*t),.58)),.0028,0x962d0d,wood,[PI/2,0,0])
  }
  for(const v of [-1,1]){
   add(pole,x,y+v*r*1.13,z,.122,.055,.122,black,wood);
   add(pole,x,y+v*r*1.17,z,.124,.009,.124,gold,metal);
  }
  line(V(x,3.45,z),V(x,y+r,z),.009,black);
  line(V(x,y-r,z),V(x,y-1.58*r,z),.012,red);
  orb(x,y-1.59*r,z,.038,.042,.038,gold,metal);
  for(let k=0;k<47;k++){
   const a=k*2.4;line(V(x+.012*sin(a),y-1.63*r,z+.012*cos(a)),V(x+.036*sin(a)+.025,y-2.82*r+R(-.014,.014),z+.035*cos(a)),.003,0xb6260a,wood,false,R(.58,1.3))
  }
 }
 // Climbing vine and moss tufts along the plaster, weather drips on the roof caps.
 function vine(p,dir,len,w,level){
  for(let j=0;j<len;j++){
   const q=p.clone().add(dir.clone().multiplyScalar(.076));
   dir.x+=R(-.35,.36);dir.y+=R(-.18,.24);dir.normalize();
   if(q.y<.33||q.y>3.91||q.distanceTo(V(mx,my,0))<1.86)break;
   line(p,q,w,0x51351b,bark);
   for(const sign of [-1,1]){
    const r=R(.027,.092);
    add(simple,q.x,q.y,q.z+.021,r*.81,r,r,pick([0x465921,0x314624,0x764912,0x69561b,0x44421b]),leaf,[R(-.7,.32),R(-.71,.71),R(1.2,2.91)*sign]);
   }
   if(level&&U()<.12)vine(q,V(R(-.91,.91),R(-1,-.22),0).normalize(),Math.floor(R(5,18)),w*.63,level-1);
   p=q;
  }
 }
 for(const x of [-4.82,-4.54,-3.88,-3.39,-2.89,1.82,2.52,3.65,3.78,4.01,4.22])vine(V(x,3.64,.086),V(R(-.31,.32),-1,0),Math.floor(R(5,17)),.008,2);
 // Fine herb and moss cover breaks up the sharp exposed edges of the stones.
 section='court';
 for(let i=0;i<520;i++){
  const side=R(-1,1)>0?1:-1,z=R(-5.21,6.71),x=-.32+side*R(1.39,1.86);
  for(let k=0;k<13;k++){
   const r=R(.018,.068),y=.081+R(-.021,.013);
   add(simple,x+R(-.12,.12),y,z+R(-.17,.17),r*.6,r,r,pick(olive),grass,[R(-.91,1.29),R(0,PI),R(-.95,.96)]);
  }
 }
 // Brush rack, scrolls, thread-bound books, warm paper reading light.
 section='hall';
 for(let k=0;k<4;k++){
  const x=.15+.013*sin(k*6.72),y=1.305+k*.051,z=-8.91,rot=.12*sin(k*4.31);
  box(x,y,z,.44,.047,.279,0x978669,stone,rot);
  box(x,y+.022,z,.452,.006,.291,0x182432,wood,rot)
 }
 for(let j=0;j<3;j++){
  const x=j*.13-.68,y=1.333;
  line(V(x-.012,y,-9.36),V(x+.021,y,-8.72),.044,0x806340);
  line(V(x+.021,y,-8.72),V(x+.024,y,-8.68),.014,0x1d1710)
 }
 for(const a of [.48,.89])line(V(a,1.23,-9.18),V(a,1.97,-9.18),.016,0x29190e);
 box(.676,1.915,-9.18,.59,.032,.035,black);
 for(let i=0;i<5;i++){
  const x=.521+i*.08;
  line(V(x,1.915,-9.18),V(x,1.61-i*.024,-9.18),.013,0x895723);
  orb(x,1.605-i*.024,-9.18,.018,.038,.018,0x1e1916,bark)
 }
 section='court';
 // A suspended branch. Petioles meet the veins at the base of each lamina.
 for(const [origin,end,thick] of [[V(3.83,4.47,2.74),V(-.77,3.23,1.76),.057],[V(-3.46,4.07,-1.7),V(.49,3.26,-1.74),.062]]){
  let p=origin;
  for(let j=1;j<=16;j++){
   const v=j/16,q=origin.clone().lerp(end,v);
   q.y+=.075*sin(v*14);
   line(p,q,thick*(1-v*.89),0x281f15,bark,true);
   for(const s of [-1,1]){
    const a=q.clone().add(V(R(-.24,.27),R(-.27,-.065),s*R(.24,.53)));
    line(q,a,.009,0x38231c,bark,true);
    for(let k=0;k<12;k++){
     const b=q.clone().lerp(a,k/12),e=b.clone().add(V(R(-.156,.14),R(-.17,.084),R(-.12,.1)));
     line(b,e,.0024,0x47231b,bark);
     for(let m=0;m<3;m++){
      const u=R(-2.4,2.4),r=R(.052,.111);
      const tip=e.clone().add(V(sin(u)*.071,-.041,cos(u)*.07));
      line(e,tip,.0011,0x7c3319,bark);
      add(maple,tip.x,tip.y,tip.z,r,r,r,pick(tones),leaf,[R(1.4,2.77),R(-1.2,1.2),u],R(.8,1.68))
     }
    }
   }
   p=q;
  }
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

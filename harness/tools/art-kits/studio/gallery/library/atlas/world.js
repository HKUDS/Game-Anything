import * as T from '../../../../../../../modes/guided/starters/3d/game/assets/three/three.module.js';
import {sets} from './list.js';
import {lens} from './lens.js';
import {design} from './places.js';
export function world(id,width,height,staticOnly=false){
  const cfg=sets.find(s=>s.id===id),scene=new T.Scene(),camera=new T.PerspectiveCamera(36,width/height,.08,190);
  let seed=cfg.seed,group='subject';
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const R=(a,b)=>a+(b-a)*rand(),pick=a=>a[Math.floor(rand()*a.length)],pi=Math.PI,tau=pi*2;
  const V=(...a)=>new T.Vector3(...a),C=(c,k=1)=>new T.Color(c).multiplyScalar(k);
  const ink=cfg.style==='水墨',anime=cfg.style==='日漫',night=['neon','aurora','twilight'].includes(cfg.sky);
  const skyColors={
    peach:[0x466ba1,0xffb48b],dawn:[0x494676,0xff9c55],azure:[0x175aa2,0xfff4db],aurora:[0x050d28,0x306477],
    twilight:[0x152253,0xe08a72],mist:[0x728990,0xffebc1],snow:[0x647691,0xf3daca],ink:[0xc6ccbf,0xfff7e6],
    gold:[0x518baf,0xffd695],neon:[0x050c2a,0x753e62],anime:[0x0073d1,0x93e6ff],pink:[0x6eafe9,0xffd6ce],rose:[0x673992,0xff9858]
  }[cfg.sky];
  const fog=ink?0xe7e4d9:night?0x374064:cfg.sky==='mist'?0xc6cfc2:cfg.sky==='dawn'?0xde9991:0xb5c4d7;
  scene.fog=new T.FogExp2(fog,ink?.017:cfg.sky==='mist'?.033:night?.022:.015);
  const sun=new T.DirectionalLight(night?0x99b6ff:['peach','gold','rose','dawn'].includes(cfg.sky)?0xffbb7a:0xffedc8,night?.68:ink?1.14:2.65);
  sun.position.set(-10,9,4);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);sun.shadow.normalBias=.016;sun.shadow.bias=-.00021;
  Object.assign(sun.shadow.camera,{left:-16,right:16,top:16,bottom:-16,near:.1,far:48});
  scene.add(sun,new T.HemisphereLight(night?0x90baff:0xc2e2ff,night?0xb77889:0xb5a2a0,night?.63:anime?1.84:1.34));
  const lit=new T.MeshLambertMaterial({side:T.DoubleSide}),bright=new T.MeshBasicMaterial({side:T.DoubleSide});
  const glass=new T.MeshPhongMaterial({transparent:true,opacity:.26,shininess:96,depthWrite:false,side:T.DoubleSide});
  const stone=new T.MeshLambertMaterial({side:T.DoubleSide});
  stone.onBeforeCompile=s=>{
    s.vertexShader='varying vec3 place;\n'+s.vertexShader.replace('#include <project_vertex>','place=(instanceMatrix*vec4(transformed,1.)).xyz;\n#include <project_vertex>');
    s.fragmentShader=`varying vec3 place;
      float hash3(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+33.33);return fract((p.x+p.y)*p.z);}
      float coarse(vec3 p){
        vec3 i=floor(p),u=fract(p);u=u*u*(3.-2.*u);
        vec3 a=vec3(1,0,0),b=a.yxz,c=a.yzx;
        return mix(mix(mix(hash3(i),hash3(i+a),u.x),mix(hash3(i+b),hash3(i+a+b),u.x),u.y),
          mix(mix(hash3(i+c),hash3(i+c+a),u.x),mix(hash3(i+b+c),hash3(i+a+b+c),u.x),u.y),u.z);}
      `+s.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\ndiffuseColor.rgb*=.39+.48*coarse(place*4.)+.42*coarse(place*31.)+.32*coarse(place*137.);');
  };
  const geometries={},batches=new Map(),obj=new T.Object3D(),up=V(0,1,0);
  const effects=[],lights=[],groups={};
  function geometry(key){
    if(!geometries[key]){
      const g=key==='box'?new T.BoxGeometry():key==='rod'?new T.CylinderGeometry(1,1,1,10):key==='tube'?new T.CylinderGeometry(1,1,1,36):
      key==='stem'?new T.CylinderGeometry(.61,1,1,6):key==='cone'?new T.ConeGeometry(1,1,14):
      key==='leaf'?new T.OctahedronGeometry():key==='ball'?new T.SphereGeometry(1,14,9):new T.IcosahedronGeometry(1,2);
      if(key==='rock'){
        const p=g.attributes.position;
        for(let i=0;i<p.count;i++){
          const x=p.getX(i),y=p.getY(i),z=p.getZ(i),n=1+.124*Math.sin(x*7+y*5+z*3)+.09*Math.sin(x*13-z*12);
          p.setXYZ(i,x*n+.18*y,Math.min(.82,y*n),z*n);
        }
        g.computeVertexNormals();
      }
      geometries[key]=g;
    }
    return geometries[key];
  }
  function put(key,x,y,z,w,h,d,c,rot=[0,0,0],mat=lit){
    const name=group+'/'+key+mat.id;
    if(!batches.has(name))batches.set(name,{group,g:geometry(key),mat,parts:[]});
    obj.position.set(x,y,z);obj.scale.set(w,h,d);
    if(rot.isQuaternion)obj.quaternion.copy(rot);else obj.rotation.set(...rot);
    obj.updateMatrix();batches.get(name).parts.push([obj.matrix.clone(),C(c)]);
  }
  const box=(...p)=>put('box',...p),ball=(...p)=>put('ball',...p);
  function rod(x,y,z,r,h,c,mat=lit){put(r>.24?'tube':'rod',x,y,z,r,h,r,c,undefined,mat);}
  function line(a,b,r,c,key='rod',mat=lit){
    const p=V(...a),d=V(...b).sub(p),mid=p.addScaledVector(d,.5),len=d.length();
    put(key,mid.x,mid.y,mid.z,r,len,r,c,new T.Quaternion().setFromUnitVectors(up,d.normalize()),mat);
  }
  function surface(points,indices,c,colors){
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(points,3));g.setIndex(indices);
    if(colors)g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    g.computeVertexNormals();
    const m=new T.Mesh(g,new T.MeshLambertMaterial({color:c,side:T.DoubleSide,vertexColors:!!colors}));
    m.name=group;m.receiveShadow=m.castShadow=group!=='far';scene.add(m);(groups[group]??=[]).push(m);return m;
  }
  function part(name){group=name;}
  function move(name,fn){effects.push(t=>fn(groups[name],t));}
  function lamp(x,y,z,c=0xff8f35,r=.12,power=0){
    ball(x,y,z,r,r*1.1,r,C(c,3.6),undefined,bright);lights.push([x,y,z,c,10*r]);
    if(power){const l=new T.PointLight(c,power,5);l.position.set(x,y,z+.23);scene.add(l);}
  }
  const api={cfg,scene,ink,anime,night,put,box,ball,rod,line,surface,part,move,lamp,C,R,rand,pick,pi,tau,stone,bright,glass};
  const water=design(api);
  for(const {group:tag,g,mat,parts} of batches.values()){
    const m=new T.InstancedMesh(g,mat,parts.length);
    parts.forEach(([matrix,c],i)=>{m.setMatrixAt(i,matrix);m.setColorAt(i,c);});
    m.castShadow=tag!=='far'&&mat!==bright&&mat!==glass;m.receiveShadow=tag!=='far';m.name=tag;
    scene.add(m);(groups[tag]??=[]).push(m);
  }
  batches.clear();
  if(staticOnly){
    effects.forEach(fn=>fn(4));
    if(water){const m=new T.Mesh(new T.BoxGeometry(30,.035,20),new T.MeshStandardMaterial({color:water}));m.name='water';scene.add(m);}
    scene.updateMatrixWorld();return scene;
  }
  const render=lens(scene,camera,width,height,{cfg,ink,anime,night,water,skyColors,lights,rand});
  function frame(t,index=0,u=.5,orbit=0,elev=0,zoom=1){
    const target=V(...cfg.aim),start=V(...cfg.eye),near=V(...cfg.near);
    let pos;
    if(index===0){
      pos=start.clone().multiplyScalar(1.12-.2*u);pos.x+=2.4-4.8*u;pos.y+=1.17*(1-u);
    }else if(index===1){
      target.copy(V(...cfg.detail));pos=near.clone();pos.x+=3.1*(u-.5);pos.y+=.66*u;if(id==='glass')pos.x=.22-u*.44;if(id==='roof')pos.x=-1.2+1.7*u;
    }else{
      pos=start.clone().sub(target);pos.x=0;
      pos.applyAxisAngle(up,(['canal','rain','shrine','bamboo'].includes(id)?-.062+.124*u:-.54+.47*u)).multiplyScalar(.91).add(target);
      pos.y=cfg.eye[1]+(cfg.style==='水墨'?3:6.3)*u+1.3;
      if(id==='canal'){pos.z=12-u*4;pos.y=6.8+u*3.7;target.y=1.3;}
      if(id==='shrine'){pos.z=14-3*u;pos.y=1.1+2*u;}
      if(id==='bamboo')pos.y=1.8+2.6*u;
      if(id==='roof'){pos.set(-.3+2.15*u,3+2*u,10);target.set(.34,3.65,-1);}
      if(id==='glass')pos.x=-3.6+3*u;
    }
    pos.sub(target).applyAxisAngle(up,orbit).multiplyScalar(zoom).add(target);
    pos.y=Math.max(.29,pos.y+elev);
    camera.position.copy(pos);camera.lookAt(target);camera.updateMatrixWorld();
    effects.forEach(fn=>fn(t));
    return render.draw(t,pos.distanceTo(target));
  }
  return {frame,canvas:render.canvas,dispose:render.dispose};
}

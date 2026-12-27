import {Cast} from './life/cast.js';

// Floor coordinates in X/Z, times in seconds. Cast uses milliseconds internally.
export function createTroupe({THREE, members, route, reduced=false}) {
function voxelPerson({ shirt, pants, skin = 0xf2c9a0, hair = 0x3a2a22, hat = null, vest = null, scale = 1 }) {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const lam = (c) => new THREE.MeshLambertMaterial({ color: c });
  const box = (parent, w, h, d, c, x, y, z) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), lam(c));
    m.position.set(x, y, z); m.castShadow = true; parent.add(m); return m;
  };
  const legL = new THREE.Group(); legL.position.set(-0.17, 0.72, 0); body.add(legL);
  const legR = new THREE.Group(); legR.position.set(0.17, 0.72, 0); body.add(legR);
  box(legL, 0.28, 0.72, 0.3, pants, 0, -0.36, 0); box(legR, 0.28, 0.72, 0.3, pants, 0, -0.36, 0);
  box(legL, 0.3, 0.14, 0.38, 0x4a3a32, 0, -0.68, 0.04); box(legR, 0.3, 0.14, 0.38, 0x4a3a32, 0, -0.68, 0.04);
  const torso = box(body, 0.7, 0.72, 0.42, shirt, 0, 1.08, 0);
  if (vest) box(body, 0.74, 0.5, 0.46, vest, 0, 1.12, 0);
  void torso;
  const armL = new THREE.Group(); armL.position.set(-0.47, 1.38, 0); body.add(armL);
  const armR = new THREE.Group(); armR.position.set(0.47, 1.38, 0); body.add(armR);
  box(armL, 0.22, 0.64, 0.26, vest || shirt, 0, -0.3, 0); box(armR, 0.22, 0.64, 0.26, vest || shirt, 0, -0.3, 0);
  box(armL, 0.2, 0.16, 0.22, skin, 0, -0.66, 0); box(armR, 0.2, 0.16, 0.22, skin, 0, -0.66, 0);
  const head = new THREE.Group(); head.position.set(0, 1.46, 0); body.add(head);
  box(head, 0.62, 0.58, 0.56, skin, 0, 0.3, 0);
  box(head, 0.66, 0.2, 0.6, hair, 0, 0.62, -0.02);
  box(head, 0.66, 0.36, 0.14, hair, 0, 0.44, -0.24);
  if (hat) { box(head, 0.7, 0.18, 0.66, hat, 0, 0.74, 0); box(head, 0.7, 0.06, 0.3, hat, 0, 0.66, 0.4); }
  const eyeMat = lam(0x2b2420);
  const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.13, 0.04), eyeMat); eyeL.position.set(-0.14, 0.36, 0.29); head.add(eyeL);
  const eyeR = eyeL.clone(); eyeR.position.x = 0.14; head.add(eyeR);
  const browL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.04, 0.04), eyeMat); browL.position.set(-0.14, 0.47, 0.29); head.add(browL);
  const browR = browL.clone(); browR.position.x = 0.14; head.add(browR);
  const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.05, 0.04), lam(0x8a3b32)); mouth.position.set(0, 0.17, 0.29); head.add(mouth);
  const cheekMat = lam(0xf0a48a);
  const cheekL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.06, 0.03), cheekMat); cheekL.position.set(-0.22, 0.24, 0.29); head.add(cheekL);
  const cheekR = cheekL.clone(); cheekR.position.x = 0.22; head.add(cheekR);
  root.scale.setScalar(scale);
  const parts = { body, legL, legR, armL, armR, head, mouth, browL, browR };
  return { root, parts, height: 2.25 * scale };
}

function posePerson(p, state, age, t, reduced) {
  const { body, legL, legR, armL, armR, head, mouth, browL, browR } = p.parts;
  const k = reduced ? 0 : 1;
  const breathe = Math.sin(t * 2.2) * 0.02 * k;
  body.position.y = breathe; body.rotation.set(0, 0, 0);
  legL.rotation.x = legR.rotation.x = 0;
  armL.rotation.set(0, 0, 0.08); armR.rotation.set(0, 0, -0.08);
  head.rotation.set(Math.sin(t * 0.9) * 0.04 * k, Math.sin(t * 0.6) * 0.12 * k, 0);
  mouth.scale.set(1, 1, 1); mouth.position.y = 0.17;
  browL.rotation.z = 0; browR.rotation.z = 0; browL.position.y = browR.position.y = 0.47;
  const a = age / 1000;
  if (state === 'walk') {
    const s = Math.sin(t * 9) * 0.6 * k;
    legL.rotation.x = s; legR.rotation.x = -s; armL.rotation.x = -s * 0.8; armR.rotation.x = s * 0.8;
    body.position.y = Math.abs(Math.sin(t * 9)) * 0.05 * k;
  } else if (state === 'work') {
    armR.rotation.x = -1.2 + Math.sin(t * 14) * 0.35 * k; armL.rotation.x = -0.9 + Math.cos(t * 14) * 0.3 * k;
    head.rotation.x = 0.25; mouth.scale.set(0.7, 1, 1);
    browL.rotation.z = -0.25; browR.rotation.z = 0.25;
  } else if (state === 'react') {
    body.position.y = Math.max(0, Math.sin(Math.min(1, a / 0.35) * Math.PI)) * 0.35 * k;
    armL.rotation.z = 2.3; armR.rotation.z = -2.3; armL.rotation.x = armR.rotation.x = Math.sin(t * 20) * 0.3 * k;
    mouth.scale.set(1.1, 3.2, 1); mouth.position.y = 0.14;
    browL.position.y = browR.position.y = 0.52; browL.rotation.z = 0.35; browR.rotation.z = -0.35;
  } else if (state === 'celebrate') {
    body.position.y = Math.abs(Math.sin(t * 8)) * 0.4 * k;
    armL.rotation.z = 2.7; armR.rotation.z = -2.7;
    mouth.scale.set(1.5, 2.6, 1); mouth.position.y = 0.15;
    browL.position.y = browR.position.y = 0.53;
  } else if (state === 'fail') {
    body.rotation.x = 0.25; head.rotation.x = 0.5; armL.rotation.z = 0.25; armR.rotation.z = -0.25;
    mouth.scale.set(1.2, 1, 1); browL.rotation.z = 0.4; browR.rotation.z = -0.4;
  }
}
  if(!members?.length || new Set(members.map(m=>m.id)).size!==members.length)
    throw RangeError('Provide members with distinct ids');
  const object=new THREE.Group();
  const cast=new Cast(members,{route});
  const rigs=new Map();
  for(const {id,style} of members){
    const rig=voxelPerson({shirt:0xc96342,pants:0x354565,...style});
    rig.root.name=id;
    object.add(rig.root);
    rigs.set(id,rig);
  }
  let t=0,dead=false;
  function update(dt){
    if(dead||!Number.isFinite(dt)||dt<0)throw RangeError('disposed or invalid dt');
    t+=dt;
    cast.advance(dt*1000);
    for(const [id,p] of rigs){
      const a=cast.get(id);
      p.root.position.set(a.at[0],0,a.at[1]);
      p.root.rotation.y=Math.atan2(a.facing[0],a.facing[1]);
      posePerson(p,a.state,a.age,t,reduced);
    }
  }
  function dispose(){
    if(dead)return;
    dead=true;object.removeFromParent();
    const owned=new Set();
    object.traverse(o=>{if(o.isMesh){owned.add(o.material);owned.add(o.geometry)}});
    owned.forEach(r=>r.dispose());
    object.clear();rigs.clear();cast.actors.clear();
  }
  update(0);
  return {object,update,dispose,
    move(id,to,arrive='idle'){
      if(!['idle','work','celebrate','fail'].includes(arrive))throw RangeError('arrival pose');
      cast.send(id,to,{arrive});
    },
    cue(id,pose,seconds=.6,look){
      if(!(seconds>0&&Number.isFinite(seconds)))throw RangeError('duration');
      cast.cue(id,pose,{duration:seconds*1000,look});
    },
    lookAt:(id,to)=>cast.lookAt(id,to),
    reset(){cast.reset();t=0;update(0)},
    snapshot(id){const a=cast.get(id);return {state:a.state,at:[...a.at],age:a.age/1000,facing:[...a.facing]}}
  };
}

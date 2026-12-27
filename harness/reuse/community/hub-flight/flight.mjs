import {createGlider} from './glider.mjs';

export function createFlight({THREE,paint={},palette={},wind=1,seed=3,x=2800,altitude=570,speed=100,
  air=({x})=>3*Math.cos((x-2800)/530),reduced=false}={}){
const SX = 0.3;        // render units per metre along the course (the course is compressed, height is not)
const STRIP_Z = -40;
const mix = (a, b, u) => a + (b - a) * u;
const smooth = (u) => { u = Math.max(0, Math.min(1, u)); return u * u * (3 - 2 * u); };

const PAL = {
  skyTop: 0x8fa9e4, skyMid: 0xd7c3ee, skyLow: 0xffd2bd, sun: 0xffe7b0,
  eveTop: 0x6f6fb8, eveMid: 0xe7a6c4, eveLow: 0xffb48f,
  fields: [0x9fc890, 0xb7d99c, 0xe9d08a, 0xc7aede, 0xa9cf9c, 0xd7e2a0, 0x8fbf98, 0xf0dcae],
  plough: [0xb98b6e, 0xa87a60], slope: [0xe6b27e, 0xd99f72], village: 0xeadcc4,
  rock: [0xb9a8cf, 0xa896c4, 0xc9b6da], far: 0xb3a5d6,
  tree: [0x5e9e8a, 0x4f8f86, 0x6fae8c, 0x7bb88e], roof: [0xf08a6c, 0xe07a72, 0xa77bb5, 0xf2a66b], wall: [0xfff3e2, 0xf6e6d0],
  cream: 0xfff6e8, teal: 0x2f8f8a, coral: 0xff7d63, glass: 0x9fd4e8, skin: 0xf3c9a6, ink: 0x3b2f4a,
  cloud: 0xfffaf6, cloudShade: 0xf2d7e6, runway: 0xd6e8b6, mark: 0xfff8ea,
};

const hash = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const hash2 = (a, b) => hash(a * 57.3 + b * 131.9);
const mixColor = (c, k) => new THREE.Color(c).multiplyScalar(k);

function flatMat(color, extra = {}) {
  return new THREE.MeshLambertMaterial({ color, flatShading: true, ...extra });
}

// ---------- models ----------
function wingGeometry(span, rootChord, tipChord, thick) {
  // A tapered wing slab from z=0 to z=span (one side), leading edge at +x.
  const r = rootChord / 2, t = tipChord / 2, h = thick / 2;
  const p = [
    [r, h, 0], [-r, h, 0], [-r, -h, 0], [r, -h, 0],
    [t + rootChord * 0.08, h * 0.5, span], [-t + rootChord * 0.08, h * 0.5, span], [-t + rootChord * 0.08, -h * 0.5, span], [t + rootChord * 0.08, -h * 0.5, span],
  ];
  const faces = [[0, 1, 5, 4], [3, 7, 6, 2], [0, 4, 7, 3], [1, 2, 6, 5], [4, 5, 6, 7], [0, 3, 2, 1]];
  const pos = [];
  for (const [a, b, c, d] of faces) pos.push(...p[a], ...p[b], ...p[c], ...p[a], ...p[c], ...p[d]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}
function makeGlider({ body = PAL.cream, trim = PAL.teal, cap = PAL.teal, winglets = false } = {}) {
  const g = new THREE.Group();
  const mBody = flatMat(body);
  const mTrim = flatMat(trim);
  const fus = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 1.2, 78, 6, 1), mBody);
  fus.rotation.z = Math.PI / 2;
  fus.position.x = -12;
  g.add(fus);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(4.2, 16, 6), mBody);
  nose.rotation.z = -Math.PI / 2;
  nose.position.x = 35;
  g.add(nose);
  const canopy = new THREE.Mesh(new THREE.SphereGeometry(5, 6, 4, 0, Math.PI * 2, 0, Math.PI / 2),
    new THREE.MeshLambertMaterial({ color: PAL.glass, flatShading: true, transparent: true, opacity: 0.72 }));
  canopy.scale.set(winglets ? 3.1 : 2.6, winglets ? 1.4 : 1.1, 0.95);
  canopy.position.set(20, 3, 0);
  g.add(canopy);
  const pilot = new THREE.Group();
  const head = new THREE.Mesh(new THREE.IcosahedronGeometry(2.6, 0), flatMat(PAL.skin));
  const hat = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.9, 1.6, 6), flatMat(cap));
  hat.position.y = 1.6;
  pilot.add(head, hat);
  pilot.position.set(19, 4.2, 0);
  g.add(pilot);
  const span = winglets ? 68 : 78;
  for (const side of [1, -1]) {
    const wing = new THREE.Mesh(wingGeometry(span, 12, 5, 1.6), mBody);
    wing.position.set(9, 2, 0);
    wing.scale.z = side;
    wing.rotation.x = side * -0.05;
    g.add(wing);
    const tip = new THREE.Mesh(winglets ? wingGeometry(23, 5, 2, 1.5) : new THREE.BoxGeometry(6.5, 1.9, 9), mTrim);
    tip.position.set(9.6, 2 + span * 0.05, side * (winglets ? span : 74));
    tip.scale.z = side;
    tip.rotation.x = side * (winglets ? -0.85 : -0.05);
    g.add(tip);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.8, 14), mTrim);
    stripe.position.set(4, 2.2, side * 50);
    g.add(stripe);
  }
  const fin = new THREE.Mesh(wingGeometry(winglets ? 21 : 15, winglets ? 16 : 11, 5, 1.2), mTrim);
  fin.rotation.x = -Math.PI / 2;
  fin.position.set(-48, 1, 0);
  g.add(fin);
  for (const side of [1, -1]) {
    const tp = new THREE.Mesh(wingGeometry(15, 7, 4, 1), mBody);
    tp.position.set(-49, winglets ? 3 : 16, 0);
    tp.scale.z = side;
    g.add(tp);
  }
  const wheel = new THREE.Mesh(new THREE.CylinderGeometry(3, 3, 2.8, 8), flatMat(PAL.ink));
  wheel.rotation.x = Math.PI / 2;
  wheel.position.set(2, -5, 0);
  g.add(wheel);
  g.rotation.order = 'YZX';
  g.userData.pilot = pilot;
  return g;
}
  function ground(T, x) {
    let g = T.base + T.a1 * Math.sin(x / 2300 + T.p1) + T.a2 * Math.sin(x / 970 + T.p2) + T.a3 * Math.sin(x / 5100 + T.p3);
    if (T.ridgeH) {
      const d = (x - T.ridgeX) / 700;
      g += T.ridgeH * Math.exp(-d * d);
    }
    // Both airfields sit on flat ground; the home field lies in a broad valley.
    const reachOut = [[0, 600, 500], [T.goal, 900, 2600]];
    for (const [fx, flat, ramp] of reachOut) {
      const d = Math.abs(x - fx);
      if (d < flat + ramp) {
        const k = d < flat ? 1 : 1 - (d - flat) / ramp;
        g = g * (1 - k) + T.field * k;
      }
    }
    return g;
  }
  function placeGlider(model, g, now, roll) {
    model.position.set(g.rx, g.h, g.rz);
    model.rotation.y = g.yaw;
    model.rotation.z = g.pitch;
    model.rotation.x = roll;
  }
  Object.assign(PAL,palette);
  const scene=new THREE.Group(),props=new THREE.Group(),terrainGroup=new THREE.Group();
  const player=makeGlider(paint);
  player.scale.setScalar(2.2);
  scene.add(props,terrainGroup,player);
  const rules={ground};
  let groundFn;
  function valley(S){
    const T = S.terrain;
    groundFn = (x) => rules.ground(T, x);
    const destinationElevation = groundFn(S.goal);
    const x0 = -5000, x1 = S.goal + 8000, step = 250;
    const zs = [1300, 1000, 760, 560, 400, 260, 140, 60, 0, -70, -160, -280, -430, -620, -850, -1120, -1450, -1850, -2320, -2880, -3550, -4350, -5300, -6400, -7700];
    const near = (x) => S.sources.find((s) => Math.abs(s.x - x) < 520);
    const height = (x, z) => {
      const base = groundFn(x);
      const far = Math.max(0, -z) / 7700;
      const fore = Math.max(0, z) / 1300;
      const roll = Math.sin(x / 1700 + z / 900) * 60 + Math.sin(x / 640 - z / 380) * 26;
      const hills = Math.pow(far, 1.15) * (650 + 420 * Math.sin(x / 4100 + 1.3) + 260 * Math.sin(x / 1500 - z / 2000));
      const slope = base * (1 - 0.35 * far) + roll * Math.min(1, Math.abs(z) / 180) + hills - fore * 90;
      // Level the destination clearing under the strip and crew, with a slope back into the valley.
      const clearing = (1 - smooth((Math.abs(x - S.goal) - 650) / 500)) * (1 - smooth((Math.abs(z) - 180) / 220));
      return mix(slope, destinationElevation, clearing);
    };
    const cols = Math.ceil((x1 - x0) / step);
    const vx = (i, j) => x0 + i * step + (zs[j] === 0 ? 0 : (hash2(i, j) - 0.5) * step * 0.55);
    const vz = (i, j) => zs[j] + (zs[j] === 0 ? 0 : (hash2(j, i) - 0.5) * Math.min(90, Math.abs(zs[j] - (zs[j + 1] ?? zs[j])) * 0.4));
    const P = [];
    for (let i = 0; i <= cols; i++) {
      P.push(zs.map((z, j) => {
        const x = vx(i, j);
        const zz = vz(i, j);
        return [x * SX, height(x, zz), zz, x];
      }));
    }
    const c = new THREE.Color();
    const faceColor = (x, z, h, k) => {
      const s = near(x);
      const patch = Math.floor(x / 1300) * 31 + Math.floor((z + 40) / 420) * 17;
      let base = PAL.fields[Math.floor(hash(patch) * PAL.fields.length)];
      if (s && z < 80 && z > -700) {
        if (s.kind === 'field') base = PAL.plough[Math.floor(hash(patch + 3) * 2)];
        else if (s.kind === 'slope') base = PAL.slope[Math.floor(hash(patch + 5) * 2)];
        else base = hash(patch + 9) < 0.6 ? PAL.village : base;
      }
      if (z < -2300) base = PAL.rock[Math.floor(hash(patch + 7) * 3)];
      if (h - groundFn(x) > 520 && z < -1400) base = 0xe8e2f2;
      if (Math.abs(x - S.goal) < 1300 && z > -500 && z < 400) base = PAL.fields[1];
      c.set(base).multiplyScalar(0.92 + 0.14 * k);
      return c;
    };
    // The strip is cut into 4 km chunks so the camera only draws what it can see.
    const CH = 16;
    const landMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
    for (let i0 = 0; i0 < cols; i0 += CH) {
      const pos = [];
      const col = [];
      for (let i = i0; i < Math.min(cols, i0 + CH); i++) {
        for (let j = 0; j < zs.length - 1; j++) {
          const a = P[i][j], b = P[i + 1][j], d = P[i][j + 1], e = P[i + 1][j + 1];
          const flip = hash2(i * 3, j * 7) > 0.5;
          const tris = flip ? [[a, b, e], [a, e, d]] : [[a, b, d], [b, e, d]];
          tris.forEach((tri, n) => {
            const mx = (tri[0][3] + tri[1][3] + tri[2][3]) / 3;
            const mz = (tri[0][2] + tri[1][2] + tri[2][2]) / 3;
            const mh = (tri[0][1] + tri[1][1] + tri[2][1]) / 3;
            const fc = faceColor(mx, mz, mh, hash2(i * 2 + n, j * 5));
            for (const v of tri) { pos.push(v[0], v[1], v[2]); col.push(fc.r, fc.g, fc.b); }
          });
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      geo.computeVertexNormals();
      geo.computeBoundingSphere();
      terrainGroup.add(new THREE.Mesh(geo, landMat));
    }
    const chunkOf = (x) => Math.floor((x - x0) / (CH * step));
    const byChunk = (items) => {
      const m = new Map();
      for (const it of items) { const k = chunkOf(it[0]); if (!m.has(k)) m.set(k, []); m.get(k).push(it); }
      return [...m.values()];
    };

    // Trees in clumps, houses in villages, two airfields.
    const treeGeo = new THREE.ConeGeometry(14, 46, 5);
    treeGeo.translate(0, 21, 0);
    const trees = [];
    for (let n = 0; n < 2600 && trees.length < 1100; n++) {
      const x = x0 + hash(n * 1.37) * (x1 - x0);
      const z = -1500 + hash(n * 2.11) * 2600;
      if (Math.abs(z) < 90 || hash(Math.floor(x / 900) * 13 + Math.floor(z / 300)) > 0.33) continue;
      if (Math.abs(x) < 1200 || Math.abs(x - S.goal) < 1500) continue;
      trees.push([x, z]);
    }
    const treeMat = new THREE.MeshLambertMaterial({ flatShading: true });
    const m4 = new THREE.Matrix4();
    let treeN = 0;
    for (const group of byChunk(trees)) {
      const mesh = new THREE.InstancedMesh(treeGeo, treeMat, group.length);
      group.forEach(([x, z], k) => {
        const n = treeN++;
        const s = 0.7 + hash(n + 0.5) * 0.8;
        m4.compose(new THREE.Vector3(x * SX, height(x, z) - 3, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), hash(n) * 6),
          new THREE.Vector3(s, s * (0.8 + hash(n + 3) * 0.6), s));
        mesh.setMatrixAt(k, m4);
        mesh.setColorAt(k, new THREE.Color(PAL.tree[n % PAL.tree.length]));
      });
      mesh.computeBoundingSphere();
      props.add(mesh);
    }

    const houses = [];
    for (const s of S.sources.filter((q) => q.kind === 'village')) {
      for (let k = 0; k < 14; k++) houses.push([s.x + (hash(s.x + k) - 0.5) * 900, -120 - hash(s.x * 2 + k) * 520, k]);
    }
    for (const fx of [0, S.goal]) for (let k = 0; k < 6; k++) houses.push([fx + (hash(fx + k * 7) - 0.5) * 1600, -260 - hash(fx + k) * 300, k]);
    const wallGeo = new THREE.BoxGeometry(26, 20, 22);
    wallGeo.translate(0, 10, 0);
    const roofGeo = new THREE.ConeGeometry(21, 16, 4);
    roofGeo.rotateY(Math.PI / 4);
    roofGeo.translate(0, 28, 0);
    const wallMat = new THREE.MeshLambertMaterial({ flatShading: true });
    const roofMat = new THREE.MeshLambertMaterial({ flatShading: true });
    let houseN = 0;
    for (const group of byChunk(houses)) {
      const walls = new THREE.InstancedMesh(wallGeo, wallMat, group.length);
      const roofs = new THREE.InstancedMesh(roofGeo, roofMat, group.length);
      group.forEach(([x, z, k], i) => {
        const n = houseN++;
        const s = 0.8 + hash(n + 0.25) * 0.6;
        m4.compose(new THREE.Vector3(x * SX, height(x, z) - 2, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), hash(n * 3) * 1.4),
          new THREE.Vector3(s, s, s));
        walls.setMatrixAt(i, m4);
        roofs.setMatrixAt(i, m4);
        walls.setColorAt(i, new THREE.Color(PAL.wall[k % 2]));
        roofs.setColorAt(i, new THREE.Color(PAL.roof[(n + k) % PAL.roof.length]));
      });
      walls.computeBoundingSphere();
      roofs.computeBoundingSphere();
      props.add(walls, roofs);
    }

    for (const fx of [0, S.goal]) {
      const y = groundFn(fx);
      const strip = new THREE.Mesh(new THREE.BoxGeometry(1000 * SX, 3, 90), flatMat(PAL.runway));
      strip.position.set(fx * SX, y + 1, STRIP_Z);
      props.add(strip);
      for (let k = -4; k <= 4; k++) {
        const mark = new THREE.Mesh(new THREE.BoxGeometry(14, 3.4, 5), flatMat(PAL.mark));
        mark.position.set(fx * SX + k * 30, y + 1.2, STRIP_Z);
        props.add(mark);
      }
      const hangar = new THREE.Mesh(new THREE.CylinderGeometry(38, 38, 90, 6, 1, false, 0, Math.PI), flatMat(0xf4efe6));
      hangar.rotation.set(0, 0, Math.PI / 2);
      hangar.rotation.order = 'ZYX';
      hangar.position.set(fx * SX - 120, y, -170);
      props.add(hangar);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.4, 60, 5), flatMat(0xffffff));
      pole.position.set(fx * SX + 140, y + 30, -110);
      const sock = new THREE.Mesh(new THREE.ConeGeometry(6, 26, 6, 1, true), flatMat(0xff8a5b));
      sock.rotation.z = (S.wind >= 0 ? -1 : 1) * Math.PI / 2;
      sock.position.set(fx * SX + 140 + (S.wind >= 0 ? 13 : -13), y + 56, -110);
      props.add(pole, sock);
      if (fx === S.goal) {
        const trailer = new THREE.Mesh(new THREE.BoxGeometry(70, 16, 14), flatMat(0xffffff));
        trailer.position.set(fx * SX + 60, y + 12, -150);
        props.add(trailer);
      }
    }
  }
  const goal=22000;
  const terrain={base:120,field:85,goal,a1:67,a2:51,a3:80,p1:seed,p2:seed*.7,p3:seed*.5,ridgeH:145,ridgeX:10700};
  const sources=Array.from({length:16},(_,i)=>({x:1350*i+1470,kind:['field','village','slope'][i%3]}));
  valley({terrain,goal,sources,wind});
  // Climb sparkles (rising motes) and speed streaks share one instanced mesh of tiny flat-shaded boxes.
  const MOTES = 70;
  const STREAKS = 26;
  const sparkMat = new THREE.MeshLambertMaterial({ color: 0xfff2c4, emissive: 0xfff2c4, emissiveIntensity: 0.7, flatShading: true });
  const sparks = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), sparkMat, MOTES + STREAKS);
  const moteSeed = Array.from({ length: MOTES }, (_, i) => [hash(i), hash(i + 99), hash(i + 199)]);
  for (let i = 0; i < MOTES + STREAKS; i++) sparks.setColorAt(i, new THREE.Color(i < MOTES ? 0xfff2c4 : 0xffffff));
  sparks.frustumCulled = false;
  scene.add(sparks);
  const sparkM = new THREE.Matrix4();
  const sparkQ = new THREE.Quaternion();
  const sparkP = new THREE.Vector3();
  const sparkS = new THREE.Vector3();
  let netto=0,dead=false,roll=0;
  const model=createGlider({x,speed,altitude,wind,air:p=>{
    netto=air(p);
    if(!Number.isFinite(netto))throw RangeError('air must return m/s');
    return netto;
  }});
  function update(dt){
    if(dead||!Number.isFinite(dt)||dt<0||dt>10)throw RangeError('disposed or invalid dt');
    const a=dt?model.step(dt):model.snapshot();
    const tm=a.time*1000;
    const me={rx:a.x*SX,h:a.altitude,rz:a.z,yaw:a.bank?a.angle:0,
      pitch:Math.atan2(netto-a.sink,a.speed/3.6)};
    roll+=(a.bank*Math.PI/180-roll)*(1-Math.exp(-dt*5));
    placeGlider(player,me,tm,roll);
    const view={me,netto:Math.min(6,netto),speed:a.speed,pose:'idle'};
    const pilot = player.userData.pilot;
    pilot.rotation.z = Math.sin(tm / 900) * 0.15 + (view.pose === 'celebrate' ? Math.sin(tm / 90) * 0.4 : 0);
    pilot.position.y = 4.2 + (view.pose === 'fail' ? -1.2 : 0);
    // Motes rise when the air is going up; streaks rush past at high speed.
    const lift = view.landed ? 0 : Math.max(0, view.netto);
    const moteSize = Math.min(1, lift / 2.5) * (reduced ? 0.5 : 1) * 7;
    for (let i = 0; i < MOTES; i++) {
      const [a, b, c] = moteSeed[i];
      const cyc = ((tm / (2600 - lift * 300) + a) % 1);
      const ang = b * 6.28 + tm / 1400;
      sparkP.set((view.me.cx ?? me.rx) + Math.cos(ang) * (60 + c * 160), me.h - 160 + cyc * 380, Math.sin(ang) * (60 + c * 160));
      const k = moteSize * Math.sin(Math.PI * cyc);
      sparkS.set(k, k, k);
      sparks.setMatrixAt(i, sparkM.compose(sparkP, sparkQ, sparkS));
    }
    const fast = view.landed || reduced ? 0 : Math.max(0, (view.speed - 120) / 60);
    for (let i = 0; i < STREAKS; i++) {
      const a = hash(i), b = hash(i + 50), c = hash(i + 90);
      const run = ((tm / 260 + a) % 1);
      sparkP.set(me.rx + 600 - run * 1300, me.h - 140 + b * 280, me.rz - 300 + c * 700);
      sparkS.set(fast ? 60 + fast * 80 : 0, fast ? 1.6 : 0, fast ? 1.6 : 0);
      sparks.setMatrixAt(MOTES + i, sparkM.compose(sparkP, sparkQ, sparkS));
    }
    sparks.instanceMatrix.needsUpdate = true;
    return {...a,netto,ground:groundFn(a.x)};
  }
  function dispose(){
    if(dead)return;
    dead=true;scene.removeFromParent();
    const owned=new Set();
    scene.traverse(o=>{
      if(o.isInstancedMesh)owned.add(o);
      if(o.geometry)owned.add(o.geometry);
      if(o.material)owned.add(o.material);
    });
    owned.forEach(o=>o.dispose());scene.clear();
  }
  update(0);
  return {object:scene,player,controls:model.controls,update,ground:groundFn,dispose};
}

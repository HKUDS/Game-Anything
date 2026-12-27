export function create({THREE,scene:parent,camera,renderer}){
 const T=THREE,scene=new T.Group();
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
function flatMat(color, extra = {}) {
  return new THREE.MeshLambertMaterial({ color, flatShading: true, ...extra });
}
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
 function release(root){const geometries=new Set(),materials=new Set(),textures=new Set();root.traverse(o=>{if(o.geometry)geometries.add(o.geometry);for(const m of Array.isArray(o.material)?o.material:[o.material])if(m){materials.add(m);for(const v of Object.values(m))if(v?.isTexture)textures.add(v);}});root.removeFromParent();for(const x of textures)x.dispose();for(const x of geometries)x.dispose();for(const x of materials)x.dispose();root.clear();}
 
 const object=makeGlider({winglets:true});scene.add(object);
 
 const box3=new T.Box3().setFromObject(object);
 
 const size=box3.getSize(new T.Vector3()),center=box3.getCenter(new T.Vector3());
 object.position.sub(new T.Vector3(center.x,box3.min.y,center.z));
 function place(x=0,y=0,z=0,width=3,yaw=0){
  scene.scale.setScalar(width/Math.max(size.x,size.y,size.z));scene.position.set(x,y,z);scene.rotation.y=yaw;
 }
 place();
 parent.add(scene);
 return {root:scene,place,
 
 dispose(){scene.traverse(o=>{if(o.isInstancedMesh)o.dispose()});release(scene)}
 };
}
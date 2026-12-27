// Pier coordinates stay fixed. Water and floating hulls track the tide.
export function createDocks(THREE,{depths=[1.2,2.4,1.7],draft=1.6}={}){
  const object=new THREE.Group(),materials=new Map();
  const cube=new THREE.BoxGeometry(),post=new THREE.CylinderGeometry(.11,.13,1,10);
  function part(parent,xyz,size,color,geo=cube){
    if(!materials.has(color))materials.set(color,new THREE.MeshStandardMaterial({color}));
    const mesh=new THREE.Mesh(geo,materials.get(color));
    mesh.position.set(...xyz);mesh.scale.set(...size);parent.add(mesh);return mesh;
  }
  const width=depths.length*3.6;
  const water=part(object,[0,0,0],[width+2,.24,9],0x287b86);
  part(object,[0,.4,-3.2],[width+2,1.65,2.6],0x595258);
  const berths=depths.map((depth,i)=>{
    const x=(i-(depths.length-1)/2)*3.6;
    for(let k=0;k<14;k++)part(object,[x-1.36,1,-1.8+k*.34],[.84,.18,.31],k%2?0xbd8056:0xe1ac74);
    for(const z of [-1.8,.2,2.6]){
      part(object,[x-1.36,.48,z],[1,2.55,1],0x57382d,post);
      part(object,[x-1.36,1.8,z],[1,.15,1],0xffebc2,post);
    }
    const float=new THREE.Group();object.add(float);float.position.set(x+.36,0,1.18);
    const hull=part(float,[0,.21,0],[1.22,.54,2.65],0x19384b);
    part(float,[0,.54,0],[1.08,.14,2.48],0xffdea0);
    part(float,[0,.84,-.45],[.88,.56,.89],0xfff1d2);
    part(float,[0,.94,-.45],[.9,.19,.91],0x35485a);
    const flag=part(float,[0,1.19,-.45],[1.04,.14,1.06],0xf4b948);
    const bar=part(object,[x+.36,1.55,-1.83],[2.25,.22,.19],0xffffff);
    return {float,hull,flag,bar,depth};
  });
  function update(tide,seconds=0){
    water.position.y=tide-.12;
    return berths.map(({float,flag,bar,depth},i)=>{
      float.position.y=tide+.05*Math.sin(2*seconds+i);
      float.rotation.z=.032*Math.cos(2*seconds+i);
      const clearance=depth+tide-draft,open=clearance>=-1e-8;
      bar.rotation.z=open?1.48:0;
      flag.material=bar.material=materials.get(open?0x79f2cb:0xff5234);
      return {clearance,open};
    });
  }
  for(const color of [0x79f2cb,0xff5234])materials.set(color,new THREE.MeshStandardMaterial({color}));
  update(0);
  return {object,update,dispose(){object.removeFromParent();cube.dispose();post.dispose();materials.forEach(m=>m.dispose())}};
}

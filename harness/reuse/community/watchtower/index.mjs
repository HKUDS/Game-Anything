// Read only the single static mesh exported by build.py. No external buffers.
export async function loadBeacon(THREE,url=new URL('./beacon.glb',import.meta.url)){
  const response=await fetch(url);
  if(!response.ok)throw Error('Missing beacon GLB');
  const bytes=await response.arrayBuffer(),v=new DataView(bytes);
  const size=v.getUint32(12,true),start=28+size;
  if(v.getUint32(0,true)!==0x46546c67||v.getUint32(4,true)!==2||v.getUint32(start-4,true)!==0x004e4942)
    throw Error('Expected Blender binary glTF 2 with embedded geometry');
  const doc=JSON.parse(new TextDecoder().decode(new Uint8Array(bytes,20,size)));
  if(doc.nodes.length!==1||Object.keys(doc.nodes[0]).some(k=>!['name','mesh'].includes(k)))
    throw Error('Join the tower and apply transforms before exporting');
  function attribute(index,width){
    const a=doc.accessors[index],b=doc.bufferViews[a.bufferView];
    const Type=({5126:Float32Array,5123:Uint16Array,5125:Uint32Array})[a.componentType];
    if(!Type||b.byteStride||a.sparse||a.type!==(width===1?'SCALAR':'VEC3'))throw Error('Unsupported beacon geometry');
    return new THREE.BufferAttribute(new Type(bytes,start+(b.byteOffset||0)+(a.byteOffset||0),width*a.count),width);
  }
  const object=new THREE.Group();
  for(const p of doc.meshes[0].primitives){
    const g=new THREE.BufferGeometry(),m=doc.materials[p.material];
    g.setAttribute('position',attribute(p.attributes.POSITION,3));
    g.setAttribute('normal',attribute(p.attributes.NORMAL,3));
    g.setIndex(attribute(p.indices,1));
    const color=new THREE.Color().fromArray(m.pbrMetallicRoughness.baseColorFactor);
    const mesh=new THREE.Mesh(g,new THREE.MeshStandardMaterial({color,roughness:.76}));
    mesh.name=m.name;
    object.add(mesh);
  }
  const lamp=object.getObjectByName('lamp').material;
  const pivot=new THREE.Group();
  pivot.position.y=4.94;
  const beam=new THREE.Mesh(new THREE.ConeGeometry(1.65,9,32,1,true),
    new THREE.MeshBasicMaterial({color:0xffec92,transparent:true,opacity:.14,depthWrite:false,side:THREE.DoubleSide}));
  beam.rotation.z=Math.PI/2;
  beam.position.x=4.5;
  pivot.add(beam);object.add(pivot);
  function aim(radians,on=true){
    pivot.rotation.y=radians;
    pivot.visible=on;
    lamp.emissive.setHex(on?0xffca50:0);
    lamp.color.setHex(on?0xfff1a3:0x536070);
  }
  aim(0);
  return {object,aim,dispose(){object.traverse(m=>{m.geometry?.dispose();m.material?.dispose()});object.removeFromParent()}};
}

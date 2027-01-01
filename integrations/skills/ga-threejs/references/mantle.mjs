// Sweep one tapered cross section along each outward normal on a staggered cap.
// Positions live in the torso frame so breathing and limb poses need no rebaking.
export function mantle(T,volume,kind,base,edge){
  const profiles={
    quills:[[.13,-.07],[.126,.06],[.068,.29],[.006,.46]],
    scales:[[.138,-.057],[.177,.045],[.15,.14],[.014,.25]],
    curl:[[.077,-.05],[.145,.05],[.136,.148],[.072,.21],[.007,.22]]
  };
  const rings=profiles[kind];
  if(!Array.isArray(rings))throw Error('Unknown mantle '+kind);
  volume.geometry.computeBoundingBox();volume.updateMatrix();
  const bounds=volume.geometry.boundingBox.clone().applyMatrix4(volume.matrix);
  const center=bounds.getCenter(new T.Vector3()),r=bounds.getSize(new T.Vector3()).multiplyScalar(.5);
  const positions=[],index=[],colors=[],sides=8;
  for(let j=0;j<8;j++){
    const a=.16+j*.345,span=Math.sin(a);
    const count=Math.max(3,Math.round(21*span));
    for(let i=0;i<count;i++){
      const b=(i+.5*(j%2))*2*Math.PI/count;
      const n=new T.Vector3(span*Math.cos(b),Math.cos(a),span*Math.sin(b));
      // Keep a clear front for the head, shoulders and hands.
      if(n.z>.1||n.y<-.34)continue;
      const start=n.clone().multiply(r).add(center);
      const out=n.clone().divide(r).normalize();
      const u=new T.Vector3().crossVectors(out,new T.Vector3(0,0,1)).normalize();
      const v=new T.Vector3().crossVectors(out,u);
      const offset=positions.length/3;
      const size=.89+.14*Math.cos(j*1.96+i*5.7);
      for(let k=0;k<rings.length;k++){
        const [width,height]=rings[k],progress=k/(rings.length-1);
        const tint=base.clone().lerp(edge,(.1+.72*progress**2)*size).multiplyScalar(.73+.2*size);
        const p=start.clone().addScaledVector(out,height*size);
        p.z-=progress**2*(kind==='quills'?.21:kind==='scales'?.16:.04);
        for(let m=0;m<sides;m++){
          const phi=2*Math.PI*m/sides;
          const q=p.clone().addScaledVector(u,width*Math.cos(phi)).addScaledVector(v,width*Math.sin(phi)*(kind==='scales'?.58:1));
          positions.push(q.x,q.y,q.z);colors.push(tint.r,tint.g,tint.b);
          if(!k)continue;
          const h=offset+k*sides+m,l=offset+k*sides+(m+1)%sides;
          index.push(h-sides,l-sides,l,h-sides,l,h);
        }
      }
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  g.setIndex(index);g.computeVertexNormals();
  const mesh=new T.Mesh(g,new T.MeshStandardMaterial({vertexColors:true,roughness:kind==='scales'?.38:.84}));
  mesh.castShadow=mesh.receiveShadow=true;mesh.name='mantle-'+kind;
  return mesh;
}

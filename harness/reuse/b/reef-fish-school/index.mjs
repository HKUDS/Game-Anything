export function create(ctx={}){
 const T=ctx.THREE;if(!T||!ctx.scene)throw Error('THREE and scene required');
 const parent=ctx.scene,scene=new T.Group();parent.add(scene);let disposed=false;
 let seed=195
function rng(){seed=(seed*16807)%2147483647;return seed/2147483647}
function group(parent=scene,x=0,y=0,z=0){
 const o=new T.Group();parent.add(o);o.position.set(x,y,z);return o
}
function mesh(parent,geo,color,x=0,y=0,z=0,sx=1,sy=1,sz=1){
 const o=new T.Mesh(geo,color)
 o.position.set(x,y,z);o.scale.set(sx,sy,sz);parent.add(o);return o
}
 const tick=(()=>{const loose=[]
 for(let j=0;j<3;j++){
  const flock=group(),skin=new T.MeshBasicMaterial({color:0x045672,transparent:true,opacity:.41,side:T.DoubleSide})
  const shape=new T.Shape()
  shape.moveTo(-.31,.12);shape.lineTo(-.19,.03);shape.quadraticCurveTo(.06,.154,.234,.0);shape.quadraticCurveTo(.06,-.12,-.19,-.02);shape.lineTo(-.31,-.1);shape.lineTo(-.28,0)
  const geo=new T.ExtrudeGeometry(shape,{depth:.021,bevelEnabled:false})
  for(let i=0;i<38;i++){
   const x=rng()*8,a=rng()*.7+.42
   mesh(flock,geo,skin,x,Math.sin(x*.58)+rng()*.97,rng()*2,a,a,a).rotation.z=.22*Math.cos(x*.58)
  }
  loose.push(flock)
 }
 return t=>loose.forEach((o,i)=>o.position.set((t*.74+10+i*17)%50-29,2.2+i*.58+.31*Math.cos(.54*t+i),-12-i*2))})();
 function update(seconds=0){if(disposed)throw Error('Fish disposed');tick(seconds);return scene;}
 function dispose(){if(disposed)return;disposed=true;parent.remove(scene);const gs=new Set(),ms=new Set();scene.traverse(o=>{if(o.geometry)gs.add(o.geometry);for(const m of Array.isArray(o.material)?o.material:o.material?[o.material]:[])ms.add(m)});for(const g of gs)g.dispose();for(const m of ms)m.dispose();}
 update(0);return {root:scene,update,dispose};
}

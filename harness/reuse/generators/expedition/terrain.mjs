const fract = n => n-Math.floor(n);
const hash = (x,z) => fract(Math.sin(83.13*x+47.77*z)*13819.217);
const mix = (a,b,t) => a+(b-a)*t;
function noise(x,z) {
  const u = Math.floor(x), v = Math.floor(z);
  return mix(mix(hash(u,v),hash(u+1,v),x-u),mix(hash(u,v+1),hash(u+1,v+1),x-u),z-v);
}
const peaks = [[2,-21,10.6,1.17],[7,-24,8.8,.89],[-4,-24,8.,1.1],
    [-20,-19,7.28,.83],[-27,-18,11,.81],[18,-22,10,.78],[23,-25,11.1,.7],[-9,-31,7.4,.74]];
export function elevation(x,z) {
  let h = -2;
  for (const [cx,cz,top,steep] of peaks) {
    const dx=x-cx, dz=(z-cz)*1.14;
    h = Math.max(h,top-steep*Math.sqrt(dx*dx+dz*dz));

  }
  let rough = 0;
  for (let k=1;k<=64;k*=2) {
    rough += (.43-Math.abs(noise(x*.54*k+z*.17*k,z*.41*k)-.5)*2.)/k**.78;
  }
  return h+rough*1.82;
}

// Build actual relief and pointed conifer branches once, batched by material.
export function alpineTerrain(T, fine) {
  const mountains = new T.PlaneGeometry(80,32,fine?480:215,fine?192:86);
  mountains.rotateX(-Math.PI/2).translate(0,0,-24);
  const points = mountains.attributes.position;
  for(let i=0;i<points.count;i++) points.setY(i,elevation(points.getX(i),points.getZ(i)));
  // Allocate only for the visible bank. Keep one draw call for all needles.
  const size = fine ? 1875000 : 687000;
  let verts = new Float32Array(size), colors = new Float32Array(size), offset = 0;
  let seed = 7301;
  const random = () => ((seed = (Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const face = (a,b,c,tint) => {
    if (offset+9>verts.length) {
      const grow = arr => { const next=new Float32Array(arr.length*2); next.set(arr); return next; };
      verts=grow(verts); colors=grow(colors);
    }
    verts.set(a,offset); verts.set(b,offset+3); verts.set(c,offset+6);
    colors.set(tint,offset); colors.set(tint,offset+3); colors.set(tint,offset+6);
    offset+=9;
  };
  const shore = (x,z) => {
    const d = Math.abs(x)-6.2+.31*z+1.62*Math.sin(z*.38+x*.1);
    return Math.max(-.6,d*.56+noise(x*.63,z*.54)*.82-.71,(-z-12.2)*.32+noise(x*.81,z*.37)-.47);
  };
  for(let x=-30;x<30;x+=.5) for(let z=-17;z<17;z+=.5) {
    const pt = (i,j) => [i,shore(i,j),j];
    const a=pt(x,z),b=pt(x+.5,z),c=pt(x+.5,z+.5),d=pt(x,z+.5);
    const tint = [.042,.062,.04];
    face(a,b,c,tint);face(a,c,d,tint);
  }
  for(let i=0;i<(fine?9600:3700);i++) {
    const z = random()*27-16, x = (random()-.5)*(39-z);
    const y = shore(x,z);
    if (y<.015 || Math.abs(x)>.86*(15-z)+1.5) continue;
    const h = (.37+random()**2*1.41)*(z<-9 ? .56 : 1);
    const light = (.38+random()*.7)*(.28+noise(x*.57,z*.67))*(.54+.43*Math.cos(x*.75+z*.5));
    const levels = z>0 && fine?9:5;
    for(let j=0;j<levels;j++) {
      const f = j/levels, r = h*(.19-.13*f)*(.82+.31*random());
      const tip = [x,y+h*(.35+f*.76),z];
      for(let a=0;a<5;a++) {
        const angle = (a+f)*Math.PI*.4;
        const branch = t => [x+r*Math.cos(t),y+h*(f*.88+.02+random()*.11),z+r*Math.sin(t)];
        const glow = light*(.5+f)*(.63-.47*Math.cos(angle));
        face(tip,branch(angle),branch(angle+1.36),[.007+glow*.127,.021+glow*.134,.019+glow*.036]);
      }
    }
  }
  const trees = new T.BufferGeometry();
  trees.setAttribute('position',new T.BufferAttribute(verts.subarray(0,offset),3));
  trees.setAttribute('shade',new T.BufferAttribute(colors.subarray(0,offset),3));
  return {mountains,trees};
}

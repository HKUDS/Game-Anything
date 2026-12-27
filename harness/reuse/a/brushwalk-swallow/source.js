// A swallow seen over the tail. Coordinates in the rest pose are shared by all
// rows of feathers, so the coverts follow the same curved bones as the remiges.
export function makeBird(T) {
  const root = new T.Group();
  root.name = 'Amber swallow';
  const {sin,cos,pow,PI,max,min,abs,exp,sqrt} = Math;
  const color = hex => new T.Color(hex);
  const navy=color(0x152444), ink=color(0x0b1631), blue=color(0x284c84), sky=color(0x5185ae);
  const teal=color(0x6099ad), gold=color(0xea9537), sun=color(0xffce72), ivory=color(0xfff5d7);
  const painted = new T.MeshStandardMaterial({
    vertexColors:true, roughness:.78, metalness:0, side:T.DoubleSide,
  });
  const lerp = (a,b,t) => a+(b-a)*t;
  const mix = (a,b,t) => a.clone().lerp(b,t);
  let seed=16573;
  function random(){return (seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;}
  // Batch the pen strokes and shafts with the feather surfaces. No separate
  // material, animation object or draw call per feather.
  function batch(name) {
    const pos=[],rgb=[],index=[];
    function grid(rows,cols,point,reverse=false) {
      const start=pos.length/3;
      for(let i=0;i<=rows;i++) for(let j=0;j<=cols;j++){
        const [x,y,z,c]=point(i/rows,j/cols);
        pos.push(x,y,z);rgb.push(c.r,c.g,c.b);
        if(!i||!j)continue;
        const a=start+(i-1)*(cols+1)+j-1,b=a+1,d=a+cols+1,e=d+1;
        if(reverse)index.push(a,d,b,b,d,e);else index.push(a,b,d,b,e,d);
      }
    }
    function finish(parent=root) {
      const geo=new T.BufferGeometry();
      geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
      geo.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
      geo.setIndex(index);geo.computeVertexNormals();
      const mesh=new T.Mesh(geo,painted);
      mesh.castShadow=true;
      mesh.name=name;mesh.frustumCulled=false;
      parent.add(mesh);return mesh;
    }
    return {grid,finish};
  }

  // Rounded shoulders, curved shaft, two distinct vanes and a fine tapered tip.
  function feather(layer,base,tip,width,a,b,bow=0,mark=null,curve=0) {
    const [x,y,z]=base,dx=tip[0]-x,dz=tip[2]-z;
    const length=Math.hypot(dx,dz),nx=dz/length,nz=-dx/length;
    const age=.89+.20*random();
    const point=(u,v)=>{
      const arch=sin(PI*u),radius=width*pow(max(.00001,sin(.24+(PI-.24)*u)),.57)*(1.11-.24*u);
      const off=radius*v+arch*bow;
      return [x+dx*u+nx*off,lerp(y,tip[1],u)+arch*curve+radius*(.23-.30*v*v),z+dz*u+nz*off];
    };
    layer.grid(10,6,(u,v)=>{
      const s=2*v-1;
      let tint=mix(a,b,min(1,u*1.23));
      if(mark&&u>.44&&u<.84&&abs(s)<.79){
        const falloff=max(0,1-abs(u-.65)*4.8-s*s);
        tint.lerp(mark,min(1,2*falloff));
      }
      tint.multiplyScalar(age*(.92+.15*(s<0?1:0)-.31*pow(abs(s),4)+.12*random()));
      return [...point(u,s),tint];
    });
    // Uneven dry-brush streaks curl away from the quill.
    for(let k=0;k<7;k++){
      const sign=k%2===0?1:-1,start=.05+random()*.59,span=.12+.18*random();
      const shift=random()*.26,thickness=.025+.078*random();
      const streak=mix(b,k%3?sky:ivory,.07+.25*random());
      layer.grid(3,1,(u,v)=>{
        const at=start+span*u;
        const w=sign*(shift+u*.70+thickness*(v-.5)*sin(u*PI));
        const p=point(at,w);p[1]+=.0026;
        return [...p,mark&&at>.51&&at<.78&&abs(w)<.53?mark:streak];
      });
    }
    layer.grid(7,1,(u,v)=>{
      const p=point(.04+u*.88,(v-.5)*.051*(1-u));p[1]+=.0028;
      return [...p,mix(a,mark||sky,.15+.29*u)];
    });
  }

  const wing=batch('Pinions and coverts');
  // Closed mantle under the flight feathers. A swept leading edge and shallow
  // camber keep the silhouette continuous on the upstroke.
  const edge=x=>-.13-.16*sin(PI*x/1.62)-.103*exp(-((x-.99)**2)/.071)+.14*x*x;
  for(const s of [-1,1]){
    wing.grid(24,7,(u,v)=>{
      const x=.07+1.43*u;
      const taper=1-pow(u,3.18);
      const chord=(.43+.093*sin(PI*u))*taper;
      const y=.057+.086*sin(u*PI)+(.046*sin(v*PI)-.128*v)*taper-.056*u*u;
      return [s*x,y,edge(x)-.165*pow(u,3)+v*chord,mix(blue,navy,v)];
    },s<0);
    // Swept primaries, longest at the wrist's outer edge.
    for(let i=0;i<9;i++){
      const k=i/8,x=1.595-.64*pow(k,1.23);
      const z=.024+.33*pow(k,.71);
      feather(wing,[s*(.945-.22*k),.108+.012*k,-.253+.166*k],
        [s*x,-.036-.088*k,z],.071+.021*k,blue,i%2?navy:ink,s*.057,
        i>=3&&i<=6?ivory:null,.053);
    }
    for(let i=0;i<9;i++){
      const k=i/8,x=.95-.755*k;
      feather(wing,[s*(.79-.66*k),.121-.04*k,-.159+.032*k],
        [s*x,-.116+.052*k,.36+.105*sin(k*PI)-.091*k],.093,sky,i%2?navy:blue,s*.029,
        i<6?ivory:null,.063);
    }
    // A warm broken band runs above the white wing windows.
    for(let i=0;i<13;i++){
      const k=i/12,x=1.22-.99*k;
      feather(wing,[s*(x*.77),.138-.044*k,edge(x*.77)+.019],
        [s*x,.05+.01*k,.08+.12*sin(k*2.82)],.073,
        i<3?navy:blue,i%3?gold:sun,s*.02,null,.041);
    }
    for(let i=0;i<17;i++){
      const k=i/16,x=1.25-1.09*k;
      feather(wing,[s*(x*.83),.142-.052*k,edge(x*.83)+.008],
        [s*x,.147-.059*k,edge(x)+.194+.081*k],.069,
        i%3?blue:teal,i%2?navy:blue,s*.022,null,.033);
    }
    for(let i=0;i<8;i++){
      const x=.139+.108*i;
      feather(wing,[s*x,.093+.067*x,edge(x)+.04],
        [s*(x+.22),.117+.046*x,edge(x+.22)+.068],.045,
        sky,i%2?blue:teal,s*.018,null,.015);
    }
  }
  const flight=wing.finish();

  const train=batch('Forked tail');
  for(let i=-5;i<=5;i++){
    const a=i/5, outer=abs(a);
    feather(train,[.064*a,.012,.21],[a*(.257+.061*outer),-.037-.056*outer,.76+.42*outer**3],
      .061-.016*outer,blue,outer===1?ink:navy,-.037*a,outer>.19?ivory:sun,.047);
  }
  for(let i=-3;i<=3;i++)feather(train,[i*.02,.074,.19],[i*.046,.036,.54+.04*cos(i)],.046,
    teal,blue,0,abs(i)===2?sun:null,.036);
  const tail=train.finish();

  const body=batch('Indigo mantle');
  body.grid(28,32,(u,v)=>{
    const a=2*PI*v,z=-.446+.984*u,r=pow(max(.00001,sin(PI*u)),.665)*(1.42-.97*u);
    const side=cos(a);
    let col=mix(mix(ivory,gold,.16),navy,min(1,max(0,(side+.42)*4)));
    if(side>.1)col=mix(navy,blue,.39+.47*side);
    return [.172*r*sin(a),.151*r*side+.022*cos(u*PI),z,col.multiplyScalar(.91+.14*random())];
  });
  for(let s of [-1,1])for(let i=0;i<6;i++){
    const k=i/5;
    feather(body,[s*(.029+.096*k),.135-.05*k,-.19],[s*(.032+.133*k),.11-.056*k,.35-.17*k],
      .036,blue,i%2?navy:sky,s*.014,i===4?gold:null,.043);
  }
  body.finish();

  const head=new T.Group();head.position.set(0,.074,-.353);root.add(head);
  function ellipsoid(parent,xyz,radii,tint){
    const part=new T.Mesh(new T.SphereGeometry(1,24,16),new T.MeshStandardMaterial({color:tint,roughness:.62}));
    part.position.set(...xyz);part.scale.set(...radii);part.castShadow=true;parent.add(part);return part;
  }
  ellipsoid(head,[0,-.022,-.018],[.16,.143,.19],gold);
  ellipsoid(head,[0,.028,-.033],[.163,.139,.182],navy);
  ellipsoid(head,[0,.023,-.062],[.164,.109,.156],blue);
  for(const s of [-1,1]){
    const cheek=ellipsoid(head,[s*.135,-.012,-.051],[.029,.051,.102],ivory);
    cheek.rotation.x=.35;
    ellipsoid(head,[s*.146,.021,-.099],[.026,.032,.033],ink);
    ellipsoid(head,[s*.165,.036,-.107],[.008,.009,.01],ivory);
  }
  const bill=new T.Mesh(new T.ConeGeometry(.057,.148,10),new T.MeshStandardMaterial({color:0x523734}));
  bill.rotation.x=-PI/2;bill.position.set(0,-.009,-.244);bill.scale.z=.51;head.add(bill);
  const cap=batch('Crown');
  for(let i=-4;i<=4;i++){
    const k=i/4;
    feather(cap,[.069*k,.124-.022*k*k,-.138],[.113*k,.092-.056*k*k,.121],.024,sky,navy,.009*k,null,.043);
  }
  cap.finish(head);

  // Integrate the three bone angles over the span. Smooth hinge weights stop
  // the span from stretching and the different rows from separating.
  const attr=flight.geometry.attributes;
  const rest=attr.position.array.slice(),normal=attr.normal.array.slice();
  const weights=new Float32Array(rest.length);
  const hinge=(x,d)=>.5*(x+sqrt(x*x+d*d));
  for(let i=0;i<rest.length;i+=3){
    const x=abs(rest[i]);
    const elbow=hinge(x-.53,.092),wrist=hinge(x-.956,.128);
    weights[i]=x-elbow;weights[i+1]=elbow-wrist;weights[i+2]=wrist;
  }
  attr.position.setUsage(T.DynamicDrawUsage);attr.normal.setUsage(T.DynamicDrawUsage);
  function update(t,bank=0,climb=0){
    const pulse=.5+.5*cos(t*1.92);
    const effort=min(1,pow(pulse,2)*1.55+.35*max(0,climb)+.13*abs(bank));
    const beat=t*16.6+.42*sin(t*1.92);
    const shoulder=.107+.036*sin(t*2)+effort*.53*sin(beat);
    const elbow=.041+effort*.73*sin(beat-.47);
    const wrist=.024+effort*.91*sin(beat-1.13);
    const c1=cos(shoulder),c2=cos(elbow),c3=cos(wrist);
    const h1=sin(shoulder),h2=sin(elbow),h3=sin(wrist);
    const pos=attr.position.array,norm=attr.normal.array;
    const twist=effort*.19*cos(beat);
    for(let i=0;i<rest.length;i+=3){
      const x=abs(rest[i]),s=rest[i]<0?-1:1,y=rest[i+1],z=rest[i+2];
      const a=weights[i],b=weights[i+1],c=weights[i+2];
      const C=x<.53?c1:x<.956?c2:c3,H=x<.53?h1:x<.956?h2:h3;
      pos[i]=s*(a*c1+b*c2+c*c3-y*H);
      pos[i+1]=y*C+a*h1+b*h2+c*h3+twist*z*x;
      pos[i+2]=z-.022*effort*sin(beat-.83)*x+.045*bank*rest[i];
      norm[i]=normal[i]*C-s*normal[i+1]*H;
      norm[i+1]=normal[i+1]*C+s*normal[i]*H;
      norm[i+2]=normal[i+2]-twist*x*normal[i+1];
    }
    attr.position.needsUpdate=attr.normal.needsUpdate=true;
    root.rotation.set(.19*climb-.027*effort*cos(beat),0,-.69*bank-.032*sin(t*1.92),'YXZ');
    tail.rotation.set(.16*climb+.047*sin(t*3.84),-.125*bank,0);
    tail.scale.x=1+.17*abs(bank)+.11*max(0,climb);
    head.rotation.set(-.067*climb,-.28*bank+.047*sin(t*1.92),.37*bank);
  }
  update(0);
  return {root,update};
}

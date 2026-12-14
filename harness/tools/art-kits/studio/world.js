// Hand-modelled tabletop miniatures. Each animated assembly owns its pivot and motion.
const tau = 2*Math.PI, half = Math.PI/2, sides = [-1,1];
const brass=0xe3ae55, copper=0xad663b, ivory=0xffedc6, rose=0xb93c32, red=0xe36342;
const teal=0x177a79, pine=0x10494e, blue=0x294860, sky=0x8dced1, ink=0x172735;
const wood=0x925235, dark=0x58322a, oak=0xca8652, milk=0xfff9ee, leaf=0x699449;
const repeat = (n, fn) => { for (let i=0;i<n;i++) fn(i*tau/n,i); };

function model(id, group, name, draw) {
  return { id, group, name, build(T) {
    const root = new T.Group(), materials = new Map(), tracks=[];
    root.name = id;
    function add(parent,geometry,color,x,y,z) {
      if (!materials.has(color)) {
        const metal = color===brass || color===copper;
        materials.set(color,new T.MeshStandardMaterial({
          color, metalness:metal?0.48:0.035, roughness:metal?0.27:color===sky?0.17:0.59,
          side:T.DoubleSide,
        }));
      }
      const mesh = new T.Mesh(geometry,materials.get(color));
      mesh.position.set(x,y,z);
      mesh.castShadow = mesh.receiveShadow = true;
      parent.add(mesh);
      return mesh;
    }
    function pivot(g,x=0,y=0,z=0) {
      const node=new T.Group();
      node.position.set(x,y,z);
      g.add(node);
      return node;
    }
    function spin(node,axis,turns=1,offset=0) {
      tracks.push(a=>{node.rotation[axis]=offset+a*turns;});
    }
    function sway(node,axis,amount,base=0,phase=0) {
      tracks.push(a=>{node.rotation[axis]=base+amount*Math.sin(a+phase);});
    }
    function form(g,c,x,y,z,path,d,bevel=0.018) {
      const shape=new T.Shape(path.map(([a,b])=>new T.Vector2(a,b)));
      shape.closePath();
      const geo=new T.ExtrudeGeometry(shape,{depth:d,bevelEnabled:bevel>0,bevelSize:bevel,
        bevelThickness:bevel,bevelSegments:2,steps:1});
      geo.translate(0,0,-d/2);
      return add(g,geo,c,x,y,z);
    }
    function block(g,c,x,y,z,w,h,d,b=0.03) {
      const r=Math.min(b,w*0.21,h*0.21,d*0.21);
      if (r<0.009) return add(g,new T.BoxGeometry(w,h,d),c,x,y,z);
      const a=w/2-r, k=h/2-r;
      return form(g,c,x,y,z,[[-a,-k],[a,-k],[a,k],[-a,k]],d-2*r,r);
    }
    function ball(g,c,x,y,z,a,b=a,d=a) {
      const small = Math.max(a,b,d)<0.09;
      const m=add(g,new T.SphereGeometry(1,small?10:20,small?6:12),c,x,y,z);
      m.scale.set(a,b,d);
      return m;
    }
    function drum(g,c,x,y,z,r,h,top=r,n=32) {
      return add(g,new T.CylinderGeometry(top,r,h,n),c,x,y,z);
    }
    function face(g,c,x,y,z,r,h,n=32) {
      const m=drum(g,c,x,y,z,r,h,r,n);
      m.rotation.x=half;
      return m;
    }
    function rim(g,c,x,y,z,r,t,flat=false) {
      const m=add(g,new T.TorusGeometry(r,t,8,36),c,x,y,z);
      if(flat) m.rotation.x=half;
      return m;
    }
    function turned(g,c,x,y,z,profile,n=36) {
      return add(g,new T.LatheGeometry(profile.map(([a,b])=>new T.Vector2(a,b)),n),c,x,y,z);
    }
    function wire(g,c,r,points) {
      const path=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)));
      return add(g,new T.TubeGeometry(path,points.length*4,r,8,false),c,0,0,0);
    }
    function windowPane(g,x,y,z,w,h,frame=wood,glass=sky) {
      block(g,frame,x,y,z,w,h,0.09);
      block(g,glass,x,y,z+0.047,w-0.09,h-0.09,0.021);
      block(g,frame,x,y,z+0.064,w,0.028,0.026);
      block(g,frame,x,y,z+0.064,0.028,h,0.026);
      block(g,ivory,x,y-h/2,z+0.06,w+0.09,0.067,0.17);
    }
    function wheel(g,x,y,z,r) {
      const p=pivot(g,x,y,z);
      p.rotation.y=Math.sign(x)*half;
      const hub=pivot(p);
      rim(hub,ink,0,0,0,r*0.81,r*0.19);
      face(hub,rose,0,0,0,r*0.72,r*0.28);
      rim(hub,ivory,0,0,r*0.15,r*0.61,r*0.055);
      repeat(8,a=>block(hub,brass,Math.sin(a)*r*0.34,Math.cos(a)*r*0.34,r*0.15,r*0.07,r*0.54,0.026).rotation.z=-a);
      face(hub,brass,0,0,r*0.18,r*0.25,r*0.16);
      spin(hub,'z',-Math.sign(x));
    }
    function shrub(g,x,z,r) {
      drum(g,wood,x,0.36*r,z,0.12*r,0.72*r);
      ball(g,leaf,x,0.99*r,z,0.45*r,0.69*r,0.45*r);
      ball(g,0x91ae55,x+0.18*r,0.77*r,z+0.16*r,0.31*r,0.43*r,0.34*r);
    }
    function dial(g,x,y,z,r) {
      face(g,brass,x,y,z,r,0.13);
      face(g,milk,x,y,z+0.072,r*0.88,0.026);
      repeat(12,a=>block(g,ink,x+Math.sin(a)*r*0.72,y+Math.cos(a)*r*0.72,z+0.094,
        r*0.05,r*0.14,0.015).rotation.z=-a);
      const hand=pivot(g,x,y,z+0.11);
      block(hand,ink,0,r*0.3,0,0.026,r*0.72,0.023);
      block(g,ink,x-r*0.16,y+r*0.13,z+0.115,r*0.5,0.045,0.02).rotation.z=-0.69;
      face(g,rose,x,y,z+0.13,0.045,0.035);
      spin(hand,'z',-1);
    }
    draw({g:root,T,pivot,spin,sway,tracks,add,form,block,ball,drum,face,rim,turned,wire,windowPane,wheel,shrub,dial});
    function update(t) {
      const a=t*tau/2.4;
      for(const track of tracks) track(a);
    }
    update(0);
    return {root,update};
  }};
}

export const items = [
  model('fruit-tart','props','食物 · 莓果挞',({g,turned,ball,rim,pivot,spin})=>{
    turned(g,teal,0,0,0,[[0,0],[0.94,0],[1.35,0.14],[1.37,0.21],[1.29,0.23],[1,0.12],[0,0.12]]);
    rim(g,brass,0,0.22,0,1.34,0.021,true);
    const cake=pivot(g,0,0.12);
    spin(cake,'y',1);
    turned(cake,0xd98a38,0,0,0,[[0,0],[0.84,0],[1,0.34],[0.89,0.41],[0,0.38]]);
    repeat(36,a=>ball(cake,0xf1ab50,Math.sin(a)*0.93,0.23,Math.cos(a)*0.93,0.092,0.197,0.092));
    ball(cake,ivory,0,0.38,0,0.88,0.15,0.88);
    repeat(9,a=>{
      const berry=pivot(cake,Math.sin(a)*0.65,0.62,Math.cos(a)*0.65);
      berry.rotation.y=a;
      turned(berry,0xd73639,0,0,0,[[0,-0.18],[0.18,-0.12],[0.2,-0.025],[0.14,0.15],[0.046,0.244],[0,0.25]],18);
      repeat(8,b=>ball(berry,0xffbe65,0.196*Math.sin(b),0,0.196*Math.cos(b),0.012,0.023,0.012));
      ball(berry,blue,0.24,-0.07,0.1,0.103);
      ball(berry,milk,0.05,-0.02,-0.29,0.145,0.173,0.135);
    });
    repeat(5,a=>ball(cake,blue,0.18*Math.sin(a),0.73,0.18*Math.cos(a),0.127));
    for(const s of sides) ball(cake,leaf,s*0.13,0.92,0,0.216,0.044,0.121).rotation.z=s*0.42;
  }),
  model('balance-scale','props','工具 · 黄铜天平',({g,turned,pivot,ball,block,wire,rim,sway})=>{
    turned(g,dark,0,0,0,[[0,0],[0.76,0],[0.76,0.09],[0.64,0.17],[0.6,0.2],[0,0.2]]);
    turned(g,brass,0,0,0,[[0,0.2],[0.48,0.2],[0.48,0.26],[0.24,0.34],[0.15,0.62],[0.085,0.69],[0.074,1.73],[0.16,1.82],[0.06,2.09],[0,2.11]]);
    const beam=pivot(g,0,1.88,0.13);
    sway(beam,'z',0.12);
    ball(beam,brass,0,0,0,0.137);
    rim(beam,copper,0,0.28,0,0.092,0.029);
    block(beam,copper,0,0.14,0,0.069,0.23,0.052);
    for(const s of sides) {
      wire(beam,brass,0.049,[[0,0,0],[s*0.51,-0.14,0],[s*0.95,-0.12,0],[s*1.15,0.03,0]]);
      const pan=pivot(beam,s*1.15,0,0);
      sway(pan,'z',-0.12);
      turned(pan,brass,0,-1.14,0,[[0,-0.13],[0.21,-0.12],[0.45,-0.04],[0.5,0.04],[0.47,0.05],[0.21,-0.09],[0,-0.095]]);
      repeat(3,a=>wire(pan,copper,0.012,[[0,0,0],[0.49*Math.sin(a),-1.11,0.49*Math.cos(a)]]));
    }
  }),
  model('sun-jewel','props','收藏品 · 日轮碧玺',({g,pivot,spin,add,T,ball,rim,form})=>{
    const gem=pivot(g,0,1.26,0);
    spin(gem,'y');
    for(const r of [0.63,0.87]) rim(gem,brass,0,0,0,r,0.038);
    repeat(16,(a,i)=>{
      const ray=pivot(gem);
      ray.rotation.z=a;
      form(ray,i%2?copper:brass,0,0.82,0,[[-0.082,0],[0,0.41-i%2*0.16],[0.082,0],[0,-0.135]],0.077);
      ball(ray,ivory,0,0.75,0,0.053);
    });
    const crystal=add(gem,new T.IcosahedronGeometry(0.57,0),0x08a390,0,0,0);
    crystal.material.flatShading=true;
    rim(gem,brass,0,0,0,0.58,0.045);
  }),
  model('club-chair','props','家具 · 丝绒扶手椅',({g,ball,block,drum,pivot,sway})=>{
    for(const x of sides) for(const z of sides) drum(g,dark,x*0.76,0.17,z*0.65,0.068,0.34,0.103);
    block(g,wood,0,0.37,0,1.89,0.21,1.64,0.09);
    ball(g,pine,0,1.09,-0.58,1.05,1.04,0.46);
    for(const s of sides) {
      ball(g,teal,s*0.84,0.86,0,0.25,0.46,0.87);
      ball(g,brass,s*0.84,0.93,0.857,0.064);
    }
    block(g,teal,0,0.62,0.16,1.41,0.39,1.31,0.134);
    for(let i=-1;i<2;i++) for(let j=0;j<2;j++) ball(g,brass,i*0.43,1.29+j*0.37,-0.118-j*0.058-i*i*0.05,0.047);
    const cushion=pivot(g,0.15,0.87,0.19);
    sway(cushion,'z',0.064,0.21);
    block(cushion,0xe39847,0,0.26,0,0.71,0.614,0.35,0.121);
    ball(cushion,ivory,0,0.26,0.18,0.047);
  }),
  model('perfume','props','商品 · 玫瑰香水',({g,turned,block,add,T,rim,pivot,spin,ball})=>{
    turned(g,0xb25354,0,0,0,[[0,0],[0.53,0],[0.66,0.11],[0.69,0.94],[0.63,1.09],[0.27,1.29],[0.2,1.4],[0,1.4]],12);
    for(const y of [0.14,1.02])rim(g,brass,0,y,0,0.655,0.033,true);
    turned(g,brass,0,1.35,0,[[0,0],[0.25,0],[0.25,0.17],[0.17,0.22],[0,0.22]]);
    const stopper=pivot(g,0,1.83,0);
    spin(stopper,'y');
    add(stopper,new T.IcosahedronGeometry(0.34),0xe9999b,0,0,0).material.flatShading=true;
    block(g,ivory,0,0.6,0.696,0.67,0.56,0.046);
    rim(g,brass,0,0.61,0.733,0.203,0.018);
    repeat(6,a=>ball(g,rose,0.077*Math.sin(a),0.61+0.077*Math.cos(a),0.745,0.047,0.084,0.02).rotation.z=-a);
    ball(g,brass,0,0.61,0.763,0.044);
  }),
  model('treasure-chest','props','宝箱 · 碧玉与金币',({g,block,pivot,form,face,drum,tracks,ball})=>{
    block(g,dark,0,0.46,0,2.25,0.92,1.42);
    for(let i=0;i<4;i++) block(g,i%2?oak:wood,0,0.13+i*0.22,0,2.31,0.201,1.46);
    const lid=pivot(g,0,0.95,-0.73);
    tracks.push(a=>{lid.rotation.x=-0.67*(1-Math.cos(a));});
    const arch=Array.from({length:17},(_,i)=>[0.73*Math.cos(i*Math.PI/16),0.56*Math.sin(i*Math.PI/16)]);
    form(lid,wood,0,0,0.73,arch,2.26).rotation.y=half;
    for(const s of sides) {
      form(lid,brass,s*0.84,0,0.73,arch,0.142,0.036).rotation.y=half;
      block(g,brass,s*0.84,0.47,0,0.18,0.92,1.53);
      for(const y of [0.13,0.79]) face(g,copper,s*0.84,y,0.784,0.043,0.023);
    }
    repeat(26,(a,i)=>drum(g,brass,0.67*Math.cos(a),0.925+i%3*0.009,0.44*Math.sin(a),0.153,0.034));
    ball(g,teal,0.23,0.925,0.27,0.147,0.143,0.147);
    block(g,brass,0,0.74,0.786,0.42,0.4,0.095);
    face(g,dark,0,0.76,0.846,0.079,0.04);
    block(g,dark,0,0.67,0.845,0.062,0.14,0.04);
  }),
  model('cottage','buildings','民居 · 山坡木屋',({g,form,block,windowPane,face,rim,shrub,ball,tracks,pivot})=>{
    form(g,ivory,0,0,0,[[-1.39,0],[-1.39,1.6],[0,2.65],[1.39,1.6],[1.39,0]],1.94);
    for(const s of sides) {
      block(g,dark,s*1.31,0.83,1,0.12,1.66,0.14);
      windowPane(g,s*0.84,0.92,1,0.56,0.72);
      block(g,wood,s*0.84,0.47,1.1,0.65,0.15,0.25);
      for(let i=-2;i<=2;i++) ball(g,i%2?leaf:red,s*0.84+i*0.114,0.59,1.17,0.088);
      for(let i=0;i<7;i++){
        const x=0.12+i*0.232;
        block(g,i%2?rose:0xa93630,s*x,2.78-x*0.755,0,0.34,0.123,2.49).rotation.z=-s*0.647;
      }
      block(g,dark,s*0.79,2.08,1.21,2.05,0.15,0.14).rotation.z=-s*0.647;
    }
    block(g,teal,0,0.63,1.021,0.69,1.26,0.103);
    face(g,sky,0,0.94,1.09,0.17,0.031);
    rim(g,brass,0,0.94,1.113,0.167,0.026);
    ball(g,brass,0.227,0.56,1.1,0.054);
    face(g,dark,0,1.94,1,0.303,0.1);
    face(g,sky,0,1.94,1.06,0.252,0.035);
    for(const a of [0,half]) block(g,wood,0,1.94,1.102,0.046,0.52,0.041).rotation.z=a;
    block(g,copper,0.83,2.21,-0.48,0.367,1.02,0.44);
    block(g,ivory,0.83,2.72,-0.48,0.478,0.123,0.51);
    repeat(3,(a,i)=>{
      const puff=ball(g,0xe7e0d2,0,0,0,1);
      tracks.push(k=>{
        const f=(k/tau+i/3)%1;
        puff.position.set(0.83+0.38*f,2.78+f*0.71,-0.48);
        puff.scale.setScalar(0.15*Math.sin(Math.PI*f));
      });
    });
    for(const s of sides) {
      const side=pivot(g,s*1.404,0,0);
      side.rotation.y=s*half;
      windowPane(side,0,0.921,0,0.781,0.68);
      block(side,wood,0,0.143,0,1.984,0.141,0.101);
    }
    shrub(g,1.73,0.03,1.11);
    shrub(g,-1.59,0.5,0.77);
  }),
  model('cafe','buildings','商店 · 街角咖啡馆',({g,block,ball,face,rim,windowPane,pivot,sway,drum})=>{
    block(g,0xf5cc8c,0,1,0,3.13,2,1.77,0.081);
    for(const y of [0.12,1.98]) block(g,pine,0,y,0,3.28,0.21,1.93);
    windowPane(g,-0.55,0.93,0.9,1.73,1.13,pine);
    block(g,teal,0.925,0.859,0.939,0.87,1.69,0.091);
    windowPane(g,0.92,1.017,0.982,0.67,0.97,pine);
    ball(g,brass,1.21,0.5,1.04,0.052);
    for(let i=0;i<11;i++) {
      const c=i%2?milk:rose;
      block(g,c,(i-5)*0.293,1.78,1.237,0.295,0.089,0.828).rotation.x=0.44;
      face(g,c,(i-5)*0.293,1.578,1.597,0.1475,0.095);
    }
    const sign=pivot(g,0,2.388,0.45);
    sway(sign,'y',0.12);
    block(sign,pine,0,0,0,1.88,0.64,0.22,0.071);
    drum(sign,ivory,0,0,0.206,0.161,0.25,0.226);
    rim(sign,ivory,0.221,0.01,0.201,0.087,0.031);
    for(const s of sides) block(sign,brass,s*0.589,0,0.129,0.366,0.038,0.026);
    const side=pivot(g,1.58,0,0);
    side.rotation.y=half;
    windowPane(side,0,1,0,1.16,1.14,pine);
    for(const s of sides) {
      drum(g,wood,s*1.47,0.23,1.2,0.164,0.46,0.234);
      ball(g,leaf,s*1.47,0.55,1.2,0.242,0.281,0.242);
    }
  }),
  model('factory','buildings','工厂 · 红砖纺织厂',({g,form,block,windowPane,drum,wire,rim,face,pivot,spin})=>{
    block(g,0xad5940,0,0.64,0,3.73,1.28,1.98);
    block(g,blue,0,0.1,0,3.84,0.2,2.09);
    for(let i=-1;i<=1;i++) {
      const x=1.24*i;
      form(g,0xc47655,x,1.265,0,[[-0.615,0],[0.615,0],[0.615,0.615]],1.98);
      block(g,blue,x,1.61,0,1.453,0.083,2.179).rotation.z=0.46;
      block(g,ivory,x-0.58,0.7,1.01,0.116,1.4,0.13);
      if(i) windowPane(g,x,0.805,1.028,0.856,0.826,blue);
      else for(let j=0;j<8;j++) block(g,pine,0,0.08+j*0.13,1.031,0.937,0.119,0.088);
    }
    for(const s of sides) {
      const h=s===1?3.06:2.56;
      drum(g,copper,s*1.07,h/2,-0.61,0.273,h,0.18);
      for(let j=0;j<3;j++) drum(g,j%2?ivory:rose,s*1.07,h-0.05-j*0.199,-0.61,0.206,0.11);
      drum(g,ink,s*1.07,h,-0.61,0.152,0.014);
    }
    const side=pivot(g,1.879,0,0);
    side.rotation.y=half;
    windowPane(side,0,1.478,0,1.45,0.388,blue);
    face(side,ink,0,0.696,0,0.448,0.116);
    rim(side,brass,0,0.696,0.074,0.431,0.034);
    const fan=pivot(side,0,0.696,0.096);
    spin(fan,'z',2);
    repeat(6,a=>block(fan,ivory,0.228*Math.sin(a),0.228*Math.cos(a),0,0.118,0.311,0.022).rotation.z=-a+0.27);
    face(fan,copper,0,0,0.038,0.11,0.043);
    wire(side,copper,0.056,[[-0.78,0,0.1],[-0.78,1.06,0.1],[-0.51,1.168,0.1],[0.721,1.168,0.1],[0.78,0.046,0.1]]);
  }),
  model('station','buildings','车站 · 钟楼站台',({g,form,block,windowPane,drum,dial,face})=>{
    block(g,0xb3a294,0,0.1,0,4.69,0.2,2.19);
    block(g,brass,0,0.208,0.933,4.51,0.019,0.091);
    for(const s of sides) {
      block(g,ivory,s*1.23,0.877,-0.289,1.46,1.368,1.218);
      windowPane(g,s*1.29,0.943,0.329,0.971,0.78,teal);
      for(const x of [0.74,1.965]) {
        drum(g,pine,s*x,0.889,0.741,0.056,1.385);
        drum(g,brass,s*x,0.328,0.741,0.091,0.226);
      }
      block(g,teal,s*1.327,1.597,-0.031,1.698,0.146,1.968).rotation.x=0.144;
      block(g,ivory,s*1.327,1.433,0.921,1.72,0.068,0.085);
    }
    block(g,0xcc7652,0,1.328,-0.012,1.287,2.286,1.559);
    block(g,pine,0,0.708,0.781,0.898,1.003,0.12);
    face(g,pine,0,1.203,0.786,0.448,0.119);
    block(g,brass,0,0.804,0.852,0.032,1.193,0.038);
    dial(g,0,2.041,0.805,0.385);
    block(g,ivory,0,2.441,-0.011,1.392,0.114,1.668);
    form(g,teal,0,2.497,0,[[-0.77,0],[0,0.648],[0.77,0]],1.753);
    drum(g,brass,0,3.197,0,0.055,0.376,0.006);
  }),
  model('reading-nook','buildings','室内装饰 · 阅读角',({g,block,drum,ball,rim,wire,pivot,sway})=>{
    const rug=drum(g,teal,0,0.039,0,1.631,0.078);
    rug.scale.z=0.679;
    for(const r of [1.269,1.461]) rim(g,ivory,0,0.08,0,r,0.016,true).scale.y=0.679;
    drum(g,brass,-0.798,0.129,-0.165,0.334,0.115,0.262);
    drum(g,brass,-0.798,1.129,-0.165,0.036,1.96);
    drum(g,ivory,-0.798,1.946,-0.165,0.589,0.714,0.353,18);
    for(const [y,r] of [[1.589,0.587],[2.303,0.356]])rim(g,rose,-0.798,y,-0.165,r,0.028,true);
    ball(g,brass,-0.798,2.349,-0.165,0.078);
    for(const x of sides) for(const z of sides) drum(g,dark,0.498+x*0.523,0.258,z*0.278,0.047,0.373,0.074);
    block(g,oak,0.498,0.679,0,1.343,0.683,0.755,0.068);
    for(const y of [0.531,0.837]) {
      block(g,wood,0.498,y,0.39,1.218,0.26,0.074);
      ball(g,brass,0.498,y,0.45,0.056);
    }
    for(let j=0;j<3;j++) block(g,[pine,ivory,rose][j],0.194,1.081+j*0.102,0,0.559,0.097,0.509).rotation.y=0.28*j;
    ball(g,pine,0.892,1.248,0,0.221,0.251,0.221);
    drum(g,pine,0.892,1.489,0,0.079,0.228);
    const bloom=pivot(g,0.892,1.535,0);
    sway(bloom,'z',0.073);
    repeat(7,(a,i)=>{
      const x=Math.sin(a)*0.346,z=Math.cos(a)*0.247,y=0.46+0.137*(i%3);
      wire(bloom,leaf,0.014,[[0,0,0],[x*0.46,y*0.6,z*0.64],[x,y,z]]);
      ball(bloom,i%2?red:brass,x,y,z,0.108,0.126,0.104);
    });
  }),
  model('roadster','vehicles','汽车 · 敞篷老爷车',({g,ball,block,face,rim,wheel,wire})=>{
    block(g,dark,0,0.39,0,1.493,0.217,3.179,0.094);
    block(g,teal,0,0.64,0,1.292,0.479,3.11,0.104);
    ball(g,teal,0,0.665,-1.247,0.692,0.373,0.51);
    block(g,teal,0,0.884,0.88,1.036,0.541,1.373,0.117);
    block(g,brass,0,0.831,1.595,0.888,0.703,0.099,0.084);
    block(g,ink,0,0.832,1.655,0.788,0.59,0.043);
    for(let i=-5;i<=5;i++) block(g,brass,0.067*i,0.832,1.688,0.021,0.533,0.022);
    block(g,brass,0,0.382,1.752,1.791,0.093,0.125);
    for(const s of sides) {
      for(const z of [-1.06,1.06]) {
        wheel(g,s*0.893,0.424,z,0.424);
        const arch=Array.from({length:11},(_,i)=>[s*0.869,0.435+0.531*Math.sin(Math.PI*i/10),z+0.591*Math.cos(Math.PI*i/10)]);
        wire(g,teal,0.088,arch);
      }
      face(g,brass,s*0.617,0.917,1.507,0.193,0.167);
      face(g,ivory,s*0.617,0.917,1.597,0.154,0.036);
      rim(g,copper,s*0.617,0.917,1.621,0.161,0.017);
      block(g,wood,s*0.288,1.019,-0.963,0.514,0.558,0.219,0.087).rotation.x=-0.158;
      block(g,brass,s*0.589,1.287,0.148,0.045,0.758,0.054).rotation.x=-0.269;
      for(let i=0;i<6;i++) block(g,pine,s*0.529,0.988,0.628+i*0.107,0.031,0.23,0.039);
    }
    block(g,sky,0,1.347,0.13,1.183,0.557,0.059).rotation.x=-0.269;
    block(g,brass,0,1.621,0.052,1.246,0.052,0.061);
    rim(g,dark,-0.283,1.191,-0.294,0.185,0.024).rotation.x=0.97;
  }),
  model('steamer','vehicles','轮船 · 邮轮',({g,turned,block,drum,face,rim,wire,pivot,tracks})=>{
    const ship=pivot(g,0,0.16);
    tracks.push(a=>{ship.rotation.z=0.065*Math.sin(a); ship.position.y=0.16+0.066*Math.cos(a);});
    const hull=turned(ship,blue,0,0,0,[[0,0],[0.48,0],[0.61,0.21],[0.794,0.699],[0.774,0.706],[0,0.706]],48);
    hull.scale.z=2.79;
    for(const [c,y,r] of [[rose,0.153,0.58],[ivory,0.619,0.768],[oak,0.714,0.791]]){
      const belt=drum(ship,c,0,y,0,r,0.056);
      belt.scale.z=2.79;
    }
    block(ship,ivory,0,0.957,-0.153,1.22,0.478,2.736,0.096);
    block(ship,wood,0,1.222,-0.153,1.382,0.094,2.85);
    block(ship,milk,0,1.471,0.607,1.011,0.408,0.932);
    block(ship,blue,0,1.718,0.607,1.182,0.104,1.126);
    for(let i=-1;i<=1;i++) block(ship,sky,i*0.311,1.487,1.082,0.247,0.236,0.056);
    for(const s of sides) {
      for(let i=-3;i<=3;i++){
        const p=pivot(ship,s*0.619,0.973,-0.153+0.362*i);
        p.rotation.y=half*s;
        face(p,blue,0,0,0,0.128,0.034);
        rim(p,brass,0,0,0.027,0.097,0.016);
      }
      rim(ship,rose,s*0.362,0.979,1.247,0.139,0.042);
    }
    for(const z of [-1.017,-0.329]) {
      drum(ship,red,0,1.628,z,0.233,0.74,0.192);
      drum(ship,ink,0,1.966,z,0.217,0.134);
      drum(ship,ivory,0,1.824,z,0.208,0.094);
    }
    drum(ship,brass,0,1.432,1.586,0.039,1.423,0.018);
    wire(ship,dark,0.012,[[0,2.121,1.586],[0,2.028,0.44],[0,2.073,-1.028]]);
    block(ship,rose,0,2.002,1.725,0.033,0.152,0.269);
  }),
  model('biplane','vehicles','飞机 · 双翼机',({g,turned,block,ball,face,rim,wheel,wire,pivot,spin})=>{
    const fuselage=turned(g,red,0,0.926,0,[[0,-1.68],[0.129,-1.59],[0.28,-0.418],[0.376,0.39],[0.36,0.965],[0.273,1.156],[0,1.179]]);
    fuselage.rotation.x=half;
    ball(g,dark,0,1.199,-0.252,0.218,0.062,0.333);
    ball(g,red,0,1.168,-1.413,0.058,0.489,0.36);
    ball(g,ivory,0,0.947,-1.37,0.785,0.067,0.297);
    for(const y of [0.793,1.738]) {
      block(g,0xe59a2e,0,y,0.39,3.96,0.128,0.794,0.068);
      for(const s of sides) {
        ball(g,0xe59a2e,s*1.944,y,0.39,0.232,0.064,0.398);
        if (y<1) for(const z of [0.121,0.666]) {
          wire(g,dark,0.032,[[0.972*s,0.834,z],[1.327*s,1.732,z]]);
          wire(g,brass,0.011,[[0.354*s,1.731,z],[0.972*s,0.836,z]]);
          wire(g,ink,0.028,[[0.233*s,1.161,z],[0.354*s,1.734,z]]);
        }
        for(const [c,r] of [[blue,0.246],[ivory,0.17],[rose,0.092]]) ball(g,c,s*1.573,y+0.068+0.026*(0.25-r),0.39,r,0.01,r);
      }
    }
    for(const s of sides){
      wheel(g,s*0.443,0.226,0.371,0.226);
      wire(g,ink,0.038,[[0,0.618,0.142],[s*0.443,0.226,0.371],[0,0.742,0.734]]);
    }
    face(g,ink,0,0.927,1.123,0.361,0.188);
    rim(g,brass,0,0.927,1.229,0.334,0.035);
    const prop=pivot(g,0,0.927,1.284);
    spin(prop,'z',6);
    for(const s of sides) ball(prop,wood,0,s*0.406,0,0.093,0.399,0.043);
    ball(prop,brass,0,0,0.067,0.154,0.154,0.181);
  }),
  model('locomotive','vehicles','火车 · 蒸汽机车',({g,block,drum,rim,face,wheel,pivot,windowPane,turned,tracks})=>{
    block(g,rose,0,0.493,0,1.324,0.212,3.36);
    face(g,pine,0,0.997,0.474,0.519,1.903);
    for(const z of [-0.248,0.414,1.263,1.461]) rim(g,brass,0,0.997,z,0.518,0.044);
    face(g,ink,0,0.997,1.455,0.503,0.141);
    face(g,brass,0,0.997,1.531,0.288,0.056);
    face(g,ivory,0,0.997,1.581,0.206,0.058);
    turned(g,ink,0,1.47,1.057,[[0,0],[0.212,0],[0.132,0.169],[0.132,0.403],[0.277,0.621],[0.277,0.715],[0,0.715]]);
    drum(g,brass,0,2.149,1.057,0.287,0.069);
    drum(g,brass,0,1.564,0.126,0.201,0.33,0.152);
    block(g,teal,0,1.33,-1.034,1.364,1.474,1.133);
    block(g,ink,0,2.118,-1.034,1.586,0.163,1.38,0.064);
    for(const s of sides){
      windowPane(g,0.343*s,1.729,-0.455,0.474,0.431,brass);
      const cab=pivot(g,0.69*s,1.434,-1.034);
      cab.rotation.y=s*half;
      windowPane(cab,0,0,0,0.771,0.786,brass);
      for(const z of [-1.05,-0.24,0.57])wheel(g,s*0.658,0.398,z,0.398);
      wheel(g,s*0.618,0.265,1.289,0.265);
      const rod=block(g,ivory,s*0.792,0.402,-0.246,0.043,0.082,1.741);
      tracks.push(a=>{rod.position.y=0.398+0.152*Math.cos(a);rod.position.z=-0.24+0.152*Math.sin(a);});
    }
    for(let j=-4;j<=4;j++) block(g,rose,j*0.147,0.331,1.735,0.085,0.471,0.087).rotation.x=-0.446;
    block(g,ink,0,0.122,1.845,1.461,0.068,0.085);
  }),
  model('robot','vehicles','机器人 · 巡检员',({g,block,pivot,ball,face,drum,wire,sway,tracks})=>{
    const head=pivot(g,0,1.818,0);
    sway(head,'y',0.39);
    block(head,ivory,0,0,0,1.598,0.953,0.988,0.204);
    block(head,ink,0,0.037,0.487,1.268,0.655,0.151,0.123);
    for(const s of sides) {
      const eye=ball(head,0x42f7de,s*0.251,0.032,0.576,0.082,0.143,0.035);
      eye.material.emissive.setHex(0x2fcab8);
      tracks.push(a=>{eye.scale.y=0.143-0.127*Math.max(0,-Math.cos(a))**38;});
      const ear=face(head,teal,s*0.81,0,0,0.242,0.196);
      ear.rotation.y=half;
      const tire=pivot(g,0.415*s,0.31,0);
      tire.rotation.y=half*s;
      face(tire,ink,0,0,0,0.313,0.322);
      face(tire,brass,0,0,0.163,0.188,0.057);
      const arm=pivot(g,s*0.592,1.127,0);
      sway(arm,'x',0.336,s===1?-1.263:0,s);
      ball(arm,blue,0,0,0,0.184);
      block(arm,teal,0,-0.251,0,0.218,0.447,0.267,0.058);
      ball(arm,brass,0,-0.502,0,0.152);
    }
    wire(head,brass,0.026,[[0,0.466,0],[0.072,0.646,0],[0.258,0.759,0]]);
    ball(head,red,0.258,0.759,0,0.091);
    block(g,teal,0,0.926,0,1.119,0.92,0.811,0.142);
    drum(g,brass,0,1.358,0,0.289,0.212);
    face(g,ivory,0,1.029,0.401,0.194,0.047);
    face(g,rose,0,1.029,0.434,0.124,0.052);
    for(let i=-1;i<=1;i++) block(g,ink,i*0.122,0.677,0.407,0.075,0.158,0.029);
  }),
];

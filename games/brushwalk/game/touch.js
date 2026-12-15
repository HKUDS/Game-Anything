// Shared by the plant shaders and the actors. w is the fading reach of a gesture.
export const wing={value:{x:0,y:0,z:0,w:0}}
export const inks=['#ffba27','#9682ff','#ffdad5','#5ad2df','#ffce63','#ecc151','#ff9852','#7487cc','#ff883b','#ffe583','#a7eaff','#ffda74']
export function makeTouch(T,scene,bird,height){
 const dabs=new T.InstancedMesh(new T.SphereGeometry(1,7,4),new T.MeshBasicMaterial(),640)
 dabs.frustumCulled=false;scene.add(dabs)
 const dummy=new T.Object3D(),color=new T.Color(),pigment={value:new T.Color()},load={value:0}
 const mats=new Set()
 bird.root.traverse(o=>{if(o.material?.vertexColors)mats.add(o.material)})
 for(const mat of mats)mat.onBeforeCompile=shader=>{
  Object.assign(shader.uniforms,{pigment,load})
  shader.vertexShader='uniform vec3 pigment; uniform float load;\n'+shader.vertexShader.replace('#include <color_vertex>',`
  #include <color_vertex>
  vColor.rgb=mix(vColor.rgb,pigment,load*smoothstep(.88,1.48,abs(position.x))*.83);`)
 }
 let count=0,last=-1,stamp=-1,trail=[]
 const {sin,cos,max,min,abs}=Math
 function dab(x,y,z,w,h,l,ink,a=0,b=0,c=0){
  if(count>=640)return
  dummy.position.set(x,y,z);dummy.rotation.set(a,b,c);dummy.scale.set(w,h,l);dummy.updateMatrix()
  dabs.setMatrixAt(count,dummy.matrix);dabs.setColorAt(count++,color.set(ink))
 }
 return (p,i,t,power)=>{
  const {x,y,z}=p
  if(t<last||abs(z-stamp)>35){trail=[];load.value=0}
  last=t;count=0
  const low=1-T.MathUtils.smoothstep(y,5.8,9.6)
  const touch=power*([0,1,3,5,8,11].includes(i)?low:i===2?T.MathUtils.smoothstep(y,6,9):1)
  Object.assign(wing.value,{x,y,z,w:power})
  if(touch>.1){
   pigment.value.set(inks[i]);load.value=touch
   if(abs(z-stamp)>.34||!trail.length){
    trail.push({x,y,z,t,i});stamp=z
   }
  }else load.value*=.94
  trail=trail.filter(q=>t-q.t<2.6&&q.z-z<10)
  for(const q of trail){
   const age=t-q.t,k=q.i,seed=sin(q.z*79.31)*157,ink=inks[k],fade=min(1,(2.6-age)*2)
   // Ripples are broken arcs of paint on the actual water plane.
   if(q.z-z>5.0)continue
   const taper=fade*(1-T.MathUtils.smoothstep(q.z-z,2.1,5))
   if(k===3||k===11){
    if(q!==trail.at(-1)&&Math.floor(-q.z*2)%5)continue
    for(let j=0;j<26;j++){
     const a=j*.242,r=.6+age*2.9
     dab(q.x+r*sin(a),.99+.022*sin(j),q.z+r*cos(a)-2.1,.11*r*fade,.026,.056,j%3?ink:'#fff6cc',0,a)
    }
   }else if(k===8){
    for(let j=-1;j<=1;j++){
     const u=q.x+j*.32+sin(seed)*.42,v=q.z-2.5,g=min(1,age*3)*taper
     dab(u,height(u,v)+g*.84,v,.063,g*1.2,.065,0x92ae41,0,0,j*.39)
     dab(u-j*.62*g,height(u,v)+g*1.94,v,.12*g,.42*g,.1,0xffdf62,0,0,j*.39)
    }
   }else if(k===10){
    for(const side of [-1,1])for(let j=0;j<4;j++){
     const a=age*6+j*.21,u=q.x+side*(1.28+.39*sin(a)+age*.8)
     dab(u,q.y+age*.85+.33*cos(a)+j*.054,q.z-.16,.023*taper,.016*taper,.24*taper,[ink,0xffef83,0x5e9cde,0xfff6ca][j],.23*sin(a),-side*.37*cos(a))
    }
   }else if(k===0||k===2||k===5||k===6){
    for(let j=0;j<3;j++){
     const a=seed+j*53,r=1.1+age*2
     dab(q.x+r*sin(a)+age,q.y+(k===2?3-age*3:-1.55+age*2.4)+cos(a),q.z-2.2+cos(a),.05*taper,.013,.108*taper,j===0?'#fff5ca':ink,a+t*4,t+a,age*4)
    }
   }
  }
  if(i===1&&touch>.02)for(let j=0;j<17;j++){
   const a=j*4.82,tick=t*2+a,u=x+sin(a)*4.6+sin(tick),v=y-1.9+touch*(1.6+sin(tick)),w=z-1.5-j*.62
   for(const side of [-1,1]){
    const flap=.77+.67*sin(t*17+j)
    dab(u+side*.15*cos(flap),v+.15*sin(flap),w,.19*touch,.024,.13*touch,j%2?0xffde68:0xd6b9ff,0,0,side*flap)
    dab(u+side*.09*cos(flap),v+.09*sin(flap),w+.15,.125*touch,.018,.085*touch,0x704abd,0,0,side*flap)
   }
  }
  dabs.count=count;dabs.visible=count>0
  if(count){dabs.instanceMatrix.needsUpdate=true;dabs.instanceColor.needsUpdate=true}
  return touch
 }
}

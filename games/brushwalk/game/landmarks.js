import {sway} from './wind.js'
import {house,crows} from './arles.js'
import {sower} from './sower.js'
import {harvest} from './harvest.js'
import {cafe} from './cafe.js'
import {bouquet} from './bouquet.js'
import {almond} from './almond.js'
import {quay} from './quay.js'
import {span,route} from './journey.js'

// Paint the landmarks in local space once. Their anchors stay fixed on the
// road, including when the next settlement is already visible in the distance.
export function landmarks(T,scene,height){
 const stone=0xb69065,oak=0x834326,honey=0xe0a134,sun=0xffdf6a,iron=0x35405a
 const parts=[]
 function box(c,x,y,z,w,h,d,a=0){
  parts.push({c,x,y,z,w,h,d,a})
 }
 function beam(c,x,y,u,v,z,w){
  box(c,(x+u)/2,(y+v)/2,z,Math.hypot(u-x,v-y),w,w,Math.atan2(v-y,u-x))
 }
 function bridge(){
  box(oak,0,1.9,0,37,.5,4.6)
  for(let i=-46;i<=46;i++)box(i%2?honey:stone,i*.4,2.18,0,.38,.11,4.5)
  for(const sign of [-1,1]){
   const x=12*sign
   box(stone,x,.27,0,2.5,3,5.3)
   box(oak,x,1.65,0,2.8,.25,5.6)
   box(honey,x,11.05,0,.56,.54,5.2)
   for(const z of [-2.1,2.1]){
    box(honey,x,6.45,z,.54,9.2,.48)
    box(sun,x-.19,6.45,z+.25,.09,9.2,.03)
    beam(oak,x,11,sign*16,2.15,z,.32)
    beam(honey,x,7,x+sign*3.3,2.15,z,.29)
    beam(sun,sign*3,10.6,sign*18,11.55,z,.49)
    beam(iron,sign*3,10.57,sign*5.3,2.05,z,.057)
    beam(iron,x,10.9,sign*6.7,2.2,z,.065)
    for(let i=0;i<=18;i++)box(oak,i*sign,2.47,z,.095,.59,.095)
    box(honey,sign*9,2.77,z,18,.105,.12)
   }
  }
 }
 const unit=new T.BoxGeometry(),dummy=new T.Object3D()
 bridge()
 const crossing=new T.Group()
 const mesh=new T.InstancedMesh(unit,new T.MeshLambertMaterial(),parts.length)
 parts.forEach(({c,x,y,z,w,h,d,a},i)=>{
  dummy.position.set(x,y,z);dummy.rotation.z=a;dummy.scale.set(w,h,d);dummy.updateMatrix()
  mesh.setMatrixAt(i,dummy.matrix);mesh.setColorAt(i,new T.Color(c))
 })
 crossing.add(mesh)
 const clock={value:0}
 const features=[
  ['house',house(T),0,0,28],
  ['crows',crows(T,height,span*route.findIndex(p=>p.id==='crows')),0,0,0],
  ['sower',sower(T),11,0,24],
  ['harvest',harvest(T),0,0,26],
  ['cafe',cafe(T),0,0,28],
  ['bridge',crossing,0,0,30],
  ['flowers',bouquet(T),11,2.65,30],
  ['almond',almond(T),0,0,28],
  ['river',quay(T),0,0,27]
 ].map(([id,obj,x,y,ahead])=>{
  if(id==='almond')sway(obj.children[0].material,clock,4,24,.35)
  if(id==='house')sway(obj.children.find(m=>m.isInstancedMesh).material,clock,4,9,.22,true)
  if(id==='harvest'){
   const straw=obj.getObjectByName('Rows of bound wheat')
   straw.material=straw.material.clone()
   sway(straw.material,clock,1.5,5,.13)
  }
  if(id==='flowers'){
   sway(obj.children[0].material,clock,5,15,.3)
   obj.rotation.y=-.28
   const plinth=new T.Mesh(new T.CylinderGeometry(3.15,4.5,4,32),new T.MeshLambertMaterial({color:0xba8c35}))
   plinth.position.y=-2.02
   obj.add(plinth)
  }
  scene.add(obj)
  obj.position.set(x,y,0)
  return {obj,anchor:span*route.findIndex(p=>p.id===id)+ahead}
 })
 const length=route.length*span
 return (d,t)=>{
  clock.value=t
  for(const {obj,anchor} of features){
   const lap=Math.round((d-anchor)/length)
   obj.position.z=-anchor-lap*length
   const ahead=-obj.position.z-d
   obj.visible=ahead<238&&ahead>-135
   if(obj.visible)obj.userData.animate?.(t,obj.name==="crowField"?ahead:undefined)
  }
  return 1-T.MathUtils.smootherstep(Math.abs(d+crossing.position.z-3),8,39)
 }
}

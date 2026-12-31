import {craft} from '../folio-workshop/craft.mjs'
export function create(THREE){
 return craft(THREE,{size:6.46,center:2.4,angle:-.67,elevation:.3,bg:['#266477','#070e24']},({T,root,group,mesh,mat,ball,box,cyl,rod,ring,tube,lathe,surface,leaf,gold,brass,ink,ivory,n,pivot,light,plank,rivets,wheel,wood,oak,red,jade,steel,blue,lamp,sin,cos,PI,abs,R})=>{
 const hull=mat(0xe05221,.29,.37),window=mat(0x062942,.65,.115),aqua=mat(0x60ebee,.19,.21,{emissive:0x18ccee})
 const sub=group(root,0,2.49,0)
 ball(sub,hull,0,0,0,1.49,1.41,2.09,56)
 for(const z of [-1.22,-.68,.66]){
 const r=1.465*Math.sqrt(1-z*z/4.369)
 ring(sub,brass,0,0,z,r,.078,true)
 }
 cyl(sub,ink,0,.04,1.69,1,.43,1,56).rotation.x=PI/2
 ball(sub,window,0,0,1.856,.906,.906,.56)
 for(const r of [.839,1])ring(sub,gold,0,.02,1.912,r,.043,true)
 rivets(sub,0,.02,1.94,.92,24)
 for(const i of [-1,1]){
 tube(sub,steel,[[i*.91,-.42,1.86],[i*.88,-.96,2.28],[i*.66,-1.64,1.94],[i*.66,-1.64,-1.67],[i*.76,-1.17,-1.93]],.093)
 for(const z of [-1,.88])rod(sub,brass,[i*.65,-1.6,z],[i*.8,-.88,z],.088)
 box(sub,ink,i*1.36,0,-.1,.47,.68,1.92,.189)
 n(8,k=>box(sub,steel,i*1.61,.028,k*.18-.74,.052,.476,.058))
 for(const y of [-.34,.34])tube(sub,gold,[[i*1.04,y,1.13],[i*1.77,y*.9,.54],[i*1.77,y*.9,-.87],[i*1.03,y,-1.32]],.04)
 cyl(sub,brass,i*1.21,.71,.98,.226,.352).rotation.x=PI/2
 ball(sub,lamp,i*1.21,.71,1.163,.189,.189,.082)
 }
 lathe(sub,steel,0,1.16,-.24,[[.62,0],[.61,.21],[.52,.26],[.52,.43],[.69,.47],[.69,.58],[0,.58]])
 ring(sub,gold,0,1.76,-.24,.572,.041)
 tube(sub,ink,[[0,1.77,-.24],[0,2.21,-.24],[0,2.36,.11]],.142)
 cyl(sub,aqua,0,2.36,.11,.154,.092).rotation.x=PI/2
 const prop=group(sub,0,0,-2.24)
 ring(sub,ink,0,0,-2.28,.968,.097,true)
 n(6,(i,a,u,v)=>{const q=group(prop);q.rotation.z=a;ball(q,gold,0,.487,0,.208,.43,.07).rotation.y=.63})
 cyl(prop,brass,0,0,0,.24,.71).rotation.x=PI/2
 const arm=group(sub,-1.13,-.65,.76)
 const elbow=group(arm,0,0,1.26),wrist=group(elbow,0,0,1.15)
 for(const q of [arm,elbow]){
 cyl(q,steel,0,0,0,.229,.501).rotation.z=PI/2
 box(q,hull,0,0,.58,.32,.31,1.15)
 for(const s of [-1,1])rod(q,ink,[s*.18,0,0],[s*.18,0,1.12],.047)
 }
 ball(wrist,ink,0,0,0,.217)
 const pincers=[]
 for(const s of [-1,1]){
 const f=group(wrist);pincers.push([f,s])
 tube(f,gold,[[0,0,0],[s*.27,0,.16],[s*.31,0,.54],[s*.07,0,.84]],.079)
 }
 let a=0
 return(t,q,dt)=>{
 sub.position.y=2.44+.14*sin(t*1.14);sub.rotation.z=.041*sin(t)
 prop.rotation.z=a+=dt*(2+q*8)
 arm.rotation.y=-1.04+.73*q;arm.rotation.x=.53-.34*q
 elbow.rotation.y=1.78-1.42*q
 pincers.forEach(([f,s])=>f.rotation.y=q*s*.44)
 }
 })
}

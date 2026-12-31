import {craft} from '../folio-workshop/craft.mjs'
export function create(THREE){
 return craft(THREE,{size:6.2,center:2.73,angle:.18,elevation:.13,bg:['#176e76','#101531']},({T,root,group,mesh,mat,ball,box,cyl,rod,ring,tube,lathe,surface,leaf,gold,brass,ink,ivory,n,pivot,light,plank,rivets,wheel,wood,oak,red,jade,steel,blue,lamp,sin,cos,PI,abs,R})=>{
 const animal=group(root,-.38,2.44,0),shell=mat(0xffffff,.29,.27,{vertexColors:true}),rust=new T.Color(0x962d1c),pearl=new T.Color(0xffe7af)
 function spiral(u,v){
 const a=u*4.7*PI-4.7*PI-.31,r=1.54*Math.exp((u-1)*2.69),b=v*2*PI
 return [(r+.54*r*cos(b))*cos(a),(r+.54*r*cos(b))*sin(a),.72*r*sin(b)]
 }
 surface(animal,shell,365,62,(u,v)=>{
 const w=sin(271*u+4.8*cos(v*PI*2)+sin(u*103))
 const pigment=Math.max(0,Math.min(1,w*3+.18))*Math.max(0,cos(v*PI*2)*.45+.55)
 return [...spiral(u,v),pearl.clone().lerp(rust,pigment)]
 })
 tube(animal,gold,Array.from({length:65},(_,i)=>spiral(1,i/65)),.059,true)
 for(const v of [.21,.79])tube(animal,gold,Array.from({length:110},(_,i)=>spiral(.46+i*.54/109,v)),.022)
 n(45,i=>{const a=spiral(.73+.26*i/45,.19);ball(animal,gold,...a,.045,.045,.045,10)})
 const head=group(animal,1.42,-.61,0)
 ball(head,ivory,.09,-.18,0,.808,.709,1.034)
 for(const s of [-1,1]){
 ball(head,brass,.14,-.21,s*.971,.329,.309,.169)
 ball(head,ink,.14,-.21,s*1.096,.236,.216,.114)
 ball(head,ivory,.17,-.14,s*1.194,.058)
 }
 const arms=[]
 n(23,(i,a,u,v)=>{
 const arm=group(head,.33,-.42+.31*u,v*.75)
 tube(arm,i%3?ivory:gold,[[0,0,0],[.32,-.17,.16*v],[.81,-.18+u*.36,v*.27],[1.26+.25*v,u*.65,v*.58],[1.47+.15*v,.28+.64*u,v*.68]],.055)
 arms.push(arm)
 })
 return(t,q)=>{animal.position.y=2.72+.11*sin(t);animal.rotation.z=.076*sin(t*.88);arms.forEach((arm,i)=>{arm.scale.x=.32+.69*q;arm.rotation.y=.21*sin(i+t*2);arm.rotation.z=-.73+.57*q+.21*sin(t*2+i)})}
 })
}

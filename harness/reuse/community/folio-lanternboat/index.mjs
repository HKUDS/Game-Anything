import {craft} from '../folio-workshop/craft.mjs'
export function create(THREE){
 return craft(THREE,{angle:.58,elevation:.46,size:6.38,center:1.51,bg:['#e1b784','#214448']},({T,root,group,mesh,mat,ball,box,cyl,rod,ring,tube,lathe,surface,leaf,gold,brass,ink,ivory,n,pivot,light,plank,rivets,wheel,wood,oak,red,jade,steel,blue,lamp,sin,cos,PI,abs,R})=>{
const water=mat(0x216866,.32,.27),pink=mat(0xed7892)
cyl(root,water,0,.22,0,3.74,.36,3.63,72)
ring(root,brass,0,.134,0,3.694,.067)
n(18,(i,a,u,v)=>{
 const g=pivot(root,3.12*u,.42,3.12*v,a)
 if(abs(v)<.27)return
 mesh(g,new T.CylinderGeometry(.451,.421,.04,32,1,false,.41,5.6),0x528447)
 if(i%3===0)n(9,(j,b,x,z)=>{const f=pivot(g,0,0,0,b);ball(f,pink,0,.263,.14,.093,.221,.088).rotation.x=.53})
})
const boat=group(root,0,.487,0)
n(18,i=>{
 const x=(i-8.5)*.27,w=1.52-.193*x*x
 box(boat,oak,x,.224+.04*x*x,0,.276,.261,w)
 for(let s of [-1,1])box(boat,wood,x,.387+.06*x*x,s*w*.474,.282,.412,.089)
})
for(let x of [-1.35,-.62,.11,.84]){
 mesh(boat,new T.CylinderGeometry(.828,.828,.749,19,1,true,0,PI),blue,x,.634,0).rotation.z=PI/2
 mesh(boat,new T.TorusGeometry(.838,.039,8,32,PI),brass,x-.36,.638,0).rotation.y=PI/2
}
for(let x of [-1.711,1.218]){
 cyl(boat,wood,x,.836,0,.039,1.17)
 ball(boat,red,x,1.594,0,.214,.282,.224)
 n(6,i=>ring(boat,gold,x,1.411+.072*i,0,.22-.009*(i-2.5)**2,.012))
 light(boat,x,1.361,0,1.47)
}
const oar=group(boat,1.623,.761,.47)
rod(oar,oak,[0,.71,-.41],[0,-.71,1.53],.048);box(oar,wood,0,-.648,1.43,.29,.113,.72).rotation.x=.55
return(t,q)=>{boat.position.x=.392*q*sin(t*.81);boat.rotation.z=.035*sin(t*2);oar.rotation.y=q*.62*sin(t*3);oar.rotation.x=q*.162*cos(t*3)}
 })
}

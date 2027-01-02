import {craft} from '../folio-workshop/craft.mjs'
export function create(THREE){
 return craft(THREE,{angle:.33,elevation:.24,size:6.9,center:2.62,bg:['#fad18e','#823e5c']},({T,root,group,mesh,mat,ball,box,cyl,rod,ring,tube,lathe,surface,leaf,gold,brass,ink,ivory,n,pivot,light,plank,rivets,wheel,wood,oak,red,jade,steel,blue,lamp,sin,cos,PI,abs,R})=>{
const sugar=mat(0xffa78f,.15,.4),roof=mat(0xa11a41,.3,.32)
const hub=group(root),ponies=[]
lathe(root,roof,0,0,0,[[0,0],[2.62,0],[2.72,.12],[2.6,.19],[2.61,.38],[2.69,.43],[0,.43]])
ring(root,gold,0,.31,0,2.62,.056)
cyl(hub,oak,0,.5,0,2.65,.16)
cyl(hub,jade,0,2.25,0,.63,3.42,.71,10)
n(10,(i,a,u,v)=>{
 const z=pivot(hub,0,0,0,a)
 cyl(z,gold,0,2.19,.69,.047,3.3)
 ball(z,i%2?red:ivory,.19,2,.58,.158,.71,.14)
})
n(8,(i,a,u,v)=>{
 const z=pivot(hub,1.81*u,0,1.81*v,a)
 cyl(z,brass,0,2.17,0,.05,3.2)
 const pony=group(z,0,1.84,0),c=[ivory,sugar,jade,ivory][i%4]
 ponies.push(pony)
 ball(pony,c,0,0,0,.51,.264,.221)
 ball(pony,c,.34,.27,0,.17,.4,.16).rotation.z=-.42
 ball(pony,c,.55,.55,0,.266,.154,.163).rotation.z=-.33
 ball(pony,roof,0,.2,0,.287,.106,.236)
 n(6,j=>ball(pony,oak,.17+.046*j,.12+j*.104,0,.113,.132,.118,12))
 tube(pony,oak,[[-.35,.12,0],[-.63,.04,0],[-.77,-.26,0],[-.98,-.43,0]],.082)
 for(const s of [-1,1]){
 ball(pony,ink,.56,.585,s*.152,.028)
 cyl(pony,c,.44,.737,s*.095,.009,.193,.063,8)
 tube(pony,gold,[[.69,.425,.093*s],[.51,.5,.17*s],[-.1,.21,.21*s]],.017)
 for(const b of [-1,1]){
 let h=.29*b,x=h+b*.177,y=-.48+s*b*.14
 tube(pony,c,[[h,-.1,.127*s],[x,y,.13*s],[x-.06,y-.24,.134*s]],.068)
 cyl(pony,ink,x-.06,y-.24,.134*s,.074,.09,.085,10)
 }
 }
})
n(20,(i,a,u,v)=>{
 const canopy=mesh(hub,new T.CylinderGeometry(.27,2.89,1.1,4,1,true,a,PI/10),i%2?roof:ivory,0,4.31,0)
 rod(hub,gold,[0,4.99,0],[u*2.9,3.765,v*2.9],.032)
 const b=pivot(hub,2.82*u,3.73,2.82*v,a)
 ball(b,roof,0,0,0,.49,.264,.107)
 ball(b,lamp,0,0,.114,.09)
})
ring(hub,gold,0,3.78,0,2.88,.07);ball(hub,gold,0,4.99,0,.244)
cyl(hub,gold,0,5.29,0,.027,.69)
box(hub,roof,.36,5.48,0,.715,.28,.039)
return(t,q,dt)=>{hub.rotation.y+=dt*q*.56;ponies.forEach((p,i)=>p.position.y=1.97+.41*sin(i*2.3+hub.rotation.y*5))}
 })
}

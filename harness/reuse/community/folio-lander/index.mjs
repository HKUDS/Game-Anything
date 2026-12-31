import {craft} from '../folio-workshop/craft.mjs'
export function create(THREE){
 return craft(THREE,{angle:.61,elevation:.31,size:8.54,center:3.06,bg:['#3e465f','#090c18']},({T,root,group,mesh,mat,ball,box,cyl,rod,ring,tube,lathe,surface,leaf,gold,brass,ink,ivory,n,pivot,light,plank,rivets,wheel,wood,oak,red,jade,steel,blue,lamp,sin,cos,PI,abs,R})=>{
const foil=mat(0xcf8131,.61,.35),alu=mat(0xc7cfda,.57,.32)
const vehicle=group(root)
cyl(root,0x575363,0,.013,0,3.61,.14,3.67,64)
n(76,(i,a,u,v)=>{let r=R()*2.38+1;ball(root,0x777484,u*r,.09,v*r,.05+.12*R(),.09,.13,9)})
cyl(vehicle,foil,0,1.94,0,1.46,1.27,1.51,8)
cyl(vehicle,ink,0,2.619,0,1.49,.12,1.49,8)
lathe(vehicle,steel,0,0,0,[[.65,.78],[.52,1.13],[.34,1.25],[.37,1.53]])
const flame=ball(vehicle,lamp,0,.71,0,.488,.45,.49),fire=light(vehicle,0,.8,0)
n(4,(i,a,u,v)=>{
 const z=pivot(vehicle,0,0,0,a)
 cyl(z,foil,0,.245,2.82,.306,.125,.465)
 rod(z,alu,[0,2.43,1.34],[0,.28,2.82],.105)
 for(let s of [-1,1]){
 rod(z,steel,[s*.83,1.56,1.1],[0,.68,2.56],.055)
 box(z,foil,s*.44,2,1.34,.8,1.03,.22).rotation.y=s*PI/8
 }
 box(z,ink,0,3.645,.975,.74,.87,.42)
 n(4,j=>cyl(z,steel,(j%2-.5)*.31,3.43+Math.floor(j/2)*.37,1.24,.156,.32,.069).rotation.x=PI/2)
})
cyl(vehicle,alu,0,3.45,0,1,1.64,1.21,8)
ball(vehicle,ivory,0,4.22,0,1,.32,1)
n(8,(i,a,u,v)=>box(pivot(vehicle,u*1.04,4.018,v*1.04,a),blue,0,0,0,.69,.388,.09))
for(const s of [-1,1])rod(vehicle,alu,[s*.28,.28,2.86],[s*.28,2.72,1.46],.036)
n(9,i=>rod(vehicle,alu,[-.28,.35+i*.27,2.81-i*.157],[.28,.35+i*.27,2.81-i*.157],.032))
cyl(vehicle,steel,0,4.84,0,.055,.95)
const dish=group(vehicle,0,5.24,0)
lathe(dish,ivory,0,0,0,[[0,0],[.29,.044],[.55,.152],[.83,.41]])
n(3,(i,a,u,v)=>rod(dish,ink,[u*.78,.38,v*.78],[0,.79,0],.022))
ball(dish,gold,0,.81,0,.092)
return(t,q)=>{dish.rotation.order='YXZ';dish.rotation.x=1.16;dish.rotation.y=t*.47;vehicle.position.y=q*(.69+.09*sin(t*3));flame.scale.y=.01+q*(.89+.13*sin(t*44));fire.intensity=13*q;flame.visible=q>.01}
 })
}

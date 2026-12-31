import {craft} from '../folio-workshop/craft.mjs'
export function create(THREE){
 return craft(THREE,{angle:-.52,elevation:.44,size:6.8,center:1.53,bg:['#94d0c3','#235065']},({T,root,group,mesh,mat,ball,box,cyl,rod,ring,tube,lathe,surface,leaf,gold,brass,ink,ivory,n,pivot,light,plank,rivets,wheel,wood,oak,red,jade,steel,blue,lamp,sin,cos,PI,abs,R})=>{
const coral=mat(0xe65a37,.14,.27),sand=mat(0xe7c089)
cyl(root,sand,0,.196,0,3.16,.36,3.29)
n(41,(i,a,u,v)=>ball(root,i%3?oak:ivory,2.93*u,.391,2.93*v,.12+R()*.177,.1,.17,11))
n(5,i=>{const g=pivot(root,2.4-i*1.26,.37,-1.57,i)
 n(4,j=>tube(g,j%2?jade:coral,[[0,0,0],[.166*j,.53,.08],[.243*j,.794+R()*.51,.25]],.077))})
const shell=group(root,0,1.879,-.3)
n(40,i=>{
 let a=i*.311,r=1.317*Math.exp(-i*.059)
 ball(shell,i%3?ivory:oak,cos(a)*r,sin(a)*r,-.021*i,.823*r,.792*r,.89*r)
})
const crab=group(root,0,1.133,.885)
ball(crab,coral,0,0,0,1.02,.596,.763)
const claws=[]
for(let s of [-1,1]){
 rod(crab,coral,[s*.38,.28,.381],[s*.514,.88,.71],.109)
 ball(crab,ivory,.514*s,.92,.731,.206);ball(crab,ink,.514*s,.943,.901,.11)
 n(3,i=>{let z=.228-i*.412;let pts=[[s*.73,0,z],[s*(1.368+i*.11),.19,z],[s*1.95,-.691,z-.39]]
 tube(crab,coral,pts,.113);ball(crab,oak,...pts[1],.146)})
 const g=group(crab,s*.761,-.137,.4)
 rod(g,coral,[0,0,0],[.557*s,.183,.817],.152)
 ball(g,coral,.564*s,.243,.94,.413,.389,.354)
 for(let j of [-1,1]){const b=ball(g,coral,.564*s,.243+j*.159,1.342,.212,.138,.334);claws.push([b,j])}
}
return(t,q)=>{crab.position.z=.429+q*.71;claws.forEach(([b,j])=>b.rotation.x=j*q*.49*sin(t*7))}
 })
}

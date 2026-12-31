import {craft} from '../folio-workshop/craft.mjs'
export function create(THREE){
 return craft(THREE,{angle:1.01,elevation:.29,size:7.39,center:2.41,bg:['#7fced3','#1e4463']},({T,root,group,mesh,mat,ball,box,cyl,rod,ring,tube,lathe,surface,leaf,gold,brass,ink,ivory,n,pivot,light,plank,rivets,wheel,wood,oak,red,jade,steel,blue,lamp,sin,cos,PI,abs,R})=>{
const yellow=mat(0xfda81e),mint=mat(0x259397)
cyl(root,mint,0,.176,0,2.96,.353,3.056)
n(37,(i,a,u,v)=>ball(root,i%2?oak:ivory,2.74*u,.429,2.74*v,.177,.124,.238,11))
n(9,(i,a,u,v)=>{const g=pivot(root,2.324*u,.404,2.324*v,a);n(4,j=>tube(g,j%2?jade:mint,[[.09*j,0,0],[.15*j,.28,.119],[.227*j,.492+R()*.458,.249]],.068))})
const fish=group(root,0,2.997,0),belly=group(fish)
ball(belly,yellow,0,0,0,1.64,1.247,1.269)
ball(belly,ivory,0,-.422,0,1.436,.891,1.148)
n(96,i=>{
 let v=(i+.5)/48-1,r=Math.sqrt(1-v*v),u=cos(i*2.4)*r,w=sin(i*2.4)*r
 if(u>.54||u<-.86)return
 rod(belly,v<-.32?ivory:oak,[u*1.59,v*1.20,w*1.22],[u*1.99,v*1.526,w*1.54],.107,.006,9)
})
for(let s of [-1,1]){
 ball(belly,ink,1.187,.39,s*.799,.267)
 ball(belly,ivory,1.314,.491,s*.994,.073)
 ball(belly,red,1.176,-.061,s*.871,.149,.09,.128)
 ball(belly,mint,-.083,-.042,s*1.368,.518,.09,.31)
}
ring(belly,red,1.61,-.071,0,.166,.061,true).rotation.y=PI/2
const tail=group(belly,-1.401,0,0)
n(7,i=>{let f=group(tail);f.rotation.z=-.71+i*.237;ball(f,i%2?mint:jade,-.53,0,0,.587,.163,.1)})
return(t,q)=>{belly.scale.set(1+.09*q,1+.63*q,1+.61*q);tail.rotation.y=sin(t*5)*.531;fish.position.y=2.997+.141*sin(t*3)}
 })
}

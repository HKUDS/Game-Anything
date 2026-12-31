import {craft} from '../folio-workshop/craft.mjs'
export function create(THREE){
 return craft(THREE,{angle:-.44,elevation:.13,size:7.81,center:3.12,bg:['#a89869','#31413a']},({T,root,group,mesh,mat,ball,box,cyl,rod,ring,tube,lathe,surface,leaf,gold,brass,ink,ivory,n,pivot,light,plank,rivets,wheel,wood,oak,red,jade,steel,blue,lamp,sin,cos,PI,abs,R})=>{
box(root,wood,0,3.86,0,3.23,2.933,1.3)
n(15,i=>box(root,oak,-1.477+i*.21,3.879,.678,.196,2.772,.135))
for(let s of [-1,1]){
 box(root,wood,s*.931,5.684,0,2.48,.229,1.84).rotation.z=-s*.587
 for(let i=0;i<6;i++)ball(root,jade,s*1.458,2.74+i*.431,.81,.136,.346,.101).rotation.z=s*(i%2?-.57:.57)
 const chain=group(root,s*1.051,2.44,0)
 cyl(chain,brass,0,-.84,0,.023,1.73)
 ball(chain,wood,0,-1.863,0,.184,.478,.181)
 n(5,i=>ring(chain,brass,0,-2.133+i*.122,0,.144,.027))
}
cyl(root,ivory,0,3.649,.83,1.016,.216).rotation.x=PI/2
ring(root,gold,0,3.649,.982,.983,.068,true)
n(12,(i,a,u,v)=>box(root,ink,.799*u,3.649+.799*v,.963,.074,.195,.082).rotation.z=-a)
const hand=group(root,0,3.649,1.046)
box(hand,ink,0,.325,0,.064,.781,.069)
rod(root,ink,[0,3.649,1.031],[-.433,3.89,1.03],.052)
ball(root,gold,0,3.649,1.081,.087)
const pend=group(root,0,2.428,0)
cyl(pend,brass,0,-.81,0,.038,1.67)
ball(pend,gold,0,-1.659,0,.37,.37,.149)
box(root,ink,0,5.105,.763,.867,.778,.074)
const bird=group(root,0,5.046,.249)
ball(bird,red,0,0,0,.248,.218,.374);ball(bird,ivory,0,.149,.193,.193)
rod(bird,gold,[0,.123,.309],[0,.119,.578],.083,.005)
for(let s of [-1,1])ball(bird,ink,s*.111,.189,.353,.036)
return(t,q)=>{bird.position.z=.19+q*1.096;bird.rotation.x=q*.164*sin(11*t);pend.rotation.z=.33*sin(t*3.14);hand.rotation.z=-1.42*(1-q)}
 })
}

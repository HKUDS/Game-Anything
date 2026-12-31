import {craft} from '../folio-workshop/craft.mjs'
export function create(THREE){
 return craft(THREE,{angle:.52,elevation:.23,size:6.5,center:2.61,bg:['#b5ccc6','#39425a']},({T,root,group,mesh,mat,ball,box,cyl,rod,ring,tube,lathe,surface,leaf,gold,brass,ink,ivory,n,pivot,light,plank,rivets,wheel,wood,oak,red,jade,steel,blue,lamp,sin,cos,PI,abs,R})=>{
cyl(root,red,0,.173,0,1.78,.346);ring(root,gold,0,.264,0,1.784,.041)
const torso=group(root,0,1.84,0)
cyl(torso,blue,0,.686,0,.688,1.38,.602)
cyl(torso,ink,0,.167,0,.634,.218)
box(torso,gold,0,.193,.609,.276,.21,.076)
n(4,i=>{let y=.49+i*.227;for(let s of [-1,1])ball(torso,gold,.293*s,y,.599,.061);rod(torso,gold,[-.29,y,.597],[.29,y,.597],.021)})
ball(torso,0xf1b37d,0,1.989,0,.717,.728,.719)
for(let s of [-1,1]){
 ball(torso,ink,s*.241,2.017,.681,.061,.121,.054)
 ball(torso,ink,s*.143,1.773,.73,.19,.088,.055).rotation.z=s*.29
}
ball(torso,red,0,1.89,.75,.116)
cyl(torso,red,0,2.938,0,.765,.966,.714)
cyl(torso,ink,0,2.457,.16,.846,.105)
for(let y of [2.56,3.37])ring(torso,gold,0,y,0,.761,.042)
ball(torso,gold,0,2.937,.75,.194,.217,.071)
cyl(torso,red,0,.056,1.153,.742,.791)
cyl(torso,ivory,0,.462,1.153,.734,.061)
for(let y of [-.33,.436])ring(torso,gold,0,y,1.153,.749,.049)
n(18,(i,a,u,v)=>rod(torso,ivory,[.756*u,i%2?.436:-.33,1.153+.756*v],[.756*sin(a+PI/9),i%2?-.33:.436,1.153+.756*cos(a+PI/9)],.022))
const limbs=[]
for(let s of [-1,1]){
 const leg=group(torso,s*.317,0,0),arm=group(torso,.812*s,1.111,0)
 limbs.push({leg,arm,s})
 cyl(leg,ivory,0,-.63,0,.214,1.18);cyl(leg,ink,0,-.974,0,.236,.48);ball(leg,ink,0,-1.284,.147,.248,.199,.421)
 ball(arm,gold,0,0,0,.281)
 rod(arm,blue,[0,0,0],[s*.051,-.43,.739],.223)
 ball(arm,ivory,s*.051,-.43,.74,.198)
 rod(arm,wood,[s*.051,-.43,.74],[-s*.46,-.52,1.41],.045)
 ball(arm,gold,-s*.46,-.52,1.41,.103)
}
const key=group(torso,0,.84,-1.21);rod(key,brass,[0,0,.62],[0,0,0],.089)
for(let s of [-1,1])ring(key,gold,s*.31,0,0,.277,.064,true)
return(t,q,dt)=>{key.rotation.z+=dt*q;limbs.forEach(({s,leg,arm})=>{leg.rotation.x=q*s*sin(9*t)*.46;arm.rotation.x=-.169+q*.174*s*sin(9*t)})}
 })
}

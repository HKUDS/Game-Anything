import {craft} from '../folio-workshop/craft.mjs'
export function create(THREE){
 return craft(THREE,{angle:.45,elevation:.19,size:6.99,center:2.7,bg:['#8d5380','#19162c']},({T,root,group,mesh,mat,ball,box,cyl,rod,ring,tube,lathe,surface,leaf,gold,brass,ink,ivory,n,pivot,light,plank,rivets,wheel,wood,oak,red,jade,steel,blue,lamp,sin,cos,PI,abs,R})=>{
const cherry=mat(0x722338,.34,.29),cyan=mat(0x68ebcf,.19,.19,{emissive:0x1b8e88})
box(root,ink,0,.27,0,3.89,.53,2.23,.194)
box(root,cherry,0,1.97,0,3.58,3.42,2.01,.119)
cyl(root,cherry,0,3.61,0,1.785,1.98).rotation.x=PI/2
for(let i=0;i<4;i++){
 let r=1.759-i*.129,c=[gold,cyan,gold,lamp][i]
 mesh(root,new T.TorusGeometry(r,.072,9,56,PI),c,0,3.604,1.02)
 for(let s of [-1,1])cyl(root,c,s*r,2.02,1.02,.071,3.176)
}
cyl(root,ink,0,3.62,1.065,1.246,.126).rotation.x=PI/2
const disc=group(root,0,3.62,1.161)
n(7,i=>ring(disc,steel,0,0,0,.47+i*.104,.009,true))
cyl(disc,red,0,0,0,.434,.089).rotation.x=PI/2
ball(disc,gold,0,0,.04,.094)
ball(disc,ivory,.19,.193,.049,.061)
box(root,brass,0,2.75,1.198,2.76,.81,.278,.089)
n(11,i=>{let x=-1.14+i*.227;box(root,i%3?ivory:red,x,2.598,1.362,.185,.327,.126);box(root,ink,x,2.964,1.362,.161,.121,.06)})
box(root,ink,0,1.425,1.052,2.633,1.764,.12)
for(let s of [-1,1])n(10,i=>{
 let x=i*.27-1.215
 rod(root,gold,[x,Math.max(.6,.62-s*x),1.127],[Math.max(-1.2,Math.min(1.2,x+1.6*s)),Math.min(2.29,2.27-s*x),1.127],.021)
})
ring(root,gold,0,1.34,1.168,.49,.064,true)
ball(root,cyan,0,1.34,1.177,.359,.359,.115)
const arm=group(root,1.03,3.31,1.264)
tube(arm,brass,[[0,0,0],[.06,.57,0],[-.19,1.07,0]],.044)
box(arm,ivory,-.19,1.07,0,.22,.199,.14)
return(t,q,dt)=>{disc.rotation.z-=q*dt*4;arm.rotation.z=q*.41;cyan.emissiveIntensity=.66+q*(1.53+sin(t*6))}
 })
}

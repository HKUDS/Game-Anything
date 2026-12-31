import {craft} from '../folio-workshop/craft.mjs'
export function create(THREE){
 return craft(THREE,{angle:.62,elevation:.36,size:7.96,center:2.42,bg:['#a1c6c9','#35485b']},({T,root,group,mesh,mat,ball,box,cyl,rod,ring,tube,lathe,surface,leaf,gold,brass,ink,ivory,n,pivot,light,plank,rivets,wheel,wood,oak,red,jade,steel,blue,lamp,sin,cos,PI,abs,R})=>{
const yellow=mat(0xe28b22,.36,.347),sea=mat(0x176977,.39,.264)
box(root,sea,0,.142,0,7.611,.281,5.17)
box(root,0x777272,0,.418,-.637,7.59,.382,3.891)
function load(p,x,y,z,c){
 const b=group(p,x,y,z)
 box(b,c,0,0,0,1.853,.883,.918)
 for(let s of [-1,1]){
 for(let k of [-1,1])plank(b,steel,0,k*.412,s*.454,1.86,.046,.041)
 n(12,i=>plank(b,c,-.843+i*.151,0,s*.473,.051,.754,.045))
 for(let k of [-1,1])cyl(b,steel,s*.936,0,k*.244,.027,.832)
 }
 return b
}
for(let i=0;i<3;i++)load(root,-2.121+i*2.12,1.059,-1.861,[red,jade,blue][i])
load(root,-2.121,1.969,-1.861,blue)
for(let s of [-1,1]){
 const x=s*2.976
 box(root,ink,x,.711,-.153,.484,.188,2.687)
 for(let j of [-1,1]){
 rod(root,yellow,[x,.819,j*1.023],[x,4.76,j*.389],.121)
 rod(root,yellow,[x,.819,j*1.023],[x,4.76,-j*.389],.039)
 box(root,yellow,0,4.779,j*.452,7.453,.244,.161)
 }
}
n(18,i=>rod(root,yellow,[-3.71+i*.411,4.89,-.452],[-3.3+i*.411,4.89,.452],.042))
box(root,yellow,2.156,4.242,0,.839,.938,.928)
box(root,blue,2.156,4.311,0,.852,.51,.938)
const pulley=group(root,0,4.571,0),ropes=[]
box(pulley,ink,0,0,0,1.448,.297,1.254)
for(let x of [-.681,.681])for(let z of [-.34,.34])ropes.push(cyl(pulley,steel,x,0,z,.025,1))
const boxcar=load(pulley,0,-3.5,0,red)
box(boxcar,yellow,0,.53,0,1.864,.142,.908)
return(t,q)=>{const r=2.06*Math.min(1,q*1.451);pulley.position.x=-1.503*Math.max(0,(q-.689)/.311);boxcar.position.y=-3.5+r;for(let a of ropes){a.scale.y=2.97-r;a.position.y=-a.scale.y/2}}
 })
}

import {craft} from '../folio-workshop/craft.mjs'
export function create(THREE){
 return craft(THREE,{angle:.73,elevation:.26,size:6.86,center:2.76,bg:['#2d7381','#0c1630']},({T,root,group,mesh,mat,ball,box,cyl,rod,ring,tube,lathe,surface,leaf,gold,brass,ink,ivory,n,pivot,light,plank,rivets,wheel,wood,oak,red,jade,steel,blue,lamp,sin,cos,PI,abs,R})=>{
const body=group(root,0,2.5,0),copper=mat(0xcb5f27,.54,.33)
ball(body,copper,0,0,0,2.16,1.38,1.285,40)
for(let x of [-1.45,-.61,.43,1.31]){
 const r=Math.sqrt(1-x*x/4.6656)
 let g=group(body,x,0,0);g.rotation.y=PI/2;g.scale.set(1.29*r,1.39*r,1)
 ring(g,brass,0,0,0,1,.049,true)
 n(16,(i,a,u,v)=>ball(g,gold,u,v,0,.049,.047,.061,10))
}
const fins=[]
for(let s of [-1,1]){
 const g=pivot(body,.851,.238,s*1.07,s===1?0:PI)
 cyl(g,ink,0,0,0,.56,.152).rotation.x=PI/2
 ring(g,gold,0,0,.126,.469,.079,true)
 ball(g,jade,0,0,.121,.449,.45,.19)
 rivets(g,0,0,.119,.532)
 const fin=group(body,-.514,-.31,s*1.051)
 n(7,i=>{const z=group(fin);z.rotation.y=-s*(.24+.134*i);ball(z,blue,-.63,0,0,.686,.072,.22);rod(z,gold,[0,.06,0],[-1.25,.06,0],.033)})
 fins.push(fin)
}
tube(body,steel,[[.41,1.26,0],[.87,2.12,0],[2.02,2.252,0],[2.47,1.648,0]],.072)
ball(body,lamp,2.47,1.428,0,.293);light(body,2.41,1.35,0,5)
tube(body,ink,[[1.67,-.49,.717],[1.935,-.548,0],[1.67,-.49,-.717]],.113)
rod(body,brass,[-1.79,0,0],[-2.57,0,0],.409,.124)
const screw=group(body,-2.53,0,0)
n(4,(i,a)=>{const f=group(screw);f.rotation.x=a;ball(f,gold,0,.62,0,.105,.599,.266).rotation.y=.592})
cyl(root,ink,0,.192,0,1.86,.351);cyl(root,gold,0,.71,0,.149,.92)
return(t,q,dt)=>{screw.rotation.x+=q*dt*10;fins.forEach((f,i)=>f.rotation.x=(i?1:-1)*(.18+q*.63*sin(t*4)))}
 })
}

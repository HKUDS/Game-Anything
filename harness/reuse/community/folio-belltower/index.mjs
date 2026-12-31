import {craft} from '../folio-workshop/craft.mjs'
export function create(THREE){
 return craft(THREE,{angle:.56,elevation:.3,size:7.6,center:2.81,bg:['#d89762','#45243a']},({T,root,group,mesh,mat,ball,box,cyl,rod,ring,tube,lathe,surface,leaf,gold,brass,ink,ivory,n,pivot,light,plank,rivets,wheel,wood,oak,red,jade,steel,blue,lamp,sin,cos,PI,abs,R})=>{
 const moss=mat(0x61764f),tile=mat(0x213449,.29,.35),rock=mat(0x817371),bronze=mat(0x73522b,.66,.38)
 box(root,rock,0,.18,0,5.43,.36,4.44,.13)
 box(root,wood,0,.5,0,5.27,.29,4.29)
 n(15,i=>plank(root,oak,0,.69,(i-7)*.274,5.2,.1,.26))
 for(const s of [-1,1])for(const d of [-1,1]){
 const p=group(root,s*1.87,.74,d*1.44)
 cyl(p,rock,0,.14,0,.311,.28,.359,8)
 cyl(p,red,0,1.66,0,.185,2.89,.216)
 for(const y of [.41,2.74,3.08])cyl(p,gold,0,y,0,.218,.102)
 for(let i=0;i<3;i++)box(p,i%2?jade:red,0,2.91+i*.167,0,.61+.26*i,.14,.61+.26*i)
 }
 for(const d of [-1,1]){
 box(root,red,0,3.96,d*1.44,5.17,.224,.325)
 box(root,jade,d*1.86,3.96,0,.291,.224,4.25)
 function point(u,v){const x=(u-.5)*(4.72+v*1.75);return [x,5.77-2.41*v+.973*v*v+.45*(u*2-1)**6*v,d*v*2.69]}
 surface(root,tile,55,23,point)
 n(28,i=>tube(root,tile,Array.from({length:10},(_,j)=>point(i/27,j/9)),.073))
 tube(root,gold,Array.from({length:34},(_,j)=>point(j/33,1)),.059)
 }
 for(const s of [-1,1]){
 for(const z of [-1.44,1.44])box(root,wood,s*1.88,4.27,z,.22,.49,.25)
 box(root,red,s*1.88,4.31,0,.23,.19,3.39)
 rod(root,wood,[s*1.88,4.3,-1.52],[s*1.88,5.25,0],.109)
 rod(root,wood,[s*1.88,4.3,1.52],[s*1.88,5.25,0],.109)
 }
 box(root,tile,0,5.84,0,5.37,.197,.193)
 rod(root,red,[-2.43,4.07,0],[2.43,4.07,0],.154)
 const bell=group(root,0,4.05,0)
 ring(bell,gold,0,-.281,0,.221,.079,true)
 lathe(bell,bronze,0,-2.36,0,[[.86,0],[.99,.016],[.983,.15],[.83,.23],[.694,1.4],[.57,1.71],[.34,1.86],[0,1.89]])
 for(const [y,r] of [[.111,.99],[.45,.83],[.79,.78],[1.37,.704],[1.55,.65]])ring(bell,gold,0,-2.36+y,0,r,.026)
 n(16,(i,a,u,v)=>{for(let j=0;j<3;j++)ball(bell,brass,u*(.775-j*.02),-1.42+j*.142,v*(.775-j*.02),.063,.063,.063,10)})
 const striker=group(root,0,3.94,1.47)
 cyl(striker,wood,0,-1.74,0,.146,2.75).rotation.z=PI/2
 for(const s of [-1,1]){rod(striker,brass,[s*.95,0,0],[s*.91,-1.74,0],.027);ring(striker,gold,s*1.18,-1.74,0,.152,.033,0).rotation.y=PI/2}
 let a=0
 return(t,q,dt)=>{a+=dt*q*4;striker.rotation.x=q*.34*cos(a);bell.rotation.x=q*.087*sin(a+.37)}
 })
}

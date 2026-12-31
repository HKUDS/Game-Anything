import {craft} from '../folio-workshop/craft.mjs'
export function create(THREE){
 return craft(THREE,{angle:.5,elevation:.38,size:8.7,center:3.12,bg:['#b0d5ce','#536380']},({T,root,group,mesh,mat,ball,box,cyl,rod,ring,tube,lathe,surface,leaf,gold,brass,ink,ivory,n,pivot,light,plank,rivets,wheel,wood,oak,red,jade,steel,blue,lamp,sin,cos,PI,abs,R})=>{
 const wall=mat(0xf6d79e),grass=mat(0x70934b),roof=mat(0xbb4833),tile=mat(0x8b3621)
 cyl(root,wood,0,.22,0,3.43,.4,3.49,64);cyl(root,grass,0,.45,0,3.38,.14,3.47,64)
 lathe(root,wall,0,.52,0,[[1.49,0],[1.4,.3],[1.1,2.7],[.89,4.23],[0,4.24]])
 for(const [y,r] of [[.71,1.46],[2,1.31],[3.01,1.2],[4.68,.98]])ring(root,wood,0,y,0,r,.083)
 for(let i=0;i<9;i++)cyl(root,i%2?tile:roof,0,4.84+i*.172,0,1.31-i*.133,.21,1.067-i*.127,24)
 ball(root,gold,0,6.36,0,.137)
 n(8,(i,a,u,v)=>{
 const p=pivot(root,u*1.32,.51,v*1.32,a)
 if(i===0){box(p,wood,0,.61,.12,.71,1.21,.15);ball(p,wood,0,1.19,.12,.36,.35,.08);ball(p,gold,.25,.72,.22,.061)}
 else{
 box(p,wood,0,1.47,.001,.53,.87,.113)
 box(p,lamp,0,1.47,.076,.41,.69,.042);box(p,wood,0,1.47,.111,.044,.7,.033)
 box(p,wood,0,1.47,.118,.45,.056,.036)
 }
 rod(p,wood,[0,2.21,-.16],[0,2.72,.44],.071)
 })
 ring(root,oak,0,3.25,0,1.46,.31);ring(root,wood,0,3.95,0,1.73,.045)
 n(21,(i,a,u,v)=>cyl(root,wood,u*1.72,3.62,v*1.72,.04,.63))
 const sails=group(root,0,4.38,1.96)
 cyl(root,wood,0,4.38,1.48,.18,1.21).rotation.x=PI/2
 n(4,(i,a)=>{
 const p=group(sails);p.rotation.z=a
 box(p,wood,0,1.46,0,.108,2.96,.163)
 plank(p,ivory,.38,1.82,-.06,.708,2.18,.047)
 plank(p,wood,.751,1.82,0,.058,2.24,.098)
 n(9,j=>plank(p,oak,.376,.74+j*.27,0,.809,.052,.081))
 plank(p,red,.38,2.54,.054,.68,.15,.046)
 })
 ball(sails,brass,0,0,0,.293);ball(sails,gold,0,0,.249,.121)
 n(39,(i,a,u,v)=>{
 if(v>.78)return
 const p=pivot(root,2.76*u,.52,2.76*v,a)
 plank(p,oak,0,.344,0,.124,.695,.118)
 for(const y of [.22,.53])plank(p,wood,.19,y,-.015,.49,.081,.077)
 })
 n(137,()=>{const a=R()*5.1+.59,r=1.51+R()*.98,h=.18+R()*.52
 const p=pivot(root,r*sin(a),.51,r*cos(a),a)
 cyl(p,oak,0,h/2,0,.026,h,.017,5);ball(p,iColor(a),0,h,0,.067,.161,.067,8)})
 function iColor(a){return a<2.3?gold:ivory}
 let spin=.56
 return(t,q,dt)=>sails.rotation.z=spin-=q*dt*1.6
 })
}

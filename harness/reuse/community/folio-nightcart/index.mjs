import {craft} from '../folio-workshop/craft.mjs'
export function create(THREE){
 return craft(THREE,{size:6.78,center:2.55,angle:.51,elevation:.32,bg:['#a4735d','#25213b']},({T,root,group,mesh,mat,ball,box,cyl,rod,ring,tube,lathe,surface,leaf,gold,brass,ink,ivory,n,pivot,light,plank,rivets,wheel,wood,oak,red,jade,steel,blue,lamp,sin,cos,PI,abs,R})=>{
 const dark=mat(0x5a2722),chestnut=mat(0x7a3218,.22,.37),fabric=mat(0x1b5055)
 box(root,wood,0,1.55,0,4.21,1.32,1.92)
 box(root,oak,0,2.25,0,4.58,.19,2.21)
 for(const s of [-1,1]){
 wheel(root,-.77,.896,s*1.03,.83,16)
 for(const z of [-.86,.86])cyl(root,wood,s*1.89,3.42,z,.074,2.44)
 rod(root,dark,[2.01,1.52,s*.77],[3.23,1.61,s*.77],.088)
 rod(root,wood,[1.82,0,s*.79],[1.64,1.32,s*.79],.083)
 }
 n(16,i=>plank(root,i%3?oak:wood,-1.99+i*.267,1.55,.974,.247,1.22,.053))
 box(root,fabric,.954,1.62,1.031,1.36,.76,.061)
 n(3,i=>{ring(root,gold,.57+i*.39,1.62,1.074,.143,.02,true);ball(root,chestnut,.57+i*.39,1.61,1.091,.111)})
 const canopy=group(root,0,4.54,-.98)
 n(14,i=>{
 const c=i%2?fabric:ivory,x=-2.42+i*.346
 const hood=surface(canopy,c,3,21,(u,v)=>[x+u*.347,.41*sin(v*PI)-v*.35,v*2.48])
 box(canopy,c,x+.173,-.53,2.476,.34,.37,.066)
 ball(canopy,c,x+.173,-.69,2.477,.17,.121,.038)
 })
 cyl(root,ink,-.77,2.55,0,.906,.41,.816)
 ring(root,gold,-.77,2.76,0,.874,.052)
 n(43,(i,a)=>{const s=2.4*i,r=.119*Math.sqrt(i);ball(root,i%4?chestnut:dark,-.77+r*cos(s),2.82+.123*(1-r),r*sin(s),.125,.115,.132,14)})
 for(const s of [-1,1]){
 const x=1.96*s
 ball(root,lamp,x,3.77,.89,.28,.41,.28)
 for(let i=-2;i<=2;i++)ring(root,red,x,3.77+i*.147,.89,.279-.021*i*i,.022)
 cyl(root,ink,x,4.23,.89,.065,.28)
 }
 n(6,i=>{const x=.67+(i%3)*.433,z=i<3?.39:-.24;cyl(root,ivory,x,2.608,z,.209,.51,.142,8);n(4,(j,a,u,v)=>ball(root,chestnut,x+.092*u,2.87,z+.092*v,.094))})
 return(t,q)=>{canopy.scale.z=.37+.63*q;canopy.rotation.x=.55*(1-q)}
 })
}

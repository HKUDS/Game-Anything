import {craft} from '../folio-workshop/craft.mjs'
export function create(THREE){
 return craft(THREE,{angle:-.68,elevation:.36,size:6.92,center:1.93,bg:['#81989c','#243142']},({T,root,group,mesh,mat,ball,box,cyl,rod,ring,tube,lathe,surface,leaf,gold,brass,ink,ivory,n,pivot,light,plank,rivets,wheel,wood,oak,red,jade,steel,blue,lamp,sin,cos,PI,abs,R})=>{
 const body=mat(0x154c3c,.44,.26)
 box(root,wood,0,.15,0,8.6,.29,2.4,.14)
 n(15,i=>box(root,oak,i*.56-3.92,.315,0,.28,.12,2))
 for(const s of [-1,1])box(root,steel,0,.43,s*.68,8.58,.14,.12)
 const train=group(root,0,.5,0)
 box(train,red,0,.84,0,6.88,.24,1.61);box(train,ink,0,1.04,0,6.6,.19,1.57)
 const wheels=[]
 for(const s of [-1,1]){

 for(const x of [-.67,.49,1.65]){
 const w=wheel(train,x,.564,s*.704,.528,14)
 w.rotation.y=s<0?PI:0
 wheels.push([w,s])
 cyl(w,gold,s*.53,0,.225,.117,.16).rotation.x=PI/2
 }
 for(const x of [-2.92,-2.18,2.85]){
 const w=wheel(train,x,.402,s*.68,.366);w.rotation.y=s<0?PI:0;wheels.push([w,s])
 }
 const link=box(train,steel,.5,.56,s*.89,2.56,.104,.094)

 box(train,brass,-1.7,.596,s*.81,.61,.35,.39)
 const crank=rod(train,steel,[0,0,0],[0,1,0],.058)
 wheels.push([null,s,link,crank])
 }
 function drum(c,x,y,r,h){const m=cyl(train,c,x,y,0,r,h,r,54);m.rotation.z=PI/2;return m}
 drum(body,-.47,1.83,.739,4.35)
 for(const x of [-2.67,-2.48,-1.59,-.37,.77,1.58])drum(gold,x,1.83,.759,.074)
 drum(ink,-2.82,1.83,.77,.35);drum(brass,-3.01,1.83,.674,.08)
 drum(ink,-3.074,1.83,.57,.11);drum(gold,-3.15,1.83,.22,.059)
 n(16,(i,a,u,v)=>ball(train,gold,-3.151,1.83+.47*u,v*.47,.041,.041,.041,10))
 lathe(train,ink,-2.29,2.37,0,[[.35,0],[.25,.26],[.18,.57],[.33,.92],[.33,1.07],[.24,1.08],[.23,.8]])
 ring(train,gold,-2.29,3.375,0,.324,.044)
 for(const x of [-1.24,.35]){
 cyl(train,brass,x,2.56,0,.27,.39)
 ball(train,gold,x,2.75,0,.27,.21,.27)
 ring(train,ink,x,2.49,0,.29,.047)
 }
 box(train,body,2.446,1.65,0,1.65,1.03,1.72)
 box(train,red,2.446,2.14,0,1.68,.124,1.79)
 for(const s of [-1,1]){
 n(3,i=>box(train,body,1.71+i*.74,2.71,s*.79,.12,1.19,.11))
 n(2,i=>box(train,lamp,2.09+i*.74,2.688,s*.76,.64,.71,.05))
 box(train,gold,2.45,2.3,s*.83,1.65,.07,.047)
 tube(train,gold,[[-2.82,1.84,s*.69],[-2.63,2.24,s*.73],[-.41,2.24,s*.73],[1.71,2.26,s*.76]],.037)
 n(6,i=>box(train,brass,1.92+i*.19,1.7,s*.87,.08,.54,.03))
 for(let i=0;i<3;i++)box(train,ink,2.74,.98-i*.23,s*.92,.612,.069,.224)
 }
 box(train,body,1.74,2.73,0,.11,1.09,1.63)
 box(train,body,3.19,2.73,0,.11,1.09,1.63)
 surface(train,red,9,26,(u,v)=>[1.39+2.13*u,3.29+.23*sin(v*PI),2.19*v-1.095])
 for(let i=0;i<10;i++)tube(train,brass,Array.from({length:15},(_,j)=>[1.4+i*.23,3.29+.23*sin(j/14*PI),j/14*2.19-1.095]),.021)
 box(train,ink,-3.28,2.45,0,.4,.44,.48);drum(lamp,-3.49,2.45,.17,.06)
 n(9,i=>rod(train,red,[-3.27,.84,i*.21-.84],[-3.94,.18,i*.22-.88],.054))
 box(train,ink,-3.94,.18,0,.14,.14,1.95)
 const steam=Array.from({length:9},()=>ball(train,ivory,-2.29,3.5,0,.1,.1,.1,12))
 let a=0
 return(t,q,dt)=>{
 a+=q*dt*6
 for(const [wheel,s,link,crank] of wheels){
 if(wheel){wheel.rotation.z=s*a*.528/wheel.scale.x;continue}
 link.position.set(.49+.28*cos(a),.564+.28*sin(a),s*.89)
 const dx=.99+.28*cos(a),dy=.28*sin(a)
 crank.position.set(-1.66+dx*.5,.564+dy*.5,s*.94);crank.rotation.z=-Math.atan2(dx,dy);crank.scale.y=Math.hypot(dx,dy)
 }
 steam.forEach((m,i)=>{const k=(t*.56+i/9)%1;m.visible=q>.05;m.position.set(-2.29+2.8*k*k,3.44+k*1.14,.13*sin(i));m.scale.setScalar(q*.28*sin(k*PI))})
 }
 })
}

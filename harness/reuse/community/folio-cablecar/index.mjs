import {craft} from '../folio-workshop/craft.mjs'
export function create(THREE){
 return craft(THREE,{angle:.59,elevation:.33,size:8.54,center:2.63,bg:['#c1dbe3','#456182']},({T,root,group,mesh,mat,ball,box,cyl,rod,ring,tube,lathe,surface,leaf,gold,brass,ink,ivory,n,pivot,light,plank,rivets,wheel,wood,oak,red,jade,steel,blue,lamp,sin,cos,PI,abs,R})=>{
box(root,slate(),0,.18,0,7.88,.354,4.63,.14)
function slate(){return mat(0x4e586f)}
const snow=mat(0xf7fbff)
n(12,i=>{let x=i*.65-3.55,h=1.23+sin(i*12)*.35
 mesh(root,new T.SphereGeometry(1,24,12,0,2*PI,0,PI/2),snow,x,.35,.04).scale.set(.74,.14+.115*i,2.26)
 cyl(root,0x596c83,x,.93,-1.31,.066,h+1.36,.83,6)
 cyl(root,snow,x,1.64+h*.28,-1.31,.041,h*.56+.32,.383,6)
})
n(13,i=>{let x=R()*7.28-3.64,z=R()*1.31+.764
 n(3,j=>{let y=.745+.23*j+.095*(x+3.64)*1.32
 cyl(root,jade,x,y,z,.027,.611,.342-j*.046,9)
 cyl(root,snow,x,y+.097,z,.01,.49,.282-j*.043,9)})})
for(let s of [-1,1]){
 let x=3.42*s,h=4.5+s*.923
 cyl(root,steel,x,h/2,0,.098,h,.15)
 box(root,ink,x,h,0,.68,.173,1.35)
 for(let z of [-.493,.493])cyl(root,brass,x,h+.14,z,.212,.199).rotation.x=PI/2
 rod(root,ink,[-3.6,3.88,s*.484],[3.6,5.824,s*.484],.036)
}
const car=group(root)
box(car,red,0,-1.52,0,1.87,1.61,1.52,.191)
box(car,blue,0,-1.267,0,1.881,.72,1.533,.096)
box(car,ivory,0,-.835,0,1.92,.158,1.581)
for(let s of [-1,1]){
 rod(car,ink,[0,0,s*.498],[0,-.841,s*.221],.057)
 box(car,ivory,0,-1.932,s*.761,1.765,.094,.039)
 for(let i of [-1,1])box(car,red,i*.383,-1.25,s*.763,.062,.736,.063)
}
return(t,q)=>{car.position.set(-1.61+3.22*q,4.417+.8694*q,0);car.rotation.z=.045*sin(3*t)}
 })
}

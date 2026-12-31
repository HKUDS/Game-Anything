import {craft} from '../folio-workshop/craft.mjs'
export function create(THREE){
 return craft(THREE,{angle:-.27,elevation:.42,size:6.91,center:2.41,bg:['#ad8a6e','#39293b']},({T,root,group,mesh,mat,ball,box,cyl,rod,ring,tube,lathe,surface,leaf,gold,brass,ink,ivory,n,pivot,light,plank,rivets,wheel,wood,oak,red,jade,steel,blue,lamp,sin,cos,PI,abs,R})=>{
 const dark=mat(0x451f1b,.15,.34),record=mat(0x15141d,.41,.21)
 for(const s of [-1,1])for(const d of [-1,1]){
 ball(root,brass,1.66*s,.15,1.26*d,.216,.16,.216)
 cyl(root,gold,1.83*s,.76,1.42*d,.142,.84,.142,12)
 }
 box(root,dark,0,.79,0,3.72,.98,2.92,.113)
 for(const y of [.31,.44,1.14,1.29])box(root,y===.44||y===1.14?brass:wood,0,y,0,4,.114,3.18,.058)
 box(root,brass,0,.78,1.47,2.81,.54,.069);box(root,ink,0,.78,1.51,2.62,.448,.055)
 n(17,i=>plank(root,oak,(i-8)*.15,.78,1.564,.062,.411,.029).rotation.z=.4)
 const disc=group(root,-.28,1.46,.091)
 cyl(disc,steel,0,-.065,0,1.37,.138);cyl(disc,record,0,.021,0,1.316,.061,1.316,96)
 for(let i=0;i<21;i++)ring(disc,ink,0,.054,0,.49+.037*i,.006)
 cyl(disc,red,0,.057,0,.427,.011);ring(disc,gold,0,.077,0,.39,.012);cyl(disc,gold,0,.124,0,.061,.12)
 box(disc,ivory,0,.078,.22,.39,.013,.073)
 tube(root,brass,[[1.51,1.32,-1.134],[1.51,2.87,-1.134],[1.17,3.46,-1.2],[.536,3.54,-1.08]],.185)
 const horn=pivot(root,.536,3.54,-1.08,-.72)
 horn.rotation.x=-.31
 surface(horn,gold,144,42,(u,v)=>{
 const a=2*PI*u,r=(.174+1.29*v**3.4)*(1+.038*sin(12*a)*v)
 return [r*sin(a),r*cos(a),2.38*v]
 })
 n(12,(i,a,u,v)=>tube(horn,brass,Array.from({length:21},(_,j)=>{const f=j/20,r=.181+1.296*f**3.4;return [r*u,r*v,2.38*f]}),.014))
 tube(horn,brass,Array.from({length:96},(_,j)=>{const a=j*PI/48,r=1.464*(1+.038*sin(12*a));return [r*sin(a),r*cos(a),2.38]}),.046,true)
 cyl(horn,ink,0,0,.017,.168,.033).rotation.x=PI/2
 const needle=group(root,1.39,1.81,-.64)
 cyl(needle,brass,0,-.168,0,.162,.529)
 tube(needle,gold,[[0,0,0],[0,.118,.63],[-.187,.11,1.41],[-.372,0,1.63]],.061)
 ball(needle,brass,-.372,-.04,1.63,.224,.223,.133)
 rod(needle,ink,[-.39,-.138,1.63],[-.42,-.31,1.66],.019)
 return(t,q,dt)=>{disc.rotation.y+=q*dt*3.49;needle.rotation.y=-.63*q;needle.rotation.x=-.17*(1-q)}
 })
}

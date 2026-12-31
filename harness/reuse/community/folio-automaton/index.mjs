import {craft} from '../folio-workshop/craft.mjs'
export function create(THREE){
 return craft(THREE,{angle:.34,elevation:.89,size:7.83,center:1.25,bg:['#9cb6ac','#253536']},({T,root,group,mesh,mat,ball,box,cyl,rod,ring,tube,lathe,surface,leaf,gold,brass,ink,ivory,n,pivot,light,plank,rivets,wheel,wood,oak,red,jade,steel,blue,lamp,sin,cos,PI,abs,R})=>{
const gem=mat(0x00727c,.56,.16),enamel=mat(0x44d8ca,.2,.19,{transparent:true,opacity:.39})
cyl(root,wood,0,.162,0,2.33,.29);ring(root,gold,0,.29,0,2.31,.038)
n(24,(i,a,u,v)=>{const g=pivot(root,0,.332,0,a);ball(g,jade,0,0,1.842,.114,.051,.34)})
cyl(root,brass,0,.817,0,.051,1.09)
const b=group(root,0,1.63,0)
ball(b,gem,0,0,.556,.361,.374,.864)
ball(b,brass,0,0,1.621,.439,.32,.386)
n(11,i=>{let r=.229-i*.011;ball(b,i%2?gem:brass,0,.008*i*i,-.34-i*.259,r,r,.224)})
const wings=[]
for(let s of [-1,1]){
 ball(b,gem,s*.302,.118,1.69,.237)
 tube(b,gold,[[s*.284,.11,1.832],[s*.356,.21,2.12],[s*.62,.27,2.249]],.025)
 for(let j=0;j<2;j++){
 const w=pivot(b,s*.22,.163,.971-j*.621,s*(j?.39:-.43))
 wings.push([w,s,j])
 const points=[]
 n(48,(i,a,u,v)=>points.push([s*(1.61+1.61*v),0,.391*u]))
 tube(w,gold,points,.032,true)
 ball(w,enamel,1.61*s,0,0,1.61,.021,.392)
 n(17,i=>{let a=i*.17+.083;rod(w,brass,[s*1.61*(1+cos(a)),0,.391*sin(a)],[s*1.61*(1+cos(a+.202)),0,-.391*sin(a+.202)],.014)})
 rod(w,brass,[0,0,0],[s*3.21,0,0],.026)
 }
 for(let i=0;i<3;i++)tube(b,brass,[[0,0,i*.38],[s*.519,-.319,i*.38],[s*.718,-.79,i*.717]],.038)
}
return(t,q)=>wings.forEach(([w,s,j])=>w.rotation.z=s*(.139+q*.45*sin(23*t+j)))
 })
}

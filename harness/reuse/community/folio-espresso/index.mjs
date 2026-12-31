import {craft} from '../folio-workshop/craft.mjs'
export function create(THREE){
 return craft(THREE,{angle:-.55,elevation:.262,size:6.64,center:2.27,bg:['#edbc83','#733932']},({T,root,group,mesh,mat,ball,box,cyl,rod,ring,tube,lathe,surface,leaf,gold,brass,ink,ivory,n,pivot,light,plank,rivets,wheel,wood,oak,red,jade,steel,blue,lamp,sin,cos,PI,abs,R})=>{
const shell=mat(0xac2421,.38,.244),coffee=mat(0x492415)
box(root,ink,0,.281,0,4.812,.519,3.401,.169)
box(root,shell,0,2.311,-1.049,4.72,3.597,1.266,.226)
box(root,shell,0,3.576,0,4.779,1.719,3.109,.266)
box(root,brass,0,4.432,0,4.739,.133,2.998)
n(26,i=>plank(root,steel,-2.173+i*.174,.589,.565,.119,.085,2.086))
cyl(root,ink,0,3.623,1.519,.638,.219).rotation.x=PI/2
cyl(root,ivory,0,3.623,1.641,.531,.041).rotation.x=PI/2
ring(root,gold,0,3.623,1.67,.538,.045,true)
n(21,i=>groupTick(i))
function groupTick(i){let g=group(root,0,3.623,1.682);g.rotation.z=-2.16+i*.216;plank(g,ink,0,.424,0,.019,.11,.012)}
const dial=group(root,0,3.623,1.721)
box(dial,red,0,.177,0,.032,.397,.026)
for(let s of [-1,1]){
 cyl(root,ink,s*1.472,3.569,1.615,.351,.266,.351,12).rotation.x=PI/2
 cyl(root,brass,s*1.472,3.569,1.762,.203,.093).rotation.x=PI/2
}
tube(root,steel,[[1.804,2.912,1.123],[1.804,2.11,1.123],[1.468,1.913,1.678],[1.468,1.48,1.678]],.081)
cyl(root,steel,0,2.559,.891,.641,.488)
cyl(root,ink,0,2.262,.891,.514,.168)
rod(root,wood,[-.415,2.34,1],[-1.834,2.34,1.912],.131,.157)
lathe(root,ivory,0,.624,.891,[[0,0],[.41,0],[.621,.245],[.699,.718],[.623,.718],[.527,.313],[0,.132]])
ring(root,ivory,.661,1.006,.89,.25,.064,true)
const pour=cyl(root,coffee,0,1.63,.891,.038,1.101),crema=cyl(root,oak,0,.881,.891,.55,.039)
return(t,q)=>{dial.rotation.z=1.964-3.26*q;pour.visible=q>.41;crema.position.y=.944+q*.348;crema.scale.setScalar(1+q*.116)}
 })
}

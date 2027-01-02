import {craft} from '../folio-workshop/craft.mjs'
export function create(THREE){
 return craft(THREE,{angle:.59,elevation:.46,size:9.41,center:2.59,bg:['#adcab4','#394552']},({T,root,group,mesh,mat,ball,box,cyl,rod,ring,tube,lathe,surface,leaf,gold,brass,ink,ivory,n,pivot,light,plank,rivets,wheel,wood,oak,red,jade,steel,blue,lamp,sin,cos,PI,abs,R})=>{
const stone=mat(0xcbad82),slate=mat(0x425572),grass=mat(0x659048),water=mat(0x23878a,.48,.21)
box(root,wood,0,.146,0,7.49,.286,7.46,.12)
box(root,water,0,.333,0,7.32,.112,7.28)
box(root,grass,0,.536,-.66,6.14,.39,5.08,.114)
function keep(x,z,h,r){
 let b=pivot(root,x,.706,z,0,r)
 cyl(b,stone,0,h/2,0,.75,h,.83,16)
 n(5,i=>ring(b,0xa48762,0,.34+i*h*.19,0,.81-i*.014,.023))
 n(6,(i,a,u,v)=>{let g=pivot(b,.764*u,h-.6,.764*v,a);box(g,ink,0,0,0,.127,.44,.061)})
 cyl(b,slate,0,h,0,.93,.23,.81,16)
 cyl(b,red,0,h+.866,0,.03,1.53,1.01,16)
 ring(b,gold,0,h+.106,0,1,.042)
 cyl(b,gold,0,h+1.842,0,.022,.67)
 box(b,jade,.26,h+2,0,.508,.237,.036)
}
for(let s of [-1,1]){
 for(let z of [-2.25,1.23])keep(2.318*s,z,2.17,.89)
 box(root,stone,2.31*s,1.42,-.49,.48,1.568,3.49)
 box(root,stone,s*1.575,1.44,1.25,1.522,1.62,.516)
 n(6,i=>box(root,stone,2.31*s,2.31,-2+i*.569,.49,.377,.34))
}
keep(0,-1.04,3.4,1.064)
box(root,stone,0,2.45,1.246,1.818,.64,.61)
n(8,i=>box(root,stone,-1.74+i*.5,2.878-.51*(i<2||i>5),1.231,.291,.35,.55))
const bridge=group(root,0,.764,1.69),chains=[]
n(10,i=>box(bridge,oak,0,.09+i*.185,0,1.625,.179,.153))
for(const x of [-.71,.71]){
 box(bridge,ink,x,.92,.094,.093,1.862,.053)
 chains.push([x,rod(root,ink,[0,0,0],[0,1,0],.024)])
}
return(t,q)=>{let a=q*PI*.5;bridge.rotation.x=a;for(const [x,c] of chains){let u=new T.Vector3(x,2.733,1.623),v=new T.Vector3(x,.764+1.84*cos(a),1.69+1.84*sin(a));c.position.copy(u).lerp(v,.5);c.scale.y=u.distanceTo(v);c.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),v.sub(u).normalize())}}
 })
}

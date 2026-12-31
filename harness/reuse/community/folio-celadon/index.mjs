import {craft} from '../folio-workshop/craft.mjs'
export function create(THREE){
 return craft(THREE,{angle:-.36,elevation:.43,size:5.7,center:1.36,bg:['#e6d8bb','#54736b']},({T,root,group,mesh,mat,ball,box,cyl,rod,ring,tube,lathe,surface,leaf,gold,brass,ink,ivory,n,pivot,light,plank,rivets,wheel,wood,oak,red,jade,steel,blue,lamp,sin,cos,PI,abs,R})=>{
const glaze=mat(0x7ebbae,.13,.19),dark=mat(0x542921,.08,.21)
box(root,dark,0,.17,0,6.44,.33,3.78,.155)
n(20,i=>box(root,wood,i*.3-2.85,.37,0,.262,.096,3.29))
const pot=group(root,-1,.422,-.48)
lathe(pot,glaze,0,0,0,[[0,0],[.66,0],[.68,.16],[1,.31],[1.19,.59],[1.22,.82],[1.1,1.12],[.81,1.36],[.655,1.424],[.648,1.56],[.58,1.56],[.54,1.37]])
n(30,(i,a,u,v)=>tube(pot,glaze,[[u*.68,.161,v*.68],[u*1.188,.64,v*1.188],[u*1.184,.924,v*1.184],[u*.71,1.398,v*.71]],.042))
ring(pot,gold,0,1.558,0,.653,.028)
ball(pot,glaze,0,1.602,0,.687,.186,.687)
ball(pot,gold,0,1.842,0,.15,.138,.15)
tube(pot,glaze,[[-.88,1.22,0],[-1.48,1.37,0],[-1.79,.994,0],[-1.44,.528,0],[-.95,.42,0]],.123)
tube(pot,glaze,[[.91,.52,0],[1.42,.78,0],[1.615,1.29,0],[1.97,1.54,0]],.162)
rod(pot,gold,[1.93,1.51,0],[2.01,1.579,0],.18)
rod(pot,ink,[2.01,1.579,0],[2.02,1.588,0],.136)
const tea=mat(0xa35419,.14,.15)
let fill
for(let [x,z] of [[1.71,-.48],[1.6,1.08],[-.41,1.138]]){
 const cup=group(root,x,.435,z)
 lathe(cup,ivory,0,0,0,[[.19,0],[.245,0],[.25,.066],[.424,.173],[.561,.506],[.51,.506],[.38,.212],[.16,.126],[0,.126]])
 ring(cup,gold,0,.507,0,.531,.019)
 n(14,(i,a,u,v)=>ball(cup,jade,.472*u,.311,.472*v,.039,.056,.037,10))
 const drink=cyl(cup,tea,0,.392,0,.47,.026)
 if(z<0)fill=drink
}
const stream=cyl(root,tea,0,1,-.48,.044,1)
return(t,q)=>{pot.rotation.z=-q*.607;pot.position.y=.422+q*1.71;let h=pot.position.y+1.58*cos(.607*q)-2.01*sin(.607*q),x=-1+2.01*cos(.607*q)+1.58*sin(.607*q);fill.position.y=.183+q*.225;fill.scale.setScalar(.68+q*.32);stream.position.set(x,(h+.83)*.5,-.48);stream.scale.y=h-.83;stream.visible=q>.81}
 })
}

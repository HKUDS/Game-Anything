import {craft} from '../folio-workshop/craft.mjs'
export function create(THREE){
 return craft(THREE,{angle:.75,elevation:.323,size:7.6,center:2.714,bg:['#7285a1','#1b203c']},({T,root,group,mesh,mat,ball,box,cyl,rod,ring,tube,lathe,surface,leaf,gold,brass,ink,ivory,n,pivot,light,plank,rivets,wheel,wood,oak,red,jade,steel,blue,lamp,sin,cos,PI,abs,R})=>{
cyl(root,blue,0,.197,0,2.891,.385,2.964,64)
n(20,(i,a,u,v)=>box(pivot(root,2.584*u,.431,2.584*v,a),i%4?steel:lamp,0,0,0,.473,.141,.177))
cyl(root,ivory,0,1.068,0,1.147,1.292,1.69,16)
cyl(root,ink,0,1.826,0,1.349,.244)
const mount=group(root,0,1.961,0)
for(let s of [-1,1]){
 rod(mount,steel,[s*.812,0,-.67],[s*.812,1.307,0],.111)
 rod(mount,ivory,[s*.812,0,.67],[s*.812,1.307,0],.141)
 cyl(mount,red,s*.934,1.162,0,.303,.254).rotation.z=PI/2
}
const dish=group(mount,0,1.24,0)
cyl(dish,blue,0,0,0,.754,.442)
const profile=[]
n(26,i=>{let r=i*.102;profile.push([r,.191+.152*r*r])})
lathe(dish,ivory,0,0,0,profile,64)
ring(dish,steel,0,1.178,0,2.55,.054)
n(24,(i,a,u,v)=>{
 tube(dish,steel,profile.filter((_,j)=>j%2===0).map(([r,h])=>[r*u,h-.053,r*v]),.035)
 if(i%6===0)rod(dish,red,[2.33*u,1.02,2.33*v],[0,2.097,0],.047)
})
cyl(dish,steel,0,2.094,0,.246,.446)
ball(dish,lamp,0,2.351,0,.09)
return(t,q,dt)=>{mount.rotation.y+=q*dt*.76;dish.rotation.x=.79+q*.351*sin(t*2)}
 })
}

import {craft} from '../folio-workshop/craft.mjs'
export function create(THREE){
 return craft(THREE,{angle:-.81,elevation:.28,size:7.72,center:3.1,bg:['#605e83','#141428']},({T,root,group,mesh,mat,ball,box,cyl,rod,ring,tube,lathe,surface,leaf,gold,brass,ink,ivory,n,pivot,light,plank,rivets,wheel,wood,oak,red,jade,steel,blue,lamp,sin,cos,PI,abs,R})=>{
cyl(root,wood,0,.157,0,2.49,.31)
ring(root,gold,0,.316,0,2.33,.026)
n(72,(i,a,u,v)=>plank(pivot(root,u*2.19,.322,v*2.19,a),gold,0,0,0,.022,.025,i%6?.105:.289))
n(3,(i,a,u,v)=>{
 const g=pivot(root,0,0,0,a)
 for(const s of [-1,1])rod(g,oak,[s*.08,.33,1.87],[s*.23,3.47,.36],.087,.123)
 rod(g,brass,[0,1.37,0],[0,1.52,1.32],.048)
 rod(g,ink,[0,.31,1.88],[0,.66,1.71],.152)
})
cyl(root,brass,0,3.51,0,.699,.223)
cyl(root,ink,0,2.51,0,.073,2.47)
const stand=group(root,0,3.62,0),scope=group(stand,0,.927,0)
for(const s of [-1,1]){
 box(stand,brass,0,.513,s*.656,.318,1.186,.177)
 cyl(stand,wood,0,.93,s*.69,.553,.181).rotation.x=PI/2
 ring(stand,gold,0,.93,s*.793,.497,.037,true)
 rivets(stand,0,.93,s*.799,.387,24)
}
for(const [x,l,r,c] of [[0,3.91,.473,blue],[2.014,.59,.55,brass],[-2,.62,.389,brass],[-2.57,.55,.189,ink],[-2.88,.15,.295,gold]])rod(scope,c,[x-l/2,0,0],[x+l/2,0,0],r)
ball(scope,mat(0x277489,.61,.1),2.32,0,0,.113,.51,.51)
for(let x of [-1.76,-1.59,-.32,.32,1.356,1.48,2.293])ring(scope,gold,x,0,0,x>2?.55:.48,.043,true).rotation.y=PI/2
for(let x of [-1.61,-.31])cyl(scope,brass,x,.598,0,.059,.318)
rod(scope,oak,[-1.91,.75,0],[.114,.75,0],.117)
rod(scope,brass,[-.24,.75,0],[.188,.75,0],.165)
return(t,q)=>{stand.rotation.y=.78*q*sin(t*.68);scope.rotation.z=.31+.54*q}
 })
}

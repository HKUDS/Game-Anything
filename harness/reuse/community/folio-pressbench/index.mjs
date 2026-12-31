import {craft} from '../folio-workshop/craft.mjs'
export function create(THREE){
 return craft(THREE,{angle:-.57,elevation:.352,size:7.04,center:2.34,bg:['#c9ad8c','#544044']},({T,root,group,mesh,mat,ball,box,cyl,rod,ring,tube,lathe,surface,leaf,gold,brass,ink,ivory,n,pivot,light,plank,rivets,wheel,wood,oak,red,jade,steel,blue,lamp,sin,cos,PI,abs,R})=>{
box(root,wood,0,.284,0,4.87,.545,3.55,.091)
box(root,ink,0,.632,0,4.148,.205,3.16)
const tray=group(root,0,.782,0)
box(tray,oak,0,0,0,3,.203,2.972)
box(tray,ivory,0,.118,0,2.73,.039,2.671)
const print=group(tray,0,.154,0)
n(8,i=>n(3,j=>{let w=.44+.295*R();plank(print,ink,-.797+.79*j,.008,.22+i*.13,w,.01,.066)}))
n(19,(i,a,u,v)=>{let b=pivot(print,.49*u,.01,.49*v-.543,a);box(b,red,0,0,0,.072,.018,.32)})
for(let s of [-1,1]){
 box(root,wood,s*1.83,2.192,0,.381,3.427,.551)
 for(let y of [1.076,3.364,3.83])box(root,brass,s*1.83,y,0,.404,.211,.597)
 rod(root,oak,[s*1.83,1.718,.043],[s*1.83,.561,1.22],.131)
}
box(root,wood,0,3.606,0,4.576,.532,.782)
const press=group(root,0,2.1,0),screw=group(press)
box(press,ink,0,0,0,3.14,.243,2.877);box(press,brass,0,.156,0,2.99,.15,2.791)
cyl(screw,ink,0,1.709,0,.193,3.15)
const thread=[]
n(196,i=>thread.push([.211*sin(i*.52),.32+i*.0146,.211*cos(i*.52)]));tube(screw,steel,thread,.035)
rod(screw,oak,[-1.44,3.234,0],[1.44,3.234,0],.082)
for(let s of [-1,1])ball(screw,gold,s*1.437,3.234,0,.15)
let printed=false
return(t,q)=>{if(q>.97)printed=true;print.visible=printed;press.position.y=2.19-q*1.105;screw.rotation.y=q*PI*4;tray.position.z=1.14*Math.max(0,1-4*q)}
 })
}

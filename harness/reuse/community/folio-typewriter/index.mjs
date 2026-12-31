import {craft} from '../folio-workshop/craft.mjs'
export function create(THREE){
 return craft(THREE,{angle:.47,elevation:.59,size:6.84,center:1.63,bg:['#cec0aa','#493535']},({T,root,group,mesh,mat,ball,box,cyl,rod,ring,tube,lathe,surface,leaf,gold,brass,ink,ivory,n,pivot,light,plank,rivets,wheel,wood,oak,red,jade,steel,blue,lamp,sin,cos,PI,abs,R})=>{
const shell=mat(0x255553,.34,.23)
box(root,ink,0,.21,0,5.25,.37,3.68,.146)
box(root,shell,0,.5,0,5.3,.49,3.72,.186)
box(root,shell,0,1,-.935,5.14,1.15,1.87,.23)
const keys=[]
n(4,j=>n(10-j%2,i=>{
 const x=(i-4.5+.5*(j%2))*.444,z=.396+j*.366,h=1.252-.134*j
 const b=group(root,x,h,z);keys.push(b)
 cyl(b,brass,0,-.23,0,.049,.5);cyl(b,ink,0,0,0,.178,.11)
 cyl(b,ivory,0,.061,0,.148,.028);ring(b,gold,0,.08,0,.152,.016)
 n(3,k=>plank(b,ink,.04*(k-1),.078,0,.017,.01,.06+.07*R()).rotation.y=sin(i+j)*.47)
}))
box(root,ink,0,.836,1.78,2.7,.134,.29)
const paper=group(root,0,1.955,-1.29)
box(paper,ink,0,-.38,0,5.91,.217,.98)
rod(paper,ink,[-2.71,0,0],[2.71,0,0],.282)
rod(paper,steel,[-3.19,0,0],[3.19,0,0],.068)
for(const s of [-1,1]){
 cyl(paper,ink,s*2.98,0,0,.26,.29).rotation.z=PI/2
 box(paper,shell,s*2.61,0,0,.238,.77,.82,.123)
 cyl(root,ink,s*1.64,1.618,-.59,.496,.121)
 cyl(root,brass,s*1.64,1.693,-.59,.198,.084)
}
tube(paper,steel,[[-2.54,0,0],[-2.76,.68,0],[-3.13,.68,.572],[-3.26,.56,1]],.055)
const page=group(paper,0,.01,.295);page.rotation.x=-.266
box(page,ivory,0,1.021,0,3.639,2.22,.026)
n(8,j=>n(5,i=>plank(page,ink,-1.27+.626*i,1.83-j*.178,.018,.21+.36*R(),.023,.01)))
const text=plank(page,ink,0,.28,.026,1,.035,.01)
const arms=[]
n(25,i=>{
 const b=group(root,0,1.47,-.96);b.rotation.y=(i-12)*.086
 arms.push(b);box(b,steel,0,0,.43,.044,.073,.85);box(b,brass,0,.083,.85,.061,.17,.099)
})
box(root,gold,0,1.29,.004,.99,.244,.037)
let a=0
return(t,q,dt)=>{a+=q*dt*5;let r=a%21,b=sin(a*PI)**2*q;keys.forEach((o,i)=>o.position.y=1.252-.134*Math.floor(i/10)-(Math.floor(a)*13%38===i?b*.137:0));arms.forEach((o,i)=>o.rotation.x=i===Math.floor(a)*9%25?-b*1.88:0);paper.position.x=.92-.097*r;text.scale.x=.096*r;text.position.x=-.96+.048*r}
 })
}

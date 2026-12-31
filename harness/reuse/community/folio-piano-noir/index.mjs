import {craft} from '../folio-workshop/craft.mjs'
export function create(THREE){
 return craft(THREE,{angle:.61,elevation:.448,size:6.88,center:1.68,bg:['#deb590','#50312d']},({T,root,group,mesh,mat,ball,box,cyl,rod,ring,tube,lathe,surface,leaf,gold,brass,ink,ivory,n,pivot,light,plank,rivets,wheel,wood,oak,red,jade,steel,blue,lamp,sin,cos,PI,abs,R})=>{
const lacquer=mat(0x11111c,.26,.184)
const s=new T.Shape();s.moveTo(-2,1.33);s.lineTo(-2,-2.05);s.bezierCurveTo(-2,-3.93,.357,-3.39,.61,-2.098);s.bezierCurveTo(.81,-.56,2,-1.46,2,.626);s.lineTo(2,1.33);s.closePath()
function casework(parent,y,h,c){const m=mesh(parent,new T.ExtrudeGeometry(s,{depth:h,bevelEnabled:false,curveSegments:28}),c,0,y,0);m.rotation.x=PI/2}
casework(root,2.18,.413,lacquer);casework(root,2.202,.016,oak)
const lid=group(root,-2,2.263,0),offset=group(lid,2,0,0);casework(offset,0,.079,lacquer)
box(root,lacquer,0,1.84,1.565,4.02,.237,1.23)
for(const [x,z] of [[-1.76,1.73],[1.76,1.73],[-.944,-2.646]]){
 rod(root,lacquer,[x,.21,z],[x,1.76,z],.082,.166)
 ball(root,brass,x,.152,z,.13)
}
n(26,i=>{let x=-1.8+i*.133;rod(root,gold,[x,2.236,.967],[x,2.236,-2.99+Math.max(0,x+.81)*.976],.017)})
const keys=[]
n(28,i=>{let x=-1.756+i*.13;keys.push(box(root,ivory,x,2.017,1.754,.125,.126,.781,.009))
if(![2,6].includes(i%7))box(root,ink,x+.066,2.142,1.571,.069,.156,.512)})
box(root,lacquer,0,1.297,1.284,.58,.97,.233)
for(let x of [-.192,0,.192])box(root,gold,x,.804,1.463,.098,.087,.488)
box(root,lacquer,0,2.591,1.138,1.72,.85,.07).rotation.x=-.16
for(let x of [-.39,.39]){box(root,ivory,x,2.601,1.196,.751,.759,.049).rotation.x=-.16;n(11,i=>plank(root,ink,x,2.308+i*.058,1.284-i*.009,.62,.009,.015))}
return(t,q)=>{lid.rotation.z=.237+.398*q;keys.forEach((p,i)=>p.position.y=2.017-(i===[3,7,10,13,15,10,8,14,18,22,26,22][floorIndex(t)]?.076*q:0));function floorIndex(a){return Math.floor(a*6)%12}}
 })
}

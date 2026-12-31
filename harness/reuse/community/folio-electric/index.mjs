import {craft} from '../folio-workshop/craft.mjs'
export function create(THREE){
 return craft(THREE,{angle:.51,elevation:.166,size:7.93,center:3.33,bg:['#bc7971','#422d48']},({T,root,group,mesh,mat,ball,box,cyl,rod,ring,tube,lathe,surface,leaf,gold,brass,ink,ivory,n,pivot,light,plank,rivets,wheel,wood,oak,red,jade,steel,blue,lamp,sin,cos,PI,abs,R})=>{
const surf=mat(0x219888,.31,.21)
const g=group(root,0,.398,0);g.rotation.z=-.133
const body=new T.Shape()
body.moveTo(-.1,0);body.bezierCurveTo(-1.73,-.19,-1.38,1.15,-.864,1.612)
body.bezierCurveTo(-.684,2,-1.16,2.769,-.81,2.718)
body.bezierCurveTo(-.47,2.71,-.38,2.274,0,2.374)
body.bezierCurveTo(.68,2.323,.63,2.889,.889,2.894)
body.bezierCurveTo(1.28,2.89,.486,1.728,1.098,1.263)
body.bezierCurveTo(1.789,.523,1.176,-.17,-.1,0)
mesh(g,new T.ExtrudeGeometry(body,{depth:.28,bevelThickness:.078,bevelSize:.059,bevelSegments:5}),surf)
ball(g,ivory,.262,1.394,.351,.551,.861,.041)
box(g,wood,0,3.858,.17,.444,3.931,.216)
box(g,ink,0,3.82,.308,.429,3.806,.108)
n(21,i=>{let y=5.67-5.17*(1-2**(-i/12));plank(g,steel,0,y,.377,.437,.022,.019);if(i%4===3)ball(g,ivory,0,y+.063,.384,.034)})
box(g,oak,0,6.114,.19,.573,1.045,.196,.071)
for(let s of [-1,1])n(3,i=>{rod(g,steel,[s*.171,5.879+i*.28,.191],[s*.474,5.879+i*.28,.191],.039);ball(g,steel,s*.431,5.879+i*.28,.192,.059,.098,.053)})
for(let y of [.66,1.06,1.44,1.83])box(g,y===.66?steel:ink,0,y,.428,.666,.144,.08)
for(let x of [.566,.823])cyl(g,gold,x,.765,.473,.1,.127).rotation.x=PI/2
const strings=[]
n(6,i=>{let x=(i-2.5)*.059;strings.push(rod(g,steel,[x,.66,.482],[x,5.994,.411],.011))})
cyl(root,ink,.376,.128,0,1.541,.256);rod(root,brass,[.12,.191,-.46],[.46,3.41,-.46],.064)
return(t,q)=>strings.forEach((b,i)=>b.position.x=(i-2.5)*.059+.019*q*sin(t*86+i))
 })
}

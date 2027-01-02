import {craft} from '../folio-workshop/craft.mjs'
export function create(THREE){
 return craft(THREE,{size:8.3,center:2.18,angle:.51,elevation:.49,bg:['#c6ab83','#584251']},({T,root,group,mesh,mat,ball,box,cyl,rod,ring,tube,lathe,surface,leaf,gold,brass,ink,ivory,n,pivot,light,plank,rivets,wheel,wood,oak,red,jade,steel,blue,lamp,sin,cos,PI,abs,R})=>{
 const plaster=mat(0xeac692),moss=mat(0x526740),clay=mat(0xad4931),purple=mat(0x75436b)
 box(root,wood,0,.14,0,7.4,.28,5.56,.12)
 n(16,i=>plank(root,i%3?oak:wood,i*.445-3.34,.32,0,.438,.11,5.35))
 plank(root,plaster,0,2.46,-2.58,7.17,4.24,.17)
 plank(root,plaster,-3.48,2.46,0,.16,4.21,5.22)
 for(const x of [-3.49,1.42,3.47])box(root,wood,x,2.51,-2.41,.22,4.32,.26)
 for(const z of [.77,2.51])box(root,wood,-3.42,2.5,z,.2,4.35,.22)
 for(const y of [.58,4.51]){
 box(root,wood,0,y,-2.52,7.45,.23,.35)
 box(root,wood,-3.49,y,0,.32,.24,5.45)
 }
 // Window lattice with an illuminated paper shade.
 box(root,lamp,-3.35,2.69,-.73,.06,2.51,2.6)
 n(8,i=>{plank(root,wood,-3.28,2.68,-2.03+i*.37,.089,2.58,.059);plank(root,wood,-3.28,1.44+i*.354,-.73,.089,.069,2.64)})
 light(root,-2.9,2.4,-.3,3)
 box(root,wood,-.88,1.96,-1.98,4.05,3.28,.79)
 const drawers=[]
 n(42,i=>{
 const q=group(root,-2.55+i%7*.55,.75+Math.floor(i/7)*.492,-1.798)
 drawers.push(q)
 box(q,i%4?oak:clay,0,0,.273,.514,.453,.12)
 plank(q,wood,0,-.17,0,.48,.073,.54)
 for(const s of [-1,1])plank(q,wood,s*.215,0,0,.045,.36,.55)
 plank(q,ivory,0,.08,.339,.29,.119,.021)
 ball(q,gold,0,-.08,.379,.071)
 if(i%5===1)n(6,j=>ball(q,j%2?red:moss,R()*.25-.13,.16,R()*.32-.14,.091,.091,.086,10))
 })
 function jar(x,y,z,s,c){
 const q=pivot(root,x,y,z,0,s)
 lathe(q,c,0,0,0,[[0,0],[.22,0],[.29,.1],[.31,.52],[.24,.61],[.16,.65],[.16,.72],[0,.72]],26)
 cyl(q,wood,0,.749,0,.203,.109);ring(q,gold,0,.695,0,.178,.021)
 box(q,ivory,0,.36,.298,.15,.31,.04)
 n(3,i=>plank(q,ink,0,.29+i*.068,.323,.09,.026,.011))
 }
 n(7,i=>jar(-2.56+i*.55,3.613,-1.97,.74,i%2?jade:ivory))
 for(let i=0;i<4;i++){
 box(root,wood,2.43,.66+i*.87,-2,1.88,.11,.77)
 n(4,j=>jar(1.81+j*.403,.72+i*.87,-1.94,.59+R()*.27,[jade,clay,purple,moss][(i+j)%4]))
 }
 box(root,wood,.46,.93,1.51,4.76,1.18,1.09)
 box(root,oak,.46,1.56,1.51,5,.22,1.21)
 n(4,i=>{box(root,red,-1.29+i*1.14,.93,2.066,1.02,.92,.055);ring(root,gold,-1.29+i*1.14,.93,2.129,.289,.019,true)})
 jar(-1.55,1.68,1.59,1,jade);jar(-.96,1.68,1.32,.78,clay)
 cyl(root,brass,1.51,1.74,1.49,.364,.126);cyl(root,gold,1.51,2.24,1.49,.048,1.06)
 const scale=group(root,1.51,2.73,1.49);box(scale,gold,0,0,0,1.654,.069,.064)
 for(const s of [-1,1]){
 const pan=group(scale,s*.764,0,0)
 n(3,(i,a,u,v)=>rod(pan,brass,[0,0,0],[.32*u,-.59,.32*v],.013))
 ball(pan,gold,0,-.6,0,.344,.088,.344)
 }
 const pot=pivot(root,-2.8,.38,1.78)
 lathe(pot,jade,0,0,0,[[.19,0],[.45,.66],[.45,.78],[.39,.81],[.38,.7]])
 n(31,i=>leaf(pot,i%3?moss:jade,0,.71,0,.74+R(),.24,.44,i*2.41,R()*.91))
 n(3,i=>{
 const x=-2.45+i*.51
 rod(root,ink,[x,4.61,-.05],[x,3.61,.02],.022)
 n(5,j=>{ball(root,clay,x,3.76-j*.29,.02,.172,.143,.172);cyl(root,moss,x,3.899-j*.29,.02,.108,.059)})
 })
 return(t,q)=>{drawers.forEach((m,i)=>m.position.z=-1.798+(i%5===1?q*.48:0));scale.rotation.z=.14*q*sin(t*2)}
 })
}

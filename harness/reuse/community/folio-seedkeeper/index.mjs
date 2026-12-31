import {craft} from '../folio-workshop/craft.mjs'
export function create(THREE){
 return craft(THREE,{size:6.69,center:2.53,angle:.56,elevation:.24,bg:['#77928b','#21243c']},({T,root,group,mesh,mat,ball,box,cyl,rod,ring,tube,lathe,surface,leaf,gold,brass,ink,ivory,n,pivot,light,plank,rivets,wheel,wood,oak,red,jade,steel,blue,lamp,sin,cos,PI,abs,R})=>{
 const butter=mat(0xffb336,.32,.29),dark=mat(0x26354a,.48,.27),green=mat(0x79b646)
 const bubble=mat(0x7cebf1,.1,.14,{transparent:true,opacity:.14,depthWrite:false})
 const eye=mat(0xbffff9,0,.19,{emissive:0x03efdc})
 const hull=group(root,0,2.37,0)
 ball(hull,dark,0,0,0,1.45,.86,1.13)
 box(hull,butter,0,.25,0,2.86,.98,2.24,.38)
 box(hull,dark,0,.26,1.045,2.34,.79,.31,.144)
 for(const s of [-1,1]){
 ring(hull,gold,s*.56,.284,1.224,.302,.035,true)
 ball(hull,ink,s*.56,.284,1.225,.269,.269,.136)
 ball(hull,eye,s*.56,.284,1.34,.108,.174,.04)
 n(3,i=>box(hull,red,s*(1.14+i*.094),.265,.95,.051,.4,.084))
 cyl(hull,steel,s*1.39,.182,0,.381,.35).rotation.z=PI/2
 cyl(hull,red,s*1.58,.182,0,.294,.114).rotation.z=PI/2
 rod(hull,ink,[1.1*s,.62,-.36],[1.46*s,1.7,-.61],.041)
 ball(hull,lamp,1.46*s,1.7,-.61,.12)
 }
 n(7,i=>box(hull,steel,(i-3)*.133,-.235,1.07,.069,.16,.045))
 cyl(hull,steel,0,.789,0,1.11,.194)
 ring(hull,gold,0,.94,0,.99,.06)
 cyl(hull,wood,0,.95,0,.97,.11)
 const dome=group(hull,0,.96,0)
 surface(dome,bubble,52,31,(u,v)=>[sin(2*PI*u)*cos(v*PI/2),sin(v*PI/2)*1.5,cos(2*PI*u)*cos(v*PI/2)])
 n(4,(i,a,u,v)=>tube(dome,brass,Array.from({length:18},(_,j)=>[u*cos(j*PI/34),1.5*sin(j*PI/34),v*cos(j*PI/34)]),.023))
 cyl(dome,gold,0,1.5,0,.25,.12)
 n(28,i=>leaf(dome,i%2?jade:green,.15*sin(i),.03,.15*cos(i),.27+R()*.69,.2,.33,i*2.41,R()))
 for(const [x,y,z] of [[0,1.19,0],[.41,.87,.17],[-.32,.94,-.34]]){
 rod(dome,green,[0,0,0],[x,y,z],.038)
 ball(dome,red,x,y,z,.247,.18,.247)
 n(7,(i,a,u,v)=>ball(dome,ivory,x+.175*u,y+.112,z+.175*v,.041))
 }
 const legs=[]
 for(const sx of [-1,1])for(const sz of [-1,1]){
 const q=pivot(root,1.13*sx,2.13,.61*sz,sx*PI/2-sx*sz*.65)
 const hip=group(q)
 function strut(seg,len,c){
 box(seg,c,0,-len*.5,0,.422,len,.413,.103)
 for(const s of [-1,1]){
 rod(seg,steel,[s*.24,-.17,0],[s*.24,-len+.13,0],.061)
 cyl(seg,ink,s*.21,0,0,.277,.183).rotation.z=PI/2
 cyl(seg,gold,s*.31,0,0,.178,.086,.178,8).rotation.z=PI/2
 }
 n(3,i=>plank(seg,ink,0,-len*.5+i*.083,.211,.37,.041,.035))
 }
 strut(hip,1.27,butter)
 const knee=group(hip,0,-1.27,0);strut(knee,1.73,dark)
 const toe=group(knee,0,-1.73,0)
 box(toe,butter,0,-.07,.095,.64,.29,.89,.113);box(toe,ink,0,-.224,.083,.66,.112,.92)
 legs.push({q,hip,knee,toe,s:sx*sz})
 }
 let phase=0
 return(t,m,dt)=>{
 phase+=m*dt*4.1
 hull.position.y=2.37+.055*m*sin(2*phase)
 hull.rotation.y=.066*m*cos(phase)
 legs.forEach(({q,hip,knee,toe,s})=>{
 const height=1.85-.37*m*Math.max(0,s*sin(phase)),reach=1.17+.39*m*s*cos(phase)
 const bend=Math.acos((height*height+reach*reach-1.27**2-1.73**2)/(2*1.27*1.73))
 const lift=Math.atan2(reach,height)+Math.atan2(1.73*sin(bend),1.27+1.73*cos(bend))
 hip.rotation.x=-lift;knee.rotation.x=bend;toe.rotation.x=lift-bend
 })
 }
 })
}

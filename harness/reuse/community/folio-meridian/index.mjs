import {sculpt,pi,tau,sin,cos} from '../atelier/sculpt.mjs'

// Brass differential orrery on a cutaway observatory floor.
export function create(T){
 const {root,group,mesh,mat,ball,box,cyl,rod,ring,lathe,tube,finish,gold,brass,ink,ivory}=sculpt(T)
 const green=mat(0x074344,.52,.27),wood=mat(0x622e25,.14,.39),blue=mat(0x10254b,.48,.29)
 const sun=mat(0xffe7b0,.1,.33,{emissive:0xffab4e,emissiveIntensity:2})
 const cyan=mat(0x85ffff,.28,.22,{emissive:0x29cbf6,emissiveIntensity:1.3})
 const base=group(root),dial=group(base,0,.67,0),mechanism=group(root,0,.69,0)
 const cycle=(count,f)=>{for(let i=0;i<count;i++){const a=tau*i/count;f(sin(a),cos(a),a,i)}}
 const radial=(p,x,y,z,a)=>{const q=group(p,x,y,z);q.rotation.y=a;return q}
 const layers=[]
 const fixed=[]
 function cog(p,x,y,z,teeth,r,color){
 const wheel=group(p,x,y,z),s=new T.Shape()
 cycle(teeth,(u,v,a,i)=>{
 for(const [b,l] of [[0,-1],[.22,1],[.56,1],[.78,-1]]){
 const angle=a+b*tau/teeth,d=r*(1+l*1.37/teeth)
 s[i===0&&b===0?'moveTo':'lineTo'](d*cos(angle),d*sin(angle))
 }
 })
 s.closePath()
 const hole=new T.Path();hole.absarc(0,0,r*.79,0,tau,true);s.holes.push(hole)
 const geo=new T.ExtrudeGeometry(s,{depth:.062,bevelSegments:2,bevelSize:.006,bevelThickness:.008,curveSegments:48})
 mesh(wheel,geo,color,0,.031,0).rotation.x=pi/2
 for(let i=0;i<3;i++)box(wheel,color,0,0,0,r*1.68,.059,r*.095,.006).rotation.y=i*pi/3
 cyl(wheel,brass,0,0,0,r*.24,.14);cyl(wheel,gold,0,.084,0,r*.18,.05,r*.18,8)
 ring(wheel,gold,0,.038,0,r*.83,.016)
 cycle(6,(u,v)=>ball(wheel,ink,u*r*.867,.044,v*r*.867,.028,.018,.028,8))
 fixed.push(wheel);return wheel
 }
 // Lacquered plinth with a sunburst inlay.
 cyl(base,ink,0,.08,0,4.55,.18,4.43,96)
 cyl(base,wood,0,.29,0,4.44,.28,4.5,96)
 cyl(base,blue,0,.5,0,4.29,.18,4.42,96)
 cyl(base,green,0,.6,0,3.93,.08,3.93,96)
 for(const [y,r,w] of [[.09,4.54,.064],[.39,4.45,.049],[.56,4.3,.033],[.61,4.1,.025],[.64,3.93,.05],[.65,3.52,.02],[.65,3.39,.013],[.655,2.35,.036]])ring(base,gold,0,y,0,r,w)
 cycle(120,(x,z,a,i)=>{
 const p=radial(dial,x*3.69,0,z*3.69,a)
 box(p,i%10?gold:ivory,0,0,0,i%5?.019:.048,.015,i%5?.126:.3,0)
 if(i%5===0){
 const q=radial(base,0,.66,0,a)
 const geo=new T.BufferGeometry()
 geo.setAttribute('position',new T.Float32BufferAttribute([-.16,0,2.26,.16,0,2.26,0,0,i%10?2.82:3.33],3))
 geo.computeVertexNormals();mesh(q,geo,i%10?brass:gold)
 ball(q,cyan,0,.025,3.48,.045,.035,.045,10)
 }
 })
 cycle(32,(x,z,a)=>{const p=radial(base,4.47*x,.274,4.47*z,a);box(p,gold,0,0,0,.14,.14,.06,.01).rotation.z=pi/4})
 // Brass chapter ring with individually set strokes.
 const numerals=['VI','V','IV','III','II','I','XII','XI','X','IX','VIII','VII']
 cycle(12,(x,z,a,i)=>{
 const q=radial(base,x*3.06,.672,z*3.06,a+pi/12)
 q.position.set(3.06*sin(a+pi/12),.674,3.06*cos(a+pi/12))
 const word=numerals[i]
 for(let j=0;j<word.length;j++){
 const u=(j-(word.length-1)/2)*.143
 const stroke=(l,h)=>rod(q,ivory,[u+l,0,-.132],[u+h,0,.132],.016)
 if(word[j]==='I')stroke(0,0)
 else if(word[j]==='V'){stroke(-.065,0);stroke(.065,0)}
 else {stroke(-.061,.061);stroke(.061,-.061)}
 }
 })
 // Half drum, lancets and hanging lamps.
 for(let i=-5;i<=5;i++){
 const a=pi+i*pi/10,p=radial(base,sin(a)*4.05,.62,cos(a)*4.05,a)
 const h=3.85-.038*i*i
 lathe(p,brass,0,0,0,[[.28,0],[.28,.16],[.22,.2],[.19,.34],[.13,.41],[.115,h-.28],[.23,h-.17],[.24,h],[0,h]])
 for(const y of [.15,.38,h-.28,h-.13,h])ring(p,gold,0,y,0,y<.35||y>h-.2?.242:.155,.026)
 ball(p,cyan,0,h+.15,0,.126,.19,.126)
 if(i<5){
 const b=a+pi/20,q=radial(base,3.995*sin(b),.62,3.995*cos(b),b)
 const top=3.85-.038*(i+.5)**2
 for(const s of [-1,1]){
 tube(q,gold,[[s*.63,top-.8,0],[s*.57,top-.33,0],[s*.34,top+.04,0],[0,top+.34,0]],.046)
 tube(q,brass,[[s*.62,.58,0],[s*.39,.48,0],[0,.58,0]],.04)
 }
 const pane=new T.Shape()
 pane.moveTo(-.56,.49);pane.lineTo(-.56,top-.74);pane.quadraticCurveTo(-.55,top-.19,0,top+.22);pane.quadraticCurveTo(.55,top-.19,.56,top-.74);pane.lineTo(.56,.49)
 mesh(q,new T.ShapeGeometry(pane),i%2?blue:green,0,0,.12)
 for(const side of [-1,1]){
 for(let k=0;k<4;k++){
 const yy=.59+k*.45
 rod(q,brass,[side*.52,yy,.072],[0,yy+.45,.072],.016)
 rod(q,brass,[side*.52,yy+.45,.072],[0,yy,.072],.016)
 ball(q,gold,side*.26,yy+.225,.07,.043,.043,.043,8)
 }}
 box(q,wood,0,.26,0,1.26,.52,.16)
 box(q,gold,0,.52,0,1.28,.055,.22)
 ring(q,gold,0,top-.17,0,.25,.025,true)
 rod(q,brass,[0,top+.31,0],[0,top-.79,0],.018)
 ball(q,sun,0,top-.85,0,.095,.18,.095)
 for(const s of [-1,1])cyl(q,gold,0,top-.85+s*.16,0,.092,.048)
 }
 }
 lathe(mechanism,blue,0,0,0,[[0,0],[2.12,0],[2.12,.14],[1.96,.22],[1.94,.3],[0,.3]])
 for(const y of [.04,.15,.25])ring(mechanism,gold,0,y,0,y<.2?2.11:1.95,.045)
 const drive=cog(mechanism,0,.48,0,48,1.14,gold)
 const satellites=[]
 cycle(6,(x,z,a,i)=>{
 const q=group(mechanism,1.71*x,0,1.71*z)
 cyl(q,brass,0,.44,0,.094,.34)
 satellites.push(cog(q,0,.48,0,24,.57,i%2?brass:gold))
 })
 lathe(mechanism,green,0,.54,0,[[.69,0],[.69,.1],[.41,.17],[.35,.32],[.21,.39],[.16,1.7],[.34,1.92],[0,2]])
 for(const y of [.64,.76,1.08,1.38,1.7,2.19,2.4])ring(mechanism,gold,0,y,0,y<.7?.68:y<.8?.393:.217,.045)
 const center=group(mechanism,0,2.91,0)
 ball(center,sun,0,0,0,.58,.58,.58,56)
 cycle(13,(x,z,a)=>{ring(center,gold,0,0,0,.595,.013,true).rotation.y=a*.5})
 const point=new T.PointLight(0xffa440,17,8,2);center.add(point)
 for(let j=0;j<3;j++){
 const cradle=group(center);cradle.rotation.z=[.47,-.79,1.17][j];cradle.rotation.y=j*1.95
 const r=1.38+j*.62
 for(const off of [-.045,.045])ring(cradle,gold,0,off,0,r,.024)
 cycle(48,(x,z,a,i)=>{box(cradle,brass,x*r,0,z*r,.028,.107,i%4?.034:.12,0).rotation.y=a})
 const arm=group(cradle),planet=group(arm,r,0,0),size=[.18,.29,.38][j]
 ball(planet,[cyan,green,mat(0xc56035,.38,.4)][j],0,0,0,size)
 const tilt=group(planet);tilt.rotation.z=.44
 ring(tilt,gold,0,0,0,size*1.09,.022)
 if(j===2)for(let i=0;i<5;i++)ring(tilt,i%2?ivory:gold,0,0,0,size*1.4+i*.045,.018)
 if(j===1){
 cycle(11,(x,z,a,i)=>ball(planet,ivory,size*x*.96,.092*sin(i*3),size*z*.96,.06,.038,.05,10))
 ball(planet,ivory,.53,.16,0,.069)
 }
 rod(arm,gold,[0,0,0],[r-size,0,0],.025)
 ball(arm,brass,-r,0,0,.106)
 rod(arm,brass,[-r,0,0],[0,0,0],.02)
 fixed.push(arm);layers.push({cradle,arm})
 }
 // Bake rigid subassemblies separately so the planet carriers remain movable.
 function batch(p){
 p.updateWorldMatrix(true,true)
 const inv=p.matrixWorld.clone().invert(),sets=new Map()
 p.traverse(m=>{
 if(!m.isMesh)return
 if(!sets.has(m.material))sets.set(m.material,[])
 sets.get(m.material).push(m)
 })
 for(const [material,set] of sets)if(set.length>1){
 const xyz=[],normals=[],indices=[]
 for(const item of set){
 const geo=item.geometry.clone().applyMatrix4(inv.clone().multiply(item.matrixWorld))
 const offset=xyz.length/3
 for(const v of geo.attributes.position.array)xyz.push(v)
 for(const v of geo.attributes.normal.array)normals.push(v)
 if(geo.index){for(const id of geo.index.array)indices.push(offset+id)}
 else for(let i=0;i<geo.attributes.position.count;i++)indices.push(offset+i)
 item.removeFromParent();geo.dispose()
 }
 const geo=new T.BufferGeometry()
 geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
 geo.setAttribute('normal',new T.Float32BufferAttribute(normals,3))
 geo.setIndex(indices);mesh(p,geo,material)
 }
 }
 batch(base)
 fixed.forEach(batch)
 for(const {cradle,arm} of layers){arm.removeFromParent();batch(cradle);cradle.add(arm)}
 let time=0,e=0,exploded=false,rate=1
 return {...finish(dt=>{
 time+=dt*rate;e+=(Number(exploded)-e)*(1-Math.exp(-dt*4))
 drive.rotation.y=time*.32;drive.position.y=.48+e*.43
 satellites.forEach((q,i)=>{q.rotation.y=-time*.64+.13;q.position.y=.48+e*(i%2?.85:.43)})
 center.position.y=2.91+e*.57
 layers.forEach(({arm,cradle},i)=>{arm.rotation.y=[1.1,-.61,.32][i]*time+i*1.9;cradle.position.y=(i-1)*e*1.32})
 }),explode(){return exploded=!exploded},speed(v){rate=v}}
}

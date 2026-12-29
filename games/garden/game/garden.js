import {T,scene,canvas,v,mat,lit,group,cyl,box,orb,line,ring,rock,batch,world,look,pick,run,tr,ui,label,tone,chime,time,portrait,w,h,clamp,ease,pi,tau,rng} from './core.js'
import {glass,conservatory} from './conservatory.js'
const breeze=conservatory()
const garden=group(),paint=[0xf66948,0xffc429,0xab7ee9],brown=0x975731,leaf=0x508439
function flowers(root,x,y,z,scale,index){
 const g=group(root,x,y,z);g.scale.setScalar(scale)
 const pot=0xb6643c;cyl(g,pot,0,.29,0,.45,.6,.33);cyl(g,0xd8814c,0,.56,0,.49,.14);cyl(g,0x68412b,0,.64,0,.44,.04)
 const blossoms=group(g,0,.65,0)
 for(let j=0;j<8;j++){
  const x=.4*Math.cos(j*2.4),z=.38*Math.sin(j*2.4),y=.36+rng()*.43
  line(blossoms,leaf,[0,0,0],[x,y,z],.024)
  orb(blossoms,leaf,x,y*.45,z,.11,.26,.08).rotation.z=j
  const bloom=group(blossoms,x,y,z);bloom.rotation.x=-.36-rng()*.8
  for(let u=0;u<12;u++){
   let a=u*tau/12
   orb(bloom,paint[index],.13*Math.cos(a),.13*Math.sin(a),0,.121,.044,.035).rotation.z=a
  }
  orb(bloom,0x995424,0,0,.065,.091,.091,.063)
  for(let k=0;k<10;k++)orb(bloom,k%2?0xffcd44:0xffae37,.069*Math.cos(k*2.4),.069*Math.sin(k*2.4),.108,.022,.022,.021)
 }
 batch(blossoms);return blossoms
}
for(let i=0;i<24;i++)flowers(garden,(i%2?1:-1)*(3.96+rng()*2),-.36,rng()*3.1-2,1.25+rng()*.56,i%3)
const foreground=group()
for(const d of [-1,1]){
 box(foreground,brown,d*2.61,-.65,2.13,.27,.86,.27)
 line(foreground,brown,[d*2.61,-.89,2.14],[d*1.93,-.29,2.14],.088)
 flowers(foreground,d*2.44,-1.05,3.34,.97,d===1?2:1)
 flowers(foreground,d*1.79,-1.05,4.28,.71,d===1?1:0)
 flowers(foreground,d*2.36,-1.05,5.22,1.17,d===1?0:2)
}
for(let i=-6;i<=6;i++)for(let j=0;j<8;j++)
 box(foreground,(i+j)%2?0x927962:0x806a56,i*.86,-1.085,2.59+j*.86,.84,.09,.84)
batch(foreground)
batch(garden)
const puzzles=[[[6,4,2],[2,2,2]],[[5,3,2],[1,3,1]],[[10,7,3],[1,6,3]],[[8,5,3],[4,4,0]]]
const rim=mat(0xc8f4ee,{transparent:true,opacity:.69,roughness:.28})
const tide={value:0}
const water=new T.ShaderMaterial({transparent:true,side:T.DoubleSide,depthWrite:false,uniforms:{t:tide},
 vertexShader:`varying vec3 N,V,P;void main(){P=position;N=normalMatrix*normal;vec4 mv=modelViewMatrix*vec4(position,1.);V=-mv.xyz;gl_Position=projectionMatrix*mv;}`,
 fragmentShader:`varying vec3 N,V,P;uniform float t;
 void main(){
 float a=abs(dot(normalize(N),normalize(V)));
 float k=pow(1.-a,2.2);
 float caustic=sin(11.*P.x+1.33*sin(P.y*7.+t))+sin(10.*P.z+P.y*3.-t);
 float band=pow(max(0.,1.-abs(caustic)*.62),6.)*exp(-P.y*3.);
 vec3 c=mix(vec3(.003,.092,.156),vec3(.009,.54,.57),.47*k+.53*smoothstep(.02,1.67,P.y));
 c+=vec3(.17,.68,.54)*(k*.74+.35*band);
 gl_FragColor=vec4(c,.73+.17*k);
 #include <colorspace_fragment>
 }`})
const red=lit(0xff4625),cream=lit(0xfff3c0)
const jars=[],blooms=[],heights=[],fluids=[],marks=[],highlight=[],hit=[]
for(let i=0;i<3;i++){
 const x=(i-1)*2.28
 const g=group(scene,x,.05,0);jars.push(g)
 const body=group(g);heights.push(body)
 cyl(body,glass,0,.5,0,.72,1).renderOrder=3
 ring(g,rim,0,0,0,.69,.044)
 const mouth=group(g);mouth.name='rim'
 ring(mouth,rim,0,0,0,.723,.049);ring(mouth,0xd69c50,0,-.11,0,.729,.034)
 for(let j=1;j<=10;j++)box(body,lit(0xfff7de),-.32,j/11,.65,j%2?.063:.114,.007,.016).rotation.y=-.46
 const m=ring(g,red,0,0,0,.75,.022);m.renderOrder=5;marks.push(m)
 const geo=new T.CylinderGeometry(.688,.688,1,48,1,false)
 const f=meshFluid(g,geo);fluids.push(f)
 highlight.push(ring(scene,cream,x,.034,0,.91,.039))
 blooms.push(flowers(scene,x+.64,0,-1.08,.85,i))
 hit.push(cyl(g,lit(0xffffff,{visible:false}),0,1,0,.87,2))
}
function meshFluid(g,geo){
 const f=new T.Mesh(geo,water);f.renderOrder=1;f.frustumCulled=false;g.add(f)
 const surf=new T.Mesh(new T.CircleGeometry(.69,48),mat(0x69e1db,{side:T.DoubleSide}))
 surf.rotation.x=-pi/2;surf.renderOrder=2;surf.frustumCulled=false;g.add(surf)
 const pos=geo.attributes.position,top=Array.from({length:pos.count},(_,i)=>pos.getY(i)>0)
 return (frac,H,angle)=>{
  f.visible=surf.visible=frac>.001;if(!f.visible)return
  const slope=-Math.tan(angle),minY=.035
  let lo=-1-Math.abs(slope),hi=H+1+Math.abs(slope)
  for(let k=0;k<12;k++){
   const mid=(lo+hi)/2;let vol=0,area=0
   for(let n=-12;n<=12;n++){const u=n/12,r=Math.sqrt(1-u*u);area+=r;vol+=r*clamp((mid+u*.688*slope)/H)}
   if(vol/area>frac)hi=mid;else lo=mid
  }
  const level=x=>Math.max(minY,Math.min(H,lo+slope*x))
  for(let j=0;j<pos.count;j++)pos.setY(j,top[j]?level(pos.getX(j)):minY)
  pos.needsUpdate=true
  const p=surf.geometry.attributes.position
  for(let j=0;j<p.count;j++)p.setZ(j,level(p.getX(j)))
  p.needsUpdate=true;surf.geometry.computeVertexNormals()
 }
}
const stream=group()
cyl(stream,mat(0x36cbdf,{transparent:true,opacity:.76}),0,0,0,.079,1,.054)
cyl(stream,lit(0xcefff7),-.026,0,.057,.011,1)
const ripple=ring(scene,lit(0xd1fff8,{transparent:true,opacity:.82}),0,0,0,.5,.014)
const pearls=Array.from({length:11},()=>orb(scene,lit(0xcafaf6),0,0,0,.026,.04,.026))
// Solve for the incline at which the remaining volume reaches the low lip.
function pourAngle(ratio,height){
 let a=.02,b=1.549
 for(let step=0;step<10;step++){
  const mid=(a+b)*.5,k=.688*Math.tan(mid)/height
  let sum=0,area=0
  for(let j=-12;j<=12;j++){
   const x=j/12,w=Math.sqrt(1-x*x)
   sum+=w*clamp(1-k*(1-x));area+=w
  }
  if(sum>ratio*area)a=mid;else b=mid
 }
 return (a+b)*.5
}
// Each matching water level draws a butterfly to the corresponding flower.
const butterflies=paint.map((_,i)=>{
 const body=group(),wings=[]
 orb(body,0x482f24,0,0,0,.027,.12,.03)
 for(const d of [-1,1]){
  const wing=group(body)
  for(const [x,y,r] of [[.118,.075,.13],[.093,-.064,.084]]){
   orb(wing,0x422e28,d*x,y,0,r,.91*r,.019)
   orb(wing,[0xffb321,0x69d6ff,0xff978c][i],d*x*.92,y,.015,r*.81,r*.74,.016)
   orb(wing,0xfff1c0,d*x*1.53,y+.027,.031,.022,.022,.009)
  }
  line(body,0x422e28,[0,.1,0],[d*.05,.173,0],.007)
  wings.push(wing)
 }
 return {body,wings,arrival:0}
})
const forecast=Array.from({length:3},()=>{
 const o=group()
 for(let k=0;k<22;k++){
  const a=k*tau/22,b=a+.167
  line(o,cream,[.788*Math.sin(a),0,.788*Math.cos(a)],[.788*Math.sin(b),0,.788*Math.cos(b)],.014)
 }
 return batch(o)
})
let best,level,amount,cap,target,history,move,selected,win,tip,down,bearing=0
const H=i=>1.08+cap[i]*.185
function load(n){
 level=n;[cap,target]=puzzles[n];amount=[cap[0],0,0];move=null;win=false;history=[];selected=-1;tip=null;best=solve().length;menu()
}
function pour(a,i,j){
 if(i===j||i<0||j<0)return
 const d=Math.min(a[i],cap[j]-a[j])
 if(d>0){const b=a.slice();b[i]-=d;b[j]+=d;return b}
}
function solve(){
 const q=[[amount,[]]],seen=new Set()
 for(const [a,path] of q){
  if(a.join()===target.join())return path
  if(seen.has(a.join()))continue
  seen.add(a.join())
  for(let i=0;i<3;i++)for(let j=0;j<3;j++){const b=pour(a,i,j);if(b)q.push([b,[...path,[i,j]]])}
 }
}
function pickJar(i){
 if(move||win)return
 tip=null
 if(i<0||selected===i)selected=-1
 else if(selected<0){
  if(amount[i]){selected=i;tone(392+60*i)}
  else tip=()=>tr('这只瓶子里没水。','This one is empty.','Lọ này không có nước.')
 }else{
  const to=pour(amount,selected,i)
  if(to){
   history.push(amount);move={a:selected,b:i,to,f:0};selected=-1
   for(let j=0;j<8;j++)tone(310+22*j+50*Math.sin(j),.28,.035,.4+j*.066)
  }else tip=()=>tr('这只装不下了，换一只。','This jar is full.','Lọ này đầy rồi, đổi lọ khác đi.')
 }
 menu()
}
function undo(){if(history.length&&!win){amount=history.pop();move=null;tip=null;selected=-1;menu()}}
function help(){
 if(move)return
 const a=solve()?.[0]
 if(a){selected=a[0];tip=()=>tr('把第 '+(a[0]+1)+' 瓶的水倒进第 '+(a[1]+1)+' 瓶。','Pour from jar '+(a[0]+1)+' to jar '+(a[1]+1)+'.','Rót nước từ lọ '+(a[0]+1)+' sang lọ '+(a[1]+1)+'.')}
 else tip=()=>tr('这一步走不通，撤回试试。','Try undoing a pour.','Bước này không thông, thử hoàn tác xem.')
 menu()
}
function menu(){
 const end=level===3
 ui(tr('三只玻璃瓶','Three Glass Jars','Ba lọ thủy tinh'),tr('花圃 ','Garden ','Vườn hoa ')+(level+1)+' / 4   ·   '+tr('倒了 '+history.length+' 次',history.length+' pours',history.length+' lần rót')+tr('  ·  最少 '+best+' 次','  ·  Best possible '+best,'  ·  Ít nhất '+best+' lần'),
 win?(end?tr('四片花圃都浇好了！','All four gardens watered! ','Cả bốn vườn hoa đều được tưới xong! '):tr('蝴蝶都飞来了！','The butterflies are here! ','Bướm bay đến hết rồi! '))+(history.length===best?tr('一次也没多倒。','Perfect pours.','Không rót thừa lần nào.'):tr('还能少倒 '+(history.length-best)+' 次。','Try saving '+(history.length-best)+' pours.','Còn có thể rót ít hơn '+(history.length-best)+' lần.')):move?tr('水正在往第 '+(move.b+1)+' 瓶里流。','Pouring into jar '+(move.b+1)+'.','Nước đang chảy vào lọ '+(move.b+1)+'.'):tip?tip():(selected<0?tr('先点出水的瓶子，再点接水的。水面要对准红线。','Tap two jars to pour. Match the red marks.','Chạm lọ rót nước trước, rồi chạm lọ nhận nước. Mặt nước phải khớp vạch đỏ.'):tr('虚线是倒完后的水位，选一只接水吧。','The dotted lines show the new levels. Pick a jar.','Đường đứt nét là mực nước sau khi rót, chọn một lọ để nhận nước nhé.')),
 win?[[end?tr('再玩一次','Play again','Chơi lại'):tr('下一片花圃','Next garden','Vườn hoa tiếp theo'),()=>load((level+1)%4),true,'next'],[tr('再试这题','Retry','Thử lại bài này'),()=>load(level),false,'again']]:[[tr('撤回','Undo','Hoàn tác'),undo,false,'undo'],[tr('提示','Hint','Gợi ý'),help,false,'hint']])
}
function tick(dt){
 if(move){
  move.f+=dt/1.42
  if(move.f>=1){
   amount=move.to;move=null;win=amount.join()===target.join();if(win)chime();menu()
  }
 }
}
function frame(dt){
 tick(dt)
 foreground.visible=portrait;breeze(time);const z=Math.max(7.58,8.1*h/w)+.88*Math.sin((move?.f||0)*pi)
 scene.fog.density=.37/z
 look(bearing+Math.sin(time*.34)*.16,1.18+z*.33,z,0,1.21+.41*Math.sin((move?.f||0)*pi),0,45)
 const f=move?.f||0,p=ease(f/.31)*ease((1-f)/.31),q=ease((f-.31)/.38)
 tide.value=time;stream.visible=ripple.visible=false;pearls.forEach(o=>o.visible=false)
 for(let i=0;i<3;i++){
  const g=jars[i],height=H(i),n=move?amount[i]+(move.to[i]-amount[i])*q:amount[i]
  for(let j=1;j<=10;j++){
   const tick=heights[i].children[j];tick.visible=j<cap[i];tick.position.y=j/cap[i]
  }
  heights[i].scale.y=height;g.getObjectByName('rim').position.y=height
  hit[i].position.y=height/2;hit[i].scale.y=height
  g.position.set((i-1)*2.28,.108+(i===selected?.23:0),0);g.rotation.z=0
  if(move?.a===i){
   const sign=Math.sign(move.b-i),tilt=sign*pourAngle(n/cap[i],height),mouth=v(sign*.71,height,0).applyAxisAngle(v(0,0,1),-tilt)
   const top=v((move.b-1)*2.28,H(move.b)+.93,.06)
   g.position.lerp(top.clone().sub(mouth),p);g.position.y+=1.14*Math.sin(p*pi)
   g.position.z+=1.31*Math.sin(p*pi)
   g.rotation.z=-tilt*p
   if(f>.31&&f<.69){
    const j=move.b,level=.12+H(j)*(amount[j]+(move.to[j]-amount[j])*q)/cap[j]
    const w=.38+.75*Math.sin(q*pi)
    stream.visible=ripple.visible=true
    stream.position.set(top.x,(top.y+level)/2,.06);stream.scale.set(w,top.y-level+.08,w)
    ripple.position.set(top.x,level+.02,.06);ripple.scale.setScalar(.22+(time*4)%1)
    pearls.forEach((o,k)=>{
     const t=(time*3.4+k*.618)%1,r=.46*t
     o.visible=true;o.position.set(top.x+r*Math.cos(k*2.4),level+.19*Math.sin(t*pi),.06+r*Math.sin(k*2.4))
    })
   }
  }
  marks[i].position.y=Math.max(.055,target[i]*height/cap[i])
  fluids[i](n/cap[i],height,g.rotation.z)
  highlight[i].visible=i===selected
  const result=selected>=0&&!win&&!move?pour(amount,selected,i):null
  forecast[i].visible=!!result
  if(result){
   const next=.108+result[i]*height/cap[i]
   forecast[i].position.set((i-1)*2.28,next,0)
   forecast[i].rotation.y=time*.43
  }
  label(i+6,v((i-1)*2.28,height+.54,0),result?tr('可倒入 '+(result[i]-amount[i]),'Fits '+(result[i]-amount[i]),'Rót thêm được '+(result[i]-amount[i])):'','hot')
  blooms[i].scale.y+=((n===target[i]?2.46:.64)-blooms[i].scale.y)*Math.min(1,dt*5)
  const b=butterflies[i],phase=time*1.95+i*2.5
  b.arrival+=((n===target[i]&&!move?1:0)-b.arrival)*(1-Math.exp(-dt*3))
  const a=b.arrival
  b.body.visible=a>.015
  b.body.position.set((i-1)*2.28+.42+.46*Math.cos(phase)+(i-1)*3*(1-a),2.95+.16*Math.sin(phase*1.8)+1.5*(1-a),-.8+.43*Math.cos(phase*1.5))
  b.body.rotation.set(-.37,.31*Math.sin(phase),.48*Math.sin(phase+.9))
  b.wings.forEach((wing,j)=>wing.rotation.y=(j?1:-1)*(.71+.58*Math.sin(time*17+i)))
  label(i,v((i-1)*2.28,.2,1.28),move?.a===i?'':Math.round(n)+' / '+cap[i],target[i]===n?'good':selected===i?'hot':'')
  label(i+3,v((i-1)*2.28+.43,marks[i].position.y+.08+(i===selected?.23:0),.84),move?.a===i?'':String(target[i]),'hot')
 }
}
canvas.onpointerdown=e=>{down=pick(e,hit);canvas.setPointerCapture(e.pointerId)}
canvas.onpointermove=e=>{bearing=clamp(e.clientX/w)*.72-.36}
canvas.onpointerup=e=>{const j=pick(e,hit);if(!move&&down>=0&&j>=0&&down!==j&&amount[down])selected=down;pickJar(j);down=-1}
addEventListener('keydown',e=>{if('123'.includes(e.key))pickJar(Number(e.key)-1);if(e.key==='Backspace')undo()})
run({ui:menu,frame,reset:()=>load(0),status:()=>win&&level===3?'won':'playing',state:()=>({level,amount,cap,target,win,best,pours:history.length,busy:!!move}),step(a){if(a==='next'&&win)load((level+1)%4);else if(Array.isArray(a)){selected=a[0];pickJar(a[1]);tick(2)}}})

import {sing,quiet,look,pluck,T,v,group,mesh,glow,lit,scene,camera,canvas,project,run,time,pi,tau,clamp,tr,w,h,rng,$} from './harp-core.js'
import {sea} from './depth.js'
const clock={value:0},underwater=sea(clock)
const lyre=group(),dials=[],wire=[],keys=[],flares=[],particles=[]
const palette=[0xff8f67,0xffd164,0x65f9c9,0x64d9ff,0xc99bff]
const sound=[261.626,293.665,329.628,391.995,440]
function jewel(type,dye){
 return new T.ShaderMaterial({side:T.DoubleSide,uniforms:{t:clock,mode:{value:type},dye:{value:new T.Color(dye)},amp:{value:0}},
 vertexShader:`varying vec3 N,V,W;varying vec2 st;
 void main(){W=(modelMatrix*vec4(position,1.)).xyz;vec4 m=modelViewMatrix*vec4(position,1.);V=-m.xyz;N=normalMatrix*normal;st=uv;gl_Position=projectionMatrix*m;}`,
 fragmentShader:`varying vec3 N,V,W;varying vec2 st;uniform int mode;uniform vec3 dye;uniform float t,amp;
 void main(){
 vec3 n=normalize(N),v=normalize(V);if(dot(n,v)<0.)n=-n;
 vec3 r=reflect(-v,n);
 float f=pow(1.-abs(dot(n,v)),2.5);
 float a=atan(r.x,r.z);
 float l=max(0.,dot(n,normalize(vec3(.26,.89,.38))));
 float pin=pow(max(0.,dot(n,normalize(vec3(-.39,.51,.77)))),78.);
 float soft=pow(max(0.,dot(n,normalize(vec3(-.34,.57,.78)))),9.);
 float etch=sin(71.*W.y+29.*W.x)*.014;
 float k=sin(a*3.1+r.y*6.);
 float shine=.32*pow(.5+.5*k,15.)+1.35*exp(-23.*abs(r.y-.52+.22*sin(a*4.)))+.48*exp(-22.*abs(r.y+.38));
 vec3 sky=vec3(.24,.78,1.)*pow(max(r.y,0.),2.);
 float wave=sin(W.x*4.+t*.67+sin(W.y*3.))+cos(4.*W.y-t*.43)+sin(W.x*2.-W.y*3.+t*.8);
 float ripple=exp(-5.*abs(wave))*.49;
 vec3 c;
 if(mode==0){
  c=mix(vec3(.119,.035,.007),vec3(.96,.52,.128),.2+.74*l+.13*k+etch);
  c+=vec3(1.,.79,.43)*(shine+soft*.59+f*.86+ripple)+pin+sky*.42;
 }else if(mode==1){
  float stripe=pow(.5+.5*cos(192.*st.y),3.);
  c=dye*(.14+.59*l+.39*stripe+.2*sin(W.y*9.+W.x*5.)+ripple);
  c+=sky*.35+vec3(.39,.91,.96)*(.27*shine+.68*f+.39*soft)+pin;
 }else{
  vec3 iris=.55+.45*cos(6.*n.y+2.8*n.x+vec3(0.,2.,4.)+sin(W.x+W.y+t*.36));
  c=dye*(.52+.38*l+.32*n.y+amp)+iris*.22+vec3(.7,.89,1.)*(.52*soft+f*.93+.18*shine)+pin*1.75;
  if(mode==3)c=dye*(.49+.85*abs(n.y)+amp*2.)+.35*iris*dye+.67*soft+pin+f*.7+vec3(.8,.97,1.)*exp(-26.*abs(n.y+.52-n.x*.2));
 }
 gl_FragColor=vec4(c,1.);
 #include <colorspace_fragment>
 }`})
}
const gold=jewel(0,0),teal=jewel(1,0x087583),aqua=jewel(1,0x35bfbb),ivory=jewel(2,0xffe4bf),blue=jewel(1,0x164777)
const sphereGeo=new T.SphereGeometry(1,28,20)
function bead(p,m,x,y,z,r,ry=r,rz=r){return mesh(p,sphereGeo,m,x,y,z,r,ry,rz)}
function grid(nx,ny,position){
 const g=new T.PlaneGeometry(1,1,nx,ny),p=g.attributes.position
 for(let j=0;j<=ny;j++)for(let i=0;i<=nx;i++)p.setXYZ(j*(nx+1)+i,...position(i/nx,j/ny))
 p.needsUpdate=true;g.computeVertexNormals();return g
}
const path=pts=>new T.CatmullRomCurve3(pts.map(a=>v(...a)))
function stem(p,m,pts,r,n=32){
 const c=path(pts)
 return mesh(p,new T.TubeGeometry(c,n,r,9,false),m)
}
function surround(p,m,x,y,z,r,width){
 return mesh(p,new T.TorusGeometry(r,width,10,64),m,x,y,z)
}
function blade(p,m,x,y,z,length,width,rot,bend){
 const o=group(p,x,y,z);o.rotation.z=rot
 const point=(u,b)=>[u*u*bend+Math.pow(Math.sin(u*pi),.71)*width*b,u*length,.13*Math.sin(u*pi)*(1.-Math.abs(b))+.069*Math.sin(u*pi)]
 mesh(o,grid(28,10,(u,w)=>point(u,w*2-1)),m)
 for(const d of [-1,1,0])stem(o,gold,Array.from({length:10},(_,i)=>point(i/9,d)),d?.016:.009,18)
}
const frame=group(lyre)
for(let d of [-1,1]){
 const pts=[[0,-2.23,.0],[1.15,-2.1,0],[2.1,-1.65,0],[2.65,-.92,0],[2.84,.04,0],[2.73,.96,0],[2.42,1.71,0],[2.43,2.17,0],[2.82,2.4,0],[3.07,2.16,0],[2.98,1.92,.02],[2.8,1.96,.035]].map(([x,y,z])=>[d*x,y,z])
 const arc=path(pts)
 function profile(t,k){
  const pos=arc.getPoint(t),dir=arc.getTangent(t)
  const r=.19+.14*Math.sin(t*pi*1.5+.56)+.106*Math.exp(-Math.pow((t-.66)/.1,2))
  const a=r*Math.cos(k)
  return [pos.x-d*dir.y*a,pos.y+d*dir.x*a,pos.z+.79*r*Math.sin(k)]
 }
 mesh(frame,grid(186,36,(u,b)=>profile(u,b*tau)),teal)
 for(const k of [.22,.63,2.48,2.94])stem(frame,gold,Array.from({length:82},(_,i)=>profile(i/81,k)),k<.3||k>2.9?.051:.019,160)
 for(let i=0;i<35;i++){
  const u=.082+.56*i/34
  const a=profile(u,pi/2)
  bead(frame,i%6===0?ivory:gold,...a,i%6===0?.067:.023)
 }
 bead(frame,ivory,2.82*d,2.085,.09,.131)
 surround(frame,gold,2.82*d,2.085,.06,.145,.024)
 for(let i=0;i<6;i++){
  const g=group(frame,d*(2.18+.34*Math.sin(i*.63)),-1.84+i*.276,-.17)
  g.scale.x=d
  blade(g,i%3===0?blue:i%3===1?aqua:teal,0,0,0,.82+i*.115,.186,-1.12+.131*i,.113)
 }
 for(let j=0;j<3;j++){
  const g=group(frame,d*(2.45+.024*j),1.35+.045*j,-.11)
  g.scale.x=d
  blade(g,j===0?blue:aqua,0,0,0,1.18-.16*j,.147,-1.13+j*.235,.018)
 }
 const curl=[]
 for(let k=0;k<=55;k++){
  const a=k/55*7,r=.42*(1-k/66)
  curl.push([d*(1.77+r*Math.sin(a)), -1.7-r*Math.cos(a),.28])
 }
 stem(frame,gold,curl,.031,68)
}
const archY=x=>1.59+.53*(x/2.46)**2+.065*Math.cos(2.35*x)
for(const [m,r,z,y] of [[gold,.133,0,0],[teal,.104,.058,0],[gold,.023,.137,.066],[gold,.023,.137,-.066]]){
 stem(frame,m,Array.from({length:37},(_,i)=>{const x=i/36*4.94-2.47;return [x,archY(x)+y,z]}),r,86)
}
const footY=x=>-1.74+.29*(x/2)**2
stem(frame,gold,[[-2.24,-1.46,.12],[-1.28,-1.65,.14],[0,-1.74,.14],[1.28,-1.65,.14],[2.24,-1.46,.12]],.073)
for(const d of [-1,1])for(let i=1;i<4;i++){
 const g=group(frame);g.scale.x=d
 blade(g,i===1?teal:aqua,.04,1.73,.034,.99-i*.127,.116,-i*.39,-.08)
}
bead(frame,ivory,0,1.946,.254,.176,.255,.14)
for(let i=-5;i<=5;i++){
 const a=i*.183,l=1.05-.023*Math.abs(i)
 const b=group(frame,0,-2.57,.25)
 b.rotation.z=-a
 mesh(b,grid(26,12,(u,z)=>{
  const x=(z-.5)*.208*u
  return [x,u*l+.052*Math.cos((z-.5)*pi)*u,.13*Math.sin(u*pi)+.04*Math.sin(z*pi)]
 }),i%2?ivory:aqua)
 stem(b,gold,[[0,0,0],[.047,l*.5,.128],[.104,l,0]],.014)
}
bead(frame,gold,0,-2.41,.43,.28,.217,.124)
bead(frame,ivory,0,-2.39,.537,.153)
for(let i=0;i<5;i++){
 const x=(i-2)*.887,top=archY(x),base=footY(x)
 for(const y of [top,base]){
  bead(frame,gold,x,y,.177,.119,.122,.125)
  bead(frame,blue,x,y,.268,.068,.072,.053)
  for(let j=0;j<4;j++)surround(frame,gold,x,y+Math.sign(-y)*(.12+j*.041),.19,.049,.017).rotation.x=pi/2
 }
 const strand=new T.CylinderGeometry(.015,.015,1,8,46)
 const obj=mesh(lyre,strand,lit(0xffedbb),x,(base+top)*.5,.19,1,top-base,1)
 const beadY=[.26,-.18,-.43,-.18,.26][i]
 const key=group(lyre,x,beadY,.212),gem=jewel(3,palette[i])
 const socket=surround(key,gold,0,0,0,.235,.035)
 bead(key,gem,0,0,.015,.217,.217,.184)
 for(let d of [-1,1])bead(key,gold,0,.282*d,0,.044,.086,.044)
 const aura=glow(key,palette[i],0,0,.25,1.47,.48)
 const ripple=surround(key,lit(0xffefc2,{transparent:true}),0,0,.08,.258,.009)
 keys.push({x,top,base,key,gem,aura,ripple,obj,amp:0,phase:0,origin:strand.attributes.position.array.slice()})
}
function render(dt){
 clock.value=time;underwater(time)
 const ratio=w/h,dist=Math.max(11.12,9.62/ratio)
 look(.37*Math.sin(time*.34),.24,dist,0,-.14,0,45)
 lyre.scale.y=1+clamp((1-ratio)*.81,0,.44);lyre.position.y=-.24+.042*Math.sin(time*1.44)
 lyre.rotation.set(-.05,.115*Math.sin(time*.58+.45),.017*Math.cos(time*.7))
 lyre.updateMatrixWorld(true)
}
const names=['Do','Re','Mi','Sol','La']
const noteLabels=keys.map(()=>$('#notes').appendChild(document.createElement('span')))
for(let k=0;k<48;k++)particles.push({o:bead(lyre,lit(0xffde90,{transparent:true}),0,0,0,.016),age:10})
function playNote(i,volume=1){
 const s=keys[i]
 s.amp=1;s.phase=0
 pluck(sound[i],volume)
 for(let k=0;k<9;k++){
  const q=particles[particle++%particles.length]
  q.o.material.color.set(palette[i]).lerp(new T.Color(0xfffcd6),.54)
  q.x=s.x;q.y=s.key.position.y;q.v=(rng()-.5)*1.18;q.speed=.6+rng()*1.47;q.age=0
 }
}
// A little flapjack octopus, perched on the harp.
const pip=group(lyre,0,2.28,.48),eyes=[],arms=[]
const skin=new T.ShaderMaterial({
 vertexShader:'varying vec3 n;void main(){n=normalMatrix*normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
 fragmentShader:`varying vec3 n;void main(){
 vec3 N=normalize(n);float l=dot(N,normalize(vec3(-.35,.87,.36)));
 vec3 c=mix(vec3(.66,.034,.089),vec3(1.,.35,.11),smoothstep(-.69,.67,l));
 c+=vec3(1.,.62,.31)*pow(1.-max(N.z,0.),2.)+.31*pow(max(0.,l),10.);
 gl_FragColor=vec4(c,1.);
 #include <colorspace_fragment>
 }`})
const ink=lit(0x311834),white=lit(0xfffeed),rose=lit(0xff877e)
bead(pip,skin,0,0,0,.583,.51,.445)
for(let d of [-1,1]){
 const fin=bead(pip,skin,d*.49,.235,-.08,.25,.125,.155)
 fin.rotation.z=d*.53
 const eye=group(pip,d*.232,-.032,.413)
 eyes.push(eye)
 bead(eye,ink,0,0,0,.066,.089,.041)
 bead(eye,white,-.018,.033,.038,.021)
 bead(eye,white,.022,-.026,.04,.009)
 bead(pip,rose,d*.348,-.133,.344,.074,.036,.029)
 for(let k=0;k<3;k++)bead(pip,lit(0xffcc8b),d*(.26+.061*k),.21-.04*k,.325-.025*k,.022)
}
const mouth=bead(pip,ink,0,-.131,.436,.06,.036,.019)
for(let i=0;i<8;i++){
 const a=i*pi/4+.39
 const arm=bead(pip,skin,.425*Math.sin(a),-.36,.32*Math.cos(a),.164,.122,.18)
 arms.push(arm)
}
const notes=[]
for(let d of [-1,1]){
 const o=group(pip,.91*d,.09,.04)
 bead(o,white,0,0,0,.093,.062,.03).rotation.z=.35
 stem(o,white,[[.072,0,0],[.072,.31,0],[.19,.23,0]],.022)
 notes.push(o)
}
let tried=false,kind="",hover=-1
let duet,cursor,order,mode,turn,question,reply,mimic,errorAt,points,queue,finish,due,particle=0,voice=0,beat=-1,feedback,tries,asked,teach,grade
const size=()=>2+Math.floor(turn/2)
const pick=n=>Math.floor(Math.random()*n)
const empty=()=>{queue=[];beat=-1;feedback='';reply=[];tries=0;teach=false;grade=null;asked=false}
function reset(){
 tried=false;duet=[];cursor=0;order=[0,1,2,3,4,5];turn=points=0;question=[];mimic=[];empty();mode='home';voice=0;ui()
}
function start(){
 empty()
 if(turn===6){mode='done';ui();return}
 if(turn%2){mode='write';ui();return}
 const pool=turn===0?[0,2,4]:[0,1,2,3,4]
 question=[turn===0?2:pool[pick(pool.length)]]
 while(question.length<size()){
  const n=pool[pick(pool.length)]
  if(n!==question.at(-1))question.push(n)
 }
 replay()
}
function schedule(parts,after){
 kind=parts[0]?.kind;queue=parts;mode='listen';beat=-1;due=time+.25;finish=after;ui()
}
const phrase=(a,kind)=>a.map((n,i)=>({n,i,kind,delay:i===a.length-1?.81:.55}))
function replay(hint=false){
 teach=hint
 if(turn%2)schedule([...phrase(reply,'harp'),...phrase(mimic,'voice')],'judge')
 else schedule(phrase(question,hint?'hint':'voice'),'repeat')
}
function input(i){
 if(i<0||i>=5||quiet())return
 if(mode==='home'){tried=true;playNote(i);ui();return}
 if(!['repeat','write'].includes(mode)||reply.length>=size())return
 if(mode==='repeat'&&turn===0&&((reply.length===0&&i!==2)||(reply.length===1&&i!==0&&i!==4))){
  feedback='three';ui();return
 }
 feedback='';playNote(i);reply.push(i)
 if(reply.length===size()&&mode==='repeat'){
  const miss=reply.findIndex((n,j)=>n!==question[j])
  if(miss===-1){award();return}
  feedback=reply[miss]>question[miss]?'lower':'higher'
  reply.length=miss;tries++
 }
 ui()
}
function ask(){
 if(mode!=='write'||reply.length!==size())return
 mimic=reply.slice();errorAt=pick(4)===0?-1:pick(size())
 if(errorAt>=0){
  const n=reply[errorAt],step=turn===1?2:1
  mimic[errorAt]=n+step>4?n-step:n-step<0?n+step:n+(pick(2)?step:-step)
 }
 asked=true;replay()
}
function judge(i){
 if(mode!=='judge'||quiet())return
 if(i===errorAt){award();return}
 tries++;feedback='compare'
 schedule(reply.flatMap((n,j)=>[{n,i:j,kind:'harp',delay:.49},{n:mimic[j],i:j,kind:'voice',delay:.78}]),'judge')
}
function award(){
 duet.push([...reply]);points++;mode='good';feedback='';beat=-1
 grade=turn%2?(errorAt<0?'same':reply[errorAt]<mimic[errorAt]?'up':'down'):'echo'
 pluck(523,.46,.27);pluck(659,.46,.41);pluck(784,.46,.54);ui()
}
function ui(){
 document.title=$('h1').textContent=tr('章鱼唱给你听','Pip Sings','Pip hát')
 const home=mode==='home',done=mode==='done',listening=mode==='listen',judgeTime=mode==='judge'
 const b=$('#buttons'),score=$('#score')
 b.replaceChildren();score.replaceChildren()
 document.body.dataset.phase=quiet()?'mute':mode
 $('#sound').classList.toggle('prompt',quiet())
 $('small').textContent=home?tr('小章鱼和你，轮流出题','Take turns with Pip','Chú bạch tuộc nhỏ và bạn thay phiên ra đề'):done?tr('演出结束','Finale','Kết thúc buổi diễn'):tr('第 '+(cursor+1)+' 题 / 6','Turn '+(cursor+1)+' / 6','Câu '+(cursor+1)+' / 6')
 const add=(id,label,fn,primary=false,parent=b)=>{
  const el=document.createElement('button');el.id=id;el.textContent=label;el.onclick=fn
  if(primary)el.className='primary';parent.append(el)
 }
 let text=''
 if(home){
  text=tried?tr('想让谁先出题？','Who goes first?','Muốn ai ra đề trước?'):tr('点一颗彩珠，试试琴声。','Tap a jewel to play a note.','Chạm một viên ngọc màu, thử tiếng đàn xem.')
  add('go',tr('小章鱼先唱','Pip first','Pip hát trước'),start,true)
  add('first',tr('我先出题','I go first','Tôi ra đề trước'),()=>{order=[1,0,3,2,5,4];turn=1;start()})
 }else if(done){
  text=tr('你们唱完了 '+points+' 段旋律！','You shared '+points+' melodies!','Hai bạn đã hát xong '+points+' giai điệu!')
  add('duet',tr('听我们的合奏','Our duet','Nghe bản hòa tấu của chúng ta'),()=>schedule(duet.flatMap((row,j)=>phrase(row,j%2?'voice':'harp')),'done'),true)
  add('again',tr('再玩一次','Again','Chơi lại'),reset)
 }else{
  if(listening){
   text=turn===6?tr('听听我们一起编的曲子。','Our six tunes together.','Nghe bản nhạc chúng ta cùng sáng tác nhé.'):
    feedback==='compare'?tr('一弹一唱，听哪一对不一样。','Listen for a pair that sounds different.','Một đàn một hát, nghe xem cặp nào khác.'):
    kind==='harp'?tr('先听你弹的。','First, your tune.','Nghe phần bạn đàn trước.'):
    asked?tr('听它唱，有没有哪个音变了？','Did Pip change a note?','Nghe nó hát xem có nốt nào thay đổi không?'):
    teach?tr('看彩珠亮起的顺序。','Watch the jewels light up.','Nhìn thứ tự các viên ngọc sáng lên.'):
    tr('先听小章鱼唱，唱完再弹。','Listen first. Play after Pip.','Nghe chú bạch tuộc nhỏ hát trước, hát xong mới đàn.')
  }
  if(mode==='repeat'||mode==='write'){
   const pos=reply.length+1
   if(mode==='write')text=reply.length===size()?tr('弹好啦！点「让它唱」，听它学得像不像。','Tap “Sing it” and listen closely.','Đàn xong rồi! Chạm «Để nó hát», nghe xem nó học giống đến đâu.'):
    reply.length?tr('再点 '+(size()-reply.length)+' 下，可以选同一颗。','Tap '+(size()-reply.length)+' more. Repeats are fine.','Chạm thêm '+(size()-reply.length)+' lần nữa, có thể chọn cùng một viên.'):tr('轮到你出题，任选 '+size()+' 个音。','Your turn! Tap any '+size+' notes.','Đến lượt bạn ra đề, chọn tùy ý '+size()+' nốt.')
   else if(turn===0)text=reply.length?tr('第二个音更低还是更高？点左边 Do 或右边 La。','Lower or higher? Tap Do or La.','Nốt thứ hai thấp hơn hay cao hơn? Chạm Do bên trái hoặc La bên phải.'):tr('轮到你了，先点中间的 Mi。','Your turn. Tap Mi in the middle.','Đến lượt bạn, chạm Mi ở giữa trước.')
   else text=tr('轮到你弹，第 '+pos+' 个音是哪颗？','Your turn. Tap note '+pos+' of '+size+'.','Đến lượt bạn đàn, nốt thứ '+pos+' là viên nào?')
   if(feedback==='three')text=reply.length?tr('选最左边的 Do，或最右边的 La。','Choose Do on the left or La on the right.','Chọn Do ở ngoài cùng bên trái, hoặc La ở ngoài cùng bên phải.'):tr('先点中间那颗绿色的 Mi。','Tap the green Mi first.','Chạm viên Mi màu xanh lá ở giữa trước.')
   if(['lower','higher'].includes(feedback))text=tr('第 '+pos+' 个音试试往'+(feedback==='lower'?'左，低':'右，高')+'一点。','Note '+pos+': try '+(feedback==='lower'?'left for lower.':'right for higher.'),'Nốt thứ '+pos+' thử dịch sang '+(feedback==='lower'?'trái, thấp':'phải, cao')+' hơn một chút.')
   if(reply.length)add('undo',tr('撤回','Undo','Hoàn tác'),()=>{reply.pop();feedback='';ui()})
   if(mode==='repeat'){
    add('again',tr('再听一遍','Repeat','Nghe lại'),()=>replay())
    if(tries)add('hint',tr('看琴弦','Show me','Nhìn dây đàn'),()=>replay(true))
   }else if(reply.length===size())add('ask',tr('让它唱','Sing it','Để nó hát'),ask,true)
  }
  if(judgeTime){
   text=tr('哪个音变了？点它的序号，或选「都一样」。','Pick the changed note or “Same”.','Nốt nào đã thay đổi? Chạm số thứ tự của nó, hoặc chọn «Giống hệt».')
   add('again',tr('再听一遍','Replay','Nghe lại'),()=>{feedback='';replay()},false,score)
   for(let j=0;j<size();j++)add('guess'+j,String(j+1),()=>judge(j))
   add('same',tr('都一样','Same','Giống hệt'),()=>judge(-1))
  }
  if(mode==='good'){
   text=grade==='same'?tr('没错，一模一样！','Exactly the same!','Đúng rồi, giống hệt!'):grade==='echo'?tr('弹对了，跟我唱的一样！','That’s my tune!','Đàn đúng rồi, giống hệt tôi hát!'):tr('听出来了！第 '+(errorAt+1)+' 个音唱'+(grade==='up'?'高':'低')+'了。','Yes! Note '+(errorAt+1)+' was '+(grade==='up'?'higher':'lower')+'.','Nghe ra rồi! Nốt thứ '+(errorAt+1)+' hát '+(grade==='up'?'cao':'thấp')+' hơn.')
   add('next',cursor===5?tr('谢幕','Finish','Hạ màn'):turn%2?tr('听下一句','Listen','Nghe câu tiếp theo'):tr('我来出题','My turn','Tôi ra đề'),()=>{turn=order[++cursor]??6;start()},true)
  }
  for(let j=0;!judgeTime&&turn<6&&j<size();j++){
   const el=document.createElement('i'),n=reply[j]
   if(listening){el.textContent=j+1;if(j===beat)el.className='now'}
   else if(n!==undefined){el.textContent=names[n];el.className='on';el.style.setProperty('--c','#'+palette[n].toString(16))}
   if((mode==='write'||mode==='repeat')&&j===reply.length){el.className='slot';el.textContent=j+1}
   if(mode==='good'&&turn%2&&j===errorAt)el.classList.add('now')
   score.append(el)
  }
 }
 $('p').textContent=quiet()?tr('点右上角开声音，继续听。','Unmute to continue.','Chạm góc trên bên phải để bật tiếng, nghe tiếp nhé.'):text
 b.style.display=quiet()?'none':'flex'
}
function animate(dt){
 if(mode==='listen'&&!quiet()&&time>=due){
  const q=queue.shift()
  if(q){
   kind=q.kind;beat=q.i;due=time+q.delay
   if(q.kind==='harp')playNote(q.n)
   else{sing(sound[q.n]);voice=1;if(q.kind==='hint')keys[q.n].amp=1}
  }else{mode=finish;beat=-1}
  ui()
 }
 render(dt)
 voice=Math.max(0,voice-dt*2.36)
 const cheer=mode==='good'||mode==='done'
 pip.scale.y=1/lyre.scale.y
 pip.position.y=2.22+(.085*Math.sin(time*2.45)+voice*.1+(cheer?.15*Math.abs(Math.sin(time*6)):0))/lyre.scale.y
 pip.rotation.z=.075*Math.sin(time*2)+(cheer?.11*Math.sin(time*9):0)
 eyes.forEach(o=>o.scale.y=.08+.92*clamp(15*Math.abs(Math.sin(time*.86))))
 mouth.scale.y=.021+.073*Math.sin(voice*pi)
 arms.forEach((o,i)=>o.position.y=-.368+.036*Math.sin(time*5+i))
 notes.forEach((o,i)=>{o.visible=voice>0||cheer;o.position.y=.1+.16*Math.sin(time*6+i);o.rotation.z=.21*Math.sin(time*3+i)})
 const intro=mode==='home'&&!tried,first=turn===0&&mode==='repeat',canTap=!quiet()&&(mode==='home'||(['repeat','write'].includes(mode)&&reply.length<size()))
 const enabled=i=>canTap&&(!first||(reply.length===0?i===2:i===0||i===4))
 const hand=$('#hand')
 hand.hidden=!(canTap&&(intro||first&&!reply.length))
 if(!hand.hidden){
  const [left,top]=project(lyre.localToWorld(keys[2].key.position.clone()))
  hand.style.left=left+'px';hand.style.top=top+'px'
 }
 canvas.style.cursor=enabled(hover)&&hover>=0?'pointer':'default'
 keys.forEach((s,i)=>{
  s.phase+=dt;s.amp=Math.max(0,s.amp-dt*1.46)
  const pulse=s.amp,dim=first&&!enabled(i)
  const cue=enabled(i)&&(first||intro&&i===2||hover===i||mode==='write'&&!reply.length)
  const shimmer=.5+.5*Math.sin(time*4)
  s.gem.uniforms.amp.value=dim?-.25:pulse
  s.aura.material.uniforms.power.value=.22+1.1*pulse+(cue?.34+.35*shimmer:0)
  const size=(dim?.74:1+.17*pulse+(cue?.09:0))*(1+.27*(lyre.scale.y-1))
  s.key.scale.set(size,size/lyre.scale.y,size)
  s.ripple.visible=pulse>0||cue;s.ripple.scale.setScalar(pulse?1+(1-pulse)*1.32:1.29+.16*shimmer)
  const bright=cue?.53+.45*shimmer:0,litUp=cue
  s.ripple.material.opacity=pulse||bright
  const pos=s.obj.geometry.attributes.position
  const dx=Math.sin(s.phase*49)*.085*pulse*pulse
  for(let k=0;k<pos.count;k++)pos.setX(k,s.origin[k*3]+dx*Math.cos(pos.getY(k)*pi))
  pos.needsUpdate=true
  s.key.position.x=s.x+dx
  s.obj.material.color.set(litUp?0xffffff:0xffedbb).lerp(new T.Color(palette[i]),pulse)
  const el=noteLabels[i];el.hidden=false
  if(!el.hidden){
   const [x,y]=project(lyre.localToWorld(v(s.x,s.key.position.y+.58+.22*(1-pulse),.27)))
   el.textContent=names[i];el.style.left=x+'px';el.style.top=y+'px';el.style.opacity=dim?.35:1
  }
 })
 particles.forEach(p=>{
  p.age+=dt;p.o.visible=p.age<1
  if(p.o.visible){
   p.o.position.set(p.x+p.v*Math.sin(pi*p.age),p.y+p.age*p.speed,.4+.25*p.age)
   p.o.material.opacity=1-p.age;p.o.scale.setScalar(.026*(1-p.age))
  }
 })
}
function spots(){return keys.map(s=>project(lyre.localToWorld(s.key.position.clone())).slice(0,2))}
function locate(e){
 const ray=new T.Raycaster()
 ray.setFromCamera({x:2*e.clientX/w-1,y:1-2*e.clientY/h},camera)
 const r=ray.ray.applyMatrix4(lyre.matrixWorld.clone().invert())
 const p=r.at((.19-r.origin.z)/r.direction.z,v())
 const i=Math.round(p.x/.887)+2,s=keys[i]
 return s&&p.y<s.top+.12&&p.y>s.base-.12?i:-1
}
canvas.onpointermove=e=>{if(e.pointerType==='mouse')hover=locate(e)}
canvas.onpointerleave=()=>hover=-1
canvas.onpointerdown=e=>input(locate(e))
addEventListener('keydown',e=>{
 if(e.repeat||!/^[1-5]$/.test(e.key))return
 if(mode==='judge'){if(+e.key<=size())judge(+e.key-1)}
 else input(+e.key-1)
})
run({reset,ui,frame:animate,status:()=>mode==='done'?'won':'playing',state:()=>({mode,turn,points,reply,tries,spots:spots()})})

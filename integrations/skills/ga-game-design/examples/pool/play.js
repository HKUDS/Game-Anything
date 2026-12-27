const $=s=>document.querySelector(s), act=$('#act'), hint=$('#hint');
const touch=matchMedia('(pointer: coarse)').matches;
const fish=[
  {name:'红白',flow:.095,pace:3.7,run:.85,warning:.8},
  {name:'山吹',flow:-.155,pace:3.1,run:.95,warning:.7},
  {name:'昭和',flow:.19,pace:2.9,run:.88,warning:.6}
];
let level=0,time=0,age=0,state,held=false,x,y,bx,by,load,dist,fx,fy,angle,casts=0;
let audio,sound=true,bursts=[],last=0,phase='',pointer=null;
function tone(f,len=.14,delay=0){
  if(!audio||!sound)return;
  const osc=audio.createOscillator(),v=audio.createGain(),now=audio.currentTime+delay;
  osc.frequency.value=f;v.gain.setValueAtTime(.001,now);v.gain.exponentialRampToValueAtTime(.085,now+.01);
  v.gain.exponentialRampToValueAtTime(.001,now+len);
  osc.connect(v).connect(audio.destination);osc.onended=()=>{osc.disconnect();v.disconnect()};
  osc.start(now);osc.stop(now+len+.01);
}
function unlock(){
  if(!sound||!window.AudioContext)return;
  audio??=new AudioContext();if(audio.state==='suspended')audio.resume();
}
$('#sound').onclick=()=>{sound=!sound;$('#sound').textContent=sound?'声 开':'声 关';unlock();tone(660)};
const size=()=>min(210,S*.27)*(1+level*.1);
function ring(x,y){bursts.push({x,y,t:time})}
function set(s,title='',note=''){
  state=s;age=0;held=false;pointer=null;phase='';
  $('h2').textContent=title;$('#note').textContent=note;
  const flow=fish[level].flow;
  $('#book').innerHTML='<b>'+fish[level].name+'</b><br>第 '+(level+1)+' 尾 / 3';
  act.disabled=s==='drift';
  act.textContent=({aim:touch?'试投一竿':'空格 · 试投一竿',drift:'等鱼咬钩…',fight:'按住收线',lost:'再抛一竿',caught:level===2?'再钓一轮':'去下一处'})[s];
  hint.textContent=({aim:(flow>0?'水往右流 →  点鱼左侧':'水往左流 ←  点鱼右侧')+'水面抛竿',drift:'浮漂顺流而下',fight:'按住收线，鱼甩尾时松手',lost:'这一尾还在潭里',caught:level===2?'三尾集齐 · 共抛竿 '+casts+' 次':'下一处水流'+(level===0?'向左，冲刺更快':'向右，小心连续冲刺')})[s];
}
function cast(a,b){
  if(state!=='aim')return;
  casts++;bx=a;by=b;set('drift');tone(480,.09);ring(a,b);
}
function press(id,a,b){
  unlock();
  if(state==='aim'){
    cast(a??x-fish[level].flow*S*.8,b??y);
  }else if(state==='fight'&&pointer===null){pointer=id;held=true}
  else if(state==='caught'||state==='lost'){
    if(state==='caught'){level=(level+1)%3;if(!level)casts=0}
    set('aim');
  }
}
function up(id){if(id===pointer){held=false;pointer=null}}
canvas.onpointerdown=e=>{
  if(e.button!==0||!e.isPrimary)return;
  canvas.setPointerCapture(e.pointerId);
  if(state==='aim'||state==='fight')press(e.pointerId,e.clientX,e.clientY);
};
act.onpointerdown=e=>{if(e.isPrimary&&e.button===0){act.setPointerCapture(e.pointerId);press(e.pointerId)}};
act.onclick=e=>{if(!e.detail&&!e.pointerType&&state!=='fight')press('key')};
for(const event of ['pointerup','pointercancel','lostpointercapture'])addEventListener(event,e=>up(e.pointerId));
addEventListener('keydown',e=>{
  if(e.code==='Space'){e.preventDefault();if(!e.repeat)press('key')}
});
addEventListener('keyup',e=>{if(e.code==='Space')up('key')});
addEventListener('blur',()=>{pointer=null;held=false});
function idle(){
  x=W*.5+S*.115*sin(time*.65);y=H*.47+S*.055*sin(time*1.2);
  angle=Math.atan2(.066*cos(time*1.2),.075*cos(time*.65));
}
function step(dt){
  time+=dt;age+=dt;
  const f=fish[level];
  if(state==='aim'||state==='drift'){
    idle();
    if(state==='drift'){
      bx+=f.flow*S*dt;
      if(age>.25&&Math.hypot(x-bx,y-by)<size()*.47){
        fx=x;fy=y;dist=.76;load=.14;ring(x,y);tone(880);tone(1175,.17,.11);set('fight');
      }else if(age>2.3||bx<0||bx>W){
        set('aim','漂远了','试试在鱼的上游留半个鱼身');
      }
    }
    if(state==='aim'&&age>2.4){$('h2').textContent='';$('#note').textContent=''}
  }else if(state==='fight'){
    // The last koi alternates a quick second burst with a long recovery.
    const pair=age%(2*f.pace);
    const quick=level===2&&pair>=f.pace;
    const cycle=pair%f.pace, end=f.pace-(quick?.99:.25);
    const run=cycle>=end-f.run&&cycle<end;
    const warn=cycle>=end-f.run-f.warning&&cycle<end-f.run;
    const next=run?'run':warn?'warn':'calm';
    if(next!==phase){
      phase=next;
      if(warn){tone(740,.12);tone(740,.12,.17)}
      if(run){ring(x,y);tone(175,.3)}
      $('h2').textContent=run?'松手！':warn?'甩尾 · 准备松手':'收线';
      $('#note').textContent=run?'让它游一会儿':warn?'水花起来了，别硬拉':touch?'按住水面收线':'按住水面或空格';
    }
    load=max(0,load+dt*(held?(run?1.75:.2+level*.045):(run?-.25:-.84)));
    dist+=dt*(held?(run?.02:-.215):(run?.147:.046));
    const blend=min(1,age*3);
    x=fx+(W*.5+S*.14*sin(age*1.9)-fx)*blend;
    y=fy+(H*(.68-.29*dist)-fy)*blend;
    angle=Math.atan2(run?-1:held?.55:-.24,cos(age*1.9));
    act.textContent=run||warn?(held?'松手！':'放线中…'):held?'收线中…':'按住收线';
    if(load>=1||dist>=1){
      const broken=load>=1;
      set('lost',broken?'线断了':'鱼游远了',broken?'看到甩尾就松手，等冲刺结束再收线':'别让鱼拉走太多线，平静时按住收线');
      ring(x,y);tone(130,.45);
    }else if(dist<=0){
      set('caught',level===2?'三尾归潭':'钓到了 · '+f.name,'轻轻放归水中');
      ring(x,y);[523,659,784,1046].forEach((n,i)=>tone(n,.42,i*.135));
    }
  }else{
    if(state==='caught'){
      x+=(W*.5-x)*dt*5;y+=(H*.47-y)*dt*5;angle*=1-dt*4;
    }else{x+=dt*S*.05*cos(angle);y+=dt*S*.05*sin(angle)}
  }
}
function line(x1,y1,x2,y2,color,width){
  c.beginPath();c.moveTo(x1,y1);c.lineTo(x2,y2);c.strokeStyle=color;c.lineWidth=width;c.stroke();
}
function ripple(a,b,r,alpha){
  c.beginPath();c.ellipse(a,b,r,r*.58,0,0,tau);c.strokeStyle='rgba(239,255,217,'+alpha+')';c.lineWidth=1.6;c.stroke();
}
function rod(tx,ty,tension){
  const base=W*.76,tip=W*.66-S*.1*tension,top=H*.69-S*.055*tension;
  const color=tension>.74?'#ff8259':'#fff6cb';
  c.beginPath();c.moveTo(tip,top);c.quadraticCurveTo((tx+tip)/2,(ty+top)/2+S*.1*(1-tension),tx,ty);
  c.lineWidth=1.6;c.strokeStyle=color;c.stroke();
  function point(q){return [base+(tip-base)*q+sin(q*PI)*tension*S*.065,H*1.08+(top-H*1.08)*q]}
  for(let j=0;j<40;j++){
    const p=point(j/40),q=point((j+1)/40),r=(1-j/40)*10+2;
    line(...p,...q,'#271c19',r+2);line(...p,...q,j%9===0?'#211f1c':'#bb7633',r);
    line(...p,...q,'#f8c775',r*.24);
  }
  ellipse(tx,ty,5,7,'#fff4d1');ellipse(tx,ty-5,5,6,'#f0481f');
}
function paint(){
  c.drawImage(bed,0,0,W,H);
  const flow=fish[level].flow;
  for(let j=0;j<130;j++){
    let u=((j*.61803+time*flow*S/W*(.42+(j%6)*.1))%1+1)%1*W;
    let v=(j*.371%1)*H+4*sin(time+j);
    line(u,v,u-flow*110,v+1,'#ecffe833',1.3);
    if(j%4===0)ellipse(u,v,2.6,1.4,'#ffedbbad',.2);
  }
  for(let i=0;i<7;i++){
    const a=time*.32+i*1.28;
    koi(W*.5+cos(a)*S*.38,H*.5+sin(a*1.8)*S*.31,Math.atan2(.558*cos(a*1.8),-.38*sin(a)),S*.063,time+i,2);
  }
  c.drawImage(bank,0,0,W,H);
  const fight=state==='fight',surge=fight&&phase!=='calm';
  if(state==='aim'){
    const u=x-flow*S*.95;
    for(let i=0;i<3;i++){
      const k=(time*.75+i/3)%1;ripple(u,y,9+k*S*.061,1-k);
    }
    ellipse(u,y,4,4,'#fff3be');
  }
  koi(x,y,angle,size()*(state==='caught'?1.55:1),time+(surge?2*age:0),level,surge?2.5:1);
  if(surge){
    for(let i=0;i<22;i++){
      const a=i*2.4,r=size()*(.3+.28*((time*2+i*.17)%1));
      ellipse(x+r*cos(a),y+r*.64*sin(a),3.7,1.7,'#fffbdda8',a);
    }
    ripple(x,y,size()*.64,.7);
  }
  if(state==='drift'){rod(bx,by,.08);ripple(bx,by,12+sin(time*5)*4,.65)}
  if(fight){
    rod(x+cos(angle)*size()*.38,y+sin(angle)*size()*.38,load);
    const w=min(W*.56,310),u=W*.5-w*.5,v=min(H*.79,H-132);
    c.font='bold 14px system-ui';c.fillStyle='#fff5db';c.textAlign='center';
    c.shadowColor='#002d35';c.shadowBlur=5;
    c.fillText('剩 '+max(0,dist*10).toFixed(1)+' 米   ·   张力 '+Math.round(load*100)+'%',W*.5,v-10);
    c.shadowBlur=0;c.lineCap='round';line(u,v,u+w,v,'#08282e',9);
    line(u,v,u+w*load,v,load>.72?'#ff6844':'#ffda83',7);
    c.lineCap='butt';
  }
  bursts=bursts.filter(b=>time-b.t<1);
  for(const b of bursts)ripple(b.x,b.y,(time-b.t)*85,1-time+b.t);
}
function frame(now){
  const dt=min(.05,(now-last)/1000);last=now;
  step(dt);paint();requestAnimationFrame(frame);
}
set('aim');requestAnimationFrame(frame);

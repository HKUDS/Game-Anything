// One-way platforms. The artist supplies the collision spans and painting passes.
import {paint} from './tools.mjs'
export function traverse(canvas,build){
 let scene,x,y,dx,dy,dir,edge,time,spawn,goal,step,held=0,buffer=0,coyote=0,collected,flash,won,cam,jumps
 function reset(){
 spawn=0;cam=step=time=jumps=0;collected=new Set();won=false;dir=1;flash=0;respawn()
 }
 function respawn(){
 const [a,b,h]=scene.spans[spawn]
 x=a+Math.min((b-a)/2,260);y=h;dx=dy=0;edge=spawn;coyote=.13;buffer=0
 }
 function physics(dt){
 time+=dt;flash=Math.max(0,flash-dt)
 if(won)return
 dx+=(held*410-dx)*(1-Math.exp(-dt*(held?19:24)))
 if(held)dir=Math.sign(held)
 x=Math.max(24,Math.min(goal+90,x+dx*dt))
 if(buffer>0&&coyote>0){dy=-762;buffer=coyote=0;jumps++}
 buffer-=dt;coyote-=dt
 const last=y;dy+=1630*dt;y+=dy*dt;edge=-1
 scene.spans.forEach(([a,b,h],i)=>{
 if(x>=a-10&&x<=b+10&&last<=h&&y>=h&&dy>=0){
 edge=i;y=h;dy=0;coyote=.112
 if(scene.checkpoints.includes(i))spawn=i
 }
 })
 if(y>920)respawn()
 if(edge>=0)step+=Math.abs(dx)*dt*.033
 scene.items.forEach(([a,b],i)=>{
 if(Math.hypot(a-x,b-y+53)<68&&!collected.has(i)){collected.add(i);flash=.37}
 })
 if(collected.size===scene.items.length&&x>goal-35&&edge>=0)won=true
 cam+=(Math.min(goal+130-1440,Math.max(0,x-487))-cam)*(1-Math.exp(-dt*6))
 }
 const frame=paint(canvas,tools=>{
 scene=build(tools);goal=scene.spans.at(-1)[1]-120;reset()
 const {group,image,n,o,glow,rect}=tools
 return ()=>{
 scene.far(time,cam)
 group(-cam,0,1,()=>{
 scene.middle(time,cam)
 scene.items.forEach(([a,b],i)=>{if(!collected.has(i)){
 glow(a,b,61,scene.tint,.46+.17*Math.sin(time*3+i))
 group(a,b+8*Math.sin(time*3+i),1,()=>scene.prize(time,i))
 }})
 group(x,y,dir,()=>scene.hero(time,step,edge<0),0,1)
 if(flash>0)n(17,(i,a)=>o(x+Math.cos(a)*(1-flash*2)*110,y-38+Math.sin(a)*(1-flash*2)*110,flash*11,scene.tint))
 })
 scene.front(time,cam)
 if(won){rect(0,0,1440,810,'#0b102555');glow(720,370,380,scene.tint,.47)}
 }
 })
 return {draw(dt){
 let remain=Math.min(.12,dt)
 while(remain>1e-6){const d=Math.min(remain,1/120);physics(d);remain-=d}
 frame.draw(dt)
 },walk(axis){held=Math.min(1,Math.max(-1,axis))},action(){if(won)reset();else buffer=.15},
 get state(){return {x,y,cam,platform:edge,count:collected.size,total:scene.items.length,jumps,won}}}
}
export function play(create,goal){
 const c=document.querySelector('canvas'),[jump,left,right]=document.querySelectorAll('button'),out=document.querySelector('output'),game=create(c)
 const keys=new Set()
 function move(){game.walk(Number(keys.has(1))-Number(keys.has(-1)))}
 for(const [b,side] of [[left,-1],[right,1]]){
 b.onpointerdown=e=>{b.setPointerCapture(e.pointerId);keys.add(side);move()}
 b.onlostpointercapture=()=>{keys.delete(side);move()}
 }
 jump.onclick=game.action
 onkeydown=e=>{
 if(e.code==='Space'||e.code==='ArrowUp'){e.preventDefault();if(!e.repeat)game.action()}
 if(e.code==='ArrowRight'||e.code==='KeyD')keys.add(1)
 if(e.code==='ArrowLeft'||e.code==='KeyA')keys.add(-1)
 move()
 }
 onkeyup=e=>{
 if(e.code==='ArrowRight'||e.code==='KeyD')keys.delete(1)
 if(e.code==='ArrowLeft'||e.code==='KeyA')keys.delete(-1)
 move()
 }
 onblur=()=>{keys.clear();move()}
 let last=0
 function tick(ms){
 game.draw(Math.min(.1,(ms-last)*.001));last=ms
 const {count,total,jumps,won}=game.state
 const a=won?'再走一次':'跳跃 · '+jumps,b=won?'抵达终点':goal+'  '+count+' / '+total
 if(jump.textContent!==a)jump.textContent=a
 if(out.value!==b)out.value=b
 requestAnimationFrame(tick)
 }
 requestAnimationFrame(tick)
}

import {paint} from './tools.mjs'
export function seek(canvas,targets,build){
 let found=new Set(),hint=false,last=-1,flash=0
 const done=()=>found.size===targets.length
 const art=paint(canvas,tools=>{
 const scene=build(tools)
 const {group,o,glow,n,sin,cos}=tools
 return (t,q,x,y)=>{
 scene.view(t,x,y,done())
 const next=targets.findIndex((_,i)=>!found.has(i))
 targets.forEach(([u,v],i)=>{
 if(!found.has(i)){
 group(u,v,1,()=>scene.object(i,t))
 if(hint&&i===next){o(u,v,39+7*sin(t*6),null,42,'#fff4a8',4);glow(u,v,97,'#ffe579',.38)}
 }else if(i===last&&flash>t)n(14,(j,a)=>o(u+cos(a)*(t-flash+.66)*149,v+sin(a)*(t-flash+.66)*149,5*(flash-t),'#fff090'))
 })
 if(done())tools.dust(t,'#ffdf81',227,17,-141,6)
 }
 })
 let time=0
 return {draw(dt){time+=dt;art.draw(dt)},walk:art.walk,
 pick(x,y){if(done())return false
 const i=targets.findIndex(([u,v],j)=>!found.has(j)&&Math.hypot(x*1440-u,y*810-v)<49)
 if(i<0)return false
 last=i;flash=time+.66;found.add(i);hint=false;return true},
 action(){if(done()){found.clear();hint=false;last=-1}else hint=!hint},
 get state(){return {found:found.size,total:targets.length,hint,done:done()}}}
}
export function play(create,task){
 const c=document.querySelector('canvas'),button=document.querySelector('button'),out=document.querySelector('output'),game=create(c)
 function refresh(){const s=game.state;button.textContent=s.done?'再找一次':s.hint?'收起提示':'提示';out.textContent=s.done?'全部找到':task+' '+s.found+' / '+s.total}
 c.onpointermove=e=>game.walk(e.offsetX/c.clientWidth,e.offsetY/c.clientHeight)
 c.onpointerdown=e=>{game.pick(e.offsetX/c.clientWidth,e.offsetY/c.clientHeight);refresh()}
 button.onclick=()=>{game.action();refresh()}
 refresh()
 let last=0
 function frame(ms){game.draw(Math.min(.1,(ms-last)*.001));last=ms;requestAnimationFrame(frame)}
 requestAnimationFrame(frame)
}

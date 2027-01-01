export function listen(track,score){
 const canvas=document.querySelector('canvas'),btn=document.querySelector('button'),out=document.querySelector('output')
 const g=canvas.getContext('2d'),{left,duration,events,sections}=track
 let ctx,node,start,offset=0
 function play(){ctx??=new AudioContext();ctx.resume();start=ctx.currentTime-offset;node=track.play(ctx,offset);btn.textContent='暂停'}
 btn.onclick=()=>{if(node){node.stop();node=null;btn.textContent='播放'}else play()}
 canvas.onpointerdown=e=>{offset=e.offsetX/canvas.clientWidth*duration;if(node)node.stop();play()}
 const colors=['#ffbd78','#a6e7d9','#d57558','#6a94a3','#dbcfbb','#be6d8e']
 function frame(){
 if(node)offset=(ctx.currentTime-start)%duration
 const W=canvas.width,H=canvas.height,t=offset
 const bg=g.createLinearGradient(0,0,W,H);bg.addColorStop(0,'#0e202c');bg.addColorStop(1,'#291e2e');g.fillStyle=bg;g.fillRect(0,0,W,H)
 for(const [i,s] of sections.entries()){
 const x=s.time/duration*W
 g.fillStyle='#ffc98442';g.fillRect(x,185,1,480)
 g.font='15px monospace';g.fillStyle='#d4bd9a';g.fillText((i+1)+' / '+s.name,x+12,171)
 }
 for(const e of events){
 const x=e.time/duration*W,y=e.k===5?585+'KHSOCTR'.indexOf(e.v)*7:584-(e.pitch-24)*5.43
 const active=e.time<=t&&t<e.time+e.len
 g.globalAlpha=active?1:.55;g.fillStyle=active?'#fffce6':colors[e.k]
 g.fillRect(x,y,Math.max(2,e.len/duration*W-1),4)
 if(active){g.shadowBlur=15;g.shadowColor=colors[e.k];g.fillRect(x,y,Math.max(2,e.len/duration*W-1),5);g.shadowBlur=0}
 }
 g.globalAlpha=1
 for(let i=0;i<W;i++){
 let v=0
 const idx=Math.floor(i/W*left.length)
 for(let j=0;j<128;j+=4)v=Math.max(v,Math.abs(left[idx+j]||0))
 g.fillStyle=i<t/duration*W?'#ffc680':'#647c87';g.fillRect(i,710-v*58,1,v*116)
 }
 g.fillStyle='#fff3d1';g.fillRect(t/duration*W,193,2,565)
 out.value=Math.floor(t)+' / '+Math.round(duration)+' s    ·    '+score.bpm+' BPM    ·    '+score.mode
 requestAnimationFrame(frame)
 }
 frame()
}

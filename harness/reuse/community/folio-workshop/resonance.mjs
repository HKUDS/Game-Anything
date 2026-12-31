// Short game cues, not independent soundtrack entries.
export function resonance(button,instrument){
 const bell=instrument==='belltower'
 let ctx,master,playing=false,next=0,i=0
 function tone(f,t,duration,level){
 const o=ctx.createOscillator(),gain=ctx.createGain()
 o.frequency.value=f;gain.gain.setValueAtTime(.0001,t)
 gain.gain.exponentialRampToValueAtTime(level,t+.013)
 gain.gain.exponentialRampToValueAtTime(.0001,t+duration)
 o.connect(gain);gain.connect(master);o.start(t);o.stop(t+duration)
 }
 function step(){
 if(!playing)return
 if(ctx.currentTime+.12>next){
 next=Math.max(next,ctx.currentTime)
 if(bell){
 for(const [r,d,a] of [[1,4,.16],[1.009,3.4,.13],[2.04,2.3,.094],[2.66,2,.061],[4.33,.8,.039],[5.42,.48,.043]])tone(147*r,next,d,a)
 next+=Math.PI/2
 }else if(instrument==='electric'){
 const fret=[0,3,5,7][i%4]
 for(let j=0;j<6;j++){
 const f=[82.41,123.47,164.82,207.65,246.94,329.63][j]*2**(fret/12)
 tone(f,next+j*.026,1.21,.051);tone(f*2.008,next+j*.026,.65,.031);tone(f*3,next+j*.026,.43,.017)
 }
 next+=.81;i++
 }else if(instrument==='orrery-clock'){
 tone(932,next,.26,.099);tone(764,next+.268,.4,.104);next+=1.31
 }else if(instrument==='piano-noir'){
 const d=[3,7,10,13,15,10,8,14,18,22,26,22][i%12]
 const f=130.813*2**(Math.floor(d/7)+[0,2,4,5,7,9,11][d%7]/12)
 tone(f,next,1.34,.12);tone(f*1.002,next,.93,.066);tone(f*2.004,next,.55,.058);tone(f*3.01,next,.32,.023)
 next+=1/6;i++
 }else if(instrument==='windup'){
 for(let j=0;j<19;j++)tone(162+j*j*8.37,next,.16,.028/(1+j*.16))
 next+=Math.PI/9
 }else if(instrument==='jukebox'){
 const f=220*2**([0,3,4,7,10,7,9,10,12,10,7,4,5,3,0,-2][i%16]/12)
 tone(f,next,.4,.124);tone(3*f,next,.23,.049)
 if(i%2===0)tone(i%8===0?110:82.41,next,.52,.142)
 next+=i++%2?.164:.317
 }else{
 const key=[0,4,7,11,9,4,0,-3,-5,0,4,7,5,2,-1,-3][i%16]
 const f=329.63*2**(key/12)
 tone(f,next,.53,.14);tone(f*2.006,next,.32,.063)
 if(i%4===0)tone([82.41,110,73.42,123.47][i%16/4],next,.88,.18)
 next+=.188;i++
 }
 }
 requestAnimationFrame(step)
 }
 button.addEventListener('click',()=>{
 if(playing){playing=false;master.gain.setTargetAtTime(0,ctx.currentTime,.04);return}
 ctx??=new AudioContext();ctx.resume();master=ctx.createGain();master.connect(ctx.destination)
 playing=true;next=ctx.currentTime+(bell?.24:.35);i=0;step()
 })
}

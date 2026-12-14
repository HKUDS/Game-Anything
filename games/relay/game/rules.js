export const docks=[[2.7,13],[-2.6,5],[2.6,-3.8]]
export const codes=['• •','━ •','• ━','• • •','━ • •','• ━ •']
export const clamp=(n,lo,hi)=>Math.min(hi,Math.max(lo,n))
export const letters='INASDR'
export const unit=.18
export function init(seed=1){
 const name=['RIA','DAN','ARI','SIA','INA','RAN'][seed%6]
 const route=[[-16,13],[-23,7,27],[-28,-7,14,33]].map((list,i)=>{
  const right=(seed*(i+1)+i)%list.length
  const signal=letters.indexOf(name[i])
  return {signal,lights:list.map((angle,j)=>({angle,code:(signal+j-right+6)%6}))}
 })
 return {seed,name,route,x:0,z:18.4,heading:0,leg:0,mode:'walk',status:'playing',angle:0,turn:0,age:0,time:0,miss:0,event:'',travel:0,steer:0,progress:0,drift:0,reply:''}
}
export function tuned(s){
 return s.route[s.leg]?.lights.find(l=>Math.abs(l.angle-s.angle)<5.5)
}
export function tick(s,dt,dx=0,dz=0,send=false){
 if(s.status!=='playing')return
 s.event='';s.age+=dt;s.time+=dt;s.turn++
 if(s.mode==='walk'){
  const [x,z]=docks[s.leg],v=dt*4.4/Math.max(1,Math.hypot(dx,dz))
  s.x=clamp(s.x+dx*v,-3.65,3.65);s.z=clamp(s.z+dz*v,-5.7,20.6)
  if(dx||dz)s.heading=Math.atan2(dx,-dz)
  s.moving=Boolean(dx||dz)
  if(Math.hypot(x-s.x,z-s.z)<1.32){
   s.mode='listen';s.moving=false;s.angle=0;s.age=0;s.event='listen'
  }
 }else if(s.mode==='listen'){
  s.angle=clamp(s.angle+dx*dt*35,-39,39)
  if(send){
   const hit=tuned(s)
   if(hit&&hit.code===s.route[s.leg].signal){
    s.mode='reply';s.event='receive';s.age=0;s.reply=''
   }else{s.event=hit?'wrong':'tune';s.miss++}
  }
 }else if(s.mode==='reply'&&send){
  const aim=codes[s.route[s.leg].signal].replaceAll(' ','')
  s.reply+=send==='long'?'━':'•'
  if(!aim.startsWith(s.reply)){s.miss++;s.event='retry';s.reply=''}
  else if(s.reply===aim){
   s.mode='guide';s.event='lit';s.age=0;s.progress=s.steer=0
  }else s.event='note'
 }else if(s.mode==='guide'){
  const sign=(s.seed+s.leg)%2?1:-1
  s.drift=sign*(s.progress<.46?1:-1)*(1.1+.23*s.leg)
  s.steer=clamp(s.steer+(dx*3.9+s.drift)*dt,-3.2,3.2)
  const onCourse=Math.abs(s.steer)<1.08
  s.progress=Math.min(1,s.progress+(onCourse?dt/(5+s.leg):0))
  s.travel=s.leg+s.progress
  if(s.progress>=1){
   s.steer=0;s.progress=0;s.reply=''
   s.leg++;s.age=0;s.angle=0
   if(s.leg===3){s.mode='home';s.status='won';s.event='home'}
   else{s.mode='walk';s.event='next'}
  }
 }
}
export function flash(code,t){
 let p=(t+3)%3
 for(const ch of codes[code].split(' ')){
  const length=ch==='•'?unit:3*unit
  if(p<length)return true
  p-=length+unit
  if(p<0)return false
 }
 return false
}

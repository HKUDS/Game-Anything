// Local stereo sequencer. Each column spans one bar, each symbol one subdivision.
// Lowercase hex digits are diatonic degrees. Sustain with -, rest with .
// Chord-relative phrases use 1/3/5/7 for root/third/fifth/seventh.
const scales={ionian:[0,2,4,5,7,9,11],aeolian:[0,2,3,5,7,8,10],dorian:[0,2,3,5,7,9,10],harmonic:[0,2,3,5,7,8,11],lydian:[0,2,4,6,7,9,11],mixolydian:[0,2,4,5,7,9,10],phrygian:[0,1,3,5,7,8,10],hirajoshi:[0,2,3,7,8],gong:[0,2,4,7,9],blues:[0,3,5,6,7,10]}
const {sin,exp,PI,tanh,floor}=Math
export function arrange(spec,rate=24000){
 const {key,mode,bpm,meter,channels,parts,order,swing=0,echo=.19}=spec
 const scale=scales[mode],events=[],sections=[]
 const midi=d=>key+scale[(d+scale.length*20)%scale.length]+12*floor(d/scale.length)
 let cursor=0
 for(const name of order){
 const [roots,...phrases]=parts[name]
 sections.push({name,time:cursor})
 const bar=60*meter/bpm
 if(phrases.length!==channels.length)throw Error('Track count in '+name)
 phrases.forEach((phrase,k)=>{
 const [voice,oct,level,pan,relative,gate=.93]=channels[k]
 if(!phrase)return
 const patterns=phrase.split('|')
 for(let m=0;m<roots.length;m++){
 const pat=patterns[m%patterns.length],size=bar/pat.length
 const beat=i=>(i+(i%2&&pat.length%2===0?swing:0))*size
 for(let i=0;i<pat.length;i++){
 const char=pat[i]
 if('.-'.includes(char))continue
 let n=1;while(pat[i+n]==='-')n++
 const drum=voice==='kit',v=drum?char:voice
 const root=relative?Number(roots[m])-1:0
 const notes=char==='+'?[0,2,4]:char==='*'?[0,2,4,6]:[drum?0:parseInt(char,16)-1]
 notes.forEach((degree,j)=>{
 const pitch=midi(root+degree)+oct*12
 if(!Number.isFinite(pitch))throw Error('Note '+char)
 events.push({time:cursor+m*bar+beat(i)+j*.012,len:(beat(i+n)-beat(i))*gate,v,pitch,pan,level:level*(i%2?.84:1)/Math.sqrt(notes.length),k})
 })
 }
 }
 })
 cursor+=bar*roots.length
 }
 const N=Math.round(cursor*rate),left=new Float32Array(N),right=new Float32Array(N)
 const cache=new Map()
 let random=71
 function sample(v,pitch,len){
 const drum=v.length===1
 const id=drum?v:v+pitch+'/'+Math.round(len*100)
 if(cache.has(id))return cache.get(id)
 const f=440*2**((pitch-69)/12),w=2*PI*f/rate
 const [attack,release]=({lute:[.003,.44],acid:[.009,.076],celesta:[.004,.74],air:[.23,.96],ekeys:[.009,.69],marimba:[.003,.41],choir:[.21,.85],bow:[.11,.49],brass:[.053,.22],breath:[.059,.23],glass:[.004,1.2],harp:[.002,.53],piano:[.003,.62],sub:[.01,.09],reed:[.024,.18],drive:[.007,.09],pluck:[.003,.17],metal:[.002,.61],pulse:[.005,.035],mallet:[.002,.27]})[v]??[.001,.14]
 const a=new Float32Array(Math.ceil(rate*(drum?(v==='H'?.1:.64):len+release)))
 let prev=0,lp=0
 const delay=Math.max(2,Math.round(rate/f-.5))
 const string=new Float32Array(delay)
 for(let i=0;i<a.length;i++){
 const t=i/rate,p=w*i,noise=(random=Math.imul(random,48271)>>>0)/2147483648-1
 const env=Math.min(1,t/attack)*exp(-Math.max(0,t-len)*6.9/release)
 let y
 switch(v){
 case 'K':y=sin(319*t+18*(1-exp(-49*t)))*exp(-10*t)+noise*.12*exp(-170*t);break
 case 'T':y=sin(631*t+29*(1-exp(-17*t)))*exp(-9*t);break
 case 'S':y=(noise*.75+sin(t*1320)*.6)*exp(-19*t);break
 case 'H':y=(noise-prev)*.24*exp(-59*t);break
 case 'O':y=(noise-prev)*.19*exp(-12*t);break
 case 'C':y=noise*.48*(exp(-26*t)+.7*exp(-50*Math.abs(t-.036)));break
 case 'R':y=(sin(4760*t)+sin(7391*t))*.42*exp(-55*t);break
 case 'lute':{
 const k=i%delay
 if(i<delay)string[k]=.69*noise+.54*sin(p)+.32*sin(2*p)
 y=string[k];string[k]=.498*(y+string[(k+1)%delay]);break
 }
 case 'acid':y=tanh((sin(p)+.48*sin(2*p)+.26*sin(3*p))*1.3+sin((2+Math.round(8*exp(-17*t)))*p)*.46)*exp(-1.9*t);break
 case 'celesta':y=(sin(p)+.37*sin(2*p)+.27*sin(5.41*p)*exp(-9*t)+.24*sin(.997*p))*.76*exp(-2.1*t);break
 case 'air':y=.34*(sin(p)+sin(1.009*p+.11*sin(29*t))+sin(.995*p)+.46*sin(2.01*p)+.051*noise);break
 case 'ekeys':y=sin(p+1.11*exp(-5*t)*sin(2.008*p))*(.78+.17*sin(28*t))*exp(-1.16*t);break
 case 'marimba':y=(sin(p)+.27*sin(3.995*p)*exp(-8*t)+.16*sin(9.18*p)*exp(-19*t))*exp(-4.5*t);break
 case 'glass':y=(sin(p)+.39*sin(2.71*p)*exp(-3*t)+.21*sin(4.17*p)+.13*sin(6.82*p)*exp(-11*t))*exp(-1.8*t);break
 case 'harp':y=(sin(p+1.76*exp(-10*t)*sin(2*p))+.35*sin(p*2.003)+.16*sin(3*p))*exp(-3.85*t);break
 case 'piano':y=(sin(p)+.5*sin(p*1.0019)+.46*sin(p*2.003)*exp(-1.9*t)+.27*sin(3.01*p)*exp(-3*t)+.1*sin(5.03*p)*exp(-6*t))*.61*exp(-1.55*t);break
 case 'metal':y=sin(p+3.1*exp(-5*t)*sin(1.414*p))*exp(-3*t);break
 case 'breath':y=.84*sin(p+.14*sin(33*t)+.26*sin(p))+.087*noise+.12*sin(2*p);break
 case 'reed':y=(sin(p+.12*sin(35*t))+.42*sin(3*p)+.22*sin(5*p)+.1*sin(7*p))*.76;break
 case 'bow':y=.39*(sin(p+.17*sin(33*t))+sin(1.005*p)+.62*sin(2*p)+.36*sin(3.01*p)+.24*sin(4.015*p)+noise*.068);break
 case 'brass':y=tanh(1.8*sin(p+.76*(1-exp(-11*t))*sin(p))+.29*sin(3*p));break
 case 'choir':y=.37*(sin(p+.17*sin(28*t))+sin(1.004*p)+.45*sin(2.003*p)+.23*sin(3*p)+.19*sin(5*p));break
 case 'pluck':y=sin(p+3.2*exp(-13*t)*sin(2*p))*exp(-4.7*t);break
 case 'drive':y=tanh(2.7*(sin(p)+.4*sin(2*p)+.32*sin(3.004*p)))*(.73+.27*exp(-4*t));break
 case 'mallet':y=(sin(p)+.46*sin(3.96*p)*exp(-18*t))*exp(-6*t);break
 case 'pulse':y=.65*tanh(4*(sin(p)+.33*sin(p*2.005)));break
 case 'sub':y=tanh(1.25*sin(p)+.25*sin(2*p))*exp(-.86*t);break
 default:throw Error('Voice '+v)
 }
 prev=noise;lp+=(y-lp)*(v==='drive'?.27:.94)
 a[i]=lp*(drum?1:env)*Math.min(1,(a.length-i)/64)
 }
 cache.set(id,a);return a
 }
 for(const e of events){
 const a=sample(e.v,e.pitch,e.len),start=Math.round(e.time*rate)
 const l=e.level*Math.sqrt(1-e.pan),r=e.level*Math.sqrt(1+e.pan)
 for(let j=0;j<a.length;j++){const i=(start+j)%N;left[i]+=l*a[j];right[i]+=r*a[j]}
 }
 const taps=[[45/bpm,echo],[.037,.083],[.071,.074],[.099,.059],[.143,.044],[.194,.029],[.257,.022]]
 const L=left.slice(),R=right.slice()
 for(const [seconds,v] of taps){
 const offset=Math.round(rate*seconds)
 for(let i=0;i<N;i++){
 left[i]+=R[(i+N-offset)%N]*v
 right[i]+=L[(i+N-offset-181)%N]*v
 }}
 let energy=0
 for(let i=0;i<N;i++)energy+=left[i]**2+right[i]**2
 const gain=.193/Math.sqrt(energy/(2*N))
 for(let i=0;i<N;i++){left[i]=.94*tanh(gain*left[i]);right[i]=.94*tanh(gain*right[i])}
 return {events,sections,left,right,rate,duration:N/rate,play(ctx,offset=0){
 const buf=ctx.createBuffer(2,N,rate)
 buf.copyToChannel(left,0);buf.copyToChannel(right,1)
 const node=ctx.createBufferSource();node.buffer=buf;node.loop=true;node.connect(ctx.destination);node.start(0,offset);return node
 }}
}

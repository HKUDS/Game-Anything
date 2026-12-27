import {waterReflection} from '../folio-paint/water.mjs'
import {paint} from '../folio-paint/tools.mjs'
export function create(canvas){
 return paint(canvas,({W,H,sin,cos,PI,abs,floor,R,n,group,grad,rect,p,line,o,glow,layer,image,clip,ridge,dust,label})=>{
 const reflect=waterReflection(canvas)
 const dark='#0d202a',gold='#fab461',leaf='#036b61',lemon='#fff79b',rose='#ff7197'
 function fern(x,y,k,a,c){
 group(x,y,k,()=>{
 p('M0 0Q-43 -157 18 -362',null,c,5)
 n(20,i=>{
 const w=91*sin(i*.144+.4),h=-i*17
 for(const s of [-1,1])group(-13+abs(i-8)*1.7,h,s,()=>{
 p('M0 0Q'+w*.6+' -43 '+w+' -61Q'+w*.74+' -13 0 0',c)
 p('M0 0L'+w+' -61',null,'#b0dd764b',1.2)
 },0,1)
 })
 },a)
 }
 const dome=layer(()=>{
 rect(0,0,W,H,grad(0,800,'#0a123c','#205d72','#69a790','#123937'))
 n(660,()=>o(R(W),R(600),R(1.9),'#fff8ac95'))
 o(437,210,94,'#f6d68d');glow(437,210,244,gold,.34)
 ridge(429,44,'#0f5360');ridge(506,69,'#123f44')
 for(let i=-7;i<=7;i++){
 const x=i*135+720
 p('M720 -70Q'+x+' 21 '+x+' 441V629',null,dark,14)
 p('M722 -70Q'+(x+4)+' 21 '+(x+4)+' 441V629',null,'#948254',2)
 }
 for(let i=0;i<5;i++){const y=47+i*111;p('M0 '+y+'Q720 '+(y+139)+' 1440 '+y,null,dark,7)}
 n(48,i=>{const x=R(W),h=R(39,338)
 p('M'+x+' 0q41 87 0 '+h,null,dark,3)
 n(16,j=>o(x+R(-4,14),h*j/16,R(9),leaf,R(14)))
 if(i%7===0){o(x,h,13,gold,25);glow(x,h,82,gold,.64)}
 })
 rect(0,605,W,205,grad(605,H,leaf,dark))
 for(const s of [-1,1])group(s<0?W:0,0,s,()=>{
 n(20,i=>fern(R(510),R(590,695),R(.32,1.24),R(-.58,1.17),[dark,leaf,'#105849','#397762'][i%4]))
 },0,1)
 })
 const petal=layer(()=>{
 group(133,365,1,()=>{
 const d='M0 0C-143 -73 -99 -269 0 -345C105 -241 129 -87 0 0'
 p(d,grad(-350,0,'#fff4bd','#ff94ac','#bd3577','#561654'),'#ffd4b0',4)
 n(23,i=>p('M0 0Q'+((i-11)*16)+' -198 0 -342',null,'#fff4aa57',1.4))
 n(78,i=>{const y=R(72,264);o(R(-56,56),-y,R(1,4),'#ffe3a890')})
 })
 },266,378)
 const front=layer(()=>{
 n(35,i=>{const x=R(W),y=R(672,850);o(x,y,R(40,124),i%2?dark:leaf,R(12,37),'#729758',2)})
 for(const s of [-1,1])group(s<0?W:0,0,s,()=>{n(8,i=>fern(R(421),914,R(.81,1.6),R(-.7,1.1),dark))},0,1)
 })
 return(t,q,x,y)=>{
 image(dome,0,0)
 const a=716+68*(x-.5),b=515+22*sin(t*.66)
 p('M723 636Q645 567 '+a+' '+b,null,'#26502a',32)
 group(a,b,1,()=>{
 n(15,i=>{
 const j=i%2?1:-1,l=1+floor(i/2)
 group(0,0,1-l*.044,()=>image(petal,-133,-365),j*l*(.088+q*.152)+.025*sin(t+i))
 })
 n(29,(i,u)=>{
 const v=sin(u)*94*q,h=-73+39*cos(u)+8*sin(t+i)
 line(gold,3,0,5,v,h);o(v,h,6,lemon,10)
 })
 o(0,0,59,gold,28);glow(0,-55,228,rose,.49+.41*q)
 })
 reflect(617,t,.68);image(front,0,0)
 n(51,i=>{const a=690+658*sin(i*336+t*.27),b=489+233*cos(i*71+t*.6);o(a,b,2.6,lemon);glow(a,b,23,lemon,.42+.33*sin(i*55+t*3))})
 }
 })
}

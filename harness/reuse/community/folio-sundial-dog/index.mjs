import {paint} from '../folio-paint/tools.mjs'
export function create(canvas){
 return paint(canvas,({W,H,sin,cos,PI,abs,floor,R,n,group,grad,rect,p,line,o,glow,layer,image,clip,ridge,dust,reflect,label})=>{
 const ink='#16263b',gold='#ffb12e',cream='#ffe3a7',red='#d43124'
 const paper=layer(()=>{
 rect(0,0,W,H,grad(0,H,red,'#8f1d30'))
 o(969,373,331,gold)
 n(89,i=>{let y=R(731);rect(0,y,R(1421),R(1,6),i%2?'#ffb73294':'#a31c2b')})
 p('M0 672H1440V810H0Z',ink)
 n(4,i=>rect(0,701+i*26,1440,4,cream))
 label('RUN',67,243,222,cream,'sans-serif')
 })
 let f=0,last=0
 return(t,q,x,y)=>{
 image(paper,0,0);f+=(t-last)*(4+q*9);last=t
 o(770,678,356,'#0a1724',21)
 group(704,435-38*q+19*cos(2*f),1,()=>{
 p('M-218 -38Q-501 -204 -624 15Q-513 -148 -227 11Z',ink)
 for(let s of [-1,1])for(let j of [-1,1]){
 let b=f+j*.86+s*1.21,u=s*168,v=149*sin(b),c=j===1?ink:'#48556a'
 let k=u+v*.61-s*52,h=112-33*cos(b),toe=u+v*1.53,z=239-74*Math.max(0,cos(b))
 line(c,35,u,-14,k,h);line(c,19,k,h,toe,z,toe+49,z-6)
 o(u,-1,63,c,67)
 }
 p('M-285 18Q-270 -117 -66 -69Q133 -47 281 -161L342 -198L440 -187L559 -122L513 -91L373 -97L241 37Q172 112 41 44Q-83 9 -193 73Z',ink)
 p('M395 -183L283 -248L318 -182L228 -218L300 -135Z',ink)
 p('M-213 -56Q64 -24 247 -118Q97 3 -213 -56',cream)
 line(red,23,267,-149,327,-75)
 o(425,-149,9,gold);o(551,-123,13,ink)
 })
 }
 })
}

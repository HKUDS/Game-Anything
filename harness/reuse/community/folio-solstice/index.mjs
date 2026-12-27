import {paint} from '../folio-paint/tools.mjs'
export function create(canvas){
 return paint(canvas,({W,H,sin,cos,PI,abs,floor,R,n,group,grad,rect,p,line,o,glow,layer,image,clip,ridge,dust,reflect,label})=>{
 const ink='#192842',blue='#315776',ice='#8ec7c9',cream='#fff1cd',bronze='#cb7247'
 const sky=layer(()=>{
 rect(0,0,W,H,grad(0,H,ink,blue,ice))
 o(728,365,329,cream)
 n(1600,()=>o(R(W),R(700),R(2),cream))
 for(let i=0;i<3;i++){
 ridge(467+i*104,108,[ice,blue,ink][i],128+i*73)
 n(98,j=>group(j*15,553+i*108,R(.24,1.13),()=>{
 n(6,k=>p('M0 '+(-202+k*24)+'l'+(17+k*6)+' 72h-'+(34+k*12)+'Z',[ice,blue,ink][i]))
 }))
 }
 })
 const head=layer(()=>{
 for(const s of [-1,1])group(720,0,s,()=>{
 p('M0 379Q87 325 148 404L316 312Q287 443 172 471L84 661L0 751Z',cream,ink,9)
 p('M139 431L275 351Q214 446 159 449L91 632L42 669L84 479Z',bronze)
 p('M0 457L84 380L99 435L17 640L0 628Z',ice)
 p('M37 498Q69 458 144 476Q101 553 37 498',ink)
 o(89,497,13,bronze);o(86,495,7,ink);o(90,491,3,cream)
 n(14,i=>line(ink,1.7,50+i*4,546+i*1.2,24+i*3,629))
 p('M12 596L74 403L74 473L93 456L61 545Z',cream)
 p('M84 396C86 314 274 309 342 181Q333 269 287 296Q372 279 423 188Q407 303 234 338Q109 360 124 397Z',bronze,ink,6)
 p('M202 330Q197 261 87 234Q53 180 79 101Q81 191 144 200Q241 236 229 318',bronze,ink,6)
 p('M163 220Q219 161 185 43Q263 131 202 254',bronze,ink,6)
 p('M327 302Q498 315 563 156Q546 333 301 328',bronze,ink,6)
 },0,1)
 p('M646 647Q720 603 794 647L720 704Z',ink);o(702,645,25,blue,7)
 })
 return(t,q,x,y)=>{
 image(sky,0,0)
 group(720,686,1,()=>{
 image(head,-720,-686)
 for(const s of [-1,1])for(const [a,b] of [[79,101],[185,43],[342,181],[423,188],[563,156]]){
 group(s*a,b-686,.57+q*.84,()=>{
 p('M0 -27L6 -6L21 0L6 6L0 27L-6 6L-21 0L-6 -6Z',cream)
 glow(0,0,77,'#ff9838',q*(.78+.2*sin(a+t*2)))
 },.21*sin(t+a))
 }
 },.17*(x-.5))
 dust(t,'#ffffffbc',245,21+34*y,61,4)
 }
 })
}

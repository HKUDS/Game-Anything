import {paint} from '../folio-paint/tools.mjs'
export function create(canvas){
 return paint(canvas,({W,H,sin,cos,PI,abs,floor,R,n,group,grad,rect,p,line,o,glow,layer,image,clip,ridge,dust,reflect,label})=>{
const ink='#152444',br='#e48a46',gold='#ffdf91'
const art=layer(()=>{
 rect(0,0,W,H,grad(0,H,'#54c9b6','#085d72',ink))
 n(90,()=>{let a=R(14);o(R(W),R(H),a,null,a,'#b2faf866',2)})
 for(let s of [-1,1])group(720,0,s,()=>{
 p('M5 750Q-420 620 -474 820H10','#913740',ink,14)
 n(9,i=>line(ink,6,-259-i*19,709+i*6,-235-i*21,811))
 p('M-197 369Q-493 339 -460 571T-700 753',null,ink,87)
 p('M-197 369Q-493 339 -460 571T-700 753',null,br,66)
 n(43,i=>{let a=i/43,x=-197-592*a+329*a*a,y=369-60*a+262*a*a;line(ink,8,x-31*a,y-26+26*a,x+30*a,y+26-26*a)})
 rect(-360,326,144,155,br);rect(-345,336,18,135,gold)
 },0,1)
 rect(420,600,600,145,grad(605,738,ink,br,gold,br,ink))
 o(720,381,316,grad(65,700,gold,br,'#913740',ink),316,ink,13)
 for(let r of [248,231,192,177,162])o(720,392,r,r===162?grad(232,520,'#49a1a9',ink):br,r,r===231?gold:ink,8)
 n(18,(i,a)=>o(720+213*cos(a),392+213*sin(a),11,gold,11,ink,5))
 p('M580 368Q604 251 740 250Q647 281 612 402Z','#b3f9df')
 n(3,i=>line(ink,13,638+82*i,256,638+82*i,530))
 for(let s of [-1,1])group(720,0,s,()=>{
 const d='M-745 699Q-483 365 -271 588C-124 772 -489 797 -405 640Q-382 603 -342 643Q-409 643 -339 672C-228 654 -399 491 -485 800L-740 845Z'
 p(d,'#d24458',ink,11)
 n(14,i=>{const a=i/13;o(-720+441*a,737-440*a+343*a*a,25-a*17,'#fca771',20-a*14,ink,4)})
 },0,1)
 o(720,123,92,br,92,ink,12);o(720,123,64,ink,64,gold,7)
})
return(t,q,x,y)=>{image(art,0,0);dust(t,'#adf9ce96',77,7,-48);o(720,123,45,gold);glow(720,123,96+390*q,'#ffa44d',.15+q);group(720,390,1,()=>{for(let i of [-1,1])o(45*i,0,12,gold,23)},0,1-.96*Math.pow(abs(sin(t)),80))}
 })
}

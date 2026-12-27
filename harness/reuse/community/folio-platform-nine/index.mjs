import {paint} from '../folio-paint/tools.mjs'
export function create(canvas){
 return paint(canvas,({W,H,sin,cos,PI,abs,floor,R,n,group,grad,rect,p,line,o,glow,layer,image,clip,ridge,dust,reflect,label})=>{
 const ink='#171822',ochre='#a75635',cream='#ffde93',green='#184544'
 const sky=layer(()=>{
 rect(0,0,W,H,grad(0,583,'#141830','#794864','#e78355'))
 n(92,i=>{let x=i*16,y=R(282,566);rect(x,y,42,340,'#2e2843');n(13,j=>rect(x+4,y+7+j*18,7,8,R()<.5?cream:ink))})
 o(918,276,66,cream);glow(918,276,197,'#ff8b4a',.31)
 n(8,i=>rect(0,514+i*15,W,6,ink))
 })
 const hall=layer(()=>{
 for(let s of [-1,1])group(720,0,s,()=>{
 n(3,i=>{let x=163+i*208;rect(x,128,21,479,ink);rect(x-11,537,47,73,ink);rect(x+6,150,3,389,ochre)})
 p('M0 0H720V608H624V406Q479 45 0 117Z',ink)
 },0,1)
 rect(0,576,W,234,grad(579,810,'#835347',ink))
 n(21,i=>line(ink,3,269+i*46,576,-530+i*126,810))
 n(9,i=>rect(0,577+i*i*4,W,3,ink))
 for(let x of [111,969]){
 for(let u of [x+41,x+327]){rect(u,512,22,175,ink);line(ink,13,u,649,u-13,594,u+48,594)}
 n(5,i=>{rect(x,518+i*19,396,16,ink);rect(x,518+i*19,396,3,ochre)})
 }
 rect(0,0,W,78,ink)
 n(7,i=>{let x=99+i*209;line(ink,5,x,0,x,177)
 p('M'+(x-65)+' 179l50 -47h30l50 47Z',ink);o(x,181,46,cream,8);glow(x,186,119,'#ff8a2a',.49)})
 rect(706,0,24,181,ink);o(720,207,107,cream,107,ink,17)
 n(60,(i,a)=>group(720,207,1,()=>rect(-2,-93,i%5?2:6,i%5?6:16,ink),a))
 line(ink,7,689,157,720,207,782,231)
 rect(569,531,142,115,ink);rect(585,545,108,87,ochre);rect(608,507,61,37,ink)
 for(let x of [601,668])rect(x,536,11,107,ink)
 o(1067,466,32,ink);p('M1011 586Q1011 471 1067 473Q1120 471 1109 576L1153 589L1179 688H1146L1116 612H1030Z',ink)
 line('#c6382d',13,1039,488,1083,491,1121,557)
 })
 return(t,q,x,y)=>{
 image(sky,0,0)
 group(-1622*(1-q),0,1,()=>{
 rect(0,310,1600,278,green);rect(0,323,1600,9,cream);rect(0,486,1600,9,ochre)
 n(13,i=>{let u=24+i*126;rect(u,354,98,101,ink);rect(u+8,362,82,85,cream);rect(u+7,388,86,7,ink);glow(u+45,401,105,'#ff8844',.29)})
 glow(1570,478,331,cream,.8)
 })
 image(hall,0,0)
 group(720,207,1,()=>rect(-1,-90,3,106,'#b53828'),t*.106)
 dust(t,'#ffe3ac63',113,35,28,3)
 }
 })
}

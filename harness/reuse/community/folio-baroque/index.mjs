import {paint} from '../folio-paint/tools.mjs'
export function create(canvas){
 return paint(canvas,({W,H,sin,cos,PI,abs,floor,R,n,group,grad,rect,p,line,o,glow,layer,image,clip,ridge,dust,reflect,label})=>{
 const ink='#24141b',bone='#e4bb80',gold='#be7633',red='#84262a'
 const still=layer(()=>{
 rect(0,0,W,H,grad(0,H,'#0f1017','#4d2521',ink))
 n(53,i=>p('M'+(874+i*11)+' -15Q1180 492 '+(516+i*22)+' 627',null,i%4?'#9e352332':'#da663427',R(18,48)))
 rect(0,614,W,213,grad(614,H,'#6b3423',ink))
 n(80,i=>rect(R(W),R(617,811),R(466),2,'#d492483b'))
 group(812,509,.92,()=>{
 o(0,0,248,grad(-199,181,gold,'#743224',ink),211,ink,12)
 o(0,0,218,'#c57e41',188,ink,8);o(57,0,76,ink,76,bone,7)
 n(19,(i,a)=>line(gold,2,57+76*sin(a),76*cos(a),57+76*sin(a+2),76*cos(a+2)))
 rect(168,-51,459,102,ink);n(14,i=>rect(182+i*29,-49,4,98,bone))
 rect(568,-62,118,124,gold);n(7,i=>rect(-86,-28+i*9,740,3,bone))
 rect(-103,-78,27,156,ink)
 },-.451)
 group(540,442,1,()=>{
 p('M-179 46C-273 -355 251 -267 161 -5L139 55L156 96L106 106L81 201L-64 208L-85 119L-165 89Z',grad(-197,202,'#fff0ad',bone,'#7a4530'),ink,8)
 for(let s of [-1,1])group(15,0,s,()=>{
 o(87,25,57,ink,61);o(94,38,39,'#361f22',43)
 p('M0 46L31 109L0 102Z',ink)
 n(5,j=>rect(j*16,149-j*2,13,37,bone))
 },0,1)
 p('M-135 -121L-80 -144L-66 -135L-7 -173L-21 -209',null,'#956341',3)
 })
 o(239,641,104,gold,29,ink,7);rect(216,385,46,259,gold);o(239,447,61,gold,27);rect(204,179,69,259,bone)
 n(8,i=>rect(204+i*8,183,6,R(32,174),'#fff1b3'))
 n(37,i=>{let x=R(965,1226),y=R(586,734);o(x,y,31,'#391d32',31,ink,2);o(x-12,y-13,8,'#926067',5)})
 })
 return(t,q,x,y)=>{
 image(still,0,0)
 group(239,175,1,()=>o(0,-39,16,'#ffdb71',46),.14*sin(t*6)+q*.45*sin(t*12))
 glow(239,145,294+123*q,'#ff8833',.53+.05*sin(t*7));glow(239,125,47,'#fffad2')
 dust(t,'#fed17161',66,19,-32,2)
 }
 })
}

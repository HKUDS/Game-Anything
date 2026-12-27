import {paint} from '../folio-paint/tools.mjs'
export function create(canvas){
 return paint(canvas,({W,H,sin,cos,PI,abs,floor,R,n,group,grad,rect,p,line,o,glow,layer,image,clip,ridge,dust,reflect,label})=>{
 const black='#1d172a',red='#b45235',brown='#753433',ochre='#cc7941',gold='#efa842',sand='#ffe69a'
 const court=layer(()=>{
 rect(0,0,W,H,grad(0,H,'#512d53',red,gold,sand))
 o(720,217,139,sand);o(720,209,122,black);glow(720,220,257,gold,.33)
 for(const x of [177,504,973,1314]){
 p('M'+(x-286)+' 558L'+x+' 245L'+(x+263)+' 558Z',ochre)
 p('M'+x+' 245l264 313h-132Z',brown)
 }
 rect(0,554,W,256,grad(554,810,gold,red,brown))
 n(35,i=>line('#995531',3,720,533,(i-17)*207+720,810))
 for(let i=0;i<13;i++)rect(0,552+i*i*2,W,4,brown)
 for(const s of [-1,1])group(720,0,s,()=>{
 for(let j=0;j<4;j++)group(165+j*157,555+j*j*21,.47+j*.48,()=>{
 p('M-62 0L-47 -356H48L65 0Z',brown)
 rect(-30,-371,74,362,ochre);rect(-56,-351,13,346,red)
 for(const y of [-372,-339,-33,-12]){rect(-78,y,156,18,black);rect(-76,y,151,6,gold)}
 n(8,i=>group(0,-314+34*i,1,()=>{
 p('M-24 0L0 20L24 0L0 9Z',brown);o(0,0,6,black)
 }))
 p('M-37 -384L0 -476L37 -384Z',black,gold,3)
 })
 group(350,684,1.14,()=>{
 p('M-84 -16Q-115 -103 -80 -144L-129 -229L-77 -199Q-41 -228 -5 -218L54 -272L45 -148Q110 -88 38 0Z',black,gold,4)
 p('M-96 -147L-26 -136L-11 -88L-57 -92Z',brown)
 p('M-67 -179L-24 -161L-52 -155Z',gold)
 n(7,i=>line(gold,5,-85,-67+i*10,42,-83+i*10))
 rect(-157,-4,276,36,black)
 })
 },0,1)
 })
 return(t,q,x,y)=>{
 image(court,0,0)
 glow(720,510,215,sand,q)
 for(const s of [-1,1])group(720+s*q*124,0,s,()=>{
 rect(0,334,133,224,black);rect(5,339,122,213,brown)
 n(5,i=>rect(11+23*i,348,13,193,black))
 o(0,442,63,black,63,gold,6);o(0,442,44,red,44,gold,3)
 n(12,(i,a)=>line(sand,3,cos(a)*17,442+sin(a)*17,cos(a)*35,442+sin(a)*35))
 },0,1)
 glow(720+(x-.5)*154,231,124,gold,.37+.22*sin(t))
 dust(t,'#ffd576bb',282,93,-15)
 }
 })
}

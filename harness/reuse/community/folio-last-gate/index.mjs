import {paint} from '../folio-paint/tools.mjs'
export function create(canvas){
 return paint(canvas,({W,H,sin,cos,PI,abs,floor,R,n,group,grad,rect,p,line,o,glow,layer,image,clip,ridge,dust,reflect,label})=>{
 const ink='#101429',bronze='#ae6846',gold='#f6c176',aqua='#77f5ed',blue='#254068',marble='#58405b'
 const clouds=layer(()=>{
 rect(0,0,W,H,grad(0,677,'#0c1635','#394c84','#ce7783','#ffbc79'))
 n(1631,i=>o(R(W),R(531),R(1.6),'#ffe6c1'))
 n(63,i=>{const u=R(W),v=R(368,682)
 n(17,j=>o(u+R(-161,153),v+R(46),R(13,113),'#f9ada32b',R(6,34)))})
 for(let s of [-1,1])group(720,0,s,()=>{
 n(18,i=>{let x=R(271,745),y=R(303,545)
 rect(x,y,57,342,marble)
 p('M'+x+' '+y+'l28 -132 29 132Z',blue);rect(x+7,y+14,5,261,bronze)})
 n(47,i=>o(R(54,811),R(541,725),R(64,195),'#d487972e',R(13,59)))
 },0,1)
 glow(713,419,442,'#ff713d',.53)
 })
 function hoop(r,count,c){
 return layer(()=>{
 group(360,360,1,()=>{
 o(0,0,r,null,r,ink,39);o(0,0,r+18,null,r+18,c,3);o(0,0,r-17,null,r-17,c,4)
 n(count,(i,a)=>group(r*sin(a),-r*cos(a),1,()=>{
 if(i%6===0){p('M-16 0L0 -31L16 0L0 34Z',c,ink,3);o(0,0,7,ink)}
 else {line(c,3,-5,-12,5,-4,-6,6,3,13);rect(10,-13,2,27,c)}
 },a))
 })
 },720,720)
 }
 const rim=hoop(305,72,gold),inner=hoop(249,60,aqua)
 const road=layer(()=>{
 p('M603 549H837L1194 810H246Z',ink,gold,5)
 n(12,i=>{const y=553+1.77*i*i,w=116+(y-549)*1.274
 rect(720-w,y,w*2,3+i*.37,marble);rect(720-w,y,w*2,1.7,bronze)})
 for(let s of [-1,1])group(720,0,s,()=>{
 line(gold,4,86,551,392,810)
 n(4,i=>group(162+123*i,559+78*i,.39+i*.377,()=>{
 rect(-35,-246,70,263,ink);rect(-24,-235,6,243,bronze)
 p('M-41 -244L0 -347L41 -244Z',ink,gold,4)
 n(4,j=>rect(-44,-233+j*17,88,7,bronze))
 o(0,-276,11,aqua,26);glow(0,-279,84,'#52ffed',.62)
 }))
 p('M411 810L692 568H720V810Z',ink)
 rect(632,-19,49,725,ink);rect(621,0,7,696,bronze)
 n(28,i=>group(664,i*23,1,()=>rect(-21,-2,54,6,bronze),.674))
 p('M293 0Q396 344 688 39M341 0Q424 294 669 18',null,ink,6)
 },0,1)
 o(725,662,42,ink,9)
 p('M699 650L704 593Q720 570 736 594L757 652Z',ink)
 o(720,577,14,ink)
 line(gold,3,742,576,742,657);o(742,571,7,gold)
 })
 return(t,q,x,y)=>{
 image(clouds,0,0)
 group(720,335,1,()=>{
 o(0,0,224,grad(-222,223,ink,blue,'#4d979d'))
 n(170,i=>{let a=i*2.399+t*.089,r=17+196*(i/170)**.5;o(r*cos(a),r*sin(a),1.6,aqua)})
 n(9,i=>group(0,0,1,()=>{
 p('M0 0Q-109 -117 0 -228Q111 -185 152 -169Z',ink,bronze,3)
 },i*.698+q*.61))
 o(0,0,32+183*q,grad(-204,216,blue,'#38a9af',aqua),32+183*q,gold,6)
 n(15,i=>{let r=1+q*((i*17+t*79)%208);o(0,0,r,null,r,'#c5fff996',2)})
 group(0,0,1,()=>image(rim,-360,-360),.036*t+q*1.8)
 group(0,0,1,()=>image(inner,-360,-360),-.068*t-q*2.7)
 glow(0,0,108+311*q,'#43efee',.29+.39*q)
 })
 image(road,0,0)
 p('M715 599Q666 '+(583+11*sin(t*4))+' 621 612L714 610Z','#fb5538')
 glow(742,566,54,gold,.61)
 dust(t,'#ffe1a8b2',118,42,-41,3)
 }
 })
}

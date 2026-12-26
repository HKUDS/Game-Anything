import {paint} from '../folio-paint/tools.mjs'
export function create(canvas){
 return paint(canvas,({W,H,sin,cos,PI,abs,floor,R,n,group,grad,rect,p,line,o,glow,layer,image,clip,ridge,dust,reflect,label})=>{
 const ink='#14102b',gilt='#db9855',cream='#ffdc95',teal='#136169',rouge='#ad2945'
 const stage=layer(()=>{
 rect(0,0,W,H,grad(0,H,ink,'#503052','#c56466','#182036'))
 o(720,370,212,'#ffcb83')
 n(42,(i,a)=>group(720,370,1,()=>p('M0 0L-11 -540L7 -540Z','#f8c07a25'),a))
 n(60,i=>{
 const x=R(W),h=R(40,246)
 rect(x,621-h,55,h,'#2b2144')
 p('M'+x+' '+(621-h)+'l27 -51 28 51Z',ink)
 n(11,j=>rect(x+7+j%4*11,640-h+floor(j/4)*15,5,9,R()<.4?gilt:'#502e52'))
 })
 rect(0,594,W,216,grad(594,810,'#643549','#291831',ink))
 n(61,i=>line('#ce826049',2,720+(i-30)*19,594,720+(i-30)*58,810))
 for(const s of [1,-1])group(720,0,s,()=>{
 n(3,i=>group(505,180+i*149,1,()=>{
 p('M-54 0Q20 36 215 15V127L-54 114Z',ink,gilt,5)
 n(7,j=>group(j*41-35,26,1,()=>{
 p('M0 0L19 42L0 82L-19 42Z',teal,cream,2);o(0,42,6,gilt)
 }))
 p('M-67 0Q32 39 215 19',null,cream,11)
 }))
 for(const x of [416,458]){
 rect(x,70,29,559,ink)
 n(5,i=>rect(x+3+5*i,91,2,552,gilt))
 for(const y of [90,139,563,623])rect(x-13,y,56,17,cream)
 }
 n(12,i=>o(95+29*i,622,7,cream))
 },0,1)
 n(6,j=>n(29,i=>{const x=i*53+(j%2)*25,y=720+j*28-abs(i-13)*3;o(x,y,25,ink,24,'#9f3842',3);rect(x-25,y,50,23,ink)}))
 })
 const velvet=layer(()=>{
 n(19,i=>{
 const x=i*25
 p('M'+x+' 0q-102 394 -10 627l45 11Q'+(x-26)+' 287 '+(x+46)+' 0Z',grad(0,652,'#461330',rouge,'#4c0e28'),'#650e2d',4)
 p('M'+(x+10)+' 0q-102 424 0 629',null,'#ea565455',8)
 o(x+11,630,14,gilt,7)
 })
 },510,660)
 const arch=layer(()=>{
 p('M0 0H1440V161Q720 -94 0 161Z',ink,gilt,6)
 for(let i=0;i<8;i++){
 const x=i*180
 p('M'+x+' 0q90 207 180 0Z',rouge,gilt,4)
 n(7,j=>o(x+27+21*j,31+sin(j*PI/6)*57,4,cream))
 }
 group(720,87,.97,()=>{
 n(17,(i,a)=>group(0,0,1,()=>{p('M0 0Q-42 -152 0 -183Q42 -152 0 0',teal,gilt,3);o(0,-131,10,ink,23,cream,3)},(i-8)*.179+PI))
 o(0,0,51,ink,51,gilt,6);label('III',-27,17,44,cream)
 })
 })
 return(t,q,x,y)=>{
 image(stage,0,0)
 const u=720+q*(x-.5)*466
 for(const s of [-1,1]){
 p('M'+(720+s*408)+' 118L'+(u-135)+' 649H'+(u+135)+'Z','#fff5ae1c')
 group(720,0,s,()=>image(velvet,q*621-18,0),0,1)
 }
 o(u,636,132,'#ffd58b66',23)
 group(u,601,1.64,()=>{
 line(ink,10,0,-12,0,25);line(ink,9,0,-18,57,-55,83,-97)
 p('M-10 -91Q-1 -75 9 -90L6 -61L67 -21Q0 6 -67 -21L-6 -61Z',teal,ink,3)
 n(11,i=>line(gilt,2,0,-55,12*i-60,-18))
 o(0,-103,13,ink,16);o(6,-120,8,ink)
 line(ink,7,-6,-83,-42,-94,-81,-86+19*sin(t*3));line(ink,7,5,-83,41,-121,29,-159)
 glow(29,-159,49,cream,.92)
 })
 image(arch,0,0);dust(t,'#ffda947e',117,6,31)
 }
 })
}

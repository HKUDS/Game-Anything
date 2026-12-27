import {waterReflection} from '../folio-paint/water.mjs'
import {paint} from '../folio-paint/tools.mjs'
export function create(canvas){
 return paint(canvas,({W,H,sin,cos,PI,abs,floor,R,n,group,grad,rect,p,line,o,glow,layer,image,clip,ridge,dust,label})=>{
 const reflect=waterReflection(canvas)
 const black='#061623',dark='#102833',teal='#154a4a',aqua='#66baa3',lime='#d3ff87',amber='#ff8c42'
 function fir(u,v,s,c){
 group(u,v,s,()=>{
 rect(-5,-480,11,480,c)
 n(39,i=>{
 const y=-479+i*10,w=8+i*2.7
 for(const j of [-1,1]){
 line(c,3,0,y,w*j,y+66)
 for(let k=0;k<6;k++)p('M'+(w*j*k*.14)+' '+(y+8*k)+'l'+w*j*.31+' 37 -'+w*j*.17+' -7Z',c)
 }
 })
 })
 }
 const woods=layer(()=>{
 rect(0,0,W,H,grad(0,H,'#06304a','#538c8b','#a5ceb1',teal))
 glow(896,197,355,lime,.39)
 n(150,i=>fir(R(W),R(406,591),R(.41,1.1),'#16334e38'))
 for(let i=0;i<22;i++)fir(i*72,545,1.34-R()*.71,teal)
 ridge(563,38,dark)
 rect(0,548,W,262,grad(548,H,'#385b60',black))
 n(31,i=>p('M'+R(614,1280)+' 0l'+R(3,87)+' 0 -493 621 -86 0Z','#dffff315'))
 n(320,i=>{const x=R(W),y=R(476,610);if(x<630||x>1050)o(x,y,R(12,105),i%3?dark:teal,R(9,36))})
 for(const u of [95,263,401,1128,1274,1377]){
 group(u,580,R(.69,1.41),()=>{
 p('M-81 0Q-23 -88 -39 -742H42Q8 -111 68 3Z',black)
 n(15,i=>p('M0 -'+R(240,644)+'l'+R(-139,151)+' -102',null,black,R(3,23)))
 n(23,i=>line('#18414a',R(1,5),R(-27,24),-R(370,580),R(-19,26),-R(24,351)))
 },R(-.2,.18))
 }
 n(670,i=>{const x=R(W),y=R(6,220)-148*sin(x*.0022)
 o(x,y,R(14,89),[black,dark,teal][i%3],R(14,53))})
 })
 const front=layer(()=>{
 p('M0 492Q511 483 830 782L1122 810H0Z',black)
 p('M1440 477Q1120 544 890 820H1440Z',black)
 // Canvas shelter and rope lines.
 p('M211 632L441 384L657 667L508 704Z','#9e452b',dark,7)
 p('M441 384L514 694L657 667Z','#f68836',dark,6)
 p('M441 384L512 695L490 545L557 644Z',dark)
 line(black,4,150,667,441,380,729,703)
 n(750,i=>{
 const x=R(W),y=R(575,910)+166*sin(x*.0021)
 if(y<714&&x>293&&x<1015)return
 group(x,y,R(.31,1.2),()=>p('M0 0Q-27 -36 0 -96Q19 -27 0 0',i%3?dark:teal),R(-1,1))
 })
 })
 return(t,q,x,y)=>{
 image(woods,0,0);reflect(548,t,.72);image(front,0,0)
 n(16,i=>{const a=679+sin(i*71+t*4)*31,b=661+sin(i*17+t*6)*13;o(a,b,19,i%3?amber:lime,13+R(18))})
 glow(677,654,246,amber,.47+.071*cos(t*7));glow(492,573,161,amber,.4)
 n(118,i=>{
 const u=698+(x-.5)*q*868+(594-380*q)*sin(i*81+t*.36)*(.74+.33*cos(i*78+t)),v=409+(y-.5)*q*542+(271-144*q)*cos(i*17+t*.55)*(.71+.41*sin(i*16+t*.83))
 const a=.5+.5*sin(i+t*3)
 o(u,v,1+a*2,lime);glow(u,v,19,lime,a*(.29+q*.35))
 })
 }
 })
}

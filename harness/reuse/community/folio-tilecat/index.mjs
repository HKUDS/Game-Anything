import {traverse} from '../folio-paint/traverse.mjs'
export function create(canvas){
 return traverse(canvas,({W,H,sin,cos,PI,abs,floor,R,n,group,grad,rect,p,line,o,glow,layer,image,clip,ridge,dust,reflect,label})=>{
 const ink='#19162f',purple='#483353',slate='#575072',coral='#d74d40',gold='#ffd591'
 const spans=[[0,489,562],[633,945,455],[1110,1466,541],[1610,1860,425],[2002,2590,501],[2740,3071,395],[3285,3550,500],[3700,4260,574]]
 const far=layer(()=>{
 rect(0,0,2300,H,grad(0,600,'#191638','#44477f','#ed867f',gold))
 n(960,()=>o(R(2300),R(453),R(2),gold))
 glow(814,207,246,gold,.42);o(814,207,116,'#ffe5b9')
 n(39,i=>o(R(2300),R(212,488),R(42,300),'#ffa8942f',R(4,20)))
 n(5,i=>group(253+i*430,477,R(.68,1.27),()=>{
 rect(-4,-368,8,89,purple)
 n(6,j=>group(0,-j*50,1-j*.087,()=>{
 rect(-62,-58,124,58,purple)
 n(7,v=>rect(-57+v*17,-33,10,24,coral))
 p('M-128 -81Q-53 -39 0 -107Q63 -37 128 -81L82 -39H-82Z',purple)
 }))
 }))
 n(80,i=>{const x=i*31,y=R(363,546);rect(x,y,62,455,purple);p('M'+x+' '+y+'l31 -47 31 47Z',purple)})
 },2310,H)
 function lantern(x,y){
 line(ink,3,x,y-70,x,y+59);rect(x-11,y-32,22,63,ink);o(x,y,22,coral,28)
 n(4,i=>line('#952844',2,x-19,y-16+i*10,x+19,y-16+i*10))
 o(x,y,10,gold,21);glow(x,y,87,'#ff622d',.64)
 }
 const city=layer(()=>{
 spans.forEach(([a,b,h],i)=>{
 const w=b-a
 rect(a+38,h+26,w-76,560,ink)
 n((w-110)/54,j=>{
 const x=a+47+j*54
 rect(x,h+112,38,98,coral);rect(x+3,h+114,32,78,gold)
 n(4,k=>rect(x,h+116+k*19,39,4,purple));rect(x+15,h+109,5,108,purple)
 })
 for(const u of [a+58,b-67]){rect(u,h,14,400,'#842938');lantern(u+3,h+97)}
 for(let j=0;j<4;j++){
 rect(a+j*13,h+j*15,w-j*26,24,ink)
 n((w-j*26)/24,k=>{o(a+j*13+k*24+8,h+9+j*15,11,slate,8,ink,3);o(a+j*13+k*24+8,h+11+j*15,7,purple,5)})
 }
 rect(a,h,w,4,gold)
 if(i%2===0){
 const x=a+62
 rect(x,h-252,10,252,ink)
 p('M'+x+' '+(h-246)+'q235 155 556 -16',null,ink,4)
 n(6,j=>lantern(x+46+j*94,h-183+69*sin(j*.59)))
 }
 })
 rect(4020,324,26,251,ink);rect(4156,324,26,251,ink);rect(3990,339,220,27,coral);rect(4002,375,192,11,coral)
 lantern(4096,429)
 },4300,H)
 return {spans,items:[[771,379],[1738,350],[2901,319],[3440,421]],checkpoints:[2,4,6],tint:gold,
 far(t,c){image(far,-c*.28,0);n(12,i=>group((i*157+t*34)%1450,85+sin(i*37+t)*51,1,()=>line(ink,3,-15,6*sin(t*5+i),0,7,17,6*cos(t*5+i))))},
 middle(){image(city,0,0)},prize(){o(0,0,24,gold,13);p('M-14 0L-34 -19V19Z',gold);o(12,-2,3,ink)},
 hero(t,s,jump){
 p('M-11 -22Q-66 -11 -74 -65Q-56 -25 -23 -41',ink,ink,6)
 o(-4,-26,35,ink,21)
 for(const u of [-1,1])line(ink,10,u*19,-23,u*18+(jump?7:sin(s)*12*u),-3)
 o(19,-49,26,ink,23)
 p('M-5 -56L-3 -88L16 -69L38 -87L44 -53Z',ink)
 o(21,-52,5,gold,7);o(36,-52,4,gold,7)
 line(coral,8,1,-39,30,-29);p('M3 -45Q-37 '+(-72+sin(t*5)*9)+' -62 -39L1 -34',coral)
 },front(t){dust(t,'#ffa26ccc',85,-71,46,4)}}
 })
}

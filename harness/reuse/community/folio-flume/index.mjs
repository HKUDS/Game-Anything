import {traverse} from '../folio-paint/traverse.mjs'
export function create(canvas){
 return traverse(canvas,({W,H,sin,cos,PI,abs,floor,R,n,group,grad,rect,p,line,o,glow,layer,image,clip,ridge,dust,reflect,label})=>{
 const spans=[[0,473,585],[629,962,499],[1111,1432,416],[1614,2051,520],[2204,2492,598],[2653,3031,508],[3194,3482,416],[3641,3918,344],[4094,4540,481]]
 const deep='#153d46',foam='#f8f6c2',wood='#84482e',honey='#ff9765'
 const woods=layer(()=>{
 rect(0,0,2530,H,grad(0,700,'#fff1b1','#98d6b0','#31848a'))
 n(28,i=>{const x=R(2530),y=R(190,416)
 rect(x,y,182,650,'#397c72')
 n(18,j=>o(x+R(180),y-R(60),R(32,91),'#51896a'))
 n(12,j=>o(x+R(180),y-R(80)-11,R(22,61),'#8cb56b'))})
 for(const x of [307,967,1786,2117]){
 rect(x,167,234,555,grad(166,679,foam,'#82e3c9','#3ca3b3'))
 n(44,i=>rect(x+R(229),185,R(7),R(518),'#fffbea66'))
 n(23,i=>o(x+R(234),171,R(24),foam))
 }
 n(85,i=>o(i*31,678,R(71),'#b4efe1'))
 n(11,i=>{let x=R(2510);p('M'+x+' 0q-226 493 116 194t41 296',null,'#286253',9);n(29,j=>o(x+R(-157,98),R(112),R(22,90),j%2?'#14434a':'#236456'))})
 },2530,H)
 const logs=layer(()=>{
 spans.forEach(([a,b,h],i)=>{
 rect(a,h,b-a,94,deep)
 n(3,j=>{rect(a,h+j*29,b-a,23,wood);rect(a,h+3+j*29,b-a,5,'#df8c4e')})
 for(const x of [a+39,b-39]){
 rect(x-14,h,28,358,deep);n(7,j=>line('#dfb969',6,x-17,h+14*j,x+17,h+13+j*14))
 }
 n((b-a)/14,j=>o(a+11+j*13,h,12,j%2?'#95c74b':'#548c4d',7))
 })
 rect(4414,206,13,285,deep);p('M4417 206l112 44 -112 48Z',honey)
 },4550,H)
 return {spans,items:[1,2,4,5,7].map(i=>{const [a,b,h]=spans[i];return [(a+b)/2,h-76]}),checkpoints:[2,4,6],tint:honey,
 far(t,c){image(woods,-c*.32,0);for(const x of [307,967,1786,2117])n(51,i=>rect(x+i*37%225-c*.32,180+(i*295+t*437)%469,4,53,'#ffffff80'))},
 middle(){image(logs,0,0)},prize(){n(7,i=>group(0,17,1,()=>o(0,-19,8,honey,24,foam,2),i*.35-1.05));o(0,11,11,foam)},
 hero(t,s,j){p('M-12 -16Q-47 7 -83 -24Q-41 -18 -30 -43Z',wood,deep,4);o(-4,-36,27,wood,33,deep,4);o(3,-36,17,'#ffce8c',22)
 for(let z of [-1,1]){o(14+23*z,-86,10,wood);o(16*z+sin(s)*z*13,-7-(j?8:0),15,wood,7,deep,3)}
 o(13,-68,34,wood,27,deep,4);o(26,-60,19,foam,12);o(31,-69,5,deep);o(13,-75,4,deep);o(39,-75,4,deep)
 line('#bf3631',9,-17,-49,28,-43)
 },front(t){rect(0,703,W,108,'#20848d');n(56,i=>o(i*27,706+sin(t*5+i)*11,34,'#8fdfc9',17));dust(t,'#faffc9ba',124,91,-21,3)}}
 })
}
